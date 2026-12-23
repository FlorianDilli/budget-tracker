"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { FlowLayout, FlowNodes } from "./flow-layout";

export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (listener: () => void) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", listener);
      return () => media.removeEventListener("change", listener);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** Width of an element, measured before the browser paints. */
export function useWidth<T extends HTMLElement>(): [(element: T | null) => void, number] {
  const [width, setWidth] = useState(0);
  const observer = useRef<ResizeObserver | null>(null);
  const ref = useCallback((element: T | null) => {
    observer.current?.disconnect();
    if (!element) return;
    setWidth(element.getBoundingClientRect().width);
    observer.current = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.current.observe(element);
  }, []);
  return [ref, width];
}

const ease = (t: number) => 1 - Math.pow(1 - t, 3);

/** Moves a flow layout smoothly to its next state. New ribbons grow from nothing. */
export function useAnimatedLayout(target: FlowLayout, duration = 420): FlowLayout {
  const [shown, setShown] = useState(target);
  const latest = useRef<FlowLayout>({ height: target.height, nodes: {} });

  useEffect(() => {
    const from = latest.current;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    let begin = 0;
    const step = (now: number) => {
      begin ||= now;
      const t = reduced ? 1 : Math.min(1, (now - begin) / duration);
      const k = ease(t);
      const nodes: FlowNodes = {};
      for (const [key, goal] of Object.entries(target.nodes)) {
        const start = from.nodes[key] ?? { ...goal, size: 0 };
        nodes[key] = {
          slotY: start.slotY + (goal.slotY - start.slotY) * k,
          slotH: start.slotH + (goal.slotH - start.slotH) * k,
          mid: start.mid + (goal.mid - start.mid) * k,
          size: start.size + (goal.size - start.size) * k,
          hub: start.hub + (goal.hub - start.hub) * k,
          out: start.out + (goal.out - start.out) * k,
        };
      }
      const next = t === 1 ? target : { height: from.height + (target.height - from.height) * k, nodes };
      latest.current = next;
      setShown(next);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target, duration]);

  return shown;
}
