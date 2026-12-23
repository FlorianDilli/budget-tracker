import { divideCents, normalizeCurrency, type Cents } from "./money";
import { addMonths, isYearMonth, monthIndex, monthOf, shortMonth, ym, type YearMonth } from "./months";

export type Kind = "in" | "out";

/** `from: null` means "since the beginning". The first price always has it. */
export interface Price {
  from: YearMonth | null;
  cents: Cents;
}

export interface Entry {
  id: string;
  name: string;
  kind: Kind;
  categoryId: string | null;
  /** Paid every N months. 1 = monthly, 12 = yearly. */
  every: number;
  /** Any month in which a payment happens. The rest of the rhythm follows from it. */
  anchor: YearMonth | null;
  prices: Price[];
  start: YearMonth | null;
  end: YearMonth | null;
  note: string;
}

export interface Category {
  id: string;
  name: string;
  /** Index into CATEGORY_COLORS. */
  color: number;
}

export interface Budget {
  currency: string;
  hideCents: boolean;
  categories: Category[];
  entries: Entry[];
}

/**
 * "even": every payment counts as a monthly share (a yearly 240 is 20 a month).
 * "paid": a payment counts in full, in the month it is taken.
 */
export type Lens = "even" | "paid";

export const CATEGORY_COLORS = [
  "var(--c0)",
  "var(--c1)",
  "var(--c2)",
  "var(--c3)",
  "var(--c4)",
  "var(--c5)",
  "var(--c6)",
  "var(--c7)",
  "var(--c8)",
  "var(--c9)",
];
export const OTHER_COLOR = "var(--other)";
export const OTHER_NAME = "Other";

export const EMPTY_BUDGET: Budget = { currency: "EUR", hideCents: false, categories: [], entries: [] };

export function newId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

export function categoryColor(category: Category | undefined): string {
  return category ? CATEGORY_COLORS[category.color % CATEGORY_COLORS.length] : OTHER_COLOR;
}

/** The least used colour, so new categories stay distinguishable. */
export function nextColor(categories: Category[]): number {
  const used = CATEGORY_COLORS.map((_, index) => categories.filter((c) => c.color === index).length);
  return used.indexOf(Math.min(...used));
}

// ------------------------------------------------------------------ one entry

export function isActive(entry: Entry, month: YearMonth): boolean {
  return !(entry.start && entry.start > month) && !(entry.end && entry.end < month);
}

/** Index of the price that applies in a month. */
export function priceIndexAt(prices: Price[], month: YearMonth): number {
  let found = 0;
  prices.forEach((price, index) => {
    if (price.from === null || price.from <= month) found = index;
  });
  return found;
}

export function priceAt(entry: Entry, month: YearMonth): Cents {
  return entry.prices[priceIndexAt(entry.prices, month)]?.cents ?? 0;
}

/** Whether the rhythm puts a payment in this month, ignoring start and end. */
export function rhythmHits(every: number, anchor: YearMonth | null, month: YearMonth): boolean {
  if (every === 1) return true;
  if (!anchor) return false;
  return (monthIndex(month) - monthIndex(anchor)) % every === 0;
}

export function isDue(entry: Entry, month: YearMonth): boolean {
  return isActive(entry, month) && rhythmHits(entry.every, entry.anchor, month);
}

export function monthlyShare(entry: Entry, month: YearMonth): Cents {
  return isActive(entry, month) ? divideCents(priceAt(entry, month), entry.every) : 0;
}

export function valueIn(entry: Entry, month: YearMonth, lens: Lens): Cents {
  if (lens === "even") return monthlyShare(entry, month);
  return isDue(entry, month) ? priceAt(entry, month) : 0;
}

/** First payment on or after a month, or null if there is none. */
export function nextPayment(entry: Entry, from: YearMonth): YearMonth | null {
  const start = entry.start && entry.start > from ? entry.start : from;
  for (let offset = 0; offset < entry.every; offset++) {
    const month = addMonths(start, offset);
    if (isDue(entry, month)) return month;
  }
  return null;
}

