import { ArrowDownLeft, ArrowUpRight, CreditCard, HandCoins, Landmark } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { Button } from "@/components/ui/Button";
import { CategoryPicker } from "@/components/ui/CategoryPicker";
import { Dialog } from "@/components/ui/Dialog";
import { Field, Input, Select } from "@/components/ui/Field";
import { MoneyInput } from "@/components/ui/MoneyInput";
import { useToast } from "@/components/ui/Toast";
import { api } from "@/lib/api";
import { invoiceMonthFor, splitInstallments } from "@/lib/cards";
import { cn } from "@/lib/cn";
import { today } from "@/lib/dates";
import { suggestCategory, useCategories } from "@/lib/categories";
import { colorForIcon, suggestIcon } from "@/lib/icons";
import { formatBRL } from "@/lib/money";
import { monthShort, shiftMonth } from "@/lib/months";

const QUICK_INSTALLMENTS = [1, 2, 3, 4, 5, 6, 10, 12];
const LAST_CARD_KEY = "finance-last-card";

/** Last card used in a purchase (per browser; storage may be unavailable). */
function lastCard() {
  try {
    return localStorage.getItem(LAST_CARD_KEY);
  } catch {
    return null;
  }
}
function rememberCard(id) {
  try {
    localStorage.setItem(LAST_CARD_KEY, id);
  } catch {
    // private mode / blocked storage: just do not remember
  }
}

function Segmented({ value, onChange, options, label }) {
  return (
    <div role="radiogroup" aria-label={label} className="grid auto-cols-fr grid-flow-col gap-1 rounded-sm bg-sunk p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          disabled={o.disabled}
          onClick={() => onChange(o.value)}
          className={cn(
            "flex items-center justify-center gap-2 rounded-sm px-3 py-2 text-[13.5px] transition-colors disabled:opacity-40",
            value === o.value ? "bg-paper font-[580] text-ink shadow-sm" : "text-muted hover:text-ink",
          )}
        >
          {o.icon && <o.icon className="size-4" aria-hidden />}
          {o.label}
        </button>
      ))}
    </div>
  );
}

/**
 * The everyday shortcut: "Saída" (money out) or "Entrada" (money in).
 * - Saída no Pix/débito → a line of the month, already paid from the account
 *   (dated ahead: a bill "a pagar" on that day; the account moves when paid).
 * - Saída no crédito → a purchase on the card (1x or installments), it goes to the invoices.
 * - Entrada (dinheiro) → extra income, already received in the account
 *   (dated ahead: "a receber" on that day, counted in the forecast; the
 *   account moves only when you tap "Recebi").
 * The benefit account (Caju) is a normal account here: pick it in "Entrou em" /
 * "Saiu de" — its credit counts as income, its purchases as spending.
 * - Entrada (empréstimo) → money from a loan / FGTS advance: in the account,
 *   but not income (outside the salary result and the extras).
 * @param {{ open, onClose, onSaved, mode: "expense" | "income", accounts?: object[], cards?: object[], wish?: object }} props
 */
