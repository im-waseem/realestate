"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { UiIcon, type UiIconName } from "@/components/ui-icon";
import { prefersReducedMotion } from "@/lib/motion/motion-config";
import {
  OVERVIEW_RANGE_OPTIONS,
  type AgencyOverviewMetrics,
  type OverviewRangeKey,
  type RecentOverviewActivity,
  type RecentOverviewEnquiry,
} from "@/lib/data/agency-overview";
import { stageLabel } from "@/lib/stages";
import styles from "./agency-overview-redesign.module.css";

function stageBadgeClass(status: string): string {
  const normalized = status === "visit" ? "visit-scheduled" : status.replaceAll(" ", "-");
  return `badge stage-${normalized}`;
}

const formatInr = (value: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value || 0);

const SOURCE_LABELS: Record<string, string> = {
  walk_in: "Walk-in",
  phone: "Phone",
  website: "Website / QR",
  referral: "Referral",
  other: "Other",
};

const PIPELINE_COLORS = {
  new: "#A68A64",
  contacted: "#5B7FA6",
  visit_scheduled: "#7C6FA6",
  negotiating: "#4F8A7B",
  closed: "#548C5E",
  lost: "#B56357",
} as const;

function pctDelta(current: number, previous: number): { text: string; positive: boolean } | null {
  if (previous <= 0) return null;
  const diff = ((current - previous) / previous) * 100;
  const rounded = Math.round(diff * 10) / 10;
  const sign = rounded > 0 ? "+" : "";
  return { text: `${sign}${rounded}% vs prior`, positive: rounded >= 0 };
}

function formatShortDate(iso: string | undefined): string {
  if (!iso) return "—";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" }).format(parsed);
}

function activityIcon(action: string): UiIconName {
  const lower = action.toLowerCase();
  if (lower.includes("deal") || lower.includes("commission")) return "orders";
  if (lower.includes("property") || lower.includes("listing")) return "home";
  if (lower.includes("enquiry") || lower.includes("customer")) return "leads";
  if (lower.includes("team") || lower.includes("agent") || lower.includes("invited")) return "team";
  if (lower.includes("loan")) return "loans";
  return "settings";
}

function CountUpNumber({
  value,
  format,
}: {
  value: number;
  format?: (n: number) => string;
}) {
  const [display, setDisplay] = useState(value);
  const animatedOnceRef = useRef(false);
  const prevValueRef = useRef(value);

  useEffect(() => {
    if (prefersReducedMotion()) {
      prevValueRef.current = value;
      return;
    }

    const from = animatedOnceRef.current ? prevValueRef.current : 0;
    const to = value;
    animatedOnceRef.current = true;
    prevValueRef.current = value;

    if (from === to) return;

    const duration = 460;
    const start = performance.now();
    let frameId = 0;

    const tick = (now: number) => {
      const elapsed = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - elapsed, 3);
      const next = Math.round(from + (to - from) * eased);
      setDisplay(next);
      if (elapsed < 1) {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    frameId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frameId);
  }, [value]);

  return <>{format ? format(display) : display}</>;
}