export function rhythmName(every: number): string {
  if (every === 1) return "monthly";
  if (every === 3) return "quarterly";
  if (every === 6) return "half-yearly";
  if (every === 12) return "yearly";
  if (every % 12 === 0) return `every ${every / 12} years`;
  return `every ${every} months`;
}

/** "yearly, Mar" or "quarterly, Feb May Aug Nov". */
export function rhythmLabel(entry: Pick<Entry, "every" | "anchor">): string {
  const name = rhythmName(entry.every);
  if (entry.every === 1) return name;
  if (!entry.anchor) return `${name}, month not set`;
  if (entry.every > 12) return `${name}, ${shortMonth(entry.anchor)}`;
  if (12 % entry.every !== 0 || entry.every === 2) return name;
  const first = ((monthOf(entry.anchor) - 1) % entry.every) + 1;
  const months: string[] = [];
  for (let month = first; month <= 12; month += entry.every) months.push(shortMonth(ym(2000, month)));
  return `${name}, ${months.join(" ")}`;
}

// ---------------------------------------------------------------- whole budget

export interface Line {
  entry: Entry;
  value: Cents;
  monthly: Cents;
}

export interface Group {
  category: Category | null;
  color: string;
  name: string;
  value: Cents;
  lines: Line[];
}

export interface MonthPlan {
  month: YearMonth;
  income: Line[];
  groups: Group[];
  inactive: Entry[];
  totalIn: Cents;
  totalOut: Cents;
  left: Cents;
}

export function totalsFor(budget: Budget, month: YearMonth, lens: Lens) {
  let totalIn = 0;
  let totalOut = 0;
  for (const entry of budget.entries) {
    const value = valueIn(entry, month, lens);
    if (entry.kind === "in") totalIn += value;
    else totalOut += value;
  }
  return { totalIn, totalOut, left: totalIn - totalOut };
}

const byValue = (a: Line, b: Line) => b.value - a.value || b.monthly - a.monthly || a.entry.name.localeCompare(b.entry.name);

export function planMonth(budget: Budget, month: YearMonth, lens: Lens): MonthPlan {
  const income: Line[] = [];
  const inactive: Entry[] = [];
  const grouped = new Map<string | null, Line[]>();
  const known = new Map(budget.categories.map((category) => [category.id, category]));

  for (const entry of budget.entries) {
    if (!isActive(entry, month)) {
      inactive.push(entry);
      continue;
    }
    const line: Line = { entry, value: valueIn(entry, month, lens), monthly: monthlyShare(entry, month) };
    if (entry.kind === "in") income.push(line);
    else {
      const key = entry.categoryId && known.has(entry.categoryId) ? entry.categoryId : null;
      const list = grouped.get(key);
      if (list) list.push(line);
      else grouped.set(key, [line]);
    }
  }

  const weight = (lines: Line[]) => lines.reduce((sum, line) => sum + line.monthly, 0);
  const groups = [...grouped]
    .map(([id, lines]): Group => {
      const category = id ? (known.get(id) ?? null) : null;
      return {
        category,
        color: categoryColor(category ?? undefined),
        name: category?.name ?? OTHER_NAME,
        value: lines.reduce((sum, line) => sum + line.value, 0),
        lines: lines.sort(byValue),
      };
    })
    .sort((a, b) => b.value - a.value || weight(b.lines) - weight(a.lines) || a.name.localeCompare(b.name));

  return { month, income: income.sort(byValue), groups, inactive, ...totalsFor(budget, month, lens) };
}

export interface Payment {
  entry: Entry;
  month: YearMonth;
  cents: Cents;
}

/** Everything that is not monthly, in the order it will be taken. */
export function irregularPayments(budget: Budget, from: YearMonth, months: number): Payment[] {
  const list: Payment[] = [];
  for (let offset = 0; offset < months; offset++) {
    const month = addMonths(from, offset);
    for (const entry of budget.entries) {
      if (entry.every > 1 && isDue(entry, month)) list.push({ entry, month, cents: priceAt(entry, month) });
    }
  }
  return list;
}

