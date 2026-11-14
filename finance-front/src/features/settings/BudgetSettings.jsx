import { Check } from "lucide-react";
import { useState } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/Layout";
import { useToast } from "@/components/ui/Toast";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { BUDGET_PRESETS, DEFAULT_BUDGET } from "@/lib/score";

const RESERVE_OPTIONS = [3, 6, 12];

/**
 * Budget goals used by the month score: how much of what comes in may go to
 * needs and lifestyle, how much should be left to save, and the emergency
 * reserve goal. Recommends the 50/30/20 rule; any split summing 100% works.
 */
export function BudgetSettings() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const current = { ...DEFAULT_BUDGET, ...user?.budget };
  const [needs, setNeeds] = useState(current.needsPct);
  const [wants, setWants] = useState(current.wantsPct);
  const [savings, setSavings] = useState(current.savingsPct);
  const [reserve, setReserve] = useState(current.reserveGoalMonths);
  const [saving, setSaving] = useState(false);

  const preset = BUDGET_PRESETS.find((p) => p.needsPct === needs && p.wantsPct === wants && p.savingsPct === savings);
  const [custom, setCustom] = useState(!preset);
  const sum = needs + wants + savings;
  const changed = needs !== current.needsPct || wants !== current.wantsPct || savings !== current.savingsPct || reserve !== current.reserveGoalMonths;

  const choose = (p) => {
    setCustom(false);
    setNeeds(p.needsPct);
    setWants(p.wantsPct);
    setSavings(p.savingsPct);
  };

  async function save() {
    setSaving(true);
    try {
      const res = await api("/me", { method: "PATCH", body: { budget: { needsPct: needs, wantsPct: wants, savingsPct: savings, reserveGoalMonths: reserve } } });
      setUser(res.data.user);
      toast.success("Metas salvas. A nota dos relatórios já usa elas.");
    } catch (e) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  }

  const pctInput = (value, set, label) => (
    <label className="flex flex-col gap-1 text-[13px] font-[560]">
      {label}
      <span className="relative">
        <Input type="number" inputMode="numeric" min={0} max={100} value={value} onChange={(e) => set(Math.max(0, Math.min(100, Number(e.target.value) || 0)))} className="pr-8" />
        <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[13px] text-muted">%</span>
      </span>
    </label>
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Metas" description="Quanto do que entra pode ir para cada coisa. A nota de cada mês, em Relatórios, compara o mês com essas metas." />

      <section className="sheet overflow-hidden">
        <div className="border-b border-rule px-4 py-3">
          <p className="text-[15px] font-[600]">Divisão do que entra</p>
          <p className="text-[12.5px] text-muted">Contas fixas e parcelas · cartão e gastos do dia a dia · o que sobra para guardar</p>
        </div>
        <div className="grid gap-2 p-4 sm:grid-cols-2">
          {BUDGET_PRESETS.map((p) => {
            const active = !custom && preset?.key === p.key;
            return (
              <button
                key={p.key}
                type="button"
                onClick={() => choose(p)}
                className={cn("flex items-center gap-3 rounded-[12px] border px-4 py-3 text-left transition-colors", active ? "border-accent bg-accent-soft" : "border-rule hover:bg-sunk")}
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-[620] tabular-nums">
                    {p.label}
                    {p.key === "50-30-20" && <span className="ml-2 rounded-full bg-paid-soft px-2 py-px text-[11px] font-[600] text-paid">recomendado</span>}
                  </span>
                  <span className="block text-[12.5px] text-muted">{p.hint}</span>
                </span>
                {active && <Check className="size-4 text-accent" aria-hidden />}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setCustom(true)}
            className={cn("flex items-center gap-3 rounded-[12px] border px-4 py-3 text-left transition-colors", custom ? "border-accent bg-accent-soft" : "border-rule hover:bg-sunk")}
          >
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-[620]">Personalizado</span>
              <span className="block text-[12.5px] text-muted">Você escolhe os três números</span>
            </span>
            {custom && <Check className="size-4 text-accent" aria-hidden />}
          </button>
        </div>
        {custom && (
          <div className="grid grid-cols-3 gap-3 border-t border-rule px-4 py-4">
            {pctInput(needs, setNeeds, "Contas fixas")}
            {pctInput(wants, setWants, "Cartão e dia a dia")}
            {pctInput(savings, setSavings, "Guardar")}
            <p className={cn("col-span-3 text-[12.5px]", sum === 100 ? "text-muted" : "font-[600] text-late")}>
              {sum === 100 ? "Soma 100%." : `Soma ${sum}%: precisa dar 100%.`}
            </p>
          </div>
        )}
        <dl className="grid grid-cols-3 border-t border-rule text-center">
          {[
            ["Contas fixas e parcelas", `até ${needs}%`],
            ["Cartão e dia a dia", `até ${wants}%`],
            ["Guardar", `pelo menos ${savings}%`],
          ].map(([term, value]) => (
            <div key={term} className="border-r border-rule px-2 py-3 last:border-r-0">
              <dt className="text-[11.5px] text-muted">{term}</dt>
              <dd className="mt-0.5 text-[15px] font-[620] tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="sheet px-4 py-4">
        <p className="text-[15px] font-[600]">Reserva de emergência</p>
        <p className="text-[12.5px] text-muted">Quantos meses de contas fixas a reserva deve cobrir. O comum é de 3 a 6.</p>
        <div className="mt-3 grid grid-cols-3 gap-1 rounded-[10px] bg-sunk p-1" role="radiogroup" aria-label="Meta da reserva">
          {RESERVE_OPTIONS.map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={reserve === m}
              onClick={() => setReserve(m)}
              className={cn("rounded-[7px] px-3 py-2 text-[13.5px] transition-colors", reserve === m ? "bg-paper font-[580] text-ink shadow-sm" : "text-muted hover:text-ink")}
            >
              {m} meses
            </button>
          ))}
        </div>
      </section>

      <div className="flex justify-end">
        <Button onClick={save} loading={saving} disabled={!changed || sum !== 100}>
          Salvar metas
        </Button>
      </div>
    </div>
  );
}
