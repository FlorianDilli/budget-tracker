"use client";

import { useMemo } from "react";
import { categoryColor, changesIn, irregularPayments, monthlyShare, type Budget, type Payment } from "@/lib/budget";
import type { MoneyFormat } from "@/lib/money";
import { addMonths, longMonth, shortLabel, shortMonth, yearOf, type YearMonth } from "@/lib/months";
import { Dot } from "./ui";

/** Side panel while nothing is being edited: the payments that are easy to forget. */
export function Outlook({ budget, month, money, onEntry }: { budget: Budget; month: YearMonth; money: MoneyFormat; onEntry: (id: string) => void }) {
  const payments = useMemo(() => irregularPayments(budget, month, 12), [budget, month]);
  const changes = useMemo(() => changesIn(budget, month), [budget, month]);
  const share = budget.entries.reduce((sum, entry) => (entry.every > 1 && entry.kind === "out" ? sum + monthlyShare(entry, month) : sum), 0);
  const colors = new Map(budget.categories.map((category) => [category.id, categoryColor(category)]));

  const byMonth = new Map<YearMonth, Payment[]>();
  for (const payment of payments) byMonth.set(payment.month, [...(byMonth.get(payment.month) ?? []), payment]);
  const here = byMonth.get(month) ?? [];
  byMonth.delete(month);

  const row = ({ entry, cents, month: at }: Payment) => (
    <li key={`${entry.id}${at}`}>
      <button type="button" onClick={() => onEntry(entry.id)} className="-mx-2 flex min-h-10 w-[calc(100%+1rem)] items-center gap-2.5 rounded-md px-2 text-left hover:bg-hover">
        <Dot color={entry.kind === "in" ? "var(--income)" : (colors.get(entry.categoryId ?? "") ?? "var(--other)")} />
        <span className="min-w-0 truncate">{entry.name}</span>
        <span className="num ml-auto shrink-0">
          {entry.kind === "in" ? "+" : ""}
          {money.plain(cents)}
        </span>
      </button>
    </li>
  );

  return (
    <div className="space-y-8">
      {changes.length > 0 && (
        <section>
          <h2 className="text-base font-semibold">New since {longMonth(addMonths(month, -1))}</h2>
          <ul className="mt-2">
            {changes.map(({ entry, type, before, after }) => (
              <li key={entry.id}>
                <button type="button" onClick={() => onEntry(entry.id)} className="-mx-2 flex min-h-10 w-[calc(100%+1rem)] items-center gap-2.5 rounded-md px-2 text-left hover:bg-hover">
                  <span className="min-w-0 truncate">{entry.name}</span>
                  <span className="num ml-auto shrink-0 text-soft">
                    {type === "started" && `starts, ${money.plain(after)}`}
                    {type === "ended" && "has ended"}
                    {type === "price" && (
                      <>
                        {money.plain(before)} <span aria-label="to">→</span> <span className="text-ink">{money.plain(after)}</span>
                      </>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h2 className="text-base font-semibold">Extra payments in {longMonth(month)}</h2>
        {here.length ? (
          <ul className="mt-2">{here.map(row)}</ul>
        ) : (
          <p className="mt-1.5 text-soft">{payments.length ? "None. Only what you pay every month." : "None. Quarterly and yearly payments will show up here."}</p>
        )}
      </section>

      {byMonth.size > 0 && (
        <section>
          <h2 className="text-base font-semibold">After that</h2>
          <p className="mt-1 text-soft">
            On average, your non-monthly payments cost <span className="num text-ink">{money.full(share)}</span> a month.
          </p>
          <ol className="mt-3">
            {[...byMonth].map(([at, list]) => (
              <li key={at} className="grid grid-cols-[3.25rem_1fr] border-t border-line py-1">
                <h3 className="pt-2.5 text-[13px] text-soft">{yearOf(at) === yearOf(month) ? shortMonth(at) : <abbr title={shortLabel(at)} className="no-underline">{shortMonth(at)} ’{String(yearOf(at)).slice(2)}</abbr>}</h3>
                <ul className="min-w-0 pl-2">{list.map(row)}</ul>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
