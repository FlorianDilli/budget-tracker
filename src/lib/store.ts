"use client";

import { useSyncExternalStore } from "react";
import { EMPTY_BUDGET, readBudget, type Budget } from "./budget";
import { exampleBudget } from "./example";

/** The budget lives in this browser. Nothing here talks to a server. */
const KEY = "budget-tracker:v2";

export interface Saved {
  budget: Budget;
  /** Still the invented first-visit budget. */
  isExample: boolean;
  changedAt: string | null;
  /** Last time the budget was written to or read from a file. */
  fileAt: string | null;
}

let state: Saved | null = null;
let storageFailed = false;
const listeners = new Set<() => void>();

function read(): Saved {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const value = JSON.parse(raw) as Partial<Saved>;
      const budget = readBudget(value.budget);
      if (budget) {
        return {
          budget,
          isExample: value.isExample === true,
          changedAt: typeof value.changedAt === "string" ? value.changedAt : null,
          fileAt: typeof value.fileAt === "string" ? value.fileAt : null,
        };
      }
    }
  } catch {
    storageFailed = true;
  }
  return { budget: exampleBudget(), isExample: true, changedAt: null, fileAt: null };
}

function getSnapshot(): Saved {
  state ??= read();
  return state;
}

function emit() {
  listeners.forEach((listener) => listener());
}

function commit(next: Saved) {
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
    storageFailed = false;
  } catch {
    storageFailed = true;
  }
  emit();
}

function subscribe(listener: () => void) {
  // Keeps a second tab from overwriting this one with an old budget.
  const onStorage = (event: StorageEvent) => {
    if (event.key !== KEY && event.key !== null) return;
    state = read();
    emit();
  };
  listeners.add(listener);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** Null while the page is being prepared on the server. */
export function useSaved(): Saved | null {
  return useSyncExternalStore(subscribe, getSnapshot, () => null);
}

export const store = {
  get: getSnapshot,
  /** False when the browser refuses to keep data (private mode, full storage). */
  isPersisting: () => !storageFailed,
  update(change: (budget: Budget) => Budget) {
    const current = getSnapshot();
    commit({ ...current, budget: change(current.budget), changedAt: new Date().toISOString() });
  },
  /** Used by undo: puts a previous state back exactly as it was. */
  restore(previous: Saved) {
    commit(previous);
  },
  replaceFromFile(budget: Budget) {
    const now = new Date().toISOString();
    commit({ budget, isExample: false, changedAt: now, fileAt: now });
  },
  markFileSaved(at: string) {
    commit({ ...getSnapshot(), fileAt: at });
  },
  startEmpty() {
    const { currency, hideCents } = getSnapshot().budget;
    commit({ budget: { ...EMPTY_BUDGET, currency, hideCents }, isExample: false, changedAt: null, fileAt: null });
  },
  loadExample() {
    commit({ budget: exampleBudget(), isExample: true, changedAt: null, fileAt: null });
  },
};
