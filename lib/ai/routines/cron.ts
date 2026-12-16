export function validateTimezone(timeZone: string): string {
  const cleaned = timeZone.trim() || "Asia/Kolkata";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: cleaned }).format(new Date());
    return cleaned;
  } catch {
    throw new Error(`Invalid IANA timezone "${cleaned}".`);
  }
}

type CronFieldMatcher = (value: number) => boolean;

function parseCronField(field: string, min: number, max: number, label: string): CronFieldMatcher {
  const parts = field.split(",");
  const allowed = new Set<number>();

  for (const rawPart of parts) {
    const part = rawPart.trim();
    if (!part) throw new Error(`Invalid empty ${label} cron segment.`);

    const [rangePart, stepStr] = part.split("/");
    const step = stepStr ? Number(stepStr) : 1;
    if (!Number.isInteger(step) || step < 1 || step > max) {
      throw new Error(`Invalid cron step "${part}" in ${label}.`);
    }

    let start = min;
    let end = max;
    if (rangePart !== "*") {
      if (rangePart.includes("-")) {
        const [sStr, eStr] = rangePart.split("-");
        start = Number(sStr);
        end = Number(eStr);
      } else {
        start = Number(rangePart);
        end = stepStr ? max : start;
      }
    }

    if (
      !Number.isInteger(start) ||
      !Number.isInteger(end) ||
      start < min ||
      end > max ||
      start > end
    ) {
      throw new Error(`Invalid cron range "${part}" in ${label} (${min}-${max}).`);
    }

    for (let v = start; v <= end; v += step) {
      allowed.add(v);
    }
  }

  return (value: number) => allowed.has(value);
}

export type ParsedCron = {
  minute: CronFieldMatcher;
  hour: CronFieldMatcher;
  dayOfMonth: CronFieldMatcher;
  month: CronFieldMatcher;
  dayOfWeek: CronFieldMatcher;
};

export function parseCronExpression(expr: string): ParsedCron {
  const tokens = expr.trim().split(/\s+/);
  if (tokens.length !== 5) {
    throw new Error("Cron expression must have exactly 5 fields: minute hour day month weekday.");
  }
  const [m, h, dom, mon, dow] = tokens;
  return {
    minute: parseCronField(m, 0, 59, "minute"),
    hour: parseCronField(h, 0, 23, "hour"),
    dayOfMonth: parseCronField(dom, 1, 31, "day-of-month"),
    month: parseCronField(mon, 1, 12, "month"),
    dayOfWeek: (val: number) =>
      parseCronField(dow.replace(/\b7\b/g, "0"), 0, 6, "day-of-week")(val),
  };
}

const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export function getZonedDateParts(date: Date, timeZone: string) {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    weekday: "short",
    hour12: false,
  });

  const parts = fmt.formatToParts(date);
  const lookup = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "";

  const hourRaw = Number(lookup("hour"));
  return {
    year: Number(lookup("year")),
    month: Number(lookup("month")),
    day: Number(lookup("day")),
    hour: hourRaw === 24 ? 0 : hourRaw,
    minute: Number(lookup("minute")),
    weekday: WEEKDAY_MAP[lookup("weekday")] ?? 0,
  };
}

/**
 * Compute the next UTC ISO timestamp matching a 5-field cron expression in `timeZone`.
 */
export function computeNextCronRun(options: {
  cronExpression: string;
  timeZone: string;
  afterDate?: Date;
}): string {
  const tz = validateTimezone(options.timeZone);
  const parsed = parseCronExpression(options.cronExpression);
  const start = new Date((options.afterDate ?? new Date()).getTime());
  start.setUTCSeconds(0, 0);
  // Move at least one minute ahead
  let cursorMs = start.getTime() + 60_000;
  const maxSteps = 366 * 24 * 60;

  for (let i = 0; i < maxSteps; i += 1) {
    const candidate = new Date(cursorMs);
    const p = getZonedDateParts(candidate, tz);

    if (!parsed.month(p.month) || !parsed.dayOfMonth(p.day) || !parsed.dayOfWeek(p.weekday)) {
      // Advance by ~23h to skip non-matching day quickly without missing DST shifts
      cursorMs += 23 * 60 * 60_000;
      continue;
    }
    if (!parsed.hour(p.hour)) {
      cursorMs += (60 - p.minute) * 60_000;
      continue;
    }
    if (parsed.minute(p.minute)) {
      return candidate.toISOString();
    }
    cursorMs += 60_000;
  }

  throw new Error(`No matching execution time found within 366 days for "${options.cronExpression}".`);
}

export function isWithinQuietHours(options: {
  now?: Date;
  timeZone: string;
  quietStartHour?: number;
  quietEndHour?: number;
}): boolean {
  const start = options.quietStartHour ?? 20; // 8 PM default
  const end = options.quietEndHour ?? 9; // 9 AM default
  const parts = getZonedDateParts(options.now ?? new Date(), validateTimezone(options.timeZone));
  if (start === end) return false;
  if (start > end) {
    return parts.hour >= start || parts.hour < end;
  }
  return parts.hour >= start && parts.hour < end;
}
