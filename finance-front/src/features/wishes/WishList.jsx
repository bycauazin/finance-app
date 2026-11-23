import { Check, ChevronRight, Heart, Pencil, Plus, Receipt, RotateCcw, SlidersHorizontal, Trash2, Trophy } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog, Dialog } from "@/components/ui/Dialog";
import { Field, Input, Select } from "@/components/ui/Field";
import { MoneyInput } from "@/components/ui/MoneyInput";
import { IconBadge } from "@/components/ui/Pickers";
import { useToast } from "@/components/ui/Toast";
import { QuickEntryDialog } from "@/features/quick/QuickEntryDialog";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { iconFor } from "@/lib/icons";
import { formatBRL } from "@/lib/money";
import { useApi } from "@/lib/use-api";

const PRIORITIES = { HIGH: "Alta", MEDIUM: "Média", LOW: "Baixa" };
const PRIORITY_STYLES = { HIGH: "bg-late-soft text-late", MEDIUM: "bg-accent-soft text-accent", LOW: "bg-sunk text-muted" };
const STATUSES = { all: "Todos", pending: "Para comprar", bought: "Conquistas" };
const GREEN_CHECK = "border-paid/35 bg-paid-soft text-paid hover:bg-paid/15";
const PAYMENT_METHODS = { DEBIT: "Pix / Débito", CREDIT: "Crédito" };

