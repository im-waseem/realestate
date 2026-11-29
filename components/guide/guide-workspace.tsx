"use client";

import { useMemo, useState } from "react";
import type { GuideArticle } from "@/lib/real-estate-guide";
import { MarkdownContent } from "./markdown-content";
import styles from "./guide.module.css";

function cleanTitle(title: string) {
  return title.replace(/^\d+\.\s*/, "");
}

export function GuideWorkspace({ articles }: { articles: GuideArticle[] }) {
  const [query, setQuery] = useState("");
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const normalizedQuery = query.trim().toLocaleLowerCase("en-IN");
  const filteredArticles = useMemo(() => normalizedQuery
    ? articles.filter((article) => `${article.title} ${article.searchText}`.toLocaleLowerCase("en-IN").includes(normalizedQuery))
    : articles, [articles, normalizedQuery]);
  const selectedIndex = articles.findIndex((article) => article.slug === selectedSlug);
  const selectedArticle = selectedIndex >= 0 ? articles[selectedIndex] : undefined;

  if (selectedArticle) {
    const previous = articles[selectedIndex - 1];
    const next = articles[selectedIndex + 1];
    return <div className={styles.workspaceGuide}>
      <div className={styles.workspaceReaderTop}>
        <button type="button" className={styles.backToArticles} onClick={() => setSelectedSlug(null)}>← All guide articles</button>
        <span className={styles.workspaceArticleCount}>ARTICLE {String(selectedArticle.number).padStart(2, "0")} OF {articles.length}</span>
      </div>
      <h2 className={styles.workspaceArticleTitle}>{cleanTitle(selectedArticle.title)}</h2>
      <p className={styles.articleDisclaimer}>General information, not legal advice. Verify current rules and portal details with official sources.</p>
      <MarkdownContent markdown={selectedArticle.body} />
      <div className={styles.workspaceArticlePager}>
        {previous ? <button type="button" onClick={() => setSelectedSlug(previous.slug)}>← {cleanTitle(previous.title)}</button> : <span />}
        {next ? <button type="button" onClick={() => setSelectedSlug(next.slug)}>{cleanTitle(next.title)} →</button> : <span />}
      </div>
    </div>;
  }

  return <div className={styles.workspaceGuide}>
    <p className={styles.workspaceIntro}>Browse Karnataka property records, documents, approvals, buying, selling, and registration. Select an article to read it here without leaving the dashboard.</p>
    <label className={styles.searchLabel} htmlFor="dashboard-guide-search">Search the guide
      <input id="dashboard-guide-search" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Try khata, EC, stamp duty, RERA..." />
    </label>
    <p className={styles.resultCount} aria-live="polite">{filteredArticles.length} {filteredArticles.length === 1 ? "article" : "articles"}</p>
    {filteredArticles.length ? <div className={styles.articleGrid}>{filteredArticles.map((article) => <button className={`${styles.articleCard} ${styles.articleCardButton}`} type="button" aria-pressed={selectedSlug === article.slug} onClick={() => setSelectedSlug(article.slug)} key={article.slug}>
      <span className={styles.articleNumber}>{String(article.number).padStart(2, "0")}</span>
      <span className={styles.workspaceCardTitle}>{cleanTitle(article.title)}</span>
      <span className={styles.workspaceCardExcerpt}>{article.excerpt}</span>
      <span className={styles.readLink}>Read here <span aria-hidden="true">→</span></span>
    </button>)}</div> : <div className={styles.noResults}><h3>No matching articles</h3><p>Try another word, such as “RTC”, “RERA” or “registration”.</p></div>}
    <aside className={styles.workspaceDisclaimer}><strong>Before relying on a detail</strong><p>This guide is general information, not legal advice. Rules, fees, and government portals can change. Confirm current information on the official portal and ask a property advocate to review title documents before paying.</p></aside>
  </div>;
}
