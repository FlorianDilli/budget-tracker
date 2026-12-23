"use client";

import { useId, useMemo, useState, type ReactNode } from "react";
import { nextPayment, rhythmLabel, rhythmName, type Entry, type Lens, type Line, type MonthPlan } from "@/lib/budget";
import {
  compactLayout,
  entryKey,
  GAP_KEY,
  groupKey,
  HUB_KEY,
  incomeKey,
  LEFT_KEY,
  ribbon,
  wideLayout,
  type FlowNode,
} from "@/lib/flow-layout";
import { useAnimatedLayout, useWidth } from "@/lib/hooks";
import type { MoneyFormat } from "@/lib/money";
import { longLabel, shortMonth } from "@/lib/months";

const WIDE_FROM = 760;
const BAR = 8;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export interface FlowProps {
  plan: MonthPlan;
  lens: Lens;
  money: MoneyFormat;
  selectedId: string | null;
  onEntry: (id: string) => void;
  onCategory: (id: string) => void;
}

/** The amount shown for an entry, or when it is due next if nothing is paid this month. */
export function lineAmount(line: Line, lens: Lens, plan: MonthPlan, money: MoneyFormat): { text: string; muted: boolean } {
  if (lens === "even" || line.value !== 0) return { text: money.plain(line.value), muted: false };
  if (!line.entry.anchor && line.entry.every > 1) return { text: "set month", muted: true };
  const next = nextPayment(line.entry, plan.month);
  return { text: next && next !== plan.month ? `next in ${shortMonth(next)}` : money.plain(0), muted: true };
}

function rowHint(entry: Entry): string {
  if (entry.every === 1) return "";
  return entry.every === 12 && entry.anchor ? `yearly, ${shortMonth(entry.anchor)}` : rhythmName(entry.every);
}

/** Picks the layout by the space it actually gets, not by the size of the screen. */
export function Flow({ belowCompact, ...props }: FlowProps & { belowCompact: ReactNode }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  return (
    <div ref={ref} className="w-full">
      {width === 0 && <div className="h-[520px]" />}
      {width >= WIDE_FROM && <WideFlow {...props} width={width} />}
      {width > 0 && width < WIDE_FROM && (
        <>
          <CompactFlow {...props} width={width} />
          {belowCompact}
        </>
      )}
    </div>
  );
}

function summary(plan: MonthPlan, money: MoneyFormat) {
  const end = plan.left >= 0 ? `${money.full(plan.left)} left over` : `${money.full(-plan.left)} not covered`;
  return `Money flow for ${longLabel(plan.month)}: ${money.full(plan.totalIn)} in, ${money.full(plan.totalOut)} out, ${end}.`;
}

