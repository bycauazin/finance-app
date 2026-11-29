import { useId, useState } from "react";
const pct = (part, whole) => Math.round((part / whole) * 100);
const plain = (cents) => Math.round(cents / 100).toLocaleString("pt-BR");

/** Smooth path through the points (Catmull-Rom turned into cubic Béziers). */
function smooth(points) {
  return points.reduce((d, [x, y], i, a) => {
    if (i === 0) return `M${x},${y}`;
    const [x0, y0] = a[i - 2] ?? a[i - 1];
    const [x1, y1] = a[i - 1];
    const [x3, y3] = a[i + 1] ?? [x, y];
    const c1 = [x1 + (x - x0) / 6, y1 + (y - y0) / 6];
    const c2 = [x - (x3 - x1) / 6, y - (y3 - y1) / 6];
    return `${d} C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${x},${y}`;
  }, "");
}

/**
 * Area chart with a soft gradient and glowing points ("sobra por mês").
 * The line draws itself when its [data-reveal] block becomes visible.
 */
export function AreaChart({ data, valueKey, labelKey = "m", width = 520, height = 190, className, format = plain, active, onPick }) {
  const id = useId().replace(/:/g, "");
  const pad = { t: 30, r: 20, b: 26, l: 20 };
  const values = data.map((d) => d[valueKey]);
  // Leave room under the lowest point (values may be negative: a month in the red).
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = hi - lo || Math.abs(hi) || 1;
  const min = lo - span * 0.35;
  const max = hi + span * 0.02;
  const x = (i) => pad.l + (i * (width - pad.l - pad.r)) / (data.length - 1);
  const y = (v) => pad.t + (1 - (v - min) / (max - min)) * (height - pad.t - pad.b);
  const pts = data.map((d, i) => [x(i), y(d[valueKey])]);
  const line = smooth(pts);
  const area = `${line} L${x(data.length - 1)},${height - pad.b} L${x(0)},${height - pad.b} Z`;
  // Months in the red: everything under zero (line, area, points, values) turns red.
  const hasNegative = lo < 0;
  const zeroY = Math.min(Math.max(y(0), 0), height);
  const zeroAt = zeroY / height;
  // With negatives the fill goes from the line to the zero line (green above, red below).
  const toZero = `${line} L${x(data.length - 1)},${zeroY} L${x(0)},${zeroY} Z`;
  const tone = (v) => (v < 0 ? "var(--late)" : "var(--accent)");
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={className}
      role="img"
      aria-label={`Gráfico de área: ${data.map((d) => `${d[labelKey]} ${format(d[valueKey])}`).join(", ")}`}
    >
      <defs>
        <linearGradient id={`fill-${id}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.38" />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`fill-red-${id}`} x1="0" x2="0" y1={zeroY} y2={height - pad.b} gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--late)" stopOpacity="0.32" />
          <stop offset="100%" stopColor="var(--late)" stopOpacity="0.04" />
        </linearGradient>
        {/* Line color: green above zero, red below (hard stop at the zero line) */}
        <linearGradient id={`stroke-${id}`} x1="0" x2="0" y1="0" y2={height} gradientUnits="userSpaceOnUse">
          <stop offset={zeroAt} stopColor="var(--accent)" />
          <stop offset={zeroAt} stopColor="var(--late)" />
        </linearGradient>
        <clipPath id={`above-${id}`}>
          <rect x="0" y="0" width={width} height={zeroY} />
        </clipPath>
        <clipPath id={`below-${id}`}>
          <rect x="0" y={zeroY} width={width} height={Math.max(height - zeroY, 0)} />
        </clipPath>
        <filter id={`glow-${id}`} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="3" />
        </filter>
      </defs>
      {[0.25, 0.5, 0.75].map((f) => (
        <line
          key={f}
          x1={pad.l}
          x2={width - pad.r}
          y1={pad.t + f * (height - pad.t - pad.b)}
          y2={pad.t + f * (height - pad.t - pad.b)}
          stroke="var(--rule)"
          strokeDasharray="3 5"
        />
      ))}
      {hasNegative ? (
        <>
          <path d={toZero} fill={`url(#fill-${id})`} clipPath={`url(#above-${id})`} className="chart-fade" />
          <path d={toZero} fill={`url(#fill-red-${id})`} clipPath={`url(#below-${id})`} className="chart-fade" />
          <line x1={pad.l} x2={width - pad.r} y1={zeroY} y2={zeroY} stroke="var(--late)" strokeOpacity="0.45" strokeDasharray="4 4" />
        </>
      ) : (
        <path d={area} fill={`url(#fill-${id})`} className="chart-fade" />
      )}
      <path d={line} fill="none" stroke={hasNegative ? `url(#stroke-${id})` : "var(--accent)"} strokeWidth="2.5" strokeLinecap="round" pathLength="1" className="chart-draw" />
      {pts.map(([px, py], i) => (
        <g
          key={i}
          className={onPick ? "chart-pop cursor-pointer" : "chart-pop"}
          style={{ "--pop-delay": `${700 + i * 90}ms` }}
          onClick={onPick ? () => onPick(i) : undefined}
          opacity={active === undefined || active === i ? 1 : 0.55}
        >
          {onPick && <rect x={px - 24} y={pad.t - 20} width={48} height={height - pad.t + 20} fill="transparent" />}
          <circle cx={px} cy={py} r="7" fill={tone(values[i])} opacity="0.55" filter={`url(#glow-${id})`} />
          <circle cx={px} cy={py} r="4.2" fill="var(--paper)" stroke={tone(values[i])} strokeWidth="2.4" />
          <text x={px} y={py - 13} textAnchor={i === 0 ? "start" : i === pts.length - 1 ? "end" : "middle"} fontSize="11.5" fontWeight="600" fill={values[i] < 0 ? "var(--late)" : "var(--ink)"} className="tabular-nums">
            {format(data[i][valueKey])}
          </text>
          <text x={px} y={height - 6} textAnchor={i === 0 ? "start" : i === pts.length - 1 ? "end" : "middle"} fontSize="11" fill="var(--muted)">
            {data[i][labelKey]}
          </text>
        </g>
      ))}
    </svg>
  );
}

