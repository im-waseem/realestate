import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PlatformHeader } from "@/components/platform";
import { SiteFooter } from "@/components/site-footer";
import { PageBreadcrumb } from "@/components/trust/page-breadcrumb";
import { FEATURE_PAGES, getFeatureBySlug } from "@/lib/seo/features";
import { buildPageMetadata } from "@/lib/seo/metadata";
import {
  buildBreadcrumbSchema,
  buildFaqSchema,
  buildWebPageSchema,
  serializeJsonLd,
  wrapJsonLdGraph,
} from "@/lib/seo/structured-data";
import styles from "@/components/trust/trust.module.css";

export function generateStaticParams() {
  return FEATURE_PAGES.map((feature) => ({ slug: feature.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const feature = getFeatureBySlug(slug);
  if (!feature) {
    return { title: "Feature not found", robots: { index: false, follow: false } };
  }
  return buildPageMetadata({
    title: feature.metaTitle,
    description: feature.metaDescription,
    path: `/features/${feature.slug}`,
  });
}

export default async function FeatureDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const feature = getFeatureBySlug(slug);
  if (!feature) notFound();

  const jsonLd = wrapJsonLdGraph([
    buildBreadcrumbSchema([
      { name: "Home", path: "/" },
      { name: "Agency Software", path: "/features" },
      { name: feature.navLabel, path: `/features/${feature.slug}` },
    ]),
    buildWebPageSchema({
      path: `/features/${feature.slug}`,
      name: `${feature.metaTitle} | NammaBhoomi`,
      description: feature.metaDescription,
    }),
    ...(feature.faqs.length > 0 ? [buildFaqSchema(feature.faqs)] : []),
  ]);

  return (
    <div className={styles.pageShell} id="top">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />
      <PlatformHeader />
      <main className={styles.main} id="main-content" tabIndex={-1}>
        <PageBreadcrumb
          items={[
            { label: "Home", href: "/" },
            { label: "Agency Software", href: "/features" },
            { label: feature.navLabel },
          ]}
        />

        <header className={styles.heroCard}>
          <p className={styles.heroEyebrow}>{feature.eyebrow}</p>
          <h1 className={styles.heroTitle}>{feature.heroTitle}</h1>
          <p className={styles.heroLead}>{feature.heroLead}</p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 18 }}>
            <Link href="/register" className={styles.submitBtn}>
              Register Your Agency →
            </Link>
            <Link href="/features" className={styles.secondaryLink}>
              All Agency Software Features
            </Link>
          </div>
        </header>

        <section className={`${styles.cardGrid3} ${styles.sectionSpace}`} aria-label="Core capabilities">
          {feature.highlights.map((item) => (
            <article key={item.title} className={styles.infoCard}>
              <h3>{item.title}</h3>
              <p>{item.body}</p>
            </article>
          ))}
        </section>

        <section className={`${styles.editorialBand} ${styles.sectionSpace}`} aria-labelledby="workflow-heading">
          <p className="kicker" style={{ margin: "0 0 8px" }}>HOW IT WORKS IN NAMMABHOOMI</p>
          <h2 id="workflow-heading" style={{ fontFamily: "var(--serif)", fontSize: "clamp(24px, 3vw, 32px)", fontWeight: 500, margin: "0 0 14px" }}>
            Designed for daily agency operations
          </h2>
          <ol style={{ margin: 0, paddingLeft: 20, display: "grid", gap: 10, fontSize: 14.5, lineHeight: 1.7, color: "var(--nb-text-secondary)" }}>
            {feature.workflowSteps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </section>

        {feature.faqs.length > 0 && (
          <section className={`${styles.editorialBand} ${styles.sectionSpace}`} aria-labelledby="feature-faq-heading">
            <p className="kicker" style={{ margin: "0 0 8px" }}>FREQUENT QUESTIONS</p>
            <h2 id="feature-faq-heading" style={{ fontFamily: "var(--serif)", fontSize: 26, fontWeight: 500, margin: "0 0 14px" }}>
              Questions about {feature.navLabel}
            </h2>
            <div style={{ display: "grid", gap: 14 }}>
              {feature.faqs.map((item) => (
                <div key={item.question} style={{ paddingBottom: 12, borderBottom: "1px solid var(--nb-border)" }}>
                  <h3 style={{ margin: "0 0 6px", fontSize: 16, fontWeight: 600 }}>{item.question}</h3>
                  <p style={{ margin: 0, fontSize: 14, lineHeight: 1.65, color: "var(--nb-text-secondary)" }}>{item.answer}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className={styles.relatedStrip} aria-label="Related features and pages">
          <div>
            <p className="kicker" style={{ margin: "0 0 4px" }}>EXPLORE MORE</p>
            <strong style={{ fontSize: 15 }}>Related NammaBhoomi capabilities</strong>
          </div>
          <nav className={styles.relatedLinks} aria-label="Related links">
            {feature.relatedPaths.map((item) => (
              <Link key={item.href} href={item.href}>
                {item.label}
              </Link>
            ))}
          </nav>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
