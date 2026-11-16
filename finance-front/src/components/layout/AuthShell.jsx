import { AlertCircle, ArrowLeft, CircleCheck, MailCheck } from "lucide-react";
import { Link } from "react-router";
import { Brand } from "@/components/layout/Brand";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { Stamp } from "@/features/month/SheetBits";
import { cn } from "@/lib/cn";
import { useTheme } from "@/lib/theme";

const YEAR = new Date().getFullYear();

/** A tiny sample sheet on the cover — the app in one glance. */
function CoverSheet() {
  const rows = [
    ["Aluguel", "1.200,00", true],
    ["Internet", "110,00", true],
    ["Psicólogo", "200,00", false],
    ["Faculdade", "170,00", false],
  ];
  return (
    <div className="sheet w-full max-w-sm px-5 py-4">
      <p className="label mb-2">novembro</p>
      <ul className="divide-y divide-rule">
        {rows.map(([name, value, paid]) => (
          <li key={name} className="flex items-center gap-3 py-2">
            <span className={`grid size-[18px] place-items-center rounded-[4px] border-[1.5px] ${paid ? "border-paid bg-paid text-paper" : "border-rule-strong"}`} aria-hidden>
              {paid && (
                <svg viewBox="0 0 16 16" className="size-3">
                  <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              )}
            </span>
            <span className={`flex-1 text-[14px] ${paid ? "text-ink-2" : ""}`}>{name}</span>
            <span className="num text-[14px]">{value}</span>
            <span className="w-14 text-right">{paid ? <Stamp>pago</Stamp> : <span className="text-[11.5px] text-faint tabular-nums">a pagar</span>}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Frame of the signed-out screens (entrar, criar conta, senha, links do
 * e-mail): the cover on large screens, the form column on the right.
 */
export function AuthShell({ eyebrow, title, children }) {
  useTheme();
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.15fr_1fr]">
      <section className="relative hidden flex-col justify-between overflow-hidden border-r border-rule p-12 lg:flex">
        <Link to="/" aria-label="Finance — início">
          <Brand />
        </Link>
        <div className="flex flex-col gap-10">
          <h1 className="display max-w-xl text-[40px] leading-[1.08] sm:text-[46px]">
            Suas contas do mês, <span className="text-accent">sem planilha</span>.
          </h1>
          <CoverSheet />
        </div>
        <p className="label">© {YEAR} Cauã · bycauazin</p>
      </section>

      <section className="flex flex-col px-5 py-6 sm:px-10">
        <div className="flex items-center justify-between">
          <Link to="/" aria-label="Finance — início" className="lg:invisible">
            <Brand />
          </Link>
          <ThemeToggle />
        </div>

        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-12 animate-[fade-up_420ms_cubic-bezier(.2,.8,.2,1)]">
          <Link to="/" className="group mb-8 inline-flex w-fit items-center gap-1.5 text-[13.5px] font-[540] text-muted transition-colors hover:text-accent">
            <ArrowLeft className="size-4 transition-transform group-hover:-translate-x-0.5" aria-hidden />
            Voltar para o início
          </Link>
          {eyebrow && <p className="label mb-3">{eyebrow}</p>}
          <h2 className="display text-[28px]">{title}</h2>
          {children}
        </div>
      </section>
    </div>
  );
}

const NOTICE = {
  error: { icon: AlertCircle, className: "bg-late-soft text-late", role: "alert" },
  warn: { icon: AlertCircle, className: "bg-warn-soft text-warn", role: "status" },
  ok: { icon: CircleCheck, className: "bg-paid-soft text-paid", role: "status" },
  mail: { icon: MailCheck, className: "bg-accent-soft text-accent", role: "status" },
};

/** Message box of the signed-out screens. */
export function AuthNotice({ tone = "error", className, children }) {
  const n = NOTICE[tone];
  return (
    <div role={n.role} className={cn("mt-6 flex items-start gap-2 rounded-md px-3 py-2.5 text-sm", n.className, className)}>
      <n.icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** Small link line under a form ("Já tem conta? Entrar"). */
export function AuthFooter({ children }) {
  return <p className="mt-8 text-[13.5px] text-muted">{children}</p>;
}

export const authLink = "font-[560] text-accent hover:underline";
