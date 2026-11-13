import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, ArrowRight } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Navigate, useLocation, useNavigate } from "react-router";
import { z } from "zod";
import { useAuth } from "@/auth/AuthProvider";
import { Brand } from "@/components/layout/Brand";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import { Stamp } from "@/features/month/SheetBits";
import { useTheme } from "@/lib/theme";

const YEAR = new Date().getFullYear();

const schema = z.object({
  email: z.string().trim().min(1, "Informe o e-mail.").pipe(z.email("E-mail inválido.")),
  password: z.string().min(1, "Informe a senha."),
});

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

export function LoginPage() {
  useTheme();
  const { status, login, sessionExpired } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [formError, setFormError] = useState(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema), defaultValues: { email: "", password: "" } });

  if (status === "authenticated") return <Navigate to={location.state?.from ?? "/mes"} replace />;

  async function onSubmit({ email, password }) {
    setFormError(null);
    try {
      await login(email, password);
      navigate(location.state?.from ?? "/mes", { replace: true });
    } catch (error) {
      setFormError(error.message);
    }
  }

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.15fr_1fr]">
      <section className="relative hidden flex-col justify-between overflow-hidden border-r border-rule p-12 lg:flex">
        <Brand />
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
          <Brand className="lg:invisible" />
          <ThemeToggle />
        </div>

        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-12 animate-[fade-up_420ms_cubic-bezier(.2,.8,.2,1)]">
          <p className="label mb-3">acesso privado</p>
          <h2 className="display text-[28px]">Entrar</h2>
          <p className="mt-2 text-sm text-muted">Use o e-mail e a senha da sua conta Finance.</p>

          {sessionExpired && !formError && (
            <p role="status" className="mt-6 flex items-start gap-2 rounded-md bg-warn-soft px-3 py-2.5 text-sm text-warn">
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
              Sua sessão expirou. Entre novamente para continuar.
            </p>
          )}
          {formError && (
            <p role="alert" className="mt-6 flex items-start gap-2 rounded-md bg-late-soft px-3 py-2.5 text-sm text-late">
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
              {formError}
            </p>
          )}

          <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-8 flex flex-col gap-5">
            <Field label="E-mail" error={errors.email?.message}>
              {(a11y) => <Input {...a11y} type="email" autoComplete="username" autoFocus {...register("email")} />}
            </Field>
            <Field label="Senha" error={errors.password?.message}>
              {(a11y) => <Input {...a11y} type="password" autoComplete="current-password" {...register("password")} />}
            </Field>
            <Button type="submit" size="lg" loading={isSubmitting} className="group mt-2 justify-between">
              Entrar
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden />
            </Button>
          </form>

          <p className="mt-8 text-[13px] text-faint">Não há cadastro público. A recuperação de senha por e-mail será habilitada quando um serviço de envio for configurado.</p>
        </div>
      </section>
    </div>
  );
}