/** Deterministic "random" in [0, 1) so the ticks look organic but never change. */
const wobble = (i) => {
  const s = Math.sin(i * 12.9898) * 43758.5453;
  return s - Math.floor(s);
};

/**
 * Radial tick ring ("activity" style): each category takes a slice of the
 * circle proportional to its amount; total in the middle.
 */
export function RadialTicks({ items, total, caption, size = 230, ticks = 64, className, active: activeProp, onActive, formatValue = (c) => `R$ ${plain(c)}` }) {
  const [own, setOwn] = useState(null);
  const active = activeProp !== undefined ? activeProp : own;
  const setActive = onActive ?? setOwn;
  const c = size / 2;
  const inner = size * 0.3;
  const outer = inner + size * 0.19;
  const sumAll = items.reduce((t, it) => t + it.cents, 0) || 1;

  // Ticks per category: proportional, but at least one each (so every category can be pointed at).
  const counts = items.map((it) => Math.max(1, Math.round((it.cents / sumAll) * ticks)));
  let extra = counts.reduce((t, n) => t + n, 0) - ticks;
  while (extra > 0) {
    const i = counts.indexOf(Math.max(...counts));
    counts[i] -= 1;
    extra -= 1;
  }
  const owner = counts.flatMap((n, i) => Array(n).fill(i));
  const n = owner.length;

  // Which category is under the pointer: from the angle around the center.
  const pick = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const k = size / r.width;
    const x = (e.clientX - r.left) * k - c;
    const y = (e.clientY - r.top) * k - c;
    const d = Math.hypot(x, y);
    if (d < inner * 0.55 || d > outer + 6) return setActive(null);
    const turn = (Math.atan2(y, x) + Math.PI / 2 + Math.PI * 2) % (Math.PI * 2);
    setActive(owner[Math.min(n - 1, Math.floor((turn / (Math.PI * 2)) * n))]);
  };

  const sel = active !== null && active !== undefined ? items[active] : null;
  const name = sel ? (sel.name ?? sel.label) : "";
  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      className={className}
      role="img"
      aria-label={`Gastos por categoria: ${items.map((it) => `${it.name ?? it.label} ${pct(it.cents, sumAll)}%`).join(", ")}`}
      onPointerMove={pick}
      onPointerDown={pick}
      onPointerLeave={() => setActive(null)}
    >
      {owner.map((cat, i) => {
        const f = (i + 0.5) / n;
        const ang = f * Math.PI * 2 - Math.PI / 2;
        const on = active === null || active === undefined || active === cat;
        const len = size * (0.09 + wobble(i) * 0.1) * (active === cat ? 1.12 : 1);
        return (
          <line
            key={i}
            x1={c + Math.cos(ang) * inner}
            y1={c + Math.sin(ang) * inner}
            x2={c + Math.cos(ang) * (inner + len)}
            y2={c + Math.sin(ang) * (inner + len)}
            stroke={items[cat].color}
            strokeWidth={size / 70}
            strokeLinecap="round"
            opacity={on ? 1 : 0.18}
            className="chart-tick"
            style={{ "--tick-delay": `${i * 12}ms`, transition: "opacity 200ms ease" }}
          />
        );
      })}
      {sel ? (
        <>
          <text x={c} y={c - size * 0.06} textAnchor="middle" fontSize={size * 0.052} fill="var(--muted)">
            {name.length > 16 ? `${name.slice(0, 15)}…` : name}
          </text>
          <text x={c} y={c + size * 0.025} textAnchor="middle" fontSize={size * 0.075} fontWeight="650" fill="var(--ink)">
            {formatValue(sel.cents)}
          </text>
          <text x={c} y={c + size * 0.095} textAnchor="middle" fontSize={size * 0.05} fontWeight="600" fill={sel.color}>
            {pct(sel.cents, sumAll)}% do total
          </text>
        </>
      ) : (
        <>
          <text x={c} y={c - 2} textAnchor="middle" fontSize={size * 0.085} fontWeight="650" fill="var(--ink)">
            {total}
          </text>
          <text x={c} y={c + size * 0.075} textAnchor="middle" fontSize={size * 0.05} fill="var(--muted)">
            {caption}
          </text>
        </>
      )}
    </svg>
  );
}