export interface Change {
  entry: Entry;
  type: "started" | "ended" | "price";
  before: Cents;
  after: Cents;
}

/** What is different from the month before: started, ended or repriced entries. */
export function changesIn(budget: Budget, month: YearMonth): Change[] {
  const previous = addMonths(month, -1);
  const changes: Change[] = [];
  for (const entry of budget.entries) {
    const was = isActive(entry, previous);
    const is = isActive(entry, month);
    const before = priceAt(entry, previous);
    const after = priceAt(entry, month);
    if (is && !was) changes.push({ entry, type: "started", before: 0, after });
    else if (was && !is) changes.push({ entry, type: "ended", before, after: 0 });
    else if (is && before !== after) changes.push({ entry, type: "price", before, after });
  }
  return changes;
}

// --------------------------------------------------------------------- editing

/** Sorted by month, one price per month, no repeated values, first one open-ended. */
export function cleanPrices(prices: Price[]): Price[] {
  const byMonth = new Map<string, Price>();
  for (const price of prices) byMonth.set(price.from ?? "", price);
  const sorted = [...byMonth.values()].sort((a, b) => (a.from ?? "").localeCompare(b.from ?? ""));
  const result: Price[] = [];
  for (const price of sorted) {
    if (result.length === 0) result.push({ from: null, cents: price.cents });
    else if (result[result.length - 1].cents !== price.cents) result.push(price);
  }
  return result.length ? result : [{ from: null, cents: 0 }];
}

/** "from": the price changed in `month`. "always": the old number was simply wrong. */
export function setPrice(prices: Price[], cents: Cents, month: YearMonth, mode: "from" | "always"): Price[] {
  const index = priceIndexAt(prices, month);
  if (mode === "always" || !prices.length) {
    return cleanPrices(prices.length ? prices.map((p, i) => (i === index ? { ...p, cents } : p)) : [{ from: null, cents }]);
  }
  return cleanPrices([...prices, { from: month, cents }]);
}

export function upsertEntry(budget: Budget, entry: Entry): Budget {
  const exists = budget.entries.some((item) => item.id === entry.id);
  return {
    ...budget,
    entries: exists ? budget.entries.map((item) => (item.id === entry.id ? entry : item)) : [...budget.entries, entry],
  };
}

// ------------------------------------------------------------------ validation

const text = (value: unknown) => (typeof value === "string" ? value : "");
const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/** Checks data from a file or from browser storage. Returns null when it is not a budget. */
export function readBudget(value: unknown): Budget | null {
  if (!record(value) || !Array.isArray(value.entries) || !Array.isArray(value.categories)) return null;
  const categories: Category[] = [];
  for (const raw of value.categories) {
    if (!record(raw) || !text(raw.id) || !text(raw.name)) return null;
    const color = Number(raw.color);
    categories.push({ id: text(raw.id), name: text(raw.name), color: Number.isInteger(color) && color >= 0 ? color : 0 });
  }
  const entries: Entry[] = [];
  for (const raw of value.entries) {
    if (!record(raw) || !text(raw.id) || !Array.isArray(raw.prices)) return null;
    const prices: Price[] = [];
    for (const price of raw.prices) {
      if (!record(price) || !Number.isSafeInteger(price.cents)) return null;
      prices.push({ from: isYearMonth(price.from) ? price.from : null, cents: price.cents as number });
    }
    const every = Number(raw.every);
    if (!Number.isInteger(every) || every < 1) return null;
    entries.push({
      id: text(raw.id),
      name: text(raw.name),
      kind: raw.kind === "in" ? "in" : "out",
      categoryId: text(raw.categoryId) || null,
      every,
      anchor: isYearMonth(raw.anchor) ? raw.anchor : null,
      prices: cleanPrices(prices),
      start: isYearMonth(raw.start) ? raw.start : null,
      end: isYearMonth(raw.end) ? raw.end : null,
      note: text(raw.note),
    });
  }
  return { currency: normalizeCurrency(value.currency), hideCents: value.hideCents === true, categories, entries };
}
