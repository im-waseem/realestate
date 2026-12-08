"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { UiIcon } from "@/components/ui-icon";
import styles from "./trust.module.css";

export type FaqItem = {
  id: string;
  category: string;
  question: string;
  answer: string;
};

export function FAQAccordion({ items }: { items: FaqItem[] }) {
  const categories = useMemo(
    () => ["All", ...Array.from(new Set(items.map((item) => item.category)))],
    [items],
  );
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string>(items[0]?.id || "");

  const filtered = useMemo(() => {
    const clean = query.trim().toLowerCase();
    return items.filter((item) => {
      const matchesCategory = selectedCategory === "All" || item.category === selectedCategory;
      const matchesQuery =
        !clean ||
        `${item.question} ${item.answer} ${item.category}`.toLowerCase().includes(clean);
      return matchesCategory && matchesQuery;
    });
  }, [items, query, selectedCategory]);

  const grouped = useMemo(() => {
    const groups = new Map<string, FaqItem[]>();
    for (const item of filtered) {
      const list = groups.get(item.category) || [];
      list.push(item);
      groups.set(item.category, list);
    }
    return [...groups.entries()];
  }, [filtered]);

  return (
    <div>
      <div className={styles.faqControls}>
        <div className={styles.faqSearchWrap}>
          <span className={styles.faqSearchIcon} aria-hidden="true">
            <UiIcon name="search" size={16} />
          </span>
          <input
            type="search"
            className={styles.faqSearchInput}
            aria-label="Search frequently asked questions"
            placeholder="Search questions (e.g., RERA, account deletion, listing, enquiry, scam)..."
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            maxLength={120}
          />
        </div>

        <div className={styles.faqTabs} role="group" aria-label="Filter FAQ by category">
          {categories.map((category) => (
            <button
              key={category}
              type="button"
              className={selectedCategory === category ? styles.faqTabActive : styles.faqTab}
              aria-pressed={selectedCategory === category}
              onClick={() => setSelectedCategory(category)}
            >
              {category}
            </button>
          ))}
        </div>
      </div>

      {grouped.length === 0 ? (
        <div className={styles.editorialBand} role="status">
          <h3 style={{ margin: "0 0 8px", fontFamily: "var(--serif)", fontSize: 22 }}>
            No matching questions
          </h3>
          <p style={{ margin: "0 0 16px", color: "var(--nb-text-secondary)" }}>
            Try another keyword or clear your filters. If you need direct help, send us a message.
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            <button
              type="button"
              className={styles.secondaryLink}
              onClick={() => {
                setQuery("");
                setSelectedCategory("All");
              }}
            >
              Reset filters
            </button>
            <Link href="/contact" className={styles.submitBtn}>
              Contact Support
            </Link>
          </div>
        </div>
      ) : (
        <div className={styles.faqGroups}>
          {grouped.map(([groupName, groupItems]) => (
            <section key={groupName} aria-label={groupName}>
              <h2 className={styles.faqGroupTitle}>{groupName}</h2>
              <div className={styles.accordionList}>
                {groupItems.map((item) => {
                  const isOpen = openId === item.id;
                  return (
                    <div className={styles.accordionItem} key={item.id}>
                      <button
                        type="button"
                        className={styles.accordionTrigger}
                        aria-expanded={isOpen}
                        aria-controls={`faq-panel-${item.id}`}
                        id={`faq-btn-${item.id}`}
                        onClick={() => setOpenId(isOpen ? "" : item.id)}
                      >
                        <span>{item.question}</span>
                        <span className={styles.accordionPlus} aria-hidden="true">
                          {isOpen ? "−" : "+"}
                        </span>
                      </button>
                      {isOpen && (
                        <div
                          id={`faq-panel-${item.id}`}
                          role="region"
                          aria-labelledby={`faq-btn-${item.id}`}
                          className={styles.accordionPanel}
                        >
                          {item.answer}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
