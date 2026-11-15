import { AlertTriangle, Settings2 } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { cn } from "@/lib/cn";
import { today } from "@/lib/dates";
import { formatBRL } from "@/lib/money";
import { HelpButton, HelpPanel } from "./ReportBlocks";

/**
 * "Agora": the month still running. How much can still be spent is the same
 * sobra as Início — money in the everyday accounts today + salary still to
 * come − bills still to pay — so the two screens never disagree. Below it,
 * whether the saving goal fits this month.
 * @param {{ live: ReturnType<import("@/lib/month-left").monthLeft>, income: number, budget: { savingsPct: number }, toPayCount: number }} props
 */
export function NowCard({ live, income, budget, toPayCount }) {
  const [help, setHelp] = useState(false);
  const t = today();
  const [y, m, d] = t.split("-").map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  const daysLeft = daysInMonth - d + 1;

  const { availableCents, toReceiveCents, toPayCents, leftCents } = live;
  const over = leftCents < 0;
  const money = availableCents + toReceiveCents;
  const ratio = money > 0 ? Math.min(1, toPayCents / money) : 1;
  const goalCents = budget.savingsPct > 0 ? Math.round((income * budget.savingsPct) / 100) : 0;

  return (
    <section className="sheet overflow-hidden" aria-label="Situação de agora">
      <div className="px-5 py-5 md:px-6">
        <p className="text-[13px] text-muted">
          Hoje, dia {d} · faltam {daysLeft} {daysLeft === 1 ? "dia" : "dias"} para o mês acabar
        </p>
        {over ? (
          <div className="mt-2 flex items-start gap-3">
            <AlertTriangle className="mt-1 size-6 shrink-0 text-late" aria-hidden />
            <div>
              <p className="text-[15px] font-[620] text-late">Falta dinheiro para as contas do mês</p>
              <p className="display text-[34px] text-late md:text-[40px]">{formatBRL(-leftCents)}</p>
              <p className="text-[13px] text-muted">o que está na conta e o que ainda vai entrar não cobre o que falta pagar</p>
            </div>
          </div>
        ) : (
          <>
            <p className="mt-2 -mb-1 flex items-center gap-0.5 text-[15px] font-[600]">
              Ainda pode gastar este mês
              <HelpButton open={help} onClick={() => setHelp((v) => !v)} about="Ainda pode gastar" />
            </p>
            {help && (
              <HelpPanel className="my-2">
                O que está nas contas hoje, mais o salário que ainda vai cair, menos as contas que faltam pagar. É a mesma sobra do Início.
              </HelpPanel>
            )}
            <p className="display text-[38px] text-paid md:text-[44px]">{formatBRL(leftCents)}</p>
            <p className="text-[13.5px] text-muted">
              ≈ <span className="num font-[600] text-ink">{formatBRL(Math.floor(leftCents / daysLeft))}</span> por dia até o fim do mês
            </p>
          </>
        )}
        <div className="mt-4 h-[7px] overflow-hidden rounded-full bg-sunk" title="Quanto do dinheiro do mês já está comprometido com contas">
          <div
            className={cn("h-full origin-left animate-[ink-fill_900ms_cubic-bezier(.2,.8,.2,1)_backwards] rounded-full", over ? "bg-late" : ratio > 0.85 ? "bg-warn" : "bg-accent")}
            style={{ width: `${ratio * 100}%` }}
          />
        </div>
        <p className="mt-1.5 text-[12.5px] text-muted">
          {Math.round(ratio * 100)}% do dinheiro do mês já tem destino (contas a pagar)
        </p>
      </div>

      {/* The sum, spelled out */}
      <div className="grid border-t border-rule text-[13px] sm:grid-cols-3">
        {[
          { label: "Na conta hoje", cents: availableCents, hint: "contas do dia a dia" },
          { label: "+ A receber", cents: toReceiveCents, hint: "salário que falta cair", tone: toReceiveCents > 0 && "text-paid" },
          { label: "− A pagar", cents: toPayCents, hint: `${toPayCount} ${toPayCount === 1 ? "conta em aberto" : "contas em aberto"}` },
        ].map((c) => (
          <div
            key={c.label}
            className="flex items-center justify-between gap-3 border-b border-rule px-5 py-2.5 last:border-b-0 sm:flex-col sm:items-start sm:justify-start sm:gap-0 sm:border-r sm:border-b-0 sm:py-3 sm:last:border-r-0 md:px-5"
          >
            <div className="sm:contents">
              <p className="text-muted sm:order-1">{c.label}</p>
              <p className="text-[12.5px] text-muted sm:order-3">{c.hint}</p>
            </div>
            <p className={cn("num shrink-0 text-[16px] font-[600] sm:order-2 sm:mt-0.5", c.tone)}>{formatBRL(c.cents)}</p>
          </div>
        ))}
      </div>

      {goalCents > 0 && (
        <p className="border-t border-rule px-5 py-3 text-[13px] md:px-6">
          <span className="text-muted">
            Meta de guardar {budget.savingsPct}% do que entra: <span className="num font-[600] text-ink">{formatBRL(goalCents)}</span>.{" "}
          </span>
          {leftCents >= goalCents ? (
            <span className="text-paid">Cabe neste mês — guardando, ainda sobram {formatBRL(leftCents - goalCents)}.</span>
          ) : (
            <span className="text-warn">Não cabe neste mês — faltam {formatBRL(goalCents - Math.max(leftCents, 0))}.</span>
          )}
        </p>
      )}

      <Link to="/configuracoes/metas" className="flex items-center justify-center gap-1.5 border-t border-rule px-4 py-2.5 text-[13px] font-[540] text-accent hover:bg-sunk">
        <Settings2 className="size-4" aria-hidden /> Ajustar metas
      </Link>
    </section>
  );
}
