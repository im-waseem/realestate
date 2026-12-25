import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { computeCompleteness, resolveDisplayStatus } from "@/components/dashboard/properties-workspace";
import { formatDateTime, formatShortDate } from "@/components/dashboard/shared/format";
import type { Property } from "@/lib/db";

const ROOT = process.cwd();

function readWorkspaceFile(relPath: string): string {
  return readFileSync(path.join(ROOT, relPath), "utf8");
}

describe("dashboard shell and properties workspace architecture", () => {
  it("enforces fixed 240px sidebar, 100dvh, sticky 64px topbar, full content width, and tablet/mobile drawer", () => {
    const css = readWorkspaceFile("components/dashboard/AppShell.module.css");

    expect(css).toContain("grid-template-columns: 240px minmax(0, 1fr);");
    expect(css).toContain("min-height: 100dvh;");
    expect(css).toContain("overflow-x: clip;");
    expect(css).toContain("width: 240px;");
    expect(css).toContain("height: 64px;");
    expect(css).toContain("max-width: none;");
    expect(css).toContain("@media (max-width: 1366px)");
    expect(css).toContain("@media (max-width: 1023px)");
  });

  it("removes nested outer shell, uses sticky table headers, 2-line title readability, and drawer filters", () => {
    const css = readWorkspaceFile("components/dashboard/properties-workspace.module.css");

    expect(css).not.toContain(".shell {");
    expect(css).toContain(".workspaceRoot");
    expect(css).toContain("top: 64px;");
    expect(css).toContain("min-height: 68px;");
    expect(css).toContain("-webkit-line-clamp: 2;");
    expect(css).toContain(".filterRailDrawerOpen");
    expect(css).toContain("@media (max-width: 767px)");
  });

  it("keeps sibling routes aligned with DashboardRouteShell currentPath", () => {
    const leadsNew = readWorkspaceFile("app/dashboard/leads/new/page.tsx");
    const tools = readWorkspaceFile("app/dashboard/tools/page.tsx");
    const imp = readWorkspaceFile("app/dashboard/import/page.tsx");
    const loading = readWorkspaceFile("app/dashboard/properties/loading.tsx");

    expect(leadsNew).toContain('currentPath="/dashboard/leads/new"');
    expect(tools).toContain('currentPath="/dashboard/tools"');
    expect(imp).toContain('currentPath="/dashboard/import"');
    expect(loading).toContain("PropertiesWorkspaceSkeleton");
  });

  it("maps display statuses and completeness scores accurately", () => {
    expect(resolveDisplayStatus({ status: "published", publicly_visible: true })).toBe("active");
    expect(resolveDisplayStatus({ status: "published", publicly_visible: false })).toBe("under_review");
    expect(resolveDisplayStatus({ status: "pending", publicly_visible: true })).toBe("under_review");
    expect(resolveDisplayStatus({ status: "draft", publicly_visible: false })).toBe("draft");
    expect(resolveDisplayStatus({ status: "rented", publicly_visible: true })).toBe("rented");
    expect(resolveDisplayStatus({ status: "sold", publicly_visible: false })).toBe("sold");

    const sampleProperty = {
      id: "p1",
      agency_id: "a1",
      title: "3 BHK Residence",
      intent: "buy",
      type: "Apartment",
      price: 12500000,
      area: 1650,
      beds: 3,
      baths: 3,
      locality: "Whitefield",
      city: "Bengaluru",
      address: "100 Main Road",
      lat: 12.97,
      lng: 77.75,
      description: "Spacious home with natural light",
      amenities: "Gym, Pool",
      images: ["https://example.com/1.jpg"],
      status: "published",
      publicly_visible: true,
    } as unknown as Property;

    expect(computeCompleteness(sampleProperty)).toBe(100);
    expect(
      computeCompleteness({
        ...sampleProperty,
        address: "",
        description: "",
        amenities: "",
        images: [],
      } as unknown as Property),
    ).toBe(50);
  });

  it("does not select dropped card_* or unmigrated property columns in dashboard projections", () => {
    const propsPage = readWorkspaceFile("app/dashboard/properties/page.tsx");
    const qrPage = readWorkspaceFile("app/dashboard/marketing/qr-poster/page.tsx");
    const secondary = readWorkspaceFile("components/dashboard/sections/SecondarySections.tsx");

    expect(propsPage).not.toMatch(/\.select\([^)]*(carpet_area|super_built_up_area|balconies|facing|possession_status|road_width_ft|negotiable)/);
    expect(qrPage).not.toMatch(/\.select\([^)]*(card_color|card_accent)/);
    expect(secondary).not.toMatch(/\.select\([^)]*(card_title|card_tagline|card_color|card_accent|card_font)/);
  });

  it("formats dashboard dates deterministically in Asia/Kolkata to avoid SSR/client hydration #418", () => {
    const lateUtcIso = "2026-12-24T20:00:00.000Z";
    expect(formatShortDate(lateUtcIso)).toBe("25 Dec 2026");
    expect(formatDateTime(lateUtcIso)).toContain("25/12/2026");
  });

  it("streams properties with Suspense, reuses DashboardShellSkeleton, and avoids legal/agency bloat", () => {
    const propsPage = readWorkspaceFile("app/dashboard/properties/page.tsx");
    const propsLoading = readWorkspaceFile("app/dashboard/properties/loading.tsx");

    expect(propsPage).toContain("<Suspense");
    expect(propsPage).not.toMatch(/\.from\("agencies"\)/);
    expect(propsPage).not.toMatch(/(khata_status|rera_status|survey_number|land_use)/);
    expect(propsLoading).toContain("DashboardShellSkeleton");
  });
});
