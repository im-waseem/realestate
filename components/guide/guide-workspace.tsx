"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { GuideArticle } from "@/lib/real-estate-guide";
import { UiIcon, type UiIconName } from "@/components/ui-icon";
import { MarkdownContent } from "./markdown-content";
import styles from "./guide.module.css";

const categories = ["All topics", "Buying & selling", "Land & records", "Approvals & documents", "Basics & costs"] as const;
type GuideCategory = (typeof categories)[number];

const portals = {
  bhoomi: { label: "Open RTC & mutation search (Bhoomi)", shortLabel: "RTC / mutation · Bhoomi", href: "https://landrecords.karnataka.gov.in/" },
  kaveri: { label: "Open EC & certified deed search (Kaveri)", shortLabel: "EC / deed · Kaveri", href: "https://kaverionline.karnataka.gov.in/" },
  rera: { label: "Open project & agent verification (K-RERA)", shortLabel: "Project check · K-RERA", href: "https://rera.karnataka.gov.in/" },
  aasthi: { label: "Check Bengaluru A/B-Khata & e-Khata status", shortLabel: "A/B-Khata · e-Aasthi", href: "https://bbmpeaasthi.karnataka.gov.in/citizen_core/VerticalKhataStatus" },
  aasthiServices: { label: "Open e-Aasthi Khata services", shortLabel: "Khata services · e-Aasthi", href: "https://bbmpeaasthi.karnataka.gov.in/" },
  eswathu: { label: "Open village Form 9 / Form 11B services (e-Swathu)", shortLabel: "Form 9/11B · e-Swathu", href: "https://eswathu.karnataka.gov.in/" },
} as const;

function cleanTitle(title: string) {
  return title.replace(/^\d+\.\s*/, "");
}

function categoryFor(article: GuideArticle): GuideCategory {
  if (["how-to-buy", "how-to-sell", "buying-agricultural-land", "special-cases", "agency-guide"].includes(article.slug)) return "Buying & selling";
  if (["land-records-explained", "khata-explained", "after-registration", "portal-search-playbook"].includes(article.slug)) return "Land & records";
  if (["cc-oc-dc-explained", "land-conversion", "documents-checklist", "rera-karnataka", "red-flags", "laws-and-authorities", "verification-notes"].includes(article.slug)) return "Approvals & documents";
  return "Basics & costs";
}

function TopicIllustration({ kind }: { kind: "home" | "records" | "approval" | "basics" }) {
  const tone = { home: styles.topicIllustrationHome, records: styles.topicIllustrationRecords, approval: styles.topicIllustrationApproval, basics: styles.topicIllustrationBasics }[kind];
  return <span className={`${styles.topicIllustration} ${tone}`} aria-hidden="true">
    <svg viewBox="0 0 64 64" fill="none">
      {kind === "home" && <><path d="m10 30 22-18 22 18v23H10V30Z" /><path d="M25 53V37h14v16M18 32h8m12 0h8" /><path className={styles.topicIllustrationAccent} d="m10 30 22-18 22 18" /></>}
      {kind === "records" && <><path d="M18 10h21l9 9v35H18V10Z" /><path d="M39 10v11h10M25 29h16M25 36h16M25 43h10" /><circle className={styles.topicIllustrationAccent} cx="44" cy="44" r="10" /><path d="m41 44 2 2 4-5" /></>}
      {kind === "approval" && <><path d="M32 9 52 17v14c0 13-8 21-20 25C20 52 12 44 12 31V17l20-8Z" /><path className={styles.topicIllustrationAccent} d="m23 32 6 6 13-14" /></>}
      {kind === "basics" && <><circle cx="30" cy="31" r="21" /><path d="M30 18v27m8-20c-2-3-5-4-9-4-5 0-8 3-8 6 0 10 18 4 18 13 0 4-4 7-9 7-4 0-8-2-10-5" /><path className={styles.topicIllustrationAccent} d="M45 47h9" /></>}
    </svg>
  </span>;
}

