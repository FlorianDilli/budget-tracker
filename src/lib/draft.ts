import {
  cleanPrices,
  newId,
  nextColor,
  priceAt,
  priceIndexAt,
  setPrice,
  upsertEntry,
  type Budget,
  type Category,
  type Entry,
  type Kind,
  type Price,
} from "./budget";
import { hintFor, type Starter } from "./example";
import type { Cents } from "./money";
import type { YearMonth } from "./months";

/** What the entry form holds. It is only turned into an Entry for the preview and on save. */
export interface EntryDraft {
  id: string;
  isNew: boolean;
  kind: Kind;
  name: string;
  /** Price in the month being viewed. */
  amount: Cents | null;
  amountTouched: boolean;
  priceMode: "from" | "always";
  prices: Price[];
  every: number;
  anchor: YearMonth | null;
  categoryId: string | null;
  /** Set when the entry goes into a category that does not exist yet. */
  newCategory: string | null;
  newCategoryId: string;
  start: YearMonth | null;
  end: YearMonth | null;
  note: string;
  /** Choices made by hand are never overwritten by suggestions. */
  picked: { kind: boolean; every: boolean; category: boolean };
}

export function newDraft(budget: Budget, month: YearMonth, starter?: Starter): EntryDraft {
  const draft: EntryDraft = {
    id: newId(),
    isNew: true,
    kind: starter?.kind ?? "out",
    name: "",
    amount: null,
    amountTouched: false,
    priceMode: "always",
    prices: [],
    every: 1,
    anchor: month,
    categoryId: null,
    newCategory: null,
    newCategoryId: newId(),
    start: null,
    end: null,
    note: "",
    picked: { kind: false, every: false, category: false },
  };
  return starter ? withName(draft, starter.name, budget) : draft;
}

export function editDraft(entry: Entry, month: YearMonth): EntryDraft {
  return {
    id: entry.id,
    isNew: false,
    kind: entry.kind,
    name: entry.name,
    amount: priceAt(entry, month),
    amountTouched: false,
    priceMode: "from",
    prices: entry.prices,
    every: entry.every,
    anchor: entry.anchor,
    categoryId: entry.categoryId,
    newCategory: null,
    newCategoryId: newId(),
    start: entry.start,
    end: entry.end,
    note: entry.note,
    picked: { kind: true, every: true, category: true },
  };
}

export function sameName(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

export function chooseCategory(draft: EntryDraft, budget: Budget, name: string): EntryDraft {
  const existing = budget.categories.find((category) => sameName(category.name, name));
  return existing
    ? { ...draft, categoryId: existing.id, newCategory: null }
    : { ...draft, categoryId: null, newCategory: name.trim() || null };
}

/** Typing "Netflix" is enough to suggest a category and a rhythm. */
export function withName(draft: EntryDraft, name: string, budget: Budget): EntryDraft {
  let next: EntryDraft = { ...draft, name };
  if (!draft.isNew) return next;
  const hint = hintFor(name);
  if (!draft.picked.kind) next.kind = hint?.kind ?? "out";
  if (!draft.picked.every) next.every = hint?.every ?? 1;
  if (!draft.picked.category) next = hint?.category ? chooseCategory(next, budget, hint.category) : { ...next, categoryId: null, newCategory: null };
  return next;
}

/** Only ask "since when?" if the answer makes a difference. */
export function asksSince(draft: EntryDraft, month: YearMonth): boolean {
  if (draft.isNew || !draft.amountTouched || draft.amount === null) return false;
  if (draft.start && draft.start >= month) return false;
  const current = draft.prices[priceIndexAt(draft.prices, month)];
  return current !== undefined && current.from !== month && current.cents !== draft.amount;
}

/** The price list including the amount currently typed. */
export function draftPrices(draft: EntryDraft, month: YearMonth): Price[] {
  if (draft.amount === null || (!draft.amountTouched && draft.prices.length)) return draft.prices;
  return setPrice(draft.prices, draft.amount, month, asksSince(draft, month) ? draft.priceMode : "always");
}

export interface DraftErrors {
  name?: string;
  amount?: string;
  anchor?: string;
  end?: string;
}

export function checkDraft(draft: EntryDraft): DraftErrors {
  const errors: DraftErrors = {};
  if (!draft.name.trim()) errors.name = "Give it a name you will recognise.";
  if (draft.amount === null) errors.amount = "Enter an amount, for example 13.99.";
  if (draft.every > 1 && !draft.anchor) errors.anchor = "Pick a month in which it is paid.";
  if (draft.start && draft.end && draft.end < draft.start) errors.end = "The last month is before the first one.";
  return errors;
}

/** The budget as it would look with this draft saved. Null while there is nothing to show. */
export function applyDraft(budget: Budget, draft: EntryDraft, month: YearMonth): Budget | null {
  if (draft.isNew && draft.amount === null) return null;
  let categories = budget.categories;
  let categoryId = draft.categoryId;
  if (draft.kind === "in") categoryId = null;
  else if (draft.newCategory) {
    categories = [...categories, { id: draft.newCategoryId, name: draft.newCategory, color: nextColor(categories) }];
    categoryId = draft.newCategoryId;
  }
  const entry: Entry = {
    id: draft.id,
    name: draft.name.trim(),
    kind: draft.kind,
    categoryId,
    every: draft.every,
    anchor: draft.every === 1 ? null : draft.anchor,
    prices: cleanPrices(draftPrices(draft, month)),
    start: draft.start,
    end: draft.end,
    note: draft.note.trim(),
  };
  return upsertEntry({ ...budget, categories }, entry);
}

// ------------------------------------------------------------------ categories

export function applyCategory(budget: Budget, draft: Category): Budget {
  const name = draft.name.trim();
  const twin = budget.categories.find((category) => category.id !== draft.id && sameName(category.name, name));
  if (twin) {
    return {
      ...budget,
      categories: budget.categories.filter((category) => category.id !== draft.id),
      entries: budget.entries.map((entry) => (entry.categoryId === draft.id ? { ...entry, categoryId: twin.id } : entry)),
    };
  }
  return { ...budget, categories: budget.categories.map((category) => (category.id === draft.id ? { ...draft, name: name || category.name } : category)) };
}

export function removeCategory(budget: Budget, id: string): Budget {
  return {
    ...budget,
    categories: budget.categories.filter((category) => category.id !== id),
    entries: budget.entries.map((entry) => (entry.categoryId === id ? { ...entry, categoryId: null } : entry)),
  };
}
