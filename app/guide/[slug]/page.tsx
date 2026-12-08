import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MarkdownContent } from "@/components/guide/markdown-content";
import { SiteFooter } from "@/components/site-footer";
import { ThemeToggle } from "@/components/theme-toggle";
import styles from "@/components/guide/guide.module.css";
import { getGuideArticle, getGuideArticles } from "@/lib/real-estate-guide";

export function generateStaticParams() {
  return getGuideArticles().map((article) => ({ slug: article.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const article = getGuideArticle(slug);
  if (!article) return { title: "Article not found" };
  return {
    title: article.title.replace(/^\d+\.\s*/, ""),
    description: article.excerpt,
    alternates: { canonical: `/guide/${article.slug}` },
  };
}

export default async function GuideArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const articles = getGuideArticles();
  const articleIndex = articles.findIndex((item) => item.slug === slug);
  if (articleIndex < 0) notFound();
  const article = articles[articleIndex];
  const previous = articles[articleIndex - 1];
  const next = articles[articleIndex + 1];

  return <main className={styles.page}>
    <header className={styles.topbar}><Link href="/" className={styles.brand}>NAMMA BOOMI <span>PROPERTY GUIDE</span></Link><div style={{ display: "flex", alignItems: "center", gap: 12 }}><ThemeToggle compact /><Link href="/guide" className={styles.homeLink}>All guide articles</Link></div></header>
    <div className={styles.articleLayout}>
      <aside className={styles.articleSidebar} aria-label="Guide navigation">
        <Link className={styles.backToGuide} href="/guide">← All articles</Link>
        <p className={styles.eyebrow}>KARNATAKA PROPERTY GUIDE</p>
        <nav>{articles.map((item) => <Link aria-current={item.slug === article.slug ? "page" : undefined} className={item.slug === article.slug ? styles.currentArticle : undefined} href={`/guide/${item.slug}`} key={item.slug}>{item.title}</Link>)}</nav>
      </aside>
      <article className={styles.article}>
        <p className={styles.eyebrow}>ARTICLE {String(article.number).padStart(2, "0")} OF {articles.length}</p>
        <h1>{article.title.replace(/^\d+\.\s*/, "")}</h1>
        <div className={styles.articleDisclaimer}>This is general information, not legal advice. Verify current rules and portal details with official sources.</div>
        <MarkdownContent markdown={article.body} />
        <nav className={styles.articlePager} aria-label="Previous and next articles">
          {previous ? <Link href={`/guide/${previous.slug}`}><small>PREVIOUS</small><span>← {previous.title.replace(/^\d+\.\s*/, "")}</span></Link> : <span />}
          {next ? <Link href={`/guide/${next.slug}`}><small>NEXT</small><span>{next.title.replace(/^\d+\.\s*/, "")} →</span></Link> : <span />}
        </nav>
      </article>
    </div>
    <SiteFooter />
  </main>;
}