function Sparkline({ values, id }: { values: number[]; id: string }) {
  const points = values.length > 1 ? values : [0, values[0] ?? 0];
  const width = 180;
  const height = 34;
  const pad = 4;
  const max = Math.max(1, ...points);
  const coords = points.map((value, index) => {
    const x = pad + (index / (points.length - 1)) * (width - pad * 2);
    const y = height - pad - (value / max) * (height - pad * 2);
    return { x, y };
  });
  const line = coords.map((pt, index) => `${index === 0 ? "M" : "L"}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(" ");
  const area = `${line} L${coords[coords.length - 1].x.toFixed(1)},${height} L${coords[0].x.toFixed(1)},${height} Z`;

  return (
    <svg className={styles.sparkline} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--nb-accent)" stopOpacity="0.28" />
          <stop offset="100%" stopColor="var(--nb-accent)" stopOpacity="0.01" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke="var(--nb-accent)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function AgencyOverviewRedesign({
  agencyName,
  rangeKey,
  rangeLabel,
  metrics,
  recentEnquiries,
  recentActivity,
  onRangeChange,
  onNavigateSection,
  onAddProperty,
  onAddEnquiry,
  onInspectEnquiry,
}: {
  agencyName: string;
  rangeKey: OverviewRangeKey;
  rangeLabel: string;
  metrics: AgencyOverviewMetrics;
  recentEnquiries: RecentOverviewEnquiry[];
  recentActivity: RecentOverviewActivity[];
  onRangeChange?: (range: OverviewRangeKey) => void;
  onNavigateSection?: (section: "inventory" | "leads" | "orders" | "team") => void;
  onAddProperty?: () => void;
  onAddEnquiry?: () => void;
  onInspectEnquiry?: (name: string) => void;
}) {
  const router = useRouter();
  const [seriesMode, setSeriesMode] = useState<"both" | "enquiries" | "properties">("both");
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [hoverStage, setHoverStage] = useState<string | null>(null);
  const [notifyOpen, setNotifyOpen] = useState(false);

  const series = metrics.series;
  const hasActivity = series.some((point) => point.enquiries > 0 || point.properties > 0);
  const maxTrend = Math.max(
    1,
    ...series.map((point) =>
      seriesMode === "enquiries"
        ? point.enquiries
        : seriesMode === "properties"
          ? point.properties
          : Math.max(point.enquiries, point.properties),
    ),
  );

  const chartWidth = 540;
  const chartHeight = 205;
  const padLeft = 34;
  const padRight = 14;
  const padTop = 14;
  const padBottom = 26;
  const plotW = chartWidth - padLeft - padRight;
  const plotH = chartHeight - padTop - padBottom;

  const chartPoints = useMemo(() => {
    const count = Math.max(1, series.length);
    return series.map((point, index) => {
      const x = count === 1 ? padLeft + plotW / 2 : padLeft + (index / (count - 1)) * plotW;
      const yEnq = padTop + plotH - (point.enquiries / maxTrend) * plotH;
      const yProp = padTop + plotH - (point.properties / maxTrend) * plotH;
      return { ...point, x, yEnq, yProp };
    });
  }, [series, maxTrend, plotW, plotH]);

  const enquiriesPath = chartPoints.map((pt, i) => `${i === 0 ? "M" : "L"}${pt.x.toFixed(1)},${pt.yEnq.toFixed(1)}`).join(" ");
  const enquiriesArea = chartPoints.length
    ? `${enquiriesPath} L${chartPoints[chartPoints.length - 1].x.toFixed(1)},${padTop + plotH} L${chartPoints[0].x.toFixed(1)},${padTop + plotH} Z`
    : "";
  const propertiesPath = chartPoints.map((pt, i) => `${i === 0 ? "M" : "L"}${pt.x.toFixed(1)},${pt.yProp.toFixed(1)}`).join(" ");

  const xLabelIndices = useMemo(() => {
    if (chartPoints.length <= 6) return chartPoints.map((_, i) => i);
    const step = Math.ceil((chartPoints.length - 1) / 5);
    const picks: number[] = [];
    for (let i = 0; i < chartPoints.length; i += step) picks.push(i);
    if (picks[picks.length - 1] !== chartPoints.length - 1) picks.push(chartPoints.length - 1);
    return picks;
  }, [chartPoints]);

  const pipelineStages = useMemo(() => {
    const rows = [
      { key: "new", label: "New", value: metrics.pipeline.new, color: PIPELINE_COLORS.new },
      { key: "contacted", label: "Contacted", value: metrics.pipeline.contacted, color: PIPELINE_COLORS.contacted },
      { key: "visit_scheduled", label: "Visit Scheduled", value: metrics.pipeline.visit_scheduled, color: PIPELINE_COLORS.visit_scheduled },
      { key: "negotiating", label: "Negotiating", value: metrics.pipeline.negotiating, color: PIPELINE_COLORS.negotiating },
      { key: "closed", label: "Closed", value: metrics.pipeline.closed, color: PIPELINE_COLORS.closed },
      { key: "lost", label: "Lost", value: metrics.pipeline.lost, color: PIPELINE_COLORS.lost },
    ];
    const total = rows.reduce((sum, item) => sum + item.value, 0);
    return {
      total,
      rows: rows.map((item) => ({
        ...item,
        pct: total > 0 ? Math.round((item.value / total) * 1000) / 10 : 0,
      })),
    };
  }, [metrics.pipeline]);

  const donutRadius = 68;
  const donutCircumference = 2 * Math.PI * donutRadius;
  const donutSegments = useMemo(() => {
    return pipelineStages.rows.reduce<(typeof pipelineStages.rows[number] & { length: number; offset: number })[]>(
      (acc, row) => {
        const prev = acc[acc.length - 1];
        const offset = prev ? prev.offset + prev.length : 0;
        const length = pipelineStages.total > 0 ? (row.value / pipelineStages.total) * donutCircumference : 0;
        acc.push({ ...row, length, offset });
        return acc;
      },
      [],
    );
  }, [pipelineStages, donutCircumference]);

  const hoveredStage = pipelineStages.rows.find((row) => row.key === hoverStage) || null;
  const activePoint = hoverIndex !== null ? chartPoints[hoverIndex] : null;

  const propertyDelta = pctDelta(metrics.properties_in_period, metrics.properties_prev_period);
  const enquiryDelta = pctDelta(metrics.enquiries_in_period, metrics.enquiries_prev_period);

  const notifications = [
    ...(metrics.awaiting_publication > 0
      ? [{ label: `${metrics.awaiting_publication} ${metrics.awaiting_publication === 1 ? "property" : "properties"} awaiting publication`, detail: "Review and publish to your catalog", href: "#inventory" }]
      : []),
    ...(metrics.new_enquiries_followup > 0
      ? [{ label: `${metrics.new_enquiries_followup} new ${metrics.new_enquiries_followup === 1 ? "enquiry" : "enquiries"} need follow-up`, detail: "Assign an agent or schedule a call", href: "#leads" }]
      : []),
    ...(metrics.deals_awaiting_commission > 0
      ? [{ label: `${metrics.deals_awaiting_commission} ${metrics.deals_awaiting_commission === 1 ? "deal" : "deals"} awaiting commission`, detail: `${formatInr(metrics.commission_pending_total)} pending collection`, href: "#orders" }]
      : []),
  ];

  function handleRangeChange(nextRange: string) {
    if (onRangeChange) {
      onRangeChange(nextRange as OverviewRangeKey);
      return;
    }
    const params = new URLSearchParams(window.location.search);
    params.set("range", nextRange);
    router.replace(`/dashboard?${params.toString()}#overview`, { scroll: false });
  }

  function navigateSection(
    event: React.MouseEvent<HTMLAnchorElement>,
    section: "inventory" | "leads" | "orders" | "team",
  ) {
    if (!onNavigateSection) return;
    event.preventDefault();
    onNavigateSection(section);
  }

  return (
    <div className={styles.root}>
      {/* Header matching reference composition */}
      <header className={styles.header}>
        <div className={styles.headerCopy}>
          <p className="kicker">{agencyName.toUpperCase()} · OVERVIEW</p>
          <h1>Overview</h1>
          <p>Your agency activity and business performance.</p>
        </div>

        <div className={styles.headerControls}>
          <label className={styles.rangeWrap}>
            <UiIcon name="calendar" size={15} />
            <span className="sr-only">Date range</span>
            <select
              aria-label="Select overview date range"
              value={rangeKey}
              onChange={(event) => handleRangeChange(event.target.value)}
            >
              {OVERVIEW_RANGE_OPTIONS.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <div className={styles.notifyWrap}>
            <button
              type="button"
              className={styles.notifyBtn}
              aria-label="Workspace notifications"
              aria-expanded={notifyOpen}
              onClick={() => setNotifyOpen((prev) => !prev)}
            >
              <UiIcon name="bell" size={16} />
              {notifications.length > 0 && <span className={styles.notifyDot}>{notifications.length}</span>}
            </button>

            {notifyOpen && (
              <div className={styles.notifyPopover} role="dialog" aria-label="Workspace attention items">
                <div className={styles.notifyHead}>
                  <strong>Needs attention</strong>
                  <button type="button" onClick={() => setNotifyOpen(false)}>Close</button>
                </div>
                {notifications.length > 0 ? (
                  notifications.map((item) => (
                    <a
                      key={item.label}
                      href={item.href}
                      className={styles.notifyItem}
                      onClick={(event) => {
                        setNotifyOpen(false);
                        const sec = item.href.slice(1) as "inventory" | "leads" | "orders";
                        navigateSection(event, sec);
                      }}
                    >
                      <span>
                        <strong>{item.label}</strong>
                        <small>{item.detail}</small>
                      </span>
                      <UiIcon name="arrowRight" size={14} />
                    </a>
                  ))
                ) : (
                  <p className="muted" style={{ margin: 0, fontSize: 12 }}>
                    All properties, enquiries, and commissions are up to date.
                  </p>
                )}
              </div>
            )}
          </div>

          {onAddEnquiry ? (
            <button type="button" className="btn small workspace-secondary" onClick={onAddEnquiry}>+ Add enquiry</button>
          ) : (
            <Link className="btn small workspace-secondary" href="/dashboard/leads/new">+ Add enquiry</Link>
          )}
          {onAddProperty ? (
            <button type="button" className="btn small" onClick={onAddProperty}>+ Add property</button>
          ) : (
            <Link className="btn small" href="/dashboard/properties/new">+ Add property</Link>
          )}
        </div>
      </header>

      {/* 4 KPI Cards */}
      <section className={styles.kpiGrid} aria-label="Key performance metrics">
        <article className={styles.kpiCard}>
          <div className={styles.kpiTop}>
            <span className={styles.kpiTitle}>Total Properties</span>
          </div>
          <div className={styles.kpiValueRow}>
            <strong className={styles.kpiValue}><CountUpNumber value={metrics.total_properties} /></strong>
            {propertyDelta ? (
              <span className={`${styles.kpiBadge} ${propertyDelta.positive ? styles.kpiBadgePositive : ""}`}>
                {propertyDelta.text}
              </span>
            ) : metrics.properties_in_period > 0 ? (
              <span className={`${styles.kpiBadge} ${styles.kpiBadgePositive}`}>
                +{metrics.properties_in_period} added
              </span>
            ) : null}
          </div>
          <p className={styles.kpiSub}>
            {metrics.published_properties} published · {metrics.pending_properties} pending review
          </p>
          <Sparkline id="spark-props" values={series.map((s) => s.properties)} />
        </article>

        <article className={styles.kpiCard}>
          <div className={styles.kpiTop}>
            <span className={styles.kpiTitle}>New Enquiries</span>
          </div>
          <div className={styles.kpiValueRow}>
            <strong className={styles.kpiValue}><CountUpNumber value={metrics.enquiries_in_period} /></strong>
            {enquiryDelta ? (
              <span className={`${styles.kpiBadge} ${enquiryDelta.positive ? styles.kpiBadgePositive : ""}`}>
                {enquiryDelta.text}
              </span>
            ) : (
              <span className={styles.kpiBadge}>{metrics.open_enquiries} open</span>
            )}
          </div>
          <p className={styles.kpiSub}>
            {rangeLabel} · {metrics.total_enquiries} total enquiries
          </p>
          <Sparkline id="spark-enq" values={series.map((s) => s.enquiries)} />
        </article>

        <article className={styles.kpiCard}>
          <div className={styles.kpiTop}>
            <span className={styles.kpiTitle}>Active Deals</span>
          </div>
          <div className={styles.kpiValueRow}>
            <strong className={styles.kpiValue}><CountUpNumber value={metrics.active_deals} /></strong>
            <span className={`${styles.kpiBadge} ${metrics.closed_deals_in_period > 0 ? styles.kpiBadgePositive : ""}`}>
              {metrics.closed_deals_in_period} closed
            </span>
          </div>
          <p className={styles.kpiSub}>
            {metrics.active_deals > 0
              ? `${formatInr(metrics.active_deals_value)} active deal value`
              : `${metrics.deals_in_period} deals in ${rangeLabel.toLowerCase()}`}
          </p>
          <Sparkline id="spark-deals" values={series.map((s) => s.deals)} />
        </article>

        <article className={styles.kpiCard}>
          <div className={styles.kpiTop}>
            <span className={styles.kpiTitle}>Commission Received</span>
          </div>
          <div className={styles.kpiValueRow}>
            <strong className={styles.kpiValue}><CountUpNumber value={metrics.commission_received_in_period} format={formatInr} /></strong>
            {metrics.commission_pending_total > 0 ? (
              <span className={`${styles.kpiBadge} ${styles.kpiBadgeWarn}`}>
                {formatInr(metrics.commission_pending_total)} pending
              </span>
            ) : metrics.commission_earned_in_period > 0 ? (
              <span className={`${styles.kpiBadge} ${styles.kpiBadgePositive}`}>Collected</span>
            ) : null}
          </div>
          <p className={styles.kpiSub}>
            Earned {formatInr(metrics.commission_earned_in_period)} in {rangeLabel.toLowerCase()}
          </p>
          <Sparkline id="spark-comm" values={series.map((s) => s.commission)} />
        </article>
      </section>

      {/* Main Analytics Row */}
      <section className={styles.analyticsGrid} aria-label="Activity trend and lead pipeline">
        <article className={styles.card}>
          <div className={styles.cardHead}>
            <div>
              <h2>Property &amp; enquiry activity</h2>
              <span className={styles.cardMeta}>{rangeLabel}</span>
            </div>
            <div className={styles.seriesTabs} role="group" aria-label="Filter chart series">
              <button type="button" aria-pressed={seriesMode === "both"} onClick={() => setSeriesMode("both")}>Both</button>
              <button type="button" aria-pressed={seriesMode === "enquiries"} onClick={() => setSeriesMode("enquiries")}>Enquiries</button>
              <button type="button" aria-pressed={seriesMode === "properties"} onClick={() => setSeriesMode("properties")}>Properties</button>
            </div>
          </div>

          {hasActivity ? (
            <div className={styles.trendBody}>
              <div className={styles.chartStage} onMouseLeave={() => setHoverIndex(null)}>
                {activePoint && (
                  <div className={styles.tooltip} role="status">
                    <strong>{activePoint.label}</strong>
                    {seriesMode !== "properties" && (
                      <span>
                        <i style={{ background: "var(--nb-accent)" }} />
                        Enquiries: <b>{activePoint.enquiries}</b>
                      </span>
                    )}
                    {seriesMode !== "enquiries" && (
                      <span>
                        <i style={{ background: "#548C5E" }} />
                        Properties: <b>{activePoint.properties}</b>
                      </span>
                    )}
                  </div>
                )}
                <svg
                  className={styles.chartSvg}
                  viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                  role="img"
                  aria-label={`Property and enquiry trend for ${rangeLabel}`}
                >
                  <defs>
                    <linearGradient id="overviewTrendArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--nb-accent)" stopOpacity="0.28" />
                      <stop offset="100%" stopColor="var(--nb-accent)" stopOpacity="0.02" />
                    </linearGradient>
                  </defs>
                  {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                    const y = padTop + plotH - ratio * plotH;
                    const tickVal = Math.round(ratio * maxTrend);
                    return (
                      <g key={ratio}>
                        <line x1={padLeft} y1={y} x2={chartWidth - padRight} y2={y} stroke="var(--nb-border)" strokeDasharray="3 4" />
                        <text x={padLeft - 8} y={y + 4} textAnchor="end" fontSize="10" fill="var(--nb-text-tertiary)">
                          {tickVal}
                        </text>
                      </g>
                    );
                  })}

                  {seriesMode !== "properties" && enquiriesArea && <path d={enquiriesArea} fill="url(#overviewTrendArea)" />}
                  {seriesMode !== "properties" && enquiriesPath && (
                    <path d={enquiriesPath} fill="none" stroke="var(--nb-accent)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                  )}
                  {seriesMode !== "enquiries" && propertiesPath && (
                    <path d={propertiesPath} fill="none" stroke="#548C5E" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                  )}

                  {activePoint && (
                    <line
                      x1={activePoint.x}
                      y1={padTop}
                      x2={activePoint.x}
                      y2={padTop + plotH}
                      stroke="var(--nb-border-strong)"
                      strokeDasharray="3 3"
                    />
                  )}

                  {chartPoints.map((pt, index) => (
                    <g key={pt.key}>
                      {seriesMode !== "properties" && (
                        <circle
                          cx={pt.x}
                          cy={pt.yEnq}
                          r={hoverIndex === index ? 5 : 2.8}
                          fill="var(--nb-surface)"
                          stroke="var(--nb-accent)"
                          strokeWidth="2"
                        />
                      )}
                      {seriesMode !== "enquiries" && (
                        <circle
                          cx={pt.x}
                          cy={pt.yProp}
                          r={hoverIndex === index ? 4.5 : 2.5}
                          fill="var(--nb-surface)"
                          stroke="#548C5E"
                          strokeWidth="2"
                        />
                      )}
                      <rect
                        x={pt.x - plotW / Math.max(2, chartPoints.length * 2)}
                        y={padTop}
                        width={Math.max(12, plotW / Math.max(1, chartPoints.length))}
                        height={plotH}
                        fill="transparent"
                        tabIndex={0}
                        aria-label={`${pt.label}: ${pt.enquiries} enquiries, ${pt.properties} properties`}
                        onMouseEnter={() => setHoverIndex(index)}
                        onFocus={() => setHoverIndex(index)}
                        onBlur={() => setHoverIndex(null)}
                      />
                    </g>
                  ))}

                  {xLabelIndices.map((index) => {
                    const pt = chartPoints[index];
                    if (!pt) return null;
                    return (
                      <text key={pt.key} x={pt.x} y={chartHeight - 6} textAnchor="middle" fontSize="10" fill="var(--nb-text-tertiary)">
                        {pt.label}
                      </text>
                    );
                  })}
                </svg>

                <div className={styles.legendRow}>
                  {seriesMode !== "properties" && (
                    <span className={styles.legendItem}>
                      <i className={styles.legendSwatch} style={{ background: "var(--nb-accent)" }} /> Enquiries received
                    </span>
                  )}
                  {seriesMode !== "enquiries" && (
                    <span className={styles.legendItem}>
                      <i className={styles.legendSwatch} style={{ background: "#548C5E" }} /> Properties added
                    </span>
                  )}
                </div>
              </div>

              <div className={styles.callouts}>
                <div className={styles.calloutBox}>
                  <span>Enquiries received</span>
                  <strong>{metrics.enquiries_in_period}</strong>
                  <small>{metrics.closed_enquiries_in_period} closed in period</small>
                </div>
                <div className={styles.calloutBox}>
                  <span>Properties added</span>
                  <strong>{metrics.properties_in_period}</strong>
                  <small>{metrics.published_in_period} published in period</small>
                </div>
              </div>
            </div>
          ) : (
            <div className={styles.emptyBox}>
              <p>No property or enquiry activity recorded in {rangeLabel.toLowerCase()}.</p>
              <div className="property-page-actions">
                {onAddEnquiry ? (
                  <button type="button" className="btn small workspace-secondary" onClick={onAddEnquiry}>+ Add enquiry</button>
                ) : (
                  <Link className="btn small workspace-secondary" href="/dashboard/leads/new">+ Add enquiry</Link>
                )}
                {onAddProperty ? (
                  <button type="button" className="btn small" onClick={onAddProperty}>+ Add property</button>
                ) : (
                  <Link className="btn small" href="/dashboard/properties/new">+ Add property</Link>
                )}
              </div>
            </div>
          )}
        </article>

        <article className={styles.card}>
          <div className={styles.cardHead}>
            <h2>Lead pipeline distribution</h2>
            <span className={styles.cardMeta}>{pipelineStages.total} total leads</span>
          </div>

          {pipelineStages.total > 0 ? (
            <div className={styles.donutLayout}>
              <div className={styles.donutWrap}>
                <svg className={styles.donutSvg} viewBox="0 0 184 184" role="img" aria-label="Lead pipeline distribution donut chart">
                  <circle cx="92" cy="92" r={donutRadius} fill="none" stroke="var(--nb-bg-secondary)" strokeWidth="22" />
                  {donutSegments.map((seg) =>
                    seg.value > 0 ? (
                      <circle
                        key={seg.key}
                        cx="92"
                        cy="92"
                        r={donutRadius}
                        fill="none"
                        stroke={seg.color}
                        strokeWidth={hoverStage === seg.key ? 25 : 22}
                        strokeDasharray={`${seg.length} ${donutCircumference - seg.length}`}
                        strokeDashoffset={-seg.offset}
                        transform="rotate(-90 92 92)"
                        style={{ transition: "stroke-width 0.15s ease" }}
                        onMouseEnter={() => setHoverStage(seg.key)}
                        onMouseLeave={() => setHoverStage(null)}
                      />
                    ) : null,
                  )}
                </svg>
                <div className={styles.donutCenter}>
                  <strong>{hoveredStage ? hoveredStage.value : pipelineStages.total}</strong>
                  <span>{hoveredStage ? `${hoveredStage.label} (${hoveredStage.pct}%)` : "Total Leads"}</span>
                </div>
              </div>

              <div className={styles.pipelineList}>
                {pipelineStages.rows.map((row) => (
                  <button
                    key={row.key}
                    type="button"
                    className={`${styles.pipelineRow} ${hoverStage === row.key ? styles.pipelineRowActive : ""}`}
                    onMouseEnter={() => setHoverStage(row.key)}
                    onMouseLeave={() => setHoverStage(null)}
                    onFocus={() => setHoverStage(row.key)}
                    onBlur={() => setHoverStage(null)}
                  >
                    <span className={styles.pipelineLabel}>
                      <i className={styles.pipelineDot} style={{ background: row.color }} />
                      {row.label}
                    </span>
                    <span className={styles.pipelineMeta}>
                      <b>{row.value}</b> ({row.pct}%)
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className={styles.emptyBox}>
              <p>No customer enquiries in your pipeline yet. Add your first enquiry to track conversion stages.</p>
              {onAddEnquiry ? (
                <button type="button" className="btn small" onClick={onAddEnquiry}>+ Add enquiry</button>
              ) : (
                <Link className="btn small" href="/dashboard/leads/new">+ Add enquiry</Link>
              )}
            </div>
          )}
        </article>
      </section>

      {/* Lower Section: Recent Enquiries Table + Recent Agency Activity */}
      <section className={styles.lowerGrid} aria-label="Recent enquiries and agency activity">
        <article className={styles.card}>
          <div className={styles.cardHead}>
            <h2>Recent enquiries</h2>
            <span className={styles.cardMeta}>{metrics.open_enquiries} open</span>
          </div>

          {recentEnquiries.length > 0 ? (
            <>
              <div className={styles.tableScroller}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Customer</th>
                      <th>Requirement / Property</th>
                      <th>Source</th>
                      <th>Agent</th>
                      <th>Stage</th>
                      <th>Date</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentEnquiries.map((lead) => (
                      <tr key={lead.id}>
                        <td>
                          <div className={styles.customerCell}>
                            <span className={styles.customerAvatar}>{lead.name.trim().slice(0, 1).toUpperCase() || "C"}</span>
                            <div className={styles.customerMeta}>
                              <strong>{lead.name}</strong>
                              <small>{lead.email || lead.phone}</small>
                            </div>
                          </div>
                        </td>
                        <td className={styles.reqCell} title={lead.property_title || lead.requirements}>
                          {lead.property_title || lead.requirements || "General requirement"}
                        </td>
                        <td>{SOURCE_LABELS[lead.source] || lead.source}</td>
                        <td>{lead.assignee_name || "Unassigned"}</td>
                        <td>
                          <span className={stageBadgeClass(lead.status)}>
                            {stageLabel(lead.status === "visit" ? "visit scheduled" : lead.status)}
                          </span>
                        </td>
                        <td>{formatShortDate(lead.created_at)}</td>
                        <td>
                          {onInspectEnquiry ? (
                            <button
                              type="button"
                              className={styles.actionLink}
                              style={{ border: 0, background: "none", padding: 0 }}
                              onClick={() => onInspectEnquiry(lead.name)}
                            >
                              View
                            </button>
                          ) : (
                            <a
                              className={styles.actionLink}
                              href={`/dashboard?enquirySearch=${encodeURIComponent(lead.name)}#leads`}
                            >
                              View
                            </a>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <a className={styles.cardFooterLink} href="#leads" onClick={(event) => navigateSection(event, "leads")}>
                View all enquiries <UiIcon name="arrowRight" size={14} />
              </a>
            </>
          ) : (
            <div className={styles.emptyBox}>
              <p>No customer enquiries recorded yet.</p>
              {onAddEnquiry ? (
                <button type="button" className="btn small" onClick={onAddEnquiry}>+ Add customer enquiry</button>
              ) : (
                <Link className="btn small" href="/dashboard/leads/new">+ Add customer enquiry</Link>
              )}
            </div>
          )}
        </article>

        <article className={styles.card}>
          <div className={styles.cardHead}>
            <h2>Recent agency activity</h2>
            <span className={styles.cardMeta}>Audit log</span>
          </div>

          {recentActivity.length > 0 ? (
            <>
              <div className={styles.activityList}>
                {recentActivity.map((entry) => (
                  <div className={styles.activityItem} key={entry.id}>
                    <span className={styles.activityIcon}>
                      <UiIcon name={activityIcon(entry.action)} size={16} />
                    </span>
                    <div className={styles.activityCopy}>
                      <strong>{entry.action}</strong>
                      <small>By {entry.actor}</small>
                    </div>
                    <span className={styles.activityTime}>{formatShortDate(entry.created_at)}</span>
                  </div>
                ))}
              </div>
              <a className={styles.cardFooterLink} href="#inventory" onClick={(event) => navigateSection(event, "inventory")}>
                Manage inventory <UiIcon name="arrowRight" size={14} />
              </a>
            </>
          ) : (
            <div className={styles.emptyBox}>
              <p>Recent workspace actions (listings created, enquiries received, deals closed) will appear here.</p>
            </div>
          )}
        </article>
      </section>

      {/* Bottom Insight Panel */}
      <section className={styles.insightBanner} aria-label="Agency performance insights">
        <div className={styles.insightLeft}>
          <div className={styles.insightHead}>
            <span className={styles.activityIcon}>
              <UiIcon name="activity" size={16} />
            </span>
            <div>
              <p className="kicker">WORKSPACE INSIGHTS</p>
              <h3>Actionable operational summary</h3>
            </div>
          </div>
          <div className={styles.insightPills}>
            <a className={styles.insightPill} href="#inventory" onClick={(event) => navigateSection(event, "inventory")}>
              <span>Awaiting publication</span>
              <strong>{metrics.awaiting_publication} {metrics.awaiting_publication === 1 ? "property" : "properties"}</strong>
              <small>Review listings →</small>
            </a>
            <a className={styles.insightPill} href="#leads" onClick={(event) => navigateSection(event, "leads")}>
              <span>New follow-ups needed</span>
              <strong>{metrics.new_enquiries_followup} {metrics.new_enquiries_followup === 1 ? "enquiry" : "enquiries"}</strong>
              <small>Open enquiries →</small>
            </a>
            <a className={styles.insightPill} href="#leads" onClick={(event) => navigateSection(event, "leads")}>
              <span>Visit scheduled</span>
              <strong>{metrics.visit_scheduled_count} {metrics.visit_scheduled_count === 1 ? "visit" : "visits"}</strong>
              <small>Track pipeline →</small>
            </a>
            <a className={styles.insightPill} href="#orders" onClick={(event) => navigateSection(event, "orders")}>
              <span>Commission to collect</span>
              <strong>{metrics.deals_awaiting_commission} {metrics.deals_awaiting_commission === 1 ? "deal" : "deals"}</strong>
              <small>{formatInr(metrics.commission_pending_total)} pending →</small>
            </a>
            <a className={styles.insightPill} href="#inventory" onClick={(event) => navigateSection(event, "inventory")}>
              <span>Workspace capacity</span>
              <strong>{metrics.total_properties}/30 · {metrics.total_enquiries}/30</strong>
              <small>Properties &amp; enquiries →</small>
            </a>
          </div>
        </div>

        <a className="btn" href="#leads" onClick={(event) => navigateSection(event, "leads")}>
          View Open Enquiries <UiIcon name="arrowRight" size={15} />
        </a>
      </section>
    </div>
  );
}
