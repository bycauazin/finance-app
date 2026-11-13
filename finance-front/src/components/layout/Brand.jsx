import { cn } from "@/lib/cn";

/** Wordmark: a small accent mark + "Finance", signed bycauazin. */
export function Brand({ className, signature = true }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <span className="grid size-7 place-items-center rounded-[8px] bg-accent text-accent-ink" aria-hidden>
        <svg viewBox="0 0 16 16" className="size-4">
          <path d="M3 12.5V8.5M6.5 12.5V5.5M10 12.5V9M13.5 12.5V3.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </span>
      <span className="text-[16.5px] font-[680] tracking-[-0.02em] text-ink">Finance</span>
      {signature && <span className="hidden text-[11px] font-[500] text-faint sm:inline">bycauazin</span>}
    </span>
  );
}
