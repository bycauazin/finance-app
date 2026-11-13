import { Check } from "lucide-react";
import { Fragment, useEffect, useSyncExternalStore } from "react";
import { Link } from "react-router";
import { onDataChanged } from "@/lib/api";
import { cn } from "@/lib/cn";
import { today } from "@/lib/dates";
import { formatBRL } from "@/lib/money";
import { currentMonth, monthShort } from "@/lib/months";
import { useApi } from "@/lib/use-api";

const WIDE = "(min-width: 1540px)";
const subscribeWide = (cb) => {
  const mq = window.matchMedia(WIDE);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};
const useWide = () => useSyncExternalStore(subscribeWide, () => window.matchMedia(WIDE).matches, () => false);

/** Reloads when anything is saved anywhere in the app. */
function useRefreshOnChange(reload) {
  useEffect(() => {
    let timer;
    return onDataChanged(() => {
      clearTimeout(timer);
      timer = setTimeout(reload, 250);
    });
  }, [reload]);
}

function statusOf(item, todayIso) {
  if (item.status === "PAID") return "paid";
  if (item.kind !== "EXPENSE") return "income";
  if (item.dueDate < todayIso) return "late";
  return "open";
}

const DAY_STYLE = {
  paid: "border-paid/40 bg-paid-soft text-paid",
  late: "border-late/50 bg-late-soft text-late",
  open: "border-accent/40 bg-accent-soft text-accent",
  income: "border-paid/40 bg-paid-soft text-paid",
};

const STATUS_TEXT = { paid: "pago", late: "atrasado", open: "a pagar", income: "a receber" };

/**
 * Right margin of wide screens: this month's due dates as a compact
 * timeline — day chip, name and amount, with "hoje" splitting past and
 * coming. Live: it refreshes whenever something is paid or added.
 */
function DueTimeline() {
  const now = currentMonth();
  const { data, reload } = useApi(`/months/${now}`);
  useRefreshOnChange(reload);
  const todayIso = today();

  const items = (data?.items ?? [])
    .filter((i) => i.dueDate && i.status !== "SKIPPED")
    .sort((a, b) => (a.dueDate < b.dueDate ? -1 : a.dueDate > b.dueDate ? 1 : 0));
  if (!data || items.length === 0) return null;
  const bills = items.filter((i) => i.kind === "EXPENSE");
  const paid = bills.filter((i) => i.status === "PAID").length;
  const todayIndex = items.findIndex((i) => i.dueDate >= todayIso);

  const todayMarker = (
    <li className="relative flex items-center gap-2 py-1" aria-label="Hoje">
      <span className="relative z-[1] grid size-[27px] place-items-center">
        <span className="absolute size-3 animate-ping rounded-full bg-accent opacity-40 [animation-duration:2.2s]" />
        <span className="relative size-2.5 rounded-full border-2 border-paper bg-accent" />
      </span>
      <span className="text-[11.5px] font-[600] text-accent">hoje, dia {Number(todayIso.slice(8))}</span>
    </li>
  );

  return (
    <aside
      aria-label="Vencimentos do mês"
      className="fixed top-24 right-5 z-10 w-[168px] animate-[slide-from-right_520ms_cubic-bezier(.2,.8,.2,1)_backwards] select-none"
    >
      <div className="rounded-[14px] border border-rule bg-paper p-3">
        <div className="flex items-baseline justify-between">
          <p className="text-[12px] font-[650] text-ink">Vencimentos</p>
          <span className="text-[11px] font-[600] text-accent">{monthShort(now)}</span>
        </div>
        <div className="mt-2 flex items-center gap-2">
          <span className="h-[5px] flex-1 overflow-hidden rounded-full bg-sunk">
            <span
              className="block h-full origin-left animate-[ink-fill_900ms_300ms_cubic-bezier(.2,.8,.2,1)_backwards] rounded-full bg-paid transition-[width] duration-700"
              style={{ width: `${bills.length ? (paid / bills.length) * 100 : 0}%` }}
            />
          </span>
          <span className="text-[11px] font-[600] text-ink tabular-nums">
            {paid}/{bills.length}
          </span>
        </div>

        <ol className="relative mt-3 flex max-h-[calc(100dvh-14rem)] flex-col gap-1 overflow-y-auto pr-0.5 [scrollbar-width:none]">
          {/* the thread linking the days */}
          <span className="absolute top-2 bottom-2 left-[13px] w-px origin-top animate-[grow-up_900ms_200ms_cubic-bezier(.2,.8,.2,1)_backwards] bg-rule-strong" aria-hidden />
          {items.map((item, i) => {
            const status = statusOf(item, todayIso);
            const day = Number(item.dueDate.slice(8));
            return (
              <Fragment key={item.id}>
                {i === todayIndex && todayMarker}
                <li style={{ animation: `fade-up 360ms ${250 + i * 45}ms cubic-bezier(.2,.8,.2,1) backwards` }}>
                  <Link
                    to="/mes"
                    title={`${item.name} · ${formatBRL(item.amountCents)} · ${STATUS_TEXT[status]}`}
                    className="group relative flex items-center gap-2 rounded-[9px] py-1 pr-1 transition-colors hover:bg-sunk"
                  >
                    <span
                      className={cn(
                        "relative z-[1] grid size-[27px] shrink-0 place-items-center rounded-[8px] border text-[11.5px] font-[700] tabular-nums transition-transform group-hover:scale-110",
                        DAY_STYLE[status],
                      )}
                    >
                      {status === "paid" ? <Check className="size-3.5" strokeWidth={3} /> : day}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={cn("block truncate text-[12px] leading-tight font-[560]", status === "paid" ? "text-muted line-through decoration-rule-strong" : "text-ink")}>
                        {item.name}
                      </span>
                      <span className={cn("block text-[11px] leading-tight tabular-nums", status === "late" ? "font-[600] text-late" : "text-muted")}>
                        {item.kind !== "EXPENSE" ? "+" : ""}
                        {formatBRL(item.amountCents)}
                      </span>
                    </span>
                  </Link>
                </li>
              </Fragment>
            );
          })}
          {todayIndex === -1 && todayMarker}
        </ol>
      </div>
    </aside>
  );
}

/** Live detail in the margin of wide screens (hidden on laptops and phones). */
export function SideRails() {
  const wide = useWide();
  if (!wide) return null;
  return <DueTimeline />;
}
