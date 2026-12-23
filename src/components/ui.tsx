"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { MONTHS_SHORT, monthOf, ym, yearOf, type YearMonth } from "@/lib/months";

const PATHS = {
  plus: "M12 5v14M5 12h14",
  close: "M6 6l12 12M18 6L6 18",
  back: "M15 5l-7 7 7 7",
  forward: "M9 5l7 7-7 7",
  down: "M5 9l7 7 7-7",
  open: "M3 7a2 2 0 012-2h4l2 2.5h8a2 2 0 012 2V17a2 2 0 01-2 2H5a2 2 0 01-2-2z",
  save: "M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19h14",
  settings: "M4 7h9M19 7h1M4 17h1M11 17h9M16 9.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM8 19.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5z",
  check: "M5 12.5l4.5 4.5L19 7.5",
} as const;

export function Icon({ name, size = 20 }: { name: keyof typeof PATHS; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
      <path d={PATHS[name]} />
    </svg>
  );
}

/** One choice out of a few, all visible. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  fill = false,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  fill?: boolean;
}) {
  const name = useId();
  return (
    <fieldset className={`inline-flex rounded-lg border border-edge bg-field p-[3px] ${fill ? "w-full" : ""}`}>
      <legend className="sr-only">{label}</legend>
      {options.map((option) => (
        <label
          key={option.value}
          className="flex min-h-[34px] flex-1 cursor-pointer items-center justify-center rounded-md px-3 text-sm whitespace-nowrap transition-colors has-checked:bg-ink has-checked:font-medium has-checked:text-bg has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink"
        >
          <input type="radio" name={name} className="sr-only" checked={value === option.value} onChange={() => onChange(option.value)} />
          {option.label}
        </label>
      ))}
    </fieldset>
  );
}

/** Month and year as two native selects. Works the same in every browser, unlike <input type="month">. */
export function MonthField({
  label,
  value,
  emptyLabel,
  fallbackYear,
  onChange,
}: {
  label: string;
  value: YearMonth | null;
  /** Omit when a month is required. */
  emptyLabel?: string;
  fallbackYear: number;
  onChange: (value: YearMonth | null) => void;
}) {
  const year = value ? yearOf(value) : fallbackYear;
  const years: number[] = [];
  for (let y = Math.min(year, fallbackYear) - 6; y <= Math.max(year, fallbackYear) + 6; y++) years.push(y);
  return (
    <div className="flex gap-2" role="group" aria-label={label}>
      <select
        className="field min-w-0 flex-1"
        aria-label={`${label}: month`}
        value={value ? monthOf(value) : ""}
        onChange={(event) => onChange(event.target.value ? ym(year, Number(event.target.value)) : null)}
      >
        {emptyLabel && <option value="">{emptyLabel}</option>}
        {MONTHS_SHORT.map((month, index) => (
          <option key={month} value={index + 1}>
            {month}
          </option>
        ))}
      </select>
      {value && (
        <select
          className="field num w-24 shrink-0"
          aria-label={`${label}: year`}
          value={year}
          onChange={(event) => onChange(ym(Number(event.target.value), monthOf(value)))}
        >
          {years.map((y) => (
            <option key={y}>{y}</option>
          ))}
        </select>
      )}
    </div>
  );
}

/** Native dialog: focus stays inside, Escape closes, the page behind is inert. */
export function Sheet({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || dialog.open) return;
    dialog.showModal();
    // showModal() picks the first control, which is rarely the useful one.
    dialog.querySelector<HTMLElement>("[data-autofocus]")?.focus({ preventScroll: true });
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = "";
      dialog.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-label={label}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onMouseDown={(event) => {
        if (event.target === ref.current) onClose();
      }}
    >
      {children}
    </dialog>
  );
}

export function PanelHeader({ title, onClose }: { title: string; onClose: () => void }) {
  return (
    <header className="flex items-center justify-between gap-3 pt-4 pr-3 pb-3 pl-5">
      <h2 className="text-lg font-semibold tracking-[-0.01em]">{title}</h2>
      <button type="button" className="btn btn-quiet btn-icon" onClick={onClose} aria-label="Close">
        <Icon name="close" />
      </button>
    </header>
  );
}

export function Dot({ color, className = "" }: { color: string; className?: string }) {
  return <span aria-hidden="true" className={`inline-block size-2.5 shrink-0 rounded-[3px] ${className}`} style={{ backgroundColor: color }} />;
}
