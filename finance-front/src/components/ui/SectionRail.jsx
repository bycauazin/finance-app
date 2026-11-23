import { BarChart3, CalendarClock, CalendarDays, CalendarRange, CreditCard, Gauge, HandCoins, Landmark, Layers, ListChecks, PieChart, Receipt, Repeat, Scale, Settings, Tags, TrendingUp, Wallet } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router";
import { cn } from "@/lib/cn";

/** Icons a section can ask for with data-rail-icon="…". */
const ICONS = { wallet: Wallet, receipt: Receipt, pie: PieChart, card: CreditCard, calendar: CalendarDays, list: ListChecks, gauge: Gauge, chart: BarChart3, trend: TrendingUp, clock: CalendarClock, range: CalendarRange, scale: Scale, layers: Layers, bank: Landmark, repeat: Repeat, loan: HandCoins, tags: Tags, settings: Settings };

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
function findSections(root) {
  const marked = [...root.querySelectorAll("[data-rail]")];
  if (marked.length) return marked.map((el) => ({ el, label: el.dataset.rail, icon: el.dataset.railIcon }));
  return [...root.querySelectorAll(".sheet")]
    .filter((el) => !el.parentElement.closest(".sheet") && el.offsetHeight > 90)
    .map((el, i) => {
      const label = (el.querySelector("h2, h3, .label")?.textContent || el.getAttribute("aria-label") || `Parte ${i + 1}`).trim().slice(0, 40);
      return { el, label, icon: BY_WORD.find(([re]) => re.test(label))?.[1] ?? "layers" };
    });
}

/**
 * Side rail on every page: a column of icons on the right, one per section of
 * the page; the one on screen is highlighted and a click scrolls to it. A small
 * bar under the icons shows how far down the page you are. Shown only where it
 * fits beside the content (≥ 1220px); smaller screens keep the page clean.
 */
export function SectionRail({ rootRef }) {
  const { pathname } = useLocation();
  const [sections, setSections] = useState([]);
  const [active, setActive] = useState(0);
  const [progress, setProgress] = useState(0);
  const els = useRef([]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    let frame = 0;
    const scan = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const found = findSections(root);
        const labels = found.map((s) => s.label).join("|");
        const same = found.length === els.current.length && found.every((s, i) => s.el === els.current[i]) && labels === els.labels;
        if (same) return;
        els.current = found.map((s) => s.el);
        els.labels = labels;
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
    window.scrollTo({ top, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };

  return (
    <nav aria-label="Seções da página" className="fixed top-1/2 right-4 z-20 hidden -translate-y-1/2 min-[1220px]:block 2xl:right-8">
      <ul className="flex flex-col gap-1 rounded-[18px] border border-rule bg-paper p-1.5 shadow-lg">
        {sections.map((s, i) => (
          <li key={`${s.label}-${i}`} className="group/rail relative">
            <button
              type="button"
              onClick={() => go(i)}
              aria-label={s.label}
              aria-current={i === active ? "location" : undefined}
              className={cn("grid size-10 place-items-center rounded-[12px] transition-colors", i === active ? "bg-accent-soft text-accent" : "text-muted hover:bg-sunk hover:text-ink")}
            >
              <s.Icon className="size-[19px]" aria-hidden />
            </button>
            {/* name on hover, to the left of the icon */}
            <span className="pointer-events-none absolute top-1/2 right-full mr-2 -translate-y-1/2 rounded-[8px] bg-ink px-2 py-1 text-[12px] whitespace-nowrap text-bg opacity-0 transition-opacity group-focus-within/rail:opacity-100 group-hover/rail:opacity-100">
              {s.label}
            </span>
          </li>
        ))}
        <li aria-hidden className="mx-auto mt-0.5 h-1 w-6 overflow-hidden rounded-full bg-rule">
          <span className="block h-full bg-accent transition-[width] duration-150" style={{ width: `${progress * 100}%` }} />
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
