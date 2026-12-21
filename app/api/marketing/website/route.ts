import { revalidatePath } from "next/cache";
import { z } from "zod";
import { agencySlug } from "@/lib/agency-slug";
import { currentUser } from "@/lib/auth";
import { loadAgencyWebsiteConfig, saveAgencyWebsiteConfig } from "@/lib/agency-website/storage";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

const templateIds: [
  "estate-luxe",
  "modern-living",
  "urban-realty",
  "minimal-homes",
  "signature-estates",
  "green-habitat",
  "property-finder",
  "professional-agency",
] = [
  "estate-luxe",
  "modern-living",
  "urban-realty",
  "minimal-homes",
  "signature-estates",
  "green-habitat",
  "property-finder",
  "professional-agency",
];

const hexColorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Enter a valid 6-digit hex color.");

const optionalUrlOrEmpty = z
  .string()
  .trim()
  .max(300)
  .refine(
    (v) => !v || /^https?:\/\//i.test(v) || /^[a-z0-9.-]+\.[a-z]{2,}/i.test(v),
    "Enter a valid URL.",
  )
  .optional()
  .default("");

const optionalHeroImage = z
  .string()
  .trim()
  .max(500)
  .refine(
    (v) => !v || /^https:\/\//i.test(v) || v.startsWith("/images/") || v.startsWith("/media/"),
    "Hero image must be an uploaded media file, preset image, or HTTPS URL.",
  );

const websiteConfigSchema = z.object({
  templateId: z.enum(templateIds),
  published: z.boolean(),
  primaryColor: hexColorSchema,
  accentColor: hexColorSchema,
  typography: z.enum(["editorial", "modern", "classic"]),
  heroImageUrl: optionalHeroImage,
  heroHeadline: z.string().trim().min(3).max(120),
  heroDescription: z.string().trim().max(400),
  ctaText: z.string().trim().min(2).max(40),
  featuredPropertyIds: z.array(z.string().trim().min(1).max(100)).max(12),
  sections: z.object({
    hero: z.boolean(),
    search: z.boolean(),
    featured: z.boolean(),
    latest: z.boolean(),
    categories: z.boolean(),
    about: z.boolean(),
    services: z.boolean(),
    team: z.boolean(),
    contact: z.boolean(),
  }),
  socialLinks: z.object({
    instagram: optionalUrlOrEmpty,
    facebook: optionalUrlOrEmpty,
    linkedin: optionalUrlOrEmpty,
    youtube: optionalUrlOrEmpty,
  }),
  footerNote: z.string().trim().max(160),
  customPhone: z.string().trim().max(30).optional().default(""),
  customWhatsApp: z.string().trim().max(30).optional().default(""),
  customEmail: z
    .string()
    .trim()
    .max(254)
    .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Enter a valid contact email.")
    .optional()
    .default(""),
});

const payloadSchema = z.object({
  config: websiteConfigSchema,
  logoUrl: z
    .string()
    .trim()
    .max(500)
    .refine(
      (v) => !v || /^https:\/\//i.test(v) || v.startsWith("/images/") || v.startsWith("/media/"),
      "Logo must be an uploaded media file or HTTPS URL.",
    )
    .optional(),
});

function hasValidOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  const host = request.headers.get("host");
  if (!host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export async function GET() {
  const user = await currentUser();
  if (!user || !user.agency_id) {
    return Response.json({ error: "Sign in to an agency account first." }, { status: 401 });
  }

  const admin = createSupabaseAdminClient();
  const { data: agency, error } = await admin
    .from("agencies")
    .select("id,name,public_catalog_slug,description,city,state,logo_url,features")
    .eq("id", user.agency_id)
    .maybeSingle();

  if (error || !agency) {
    return Response.json({ error: "Agency workspace not found." }, { status: 404 });
  }

  const featuresObj =
    agency.features && typeof agency.features === "object" && !Array.isArray(agency.features)
      ? (agency.features as Record<string, unknown>)
      : {};

  const config = await loadAgencyWebsiteConfig(
    user.agency_id,
    {
      name: agency.name || "",
      description: agency.description || "",
      city: agency.city || "",
      state: agency.state || "",
    },
    featuresObj,
  );

  return Response.json({ config, logoUrl: agency.logo_url || "" });
}

export async function POST(request: Request) {
  if (!hasValidOrigin(request)) {
    return Response.json({ error: "Invalid request origin." }, { status: 403 });
  }

  const user = await currentUser();
  if (!user || !user.agency_id) {
    return Response.json({ error: "Sign in to an agency account first." }, { status: 401 });
  }
  if (user.role !== "agency_admin") {
    return Response.json(
      { error: "Only agency administrators can publish or customize the agency website." },
      { status: 403 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = payloadSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return Response.json(
      { error: firstIssue?.message || "Invalid website settings." },
      { status: 400 },
    );
  }

  const admin = createSupabaseAdminClient();
  const { data: agency, error: fetchError } = await admin
    .from("agencies")
    .select("id,name,public_catalog_slug,description,city,state,features")
    .eq("id", user.agency_id)
    .maybeSingle();

  if (fetchError || !agency) {
    return Response.json({ error: "Agency workspace not found." }, { status: 404 });
  }

  try {
    const normalizedConfig = await saveAgencyWebsiteConfig({
      agencyId: user.agency_id,
      agencyMeta: {
        name: agency.name || "",
        description: agency.description || "",
        city: agency.city || "",
        state: agency.state || "",
      },
      config: parsed.data.config,
      logoUrl: parsed.data.logoUrl,
      actorId: user.id,
    });

    const slug = (agency.public_catalog_slug || "").trim() || agencySlug(agency.name || "");
    if (slug) {
      revalidatePath(`/${slug}`);
      revalidatePath(`/${slug}/properties`);
      revalidatePath(`/${slug}/about`);
      revalidatePath(`/${slug}/contact`);
    }
    revalidatePath("/dashboard/marketing/website");
    revalidatePath("/dashboard");

    return Response.json({
      ok: true,
      config: normalizedConfig,
      slug,
    });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Failed to save website settings." },
      { status: 500 },
    );
  }
}
