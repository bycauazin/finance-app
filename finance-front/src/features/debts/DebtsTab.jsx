import { HandCoins, HandHeart } from "lucide-react";
import { RollingMoney } from "@/features/month/SheetBits";
import { LoansBoard } from "@/features/loans/LoansBoard";
import { loanTotals } from "@/features/loans/loan-totals";
import { formatBRL } from "@/lib/money";
import { useApi } from "@/lib/use-api";
import { DebtsSection } from "./DebtsSection";

/**
 * Meu dinheiro → Dívidas: the total you owe (people + loans), then the debts
 * with people and the loans, each in its own block.
 */
export function DebtsTab({ accounts, onChanged }) {
  const debts = useApi("/debts");
  const loans = useApi("/loans");
  const peopleCents = debts.meta?.totals?.owedCents ?? 0;
  const people = debts.meta?.totals?.people ?? 0;
  const { active, remainingCents: loansCents, monthlyCents } = loanTotals(loans.data);
  const totalCents = peopleCents + loansCents;
  const ready = debts.data !== undefined && loans.data !== undefined;

  const changed = () => {
    debts.reload();
    loans.reload();
    onChanged?.();
  };

  return (
    <div className="flex flex-col gap-4">
      {ready && (
        <section aria-label="Resumo das dívidas" className="sheet overflow-hidden">
          <div className="px-5 py-4">
            <p className="label">Você deve no total</p>
            <RollingMoney cents={totalCents} className="display mt-1 block text-[28px]" />
          </div>
          <div className="grid divide-y divide-rule border-t border-rule sm:grid-cols-2 sm:divide-x sm:divide-y-0">
            <a href="#dividas" className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-sunk">
              <HandHeart className="size-5 shrink-0 text-muted" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] text-muted">Pessoas</span>
                <span className="text-[12px] text-faint">{people > 0 ? `${people} ${people === 1 ? "pessoa" : "pessoas"}` : "nenhuma em aberto"}</span>
              </span>
              <span className="num text-[15px] font-[600]">{formatBRL(peopleCents)}</span>
            </a>
            <a href="#emprestimos" className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-sunk">
              <HandCoins className="size-5 shrink-0 text-muted" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] text-muted">Empréstimos</span>
                <span className="text-[12px] text-faint">
                  {active.length > 0 ? `${active.length} ${active.length === 1 ? "contrato" : "contratos"}${monthlyCents > 0 ? ` · ${formatBRL(monthlyCents)} este mês` : ""}` : "nenhum em andamento"}
                </span>
              </span>
              <span className="num text-[15px] font-[600]">{formatBRL(loansCents)}</span>
            </a>
          </div>
        </section>
      )}

      <DebtsSection accounts={accounts} onChanged={changed} />
      <LoansBoard variant="section" onChanged={changed} />
    </div>
  );
}
