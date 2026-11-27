import {
  BarChart3, CalendarClock, CalendarDays, CalendarRange, CreditCard, Gauge, HandCoins, House, Landmark, Layers, ListChecks, Mail, Monitor, PieChart, Receipt,
  Repeat, Rocket, Scale, Send, Settings, ShieldCheck, Sparkles, Tags, TrendingUp, Wallet,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router";
import { cn } from "@/lib/cn";

/** Icons a section can ask for with data-rail-icon="…". */
const ICONS = {
  wallet: Wallet, receipt: Receipt, pie: PieChart, card: CreditCard, calendar: CalendarDays, list: ListChecks, gauge: Gauge, chart: BarChart3, trend: TrendingUp,
  clock: CalendarClock, range: CalendarRange, scale: Scale, layers: Layers, bank: Landmark, repeat: Repeat, loan: HandCoins, tags: Tags, settings: Settings,
  // public pages
  home: House, send: Send, monitor: Monitor, shield: ShieldCheck, sparkles: Sparkles, rocket: Rocket, mail: Mail,
};

/** Unmarked cards get an icon from their title. */
const BY_WORD = [
  [/patrim|saldo|dinheiro|agora|hoje/i, "wallet"],
  [/reserva|invest|guard/i, "trend"],
  [/d[ií]vida|deve/i, "scale"],
  [/fatura|cart[aã]o|cart[oõ]es/i, "card"],
  [/empr[eé]stimo|parcela/i, "loan"],
  [/fixa|recorr/i, "repeat"],
  [/categor/i, "tags"],
  [/dia|calend|venc/i, "calendar"],
  [/para onde|gasto/i, "pie"],
  [/nota|meta/i, "gauge"],
  [/conta|banco|dispon/i, "bank"],
  [/sa[ií]da|entrada|resumo|m[eê]s/i, "receipt"],
];

/** The page's stops: marked blocks, or else its top-level cards (".sheet") with their titles. */
export function findSections(root) {
  const marked = [...root.querySelectorAll("[data-rail]")];
  if (marked.length) return marked.map((el) => ({ el, label: el.dataset.rail, icon: el.dataset.railIcon }));
  return [...root.querySelectorAll(".sheet")]
    .filter((el) => !el.parentElement.closest(".sheet") && el.offsetHeight > 90)
    .map((el, i) => {
      const label = (el.querySelector("h2, h3, .label")?.textContent || el.getAttribute("aria-label") || `Parte ${i + 1}`).trim().slice(0, 40);
      return { el, label, icon: BY_WORD.find(([re]) => re.test(label))?.[1] ?? "layers" };
    });
}

/** Room the rail needs between the content's right edge and the window's (bar + gap). */
const RAIL_ROOM = 88;
const MIN_HEIGHT = 520;

/** Bottom of the fixed/sticky header, so a jump does not land under it. */
function headerOffset() {
  const header = document.querySelector("header");
  if (!header || !["fixed", "sticky"].includes(getComputedStyle(header).position)) return 24;
  return Math.max(0, header.getBoundingClientRect().bottom) + 16;
}

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Side rail: a column of icons fixed on the right, one per section of the
 * page. The one on screen is highlighted (its background slides to it), a
 * click scrolls there, the name shows on hover/focus and a small bar shows
 * how far down the page you are. Only shown where it fits beside the content
 * (≥ 88px free on the right, window ≥ 520px tall) and with 2+ sections.
 * Looks: `.rail` in index.css.
 *
 * @param {{ rootRef?: { current: HTMLElement | null }, fitSelector?: string }} props
 *   rootRef: where the sections live (default: the page's <main>).
 *   fitSelector: element whose right edge is "the content" (default: the first section).
 */
export function SectionRail({ rootRef, fitSelector }) {
  const { pathname } = useLocation();
  const [sections, setSections] = useState([]);
  const [active, setActive] = useState(0);
  const [progress, setProgress] = useState(0);
  const [fits, setFits] = useState(false);
  const els = useRef([]);
  const labels = useRef("");

  // The stops: read again when the route or the content changes. The list is compared
  // before setState, so re-rendering the rail itself never loops.
  useEffect(() => {
    const root = rootRef?.current ?? document.querySelector("main");
    if (!root) return undefined;
    let frame = 0;
    const scan = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const found = findSections(root);
        const nextLabels = found.map((s) => `${s.label}:${s.icon ?? ""}`).join("|");
        const same = found.length === els.current.length && found.every((s, i) => s.el === els.current[i]) && nextLabels === labels.current;
        if (same) return;
        els.current = found.map((s) => s.el);
        labels.current = nextLabels;
        setSections(found.map((s) => ({ label: s.label, Icon: ICONS[s.icon] ?? Layers })));
      });
    };
    scan();
    const mo = new MutationObserver(scan);
    mo.observe(root, { childList: true, subtree: true });
    return () => {
      mo.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [rootRef, pathname]);

  const measure = useCallback(() => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    setProgress(max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0);
    const line = window.innerHeight * 0.35;
    let current = 0;
    els.current.forEach((el, i) => {
      if (el.getBoundingClientRect().top <= line) current = i;
    });
    if (max > 0 && window.scrollY >= max - 4) current = els.current.length - 1;
    setActive(current);
  }, []);

  // Fits beside the content? Measured on resize and whenever the page's size changes.
  useEffect(() => {
    const root = rootRef?.current ?? document.querySelector("main");
    const fit = () => {
      const reference = (fitSelector && document.querySelector(fitSelector)) || els.current[0];
      const right = reference?.getBoundingClientRect().right ?? window.innerWidth;
      setFits(window.innerWidth - right >= RAIL_ROOM && window.innerHeight >= MIN_HEIGHT);
    };
    const onResize = () => {
      fit();
      measure();
    };
    onResize();
    const observer = new ResizeObserver(onResize);
    if (root) observer.observe(root);
    window.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", onResize);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", measure);
      window.removeEventListener("resize", onResize);
    };
  }, [rootRef, fitSelector, measure, sections]);

  if (!fits || sections.length < 2) return null;

  const go = (i) => {
    const el = els.current[i];
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY - headerOffset();
    window.scrollTo({ top: Math.max(0, top), behavior: reducedMotion() ? "auto" : "smooth" });
  };

  return (
    <nav aria-label="Seções da página" className="rail">
      <ul style={{ "--active": active }}>
        <li className="rail-marker" aria-hidden />
        {sections.map((s, i) => (
          <li key={`${s.label}-${i}`} className="rail-item" style={{ "--i": i }}>
            <button
              type="button"
              onClick={() => go(i)}
              aria-label={s.label}
              aria-current={i === active ? "location" : undefined}
              className={cn(i === active && "rail-active")}
            >
              <s.Icon strokeWidth={1.7} aria-hidden />
            </button>
            <span className="rail-tip" aria-hidden>
              {s.label}
            </span>
          </li>
        ))}
        <li className="rail-progress" aria-hidden>
          <span style={{ transform: `scaleX(${progress})` }} />
        </li>
      </ul>
    </nav>
  );
}

/** Marks a block of the page as a stop of the SectionRail (name and icon chosen by the page). */
export function RailSection({ label, icon, children }) {
  return (
    <div data-rail={label} data-rail-icon={icon} className="scroll-mt-24">
      {children}
    </div>
  );
}
