"use client";

import { UiIcon, type UiIconName } from "@/components/ui-icon";
import styles from "./overview-insights.module.css";

export type OverviewMonth = { label: string; listings: number; enquiries: number; deals: number };
export type OverviewCount = { label: string; value: number; color: string };
export type OverviewAgency = { name: string; listings: number; enquiries: number };

function BarList({ title, description, rows }: { title: string; description: string; rows: OverviewCount[] }) {
  const max = Math.max(1, ...rows.map((row) => row.value));
  return <article className={styles.card}>
    <div className={styles.cardHeading}><div><h3>{title}</h3><p>{description}</p></div><span className={styles.cardIcon} aria-hidden="true"><UiIcon name="chart" size={16} /></span></div>
    <div className={styles.barList}>{rows.map((row) => <div className={styles.barRow} key={row.label}>
      <div><span>{row.label}</span><strong>{row.value}</strong></div>
      <div className={styles.barTrack}><i style={{ width: `${row.value ? Math.max(3, (row.value / max) * 100) : 0}%`, backgroundColor: row.color }} /></div>
    </div>)}</div>
  </article>;
}

export function OverviewInsights({ months, propertyStatuses, enquiryStatuses, agencies, totals }: {
  months: OverviewMonth[];
  propertyStatuses: OverviewCount[];
  enquiryStatuses: OverviewCount[];
  agencies: OverviewAgency[];
  totals: { properties: number; enquiries: number; orders: number; providers: number; loans: number; team: number; agencies: number };
}) {
  const max = Math.max(1, ...months.flatMap((month) => [month.listings, month.enquiries, month.deals]));
  const colors = { listings: "#648d67", enquiries: "#c49b4d", deals: "#7381aa" };
  const agencyMax = Math.max(1, ...agencies.flatMap((agency) => [agency.listings, agency.enquiries]));
  const totalLinks: [string, number, UiIconName, string][] = [
    ["Properties", totals.properties, "home", "/dashboard#inventory"],
    ["Enquiries", totals.enquiries, "leads", "/dashboard#leads"],
    ["Orders & deals", totals.orders, "orders", "/dashboard#orders"],
    ["Team members", totals.team, "team", "/dashboard#team"],
    ...(totals.agencies > 0 ? [["Agencies", totals.agencies, "agencies", "/dashboard#agencies"] as [string, number, UiIconName, string]] : []),
    ...(totals.providers > 0 ? [["Service providers", totals.providers, "services", "/dashboard#services"] as [string, number, UiIconName, string]] : []),
    ...(totals.loans > 0 ? [["Loan requests", totals.loans, "loans", "/dashboard#home-loans"] as [string, number, UiIconName, string]] : []),
  ];
  return <section className={styles.overviewInsights} aria-label="Workspace charts and detailed totals">
    <div className={styles.insightsHeading}><div><p className="kicker">WORKSPACE ACTIVITY</p><h2>Performance at a glance</h2><p>See recent activity, current status, and the records included in your export.</p></div><span className={styles.insightsIllustration} aria-hidden="true"><svg viewBox="0 0 72 72" fill="none"><path d="M11 59h51M16 54V37h10v17m6 0V25h10v29m6 0V14h10v40"/><path d="m14 30 14-9 11 1 17-12"/><circle cx="57" cy="10" r="3"/></svg></span></div>
    <div className={styles.totalCards}>
      {totalLinks.map(([label, value, icon, href]) => <a href={href} className={styles.totalCard} key={label}><span aria-hidden="true"><UiIcon name={icon} size={17} /></span><strong>{value}</strong><small>{label}</small></a>)}
    </div>
    <div className={styles.chartsGrid}>
      <article className={styles.card}>
        <div className={styles.cardHeading}><div><h3>Six-month activity</h3><p>New listings, enquiries, and recorded deals by month.</p></div><span className={styles.cardIcon} aria-hidden="true"><UiIcon name="chart" size={16} /></span></div>
        <div className={styles.legend}><span><i style={{ background: colors.listings }} />Listings</span><span><i style={{ background: colors.enquiries }} />Enquiries</span><span><i style={{ background: colors.deals }} />Deals</span></div>
        <div className={styles.activityChart} role="img" aria-label={`Monthly activity chart. ${months.map((month) => `${month.label}: ${month.listings} listings, ${month.enquiries} enquiries, ${month.deals} deals`).join("; ")}`}>
          <div className={styles.yAxis}><span>{max}</span><span>{Math.ceil(max / 2)}</span><span>0</span></div>
          {months.map((month) => <div className={styles.monthColumn} key={month.label}>
            <div className={styles.barGroup}>
              {(["listings", "enquiries", "deals"] as const).map((key) => <i key={key} title={`${month.label} ${key}: ${month[key]}`} style={{ height: `${month[key] ? Math.max(4, month[key] / max * 100) : 0}%`, background: colors[key] }} />)}
            </div><span>{month.label}</span>
          </div>)}
        </div>
      </article>
      <BarList title="Property status" description="Current inventory grouped by status." rows={propertyStatuses} />
      <BarList title="Enquiry status" description="Recent enquiries from the last six months." rows={enquiryStatuses} />
      {agencies.length > 0 && <article className={`${styles.card} ${styles.agencyCard}`}>
        <div className={styles.cardHeading}><div><h3>Agency comparison</h3><p>Listings and enquiries across workspaces.</p></div><span className={styles.cardIcon} aria-hidden="true"><UiIcon name="agencies" size={16} /></span></div>
        <div className={styles.legend}><span><i style={{ background: colors.listings }} />Listings</span><span><i style={{ background: colors.enquiries }} />Enquiries</span></div>
        <div className={styles.agencyBars}>{agencies.map((agency) => <div key={agency.name}>
          <strong title={agency.name}>{agency.name}</strong>
          <div className={styles.agencyTrack}><i style={{ width: `${agency.listings ? Math.max(2, agency.listings / agencyMax * 100) : 0}%`, background: colors.listings }} /><span>{agency.listings}</span></div>
          <div className={styles.agencyTrack}><i style={{ width: `${agency.enquiries ? Math.max(2, agency.enquiries / agencyMax * 100) : 0}%`, background: colors.enquiries }} /><span>{agency.enquiries}</span></div>
        </div>)}</div>
      </article>}
    </div>
    <p className={styles.chartFootnote}>Charts use saved workspace records. The six-month view groups records by their created or deal date.</p>
  </section>;
}
