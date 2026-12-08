"use client";

import styles from "./trust.module.css";

export function PrintButton() {
  return (
    <button
      type="button"
      className={styles.printButton}
      onClick={() => window.print()}
    >
      Print document
    </button>
  );
}
