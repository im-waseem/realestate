"use client";

import { useState } from "react";
import styles from "@/app/landing.module.css";
import { FloatingMetricCards } from "./FloatingMetricCards";

type HeroTab = "overview" | "inventory" | "crm";

const ACTIVITY_SERIES = {
  enquiries: [14, 19, 17, 25, 28, 34, 39],
  properties: [9, 12, 14, 16, 19, 22, 24],
};

function sparkPath(values: number[], width: number, height: number) {
  const max = Math.max(1, ...values);
  const pad = 8;
  return values
    .map((v, i) => {
      const x = pad + (i / Math.max(1, values.length - 1)) * (width - pad * 2);
      const y = height - pad - (v / max) * (height - pad * 2);
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
}

export function DashboardHeroPreview() {
  const [activeTab, setActiveTab] = useState<HeroTab>("overview");
  const enqPath = sparkPath(ACTIVITY_SERIES.enquiries, 320, 96);
  const propPath = sparkPath(ACTIVITY_SERIES.properties, 320, 96);

  return (
    <div className={styles.heroShowcaseStage}>
      {/* Focal illumination directly beneath & behind the hero dashboard */}
      <div className={styles.heroFrameAura} aria-hidden="true" />
      <div className={styles.heroFrameRimGlow} aria-hidden="true" />

      <FloatingMetricCards />

      <div className={`${styles.browserFrame} ${styles.heroWideFrame}`}>
        <div className={styles.browserTopbar}>
          <div className={styles.browserDots} aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
          <span className={styles.browserAddress}>nammabhoomi.in/dashboard</span>
          <div className={styles.uiPills} role="tablist" aria-label="Dashboard workspace preview tabs">
            {[
              { id: "overview" as const, label: "Overview" },
              { id: "inventory" as const, label: "Inventory" },
              { id: "crm" as const, label: "Enquiry CRM" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                className={`${styles.uiPillBtn} ${activeTab === tab.id ? styles.uiPillBtnActive : ""}`}
                onClick={() => setActiveTab(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <span className={styles.sampleTag}>Illustrative workspace</span>
        </div>

        <div className={styles.uiBody}>
          <div className={styles.heroWorkspaceGrid}>
            {/* Left workspace sidebar */}
            <aside className={styles.uiSidebar} aria-label="Workspace navigation preview">
              {[
                { id: "overview" as const, label: "Overview" },
                { id: "inventory" as const, label: "Properties" },
                { id: "crm" as const, label: "Enquiries" },
              ].map((nav) => (
                <button
                  key={nav.id}
                  type="button"
                  onClick={() => setActiveTab(nav.id)}
                  className={`${styles.uiNavItem} ${activeTab === nav.id ? styles.uiNavItemActive : ""}`}
                >
                  <span>{nav.label}</span>
                </button>
              ))}
              {["Team", "Deals", "Storefront", "Reports", "Settings"].map((label) => (
                <div key={label} className={styles.uiNavItem} aria-hidden="true">
                  <span>{label}</span>
                </div>
              ))}
            </aside>

            {/* Main interactive dashboard viewport */}
            <div style={{ display: "grid", gap: 12, minWidth: 0 }}>
              {activeTab === "overview" && (
                <>
                  <div className={styles.uiKpiRow}>
                    <div className={styles.uiKpiCard}>
                      <small>Property Inventory</small>
                      <strong>24</strong>
                      <span>18 published · 6 private</span>
                    </div>
                    <div className={styles.uiKpiCard}>
                      <small>Open Enquiries</small>
                      <strong>38</strong>
                      <span>6-stage CRM active</span>
                    </div>
                    <div className={styles.uiKpiCard}>
                      <small>Site Visits</small>
                      <strong>9</strong>
                      <span>Scheduled this week</span>
                    </div>
                    <div className={styles.uiKpiCard}>
                      <small>Deals &amp; Commission</small>
                      <strong>5</strong>
                      <span>Tracked in register</span>
                    </div>
                  </div>

                  <div className={styles.heroChartsSplit}>
                    <div className={styles.uiSubPanel}>
                      <div className={styles.uiSubHead}>
                        <strong>Property &amp; enquiry activity</strong>
                        <span className={styles.statusBadge}>Sample 30D trend</span>
                      </div>
                      <svg
                        viewBox="0 0 320 96"
                        style={{ width: "100%", height: 92, overflow: "visible" }}
                        role="img"
                        aria-label="Illustrative property and enquiry trend line chart"
                      >
                        {[22, 48, 74].map((y) => (
                          <line
                            key={y}
                            x1="6"
                            y1={y}
                            x2="314"
                            y2={y}
                            stroke="var(--lp-glass-border)"
                            strokeDasharray="3 4"
                          />
                        ))}
                        <path
                          d={`${enqPath} L312,92 L8,92 Z`}
                          fill="var(--lp-lime-soft)"
                        />
                        <path
                          d={enqPath}
                          fill="none"
                          stroke="var(--lp-lime)"
                          strokeWidth="2.6"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                        <path
                          d={propPath}
                          fill="none"
                          stroke="var(--lp-text-secondary)"
                          strokeWidth="1.9"
                          strokeDasharray="4 3"
                          strokeLinecap="round"
                        />
                      </svg>
                      <div style={{ display: "flex", gap: 14, fontSize: 10.5, color: "var(--lp-text-secondary)" }}>
                        <span style={{ color: "var(--lp-lime-text)", fontWeight: 700 }}>● Enquiries</span>
                        <span>--- Published Listings</span>
                      </div>
                    </div>

                    <div className={styles.uiSubPanel}>
                      <div className={styles.uiSubHead}>
                        <strong>Recent enquiries</strong>
                        <span className={`${styles.statusBadge} ${styles.statusBadgeLime}`}>CRM Live</span>
                      </div>
                      <div className={styles.uiList}>
                        {[
                          { name: "Ananya R.", prop: "3 BHK · Indiranagar", stage: "Visit scheduled", lime: true },
                          { name: "Karan S.", prop: "Office · MG Road", stage: "Negotiating", lime: false },
                          { name: "Meera N.", prop: "Corner Plot · Whitefield", stage: "New", lime: true },
                        ].map((item) => (
                          <div className={styles.uiListRow} key={item.name}>
                            <div className={styles.uiListMeta}>
                              <strong>{item.name}</strong>
                              <span>{item.prop}</span>
                            </div>
                            <span className={`${styles.statusBadge} ${item.lime ? styles.statusBadgeLime : ""}`}>
                              {item.stage}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </>
              )}

              {activeTab === "inventory" && (
                <div className={styles.uiSubPanel}>
                  <div className={styles.uiSubHead}>
                    <strong>Agency property inventory (sample records)</strong>
                    <span className={`${styles.statusBadge} ${styles.statusBadgeLime}`}>Owner contacts private</span>
                  </div>
                  <div className={styles.uiList}>
                    {[
                      { title: "3 BHK Garden Apartment · ₹1.85 Cr", meta: "Residential · Sale · Indiranagar · A-Khata", status: "Published", lime: true },
                      { title: "Grade-A Office Suite · ₹1.45 L/mo", meta: "Commercial · Lease · MG Road · Floor 4", status: "Published", lime: true },
                      { title: "Courtyard Villa · ₹95,000/mo", meta: "Residential · Rent · Whitefield · Semi-furnished", status: "Draft", lime: false },
                      { title: "Corner Residential Plot · ₹1.10 Cr", meta: "Land · Sale · Sarjapur Road · 2,400 sq ft", status: "Published", lime: true },
                    ].map((row) => (
                      <div className={styles.uiListRow} key={row.title}>
                        <div className={styles.uiListMeta}>
                          <strong>{row.title}</strong>
                          <span>{row.meta}</span>
                        </div>
                        <span className={`${styles.statusBadge} ${row.lime ? styles.statusBadgeLime : ""}`}>
                          {row.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeTab === "crm" && (
                <div className={styles.uiSubPanel}>
                  <div className={styles.uiSubHead}>
                    <strong>Enquiry pipeline stages</strong>
                    <span className={styles.statusBadge}>Tenant-isolated</span>
                  </div>
                  <div className={styles.heroCrmMiniGrid}>
                    {[
                      { stage: "New", count: 6, sample: "Divya I. · QR Storefront" },
                      { stage: "Contacted", count: 8, sample: "Rahul M. · Website" },
                      { stage: "Visit scheduled", count: 5, sample: "Fatima N. · Indiranagar" },
                      { stage: "Negotiating", count: 4, sample: "Karan S. · MG Road" },
                      { stage: "Closed", count: 9, sample: "Rohan D. · HSR Layout" },
                      { stage: "Lost", count: 6, sample: "Pooja R. · Archived" },
                    ].map((col, idx) => (
                      <div key={col.stage} className={styles.uiKpiCard} style={{ padding: 10 }}>
                        <small>{col.stage}</small>
                        <strong>{col.count}</strong>
                        <span style={{ color: idx < 4 ? "var(--lp-lime-text)" : "var(--lp-text-muted)" }}>
                          {col.sample}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