function quickLinks(toolsEnabled: boolean): { title: string; body: string; href: string; icon: UiIconName; kind: string }[] {
  return [
    { title: "Find a home", body: "Search properties for sale", href: "/properties?intent=sale", icon: "home", kind: "home" },
    { title: "Find a rental", body: "Browse available rentals", href: "/properties?intent=rent", icon: "search", kind: "records" },
    { title: "Add a listing", body: "Create or update a property", href: "/dashboard/properties/new", icon: "plus", kind: "approval" },
    ...(toolsEnabled ? [{ title: "Estimate costs", body: "Open property calculators", href: "/dashboard/tools", icon: "loans" as UiIconName, kind: "basics" }] : []),
  ];
}

const documentStages = [
  {
    title: "Seller & property papers", caption: "Ask the seller or builder for these before paying an advance.", icon: "01",
    items: [
      "Current sale deed and earlier deeds showing the ownership chain",
      "Encumbrance Certificate (EC) for the relevant period, plus a recent EC",
      "Khata certificate and extract, e-Khata, or village Form 9 / Form 11B",
      "Latest property tax paid receipt",
      "Agricultural land: RTC / Pahani and mutation records",
      "If land was converted: conversion order or proof",
      "Approved layout and sanctioned building plan; Completion Certificate (CC) / Occupancy Certificate (OC), where applicable",
      "Electricity and water bills; no-dues statements",
      "If mortgaged: loan closure letter and release of original documents",
      "Apartment: builder or society NOC and maintenance dues statement",
      "Seller ID, address proof, PAN, photos, and consent from co-owners / legal heirs where applicable",
    ],
  },
  {
    title: "Buyer documents", caption: "Keep identity and payment details ready for the agreement and registration.", icon: "02",
    items: [
      "PAN and identity proof (Aadhaar where accepted by the authority)",
      "Passport-size photos and address proof",
      "Bank details for traceable payment",
      "If using a loan: bank sanction letter and lender document list",
      "NRI buyer: passport, visa / OCI, overseas address, and NRE / NRO account details",
    ],
  },
  {
    title: "Registration day", caption: "Confirm the final requirements with the Sub-Registrar and your advocate.", icon: "03",
    items: [
      "Final sale deed reviewed by your advocate",
      "Stamp duty and registration fee payment receipt",
      "Buyer, seller, and witness IDs and photos",
      "Original title documents for verification",
      "PAN or Form 60 for the parties, as applicable",
      "Applicable property record: e-Khata, Form 9 / 11B, or RTC",
    ],
  },
  {
    title: "After purchase: update records", caption: "Keep proof that ownership and service records have been updated.", icon: "04",
    items: [
      "Registered sale deed and registration receipt",
      "Khata transfer or land mutation application acknowledgement",
      "Updated e-Khata or RTC showing the new owner, as applicable",
      "Updated property tax account and latest receipt",
      "Electricity, water, gas, and apartment association records transferred",
    ],
  },
] as const;

const propertyTypeChecks = [
  ["Plot in a layout", "Layout approval, land conversion, site release, A-Khata record, and boundary details."],
  ["Under-construction flat", "RERA project number, sanctioned plan, CC where applicable, agreement, payment schedule, and lender approvals."],
  ["Ready flat", "OC, individual Khata, association dues, parking allotment, and undivided share (UDS)."],
  ["Independent house", "Sanctioned plan, OC where required, Khata, tax receipts, and any plan deviations."],
  ["Agricultural land", "RTC, mutation, tenancy / ceiling / PTCL checks, and legal road access."],
  ["Village property", "Conversion record where applicable, Form 9, Form 11B, and Panchayat tax receipt."],
  ["Inherited property", "Death certificate, applicable legal-heir or probate record, and partition / release deeds."],
] as const;

