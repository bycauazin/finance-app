import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router";
import { findSections } from "./SectionRail";

/** Room the vine needs between the window's left edge and the content (same rule as the rail). */
const ROOM = 88;
const MIN_HEIGHT = 520;

/**
 * A cacau seedling on the left, mirroring the SectionRail on the right: a
 * stem that grows as the page scrolls, a leaf that sprouts at each section
 * you pass and a cacau pod when you reach the end. Decoration only
 * (aria-hidden, no clicks). Shown where it fits beside the content. Looks:
 * `.vine` in index.css.
 *
 * @param {{ rootRef?: { current: HTMLElement | null }, fitSelector?: string }} props
 */
export function GrowthVine({ rootRef, fitSelector }) {
  const { pathname } = useLocation();
  const [stops, setStops] = useState([]);
  const [progress, setProgress] = useState(0);
  const [fits, setFits] = useState(false);
  const frame = useRef(0);

  // Progress (0–1) and where each section sits on that same scale.
  const measure = useCallback(() => {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const root = rootRef?.current ?? document.querySelector("main");
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0);
      if (!root || max <= 0) return setStops([]);
      const line = window.innerHeight * 0.35;
      const next = findSections(root)
        .slice(1) // the first section is where the seed starts
        .map(({ el }) => Math.min(1, Math.max(0, (el.getBoundingClientRect().top + window.scrollY - line) / max)));
      setStops((old) => (old.length === next.length && old.every((v, i) => Math.abs(v - next[i]) < 0.005) ? old : next));
      const reference = (fitSelector && document.querySelector(fitSelector)) || root.firstElementChild || root;
      setFits(reference.getBoundingClientRect().left >= ROOM && window.innerHeight >= MIN_HEIGHT);
    });
  }, [rootRef, fitSelector]);

  useEffect(() => {
    const root = rootRef?.current ?? document.querySelector("main");
    measure();
    const ro = new ResizeObserver(measure);
    if (root) ro.observe(root);
    window.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(frame.current);
      window.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
    };
  }, [rootRef, measure, pathname]);

  if (!fits) return null;

  const done = progress > 0.985;
  return (
    <div className="vine" aria-hidden>
      <span className="vine-track" />
      <span className="vine-stem" style={{ transform: `scaleY(${progress})` }} />
      <span className="vine-seed" style={{ top: `${progress * 100}%` }} />
      {stops.map((at, i) => (
        <svg
          key={i}
          viewBox="0 0 20 12"
          className={progress >= at ? "vine-leaf vine-leaf-on" : "vine-leaf"}
          data-side={i % 2 ? "left" : "right"}
          style={{ top: `${at * 100}%` }}
        >
          {i % 2 ? (
            <>
              <path d="M19 6 C 14 -1, 5 -1, 1 6 C 5 13, 14 13, 19 6 Z" />
              <path className="vine-rib" d="M18 6 H 4" />
            </>
          ) : (
            <>
              <path d="M1 6 C 6 -1, 15 -1, 19 6 C 15 13, 6 13, 1 6 Z" />
              <path className="vine-rib" d="M2 6 H 16" />
            </>
          )}
        </svg>
      ))}
      <svg viewBox="0 0 14 22" className={done ? "vine-pod vine-pod-on" : "vine-pod"}>
        <path d="M7 1 C 12 4, 13.5 10, 13 14 C 12.4 18.5, 9.8 21, 7 21 C 4.2 21, 1.6 18.5, 1 14 C 0.5 10, 2 4, 7 1 Z" />
        <path className="vine-rib" d="M7 3 V 19 M4 6 C 3 10, 3 15, 4.6 19 M10 6 C 11 10, 11 15, 9.4 19" />
      </svg>
    </div>
  );
}
