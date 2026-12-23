import { parse } from "smol-toml";
import { cleanPrices, newId, nextColor, type Budget, type Category, type Entry, type Price } from "../budget";
import { normalizeCurrency, type Cents } from "../money";
import { currentMonth, isYearMonth, monthOf, ym, yearOf, type YearMonth } from "../months";
import { parseTomlCompat } from "./toml-compat";

/**
 * Reads the recurring transactions of the previous Budget Tracker (TOML).
 *
 * The old app stored full dates but only ever evaluated whole months, so turning
 * dates into months gives the same numbers. Its bank statement data is not used.
 */

type Table = Record<string, unknown>;

export interface LegacyResult {
  budget: Budget;
  /** Names of entries whose payment month was missing or contradictory. */
  check: string[];
  cashEntries: number;
}

const isTable = (value: unknown): value is Table =>
  value !== null && typeof value === "object" && !Array.isArray(value) && !(value instanceof Date);
const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

function parseToml(source: string): Table {
  try {
    return parse(source) as Table;
  } catch (error) {
    const lenient = parseTomlCompat(source);
    if (lenient.ok) return lenient.value;
    throw error;
  }
}

/** "2025-03-15", "2025-03-start", "2025-03-end" or a native TOML date. */
function toMonth(value: unknown): YearMonth | null {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : ym(value.getUTCFullYear(), value.getUTCMonth() + 1);
  }
  const month = text(value).slice(0, 7);
  return isYearMonth(month) ? month : null;
}

const toCents = (value: unknown): Cents | null =>
  typeof value === "number" && Number.isFinite(value) ? Math.round(value * 100) : null;

function anchorFor(every: number, months: number[], start: YearMonth | null): { anchor: YearMonth | null; check: boolean } {
  if (every === 1) return { anchor: null, check: false };
  if (!months.length) return { anchor: start, check: true };
  const sameRhythm = months.every((month) => (month - months[0]) % every === 0);
  const certain = 12 % every === 0 && sameRhythm;
  const year = start && monthOf(start) === months[0] ? yearOf(start) : yearOf(currentMonth());
  return { anchor: ym(year, months[0]), check: !certain };
}

export function convertLegacy(financialsToml: string, settingsToml = ""): LegacyResult {
  const root = parseToml(financialsToml);
  const settings = settingsToml ? parseToml(settingsToml) : {};
  const user = isTable(settings.user) ? settings.user : {};
  const categories: Category[] = [];
  const check: string[] = [];
  const entries: Entry[] = [];

  const categoryIdFor = (name: string): string | null => {
    if (!name || name.toLowerCase() === "general") return null;
    const existing = categories.find((category) => category.name.toLowerCase() === name.toLowerCase());
    if (existing) return existing.id;
    const category = { id: newId(), name, color: nextColor(categories) };
    categories.push(category);
    return category.id;
  };

  const rows = Array.isArray(root.recurring_transactions) ? root.recurring_transactions : [];
  for (const raw of rows) {
    if (!isTable(raw)) continue;
    const base = toCents(raw.amount);
    const history = (Array.isArray(raw.amount_history) ? raw.amount_history : [])
      .filter(isTable)
      .map((item) => ({ date: String(item.from instanceof Date ? item.from.toISOString() : text(item.from)), from: toMonth(item.from), cents: toCents(item.amount) }))
      .filter((item): item is { date: string; from: YearMonth; cents: Cents } => item.from !== null && item.cents !== null)
      // "2025-03-end" sorts after every numbered day and "start" must sort before them.
      .sort((a, b) => a.date.replace("start", "00").localeCompare(b.date.replace("start", "00")));
    if (base === null && !history.length) continue;

    // Same rule as before: without a start date, the first dated price is the start.
    let start = toMonth(raw.start_date) ?? history[0]?.from ?? null;
    if (base === null && start && history[0] && start < history[0].from) start = history[0].from;
    const signed: Price[] = [
      ...(base !== null ? [{ from: null, cents: base }] : []),
      ...history.map(({ from, cents }) => ({ from, cents })),
    ];
    const kept = signed.filter((price, index) => {
      const next = signed[index + 1];
      return !(next?.from && start && next.from <= start);
    });

    const income = kept[kept.length - 1].cents >= 0;
    const every = Number.isInteger(raw.recurrence_months) && Number(raw.recurrence_months) >= 1 ? Number(raw.recurrence_months) : 1;
    const paymentMonth = Array.isArray(raw.payment_month) ? raw.payment_month : [raw.payment_month];
    const months = paymentMonth.filter((month): month is number => Number.isInteger(month) && month >= 1 && month <= 12);
    const { anchor, check: needsCheck } = anchorFor(every, months, toMonth(raw.start_date));

    const description = text(raw.description);
    const name = text(raw.intuitive_name) || description || "Untitled";
    const purpose = text(raw.purpose) || text(raw.verwendungszweck);
    if (needsCheck) check.push(name);

    entries.push({
      id: newId(),
      name,
      kind: income ? "in" : "out",
      categoryId: income ? null : categoryIdFor(text(raw.category)),
      every,
      anchor,
      prices: cleanPrices(kept.map((price) => ({ from: price.from, cents: income ? price.cents : -price.cents }))),
      start,
      end: toMonth(raw.end_date),
      note: [description !== name ? description : "", purpose].filter(Boolean).join(" · "),
    });
  }

  const cash = isTable(root.cash) && Array.isArray(root.cash.entries) ? root.cash.entries.length : 0;
  return {
    budget: {
      currency: normalizeCurrency(user.currency_symbol),
      hideCents: user.round_amounts === true,
      categories,
      entries,
    },
    check,
    cashEntries: cash,
  };
}
