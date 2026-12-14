"use client";

import { useState } from "react";
import styles from "@/app/landing.module.css";

function PreviewBrowserFrame({
  url,
  badge = "Illustrative workspace",
  tilt = false,
  children,
}: {
  url: string;
  badge?: string;
  tilt?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={`${styles.browserFrame} ${tilt ? styles.heroBrowserTilt : ""}`}>
      <div className={styles.browserTopbar}>
        <div className={styles.browserDots} aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
        <span className={styles.browserAddress}>{url}</span>
        <span className={styles.sampleTag}>{badge}</span>
      </div>
      <div className={styles.uiBody}>{children}</div>
    </div>
  );
}

/* ==========================================================================
   HERO & SECTION A — AGENCY DASHBOARD PREVIEW
   ========================================================================== */

const TREND_DATA = {
  both: {
    enquiries: [14, 19, 17, 24, 29, 34, 38],
    properties: [8, 11, 13, 15, 18, 21, 24],
  },
  enquiries: {
    enquiries: [14, 19, 17, 24, 29, 34, 38],
    properties: [],
  },
  properties: {
    enquiries: [],
    properties: [8, 11, 13, 15, 18, 21, 24],
  },
};

function buildSparkPath(values: number[], width: number, height: number) {
  const max = Math.max(1, ...values);
  const pad = 6;
  return values
    .map((v, i) => {
      const x = pad + (i / Math.max(1, values.length - 1)) * (width - pad * 2);
      const y = height - pad - (v / max) * (height - pad * 2);
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
}

export function HeroDashboardPreview({ compact = false }: { compact?: boolean }) {
  const [series, setSeries] = useState<"both" | "enquiries" | "properties">("both");
  const active = TREND_DATA[series];

  const enqPath = active.enquiries.length ? buildSparkPath(active.enquiries, 260, 82) : "";
  const propPath = active.properties.length ? buildSparkPath(active.properties, 260, 82) : "";

  return (
    <div style={{ position: "relative" }}>
      <div className={compact ? styles.showcaseGlow : styles.heroGlowBehind} aria-hidden="true" />

      {!compact && (
        <>
          <div className={styles.floatCardTop} aria-hidden="true">
            <span className={styles.floatIcon}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
                <path d="M20 6 9 17l-5-5" />
              </svg>
            </span>
            <div className={styles.floatMeta}>
              <strong>Enquiry · Visit Scheduled</strong>
              <span>Assigned to agent · Indiranagar</span>
            </div>
          </div>

          <div className={styles.floatCardBottom} aria-hidden="true">
            <span className={styles.floatIcon}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="3" width="7" height="7" rx="1" />
                <rect x="14" y="3" width="7" height="7" rx="1" />
                <rect x="3" y="14" width="7" height="7" rx="1" />
                <path d="M14 14h3v3h-3zM19 14h2v2h-2zM14 19h2v2h-2zM18 18h3v3h-3z" />
              </svg>
            </span>
            <div className={styles.floatMeta}>
              <strong>Branded QR Storefront</strong>
              <span>Live agency catalog · Ready to share</span>
            </div>
          </div>
        </>
      )}

      <PreviewBrowserFrame url="nammabhoomi.in/dashboard" badge="Sample workspace" tilt={!compact}>
        <div className={styles.uiWorkspaceGrid}>
          <div className={styles.uiSidebar} aria-hidden="true">
            {[
              ["Overview", true],
              ["Properties", false],
              ["Enquiries", false],
              ["Team", false],
              ["Deals", false],
              ["Storefront", false],
              ["Reports", false],
            ].map(([label, isActive]) => (
              <div
                key={String(label)}
                className={`${styles.uiNavItem} ${isActive ? styles.uiNavItemActive : ""}`}
              >
                <span>{label}</span>
              </div>
            ))}
          </div>

          <div style={{ display: "grid", gap: 10 }}>
            <div className={styles.uiKpiRow}>
              <div className={styles.uiKpiCard}>
                <small>Inventory</small>
                <strong>24</strong>
                <span>18 published</span>
              </div>
              <div className={styles.uiKpiCard}>
                <small>Enquiries</small>
                <strong>38</strong>
                <span>12 active pipeline</span>
              </div>
              <div className={styles.uiKpiCard}>
                <small>Site Visits</small>
                <strong>9</strong>
                <span>Scheduled</span>
              </div>
              <div className={styles.uiKpiCard}>
                <small>Active Deals</small>
                <strong>5</strong>
                <span>Commission tracked</span>
              </div>
            </div>

            <div className={styles.uiChartsRow}>
              <div className={styles.uiSubPanel}>
                <div className={styles.uiSubHead}>
                  <strong>Workspace activity</strong>
                  <div className={styles.uiPills} role="group" aria-label="Toggle dashboard series">
                    {(["both", "enquiries", "properties"] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        className={`${styles.uiPillBtn} ${series === mode ? styles.uiPillBtnActive : ""}`}
                        onClick={() => setSeries(mode)}
                      >
                        {mode === "both" ? "All" : mode === "enquiries" ? "Enquiries" : "Listings"}
                      </button>
                    ))}
                  </div>
                </div>
                <svg viewBox="0 0 260 82" style={{ width: "100%", height: 78, overflow: "visible" }} role="img" aria-label="Illustrative agency activity chart">
                  {[20, 44, 68].map((y) => (
                    <line key={y} x1="4" y1={y} x2="256" y2={y} stroke="var(--lp-glass-border)" strokeDasharray="3 4" />
                  ))}
                  {enqPath && (
                    <path
                      d={enqPath}
                      fill="none"
                      stroke="var(--lp-lime)"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}
                  {propPath && (
                    <path
                      d={propPath}
                      fill="none"
                      stroke="var(--lp-text-secondary)"
                      strokeWidth="2"
                      strokeDasharray="4 3"
                      strokeLinecap="round"
                    />
                  )}
                </svg>
              </div>

              <div className={styles.uiSubPanel}>
                <div className={styles.uiSubHead}>
                  <strong>Recent enquiries</strong>
                  <span className={styles.statusBadge}>CRM</span>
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
          </div>
        </div>
      </PreviewBrowserFrame>
    </div>
  );
}

/* ==========================================================================
   SECTION B — PROPERTY MANAGEMENT PREVIEW
   ========================================================================== */

const SAMPLE_PROPERTIES = [
  { id: "p1", title: "3 BHK Garden Apartment", category: "Residential", intent: "Sale", loc: "Indiranagar, Bengaluru", price: "₹1.85 Cr", docs: "A-Khata · Photos (8)", published: true },
  { id: "p2", title: "Grade-A Office Suite", category: "Commercial", intent: "Lease", loc: "MG Road, Bengaluru", price: "₹1.45 L/mo", docs: "Commercial · Floor 4", published: true },
  { id: "p3", title: "Courtyard Villa", category: "Residential", intent: "Rent", loc: "Whitefield, Bengaluru", price: "₹95,000/mo", docs: "Furnished · Parking (2)", published: false },
  { id: "p4", title: "Corner Residential Plot", category: "Land", intent: "Sale", loc: "Sarjapur Road, Bengaluru", price: "₹1.10 Cr", docs: "RERA Noted · 2,400 sqft", published: true },
];

export function PropertyManagementPreview() {
  const [intentFilter, setIntentFilter] = useState<"All" | "Sale" | "Rent" | "Lease">("All");
  const [publishedMap, setPublishedMap] = useState<Record<string, boolean>>({
    p1: true,
    p2: true,
    p3: false,
    p4: true,
  });

  const rows = SAMPLE_PROPERTIES.filter((item) => intentFilter === "All" || item.intent === intentFilter);

  return (
    <div style={{ position: "relative" }}>
      <div className={styles.showcaseGlow} aria-hidden="true" />
      <PreviewBrowserFrame url="nammabhoomi.in/dashboard/properties" badge="Inventory preview">
        <div style={{ display: "grid", gap: 10 }}>
          <div className={styles.uiSubHead}>
            <div className={styles.uiPills} role="group" aria-label="Filter inventory by listing intent">
              {(["All", "Sale", "Rent", "Lease"] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  className={`${styles.uiPillBtn} ${intentFilter === tab ? styles.uiPillBtnActive : ""}`}
                  onClick={() => setIntentFilter(tab)}
                >
                  {tab}
                </button>
              ))}
            </div>
            <span className={styles.statusBadge}>Private owner records protected</span>
          </div>

          <div className={styles.uiList}>
            {rows.map((item) => {
              const isPublished = publishedMap[item.id] ?? item.published;
              return (
                <div className={styles.uiListRow} key={item.id}>
                  <div className={styles.uiListMeta}>
                    <strong>{item.title} · {item.price}</strong>
                    <span>{item.category} ({item.intent}) · {item.loc} · {item.docs}</span>
                  </div>
                  <div style={{ display: "inline-flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
                    <span className={`${styles.statusBadge} ${isPublished ? styles.statusBadgeLime : ""}`}>
                      {isPublished ? "Published" : "Private"}
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={isPublished}
                      aria-label={`Toggle public storefront visibility for ${item.title}`}
                      className={`${styles.switchTrack} ${isPublished ? styles.switchTrackOn : ""}`}
                      onClick={() => setPublishedMap((prev) => ({ ...prev, [item.id]: !isPublished }))}
                    >
                      <span className={styles.switchThumb} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </PreviewBrowserFrame>
    </div>
  );
}

/* ==========================================================================
   SECTION C — ENQUIRY CRM PREVIEW
   ========================================================================== */

const CRM_STAGES = [
  { id: "new", label: "New", items: [{ name: "Divya I.", property: "3 BHK Garden Flat", agent: "Sumaira K.", source: "QR Storefront" }] },
  { id: "contacted", label: "Contacted", items: [{ name: "Rahul M.", property: "Courtyard Villa", agent: "Arjun R.", source: "Website" }] },
  { id: "visit", label: "Visit scheduled", items: [{ name: "Fatima N.", property: "2 BHK Builder Floor", agent: "Sumaira K.", source: "Walk-in" }] },
  { id: "negotiating", label: "Negotiating", items: [{ name: "Karan S.", property: "Metro 2 BHK", agent: "Arjun R.", source: "Phone" }] },
  { id: "closed", label: "Closed", items: [{ name: "Rohan D.", property: "1 BHK HSR Layout", agent: "Nisha S.", source: "Referral" }] },
  { id: "lost", label: "Lost", items: [{ name: "Pooja R.", property: "Malleshwaram Flat", agent: "Nisha S.", source: "Website" }] },
];

export function EnquiryCrmPreview() {
  const [activeStage, setActiveStage] = useState("visit");
  const current = CRM_STAGES.find((stage) => stage.id === activeStage) || CRM_STAGES[0];

  return (
    <div style={{ position: "relative" }}>
      <div className={styles.showcaseGlow} aria-hidden="true" />
      <PreviewBrowserFrame url="nammabhoomi.in/dashboard#leads" badge="CRM pipeline">
        <div style={{ display: "grid", gap: 12 }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }} role="tablist" aria-label="CRM pipeline stages">
            {CRM_STAGES.map((stage) => {
              const selected = stage.id === activeStage;
              return (
                <button
                  key={stage.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  className={`${styles.uiPillBtn} ${selected ? styles.uiPillBtnActive : ""}`}
                  style={{
                    border: "1px solid var(--lp-glass-border)",
                    padding: "6px 10px",
                  }}
                  onClick={() => setActiveStage(stage.id)}
                >
                  {stage.label} ({stage.items.length})
                </button>
              );
            })}
          </div>

          <div className={styles.uiSubPanel}>
            <div className={styles.uiSubHead}>
              <strong>Stage: {current.label}</strong>
              <span className={`${styles.statusBadge} ${styles.statusBadgeLime}`}>Agent assigned</span>
            </div>
            <div className={styles.uiList}>
              {current.items.map((lead) => (
                <div className={styles.uiListRow} key={lead.name}>
                  <div className={styles.uiListMeta}>
                    <strong>{lead.name} — {lead.property}</strong>
                    <span>Source: {lead.source} · Assignee: {lead.agent}</span>
                  </div>
                  <span className={`${styles.statusBadge} ${styles.statusBadgeLime}`}>{current.label}</span>
                </div>
              ))}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: 4 }} aria-hidden="true">
              {CRM_STAGES.map((stage, idx) => {
                const activeIdx = CRM_STAGES.findIndex((s) => s.id === activeStage);
                const filled = idx <= activeIdx;
                return (
                  <div
                    key={stage.id}
                    style={{
                      height: 5,
                      borderRadius: 99,
                      background: filled ? "var(--lp-lime)" : "var(--lp-glass-border)",
                    }}
                  />
                );
              })}
            </div>
          </div>
        </div>
      </PreviewBrowserFrame>
    </div>
  );
}

/* ==========================================================================
   SECTION D — TEAM MANAGEMENT PREVIEW
   ========================================================================== */

export function TeamManagementPreview() {
  const members = [
    { name: "Aarav Shetty", role: "Agency Admin", scope: "Full workspace, branding & team", active: true },
    { name: "Sumaira Khan", role: "Real Estate Agent", scope: "Assigned enquiries & listings", active: true },
    { name: "Arjun Rao", role: "Real Estate Agent", scope: "Site visits & deal updates", active: true },
    { name: "Nisha Shetty", role: "Real Estate Agent", scope: "Residential rentals & follow-ups", active: false },
  ];

  return (
    <div style={{ position: "relative" }}>
      <div className={styles.showcaseGlow} aria-hidden="true" />
      <PreviewBrowserFrame url="nammabhoomi.in/dashboard#team" badge="Role access">
        <div className={styles.uiList}>
          {members.map((member) => (
            <div className={styles.uiListRow} key={member.name}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                <span
                  aria-hidden="true"
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: "50%",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 11,
                    fontWeight: 700,
                    background: member.role === "Agency Admin" ? "var(--lp-lime)" : "var(--lp-glass-strong)",
                    color: member.role === "Agency Admin" ? "var(--lp-lime-ink)" : "var(--lp-text)",
                    border: "1px solid var(--lp-glass-border)",
                    flexShrink: 0,
                  }}
                >
                  {member.name.split(" ").map((p) => p[0]).join("")}
                </span>
                <div className={styles.uiListMeta}>
                  <strong>{member.name}</strong>
                  <span>{member.role} · {member.scope}</span>
                </div>
              </div>
              <span className={`${styles.statusBadge} ${member.active ? styles.statusBadgeLime : ""}`}>
                {member.active ? "Active" : "Paused"}
              </span>
            </div>
          ))}
        </div>
      </PreviewBrowserFrame>
    </div>
  );
}

/* ==========================================================================
   SECTION E — BRANDED AGENCY STOREFRONT PREVIEW
   ========================================================================== */

export function AgencyStorefrontPreview() {
  return (
    <div style={{ position: "relative" }}>
      <div className={styles.showcaseGlow} aria-hidden="true" />
      <PreviewBrowserFrame url="nammabhoomi.in/kaveri-estates" badge="Branded storefront">
        <div style={{ display: "grid", gap: 12 }}>
          <div className={styles.uiSubPanel}>
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
              <div>
                <span className={`${styles.statusBadge} ${styles.statusBadgeLime}`}>RERA VERIFIED PARTNER</span>
                <div style={{ marginTop: 6, fontSize: 15, fontWeight: 700, color: "var(--lp-text)" }}>
                  Kaveri Estates · Bengaluru
                </div>
                <div style={{ fontSize: 11.5, color: "var(--lp-text-secondary)" }}>
                  Your agency logo, colours, office location &amp; direct client enquiry form
                </div>
              </div>
              <div
                aria-label="Illustrative agency QR badge"
                style={{
                  padding: 8,
                  borderRadius: 12,
                  background: "var(--lp-glass-strong)",
                  border: "1px solid var(--lp-glass-border-strong)",
                  display: "grid",
                  placeItems: "center",
                  gap: 3,
                }}
              >
                <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                  <rect x="3" y="3" width="7" height="7" rx="1" />
                  <rect x="14" y="3" width="7" height="7" rx="1" />
                  <rect x="3" y="14" width="7" height="7" rx="1" />
                  <path d="M14 14h3v3h-3zM19 14h2v2h-2zM14 19h2v2h-2zM18 18h3v3h-3z" />
                </svg>
                <span style={{ fontSize: 9, fontWeight: 700, color: "var(--lp-text-muted)" }}>SCAN CATALOG</span>
              </div>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(175px, 1fr))", gap: 9 }}>
            {[
              { title: "Sunlit 3 BHK Garden Flat", loc: "Indiranagar", price: "₹1.85 Cr", tag: "For Sale" },
              { title: "Courtyard Villa", loc: "Whitefield", price: "₹95,000/mo", tag: "For Rent" },
            ].map((card) => (
              <div className={styles.uiKpiCard} key={card.title} style={{ padding: 12, gap: 5 }}>
                <span className={`${styles.statusBadge} ${styles.statusBadgeLime}`} style={{ width: "fit-content" }}>{card.tag}</span>
                <strong style={{ fontSize: 13 }}>{card.title}</strong>
                <small>{card.loc} · {card.price}</small>
              </div>
            ))}
          </div>
        </div>
      </PreviewBrowserFrame>
    </div>
  );
}

/* ==========================================================================
   SECTION F — REPORTS & INSIGHTS PREVIEW
   ========================================================================== */

const REPORT_MONTHS = [
  { label: "Jul", listings: 4, enquiries: 8, deals: 1 },
  { label: "Aug", listings: 6, enquiries: 12, deals: 2 },
  { label: "Sep", listings: 5, enquiries: 15, deals: 3 },
  { label: "Oct", listings: 8, enquiries: 18, deals: 2 },
  { label: "Nov", listings: 7, enquiries: 21, deals: 4 },
  { label: "Dec", listings: 9, enquiries: 24, deals: 5 },
];

export function ReportsInsightsPreview() {
  const [period, setPeriod] = useState<"6m" | "30d">("6m");
  const visibleMonths = period === "6m" ? REPORT_MONTHS : REPORT_MONTHS.slice(-3);

  return (
    <div style={{ position: "relative" }}>
      <div className={styles.showcaseGlow} aria-hidden="true" />
      <PreviewBrowserFrame url="nammabhoomi.in/dashboard#overview" badge="Analytics & export">
        <div style={{ display: "grid", gap: 12 }}>
          <div className={styles.uiSubHead}>
            <strong>Activity &amp; deal pipeline breakdown</strong>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <div className={styles.uiPills} role="group" aria-label="Reporting timeframe">
                <button
                  type="button"
                  className={`${styles.uiPillBtn} ${period === "6m" ? styles.uiPillBtnActive : ""}`}
                  onClick={() => setPeriod("6m")}
                >
                  6 Months
                </button>
                <button
                  type="button"
                  className={`${styles.uiPillBtn} ${period === "30d" ? styles.uiPillBtnActive : ""}`}
                  onClick={() => setPeriod("30d")}
                >
                  Quarter
                </button>
              </div>
              <span className={styles.statusBadge}>.xlsx Export</span>
            </div>
          </div>

          <div className={styles.uiSubPanel}>
            <div style={{ display: "grid", gridTemplateColumns: `repeat(${visibleMonths.length}, 1fr)`, gap: 10, alignItems: "end", height: 96, paddingTop: 10 }}>
              {visibleMonths.map((m) => (
                <div key={m.label} style={{ display: "grid", gap: 6, justifyItems: "center" }}>
                  <div style={{ display: "flex", alignItems: "flex-end", gap: 4, height: 68 }}>
                    <span title={`${m.label} listings`} style={{ width: 7, height: `${(m.listings / 24) * 100}%`, minHeight: 8, borderRadius: 4, background: "var(--lp-text-secondary)" }} />
                    <span title={`${m.label} enquiries`} style={{ width: 7, height: `${(m.enquiries / 24) * 100}%`, minHeight: 10, borderRadius: 4, background: "var(--lp-lime)" }} />
                    <span title={`${m.label} deals`} style={{ width: 7, height: `${(m.deals / 24) * 100}%`, minHeight: 6, borderRadius: 4, background: "var(--lp-text)" }} />
                  </div>
                  <span style={{ fontSize: 10, fontWeight: 600, color: "var(--lp-text-muted)" }}>{m.label}</span>
                </div>
              ))}
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 12, fontSize: 10.5, color: "var(--lp-text-secondary)" }}>
              <span>● Listings</span>
              <span style={{ color: "var(--lp-lime-text)", fontWeight: 700 }}>● Enquiries</span>
              <span>● Closed Deals</span>
            </div>
          </div>
        </div>
      </PreviewBrowserFrame>
    </div>
  );
}
