import { Loader2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatBRL } from "@/lib/money";
import { useCountUp } from "@/lib/use-count-up";

/** Round checkbox with a check that draws itself (spreadsheet "ok" column). */
export function CheckBox({ checked, busy, onClick, label }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      aria-pressed={checked}
      aria-label={label}
      title={label}
      className={cn(
        "relative grid size-[22px] shrink-0 place-items-center rounded-full border-[1.5px] transition-all duration-200 ease-out-soft",
        checked ? "border-paid bg-paid text-paper" : "border-rule-strong bg-paper-2 hover:scale-110 hover:border-paid hover:shadow-[0_0_0_4px_var(--paid-soft)]",
        "active:scale-90 disabled:opacity-60",
      )}
    >
      {busy ? (
        <Loader2 className="size-3.5 animate-spin text-muted" aria-hidden />
      ) : (
        checked && (
          <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden>
            <path
              d="M3.5 8.5l3 3 6-7"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray="24"
              className="animate-[draw_320ms_cubic-bezier(.2,.8,.2,1)_both]"
            />
          </svg>
        )
      )}
    </button>
  );
}

/** "pago" badge. `fresh` plays the pop animation (only right after paying). */
export function Stamp({ children, tone = "paid", fresh }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-[2px] text-[11px] font-[620] whitespace-nowrap",
        tone === "paid" ? "bg-paid-soft text-paid" : "bg-late-soft text-late",
        fresh && "animate-[stamp_520ms_cubic-bezier(.2,.8,.2,1)_both]",
      )}
    >
      {children}
    </span>
  );
}

/** Money that rolls to its new value. */
export function RollingMoney({ cents, className, signed }) {
  const value = useCountUp(cents);
  return <span className={className}>{formatBRL(value, { signed })}</span>;
}

/** Thin ink bar filling to `ratio` (0–1). */
export function InkBar({ ratio, className }) {
  return (
    <div className={cn("h-[5px] w-full overflow-hidden rounded-full bg-sunk", className)}>
      <div
        className="h-full origin-left animate-[ink-fill_900ms_cubic-bezier(.2,.8,.2,1)_backwards] rounded-full bg-paid transition-[width] duration-700 ease-out-soft"
        // Anything above zero stays visible as a sliver.
        style={{ width: ratio > 0 ? `max(5px, ${Math.min(1, ratio) * 100}%)` : 0 }}
      />
    </div>
  );
}