export function QuickEntryDialog({ open, onClose, onSaved, mode, accounts, cards, wish }) {
  const toast = useToast();
  const income = mode === "income";
  const usableAccounts = (accounts ?? []).filter((a) => a.isActive);
  const activeCards = (cards ?? []).filter((c) => c.isActive);
  const primaryId = usableAccounts.find((a) => a.isPrimary)?.id ?? usableAccounts[0]?.id ?? "";

  const [amount, setAmount] = useState(0);
  const [name, setName] = useState("");
  const [date, setDate] = useState(today());
  const [method, setMethod] = useState("debit");
  const [incomeType, setIncomeType] = useState("money"); // "money" | "loan"
  const [accountId, setAccountId] = useState("");
  const [cardId, setCardId] = useState("");
  const [count, setCount] = useState(1);
  // Credit: the amount typed is the whole purchase or the value of each installment.
  const [amountMode, setAmountMode] = useState("total"); // "total" | "installment"
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  // Category: suggested from the description until the user picks one.
  const { list: categories } = useCategories(income ? "INCOME" : "EXPENSE");
  const [categoryId, setCategoryId] = useState(null);
  const [categoryPicked, setCategoryPicked] = useState(false);

  function changeName(value) {
    setName(value);
    if (!categoryPicked) setCategoryId(suggestCategory(value, categories, income ? "INCOME" : "EXPENSE")?.id ?? null);
  }

  useEffect(() => {
    if (!open) return;
    // From the wish list: starts at the estimate, corrected only when the real price was different.
    setAmount(wish?.estimatedCents ?? 0);
    setName(wish?.name ?? "");
    setDate(wish?.purchasedOn ?? today());
    setMethod("debit");
    setIncomeType("money");
    setAccountId(primaryId);
    const saved = lastCard();
    setCardId(activeCards.some((c) => c.id === saved) ? saved : (activeCards[0]?.id ?? ""));
    setCount(1);
    setAmountMode("total");
    setCategoryId(null);
    setCategoryPicked(false);
    setErrors({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const card = activeCards.find((c) => c.id === cardId);
  const credit = !income && method === "credit";
  const loanIn = income && incomeType === "loan";
  const perInstallment = credit && count > 1 && amountMode === "installment";
  const totalCents = perInstallment ? amount * count : amount;
  const parts = useMemo(() => (credit ? splitInstallments(totalCents, count) : []), [credit, totalCents, count]);
  // A date still ahead: nothing moved yet, so the line is "a receber" / "a pagar".
  const ahead = !credit && /^\d{4}-\d{2}-\d{2}$/.test(date) && date > today();
  const aheadDay = ahead ? `${date.slice(8, 10)}/${date.slice(5, 7)}` : "";
  const firstInvoice = credit && card && /^\d{4}-\d{2}-\d{2}$/.test(date) ? invoiceMonthFor(date, card.closingDay, card.dueDay) : null;

  async function submit(e) {
    e.preventDefault();
    if (saving) return;
    const fieldErrors = {};
    if (amount <= 0) fieldErrors.amountCents = "Informe o valor.";
    if (!name.trim()) fieldErrors.name = loanIn ? "De onde veio? Ex.: Empréstimo Nubank" : income ? "De onde veio? Ex.: Freela" : "Com o que gastou? Ex.: Mercado";
    if (credit && !card) fieldErrors.cardId = "Escolha o cartão.";
    if (ahead && (loanIn || wish)) fieldErrors.date = loanIn ? "Registre o empréstimo no dia em que o dinheiro entrou." : "Use o dia em que comprou.";
    if (Object.keys(fieldErrors).length) return setErrors(fieldErrors);

    const description = name.trim();
    const category = loanIn ? null : categories.find((c) => c.id === categoryId);
    const typedIcon = suggestIcon(description);
    const icon = typedIcon ?? category?.icon ?? (loanIn ? "hand-coins" : income ? "plus-circle" : "receipt");
    const color = !typedIcon && category ? category.color : colorForIcon(icon);
    setSaving(true);
    try {
      if (credit) {
        const res = await api(`/cards/${card.id}/purchases`, {
          method: "POST",
          body: { description, totalCents, installmentCount: count, purchaseDate: date, icon, color, categoryId: category?.id ?? null, wishId: wish?.id },
        });
        rememberCard(card.id);
        toast.success(
          count === 1
            ? `${description}: ${formatBRL(amount)} na fatura de ${monthShort(res.data.firstMonth)} do ${card.name}.`
            : `${description}: ${count}× de ${formatBRL(parts[parts.length - 1])} no ${card.name}, a partir de ${monthShort(res.data.firstMonth)}.`,
        );
      } else {
        await api(`/months/${date.slice(0, 7)}/items`, {
          method: "POST",
          body: {
            kind: loanIn ? "LOAN_RECEIVED" : income ? "EXTRA_INCOME" : "EXPENSE",
            name: description,
            amountCents: amount,
            dueDate: date,
            icon,
            color,
            categoryId: category?.id ?? null,
            ...(ahead ? { paid: false } : { paid: true, paidAt: date, accountId: accountId || null }),
            wishId: wish?.id,
          },
        });
        const account = usableAccounts.find((a) => a.id === accountId);
        if (ahead) toast.success(income ? `Entrada de ${formatBRL(amount)} a receber em ${aheadDay}.` : `Conta de ${formatBRL(amount)} a pagar em ${aheadDay}.`);
        else toast.success(`${loanIn ? "Empréstimo" : income ? "Entrada" : "Saída"} de ${formatBRL(amount)} registrad${loanIn ? "o" : "a"}${account ? ` ${income ? "no" : "do"} ${account.name}` : ""}.`);
      }
      onSaved();
      onClose();
    } catch (error) {
      const f = error.fields ?? {};
      if (Object.keys(f).length) setErrors({ amountCents: f.amountCents ?? f.totalCents, name: f.name ?? f.description, date: f.dueDate ?? f.paidAt ?? f.purchaseDate ?? f.firstMonth });
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={() => { if (!saving) onClose(); }}
      size="sm"
      title={income ? "Registrar entrada" : "Registrar saída"}
      description={income ? "Freela, venda, reembolso, empréstimo, Caju…" : "Pix, débito, Caju ou cartão de crédito."}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button type="submit" form="quick-form" loading={saving}>
            {loanIn ? "Registrar empréstimo" : income ? "Registrar entrada" : credit ? "Lançar no cartão" : "Registrar saída"}
          </Button>
        </>
      }
    >
      <form id="quick-form" onSubmit={submit} noValidate className="flex flex-col gap-4 sm:gap-5">
        <div className="flex flex-col items-center gap-0.5 rounded-sm bg-sunk px-4 py-2.5 sm:gap-1 sm:py-4">
          <span className={cn("flex items-center gap-1.5 text-[13px] font-[560]", income ? "text-paid" : "text-accent")}>
            {income ? <ArrowDownLeft className="size-3.5" aria-hidden /> : <ArrowUpRight className="size-3.5" aria-hidden />}
            {income ? "Entrou" : perInstallment ? "Valor de cada parcela" : wish ? "Valor real da compra" : "Saiu"}
          </span>
          <MoneyInput
            aria-label="Valor"
            value={amount}
            onChange={setAmount}
            autoFocus
            className="w-full max-w-[260px] [&_input]:h-11 [&_input]:border-transparent [&_input]:bg-transparent [&_input]:text-center [&_input]:text-[26px] [&_input]:font-[640] [&_input]:shadow-none sm:[&_input]:h-14 sm:[&_input]:text-[30px]"
          />
          {errors.amountCents && <p className="text-[13px] text-late">{errors.amountCents}</p>}
        </div>

        {income && (
          <div className="flex flex-col gap-1.5">
            <span className="text-[13px] font-[560]">Tipo</span>
            <Segmented
              label="Tipo de entrada"
              value={incomeType}
              onChange={setIncomeType}
              options={[
                { value: "money", label: "Dinheiro", icon: Landmark },
                { value: "loan", label: "Empréstimo", icon: HandCoins },
              ]}
            />
          </div>
        )}

        <Field label={income ? "De onde veio" : "Com o que"} error={errors.name}>
          {(a11y) => (
            <Input
              {...a11y}
              value={name}
              onChange={(e) => changeName(e.target.value)}
              placeholder={loanIn ? "Ex.: Empréstimo Nubank, Antecipação FGTS" : income ? "Ex.: Freela site, Venda, Reembolso" : "Ex.: Mercado, Uber, Farmácia"}
              maxLength={60}
            />
          )}
        </Field>

        {!loanIn && categories.length > 0 && (
          <CategoryPicker
            categories={categories}
            value={categoryId}
            suggested={!categoryPicked && Boolean(categoryId)}
            onChange={(c) => {
              setCategoryId(c?.id ?? null);
              setCategoryPicked(true);
            }}
          />
        )}

        {!income && (
          <div className="flex flex-col gap-1.5">
            <span className="text-[13px] font-[560]">Como pagou</span>
            <Segmented
              label="Forma de pagamento"
              value={method}
              onChange={setMethod}
              options={[
                { value: "debit", label: "Pix / Débito", icon: Landmark },
                { value: "credit", label: "Crédito", icon: CreditCard, disabled: activeCards.length === 0 },
              ]}
            />
            {activeCards.length === 0 && (
              <p className="text-[12.5px] text-faint">
                Para usar crédito, cadastre um cartão em{" "}
                <Link to="/configuracoes/cartoes" className="text-accent hover:underline" onClick={onClose}>
                  Configurações → Cartões
                </Link>
                .
              </p>
            )}
          </div>
        )}

        {credit ? (
          <>
            {activeCards.length > 1 && (
              <Field label="Cartão" error={errors.cardId}>
                {(a11y) => (
                  <Select {...a11y} value={cardId} onChange={(e) => setCardId(e.target.value)}>
                    {activeCards.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            )}
            <div className="flex flex-col gap-1.5">
              <span className="text-[13px] font-[560]">Parcelas</span>
              <div role="radiogroup" aria-label="Parcelas" className="flex flex-wrap gap-1.5">
                {QUICK_INSTALLMENTS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    role="radio"
                    aria-checked={count === n}
                    onClick={() => setCount(n)}
                    className={cn(
                      "h-8 rounded-full border px-3 text-[13px] tabular-nums transition-colors",
                      count === n ? "border-accent bg-accent-soft font-[600] text-accent" : "border-rule-strong text-muted hover:border-accent hover:text-ink",
                    )}
                  >
                    {n === 1 ? "À vista" : `${n}x`}
                  </button>
                ))}
                <span className="w-20 shrink-0">
                  <Input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={72}
                    aria-label="Outro número de parcelas"
                    placeholder="outro"
                    value={QUICK_INSTALLMENTS.includes(count) ? "" : count}
                    onChange={(e) => setCount(Math.min(72, Math.max(1, Number(e.target.value) || 1)))}
                    className="h-8 rounded-full text-center"
                  />
                </span>
              </div>
            </div>
            {count > 1 && (
              <div className="flex flex-col gap-1.5">
                <span className="text-[13px] font-[560]">O valor que você digitou é</span>
                <Segmented
                  label="O valor digitado é"
                  value={amountMode}
                  onChange={setAmountMode}
                  options={[
                    { value: "total", label: "Total da compra" },
                    { value: "installment", label: "De cada parcela" },
                  ]}
                />
              </div>
            )}
          </>
        ) : (
          usableAccounts.length > 1 && !ahead && (
            <Field label={income ? "Entrou em" : "Saiu de"}>
              {(a11y) => (
                <Select {...a11y} value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                  {usableAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                      {a.isPrimary ? " (principal)" : ""}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          )
        )}

        <Field label="Data" error={errors.date} hint={income && !loanIn ? "Ainda vai cair? Use o dia previsto: fica a receber." : undefined}>
          {(a11y) => <Input {...a11y} type="date" value={date} onChange={(e) => setDate(e.target.value)} />}
        </Field>

        {/* What will happen */}
        <p className="rounded-sm bg-sunk px-3.5 py-2.5 text-[13px] text-muted">
          {credit && card && firstInvoice && parts.length > 0 ? (
            count === 1 ? (
              <>
                Entra na fatura de <strong className="text-ink">{monthShort(firstInvoice)}</strong> do {card.name}.
              </>
            ) : (
              <>
                <strong className="num text-ink">
                  {count}× {formatBRL(parts[parts.length - 1], { reveal: true })}
                </strong>{" "}
                nas faturas do {card.name} de {monthShort(firstInvoice)} a {monthShort(shiftMonth(firstInvoice, count - 1))} · total{" "}
                <strong className="num text-ink">{formatBRL(totalCents, { reveal: true })}</strong>.
              </>
            )
          ) : loanIn && usableAccounts.length > 0 ? (
            <>
              Soma ao saldo de <strong className="text-ink">{usableAccounts.find((a) => a.id === accountId)?.name}</strong>. Não conta como renda: fica fora do salário e dos extras. As parcelas você cadastra em Empréstimos.
            </>
          ) : ahead && !loanIn && !wish ? (
            income ? (
              <>
                Fica <strong className="text-ink">a receber</strong> no dia {aheadDay} e já entra na previsão do mês. O saldo só muda quando você marcar <strong className="text-ink">Recebi</strong>.
              </>
            ) : (
              <>
                Fica <strong className="text-ink">a pagar</strong> no dia {aheadDay}. O saldo só muda quando você marcar como paga.
              </>
            )
          ) : credit ? (
            "Informe o valor para ver em qual fatura entra."
          ) : usableAccounts.length === 0 ? (
            "Fica registrado no mês. Cadastre sua conta em Configurações para o saldo ser atualizado."
          ) : (
            <>
              {income ? "Soma ao" : "Sai do"} saldo de <strong className="text-ink">{usableAccounts.find((a) => a.id === accountId)?.name}</strong> e aparece no mês como {income ? "entrada extra" : "paga"}.
            </>
          )}
        </p>
      </form>
    </Dialog>
  );
}
