import { History, Undo2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { PageHeader } from "@/components/ui/Layout";
import { ErrorState, Skeleton } from "@/components/ui/States";
import { useToast } from "@/components/ui/Toast";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { announceDataChanged } from "@/lib/history";
import { useApi } from "@/lib/use-api";

const DAY = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "long", day: "2-digit", month: "long" });
const TIME = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });

/**
 * Configurações → Histórico: the latest actions on money data, in words.
 * "Desfazer" puts back what that action changed (values, payments, balances).
 * "Desfazer tudo a partir daqui" undoes it and every later one, newest first.
 * When a later action changed the same thing, the API refuses and says which.
 */
export function HistorySettings() {
  const toast = useToast();
  const { data, error, loading, reload } = useApi("/history");
  const [confirm, setConfirm] = useState(null); // { action, fromHere }
  const [busy, setBusy] = useState(false);

  const actions = data ?? [];
  const activeFrom = (action) => actions.filter((a) => !a.undoneAt && a.createdAt >= action.createdAt);

  async function run() {
    const { action, fromHere } = confirm;
    setBusy(true);
    try {
      const res = await api(`/history/${action.id}/${fromHere ? "undo-from" : "undo"}`, { method: "POST" });
      const n = res.data.undone.length;
      toast.success(n > 1 ? `${n} ações desfeitas.` : "Desfeito. Tudo voltou como estava antes.");
      announceDataChanged();
      setConfirm(null);
      reload();
    } catch (err) {
      toast.error(err.message);
      setConfirm(null);
    } finally {
      setBusy(false);
    }
  }

  // Group by day, newest first.
  const days = [];
  for (const a of actions) {
    const day = DAY.format(new Date(a.createdAt));
    if (days.at(-1)?.day !== day) days.push({ day, items: [] });
    days.at(-1).items.push(a);
  }

  const pending = confirm ? (confirm.fromHere ? activeFrom(confirm.action) : [confirm.action]) : [];

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Histórico"
        description="Tudo o que você lançou, pagou, editou ou excluiu. Errou algo? Desfaça: valores, pagamentos e saldos voltam como estavam."
      />

      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : loading && !data ? (
        <Skeleton className="h-64" />
      ) : actions.length === 0 ? (
        <section className="sheet flex items-center gap-3 px-5 py-6 text-[14px] text-muted">
          <History className="size-5 text-accent" aria-hidden /> Nada por aqui ainda. As próximas ações vão aparecer nesta lista.
        </section>
      ) : (
        days.map(({ day, items }) => (
          <section key={day} className="sheet overflow-hidden">
            <p className="border-b border-rule bg-sunk/50 px-4 py-2 text-[12.5px] font-[580] text-muted first-letter:uppercase md:px-5">{day}</p>
            <ul className="divide-y divide-rule">
              {items.map((a) => {
                const undone = Boolean(a.undoneAt);
                const later = activeFrom(a).length;
                return (
                  <li key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 md:px-5">
                    <span className="num w-11 shrink-0 text-[12.5px] text-faint">{TIME.format(new Date(a.createdAt))}</span>
                    <span className={cn("min-w-0 flex-1 text-[14px]", undone && "text-faint line-through")}>{a.summary}</span>
                    {undone ? (
                      <span className="rounded-full bg-sunk px-2.5 py-0.5 text-[12px] text-muted">desfeito</span>
                    ) : (
                      <span className="flex shrink-0 items-center gap-1.5">
                        {later > 1 && (
                          <button
                            type="button"
                            onClick={() => setConfirm({ action: a, fromHere: true })}
                            className="rounded-full px-2.5 py-1 text-[12.5px] text-muted transition-colors hover:bg-sunk hover:text-ink"
                          >
                            tudo a partir daqui ({later})
                          </button>
                        )}
                        <Button variant="secondary" size="sm" onClick={() => setConfirm({ action: a, fromHere: false })}>
                          <Undo2 className="size-3.5" aria-hidden /> Desfazer
                        </Button>
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}

      <ConfirmDialog
        open={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        onConfirm={run}
        loading={busy}
        confirmLabel={pending.length > 1 ? `Desfazer ${pending.length}` : "Desfazer"}
        title={pending.length > 1 ? `Desfazer ${pending.length} ações?` : "Desfazer esta ação?"}
        description={
          pending.length > 1
            ? `Volta tudo para antes de “${confirm?.action.summary}”, da mais nova para a mais antiga: ${pending.map((p) => `“${p.summary}”`).join(", ")}.`
            : `“${confirm?.action.summary}” volta a ser como era antes, inclusive os saldos.`
        }
      />
    </div>
  );
}
