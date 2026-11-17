import { BookOpen, Check, ChevronDown, ChevronRight, Compass, X } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { useAuth } from "@/auth/AuthProvider";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { InkBar } from "@/features/month/SheetBits";
import { useTour } from "@/features/tour/Tour";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { useApi } from "@/lib/use-api";

const OPEN_KEY = "finance-first-steps-open";

/** Open/closed chosen by the user (null = never chosen). Per browser; storage may be unavailable. */
function readOpen() {
  try {
    const v = localStorage.getItem(OPEN_KEY);
    return v === null ? null : v === "1";
  } catch {
    return null;
  }
}
function writeOpen(value) {
  try {
    localStorage.setItem(OPEN_KEY, value ? "1" : "0");
  } catch {
    // private mode / blocked storage: just do not remember
  }
}

/**
 * "Primeiros passos" checklist shown on the month page until the user closes
 * it. Open while the essentials are missing; collapsed once they are done
 * (the month summary stays the protagonist), unless the user chose otherwise. Each
 * step checks itself from the user's data, so it always reflects what is
 * really set up.
 */
export function FirstSteps({ accounts, rules, cards, items, onAddSalary, onAddBill, onAddLoan }) {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const loans = useApi(user?.onboardingCompletedAt ? null : "/loans");
  const [closing, setClosing] = useState(false);
  const [openChoice, setOpenChoice] = useState(readOpen);
  const tour = useTour();

  if (!user || user.onboardingCompletedAt) return null;
  if (!accounts || !rules || !cards) return null;

  const steps = [
    {
      key: "account",
      title: "Cadastre sua conta principal",
      text: "Em Configurações → Contas, crie o Nubank com o saldo de hoje. Se tiver, crie também a reserva, os investimentos e o Caju (tipo Benefício).",
      done: accounts.some((a) => a.isPrimary),
      action: { label: "Cadastrar conta", to: "/configuracoes/contas" },
    },
    {
      key: "salary",
      title: "Cadastre o salário",
      text: "Valor e dia em que cai. Ele aparece todo mês como entrada prevista.",
      done: rules.some((r) => r.kind === "SALARY"),
      action: { label: "Cadastrar salário", onClick: onAddSalary },
    },
    {
      key: "bills",
      title: "Cadastre as contas fixas",
      text: "Psicólogo, Comida mãe, Internet, Faculdade… Uma vez só, começando no mês atual. Depois elas aparecem sozinhas todo mês.",
      done: rules.some((r) => r.kind === "EXPENSE"),
      action: { label: "Nova conta fixa", onClick: onAddBill },
    },
    {
      key: "cards",
      title: "Cadastre os cartões e as compras parceladas",
      text: "Dia que fecha e dia que vence. Depois, em cada cartão, lance as compras que ainda têm parcelas.",
      done: cards.length > 0,
      optional: true,
      action: { label: "Abrir Cartões", to: "/configuracoes/cartoes" },
    },
    {
      key: "loans",
      title: "Cadastre empréstimos",
      text: "Valor da parcela, quantas são e quantas você já pagou.",
      done: (loans.data?.length ?? 0) > 0,
      optional: true,
      action: { label: "Novo empréstimo", onClick: onAddLoan },
    },
    {
      key: "paid",
      title: "Marque o que já pagou este mês",
      text: "Clique no círculo das contas que já pagou. Gastos novos do dia a dia, registre pelo botão Saída.",
      done: items.some((i) => i.status === "PAID"),
    },
  ];

  const required = steps.filter((s) => !s.optional);
  const doneCount = steps.filter((s) => s.done).length;
  const ready = required.every((s) => s.done);
  const next = steps.find((s) => !s.done);

  async function close() {
    setClosing(true);
    try {
      const res = await api("/me", { method: "PATCH", body: { onboardingCompleted: true } });
      setUser(res.data.user);
      toast.success("Guia fechado. Ele continua em “Como usar”, no menu do seu perfil.");
    } catch (e) {
      toast.error(e.message);
      setClosing(false);
    }
  }

  const open = openChoice ?? !ready;
  const toggle = () => {
    writeOpen(!open);
    setOpenChoice(!open);
  };

  return (
    <section className="sheet overflow-hidden" aria-labelledby="first-steps-title">
      <button type="button" onClick={toggle} aria-expanded={open} aria-controls="first-steps-list" className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-sunk md:px-5">
        <span className="min-w-0 flex-1">
          <span id="first-steps-title" className="block text-[15px] font-[600]">
            {ready ? "Tudo pronto" : "Primeiros passos"}
          </span>
          <span className="mt-2 flex items-center gap-3">
            <InkBar ratio={doneCount / steps.length} className="max-w-72" />
          </span>
        </span>
        <span className="shrink-0 text-[13.5px] font-[560] text-accent tabular-nums">
          {doneCount} de {steps.length}
        </span>
        <ChevronDown className={cn("size-4 shrink-0 text-muted transition-transform duration-300", open && "rotate-180")} aria-hidden />
      </button>

      {open && (
        <div id="first-steps-list" className="animate-[open-down_260ms_cubic-bezier(.2,.8,.2,1)] border-t border-rule">
          <ol className="divide-y divide-rule">
            {steps.map((step, i) => {
              const isNext = step === next;
              return (
                <li key={step.key} className="flex items-start gap-3.5 px-4 py-3 md:px-5">
                  <span
                    className={cn(
                      "mt-0.5 grid size-6 shrink-0 place-items-center rounded-full text-[12px] font-[650] tabular-nums transition-colors",
                      step.done ? "bg-paid text-paper" : isNext ? "border-[1.5px] border-accent text-accent" : "border-[1.5px] border-rule-strong text-muted",
                    )}
                    aria-hidden
                  >
                    {step.done ? <Check className="size-3.5 animate-[ring-pop_420ms_cubic-bezier(.34,1.56,.64,1)]" strokeWidth={3} /> : i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className={cn("text-[14.5px] font-[540]", step.done && "text-muted")}>
                      {step.title}
                      {step.optional && <span className="ml-2 text-[12px] font-[450] text-faint">se tiver</span>}
                    </p>
                    {!step.done && isNext && <p className="mt-0.5 text-[13px] text-muted">{step.text}</p>}
                    {!step.done && step.action && (() => {
                      const cls = cn(
                        "mt-2 inline-flex h-8 items-center gap-1 rounded-[8px] px-3 text-[13px] font-[560] transition",
                        isNext ? "bg-accent text-accent-ink hover:brightness-110" : "border border-rule-strong text-ink hover:bg-sunk",
                      );
                      const content = (
                        <>
                          {step.action.label} <ChevronRight className="size-3.5" aria-hidden />
                        </>
                      );
                      return step.action.to ? (
                        <Link to={step.action.to} className={cls}>
                          {content}
                        </Link>
                      ) : (
                        <button type="button" onClick={step.action.onClick} className={cls}>
                          {content}
                        </button>
                      );
                    })()}
                  </div>
                </li>
              );
            })}
          </ol>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-rule px-4 py-2.5 md:px-5">
            <span className="flex flex-wrap items-center gap-4">
              <button type="button" onClick={tour.start} className="inline-flex h-8 items-center gap-1.5 text-[13px] font-[540] text-accent hover:underline">
                <Compass className="size-4" aria-hidden /> Fazer o tour
              </button>
              <Link to="/ajuda" className="inline-flex h-8 items-center gap-1.5 text-[13px] font-[540] text-accent hover:underline">
                <BookOpen className="size-4" aria-hidden /> Tutorial completo
              </Link>
            </span>
            {ready ? (
              <Button size="sm" onClick={close} loading={closing}>
                Fechar guia
              </Button>
            ) : (
              <Button variant="ghost" size="sm" onClick={close} loading={closing}>
                {!closing && <X className="size-3.5" aria-hidden />} Não mostrar mais
              </Button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
