import { endsIn } from "@/features/prepay/prepay";
import { currentMonth } from "@/lib/months";

/**
 * Totals of a list of loans (GET /loans), shared by Configurações →
 * Empréstimos, Meu dinheiro → Dívidas and the Início shortcut.
 */
export function loanTotals(loans, month = currentMonth()) {
  const active = (loans ?? []).filter((l) => !l.isFinished);
  return {
    active,
    remainingCents: active.reduce((t, l) => t + l.remainingCents, 0),
    monthlyCents: active.filter((l) => l.next?.month === month).reduce((t, l) => t + l.next.amountCents, 0),
    discountCents: (loans ?? []).reduce((t, l) => t + (l.discountCents ?? 0), 0),
    lastMonth: active.reduce((max, l) => {
      const end = endsIn(l.installments, l.lastMonth);
      return end > max ? end : max;
    }, ""),
  };
}