function WideFlow({ plan, lens, money, selectedId, onEntry, onCategory, width }: FlowProps & { width: number }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const [hovered, setHovered] = useState<string | null>(null);

  const rows = plan.groups.reduce((sum, group) => sum + group.lines.length, 0);
  const target = useMemo(
    () => wideLayout(plan, { hubHeight: clamp(rows * 20, 220, 380), rowHeight: 31, incomeRowHeight: 60, groupGap: 14 }),
    [plan, rows],
  );
  const { height, nodes } = useAnimatedLayout(target);
  const at = (key: string): FlowNode => nodes[key] ?? { ...target.nodes[key], size: 0 };

  const incomeW = clamp(width * 0.17, 128, 176);
  const hubX = incomeW + clamp(width * 0.1, 64, 130);
  const rowsW = clamp(width * 0.35, 276, 380);
  const rowsX = width - rowsW;
  const catX = hubX + BAR + (rowsX - hubX - BAR) * 0.38;
  const labelW = rowsX - catX - BAR - 20;

  const hub = at(HUB_KEY);
  const hubTop = hub.mid - hub.size / 2;
  const top = (key: string) => at(key).mid - at(key).size / 2;

  const active = hovered ?? (selectedId ? entryKey(selectedId) : null);
  const strength = (key: string) => (active === key ? "var(--ribbon-strong)" : "var(--ribbon)");

  return (
    <div className="relative" style={{ height }} onPointerLeave={() => setHovered(null)}>
        <svg width={width} height={height} className="absolute inset-0 overflow-visible" role="img" aria-label={summary(plan, money)}>
          <defs>
            <linearGradient id={`${uid}in`}>
              <stop offset="0" stopColor="var(--income)" stopOpacity="0.35" />
              <stop offset="1" stopColor="var(--income)" />
            </linearGradient>
          </defs>

          {plan.income.map(({ entry }) => {
            const key = incomeKey(entry.id);
            const n = at(key);
            const selected = active === key || selectedId === entry.id;
            return (
              <g key={key}>
                <path d={ribbon(incomeW + BAR, top(key), n.size, hubX, hubTop + n.hub, n.size)} fill={`url(#${uid}in)`} style={{ opacity: selected ? "var(--ribbon-strong)" : "var(--ribbon)" }} className="transition-opacity duration-150" />
                <rect x={incomeW} y={top(key)} width={BAR} height={Math.max(n.size, 1.5)} rx={2} fill="var(--income)" />
              </g>
            );
          })}
          {plan.left < 0 && (
            <g>
              <path d={ribbon(incomeW + BAR, top(GAP_KEY), at(GAP_KEY).size, hubX, hubTop + at(GAP_KEY).hub, at(GAP_KEY).size)} fill="var(--short)" style={{ opacity: "var(--ribbon)" }} />
              <rect x={incomeW} y={top(GAP_KEY)} width={BAR} height={Math.max(at(GAP_KEY).size, 1.5)} rx={2} fill="var(--short)" />
            </g>
          )}

          {plan.groups.map((group) => {
            const key = groupKey(group.category?.id ?? null);
            const n = at(key);
            const barTop = top(key);
            return (
              <g key={key}>
                <path d={ribbon(hubX + BAR, hubTop + n.hub, n.size, catX, barTop, n.size)} fill={group.color} style={{ opacity: strength(key) }} className="transition-opacity duration-150" />
                {group.lines.map(({ entry, value }) => {
                  const rowKey = entryKey(entry.id);
                  const row = at(rowKey);
                  const on = active === rowKey || active === key;
                  if (value <= 0) return null;
                  return (
                    <g key={rowKey}>
                      <path d={ribbon(catX + BAR, barTop + row.out, row.size, rowsX, top(rowKey), row.size)} fill={group.color} style={{ opacity: on ? "var(--ribbon-strong)" : "var(--ribbon)" }} className="transition-opacity duration-150" />
                      {/* Traces a single entry all the way back to the income bar. */}
                      {active === rowKey && <path d={ribbon(hubX + BAR, hubTop + n.hub + row.out, row.size, catX, barTop + row.out, row.size)} fill={group.color} style={{ opacity: "var(--ribbon-strong)" }} />}
                      <rect x={rowsX} y={top(rowKey)} width={BAR / 2} height={Math.max(row.size, 1.5)} rx={1} fill={group.color} />
                    </g>
                  );
                })}
                <rect x={catX} y={barTop} width={BAR} height={Math.max(n.size, n.size > 0 ? 1.5 : 0)} rx={2} fill={group.color} />
              </g>
            );
          })}

          {plan.left > 0 && (
            <g fill="var(--keep)" style={{ opacity: 0.6 }}>
              <path d={ribbon(hubX + BAR, hubTop + at(LEFT_KEY).hub, at(LEFT_KEY).size, catX, top(LEFT_KEY), at(LEFT_KEY).size)} />
              {/* Overlaps by a hair so no seam shows between the two shapes. */}
              <rect x={catX - 0.5} y={top(LEFT_KEY)} width={rowsX - catX + 3} height={at(LEFT_KEY).size} />
            </g>
          )}

          {hub.size > 0 && <rect x={hubX} y={hubTop} width={BAR} height={hub.size} rx={2} fill="var(--ink)" />}
        </svg>

        {plan.income.map((line) => {
          const key = incomeKey(line.entry.id);
          const n = at(key);
          const amount = lineAmount(line, lens, plan, money);
          return (
            <button
              key={key}
              type="button"
              onClick={() => onEntry(line.entry.id)}
              onPointerEnter={() => setHovered(key)}
              aria-current={selectedId === line.entry.id}
              className="absolute left-0 flex flex-col items-end justify-center rounded-l-md pr-3 pl-1 text-right hover:bg-hover aria-[current=true]:bg-hover"
              style={{ top: n.slotY, height: n.slotH, width: incomeW }}
            >
              <span className="line-clamp-2 text-sm leading-tight font-medium">{line.entry.name || "New income"}</span>
              <span className={`num text-[13px] ${amount.muted ? "text-faint" : "text-soft"}`}>{amount.text}</span>
            </button>
          );
        })}
        {plan.left < 0 && (
          <div className="absolute left-0 flex flex-col items-end justify-center pr-3 text-right text-short" style={{ top: at(GAP_KEY).slotY, height: at(GAP_KEY).slotH, width: incomeW }}>
            <span className="text-sm font-medium">Not covered</span>
            <span className="num text-[13px]">{money.plain(-plan.left)}</span>
          </div>
        )}

        {plan.groups.map((group) => {
          const key = groupKey(group.category?.id ?? null);
          const n = at(key);
          const content = (
            <>
              <span className="max-w-full truncate text-sm leading-tight font-medium">{group.name}</span>
              <span className="num text-[13px] leading-tight text-soft">{money.plain(group.value)}</span>
            </>
          );
          const box = { top: n.mid - 19, height: 38, left: catX + BAR + 4, maxWidth: labelW };
          return (
            <div key={key}>
              {group.category ? (
                <button
                  type="button"
                  onClick={() => onCategory(group.category!.id)}
                  onPointerEnter={() => setHovered(key)}
                  className="absolute flex flex-col items-start justify-center rounded-md px-1.5 text-left hover:bg-bg/60"
                  style={box}
                  aria-label={`${group.name}, ${money.full(group.value)}. Rename or recolour`}
                >
                  {content}
                </button>
              ) : (
                <div className="absolute flex flex-col items-start justify-center px-1.5" style={box} onPointerEnter={() => setHovered(key)}>
                  {content}
                </div>
              )}
              {group.lines.map((line) => {
                const rowKey = entryKey(line.entry.id);
                const row = at(rowKey);
                const amount = lineAmount(line, lens, plan, money);
                return (
                  <button
                    key={rowKey}
                    type="button"
                    onClick={() => onEntry(line.entry.id)}
                    onPointerEnter={() => setHovered(rowKey)}
                    aria-current={selectedId === line.entry.id}
                    className="absolute flex items-center gap-2 rounded-r-md pr-2 pl-3 text-left hover:bg-hover aria-[current=true]:bg-hover"
                    style={{ top: row.slotY, height: row.slotH, left: rowsX + BAR / 2, width: rowsW - BAR / 2 }}
                  >
                    <span className={`min-w-0 truncate text-sm ${amount.muted ? "text-soft" : ""}`}>{line.entry.name || "New entry"}</span>
                    <span className="shrink-0 text-xs text-faint">{rowHint(line.entry)}</span>
                    <span className={`num ml-auto shrink-0 pl-1 text-sm ${amount.muted ? "text-faint" : ""}`}>{amount.text}</span>
                  </button>
                );
              })}
            </div>
          );
        })}

        {plan.left > 0 && (
          <div
            className="absolute flex items-center justify-between rounded-md bg-keep px-3 font-semibold text-keep-ink"
            style={{ top: at(LEFT_KEY).slotY, height: at(LEFT_KEY).slotH, left: rowsX, width: rowsW }}
          >
            <span>Left over</span>
            <span className="num -mr-1">{money.plain(plan.left)}</span>
          </div>
        )}
    </div>
  );
}

