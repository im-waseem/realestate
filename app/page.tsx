import type { Metadata } from "next";
import HomeClient from "./HomeClient";
import { currentUser } from "@/lib/auth";
import { DEMO_MODE } from "@/lib/demo/config";
import { BUSINESS_EMAIL } from "@/lib/site-config";
import { buildPageMetadata } from "@/lib/seo/metadata";
import { SEO_CONFIG } from "@/lib/seo/config";
import {
  buildOrganizationSchema,
  buildWebPageSchema,
  buildWebSiteSchema,
  serializeJsonLd,
  wrapJsonLdGraph,
} from "@/lib/seo/structured-data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = buildPageMetadata({
  absoluteTitle: SEO_CONFIG.defaultTitle,
  description: SEO_CONFIG.defaultDescription,
  path: "/",
});

export default async function HomePage() {
  let isAuthenticated = false;
  if (!DEMO_MODE) {
    try {
      const user = await currentUser();
      isAuthenticated = Boolean(user);
    } catch {
      isAuthenticated = false;
    }
  }

  const jsonLd = wrapJsonLdGraph([
    buildOrganizationSchema(),
    buildWebSiteSchema(),
    buildWebPageSchema({
      path: "/",
      name: SEO_CONFIG.defaultTitle,
      description: SEO_CONFIG.defaultDescription,
    }),
  ]);

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />
      <HomeClient
        year={new Date().getFullYear()}
        businessEmail={BUSINESS_EMAIL}
        isAuthenticated={isAuthenticated}
        workspaceHref="/dashboard"
        demoMode={DEMO_MODE}
      />
    </>
  );
}
