"use client";

import { useEffect, useState } from "react";
import type { Budget } from "@/lib/budget";
import { CURRENCIES } from "@/lib/money";
import { PanelHeader, Segmented, Sheet } from "./ui";

const THEME_KEY = "budget-tracker:theme";
type Theme = "auto" | "light" | "dark";

function readTheme(): Theme {
  try {
    const value = localStorage.getItem(THEME_KEY);
    return value === "dark" || value === "light" ? value : "auto";
  } catch {
    return "auto";
  }
}

function applyTheme(theme: Theme) {
  const dark = theme === "dark" || (theme === "auto" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
}

/** Follows the system while the theme is set to automatic. */
export function useSystemTheme() {
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => applyTheme(readTheme());
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);
}

export function SettingsDialog({
  budget,
  onChange,
  onStartEmpty,
  onExample,
  onClose,
}: {
  budget: Budget;
  onChange: (patch: Partial<Pick<Budget, "currency" | "hideCents">>) => void;
  onStartEmpty: () => void;
  onExample: () => void;
  onClose: () => void;
}) {
  const [theme, setTheme] = useState<Theme>(readTheme);
  const currencies = CURRENCIES.includes(budget.currency) ? CURRENCIES : [budget.currency, ...CURRENCIES];
  return (
    <Sheet label="Settings" onClose={onClose}>
      <PanelHeader title="Settings" onClose={onClose} />
      <div className="space-y-6 overflow-y-auto px-5 pb-6">
        <div className="flex items-center justify-between gap-4">
          <label htmlFor="currency" className="font-medium">
            Currency
          </label>
          <select id="currency" className="field w-28" value={budget.currency} onChange={(event) => onChange({ currency: event.target.value })}>
            {currencies.map((code) => (
              <option key={code}>{code}</option>
            ))}
          </select>
        </div>
        <label className="flex cursor-pointer items-center justify-between gap-4">
          <span className="font-medium">Round to whole amounts</span>
          <input type="checkbox" className="size-5 accent-ink" checked={budget.hideCents} onChange={(event) => onChange({ hideCents: event.target.checked })} />
        </label>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="font-medium">Appearance</span>
          <Segmented
            label="Appearance"
            value={theme}
            options={[
              { value: "auto", label: "Automatic" },
              { value: "light", label: "Light" },
              { value: "dark", label: "Dark" },
            ]}
            onChange={(next) => {
              setTheme(next);
              try {
                if (next === "auto") localStorage.removeItem(THEME_KEY);
                else localStorage.setItem(THEME_KEY, next);
              } catch {
                // The choice then only lasts until the page is closed.
              }
              applyTheme(next);
            }}
          />
        </div>
        <div className="border-t border-line pt-5">
          <h3 className="font-medium">Start over</h3>
          <p className="mt-1 text-soft">Both replace the budget in this browser. Files you saved are not affected.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="btn" onClick={onStartEmpty}>
              Empty budget
            </button>
            <button type="button" className="btn" onClick={onExample}>
              Load the example
            </button>
          </div>
        </div>
      </div>
    </Sheet>
  );
}