function CompactFlow({ plan, money, width }: FlowProps & { width: number }) {
  const target = useMemo(() => compactLayout(plan, { hubHeight: 250, rowHeight: 46 }), [plan]);
  const { height, nodes } = useAnimatedLayout(target);
  const at = (key: string): FlowNode => nodes[key] ?? { ...target.nodes[key], size: 0 };
  const top = (key: string) => at(key).mid - at(key).size / 2;
  const hub = at(HUB_KEY);
  const hubTop = hub.mid - hub.size / 2;
  const barX = clamp(width * 0.27, 76, 170);

  return (
    <div className="relative" style={{ height }}>
      <svg width={width} height={height} className="absolute inset-0" role="img" aria-label={summary(plan, money)}>
        {plan.groups.map((group) => {
          const key = groupKey(group.category?.id ?? null);
          const n = at(key);
          return (
            <g key={key}>
              <path d={ribbon(10, hubTop + n.hub, n.size, barX, top(key), n.size)} fill={group.color} style={{ opacity: "var(--ribbon)" }} />
              <rect x={barX} y={top(key)} width={BAR} height={n.size > 0 ? Math.max(n.size, 1.5) : 0} rx={2} fill={group.color} />
            </g>
          );
        })}
        {plan.left > 0 && <path d={ribbon(10, hubTop + at(LEFT_KEY).hub, at(LEFT_KEY).size, barX, top(LEFT_KEY), at(LEFT_KEY).size)} fill="var(--keep)" style={{ opacity: 0.6 }} />}
        {hub.size > 0 && <rect x={0} y={hubTop} width={10} height={hub.size} rx={2} fill="var(--income)" />}
        {plan.left < 0 && <rect x={0} y={at(GAP_KEY).slotY} width={10} height={at(GAP_KEY).size} rx={2} fill="var(--short)" />}
      </svg>
      {plan.groups.map((group) => {
        const n = at(groupKey(group.category?.id ?? null));
        return (
          <a
            key={group.category?.id ?? "other"}
            href={`#group-${group.category?.id ?? "other"}`}
            className="absolute right-0 flex items-center gap-3 rounded-r-md pl-3 active:bg-hover"
            style={{ top: n.slotY, height: n.slotH, left: barX + BAR }}
            onClick={(event) => {
              event.preventDefault();
              document.getElementById(`group-${group.category?.id ?? "other"}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
            }}
          >
            <span className="min-w-0 truncate font-medium">{group.name}</span>
            <span className="num ml-auto shrink-0">{money.plain(group.value)}</span>
          </a>
        );
      })}
      {plan.left > 0 && (
        <div className="absolute right-0 flex items-center justify-between gap-3 rounded-md bg-keep pr-2 pl-3 font-semibold text-keep-ink" style={{ top: at(LEFT_KEY).slotY + 2, height: at(LEFT_KEY).slotH - 4, left: barX }}>
          <span>Left over</span>
          <span className="num -mr-2 pr-2">{money.plain(plan.left)}</span>
        </div>
      )}
    </div>
  );
}

/** Every entry as a tappable row. Used where the flow has no room for them. */
export function EntryList({ plan, lens, money, onEntry, onCategory }: Omit<FlowProps, "selectedId">) {
  const row = (line: Line) => {
    const amount = lineAmount(line, lens, plan, money);
    return (
      <li key={line.entry.id}>
        <button type="button" onClick={() => onEntry(line.entry.id)} className="flex min-h-13 w-full items-center gap-3 border-t border-line py-2 text-left active:bg-hover">
          <span className="min-w-0 flex-1">
            <span className="block truncate">{line.entry.name}</span>
            {line.entry.every > 1 && <span className="block truncate text-[13px] text-faint">{rhythmLabel(line.entry)}</span>}
          </span>
          <span className={`num shrink-0 ${amount.muted ? "text-sm text-faint" : ""}`}>{amount.text}</span>
        </button>
      </li>
    );
  };
  return (
    <div className="space-y-7">
      {plan.income.length > 0 && (
        <section aria-label="Income">
          <h3 className="flex items-center gap-2.5 pb-2 font-semibold">
            <span aria-hidden="true" className="size-2.5 rounded-[3px] bg-income" />
            Income
            <span className="num ml-auto">{money.plain(plan.totalIn)}</span>
          </h3>
          <ul>{plan.income.map(row)}</ul>
        </section>
      )}
      {plan.groups.map((group) => (
        <section key={group.category?.id ?? "other"} id={`group-${group.category?.id ?? "other"}`} aria-label={group.name}>
          <h3 className="flex items-center gap-2.5 pb-2 font-semibold">
            <span aria-hidden="true" className="size-2.5 rounded-[3px]" style={{ backgroundColor: group.color }} />
            {group.category ? (
              <button type="button" className="link -my-2 min-w-0 truncate py-2" onClick={() => onCategory(group.category!.id)}>
                {group.name}
              </button>
            ) : (
              group.name
            )}
            <span className="num ml-auto">{money.plain(group.value)}</span>
          </h3>
          <ul>{group.lines.map(row)}</ul>
        </section>
      ))}
    </div>
  );
}
