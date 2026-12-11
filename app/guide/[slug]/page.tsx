import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MarkdownContent } from "@/components/guide/markdown-content";
import { PlatformHeader } from "@/components/platform";
import { SiteFooter } from "@/components/site-footer";
import { PageBreadcrumb } from "@/components/trust/page-breadcrumb";
import styles from "@/components/guide/guide.module.css";
import { getGuideArticle, getGuideArticles } from "@/lib/real-estate-guide";
import { buildPageMetadata } from "@/lib/seo/metadata";
import {
  buildArticleSchema,
  buildBreadcrumbSchema,
  serializeJsonLd,
  wrapJsonLdGraph,
} from "@/lib/seo/structured-data";

export function generateStaticParams() {
  return getGuideArticles().map((article) => ({ slug: article.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const article = getGuideArticle(slug);
  if (!article) return { title: "Article not found", robots: { index: false, follow: false } };
  return buildPageMetadata({
    title: article.title.replace(/^\d+\.\s*/, ""),
    description: article.excerpt,
    path: `/guide/${article.slug}`,
    ogType: "article",
  });
}

export default async function GuideArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const articles = getGuideArticles();
  const articleIndex = articles.findIndex((item) => item.slug === slug);
  if (articleIndex < 0) notFound();
  const article = articles[articleIndex];
  const cleanTitle = article.title.replace(/^\d+\.\s*/, "");
  const previous = articles[articleIndex - 1];
  const next = articles[articleIndex + 1];

  const jsonLd = wrapJsonLdGraph([
    buildBreadcrumbSchema([
      { name: "Home", path: "/" },
      { name: "Karnataka Property Guide", path: "/guide" },
      { name: cleanTitle, path: `/guide/${article.slug}` },
    ]),
    buildArticleSchema({
      title: cleanTitle,
      description: article.excerpt,
      path: `/guide/${article.slug}`,
      dateModified: "2026-11-29",
    }),
  ]);

  return (
    <main className={styles.page} id="top">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />
      <PlatformHeader />
      <div className={styles.articleLayout}>
        <aside className={styles.articleSidebar} aria-label="Guide navigation">
          <Link className={styles.backToGuide} href="/guide">
            ← All articles
          </Link>
          <p className={styles.eyebrow}>KARNATAKA PROPERTY GUIDE</p>
          <nav>
            {articles.map((item) => (
              <Link
                aria-current={item.slug === article.slug ? "page" : undefined}
                className={item.slug === article.slug ? styles.currentArticle : undefined}
                href={`/guide/${item.slug}`}
                key={item.slug}
              >
                {item.title}
              </Link>
            ))}
          </nav>
        </aside>
        <article className={styles.article}>
          <PageBreadcrumb
            items={[
              { label: "Home", href: "/" },
              { label: "Karnataka Guide", href: "/guide" },
              { label: cleanTitle },
            ]}
          />
          <p className={styles.eyebrow}>
            ARTICLE {String(article.number).padStart(2, "0")} OF {articles.length}
          </p>
          <h1>{cleanTitle}</h1>
          <div className={styles.articleDisclaimer}>
            This is general information, not legal advice. Verify current rules and portal details with official sources and consult a property advocate.
          </div>
          <MarkdownContent markdown={article.body} />
          <section
            style={{
              marginTop: 28,
              padding: "18px 20px",
              borderRadius: "var(--nb-radius-md)",
              border: "1px solid var(--nb-border)",
              background: "var(--nb-surface)",
              display: "flex",
              flexWrap: "wrap",
              gap: 10,
              alignItems: "center",
              justifyContent: "space-between",
            }}
            aria-label="Next steps on NammaBhoomi"
          >
            <strong style={{ fontSize: 14 }}>Explore NammaBhoomi</strong>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              <Link href="/properties/buy" className="btn small workspace-secondary">
                Properties for Sale
              </Link>
              <Link href="/properties/bengaluru" className="btn small workspace-secondary">
                Bengaluru Listings
              </Link>
              <Link href="/features/real-estate-tools" className="btn small workspace-secondary">
                Calculators &amp; Tools
              </Link>
              <Link href="/register" className="btn small">
                Register Agency →
              </Link>
            </div>
          </section>
          <nav className={styles.articlePager} aria-label="Previous and next articles">
            {previous ? (
              <Link href={`/guide/${previous.slug}`}>
                <small>PREVIOUS</small>
                <span>← {previous.title.replace(/^\d+\.\s*/, "")}</span>
              </Link>
            ) : (
              <span />
            )}
            {next ? (
              <Link href={`/guide/${next.slug}`}>
                <small>NEXT</small>
                <span>{next.title.replace(/^\d+\.\s*/, "")} →</span>
              </Link>
            ) : (
              <span />
            )}
          </nav>
        </article>
      </div>
      <SiteFooter />
    </main>
  );
}