function DocumentsChecklist({ checked, onToggle, onClear }: { checked: Record<string, boolean>; onToggle: (key: string) => void; onClear: () => void }) {
  const total = documentStages.reduce((sum, stage) => sum + stage.items.length, 0);
  const completed = Object.values(checked).filter(Boolean).length;
  return <section className={styles.documentsChecklist} aria-label="Property documents checklist">
    <div className={styles.documentsChecklistIntro}>
      <span className={styles.documentsChecklistIllustration} aria-hidden="true">
        <svg viewBox="0 0 72 72" fill="none"><path d="M19 9h25l10 10v43H19V9Z"/><path d="M44 9v12h10M27 31h19m-19 8h19m-19 8h13"/><circle cx="49" cy="51" r="12"/><path d="m44 51 4 4 7-8"/></svg>
      </span>
      <div><span className={styles.guideWelcomeEyebrow}>YOUR DOCUMENT ROADMAP</span><h3>What to collect and what to update</h3><p>Use this as a preparation list. Not every item applies to every property; ask your advocate and the relevant authority to confirm.</p></div>
      <div className={styles.documentsProgress}><strong>{completed}<small> / {total}</small></strong><span>checked</span><div><i style={{ width: `${total ? Math.min(100, (completed / total) * 100) : 0}%` }} /></div></div>
    </div>
    <div className={styles.documentStageGrid}>{documentStages.map((stage) => <section className={styles.documentStage} key={stage.title}>
      <div className={styles.documentStageHeading}><span>{stage.icon}</span><div><h4>{stage.title}</h4><p>{stage.caption}</p></div></div>
      <ul>{stage.items.map((item, index) => {
        const key = `${stage.icon}-${index}`;
        return <li key={key}><label><input type="checkbox" checked={Boolean(checked[key])} onChange={() => onToggle(key)} /><span>{item}</span></label></li>;
      })}</ul>
    </section>)}</div>
    <details className={styles.propertyTypeChecklist}>
      <summary><span>Extra checks by property type</span><span>Plots, flats, houses, agricultural land, inheritance <b aria-hidden="true">⌄</b></span></summary>
      <div>{propertyTypeChecks.map(([title, description]) => <article key={title}><span aria-hidden="true">✓</span><p><strong>{title}</strong><small>{description}</small></p></article>)}</div>
    </details>
    {completed > 0 && <button className={styles.clearChecklist} type="button" onClick={onClear}>Clear checked items</button>}
  </section>;
}

function contextualLinks(slug: string, toolsEnabled: boolean) {
  if (slug === "how-to-buy") return [
    { label: "Browse properties for sale", href: "/properties?intent=sale" },
    { label: "Search official records", href: portals.bhoomi.href, external: true },
  ];
  if (slug === "how-to-sell" || slug === "agency-guide") return [{ label: "Create a property listing", href: "/dashboard/properties/new" }];
  if (slug === "land-records-explained" || slug === "buying-agricultural-land") return [
    { label: portals.bhoomi.label, href: portals.bhoomi.href, external: true },
    { label: portals.kaveri.label, href: portals.kaveri.href, external: true },
  ];
  if (slug === "khata-explained" || slug === "after-registration") return [
    { label: portals.aasthi.label, href: portals.aasthi.href, external: true },
    { label: portals.aasthiServices.label, href: portals.aasthiServices.href, external: true },
    { label: portals.eswathu.label, href: portals.eswathu.href, external: true },
  ];
  if (slug === "rera-karnataka") return [{ label: portals.rera.label, href: portals.rera.href, external: true }];
  if (slug === "costs-and-stamp-duty") return toolsEnabled
    ? [{ label: "Open property calculators", href: "/dashboard/tools" }, { label: "Check official registration services", href: portals.kaveri.href, external: true }]
    : [{ label: "Check official registration services", href: portals.kaveri.href, external: true }];
  if (slug === "documents-checklist") return [
    { label: "Check A/B-Khata & e-Khata status", href: portals.aasthi.href, external: true },
    { label: "Search EC & registered deeds", href: portals.kaveri.href, external: true },
    { label: "Search RTC & mutation", href: portals.bhoomi.href, external: true },
    { label: "Open village Form 9 / 11B services", href: portals.eswathu.href, external: true },
    { label: "Verify a new project", href: portals.rera.href, external: true },
  ];
  if (slug === "portal-search-playbook") return Object.values(portals).map(({ label, href }) => ({ label, href, external: true }));
  if (slug === "property-types-and-area-terms") return [{ label: "Search properties by type", href: "/properties" }];
  return [];
}

