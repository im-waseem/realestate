import { describe, expect, it } from "vitest";
import { toneForStatus } from "@/components/dashboard/shared/StatusBadge";
import { formatInr, formatShortDate } from "@/components/dashboard/shared/format";

describe("dashboard shared primitives", () => {
  it("maps agency, property, and enquiry statuses to expected visual tones", () => {
    expect(toneForStatus("approved")).toBe("success");
    expect(toneForStatus("published")).toBe("success");
    expect(toneForStatus("Verified")).toBe("success");
    expect(toneForStatus("closed")).toBe("success");

    expect(toneForStatus("pending")).toBe("warn");
    expect(toneForStatus("visit scheduled")).toBe("warn");
    expect(toneForStatus("negotiating")).toBe("warn");

    expect(toneForStatus("rejected")).toBe("danger");
    expect(toneForStatus("suspended")).toBe("danger");
    expect(toneForStatus("lost")).toBe("danger");

    expect(toneForStatus("new")).toBe("info");
    expect(toneForStatus("contacted")).toBe("info");

    expect(toneForStatus("custom")).toBe("neutral");
  });

  it("formats INR values and short dates safely", () => {
    expect(formatInr(0)).toBe("₹0");
    expect(formatInr(150000)).toContain("1,50,000");
    expect(formatShortDate(null)).toBe("—");
    expect(formatShortDate("invalid-date")).toBe("—");
    expect(formatShortDate("2026-12-10T10:00:00Z")).toContain("Dec");
  });
});
