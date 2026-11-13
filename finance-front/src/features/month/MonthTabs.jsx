import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/cn";
import { currentMonth, monthShort, shiftMonth } from "@/lib/months";

/**
 * Months as spreadsheet sheet tabs: a window around the selected month,
 * with arrows to walk further. The current month carries a highlighter dot.
 */
export function MonthTabs({ month, onChange }) {
  const now = currentMonth();
  const months = [-3, -2, -1, 0, 1, 2, 3].map((d) => shiftMonth(month, d));
  const stripRef = useRef(null);

  // Keep the selected tab centered when the strip scrolls (phones).
  useEffect(() => {
    const strip = stripRef.current;
    const tab = strip?.querySelector('[aria-selected="true"]');
    if (!strip || !tab) return;
    strip.scrollTo({ left: tab.offsetLeft - strip.clientWidth / 2 + tab.clientWidth / 2, behavior: "smooth" });
  }, [month]);

  return (
    <div ref={stripRef} className="flex items-end gap-1 overflow-x-auto border-b border-rule-strong pb-0 [scrollbar-width:none]" role="tablist" aria-label="Meses">
      <button type="button" onClick={() => onChange(shiftMonth(month, -1))} className="mb-1 grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-sunk hover:text-ink" aria-label="Mês anterior">
        <ChevronLeft className="size-4" />
      </button>
      {months.map((ym) => {
        const selected = ym === month;
        return (
          <button
            key={ym}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(ym)}
            className={cn(
              "relative -mb-px shrink-0 rounded-t-[10px] border border-b-0 px-4 pt-2 pb-2.5 text-[13px] font-[520] transition-all duration-200",
              selected
                ? "z-10 border-rule-strong bg-paper text-ink"
                : "border-transparent text-faint hover:bg-sunk hover:text-ink",
            )}
          >
            {monthShort(ym)}
            {ym === now && <span className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-accent" aria-label="(mês atual)" />}
          </button>
        );
      })}
      <button type="button" onClick={() => onChange(shiftMonth(month, 1))} className="mb-1 grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-sunk hover:text-ink" aria-label="Próximo mês">
        <ChevronRight className="size-4" />
      </button>
    </div>
  );
}
