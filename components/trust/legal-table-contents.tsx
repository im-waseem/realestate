import styles from "./trust.module.css";

export type TocItem = {
  id: string;
  number: number;
  title: string;
};

export function LegalTableOfContents({ items }: { items: TocItem[] }) {
  return (
    <>
      <aside className={styles.tocSidebar} aria-label="Table of contents">
        <p className={styles.tocTitle}>On this page</p>
        <ol className={styles.tocList}>
          {items.map((item) => (
            <li key={item.id}>
              <a className={styles.tocLink} href={`#${item.id}`}>
                <span className={styles.tocNum}>{String(item.number).padStart(2, "0")}</span>
                <span>{item.title}</span>
              </a>
            </li>
          ))}
        </ol>
      </aside>

      <details className={styles.mobileToc}>
        <summary>
          <span>Table of contents ({items.length} sections)</span>
          <span aria-hidden="true">+</span>
        </summary>
        <ol className={styles.mobileTocList}>
          {items.map((item) => (
            <li key={item.id}>
              <a className={styles.tocLink} href={`#${item.id}`}>
                <span className={styles.tocNum}>{String(item.number).padStart(2, "0")}</span>
                <span>{item.title}</span>
              </a>
            </li>
          ))}
        </ol>
      </details>
    </>
  );
}
