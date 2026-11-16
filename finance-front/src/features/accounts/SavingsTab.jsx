import { ArrowDownToLine, History, MoreHorizontal, PiggyBank, Plus, RefreshCw } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { HelpButton, HelpPanel } from "@/components/ui/Help";
import { ItemChip } from "@/components/ui/ItemIcon";
import { Menu } from "@/components/ui/Menu";
import { RollingMoney } from "@/features/month/SheetBits";
import { cn } from "@/lib/cn";
import { formatBRL } from "@/lib/money";
import { coverageText, goalPercent } from "@/lib/score";
import { accountTypeLabel } from "./account-types";

/** Block title with its explanation behind a "?", like the rest of the app. */
function BlockTitle({ title, aside, help }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-1 text-[15px] font-[600]">
          {title}
          <HelpButton open={open} onClick={() => setOpen((v) => !v)} about={title} />
        </p>
        {aside}
      </div>
      {open && <HelpPanel className="mt-1.5 mb-1">{help}</HelpPanel>}
    </>
  );
}

function SavingsRow({ account, onSave, onUpdate, onEntries }) {
  return (
    <li className="group/row flex items-center gap-3 px-4 py-3">
      <ItemChip name={account.icon} color={account.color} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px]">{account.name}</p>
        <p className="truncate text-[12px] text-muted">{accountTypeLabel(account.type)}</p>
      </div>
      <span className="num text-[15px]">{formatBRL(account.currentBalanceCents)}</span>
      <Menu
        items={[
          { label: "Guardar mais", icon: ArrowDownToLine, onSelect: onSave },
          { label: "Atualizar valor (rendimento)", icon: RefreshCw, onSelect: onUpdate },
          { label: "Ver movimentações", icon: History, onSelect: onEntries },
        ]}
        trigger={(props) => (
          <button
            type="button"
            onClick={props.toggle}
            aria-expanded={props["aria-expanded"]}
            aria-haspopup="menu"
            aria-label={`Ações para ${account.name}`}
            className="grid size-8 place-items-center rounded-full text-faint opacity-70 hover:bg-sunk hover:text-ink group-hover/row:opacity-100"
          >
            <MoreHorizontal className="size-4" />
          </button>
        )}
      />
    </li>
  );
}

/**
 * "Reserva e investimentos": money put aside. The emergency reserve against
 * its goal (months of bills), the investments, and the moves for them
 * (save more, update the value when it yields).
 */
export function SavingsTab({ accounts, meta, monthlyBillsCents, reserveGoalMonths = 6, onTransfer, onAdjust, onEntries, onNew }) {
  const reserve = accounts.filter((a) => a.isActive && a.group === "reserve");
  const invested = accounts.filter((a) => a.isActive && a.group === "invested");
  const reserveCents = meta?.reserveCents ?? 0;
  const investedCents = meta?.investedCents ?? 0;
  const goalCents = monthlyBillsCents * reserveGoalMonths;
  const months = monthlyBillsCents > 0 ? reserveCents / monthlyBillsCents : 0;
  const ratio = goalCents > 0 ? Math.min(1, reserveCents / goalCents) : 0;

  const list = (items) => (
    <ul className="divide-y divide-rule">
      {items.map((a) => (
        <SavingsRow key={a.id} account={a} onSave={() => onTransfer(a)} onUpdate={() => onAdjust(a)} onEntries={() => onEntries(a)} />
      ))}
    </ul>
  );

  return (
    <div className="flex flex-col gap-4">
      <section className="sheet px-5 py-5 sm:px-7">
        <p className="label">Guardado</p>
        <RollingMoney cents={reserveCents + investedCents} className="display mt-1 block text-[34px] sm:text-[40px]" />
        <p className="mt-1 text-[13px] text-muted">
          Reserva <span className="num text-ink">{formatBRL(reserveCents)}</span> · Investido <span className="num text-ink">{formatBRL(investedCents)}</span>
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button onClick={() => onTransfer(null)} disabled={reserve.length + invested.length === 0}>
            <PiggyBank className="size-4" aria-hidden /> Guardar / investir
          </Button>
          <Button variant="secondary" onClick={onNew}>
            <Plus className="size-4" aria-hidden /> Nova reserva ou investimento
          </Button>
        </div>
      </section>

      <section className="sheet overflow-hidden">
        <div className="px-4 py-3">
          <BlockTitle
            title="Reserva de emergência"
            aside={<p className="text-[12.5px] text-muted">meta: {reserveGoalMonths} meses</p>}
            help={
              monthlyBillsCents > 0
                ? `Dinheiro só para imprevistos. A meta é ${reserveGoalMonths} meses de contas fixas: ${formatBRL(monthlyBillsCents)} × ${reserveGoalMonths} = ${formatBRL(goalCents)}. Dá para mudar os meses em Metas.`
                : `Dinheiro só para imprevistos. A meta é ${reserveGoalMonths} meses de contas fixas. Dá para mudar os meses em Metas.`
            }
          />
          {monthlyBillsCents > 0 ? (
            <>
              <div className="mt-2.5 h-[7px] overflow-hidden rounded-full bg-sunk">
                <div
                  className={cn("h-full origin-left animate-[ink-fill_900ms_cubic-bezier(.2,.8,.2,1)_backwards] rounded-full", ratio >= 1 ? "bg-paid" : "bg-accent")}
                  style={{ width: ratio > 0 ? `max(5px, ${Math.min(1, ratio) * 100}%)` : 0 }}
                />
              </div>
              <p className="mt-1.5 flex flex-wrap justify-between gap-x-3 text-[12.5px] text-muted">
                <span>
                  cobre <strong className="text-ink">{coverageText(months)}</strong> de contas fixas
                </span>
                <span>
                  {ratio >= 1 ? (
                    "meta batida"
                  ) : (
                    <>
                      <strong className="text-ink">{goalPercent(ratio)}</strong> da meta · faltam <span className="num text-ink">{formatBRL(goalCents - reserveCents)}</span>
                    </>
                  )}
                </span>
              </p>
            </>
          ) : (
            <p className="mt-1 text-[12.5px] text-muted">Cadastre suas contas fixas para ver a meta.</p>
          )}
        </div>
        {reserve.length > 0 ? (
          <div className="border-t border-rule">{list(reserve)}</div>
        ) : (
          <p className="border-t border-rule px-4 py-3 text-[13px] text-muted">Nenhuma conta de reserva. Crie uma em “Nova reserva ou investimento”.</p>
        )}
      </section>

      <section className="sheet overflow-hidden">
        <div className="px-4 py-3">
          <BlockTitle
            title="Investimentos"
            help="Não precisa lançar cada centavo que rende. Quando quiser ver o valor certo (uma vez por mês, por exemplo), abra o app do banco e use ⋯ → Atualizar valor com o saldo de hoje. O rendimento não conta como entrada do mês."
          />
        </div>
        {invested.length > 0 ? (
          <div className="border-t border-rule">{list(invested)}</div>
        ) : (
          <p className="border-t border-rule px-4 py-3 text-[13px] text-muted">Nenhum investimento cadastrado.</p>
        )}
      </section>
    </div>
  );
}
