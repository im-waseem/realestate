import type { Lead, Property, PropertyDeal } from "@/lib/db";

export type OverviewRangeKey = "7d" | "30d" | "90d" | "all";

export const OVERVIEW_RANGE_OPTIONS: { key: OverviewRangeKey; label: string; days: number }[] = [
  { key: "7d", label: "Last 7 Days", days: 7 },
  { key: "30d", label: "Last 30 Days", days: 30 },
  { key: "90d", label: "Last 90 Days", days: 90 },
  { key: "all", label: "All Time", days: 0 },
];

export function parseOverviewRange(value: string | undefined): { key: OverviewRangeKey; label: string; days: number } {
  return OVERVIEW_RANGE_OPTIONS.find((item) => item.key === value) ?? OVERVIEW_RANGE_OPTIONS[1];
}

export type OverviewSeriesPoint = {
  key: string;
  label: string;
  enquiries: number;
  properties: number;
  deals: number;
  commission: number;
};

export type OverviewPipelineCounts = {
  new: number;
  contacted: number;
  visit_scheduled: number;
  negotiating: number;
  closed: number;
  lost: number;
};

export type AgencyOverviewMetrics = {
  days: number | null;
  bucket: "day" | "week" | "month";
  total_properties: number;
  published_properties: number;
  pending_properties: number;
  awaiting_publication: number;
  properties_in_period: number;
  properties_prev_period: number;
  published_in_period: number;
  total_enquiries: number;
  open_enquiries: number;
  enquiries_in_period: number;
  enquiries_prev_period: number;
  new_enquiries_followup: number;
  visit_scheduled_count: number;
  closed_enquiries_in_period: number;
  pipeline: OverviewPipelineCounts;
  active_deals: number;
  active_deals_value: number;
  deals_in_period: number;
  closed_deals_in_period: number;
  commission_received_total: number;
  commission_earned_total: number;
  commission_received_in_period: number;
  commission_earned_in_period: number;
  commission_pending_total: number;
  deals_awaiting_commission: number;
  team_count: number;
  service_providers_count: number;
  series: OverviewSeriesPoint[];
};

export type RecentOverviewEnquiry = {
  id: string;
  name: string;
  phone: string;
  email: string;
  source: string;
  status: string;
  requirements: string;
  property_title?: string;
  assignee_name?: string;
  created_at?: string;
};

export type RecentOverviewActivity = {
  id: string;
  actor: string;
  action: string;
  created_at: string;
};

function isoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function shortMonthDay(date: Date): string {
  return new Intl.DateTimeFormat("en-IN", { month: "short", day: "2-digit" }).format(date);
}

function shortMonthYear(date: Date): string {
  return new Intl.DateTimeFormat("en-IN", { month: "short", year: "2-digit" }).format(date);
}

function startOfWeek(date: Date): Date {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = copy.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  copy.setDate(copy.getDate() + diff);
  return copy;
}

/**
 * Pure TypeScript aggregation used both for unit verification and as a
 * graceful fallback when a database has not yet applied
 * `sql/migrations/20270102_agency_overview_metrics.sql`.
 */
