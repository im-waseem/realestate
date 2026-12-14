import styles from "@/app/landing.module.css";

const FLOATING_CARDS = [
  {
    id: "inventory",
    title: "Property Inventory",
    detail: "Sale, Rent & Lease · Sample",
    className: styles.heroFloatTopLeft,
    icon: (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
        <path d="m3 10.5 9-7.5 9 7.5M5 9.5V20h14V9.5" />
      </svg>
    ),
  },
  {
    id: "enquiry",
    title: "New Customer Enquiry",
    detail: "3 BHK · Indiranagar",
    className: styles.heroFloatTopRight,
    icon: (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
        <path d="M16 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2" />
        <circle cx="9.5" cy="7" r="3.5" />
        <path d="M19 8v6M22 11h-6" />
      </svg>
    ),
  },
  {
    id: "visit",
    title: "Site Visit Status",
    detail: "Scheduled · Agent assigned",
    className: styles.heroFloatBottomLeft,
    icon: (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
        <path d="M20 6 9 17l-5-5" />
      </svg>
    ),
  },
  {
    id: "activity",
    title: "Agency Activity",
    detail: "Storefront & CRM synced",
    className: styles.heroFloatBottomRight,
    icon: (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 12h4l3-7 4 14 3-7h4" />
      </svg>
    ),
  },
] as const;

export function FloatingMetricCards() {
  return (
    <>
      {FLOATING_CARDS.map((card) => (
        <div key={card.id} className={`${styles.heroFloatCard} ${card.className}`} aria-hidden="true">
          <span className={styles.floatIcon}>{card.icon}</span>
          <div className={styles.floatMeta}>
            <strong>{card.title}</strong>
            <span>{card.detail}</span>
          </div>
        </div>
      ))}
    </>
  );
}
