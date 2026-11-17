import { brl, pct } from "./demo-data";

export { AreaChart, RadialTicks } from "@/components/charts/charts";

/** Legend with share bars, for the categories. */
export function CategoryLegend({ items, compact = false }) {
  const total = items.reduce((s, it) => s + it.cents, 0);
  return (
    <ul className={compact ? "flex flex-col gap-1.5" : "flex flex-col gap-2.5"}>
      {items.map((it, i) => (
        <li key={it.name} className="grid grid-cols-[10px_1fr_auto] items-center gap-2.5 text-[12.5px]">
          <span className="size-2.5 rounded-full" style={{ background: it.color }} aria-hidden />
          <span className="flex flex-col gap-1">
            <span className="flex justify-between gap-2">
              <span className="text-ink-2">{it.name}</span>
              <span className="text-muted tabular-nums">{pct(it.cents, total)}%</span>
            </span>
            {!compact && (
              <span className="h-1.5 overflow-hidden rounded-full bg-sunk">
                <span
                  className="grow-x block h-full rounded-full"
                  style={{
                    width: `${(it.cents / items[0].cents) * 100}%`,
                    background: it.color,
                    "--grow-delay": `${300 + i * 70}ms`,
                  }}
                />
              </span>
            )}
          </span>
          <span className="num w-[68px] text-right">{brl(it.cents)}</span>
        </li>
      ))}
    </ul>
  );
}

/** Vertical bars: how much of the salary went away each month. */
export function ShareBars({ data, height = 120 }) {
  return (
    <div className="flex items-end gap-2.5" style={{ height }}>
      {data.map((d, i) => (
        <div key={d.m} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
          <span className="text-[11px] text-muted tabular-nums">{d.share}%</span>
          <span
            className={`grow-y w-full rounded-t-[6px] ${i === data.length - 1 ? "bg-accent" : "bg-ink/15"}`}
            style={{
              height: `${d.share * 0.8}%`,
              "--grow-delay": `${350 + i * 80}ms`,
            }}
          />
          <span className="text-[11px] text-muted">{d.m}</span>
        </div>
      ))}
    </div>
  );
}

/** KPI tile: round icon, caption, big amount. */
export function Kpi({ icon: Icon, label, value, tone = "accent", className = "" }) {
  const tones = {
    accent: "bg-accent text-accent-ink",
    paid: "bg-paid text-paper",
    late: "bg-late text-paper",
    warn: "bg-warn text-paper",
    ink: "bg-ink text-bg",
  };
  return (
    <div className={`flex items-center gap-3 rounded-[12px] border border-rule bg-paper px-3 py-2.5 ${className}`}>
      <span className={`grid size-9 shrink-0 place-items-center rounded-full ${tones[tone]}`}>
        <Icon className="size-[18px]" aria-hidden />
      </span>
      <span className="min-w-0">
        <span className="block text-[11.5px] text-muted">{label}</span>
        <span className="display block truncate text-[17px]">{value}</span>
      </span>
    </div>
  );
}
