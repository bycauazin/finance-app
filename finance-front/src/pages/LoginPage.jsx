import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, Navigate, useLocation, useNavigate } from "react-router";
import { z } from "zod";
import { useAuth } from "@/auth/AuthProvider";
import { AuthFooter, AuthNotice, AuthShell, authLink } from "@/components/layout/AuthShell";
import { Button } from "@/components/ui/Button";
import { Field, Input, PasswordInput } from "@/components/ui/Field";
import { api } from "@/lib/api";
import { useApi } from "@/lib/use-api";

const schema = z.object({
  email: z.string().trim().min(1, "Informe o e-mail.").pipe(z.email("E-mail inválido.")),
  password: z.string().min(1, "Informe a senha."),
});

/** Account not confirmed yet: explain and offer a new link. */
function NotVerified({ email }) {
  const [state, setState] = useState("idle"); // idle | sending | sent | error
  const [error, setError] = useState(null);

  async function resend() {
    setState("sending");
    try {
      await api("/auth/resend-verification", { method: "POST", body: { email } });
      setState("sent");
    } catch (e) {
      setError(e.message);
      setState("error");
    }
  }

  return (
    <AuthNotice tone="warn">
      Confirme seu e-mail para entrar. Procure o link que enviamos para <strong className="font-[600] break-all">{email}</strong>.
      {state === "sent" ? (
        <span className="mt-1.5 block text-paid">Enviamos um novo link. Confira também o spam.</span>
      ) : (
        <button type="button" onClick={resend} disabled={state === "sending"} className="mt-1.5 block font-[600] underline underline-offset-2 disabled:opacity-60">
          {state === "sending" ? "Enviando…" : "Reenviar link"}
        </button>
      )}
      {state === "error" && <span className="mt-1 block text-late">{error}</span>}
    </AuthNotice>
  );
}

export function LoginPage() {
  const { status, login, sessionExpired } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const options = useApi("/auth/options");
  const [formError, setFormError] = useState(null);
  const [unverified, setUnverified] = useState(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema), defaultValues: { email: "", password: "" } });

  if (status === "authenticated") return <Navigate to={location.state?.from ?? "/mes"} replace />;

  async function onSubmit({ email, password }) {
    setFormError(null);
    setUnverified(null);
    try {
      await login(email, password);
      navigate(location.state?.from ?? "/mes", { replace: true });
    } catch (error) {
      if (error.code === "EMAIL_NOT_VERIFIED") setUnverified(email.trim().toLowerCase());
      else setFormError(error.message);
    }
  }

  const notice = location.state?.notice;

  return (
    <AuthShell eyebrow="sua conta" title="Entrar">
      {unverified ? (
        <NotVerified email={unverified} />
      ) : formError ? (
        <AuthNotice>{formError}</AuthNotice>
      ) : notice ? (
        <AuthNotice tone="ok">{notice}</AuthNotice>
      ) : (
        sessionExpired && <AuthNotice tone="warn">Sua sessão expirou. Entre novamente para continuar.</AuthNotice>
      )}

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-8 flex flex-col gap-5">
        <Field label="E-mail" error={errors.email?.message}>
          {(a11y) => <Input {...a11y} type="email" autoComplete="username" autoFocus {...register("email")} />}
        </Field>
        <div className="flex flex-col gap-1.5">
          <Field label="Senha" error={errors.password?.message}>
            {(a11y) => <PasswordInput {...a11y} autoComplete="current-password" {...register("password")} />}
          </Field>
          <Link to="/esqueci-senha" className="self-end text-[13px] font-[540] text-accent hover:underline">
            Esqueci minha senha
          </Link>
        </div>
        <Button type="submit" size="lg" loading={isSubmitting} className="group mt-2 justify-between">
          Entrar
          <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden />
        </Button>
      </form>

      {options.data?.signupEnabled && (
        <AuthFooter>
          Ainda não tem conta?{" "}
          <Link to="/criar-conta" className={authLink}>
            Criar conta
          </Link>
        </AuthFooter>
      )}
    </AuthShell>
  );
}
