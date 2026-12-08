import { describe, expect, it } from "vitest";
import {
  computeAgencyOverviewMetricsFallback,
  parseOverviewRange,
} from "@/lib/data/agency-overview";

describe("agency overview metrics", () => {
  it("parses overview date ranges safely with 30d default", () => {
    expect(parseOverviewRange("7d").days).toBe(7);
    expect(parseOverviewRange("30d").days).toBe(30);
    expect(parseOverviewRange("90d").days).toBe(90);
    expect(parseOverviewRange("all").days).toBe(0);
    expect(parseOverviewRange("invalid").key).toBe("30d");
    expect(parseOverviewRange(undefined).key).toBe("30d");
  });

  it("handles empty agency records with valid time-series buckets", () => {
    const metrics = computeAgencyOverviewMetricsFallback({
      properties: [],
      leads: [],
      deals: [],
      teamCount: 1,
      serviceProvidersCount: 0,
      days: 7,
      now: new Date("2026-12-08T12:00:00Z"),
    });

    expect(metrics.total_properties).toBe(0);
    expect(metrics.total_enquiries).toBe(0);
    expect(metrics.active_deals).toBe(0);
    expect(metrics.commission_received_in_period).toBe(0);
    expect(metrics.bucket).toBe("day");
    expect(metrics.series).toHaveLength(7);
    expect(metrics.pipeline).toEqual({
      new: 0,
      contacted: 0,
      visit_scheduled: 0,
      negotiating: 0,
      closed: 0,
      lost: 0,
    });
  });

  it("aggregates properties, pipeline stages, date filters, deals, and commissions accurately", () => {
    const now = new Date("2026-12-08T12:00:00Z");
    const metrics30 = computeAgencyOverviewMetricsFallback({
      properties: [
        { status: "published", publicly_visible: true, created_at: "2026-12-05T10:00:00Z" },
        { status: "published", publicly_visible: false, created_at: "2026-11-20T10:00:00Z" },
        { status: "pending", publicly_visible: false, created_at: "2026-10-15T10:00:00Z" },
      ],
      leads: [
        { status: "new", created_at: "2026-12-07T10:00:00Z" },
        { status: "contacted", created_at: "2026-12-01T10:00:00Z" },
        { status: "visit", created_at: "2026-11-28T10:00:00Z" },
        { status: "visit scheduled", created_at: "2026-11-02T10:00:00Z" },
        { status: "negotiating", created_at: "2026-10-20T10:00:00Z" },
        { status: "closed", created_at: "2026-12-02T10:00:00Z" },
        { status: "lost", created_at: "2026-11-15T10:00:00Z" },
      ],
      deals: [
        { status: "open", deal_value: 8500000, commission_amount: 170000, commission_paid: 50000, deal_date: "2026-12-04" },
        { status: "closed", deal_value: 5000000, commission_amount: 100000, commission_paid: 100000, deal_date: "2026-12-01" },
        { status: "cancelled", deal_value: 3000000, commission_amount: 60000, commission_paid: 0, deal_date: "2026-12-02" },
        { status: "closed", deal_value: 4000000, commission_amount: 80000, commission_paid: 80000, deal_date: "2026-10-10" },
      ],
      teamCount: 4,
      serviceProvidersCount: 2,
      days: 30,
      now,
    });

    expect(metrics30.total_properties).toBe(3);
    expect(metrics30.published_properties).toBe(2);
    expect(metrics30.pending_properties).toBe(1);
    expect(metrics30.awaiting_publication).toBe(2);
    expect(metrics30.properties_in_period).toBe(2);

    expect(metrics30.total_enquiries).toBe(7);
    expect(metrics30.open_enquiries).toBe(5);
    expect(metrics30.enquiries_in_period).toBe(5);
    expect(metrics30.enquiries_prev_period).toBe(2);
    expect(metrics30.pipeline).toEqual({
      new: 1,
      contacted: 1,
      visit_scheduled: 2,
      negotiating: 1,
      closed: 1,
      lost: 1,
    });

    expect(metrics30.active_deals).toBe(1);
    expect(metrics30.active_deals_value).toBe(8500000);
    expect(metrics30.closed_deals_in_period).toBe(1);
    expect(metrics30.commission_received_in_period).toBe(150000);
    expect(metrics30.commission_earned_in_period).toBe(100000);
    expect(metrics30.commission_pending_total).toBe(120000);
    expect(metrics30.deals_awaiting_commission).toBe(1);
    expect(metrics30.series).toHaveLength(30);

    const metrics90 = computeAgencyOverviewMetricsFallback({
      properties: [],
      leads: [],
      deals: [],
      teamCount: 1,
      serviceProvidersCount: 0,
      days: 90,
      now,
    });
    expect(metrics90.bucket).toBe("week");
    expect(metrics90.series.length).toBeGreaterThan(10);

    const metricsAll = computeAgencyOverviewMetricsFallback({
      properties: [],
      leads: [],
      deals: [],
      teamCount: 1,
      serviceProvidersCount: 0,
      days: 0,
      now,
    });
    expect(metricsAll.bucket).toBe("month");
    expect(metricsAll.series).toHaveLength(6);
  });
});
