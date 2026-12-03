import { ArrowDownLeft, ArrowUpRight, Check, Eye, MoreHorizontal, PiggyBank, Receipt, TrendingDown, Wallet } from "lucide-react";
import { useLayoutEffect, useRef } from "react";
import { BrandMark, BrandWord } from "@/components/layout/Brand";
import { cn } from "@/lib/cn";
import { AreaChart, CategoryLegend, Kpi, RadialTicks, ShareBars } from "./charts";
import { ACCOUNTS, AVAILABLE, brl, CATEGORIES, CHAT, HISTORY, MONTH, OCT_SPENT, SAVED, SAVED_TOTAL, SAVINGS, brlShort, pct } from "./demo-data";

/**
 * Renders children at a fixed design size and scales them to the width of
 * the container, so a "desktop" screen keeps its proportions anywhere.
 */
export function Scaled({ width, height, className, children }) {
  const ref = useRef(null);
  const inner = useRef(null);
  // The scale is written straight to the style (no React re-render on resize);
  // ResizeObserver hands the new width over, so nothing reads layout per frame.
  useLayoutEffect(() => {
    const el = ref.current;
    const box = inner.current;
    if (!el || !box) return undefined;
    const apply = (w) => {
      box.style.transform = `scale(${w / width})`;
    };
    apply(el.clientWidth);
    const ro = new ResizeObserver(([entry]) => apply(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, [width]);
  return (
    <div ref={ref} className={cn("relative w-full overflow-hidden", className)} style={{ aspectRatio: `${width} / ${height}` }}>
      <div ref={inner} className="absolute top-0 left-0 origin-top-left" style={{ width, height }}>
        {children}
      </div>
    </div>
  );
}

export function BrowserFrame({ children, url = "cacau.bycauazin.com.br/mes", className }) {
  return (
    <div className={cn("overflow-hidden rounded-sm border border-rule-strong bg-bg shadow-[0_40px_90px_-40px_rgba(0,0,0,.6)]", className)}>
      <div className="flex h-8 items-center gap-1.5 border-b border-rule bg-sunk px-3">
        <span className="size-2.5 rounded-full bg-late/70" />
        <span className="size-2.5 rounded-full bg-warn/70" />
        <span className="size-2.5 rounded-full bg-paid/70" />
        <span className="mx-auto rounded-full bg-paper px-6 py-0.5 text-[10.5px] text-muted">{url}</span>
      </div>
      <Scaled width={1000} height={600}>
        {children}
      </Scaled>
    </div>
  );
}

export function Phone({ children, className }) {
  return (
    <div className={cn("w-full rounded-[34px] border border-rule-strong bg-[#1b1b1b] p-[7px] shadow-[0_30px_70px_-30px_rgba(0,0,0,.7)]", className)}>
      <div className="overflow-hidden rounded-[28px] bg-bg">
        <Scaled width={300} height={610}>
          <div className="flex h-7 items-center justify-center">
            <span className="h-[5px] w-16 rounded-full bg-rule-strong" aria-hidden />
          </div>
          <div className="px-3.5 pb-5">{children}</div>
        </Scaled>
      </div>
    </div>
  );
}

// ───────── pieces ─────────

/** App icon (charcoal tile), e.g. the bot's avatar in the chat. */
function MiniLogo() {
  return <img src="/logo.svg?v=7" alt="" className="size-7 rounded-[8px]" />;
}

function Tick({ on }) {
  return (
    <span
      className={cn("grid size-[18px] shrink-0 place-items-center rounded-sm border-[1.5px]", on ? "border-paid bg-paid text-paper" : "border-rule-strong")}
      aria-hidden
    >
      {on && <Check className="size-3" strokeWidth={3} />}
    </span>
  );
}

function AppTopBar({ active }) {
  return (
    <div className="flex h-14 items-center gap-6 border-b border-rule px-6">
      <span className="flex items-center gap-2 text-[15px] font-[680] text-ink">
        <BrandMark className="h-7" /> <BrandWord />
      </span>
      <nav className="flex gap-1 text-[13px] text-muted">
        {["Mês", "Meu dinheiro", "Relatórios", "Configurações"].map((t) => (
          <span key={t} className={cn("rounded-full px-3 py-1.5", t === active && "bg-accent-soft font-[600] text-accent")}>
            {t}
          </span>
        ))}
      </nav>
      <span className="ml-auto flex items-center gap-3 text-muted">
        <Eye className="size-4" aria-hidden />
        <span className="grid size-7 place-items-center rounded-full bg-ink text-[11px] font-[700] text-bg">C</span>
      </span>
    </div>
  );
}

const ACTIONS = [
  [ArrowUpRight, "Saída", "text-late"],
  [ArrowDownLeft, "Entrada", "text-paid"],
  [PiggyBank, "Guardar", "text-warn"],
  [MoreHorizontal, "Mais", "text-muted"],
];

function ActionBar() {
  return (
    <div className="grid grid-cols-4 overflow-hidden rounded-sm border border-rule bg-paper text-[12.5px] font-[580]">
      {ACTIONS.map(([Icon, label, color]) => (
        <span key={label} className="flex flex-col items-center gap-1 border-r border-rule py-2.5 last:border-r-0">
          <Icon className={cn("size-4", color)} aria-hidden />
          {label}
        </span>
      ))}
    </div>
  );
}

function SheetRows({ dense = false }) {
  return (
    <ul className="divide-y divide-rule overflow-hidden rounded-sm border border-rule bg-paper">
      {MONTH.rows.map((r, i) => (
        <li key={r.name} className={cn("flex items-center gap-3 px-3", dense ? "py-2" : "py-2.5")}>
          {!dense && <span className="w-4 text-right text-[11px] text-faint tabular-nums">{i + 1}</span>}
          <Tick on={r.paid} />
          <span className={cn("flex-1 truncate", dense ? "text-[13px]" : "text-[14px]")}>{r.name}</span>
          <span className={cn("num", dense ? "text-[13px]" : "text-[14px]", r.income && "text-paid")}>
            {r.income ? "+ " : ""}
            {brl(r.cents)}
          </span>
          {!dense && (
            <span className="w-16 text-right text-[11px]">
              {r.paid ? (
                <span className="rounded-full bg-paid-soft px-2 py-0.5 font-[600] text-paid">{r.income ? "recebido" : "pago"}</span>
              ) : (
                <span className="text-faint">a pagar</span>
              )}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

function MonthSummary({ compact = false }) {
  const cells = [
    ["Entrou", MONTH.income, "text-paid"],
    ["Saiu", MONTH.out, "text-ink"],
    ["A pagar", MONTH.toPay, "text-late"],
  ];
  return (
    <div className="rounded-sm border border-rule bg-paper p-3.5">
      <div className="grid grid-cols-3 gap-2">
        {cells.map(([label, cents, color]) => (
          <div key={label}>
            <p className="text-[11.5px] text-muted">{label}</p>
            <p className={cn("display whitespace-nowrap", compact ? "text-[14.5px]" : "text-[20px]", color)}>{brl(cents)}</p>
          </div>
        ))}
      </div>
      <p className="mt-3 flex items-center justify-between border-t border-rule pt-2.5 text-[12.5px]">
        <span className="flex items-center gap-1.5 font-[600] text-paid">
          <span className="size-1.5 rounded-full bg-paid" /> Mês no azul
        </span>
        <span className="text-muted">
          sobram <b className="num text-ink">R$ {brl(MONTH.left)}</b>
        </span>
      </p>
    </div>
  );
}

// ───────── Mês ─────────

export function DesktopMonth() {
  return (
    <div className="h-full bg-bg text-ink">
      <AppTopBar active="Mês" />
      <div className="mx-auto grid max-w-[860px] gap-4 px-6 pt-6">
        <div className="flex items-end justify-between">
          <div>
            <p className="text-[12.5px] text-muted">{MONTH.name} de 2026</p>
            <p className="display text-[26px]">Nubank hoje · R$ {brl(ACCOUNTS[0].cents)}</p>
          </div>
          <span className="rounded-full bg-paid-soft px-2.5 py-1 text-[12px] font-[620] text-paid">
            {MONTH.paidCount}/{MONTH.rowCount} pagos
          </span>
        </div>
        <ActionBar />
        <MonthSummary />
        <SheetRows />
      </div>
    </div>
  );
}

export function PhoneMonth() {
  return (
    <div className="flex flex-col gap-3 text-ink">
      <div className="flex items-end justify-between pt-1">
        <div>
          <p className="text-[11.5px] text-muted">{MONTH.name}</p>
          <p className="display text-[20px]">R$ {brl(ACCOUNTS[0].cents)}</p>
          <p className="text-[11px] text-muted">Nubank hoje</p>
        </div>
        <span className="mb-1 rounded-full bg-paid-soft px-2 py-0.5 text-[11px] font-[620] text-paid">
          {MONTH.paidCount}/{MONTH.rowCount} pagos
        </span>
      </div>
      <ActionBar />
      <MonthSummary compact />
      <SheetRows dense />
    </div>
  );
}

// ───────── Relatórios ─────────

export function DesktopReports() {
  const last = HISTORY.at(-1);
  return (
    <div className="h-full bg-bg text-ink">
      <AppTopBar active="Relatórios" />
      <div className="grid grid-cols-[1.35fr_1fr] gap-4 px-6 pt-5">
        <div className="col-span-2 grid grid-cols-3 gap-3">
          <Kpi icon={TrendingDown} label="Gasto em outubro" value={`R$ ${brl(OCT_SPENT)}`} />
          <Kpi icon={Receipt} label="Do salário" value={`${last.share}%`} tone="ink" />
          <Kpi icon={PiggyBank} label={`Sobrou em ${HISTORY.length} meses`} value={`R$ ${brl(SAVED_TOTAL)}`} tone="paid" />
        </div>
        <div className="rounded-sm border border-rule bg-paper p-4">
          <p className="text-[13px] font-[620]">Sobra por mês</p>
          <AreaChart data={HISTORY} valueKey="left" width={520} height={200} className="mt-1 w-full" />
        </div>
        <div className="row-span-2 rounded-sm border border-rule bg-paper p-4">
          <p className="text-[13px] font-[620]">Para onde foi · outubro</p>
          <RadialTicks items={CATEGORIES} total={`R$ ${brlShort(OCT_SPENT)}`} caption="gastos no mês" className="mx-auto mt-1 w-[200px]" />
          <CategoryLegend items={CATEGORIES} compact />
        </div>
        <div className="rounded-sm border border-rule bg-paper p-4">
          <p className="mb-2 text-[13px] font-[620]">Quanto do salário foi embora</p>
          <ShareBars data={HISTORY} height={110} />
        </div>
      </div>
    </div>
  );
}

export function PhoneReports() {
  return (
    <div className="flex flex-col gap-3 text-ink">
      <p className="pt-1 text-[15px] font-[650]">Relatórios</p>
      <Kpi icon={TrendingDown} label="Gasto em outubro" value={`R$ ${brl(OCT_SPENT)}`} />
      <div className="rounded-sm border border-rule bg-paper p-3">
        <p className="text-[12.5px] font-[620]">Para onde foi</p>
        <RadialTicks items={CATEGORIES} total={`R$ ${brlShort(OCT_SPENT)}`} caption="outubro" className="mx-auto w-[170px]" />
        <CategoryLegend items={CATEGORIES.slice(0, 4)} compact />
      </div>
      <div className="rounded-sm border border-rule bg-paper p-3">
        <p className="text-[12.5px] font-[620]">Sobra por mês</p>
        <AreaChart data={HISTORY} valueKey="left" width={300} height={150} className="w-full" />
      </div>
    </div>
  );
}

// ───────── Meu dinheiro ─────────

function ReserveBar({ item }) {
  const done = pct(item.cents, item.goal);
  return (
    <div>
      <div className="flex justify-between text-[12px] text-muted">
        <span>meta da reserva</span>
        <span className="tabular-nums">{done}%</span>
      </div>
      <span className="mt-1 block h-2 overflow-hidden rounded-full bg-sunk">
        <span className="grow-x block h-full rounded-full bg-warn" style={{ width: `${done}%` }} />
      </span>
    </div>
  );
}

export function DesktopMoney() {
  return (
    <div className="h-full bg-bg text-ink">
      <AppTopBar active="Meu dinheiro" />
      <div className="mx-auto grid max-w-[860px] gap-4 px-6 pt-6">
        <div className="grid grid-cols-3 gap-3">
          <Kpi icon={Wallet} label="Disponível" value={`R$ ${brl(AVAILABLE)}`} />
          <Kpi icon={PiggyBank} label="Reserva e investimentos" value={`R$ ${brl(SAVED)}`} tone="warn" />
          <Kpi icon={TrendingDown} label="A pagar no mês" value={`R$ ${brl(MONTH.toPay)}`} tone="late" />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="rounded-sm border border-rule bg-paper">
            <p className="border-b border-rule px-4 py-2.5 text-[13px] font-[620]">Contas</p>
            {ACCOUNTS.map((a) => (
              <div key={a.name} className="flex items-center gap-3 border-b border-rule px-4 py-3 last:border-b-0">
                <span className="grid size-8 place-items-center rounded-full text-[12px] font-[700] text-white" style={{ background: a.color }}>
                  {a.name[0]}
                </span>
                <span className="flex-1">
                  <span className="block text-[14px]">{a.name}</span>
                  <span className="block text-[11.5px] text-muted">{a.kind}</span>
                </span>
                <span className="num text-[14px]">{brl(a.cents)}</span>
              </div>
            ))}
            <div className="flex justify-between bg-sunk px-4 py-2.5 text-[13px]">
              <span className="text-muted">Total disponível</span>
              <span className="num font-[650]">{brl(AVAILABLE)}</span>
            </div>
          </div>
          <div className="rounded-sm border border-rule bg-paper">
            <p className="border-b border-rule px-4 py-2.5 text-[13px] font-[620]">Reserva e investimentos</p>
            {SAVINGS.map((s) => (
              <div key={s.name} className="flex flex-col gap-2 border-b border-rule px-4 py-3 last:border-b-0">
                <div className="flex justify-between text-[14px]">
                  <span>{s.name}</span>
                  <span className="num">{brl(s.cents)}</span>
                </div>
                {s.goal && <ReserveBar item={s} />}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function PhoneMoney() {
  return (
    <div className="flex flex-col gap-3 text-ink">
      <p className="pt-1 text-[15px] font-[650]">Meu dinheiro</p>
      <Kpi icon={Wallet} label="Disponível" value={`R$ ${brl(AVAILABLE)}`} />
      <div className="rounded-sm border border-rule bg-paper">
        {ACCOUNTS.map((a) => (
          <div key={a.name} className="flex items-center gap-2.5 border-b border-rule px-3 py-2.5 last:border-b-0">
            <span className="grid size-7 place-items-center rounded-full text-[11px] font-[700] text-white" style={{ background: a.color }}>
              {a.name[0]}
            </span>
            <span className="flex-1 text-[13px]">{a.name}</span>
            <span className="num text-[13px]">{brl(a.cents)}</span>
          </div>
        ))}
      </div>
      <Kpi icon={PiggyBank} label="Reserva e investimentos" value={`R$ ${brl(SAVED)}`} tone="warn" />
      <div className="rounded-sm border border-rule bg-paper p-3">
        <ReserveBar item={SAVINGS[0]} />
      </div>
    </div>
  );
}

// ───────── Telegram ─────────

/** The conversation; `shown` = how many messages are visible (for the typing demo). */
export function ChatThread({ shown = CHAT.length, typing = false }) {
  const bubble = "max-w-[86%] rounded-[16px] px-3 py-2 text-[13px] leading-snug";
  return (
    <div className="flex flex-col gap-2 text-ink">
      <div className="flex items-center gap-2.5 border-b border-rule pt-1 pb-2.5">
        <MiniLogo />
        <div>
          <p className="leading-none"><BrandWord className="text-[12.5px]" /></p>
          <p className="text-[11px] text-paid">{typing ? "digitando…" : "bot · online"}</p>
        </div>
      </div>
      {CHAT.slice(0, shown).map((m, i) =>
        m.me ? (
          <p key={i} className={cn(bubble, "msg-in self-end rounded-br-[5px] bg-accent text-accent-ink")}>
            {m.text}
          </p>
        ) : (
          <div key={i} className={cn(bubble, "msg-in self-start rounded-bl-[5px] bg-paper")}>
            {m.title && <p className="font-[620]">{m.title}</p>}
            <p className={m.title ? "text-[12px] text-muted" : ""}>{m.text}</p>
            {m.actions && (
              <div className="mt-2 grid grid-cols-2 gap-1.5 text-center text-[11.5px] font-[600]">
                {m.actions.map((a) => (
                  <span key={a} className="rounded-sm bg-sunk py-1.5">
                    {a}
                  </span>
                ))}
              </div>
            )}
          </div>
        ),
      )}
      {typing && (
        <span className="msg-in flex w-fit gap-1 rounded-[16px] rounded-bl-[5px] bg-paper px-3 py-2.5" aria-hidden>
          <span className="typing-dot" />
          <span className="typing-dot" />
          <span className="typing-dot" />
        </span>
      )}
    </div>
  );
}
