/** Calendar months as "YYYY-MM" strings: lexically comparable, no time zones. */
export type YearMonth = string;

export const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const MONTHS_LONG = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function isYearMonth(value: unknown): value is YearMonth {
  return typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

export function ym(year: number, month: number): YearMonth {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}`;
}

export function yearOf(value: YearMonth): number {
  return Number(value.slice(0, 4));
}

/** 1-12 */
export function monthOf(value: YearMonth): number {
  return Number(value.slice(5, 7));
}

/** Continuous month number, so distances can be computed. */
export function monthIndex(value: YearMonth): number {
  return yearOf(value) * 12 + monthOf(value) - 1;
}

export function addMonths(value: YearMonth, delta: number): YearMonth {
  const index = monthIndex(value) + delta;
  return ym(Math.floor(index / 12), (((index % 12) + 12) % 12) + 1);
}

export function currentMonth(now = new Date()): YearMonth {
  return ym(now.getFullYear(), now.getMonth() + 1);
}

export function shortMonth(value: YearMonth): string {
  return MONTHS_SHORT[monthOf(value) - 1];
}

export function longMonth(value: YearMonth): string {
  return MONTHS_LONG[monthOf(value) - 1];
}

export function shortLabel(value: YearMonth): string {
  return `${shortMonth(value)} ${yearOf(value)}`;
}

export function longLabel(value: YearMonth): string {
  return `${longMonth(value)} ${yearOf(value)}`;
}
