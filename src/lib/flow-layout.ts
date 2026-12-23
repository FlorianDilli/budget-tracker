import type { MonthPlan } from "./budget";

/**
 * Vertical geometry of the money flow. Horizontal positions depend only on the
 * width and are handled by the component; everything here can be animated.
 *
 *   slotY, slotH : the row or label area
 *   mid, size    : centre and thickness of the coloured bar
 *   hub          : where the ribbon starts (or ends) on the central bar
 *   out          : where the ribbon starts on the category bar
 */
export interface FlowNode {
  slotY: number;
  slotH: number;
  mid: number;
  size: number;
  hub: number;
  out: number;
}

export type FlowNodes = Record<string, FlowNode>;

export interface FlowLayout {
  height: number;
  nodes: FlowNodes;
}

export const LEFT_KEY = "left";
export const GAP_KEY = "gap";
export const HUB_KEY = "hub";
export const incomeKey = (id: string) => `in:${id}`;
export const groupKey = (id: string | null) => `cat:${id ?? "other"}`;
export const entryKey = (id: string) => `out:${id}`;

interface Options {
  hubHeight: number;
  rowHeight: number;
  incomeRowHeight: number;
  groupGap: number;
}

const node = (slotY: number, slotH: number, size: number, hub = 0, out = 0): FlowNode => ({
  slotY,
  slotH,
  mid: slotY + slotH / 2,
  size,
  hub,
  out,
});

/** Income | hub | categories | entries. */
export function wideLayout(plan: MonthPlan, { hubHeight, rowHeight, incomeRowHeight, groupGap }: Options): FlowLayout {
  const total = Math.max(plan.totalIn, plan.totalOut);
  const scale = total > 0 ? hubHeight / total : 0;
  const nodes: FlowNodes = {};

  let y = 0;
  let hub = 0;
  plan.groups.forEach((group, index) => {
    if (index > 0) y += groupGap;
    const top = y;
    const size = Math.max(0, group.value * scale);
    let out = 0;
    for (const line of group.lines) {
      const thickness = Math.max(0, line.value * scale);
      const slotH = Math.max(rowHeight, thickness + 6);
      nodes[entryKey(line.entry.id)] = node(y, slotH, thickness, 0, out);
      out += thickness;
      y += slotH;
    }
    nodes[groupKey(group.category?.id ?? null)] = node(top, y - top, size, hub);
    hub += size;
  });
  if (plan.left > 0) {
    if (plan.groups.length) y += groupGap;
    const size = plan.left * scale;
    const slotH = Math.max(rowHeight + 12, size + 6);
    nodes[LEFT_KEY] = node(y, slotH, size, hub);
    y += slotH;
  }
  const rightHeight = y;

  y = 0;
  hub = 0;
  for (const line of plan.income) {
    const size = Math.max(0, line.value * scale);
    const slotH = Math.max(incomeRowHeight, size + 8);
    nodes[incomeKey(line.entry.id)] = node(y, slotH, size, hub);
    hub += size;
    y += slotH;
  }
  if (plan.left < 0) {
    const size = -plan.left * scale;
    const slotH = Math.max(incomeRowHeight, size + 8);
    nodes[GAP_KEY] = node(y, slotH, size, hub);
    y += slotH;
  }
  const leftHeight = y;

  const barHeight = total > 0 ? hubHeight : 0;
  const height = Math.max(rightHeight, leftHeight, barHeight);
  const shift = (keys: string[], by: number) => {
    for (const key of keys) {
      nodes[key].slotY += by;
      nodes[key].mid += by;
    }
  };
  const leftKeys = Object.keys(nodes).filter((key) => key.startsWith("in:") || key === GAP_KEY);
  const rightKeys = Object.keys(nodes).filter((key) => !leftKeys.includes(key));
  // The list can be much taller than the bar. Keeping the bar above the middle
  // puts it on screen together with the largest categories.
  const centre = Math.max(barHeight, leftHeight) / 2 + (height - Math.max(barHeight, leftHeight)) * 0.3;
  shift(leftKeys, centre - leftHeight / 2);
  shift(rightKeys, (height - rightHeight) / 2);
  nodes[HUB_KEY] = node(centre - barHeight / 2, barHeight, barHeight);
  return { height, nodes };
}

/** Phone version: one bar for all income, one row per category. */
export function compactLayout(plan: MonthPlan, { hubHeight, rowHeight }: Pick<Options, "hubHeight" | "rowHeight">): FlowLayout {
  const total = Math.max(plan.totalIn, plan.totalOut);
  const scale = total > 0 ? hubHeight / total : 0;
  const nodes: FlowNodes = {};
  let y = 0;
  let hub = 0;
  const add = (key: string, value: number) => {
    const size = Math.max(0, value * scale);
    const slotH = Math.max(rowHeight, size + 6);
    nodes[key] = node(y, slotH, size, hub);
    hub += size;
    y += slotH;
  };
  for (const group of plan.groups) add(groupKey(group.category?.id ?? null), group.value);
  if (plan.left > 0) add(LEFT_KEY, plan.left);
  const barHeight = total > 0 ? hubHeight : 0;
  const height = Math.max(y, barHeight);
  const offset = (height - y) / 2;
  for (const key of Object.keys(nodes)) {
    nodes[key].slotY += offset;
    nodes[key].mid += offset;
  }
  nodes[HUB_KEY] = node((height - barHeight) / 2, barHeight, barHeight);
  // Part of the bar that income does not cover.
  if (plan.left < 0) nodes[GAP_KEY] = node((height - barHeight) / 2 + barHeight + plan.left * scale, -plan.left * scale, -plan.left * scale);
  return { height, nodes };
}

/** A filled band between two vertical edges. */
export function ribbon(x0: number, top0: number, size0: number, x1: number, top1: number, size1: number): string {
  const mid = (x0 + x1) / 2;
  const f = (value: number) => value.toFixed(1);
  return (
    `M${f(x0)} ${f(top0)}C${f(mid)} ${f(top0)} ${f(mid)} ${f(top1)} ${f(x1)} ${f(top1)}` +
    `V${f(top1 + size1)}C${f(mid)} ${f(top1 + size1)} ${f(mid)} ${f(top0 + size0)} ${f(x0)} ${f(top0 + size0)}Z`
  );
}
