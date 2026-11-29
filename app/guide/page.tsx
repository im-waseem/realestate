import type { Metadata } from "next";
import Link from "next/link";
import { GuideIndex } from "@/components/guide/guide-index";
import styles from "@/components/guide/guide.module.css";
import { getGuideArticles } from "@/lib/real-estate-guide";

export const metadata: Metadata = {
  title: "Karnataka Real Estate Guide",
  description: "Plain-language guides to Karnataka property records, documents, approvals, buying, selling, and registration.",
  alternates: { canonical: "/guide" },
};

export default function GuidePage() {
  const articles = getGuideArticles();
  return <main className={styles.page}>
    <header className={styles.topbar}><Link href="/" className={styles.brand}>WASEEM REALTY <span>PROPERTY GUIDE</span></Link><Link href="/" className={styles.homeLink}>Back to home</Link></header>
    <section className={styles.hero}>
      <p className={styles.eyebrow}>KARNATAKA REAL ESTATE · BUY, SELL, DOCUMENTS</p>
      <h1>Understand the process.<br /><em>Protect your decision.</em></h1>
      <p className={styles.heroCopy}>A practical starting point for property records, approvals, documents, and the steps around a real estate transaction in Karnataka.</p>
      <div className={styles.heroMeta}><span>{articles.length} plain-language articles</span><span>Karnataka, with Bengaluru notes</span><span>Updated 29 November 2026</span></div>
    </section>
    <section className={styles.guideContent} aria-label="Guide articles">
      <div className={styles.sectionHeading}><div><p className={styles.eyebrow}>THE GUIDE</p><h2>Find the answer you need</h2></div><p>Use the search or browse all topics.</p></div>
      <GuideIndex articles={articles.map(({ number, title, slug, excerpt, searchText }) => ({ number, title, slug, excerpt, searchText }))} />
    </section>
    <aside className={styles.disclaimer}><strong>Before you rely on a detail</strong><p>This guide is general information, not legal advice. Rules, fees, and government portals can change. Confirm current information on the official portal and ask a property advocate to review title documents before paying.</p></aside>
    <footer className={styles.footer}><Link href="/">Waseem Realty</Link><span>Good homes. Good people.</span><Link href="/login">Agency sign in</Link></footer>
  </main>;
}
