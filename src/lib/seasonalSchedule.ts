/**
 * 12-month automatic seasonal effects scheduler.
 * Uses native Temporal API when available, falling back to Intl.DateTimeFormat
 * in the configured IANA time zone (default: Asia/Kolkata / IST).
 * Automatically activates at 00:00 on startDate and removes itself at 00:00 after endDate.
 */

export type SeasonalEffectId =
  | "new-year"
  | "valentine"
  | "holi"
  | "april-fools"
  | "workers-day"
  | "june-summer"
  | "july-monsoon"
  | "independence-day"
  | "ganesh-chaturthi"
  | "navratri"
  | "diwali"
  | "christmas-snowfall";

export interface SeasonalFestival {
  id: SeasonalEffectId;
  name: string;
  month: number;
  /** Inclusive ISO date (YYYY-MM-DD) when this occurrence starts */
  startDate: string;
  /** Inclusive ISO date (YYYY-MM-DD) when this occurrence ends */
  endDate: string;
}

export const ALL_SEASONAL_EFFECTS: Record<SeasonalEffectId, { name: string; month: number }> = {
  "new-year": { name: "New Year", month: 1 },
  valentine: { name: "Valentine's Day", month: 2 },
  holi: { name: "Holi", month: 3 },
  "april-fools": { name: "April Fools' Day", month: 4 },
  "workers-day": { name: "Workers' Day", month: 5 },
  "june-summer": { name: "Summer & Environment", month: 6 },
  "july-monsoon": { name: "Monsoon Rain", month: 7 },
  "independence-day": { name: "Independence Day", month: 8 },
  "ganesh-chaturthi": { name: "Ganesh Chaturthi", month: 9 },
  navratri: { name: "Navratri", month: 10 },
  diwali: { name: "Diwali", month: 11 },
  "christmas-snowfall": { name: "Christmas Snowfall", month: 12 },
};

/**
 * Exact lunar-calendar Indian festival windows (2026–2030, Drik Panchang / IST).
 * Each window includes the festival period and removes itself the day after endDate.
 */
const LUNAR_FESTIVALS_BY_YEAR: Record<
  number,
  Array<{ id: SeasonalEffectId; start: string; end: string }>
> = {
  2026: [
    { id: "holi", start: "2026-03-03", end: "2026-03-05" },
    { id: "ganesh-chaturthi", start: "2026-09-14", end: "2026-09-18" },
    { id: "navratri", start: "2026-10-11", end: "2026-10-19" },
    { id: "diwali", start: "2026-11-06", end: "2026-11-10" },
  ],
  2027: [
    { id: "holi", start: "2027-03-21", end: "2027-03-23" },
    { id: "ganesh-chaturthi", start: "2027-09-04", end: "2027-09-08" },
    { id: "navratri", start: "2027-09-30", end: "2027-10-08" },
    { id: "diwali", start: "2027-10-27", end: "2027-10-31" },
  ],
  2028: [
    { id: "holi", start: "2028-03-10", end: "2028-03-12" },
    { id: "ganesh-chaturthi", start: "2028-08-23", end: "2028-08-27" },
    { id: "navratri", start: "2028-09-19", end: "2028-09-27" },
    { id: "diwali", start: "2028-10-15", end: "2028-10-19" },
  ],
  2029: [
    { id: "holi", start: "2029-02-28", end: "2029-03-02" },
    { id: "ganesh-chaturthi", start: "2029-09-11", end: "2029-09-15" },
    { id: "navratri", start: "2029-10-08", end: "2029-10-16" },
    { id: "diwali", start: "2029-11-03", end: "2029-11-07" },
  ],
  2030: [
    { id: "holi", start: "2030-03-19", end: "2030-03-21" },
    { id: "ganesh-chaturthi", start: "2030-09-01", end: "2030-09-05" },
    { id: "navratri", start: "2030-09-28", end: "2030-10-06" },
    { id: "diwali", start: "2030-10-24", end: "2030-10-28" },
  ],
};

interface TemporalLike {
  Now?: {
    zonedDateTimeISO?: (timeZone: string) => {
      year: number;
      month: number;
      day: number;
      hour: number;
      minute: number;
      second: number;
    };
  };
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/**
 * Extracts calendar year/month/day and wall-clock time in the target IANA time zone.
 * Prefers native Temporal.Now.zonedDateTimeISO when available (Chrome 144+, Edge 144+, Firefox 139+),
 * with a zero-dependency Intl.DateTimeFormat fallback for Safari and older browsers.
 */
function getZonedParts(
  now: Date,
  timeZone: string,
): { year: number; month: number; day: number; hour: number; minute: number; second: number } {
  const temporal = (globalThis as { Temporal?: TemporalLike }).Temporal;
  if (temporal?.Now?.zonedDateTimeISO && Math.abs(now.getTime() - Date.now()) < 5000) {
    try {
      const zdt = temporal.Now.zonedDateTimeISO(timeZone);
      return {
        year: zdt.year,
        month: zdt.month,
        day: zdt.day,
        hour: zdt.hour,
        minute: zdt.minute,
        second: zdt.second,
      };
    } catch {
      // Fall through to Intl fallback
    }
  }

  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);

