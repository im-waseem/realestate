"use client";

import { useState } from "react";
import { ScreenshotFrame, type ScreenshotMediaItem } from "@/components/landing/ScreenshotFrame";
import styles from "@/app/landing.module.css";

const HERO_VIEWS: ScreenshotMediaItem[] = [
  {
    id: "overview",
    label: "Agency Overview",
    src: "/images/product-showcase/agency-dashboard.png",
    alt: "NammaBhoomi agency overview dashboard showing property counts, enquiry pipeline stages, and commission summary for UrbanNest Realty",
    width: 1440,
    height: 900,
    url: "nammabhoomi.in/dashboard",
    badge: "UrbanNest Demo",
  },
  {
    id: "ai",
    label: "AI Studio",
    src: "/images/product-showcase/ai-overview.png",
    alt: "NammaBhoomi AI Studio overview displaying active customer threads, human handoff status, and pending approval actions",
    width: 1920,
    height: 907,
    url: "nammabhoomi.in/dashboard/ai",
    badge: "AI Assistant",
  },
  {
    id: "inventory",
    label: "Inventory",
    src: "/images/product-showcase/property-management.png",
    alt: "NammaBhoomi property inventory table managing apartments, villas, plots, and commercial listings",
    width: 1440,
    height: 900,
    url: "nammabhoomi.in/dashboard/properties",
    badge: "Property CRM",
  },
  {
    id: "crm",
    label: "Enquiry CRM",
    src: "/images/product-showcase/lead-management.png",
    alt: "NammaBhoomi enquiry CRM showing lead stages, assigned agents, and masked customer phone details",
    width: 1920,
    height: 907,
    url: "nammabhoomi.in/dashboard#leads",
    badge: "Lead Pipeline",
  },
];

export function DashboardHeroPreview() {
  const [activeTab, setActiveTab] = useState<string>("overview");
  const current = HERO_VIEWS.find((view) => view.id === activeTab) ?? HERO_VIEWS[0];

  return (
    <div className={styles.heroShowcaseStage}>
      <div className={styles.heroFrameAura} aria-hidden="true" />
      <div className={styles.heroFrameRimGlow} aria-hidden="true" />

      <ScreenshotFrame
        src={current.src}
        alt={current.alt}
        width={current.width}
        height={current.height}
        url={current.url}
        badge={current.badge}
        priority
        wideFrame
        tabs={HERO_VIEWS.map((view) => ({ id: view.id, label: view.label }))}
        activeTabId={current.id}
        onSelectTab={setActiveTab}
      />
    </div>
  );
}
