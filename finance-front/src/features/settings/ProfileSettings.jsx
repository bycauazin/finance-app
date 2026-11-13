import { zodResolver } from "@hookform/resolvers/zod";
import { Monitor, Moon, Sun } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { useAuth } from "@/auth/AuthProvider";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import { Card, CardHeader } from "@/components/ui/Layout";
import { useToast } from "@/components/ui/Toast";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { handleFormError } from "@/lib/form-errors";
import { useTheme } from "@/lib/theme";

const profileSchema = z.object({ name: z.string().trim().min(1, "Informe seu nome.").max(80) });

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, "Informe a senha atual."),
    newPassword: z.string().min(10, "A senha precisa ter pelo menos 10 caracteres.").max(128),
    confirmPassword: z.string(),
  })
  .refine((d) => d.newPassword === d.confirmPassword, { path: ["confirmPassword"], message: "As senhas não conferem." });

function ProfileCard() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm({ resolver: zodResolver(profileSchema), values: { name: user?.name ?? "" } });

  async function onSubmit(values) {
    try {
      const res = await api("/me", { method: "PATCH", body: values });
      setUser(res.data.user);
      reset({ name: res.data.user.name });
      toast.success("Perfil atualizado.");
    } catch (error) {
      handleFormError(error, setError, toast);
    }
  }

  return (
    <Card>
      <CardHeader title="Perfil" description="Como você aparece no Finance." />
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-5 p-5 sm:grid-cols-2">
        <Field label="Nome" error={errors.name?.message}>
          {(a11y) => <Input {...a11y} autoComplete="name" {...register("name")} />}
        </Field>
        <Field label="E-mail" hint="O e-mail de acesso não pode ser alterado por aqui.">
          {(a11y) => <Input {...a11y} value={user?.email ?? ""} disabled readOnly />}
        </Field>
        <div className="sm:col-span-2">
          <Button type="submit" loading={isSubmitting} disabled={!isDirty}>
            Salvar perfil
          </Button>
        </div>
      </form>
    </Card>
  );
}

function PasswordCard() {
  const toast = useToast();
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(passwordSchema), defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" } });

  async function onSubmit({ currentPassword, newPassword }) {
    try {
      const res = await api("/me/password", { method: "PUT", body: { currentPassword, newPassword } });
      reset();
      const others = res.data.otherSessionsSignedOut;
      toast.success(others > 0 ? `Senha alterada. ${others} outra(s) sessão(ões) encerrada(s).` : "Senha alterada.");
    } catch (error) {
      handleFormError(error, setError, toast);
    }
  }

  return (
    <Card>
      <CardHeader title="Senha" description="Ao trocar a senha, todos os outros dispositivos são desconectados." />
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-5 p-5 sm:grid-cols-3">
        <Field label="Senha atual" error={errors.currentPassword?.message}>
          {(a11y) => <Input {...a11y} type="password" autoComplete="current-password" {...register("currentPassword")} />}
        </Field>
        <Field label="Nova senha" error={errors.newPassword?.message} hint="Mínimo de 10 caracteres.">
          {(a11y) => <Input {...a11y} type="password" autoComplete="new-password" {...register("newPassword")} />}
        </Field>
        <Field label="Confirmar nova senha" error={errors.confirmPassword?.message}>
          {(a11y) => <Input {...a11y} type="password" autoComplete="new-password" {...register("confirmPassword")} />}
        </Field>
        <div className="sm:col-span-3">
          <Button type="submit" loading={isSubmitting}>
            Alterar senha
          </Button>
        </div>
      </form>
    </Card>
  );
}

const THEMES = [
  { value: "system", label: "Sistema", icon: Monitor },
  { value: "light", label: "Claro", icon: Sun },
  { value: "dark", label: "Escuro", icon: Moon },
];

function AppearanceCard() {
  const { preference, setPreference } = useTheme();
  return (
    <Card>
      <CardHeader title="Aparência" description="O tema fica salvo neste navegador." />
      <div role="radiogroup" aria-label="Tema" className="grid grid-cols-3 gap-2 p-5 sm:max-w-md">
        {THEMES.map((t) => (
          <button
            key={t.value}
            type="button"
            role="radio"
            aria-checked={preference === t.value}
            onClick={() => setPreference(t.value)}
            className={cn(
              "flex flex-col items-center gap-2 border px-3 py-4 text-sm transition-colors",
              preference === t.value ? "border-accent bg-accent-soft text-fg" : "border-line text-muted hover:border-line-strong hover:text-fg",
            )}
          >
            <t.icon className="size-5" aria-hidden />
            {t.label}
          </button>
        ))}
      </div>
    </Card>
  );
}

export function ProfileSettings() {
  return (
    <div className="flex flex-col gap-6">
      <ProfileCard />
      <PasswordCard />
      <AppearanceCard />
    </div>
  );
}
