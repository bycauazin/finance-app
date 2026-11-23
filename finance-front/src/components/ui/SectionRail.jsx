import {
  BarChart3,
  CalendarClock,
  CalendarDays,
  CalendarRange,
  CreditCard,
  Gauge,
  Layers,
  ListChecks,
  PieChart,
  Receipt,
  Scale,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";

/** Icons a section can ask for with data-rail-icon="…". */
const ICONS = {
  wallet: Wallet,
  receipt: Receipt,
  pie: PieChart,
  card: CreditCard,
  calendar: CalendarDays,
  list: ListChecks,
  gauge: Gauge,
  chart: BarChart3,
  trend: TrendingUp,
  clock: CalendarClock,
  range: CalendarRange,
  scale: Scale,
  layers: Layers,
};

/**
 * Side rail for long pages (Relatórios): a thin bar on the right that fills as
 * you scroll and, on hover, opens a column with one icon per section. The
 * section on screen is highlighted; clicking an icon scrolls to it.
 *
 * Sections are the elements inside `root` marked with
 * `data-rail="Para onde foi" data-rail-icon="pie"`. They are found again when
 * the page changes (tabs, data loading). Computers only (md+): phones keep the
 * page clean.
 */
export function SectionRail({ rootRef }) {
  const [sections, setSections] = useState([]);
  const [active, setActive] = useState(0);
  const [progress, setProgress] = useState(0);
  const [open, setOpen] = useState(false);
  const els = useRef([]);

  // Find the marked sections, and again whenever the page content changes.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    const scan = () => {
      const found = [...root.querySelectorAll("[data-rail]")];
      const sig = found.map((el) => el.dataset.rail).join("|");
      if (
        sig !== els.current.map((el) => el.dataset.rail).join("|") ||
        found.some((el, i) => el !== els.current[i])
      ) {
        els.current = found;
        setSections(
          found.map((el) => ({
            label: el.dataset.rail,
            icon: ICONS[el.dataset.railIcon] ?? Layers,
          })),
        );
      }
    };
    scan();
    const mo = new MutationObserver(scan);
    mo.observe(root, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, [rootRef]);

  // Progress of the page and the section on screen (the last one whose top passed 35% of the screen).
  const measure = useCallback(() => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    setProgress(max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0);
    const line = window.innerHeight * 0.35;
    let current = 0;
    els.current.forEach((el, i) => {
      if (el.getBoundingClientRect().top <= line) current = i;
    });
    // At the very bottom, the last section is the one being read.
    if (max > 0 && window.scrollY >= max - 4) current = els.current.length - 1;
    setActive(current);
  }, []);

  useEffect(() => {
    measure();
    window.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      window.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
    };
  }, [measure, sections]);

  if (sections.length < 2) return null;

  const go = (i) => {
    const el = els.current[i];
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY - 84; // below the sticky header
    window.scrollTo({
      top,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  };

  return (
    <nav
      aria-label="Seções do relatório"
      className="fixed top-1/2 right-3 z-20 hidden -translate-y-1/2 md:block lg:right-5"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={(e) =>
        !e.currentTarget.contains(e.relatedTarget) && setOpen(false)
      }
    >
      {/* Closed: thin progress bar with one tick per section. */}
      <div
        className={cn(
          "flex justify-end transition-opacity duration-200",
          open && "pointer-events-none absolute right-0 opacity-0",
        )}
        aria-hidden={open}
      >
        <div className="relative h-44 w-[3px] overflow-hidden rounded-full bg-rule">
          <span
            className="absolute inset-x-0 top-0 rounded-full bg-accent transition-[height] duration-150"
            style={{ height: `${progress * 100}%` }}
          />
        </div>
      </div>

      {/* Open: a column of icons, the section on screen highlighted. */}
      <ul
        className={cn(
          "flex flex-col gap-1 rounded-[18px] border border-rule bg-paper p-1.5 shadow-lg transition-[opacity,transform] duration-200",
          open
            ? "translate-x-0 opacity-100"
            : "pointer-events-none absolute top-1/2 right-0 -translate-y-1/2 translate-x-2 opacity-0",
        )}
      >
        {sections.map((s, i) => (
          <li key={`${s.label}-${i}`} className="group/rail relative">
            <button
              type="button"
              onClick={() => go(i)}
              aria-label={s.label}
              aria-current={i === active ? "location" : undefined}
              tabIndex={open ? 0 : -1}
              className={cn(
                "grid size-10 place-items-center rounded-[12px] transition-colors",
                i === active
                  ? "bg-accent-soft text-accent"
                  : "text-muted hover:bg-sunk hover:text-ink",
              )}
            >
              <s.icon className="size-[19px]" aria-hidden />
            </button>
            {/* name on hover, to the left of the icon */}
            <span className="pointer-events-none absolute top-1/2 right-full mr-2 -translate-y-1/2 rounded-[8px] bg-ink px-2 py-1 text-[12px] whitespace-nowrap text-bg opacity-0 transition-opacity group-hover/rail:opacity-100">
              {s.label}
            </span>
          </li>
        ))}
        <li
          aria-hidden
          className="mx-auto mt-0.5 h-1 w-6 overflow-hidden rounded-full bg-rule"
        >
          <span
            className="block h-full bg-accent"
            style={{ width: `${progress * 100}%` }}
          />
        </li>
      </ul>
    </nav>
  );
}

/** Marks a block of the page as a stop of the SectionRail. */
export function RailSection({ label, icon, children }) {
  return (
    <div data-rail={label} data-rail-icon={icon} className="scroll-mt-24">
      {children}
    </div>
  );
}