export function computeAgencyOverviewMetricsFallback({
  properties,
  leads,
  deals,
  teamCount,
  serviceProvidersCount,
  days,
  now = new Date(),
}: {
  properties: Pick<Property, "status" | "publicly_visible" | "created_at">[];
  leads: Pick<Lead, "status" | "created_at">[];
  deals: Pick<PropertyDeal, "status" | "deal_value" | "commission_amount" | "commission_paid" | "deal_date">[];
  teamCount: number;
  serviceProvidersCount: number;
  days: number;
  now?: Date;
}): AgencyOverviewMetrics {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const periodEndStr = isoDate(today);
  const hasWindow = days > 0;
  const daysClamped = hasWindow ? Math.max(1, Math.min(days, 365)) : null;

  let periodStartStr: string | null = null;
  let prevStartStr: string | null = null;
  let prevEndStr: string | null = null;

  if (daysClamped !== null) {
    const start = new Date(today);
    start.setDate(start.getDate() - (daysClamped - 1));
    periodStartStr = isoDate(start);

    const prevEnd = new Date(start);
    prevEnd.setDate(prevEnd.getDate() - 1);
    const prevStart = new Date(prevEnd);
    prevStart.setDate(prevStart.getDate() - (daysClamped - 1));
    prevStartStr = isoDate(prevStart);
    prevEndStr = isoDate(prevEnd);
  }

  const inRange = (dateStr: string | undefined | null) => {
    const day = dateStr?.slice(0, 10) || "";
    if (!day) return !hasWindow;
    if (!periodStartStr) return true;
    return day >= periodStartStr && day <= periodEndStr;
  };
  const inPrevRange = (dateStr: string | undefined | null) => {
    const day = dateStr?.slice(0, 10) || "";
    if (!day || !prevStartStr || !prevEndStr) return false;
    return day >= prevStartStr && day <= prevEndStr;
  };

  const pipeline: OverviewPipelineCounts = {
    new: 0,
    contacted: 0,
    visit_scheduled: 0,
    negotiating: 0,
    closed: 0,
    lost: 0,
  };

  let openEnquiries = 0;
  let enquiriesInPeriod = 0;
  let enquiriesPrevPeriod = 0;
  let closedEnquiriesInPeriod = 0;

  for (const lead of leads) {
    if (lead.status === "new") pipeline.new += 1;
    else if (lead.status === "contacted") pipeline.contacted += 1;
    else if (lead.status === "visit" || lead.status === "visit scheduled") pipeline.visit_scheduled += 1;
    else if (lead.status === "negotiating") pipeline.negotiating += 1;
    else if (lead.status === "closed") pipeline.closed += 1;
    else if (lead.status === "lost") pipeline.lost += 1;

    if (lead.status !== "closed" && lead.status !== "lost") openEnquiries += 1;
    if (inRange(lead.created_at)) {
      enquiriesInPeriod += 1;
      if (lead.status === "closed") closedEnquiriesInPeriod += 1;
    }
    if (inPrevRange(lead.created_at)) enquiriesPrevPeriod += 1;
  }

  let publishedProperties = 0;
  let pendingProperties = 0;
  let awaitingPublication = 0;
  let propertiesInPeriod = 0;
  let propertiesPrevPeriod = 0;
  let publishedInPeriod = 0;

  for (const property of properties) {
    if (property.status === "published") publishedProperties += 1;
    if (property.status === "pending") pendingProperties += 1;
    if (property.status === "pending" || (property.status === "published" && !property.publicly_visible)) {
      awaitingPublication += 1;
    }
    if (inRange(property.created_at)) {
      propertiesInPeriod += 1;
      if (property.status === "published") publishedInPeriod += 1;
    }
    if (inPrevRange(property.created_at)) propertiesPrevPeriod += 1;
  }

  let activeDeals = 0;
  let activeDealsValue = 0;
  let dealsInPeriod = 0;
  let closedDealsInPeriod = 0;
  let commissionReceivedTotal = 0;
  let commissionEarnedTotal = 0;
  let commissionReceivedInPeriod = 0;
  let commissionEarnedInPeriod = 0;
  let commissionPendingTotal = 0;
  let dealsAwaitingCommission = 0;

  for (const deal of deals) {
    const amount = Number(deal.commission_amount || 0);
    const paid = Number(deal.commission_paid || 0);
    const value = Number(deal.deal_value || 0);

    if (deal.status === "open") {
      activeDeals += 1;
      activeDealsValue += value;
    }
    if (deal.status !== "cancelled") {
      commissionReceivedTotal += paid;
      const pending = Math.max(0, amount - paid);
      commissionPendingTotal += pending;
      if (amount > paid) dealsAwaitingCommission += 1;
      if (inRange(deal.deal_date)) {
        dealsInPeriod += 1;
        commissionReceivedInPeriod += paid;
      }
    }
    if (deal.status === "closed") {
      commissionEarnedTotal += amount;
      if (inRange(deal.deal_date)) {
        closedDealsInPeriod += 1;
        commissionEarnedInPeriod += amount;
      }
    }
  }

  const bucket: "day" | "week" | "month" =
    daysClamped === null ? "month" : daysClamped > 45 ? "week" : "day";

  const series: OverviewSeriesPoint[] = [];
  const seriesByKey = new Map<string, OverviewSeriesPoint>();

  if (bucket === "day" && daysClamped !== null) {
    for (let offset = daysClamped - 1; offset >= 0; offset -= 1) {
      const dt = new Date(today);
      dt.setDate(dt.getDate() - offset);
      const key = isoDate(dt);
      const point: OverviewSeriesPoint = { key, label: shortMonthDay(dt), enquiries: 0, properties: 0, deals: 0, commission: 0 };
      series.push(point);
      seriesByKey.set(key, point);
    }
  } else if (bucket === "week" && daysClamped !== null) {
    const start = new Date(today);
    start.setDate(start.getDate() - (daysClamped - 1));
    const cursor = startOfWeek(start);
    const endWeek = startOfWeek(today);
    while (cursor <= endWeek) {
      const key = isoDate(cursor);
      const point: OverviewSeriesPoint = { key, label: shortMonthDay(cursor), enquiries: 0, properties: 0, deals: 0, commission: 0 };
      series.push(point);
      seriesByKey.set(key, point);
      cursor.setDate(cursor.getDate() + 7);
    }
  } else {
    for (let offset = 5; offset >= 0; offset -= 1) {
      const dt = new Date(today.getFullYear(), today.getMonth() - offset, 1);
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
      const point: OverviewSeriesPoint = { key, label: shortMonthYear(dt), enquiries: 0, properties: 0, deals: 0, commission: 0 };
      series.push(point);
      seriesByKey.set(key, point);
    }
  }

  const bucketKeyFor = (dateStr: string | undefined | null): string | null => {
    const day = dateStr?.slice(0, 10);
    if (!day) return null;
    if (bucket === "day") return day;
    if (bucket === "month") return day.slice(0, 7);
    const parsed = new Date(`${day}T00:00:00`);
    return Number.isNaN(parsed.getTime()) ? null : isoDate(startOfWeek(parsed));
  };

  for (const lead of leads) {
    if (!inRange(lead.created_at)) continue;
    const key = bucketKeyFor(lead.created_at);
    const point = key ? seriesByKey.get(key) : undefined;
    if (point) point.enquiries += 1;
  }
  for (const property of properties) {
    if (!inRange(property.created_at)) continue;
    const key = bucketKeyFor(property.created_at);
    const point = key ? seriesByKey.get(key) : undefined;
    if (point) point.properties += 1;
  }
  for (const deal of deals) {
    if (deal.status === "cancelled" || !inRange(deal.deal_date)) continue;
    const key = bucketKeyFor(deal.deal_date);
    const point = key ? seriesByKey.get(key) : undefined;
    if (point) {
      point.deals += 1;
      point.commission += Number(deal.commission_paid || 0);
    }
  }

  return {
    days: daysClamped,
    bucket,
    total_properties: properties.length,
    published_properties: publishedProperties,
    pending_properties: pendingProperties,
    awaiting_publication: awaitingPublication,
    properties_in_period: propertiesInPeriod,
    properties_prev_period: propertiesPrevPeriod,
    published_in_period: publishedInPeriod,
    total_enquiries: leads.length,
    open_enquiries: openEnquiries,
    enquiries_in_period: enquiriesInPeriod,
    enquiries_prev_period: enquiriesPrevPeriod,
    new_enquiries_followup: pipeline.new,
    visit_scheduled_count: pipeline.visit_scheduled,
    closed_enquiries_in_period: closedEnquiriesInPeriod,
    pipeline,
    active_deals: activeDeals,
    active_deals_value: activeDealsValue,
    deals_in_period: dealsInPeriod,
    closed_deals_in_period: closedDealsInPeriod,
    commission_received_total: commissionReceivedTotal,
    commission_earned_total: commissionEarnedTotal,
    commission_received_in_period: commissionReceivedInPeriod,
    commission_earned_in_period: commissionEarnedInPeriod,
    commission_pending_total: commissionPendingTotal,
    deals_awaiting_commission: dealsAwaitingCommission,
    team_count: teamCount,
    service_providers_count: serviceProvidersCount,
    series,
  };
}