export function GuideWorkspace({ articles, toolsEnabled = false }: { articles: GuideArticle[]; toolsEnabled?: boolean }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<GuideCategory>("All topics");
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [checkedDocuments, setCheckedDocuments] = useState<Record<string, boolean>>({});
  const normalizedQuery = query.trim().toLocaleLowerCase("en-IN");
  const filteredArticles = useMemo(() => articles.filter((article) => {
    const matchesQuery = !normalizedQuery || `${article.title} ${article.searchText}`.toLocaleLowerCase("en-IN").includes(normalizedQuery);
    const matchesCategory = category === "All topics" || categoryFor(article) === category;
    return matchesQuery && matchesCategory;
  }), [articles, category, normalizedQuery]);
  const selectedIndex = articles.findIndex((article) => article.slug === selectedSlug);
  const selectedArticle = selectedIndex >= 0 ? articles[selectedIndex] : undefined;

  if (selectedArticle) {
    const previous = articles[selectedIndex - 1];
    const next = articles[selectedIndex + 1];
    const actions = contextualLinks(selectedArticle.slug, toolsEnabled);
    return <div className={styles.workspaceGuide}>
      <div className={styles.workspaceReaderTop}>
        <button type="button" className={styles.backToArticles} onClick={() => setSelectedSlug(null)}>← All guide topics</button>
        <span className={styles.workspaceArticleCount}>TOPIC {String(selectedArticle.number).padStart(2, "0")} OF {articles.length}</span>
      </div>
      <div className={styles.readerHeading}>
        <TopicIllustration kind={categoryFor(selectedArticle) === "Buying & selling" ? "home" : categoryFor(selectedArticle) === "Land & records" ? "records" : categoryFor(selectedArticle) === "Approvals & documents" ? "approval" : "basics"} />
        <div><span className={styles.readerCategory}>{categoryFor(selectedArticle)}</span><h2 className={styles.workspaceArticleTitle}>{cleanTitle(selectedArticle.title)}</h2></div>
      </div>
      <p className={styles.articleDisclaimer}>Plain-language guide · General information, not legal advice. Confirm current details with official sources.</p>
      {actions.length > 0 && <nav className={styles.topicActions} aria-label="Related actions">{actions.map((action) => action.external
        ? <a className={styles.topicActionLink} href={action.href} target="_blank" rel="noreferrer" key={action.label}>{action.label}<span aria-hidden="true">↗</span></a>
        : <Link className={styles.topicActionLink} href={action.href} key={action.label}>{action.label}<span aria-hidden="true">→</span></Link>)}</nav>}
      {selectedArticle.slug === "documents-checklist"
        ? <DocumentsChecklist checked={checkedDocuments} onToggle={(key) => setCheckedDocuments((current) => ({ ...current, [key]: !current[key] }))} onClear={() => setCheckedDocuments({})} />
        : <MarkdownContent markdown={selectedArticle.body} />}
      <div className={styles.workspaceArticlePager}>
        {previous ? <button type="button" onClick={() => setSelectedSlug(previous.slug)}>← {cleanTitle(previous.title)}</button> : <span />}
        {next ? <button type="button" onClick={() => setSelectedSlug(next.slug)}>{cleanTitle(next.title)} →</button> : <span />}
      </div>
    </div>;
  }

  const shortcuts = quickLinks(toolsEnabled);
  return <div className={styles.workspaceGuide}>
    <div className={styles.guideWelcome}>
      <div><span className={styles.guideWelcomeEyebrow}>A SIMPLE START</span><h3>What would you like to do?</h3><p>Choose a task for a direct link, or search the guide for a clear explanation.</p></div>
      <div className={styles.guideWelcomeArt} aria-hidden="true"><TopicIllustration kind="home" /><span className={styles.guideWelcomeSpark}>✦</span></div>
    </div>
    <div className={styles.guideQuickLinks} aria-label="Quick actions">{shortcuts.map((item) => <Link href={item.href} className={styles.guideQuickLink} key={item.title}>
      <span className={styles.quickLinkIcon} aria-hidden="true"><UiIcon name={item.icon} size={17} /></span>
      <span><strong>{item.title}</strong><small>{item.body}</small></span><span className={styles.quickLinkArrow} aria-hidden="true">→</span>
    </Link>)}</div>
    <div className={styles.officialSearches}>
      <div><span className={styles.officialSearchEyebrow}>OFFICIAL KARNATAKA SEARCHES</span><p>Go straight to a government record or project lookup.</p></div>
      <div className={styles.officialSearchLinks}>{Object.values(portals).map((portal) => <a href={portal.href} target="_blank" rel="noreferrer" key={portal.shortLabel}>{portal.shortLabel}<span aria-hidden="true">↗</span></a>)}</div>
    </div>
    <div className={styles.guideLibraryHeading}><div><span className={styles.guideWelcomeEyebrow}>BROWSE THE GUIDE</span><h3>Find an answer</h3></div><p>{articles.length} short topics, explained step by step.</p></div>
    <label className={styles.searchLabel} htmlFor="dashboard-guide-search">Search by topic or question
      <input id="dashboard-guide-search" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Try “check an EC”, “Khata”, or “stamp duty”" />
    </label>
    <div className={styles.guideCategoryFilters} role="group" aria-label="Filter topics">{categories.map((item) => <button type="button" key={item} className={category === item ? styles.guideCategoryActive : ""} aria-pressed={category === item} onClick={() => setCategory(item)}>{item}</button>)}</div>
    <p className={styles.resultCount} aria-live="polite">{filteredArticles.length} {filteredArticles.length === 1 ? "topic" : "topics"}{query.trim() ? ` matching “${query.trim()}”` : ""}</p>
    {filteredArticles.length ? <div className={styles.articleGrid}>{filteredArticles.map((article) => {
      const group = categoryFor(article);
      const kind = group === "Buying & selling" ? "home" : group === "Land & records" ? "records" : group === "Approvals & documents" ? "approval" : "basics";
      return <button className={`${styles.articleCard} ${styles.articleCardButton}`} type="button" onClick={() => setSelectedSlug(article.slug)} key={article.slug}>
        <span className={styles.topicCardTop}><TopicIllustration kind={kind} /><span className={styles.articleNumber}>{String(article.number).padStart(2, "0")}</span></span>
        <span className={styles.topicCardCategory}>{group}</span>
        <span className={styles.workspaceCardTitle}>{cleanTitle(article.title)}</span>
        <span className={styles.workspaceCardExcerpt}>{article.excerpt}</span>
        <span className={styles.readLink}>Read this topic <span aria-hidden="true">→</span></span>
      </button>;
    })}</div> : <div className={styles.noResults}><h3>No matching topics</h3><p>Try another phrase such as “RTC”, “RERA”, “owner documents”, or “registration fees”.</p><button type="button" onClick={() => { setQuery(""); setCategory("All topics"); }}>Clear search and filters</button></div>}
    <aside className={styles.workspaceDisclaimer}><strong>Use official sources for decisions</strong><p>This guide is general information, not legal advice. Check the latest information on official government portals and ask a property advocate to review title documents before paying.</p></aside>
  </div>;
}
