import { AlertCircle, ArrowLeft, CircleCheck, MailCheck } from "lucide-react";
import { Link } from "react-router";
import { BrandMark, BrandSignature, BrandWord } from "@/components/layout/Brand";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { cn } from "@/lib/cn";
import { useTheme } from "@/lib/theme";
import { MoneyTrail } from "@/pages/landing/money-motion";
import { NoteField } from "@/pages/landing/NoteField";
import { BrowserFrame, DesktopMonth } from "@/pages/landing/screens";
import "@/pages/landing/landing.css";

const YEAR = new Date().getFullYear();

/**
 * Frame of the signed-out screens (entrar, criar conta, senha, links do
 * e-mail): one centered window over the brand background (navy in the dark theme, creme in the
 * light one): the same faded app screen and floating notes as the landing hero.
 */
export function AuthShell({ eyebrow, title, children }) {
  useTheme();
  return (
    <div className="relative isolate flex min-h-dvh flex-col overflow-hidden bg-bg text-ink">
      <div className="navy-panel !absolute inset-0 -z-10 !rounded-none" aria-hidden>
        <div className="panel-photo">
          <BrowserFrame>
            <DesktopMonth />
          </BrowserFrame>
        </div>
        <NoteField className="panel-net" calm />
        <span className="panel-shade panel-shade-auth" />
      </div>

      <header className="flex items-center justify-between px-5 pt-5 sm:px-8">
        <Link to="/" aria-label="Cacau — início" className="flex items-center gap-2.5 text-[16px] font-[680] tracking-[-0.02em]">
          <BrandMark />
          <BrandWord />
          <BrandSignature className="hidden text-[11px] text-faint sm:inline" />
        </Link>
        <ThemeToggle className="size-10 border-ink/25! text-ink! hover:border-ink!" />
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-[420px] animate-[fade-up_520ms_cubic-bezier(.2,.8,.2,1)]">
          <div data-trail className="rounded-sm border border-rule bg-paper px-6 py-8 text-ink shadow-[var(--shadow-lg)] sm:px-9 sm:py-10">
            <Link to="/" className="group mb-7 inline-flex w-fit items-center gap-1.5 text-[13.5px] font-[540] text-muted transition-colors hover:text-accent">
              <ArrowLeft className="size-4 transition-transform group-hover:-translate-x-0.5" aria-hidden />
              Voltar para o início
            </Link>
            {eyebrow && <p className="label mb-2 font-[600] text-cacau!">{eyebrow}</p>}
            <h1 className="display text-[28px]">{title}</h1>
            {children}
          </div>
          <p className="mt-6 text-center text-[12.5px] text-ink/60">© {YEAR} Cauã · bycauazin</p>
        </div>
      </main>
      {/* the landing cursor (lime dot); notes fall from it only over the sign-in window */}
      <MoneyTrail onlyOver="[data-trail]" solid />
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
