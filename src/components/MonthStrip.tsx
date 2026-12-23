"use client";

import { useEffect, useMemo, useRef } from "react";
import { totalsFor, type Budget, type Lens } from "@/lib/budget";
import type { MoneyFormat } from "@/lib/money";
import { currentMonth, longLabel, MONTHS_SHORT, monthOf, ym, yearOf, type YearMonth } from "@/lib/months";
import { Icon } from "./ui";

/** The year at a glance, and the way to change the month. Lime is what is left over. */
export function MonthStrip({ budget, month, lens, money, onMonth }: { budget: Budget; month: YearMonth; lens: Lens; money: MoneyFormat; onMonth: (month: YearMonth) => void }) {
  const year = yearOf(month);
  const now = currentMonth();
  const strip = useRef<HTMLDivElement>(null);

  const months = useMemo(
    () => MONTHS_SHORT.map((_, index) => ({ month: ym(year, index + 1), ...totalsFor(budget, ym(year, index + 1), lens) })),
    [budget, year, lens],
  );
  const max = Math.max(1, ...months.map((m) => Math.max(m.totalIn, m.totalOut)));

  // On phones the strip scrolls sideways: keep the chosen month in view.
  useEffect(() => {
    const box = strip.current;
    const cell = box?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (box && cell && box.scrollWidth > box.clientWidth) box.scrollTo({ left: cell.offsetLeft - box.clientWidth / 2 + cell.clientWidth / 2 });
  }, [month]);

  return (
    <section aria-label={`Months of ${year}`} className="flex items-stretch gap-1">
      <button type="button" className="btn btn-quiet w-9 self-center p-0" onClick={() => onMonth(ym(year - 1, monthOf(month)))} aria-label={`Go to ${year - 1}`}>
        <Icon name="back" size={18} />
      </button>
      <div ref={strip} className="relative grid min-w-0 flex-1 auto-cols-[minmax(3.75rem,1fr)] grid-flow-col gap-1 overflow-x-auto [scrollbar-width:none]">
        {months.map(({ month: value, totalIn, totalOut, left }, index) => {
          const spent = Math.min(totalOut, totalIn);
          const px = (cents: number) => `${(Math.max(0, cents) / max) * 40}px`;
          return (
            <button
              key={value}
              type="button"
              onClick={() => onMonth(value)}
              aria-pressed={value === month}
              aria-label={`${longLabel(value)}, ${left < 0 ? `${money.full(-left)} short` : `${money.full(left)} left over`}`}
              className="group flex flex-col rounded-lg border border-transparent px-1.5 pt-2 pb-1.5 text-center hover:bg-hover aria-pressed:border-ink"
            >
              <span className="mx-auto flex h-10 w-6 flex-col justify-end" aria-hidden="true">
                {left > 0 && <span className="w-full rounded-t-[3px] bg-keep" style={{ height: px(left) }} />}
                {left < 0 && <span className="w-full rounded-t-[3px] bg-short" style={{ height: px(-left) }} />}
                <span className="w-full bg-track first:rounded-t-[3px]" style={{ height: px(spent) }} />
              </span>
              <span className={`mt-1.5 text-[13px] leading-tight ${value === month ? "font-semibold" : ""}`}>
                <span className={value === now ? "underline decoration-2 underline-offset-[3px]" : ""}>{MONTHS_SHORT[index]}</span>
              </span>
              <span className={`num text-xs leading-tight ${left < 0 ? "text-short" : "text-soft"}`}>{money.compact(left)}</span>
            </button>
          );
        })}
      </div>
      <button type="button" className="btn btn-quiet w-9 self-center p-0" onClick={() => onMonth(ym(year + 1, monthOf(month)))} aria-label={`Go to ${year + 1}`}>
        <Icon name="forward" size={18} />
      </button>
    </section>
  );
}
