"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { GuideArticle } from "@/lib/real-estate-guide";
import styles from "./guide.module.css";

export function GuideIndex({ articles }: { articles: Pick<GuideArticle, "number" | "title" | "slug" | "excerpt" | "searchText">[] }) {
  const [query, setQuery] = useState("");
  const filteredArticles = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("en-IN");
    return normalized ? articles.filter((article) => `${article.title} ${article.searchText}`.toLocaleLowerCase("en-IN").includes(normalized)) : articles;
  }, [articles, query]);

  return <>
    <label className={styles.searchLabel} htmlFor="guide-search">Search the guide
      <input id="guide-search" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Try khata, EC, stamp duty, RERA..." />
    </label>
    <p className={styles.resultCount} aria-live="polite">{filteredArticles.length} {filteredArticles.length === 1 ? "article" : "articles"}</p>
    {filteredArticles.length ? <div className={styles.articleGrid}>{filteredArticles.map((article) => <Link className={styles.articleCard} href={`/guide/${article.slug}`} key={article.slug}>
      <span className={styles.articleNumber}>{String(article.number).padStart(2, "0")}</span>
      <h2>{article.title.replace(/^\d+\.\s*/, "")}</h2>
      <p>{article.excerpt}</p>
      <span className={styles.readLink}>Read article <span aria-hidden="true">→</span></span>
    </Link>)}</div> : <div className={styles.noResults}><h2>No matching articles</h2><p>Try another word, such as “RTC”, “RERA” or “registration”.</p></div>}
  </>;
}
