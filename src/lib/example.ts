import type { Budget, Kind } from "./budget";
import { addMonths, currentMonth, ym, yearOf } from "./months";

/** Smart defaults: what a name usually means. The first match wins. */
interface Hint {
  match: RegExp;
  category?: string;
  every?: number;
  kind?: Kind;
}

const HINTS: Hint[] = [
  { match: /salary|wage|gehalt|lohn|paycheck|pension|kindergeld|child benefit|bafög/i, kind: "in" },
  { match: /insurance|versicherung|haftpflicht|adac/i, category: "Insurance", every: 12 },
  { match: /car tax|kfz|vehicle tax/i, category: "Transport", every: 12 },
  { match: /rundfunk|gez|broadcast/i, category: "Housing", every: 3 },
  { match: /rent|miete|mortgage|electric|strom|heating|gas\b|water|internet|wifi|hausgeld|utilities/i, category: "Housing" },
  { match: /netflix|spotify|disney|youtube|icloud|google one|audible|prime|hbo|dazn|streaming|chatgpt|claude|adobe|playstation|xbox|newspaper|zeitung/i, category: "Subscriptions" },
  { match: /phone|mobile|handy|sim\b/i, category: "Subscriptions" },
  { match: /car\b|fuel|petrol|train|bus\b|ticket|transit|parking|bahn|leasing|bike/i, category: "Transport" },
  { match: /grocer|food|restaurant|eating|lebensmittel|einkauf|clothes|drogerie|haircut/i, category: "Living" },
  { match: /gym|fitness|sport|club|verein|yoga|climbing/i, category: "Health" },
  { match: /saving|etf|depot|invest|sparen|sparplan|pension plan|emergency fund/i, category: "Savings" },
  { match: /donation|spende|charity/i, category: "Giving" },
];

export function hintFor(name: string): Hint | null {
  return HINTS.find((hint) => hint.match.test(name)) ?? null;
}

/** Offered while a budget has few categories of its own. */
export const DEFAULT_CATEGORIES = ["Housing", "Living", "Subscriptions", "Transport", "Insurance", "Savings"];

export interface Starter {
  name: string;
  kind: Kind;
}

export const STARTERS: Starter[] = [
  { name: "Salary", kind: "in" },
  { name: "Rent", kind: "out" },
  { name: "Electricity", kind: "out" },
  { name: "Internet", kind: "out" },
  { name: "Groceries", kind: "out" },
  { name: "Phone", kind: "out" },
  { name: "Netflix", kind: "out" },
  { name: "Spotify", kind: "out" },
  { name: "Gym", kind: "out" },
  { name: "Car insurance", kind: "out" },
  { name: "Savings plan", kind: "out" },
];

/** Invented numbers, so a first visit shows a working budget instead of a blank page. */
export function exampleBudget(now = currentMonth()): Budget {
  const year = yearOf(now);
  const names = ["Housing", "Living", "Subscriptions", "Transport", "Insurance", "Savings"];
  const colors = [0, 1, 2, 4, 5, 3];
  const id = (name: string) => `example-${name.toLowerCase()}`;
  let counter = 0;
  const entry = (
    name: string,
    category: string | null,
    cents: number,
    every = 1,
    month = 1,
    extra: Partial<Budget["entries"][number]> = {},
  ): Budget["entries"][number] => ({
    id: `example-${counter++}`,
    name,
    kind: "out",
    categoryId: category ? id(category) : null,
    every,
    anchor: every === 1 ? null : ym(year, month),
    prices: [{ from: null, cents }],
    start: null,
    end: null,
    note: "",
    ...extra,
  });
  return {
    currency: "EUR",
    hideCents: false,
    categories: names.map((name, index) => ({ id: id(name), name, color: colors[index] })),
    entries: [
      entry("Salary", null, 315000, 1, 1, { kind: "in" }),
      entry("Subletting the garage", null, 9000, 1, 1, { kind: "in" }),
      entry("Rent", "Housing", 98000),
      entry("Electricity", "Housing", 7400),
      entry("Internet", "Housing", 3999),
      entry("Broadcasting fee", "Housing", 5508, 3, 2),
      entry("Groceries", "Living", 42000),
      entry("Eating out", "Living", 14000),
      entry("Gym", "Living", 2990, 1, 1, { start: now }),
      entry("Netflix", "Subscriptions", 1299, 1, 1, {
        prices: [
          { from: null, cents: 1299 },
          { from: now, cents: 1399 },
        ],
      }),
      entry("Spotify", "Subscriptions", 1099),
      entry("Phone plan", "Subscriptions", 1499),
      entry("Cloud storage", "Subscriptions", 2999, 12, 9),
      entry("Train ticket", "Transport", 6300),
      entry("Car tax", "Transport", 11800, 12, 5),
      entry("Car insurance", "Insurance", 48600, 12, 1),
      entry("Liability insurance", "Insurance", 6200, 12, 11),
      entry("ETF savings plan", "Savings", 35000),
      entry("Holiday fund", "Savings", 15000),
      entry("Donation", null, 6000, 6, 6),
      entry("Language course", "Living", 4500, 1, 1, { end: addMonths(now, -2) }),
    ],
  };
}