function WishForm({ item, categories, onCancel, onSaved }) {
  const [name, setName] = useState(item?.name ?? "");
  const [categoryId, setCategoryId] = useState(item?.categoryId ?? "");
  const [priority, setPriority] = useState(item?.priority ?? "MEDIUM");
  const [estimate, setEstimate] = useState(item?.estimatedCents ?? 0);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const toast = useToast();

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setErrors({});
    try {
      await api(item ? `/wishes/${item.id}` : "/wishes", {
        method: item ? "PATCH" : "POST",
        body: { name, categoryId: categoryId || null, priority, estimatedCents: estimate || null },
      });
      onSaved(item ? "Desejo atualizado." : "Desejo adicionado.");
    } catch (error) {
      setErrors(error.fields ?? {});
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  }

  const close = () => { if (!saving) onCancel(); };
  return (
    <Dialog
      open
      size="sm"
      title={item ? "Editar desejo" : "Novo desejo"}
      onClose={close}
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={saving}>Voltar</Button>
          <Button type="submit" form="wish-form" loading={saving}>Salvar</Button>
        </>
      }
    >
      <form id="wish-form" onSubmit={submit} className="grid gap-4" noValidate>
        <Field label="O que você quer comprar?" error={errors.name}>
          {(props) => <Input {...props} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Ex.: Armário de banheiro com espelho" />}
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Categoria" error={errors.categoryId}>
            {(props) => (
              <Select {...props} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                <option value="">Sem categoria</option>
                {categories.filter((category) => !category.isArchived || category.id === item?.categoryId).map((category) => (
                  <option key={category.id} value={category.id}>{category.name}{category.isArchived ? " (arquivada)" : ""}</option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Prioridade" error={errors.priority}>
            {(props) => (
              <Select {...props} value={priority} onChange={(e) => setPriority(e.target.value)}>
                {Object.entries(PRIORITIES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </Select>
            )}
          </Field>
        </div>
        <Field label="Valor estimado" error={errors.estimatedCents} optional>
          {(props) => <MoneyInput {...props} value={estimate} onChange={setEstimate} />}
        </Field>
      </form>
    </Dialog>
  );
}

/** Whole days since `date` (YYYY-MM-DD), in local time. */
function daysSince(date) {
  const [y, m, d] = date.split("-").map(Number);
  const now = new Date();
  return Math.max(0, Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(y, m - 1, d)) / 86_400_000));
}

/** "adicionado hoje", "há 1 dia", "há 12 dias": how long the wish has waited (a few days of waiting avoids impulse buys). */
function waitedLabel(date) {
  const days = daysSince(date);
  return days === 0 ? "adicionado hoje" : `na lista há ${days} ${days === 1 ? "dia" : "dias"}`;
}

/** "R$ 30,00 a menos que o estimado" (green) or "R$ 30,00 a mais" (red); null when there is nothing to compare. */
function Difference({ cents, className }) {
  if (cents === null || cents === undefined) return null;
  if (cents === 0) return <span className={cn("text-[13px] text-muted", className)}>igual ao estimado</span>;
  return (
    <span className={cn("text-[13px] font-[570]", cents < 0 ? "text-paid" : "text-late", className)}>
      <span className="num">{formatBRL(Math.abs(cents))}</span> {cents < 0 ? "a menos" : "a mais"} que o estimado
    </span>
  );
}

function WishRow({ item, category, onEdit, onRemove, onCheck, onReopen, onExpense, busy }) {
  const bought = Boolean(item.purchasedOn);
  const canReopen = bought && item.actualCents === null;

  return (
    <li className="rounded-xl border border-rule bg-paper-2 px-3.5 pt-3.5 sm:px-4">
      <div className="flex items-start gap-3">
        {bought ? (
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-paid-soft text-paid"><Trophy className="size-4" aria-hidden /></span>
        ) : (
          <IconBadge icon={iconFor(category?.icon ?? "tag")} color={category?.color ?? "#8a93a6"} size="md" />
        )}
        <div className="min-w-0 flex-1">
          <p className="break-words font-[640] leading-snug text-ink">{item.name}</p>
          <p className="mt-0.5 break-words text-[13px] text-muted">
            {category?.name ?? "Sem categoria"}
            {!bought && item.addedOn && <> · {waitedLabel(item.addedOn)}</>}
          </p>
        </div>
        <div className="flex shrink-0">
          {canReopen && (
            <Button variant="ghost" size="icon-sm" onClick={onReopen} disabled={busy} title="Voltar para a lista" aria-label={`Voltar ${item.name} para a lista`}>
              <RotateCcw className="size-4" aria-hidden />
            </Button>
          )}
          <Button variant="ghost" size="icon-sm" onClick={onEdit} disabled={busy} title="Editar" aria-label={`Editar ${item.name}`}>
            <Pencil className="size-4" aria-hidden />
          </Button>
          <Button variant="danger-ghost" size="icon-sm" onClick={onRemove} disabled={busy} title="Excluir" aria-label={`Excluir ${item.name}`}>
            <Trash2 className="size-4" aria-hidden />
          </Button>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2 pb-3">
        <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-[600]", PRIORITY_STYLES[item.priority])}>
          Prioridade {PRIORITIES[item.priority].toLowerCase()}
        </span>
        {item.estimatedCents !== null && (
          <span className="text-[13px] text-muted">Estimativa <span className="num font-[600] text-ink">{formatBRL(item.estimatedCents)}</span></span>
        )}
        {!bought && item.fitsInLeftover === true && (
          <span className="rounded-full bg-paid-soft px-2.5 py-0.5 text-xs font-[600] text-paid">Cabe na sobra do mês</span>
        )}
        {bought && <Difference cents={item.differenceCents} />}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-rule py-2.5">
        {bought ? (
          <p className="flex flex-wrap items-center gap-x-1.5 text-[13px] font-[570] text-paid">
            <Check className="size-4 shrink-0" aria-hidden />
            {item.actualCents !== null
              ? <>Pago <span className="num">{formatBRL(item.actualCents)}</span> · {PAYMENT_METHODS[item.paymentMethod]}</>
              : "Comprado sem registrar saída"}
          </p>
        ) : (
          <Button variant="secondary" size="sm" className={GREEN_CHECK} onClick={onCheck} disabled={busy} aria-label={`Marcar ${item.name} como comprado`}>
            <Check className="size-4" aria-hidden /> Marcar como comprado
          </Button>
        )}
        {canReopen && (
          <Button variant="secondary" size="sm" onClick={onExpense} disabled={busy}>
            <Receipt className="size-4" aria-hidden /> Registrar saída
          </Button>
        )}
      </div>
    </li>
  );
}

/** "Dá para comprar?": the month's leftover against the estimates, in priority order (computed by the API). */
function Affordability({ totals }) {
  if (!totals || totals.leftCents === null || totals.leftCents === undefined || totals.pendingCount === 0) return null;
  const left = totals.leftCents;
  const fit = totals.fitCount ?? 0;
  return (
    <div className={cn("rounded-xl border px-3.5 py-3 text-[13.5px]", left > 0 && fit > 0 ? "border-paid/25 bg-paid-soft" : "border-rule bg-sunk/50")}>
      <p className="font-[620]">
        {left <= 0 ? "Este mês não sobra nada para os desejos" : `Sobra deste mês: ${formatBRL(left)}`}
      </p>
      <p className="mt-0.5 text-muted">
        {left <= 0
          ? "Melhor esperar o próximo mês, ou o salário entrar."
          : fit > 0
            ? `Dá para comprar ${fit} ${fit === 1 ? "desejo" : "desejos"} seguindo a prioridade (marcados abaixo), sem deixar contas para trás.`
            : totals.estimatedCount > 0
              ? "Nenhum desejo com estimativa cabe na sobra ainda."
              : "Coloque um valor estimado nos desejos para saber se cabem."}
      </p>
    </div>
  );
}

function WishFilters({ filters, setFilters, categories }) {
  const filtered = filters.status !== "all" || filters.priority || filters.categoryId;
  const change = (key, value) => setFilters({ ...filters, [key]: value });
  return (
    <div className="grid gap-3 rounded-xl border border-rule bg-sunk/50 p-3 sm:p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-sm font-[620]"><SlidersHorizontal className="size-4 text-muted" aria-hidden /> Filtros</span>
        {filtered && <button type="button" className="text-[13px] font-[600] text-accent hover:underline" onClick={() => setFilters({ status: "all", priority: "", categoryId: "" })}>Limpar filtros</button>}
      </div>
      <div role="group" aria-label="Status" className="grid grid-cols-3 gap-1 rounded-lg bg-sunk p-1">
        {Object.entries(STATUSES).map(([value, label]) => (
          <button key={value} type="button" aria-pressed={filters.status === value} onClick={() => change("status", value)}
            className={cn("rounded-md px-1 py-2 text-[12px] font-[560] sm:text-sm", filters.status === value ? "bg-paper text-ink shadow-sm" : "text-muted hover:text-ink")}>
            {label}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2 sm:gap-3">
        <Field label="Prioridade">
          {(props) => <Select {...props} value={filters.priority} onChange={(e) => change("priority", e.target.value)}>
            <option value="">Todas</option>
            {Object.entries(PRIORITIES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </Select>}
        </Field>
        <Field label="Categoria">
          {(props) => <Select {...props} value={filters.categoryId} onChange={(e) => change("categoryId", e.target.value)}>
            <option value="">Todas</option>
            <option value="none">Sem categoria</option>
            {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
          </Select>}
        </Field>
      </div>
    </div>
  );
}

export function WishList({ accounts, cards, onExpenseSaved }) {
  const { data, meta, error, loading, reload } = useApi("/wishes");
  const { data: categoryTree, error: categoryError, reload: reloadCategories } = useApi("/categories", { kind: "WISH", includeArchived: true });
  const categories = (categoryTree ?? []).flatMap((category) => [category, ...category.children]);
  const categoriesById = new Map(categories.map((category) => [category.id, category]));
  const [filters, setFilters] = useState({ status: "all", priority: "", categoryId: "" });
  const [view, setView] = useState(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const totals = meta?.totals;
  const visible = (data ?? []).filter((item) =>
    (!filters.priority || item.priority === filters.priority)
    && (!filters.categoryId || (item.categoryId ?? "none") === filters.categoryId));
  const pending = filters.status === "bought" ? [] : visible.filter((item) => !item.purchasedOn);
  const bought = filters.status === "pending" ? [] : visible.filter((item) => item.purchasedOn);
  const filteredCategories = categories.filter((category) =>
    !category.isArchived || category.id === filters.categoryId || (data ?? []).some((item) => item.categoryId === category.id));
  const showList = () => setView({ type: "list" });
  const close = () => { if (!busy) showList(); };

  function saved(message) {
    reload();
    toast.success(message);
    showList();
  }

  async function changePurchased(item, purchased) {
    if (busy) return;
    setBusy(true);
    try {
      await api(`/wishes/${item.id}/purchased`, { method: "PATCH", body: { purchased } });
      setFilters((current) => ({ ...current, status: purchased ? "bought" : "pending" }));
      saved(purchased ? "Conquista registrada!" : "Desejo de volta à lista.");
    } catch (error) {
      toast.error(error.message);
      reload();
    } finally {
      setBusy(false);
    }
  }

  async function remove(item) {
    if (busy) return;
    setBusy(true);
    try {
      await api(`/wishes/${item.id}`, { method: "DELETE" });
      saved("Desejo excluído.");
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  }

  function renderRow(item) {
    return (
      <WishRow
        key={item.id}
        item={item}
        category={categoriesById.get(item.categoryId)}
        busy={busy}
        onEdit={() => setView({ type: "form", item })}
        onRemove={() => setView({ type: "remove", item })}
        onCheck={() => setView({ type: "check", item })}
        onReopen={() => changePurchased(item, false)}
        onExpense={() => setView({ type: "expense", item })}
      />
    );
  }

  return (
    <>
      <button type="button" onClick={showList} className="sheet flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-sunk">
        <Heart className="size-5 shrink-0 text-accent" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block text-[14px] font-[620]">Lista de desejos</span>
          {totals && totals.pendingCount > 0 && (
            <span className="block text-[13px] text-muted">
              {totals.pendingCount} {totals.pendingCount === 1 ? "pendente" : "pendentes"}
              {totals.estimatedCount > 0 && <> · <span className="num">{formatBRL(totals.estimatedCents)}</span> {totals.estimatedCount === totals.pendingCount ? "estimados" : "em itens com estimativa"}</>}
              {totals.fitCount > 0 && <> · <span className="font-[600] text-paid">{totals.fitCount} {totals.fitCount === 1 ? "cabe" : "cabem"} na sobra</span></>}
            </span>
          )}
        </span>
        <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
      </button>

      {view?.type === "list" && (
        <Dialog
          open
          title="Lista de desejos"
          onClose={() => { if (!busy) setView(null); }}
          footer={
            <>
              <Link to="/configuracoes/categorias?tipo=desejos" className="flex min-h-10 items-center justify-center rounded-md px-2 text-center text-[13px] font-[570] text-muted hover:text-accent">
                Gerenciar categorias
              </Link>
              <Button onClick={() => setView({ type: "form" })} disabled={busy || !categoryTree}><Plus className="size-4" aria-hidden /> Novo desejo</Button>
            </>
          }
        >
          {error && (
            <div role="alert" className="mb-3 flex items-center gap-2 text-sm text-muted">
              Não foi possível carregar a lista. <Button variant="secondary" size="sm" onClick={reload}>Tentar novamente</Button>
            </div>
          )}
          {loading && !data && <p role="status" className="text-sm text-muted">Carregando desejos…</p>}
          {categoryError && (
            <div role="alert" className="mb-3 flex flex-wrap items-center gap-2 text-sm text-muted">
              Não foi possível carregar as categorias. <Button variant="secondary" size="sm" onClick={reloadCategories}>Recarregar categorias</Button>
            </div>
          )}
          {data && (
            <div className="grid gap-5">
              <Affordability totals={totals} />
              <WishFilters filters={filters} setFilters={setFilters} categories={filteredCategories} />
              {pending.length > 0 && (
                <section>
                  <h3 className="mb-2.5 text-sm font-[650]">Para comprar <span className="ml-1 text-muted">· {pending.length}</span></h3>
                  <ul className="grid gap-2.5">{pending.map(renderRow)}</ul>
                </section>
              )}
              {bought.length > 0 && (
                <section>
                  <h3 className="mb-2.5 flex flex-wrap items-center gap-2 text-sm font-[650]">
                    <Trophy className="size-4 text-paid" aria-hidden /> Conquistas <span className="text-muted">· {bought.length}</span>
                    {totals?.boughtDifferenceCents !== null && totals?.boughtDifferenceCents !== undefined && (
                      <Difference cents={totals.boughtDifferenceCents} className="ml-auto text-[12px]" />
                    )}
                  </h3>
                  <ul className="grid gap-2.5">{bought.map(renderRow)}</ul>
                </section>
              )}
              {pending.length + bought.length === 0 && (
                <p role="status" className="rounded-xl border border-dashed border-rule p-5 text-center text-sm text-muted">
                  {data.length ? "Nenhum desejo com esses filtros." : "Sua lista está vazia. Adicione algo que você quer comprar."}
                </p>
              )}
            </div>
          )}
        </Dialog>
      )}
      {view?.type === "form" && <WishForm item={view.item} categories={categories} onCancel={showList} onSaved={saved} />}
      {view?.type === "check" && (
        <Dialog open size="sm" title="Adicionar às conquistas" onClose={close}>
          <div className="mb-4 flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-paid-soft text-paid"><Trophy className="size-5" aria-hidden /></span>
            <div>
              <p className="break-words font-[620]">{view.item.name}</p>
              <p className="text-sm text-muted">Você também pode lançar o que pagou no Finance.</p>
            </div>
          </div>
          <div className="grid gap-2">
            <Button variant="secondary" className={cn("justify-center", GREEN_CHECK)} loading={busy} onClick={() => changePurchased(view.item, true)}>
              <Check className="size-4" aria-hidden /> Só marcar como comprado
            </Button>
            <Button className="justify-center" disabled={busy} onClick={() => setView({ type: "expense", item: view.item })}>
              <Receipt className="size-4" aria-hidden /> Registrar saída
            </Button>
          </div>
        </Dialog>
      )}
      {view?.type === "remove" && (
        <ConfirmDialog
          open
          title="Excluir desejo?"
          description={view.item.actualCents === null ? view.item.name : "O desejo sai da lista e a saída continua no seu financeiro."}
          loading={busy}
          onClose={close}
          onConfirm={() => remove(view.item)}
        />
      )}
      {view?.type === "expense" && (
        <QuickEntryDialog
          open
          mode="expense"
          wish={view.item}
          accounts={accounts}
          cards={cards}
          onClose={showList}
          onSaved={() => {
            setFilters((current) => ({ ...current, status: "bought" }));
            reload();
            onExpenseSaved();
          }}
        />
      )}
    </>
  );
}
