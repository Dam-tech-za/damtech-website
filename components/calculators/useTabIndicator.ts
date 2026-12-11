"use client";

import { useEffect, useRef, type RefObject } from "react";

/**
 * MOTION-SPEC M11: one shared underline that slides to the selected tab.
 * Moves with transform only (translate + scaleX on a 1px-wide bar), so it
 * never affects layout. The first placement is instant; later moves animate
 * via CSS (disabled under prefers-reduced-motion). Without JS the tabs keep
 * their static active border, so nothing depends on this running.
 */
export function useTabIndicator(
  listRef: RefObject<HTMLElement | null>,
  selectedKey: string,
) {
  const indicatorRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const list = listRef.current;
    const bar = indicatorRef.current;
    if (!list || !bar) return;

    const place = () => {
      const active = list.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
      if (!active || active.offsetWidth === 0) {
        delete list.dataset.indicator;
        return;
      }
      bar.style.transform = `translate(${active.offsetLeft}px, ${active.offsetTop}px) scaleX(${active.offsetWidth})`;
      if (!list.dataset.indicator) {
        // First placement: show without a transition, then arm it.
        list.dataset.indicator = "placed";
        requestAnimationFrame(() => {
          list.dataset.indicator = "armed";
        });
      }
    };

    place();
    const observer = new ResizeObserver(() => {
      const armed = list.dataset.indicator === "armed";
      if (armed) list.dataset.indicator = "placed"; // resizes snap, they don't glide
      place();
      if (armed) requestAnimationFrame(() => (list.dataset.indicator = "armed"));
    });
    observer.observe(list);
    return () => observer.disconnect();
  }, [listRef, selectedKey]);

  return indicatorRef;
}