  const map: Record<string, number> = {};
  for (const p of parts) {
    if (p.type !== "literal") {
      map[p.type] = Number.parseInt(p.value, 10);
    }
  }

  return {
    year: map.year,
    month: map.month,
    day: map.day,
    hour: map.hour === 24 ? 0 : map.hour,
    minute: map.minute,
    second: map.second,
  };
}

/**
 * Builds the full schedule of seasonal windows for a given Gregorian year.
 */
export function getYearlySchedule(year: number): SeasonalFestival[] {
  const y = String(year);
  const windows: Array<{ id: SeasonalEffectId; start: string; end: string }> = [
    // Jan: New Year (Jan 1–3; Dec 31 is added below)
    { id: "new-year", start: `${y}-01-01`, end: `${y}-01-03` },
    // Feb: Valentine's Day (Feb 12–15)
    { id: "valentine", start: `${y}-02-12`, end: `${y}-02-15` },
    // Apr: April Fools' Day (Apr 1–2)
    { id: "april-fools", start: `${y}-04-01`, end: `${y}-04-02` },
    // May: International Workers' Day (May 1–2)
    { id: "workers-day", start: `${y}-05-01`, end: `${y}-05-02` },
    // Jun: World Environment Day (Jun 5) & Summer Solstice (Jun 20–22)
    { id: "june-summer", start: `${y}-06-05`, end: `${y}-06-05` },
    { id: "june-summer", start: `${y}-06-20`, end: `${y}-06-22` },
    // Jul: Peak Monsoon Rain (Jul 10–25)
    { id: "july-monsoon", start: `${y}-07-10`, end: `${y}-07-25` },
    // Aug: Indian Independence Day (Aug 14–16)
    { id: "independence-day", start: `${y}-08-14`, end: `${y}-08-16` },
    // Dec: Christmas Snowfall (Dec 15–30) & New Year's Eve (Dec 31)
    { id: "christmas-snowfall", start: `${y}-12-15`, end: `${y}-12-30` },
    { id: "new-year", start: `${y}-12-31`, end: `${y}-12-31` },
  ];

  // Add lunar-calendar festivals (exact 2026–2030 dates, or sensible seasonal fallbacks beyond 2030)
  const lunar = LUNAR_FESTIVALS_BY_YEAR[year] ?? [
    { id: "holi" as const, start: `${y}-03-10`, end: `${y}-03-14` },
    { id: "ganesh-chaturthi" as const, start: `${y}-09-05`, end: `${y}-09-10` },
    { id: "navratri" as const, start: `${y}-10-10`, end: `${y}-10-18` },
    { id: "diwali" as const, start: `${y}-11-01`, end: `${y}-11-05` },
  ];

  return [...windows, ...lunar]
    .map((w) => ({
      id: w.id,
      name: ALL_SEASONAL_EFFECTS[w.id].name,
      month: ALL_SEASONAL_EFFECTS[w.id].month,
      startDate: w.start,
      endDate: w.end,
    }))
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
}

export function isValidSeasonalEffectId(value: string | null | undefined): value is SeasonalEffectId {
  return Boolean(value && value in ALL_SEASONAL_EFFECTS);
}

/**
 * Returns the active seasonal festival for the given instant in the configured time zone,
 * or null if no festival window is active today.
 */
export function getActiveFestival(
  now: Date = new Date(),
  timeZone = "Asia/Kolkata",
): SeasonalFestival | null {
  const { year, month, day } = getZonedParts(now, timeZone);
  const todayIso = `${year}-${pad2(month)}-${pad2(day)}`;
  const schedule = getYearlySchedule(year);

  for (const item of schedule) {
    if (todayIso >= item.startDate && todayIso <= item.endDate) {
      return item;
    }
  }
  return null;
}

/**
 * Computes milliseconds until the next midnight (+2s buffer) in the target time zone,
 * so an open browser tab automatically enables or removes an effect when the date flips.
 */
export function getMsUntilNextDay(now: Date = new Date(), timeZone = "Asia/Kolkata"): number {
  const { hour, minute, second } = getZonedParts(now, timeZone);
  const elapsedSec = hour * 3600 + minute * 60 + second;
  const remainingSec = Math.max(1, 86400 - elapsedSec + 2);
  // Cap at 6 hours to keep timer drift negligible across sleep/wake
  return Math.min(remainingSec * 1000, 6 * 3600 * 1000);
}
