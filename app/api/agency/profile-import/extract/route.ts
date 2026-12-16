import { z } from "zod";
import { verifySameOriginRequest } from "@/lib/ai/http";
import {
  AGENCY_IMPORT_FIELD_KEYS,
  extractAgencyFieldsFromSource,
  mergeAgencyImportSources,
  type ExtractedFieldCandidate,
} from "@/lib/ai/agency-import/extractor";
import {
  extractSpreadsheetFromBuffer,
  extractTextFromPdfBuffer,
  FileImportError,
} from "@/lib/ai/agency-import/parsers";
import {
  AgencyImportAuthError,
  AgencyImportValidationError,
  loadAgencyProfileForImport,
  requireAgencyProfileImportAdmin,
} from "@/lib/ai/agency-import/service";
import { safeFetchPublicPage, UnsafeUrlError } from "@/lib/ai/agency-import/url-safety";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const candidateSchema = z.object({
  field: z.enum(AGENCY_IMPORT_FIELD_KEYS),
  value: z.string().max(4000),
  confidence: z.enum(["high", "medium", "needs_review"]),
  sourceLabel: z.string().max(200),
});

const accumulatedSchema = z.array(z.array(candidateSchema)).max(10);

function parseAccumulatedSources(raw: unknown): ExtractedFieldCandidate[][] {
  if (!raw) return [];
  try {
    const value = typeof raw === "string" ? JSON.parse(raw) : raw;
    const parsed = accumulatedSchema.safeParse(value);
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

function handleProfileImportError(error: unknown, fallbackMessage: string): Response {
  if (
    error instanceof AgencyImportAuthError ||
    error instanceof AgencyImportValidationError ||
    error instanceof FileImportError ||
    error instanceof UnsafeUrlError
  ) {
    return Response.json({ error: error.message }, { status: error.status });
  }
  const message = error instanceof Error ? error.message : fallbackMessage;
  return Response.json({ error: message || fallbackMessage }, { status: 500 });
}

export async function POST(request: Request) {
  const originError = verifySameOriginRequest(request);
  if (originError) return originError;

  try {
    const { agencyId, supabase } = await requireAgencyProfileImportAdmin();
    const existingProfile = await loadAgencyProfileForImport(supabase, agencyId);
    const contentType = (request.headers.get("content-type") || "").toLowerCase();

    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      const mode = String(form.get("mode") || "").trim();
      const uploaded = form.get("file");
      const selectedSheetRaw = form.get("selectedSheet");
      const selectedSheet = typeof selectedSheetRaw === "string" && selectedSheetRaw.trim() ? selectedSheetRaw.trim() : undefined;
      const accumulatedSources = parseAccumulatedSources(form.get("accumulatedSources"));

      if (!(uploaded instanceof File)) {
        throw new AgencyImportValidationError("Please choose a document to upload.", 400);
      }

      const arrayBuffer = await uploaded.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);

      if (mode === "pdf") {
        const extractedPdf = await extractTextFromPdfBuffer(buffer, uploaded.name || "document.pdf");
        const sourceLabel = `PDF (${uploaded.name || "document.pdf"})`;
        const candidates = await extractAgencyFieldsFromSource({
          rawText: extractedPdf.text,
          sourceLabel,
        });
        const allSources = [...accumulatedSources, candidates];
        const proposals = mergeAgencyImportSources({
          sourceResults: allSources,
          existingProfile,
        });

        return Response.json(
          {
            mode,
            sourceLabel,
            pageCount: extractedPdf.pageCount,
            processedPages: extractedPdf.processedPages,
            newSources: [candidates],
            proposals,
            discoveredLinks: [],
            sheetNames: [],
          },
          { status: 200, headers: { "Cache-Control": "no-store" } },
        );
      }

      if (mode === "spreadsheet") {
        const parsedSheet = await extractSpreadsheetFromBuffer({
          buffer,
          fileName: uploaded.name || "agency.xlsx",
          selectedSheet,
        });
        const sourceLabel = `Spreadsheet (${uploaded.name || "sheet"} · ${parsedSheet.activeSheet})`;
        const candidates = await extractAgencyFieldsFromSource({
          rawText: parsedSheet.text,
          sourceLabel,
        });
        const allSources = [...accumulatedSources, candidates];
        const proposals = mergeAgencyImportSources({
          sourceResults: allSources,
          existingProfile,
        });

        return Response.json(
          {
            mode,
            sourceLabel,
            sheetNames: parsedSheet.sheetNames,
            activeSheet: parsedSheet.activeSheet,
            newSources: [candidates],
            proposals,
            discoveredLinks: [],
          },
          { status: 200, headers: { "Cache-Control": "no-store" } },
        );
      }

      throw new AgencyImportValidationError("Unsupported upload mode. Choose PDF or Excel/CSV.", 400);
    }

    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      throw new AgencyImportValidationError("Invalid JSON request body.", 400);
    }

    const mode = String(body.mode || "").trim();
    const accumulatedSources = parseAccumulatedSources(body.accumulatedSources);

    if (mode === "website_discover") {
      const url = typeof body.url === "string" ? body.url.trim() : "";
      const page = await safeFetchPublicPage(url);
      return Response.json(
        {
          mode,
          finalUrl: page.finalUrl,
          title: page.title,
          discoveredLinks: page.discoveredLinks,
        },
        { status: 200, headers: { "Cache-Control": "no-store" } },
      );
    }

    if (mode === "website_extract") {
      const primaryUrl = typeof body.url === "string" ? body.url.trim() : "";
      const primaryPage = await safeFetchPublicPage(primaryUrl);

      const extraUrlsRaw = Array.isArray(body.pageUrls) ? body.pageUrls : [];
      const extraUrls = Array.from(
        new Set(
          extraUrlsRaw
            .filter((u): u is string => typeof u === "string" && u.trim().length > 0)
            .map((u) => u.trim()),
        ),
      )
        .filter((u) => u !== primaryPage.finalUrl)
        .slice(0, 4);

      const pages = [primaryPage];
      for (const extraUrl of extraUrls) {
        try {
          const fetched = await safeFetchPublicPage(extraUrl);
          pages.push(fetched);
        } catch {
          // Skip secondary links that fail while continuing with accessible pages
        }
      }

      const extractedBatches: ExtractedFieldCandidate[][] = [];
      for (const page of pages) {
        const pathname = (() => {
          try {
            return new URL(page.finalUrl).pathname || "/";
          } catch {
            return "/";
          }
        })();
        const sourceLabel = `Website (${pathname === "/" ? "Home" : pathname})`;
        const candidates = await extractAgencyFieldsFromSource({
          rawText: page.textContent,
          sourceLabel,
          metadataHints: {
            websiteUrl: page === primaryPage ? primaryPage.finalUrl : undefined,
            title: page.title,
            description: page.description,
            logoCandidate: page.logoCandidate,
          },
        });
        extractedBatches.push(candidates);
      }

      const allSources = [...accumulatedSources, ...extractedBatches];
      const proposals = mergeAgencyImportSources({
        sourceResults: allSources,
        existingProfile,
      });

      return Response.json(
        {
          mode,
          sourceLabel: `Website (${pages.length} page${pages.length === 1 ? "" : "s"})`,
          newSources: extractedBatches,
          proposals,
          discoveredLinks: primaryPage.discoveredLinks,
        },
        { status: 200, headers: { "Cache-Control": "no-store" } },
      );
    }

    if (mode === "merge") {
      const proposals = mergeAgencyImportSources({
        sourceResults: accumulatedSources,
        existingProfile,
      });
      return Response.json({ mode, proposals }, { status: 200, headers: { "Cache-Control": "no-store" } });
    }

    throw new AgencyImportValidationError("Unsupported import request mode.", 400);
  } catch (error) {
    return handleProfileImportError(error, "Unable to extract agency profile details.");
  }
}
