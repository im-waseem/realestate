import { currentUser } from "@/lib/auth";
import { getWebsiteTemplate, WEBSITE_TEMPLATES } from "@/lib/agency-website/templates";
import type { AgencyWebsiteConfig, WebsiteTemplateId } from "@/lib/agency-website/types";
import type { PublicAgencyProfile } from "@/lib/public-agency";

const VALID_TEMPLATE_IDS = new Set<string>(WEBSITE_TEMPLATES.map((t) => t.id));

export async function resolveWebsitePageContext(
  agency: PublicAgencyProfile,
  requestedPreviewTemplate?: string,
): Promise<{
  isStaffViewer: boolean;
  previewTemplateId: WebsiteTemplateId | null;
  effectiveConfig: AgencyWebsiteConfig;
}> {
  let isStaffViewer = false;
  try {
    const user = await currentUser();
    isStaffViewer = Boolean(
      user && (user.role === "super_admin" || user.agency_id === agency.id),
    );
  } catch {
    isStaffViewer = false;
  }

  const candidate = String(requestedPreviewTemplate || "").trim();
  const previewTemplateId =
    isStaffViewer && VALID_TEMPLATE_IDS.has(candidate)
      ? (candidate as WebsiteTemplateId)
      : null;

  if (!previewTemplateId || previewTemplateId === agency.websiteConfig.templateId) {
    return {
      isStaffViewer,
      previewTemplateId,
      effectiveConfig: agency.websiteConfig,
    };
  }

  const tpl = getWebsiteTemplate(previewTemplateId);
  return {
    isStaffViewer,
    previewTemplateId,
    effectiveConfig: {
      ...agency.websiteConfig,
      templateId: tpl.id,
      primaryColor: tpl.defaultPrimaryColor,
      accentColor: tpl.defaultAccentColor,
      typography: tpl.defaultTypography,
      heroImageUrl: tpl.defaultHeroImage,
      ctaText: tpl.defaultCtaText,
    },
  };
}
