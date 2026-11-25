import { ArrowDown, ArrowUp, Check, ChevronRight, Heart, Pencil, Plus, Receipt, RotateCcw, Trash2, Trophy, X } from "lucide-react";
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
const STATUSES = { all: "Todos", pending: "Para comprar", bought: "Conquistas" };
const GREEN_CHECK = "border-paid/35 bg-paid-soft text-paid hover:bg-paid/15";
const PAYMENT_METHODS = { DEBIT: "Pix / Débito", CREDIT: "Crédito" };
/** Value filter direction: the user types an amount and picks whether to see wishes up to it or from it upwards. */
const PRICE_DIRS = {
  upTo: { label: "Até", icon: ArrowDown, title: "Itens até esse valor" },
  over: { label: "A partir de", icon: ArrowUp, title: "Itens a partir desse valor" },
};

/** The value a wish is filtered by: what was paid when there is one, otherwise the estimate. */
function wishValue(item) {
  return item.purchasedOn && item.actualCents !== null ? item.actualCents : item.estimatedCents;
}

/** Sum of the shown items (paid or estimated), next to each section's count; nothing when no item has a value. */
function SectionTotal({ items }) {
  const total = items.reduce((sum, item) => sum + (wishValue(item) ?? 0), 0);
  if (!total) return null;
  return <> · <span className="num">{formatBRL(total)}</span></>;
}

function matchesPrice(item, filters) {
  if (!filters.priceCents) return true;
  const value = wishValue(item);
  if (value === null || value === undefined) return false;
  return filters.priceDir === "over" ? value >= filters.priceCents : value <= filters.priceCents;
}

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

/** Plain-text version of <Difference>, for tooltips. */
function differenceText(cents) {
  if (cents === null || cents === undefined) return null;
  if (cents === 0) return "igual ao estimado";
  return `${formatBRL(Math.abs(cents))} ${cents < 0 ? "a menos" : "a mais"} que o estimado`;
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

const PRIORITY_DOTS = { HIGH: "bg-late", MEDIUM: "bg-accent", LOW: "bg-faint" };

/** One line per wish: icon, name, priority dot, value and the actions as icons (details go in the tooltip). */
function WishRow({ item, category, onEdit, onRemove, onCheck, onReopen, onExpense, busy }) {
  const bought = Boolean(item.purchasedOn);
  const canReopen = bought && item.actualCents === null;
  const value = bought && item.actualCents !== null ? item.actualCents : item.estimatedCents;
  const details = [
    category?.name ?? "Sem categoria",
    `prioridade ${PRIORITIES[item.priority].toLowerCase()}`,
    !bought && item.addedOn ? waitedLabel(item.addedOn) : null,
    bought && item.actualCents !== null ? `pago no ${PAYMENT_METHODS[item.paymentMethod]}` : null,
    bought && item.actualCents === null ? "comprado sem registrar saída" : null,
  ].filter(Boolean).join(" · ");

  return (
    <li className="flex items-center gap-2.5 py-1.5 pl-1">
      {bought ? (
        <span className="grid size-7 shrink-0 place-items-center rounded-xs bg-paid-soft text-paid" aria-hidden><Trophy className="size-3.5" /></span>
      ) : (
        <IconBadge icon={iconFor(category?.icon ?? "tag")} color={category?.color ?? "#8a93a6"} size="sm" />
      )}
      <p className="flex min-w-0 flex-1 items-center gap-2" title={details}>
        <span className="truncate text-[14px] font-[580] text-ink">{item.name}</span>
        {!bought && (
          <span className={cn("size-2 shrink-0 rounded-full", PRIORITY_DOTS[item.priority])} title={`Prioridade ${PRIORITIES[item.priority].toLowerCase()}`}>
            <span className="sr-only">Prioridade {PRIORITIES[item.priority].toLowerCase()}</span>
          </span>
        )}
        <span className="sr-only">{details}</span>
      </p>
      {value !== null && value !== undefined && (
        <span
          className={cn("num shrink-0 text-[13px] font-[600]", bought ? "text-paid" : "text-muted")}
          title={bought ? differenceText(item.differenceCents) ?? undefined : "Valor estimado"}
        >
          {formatBRL(value)}
        </span>
      )}
      <div className="flex shrink-0">
        {!bought && (
          <Button variant="ghost" size="icon-sm" className="text-paid hover:bg-paid-soft hover:text-paid" onClick={onCheck} disabled={busy} title="Marcar como comprado" aria-label={`Marcar ${item.name} como comprado`}>
            <Check className="size-4" aria-hidden />
          </Button>
        )}
        {canReopen && (
          <>
            <Button variant="ghost" size="icon-sm" onClick={onExpense} disabled={busy} title="Registrar saída" aria-label={`Registrar saída de ${item.name}`}>
              <Receipt className="size-4" aria-hidden />
            </Button>
            <Button variant="ghost" size="icon-sm" onClick={onReopen} disabled={busy} title="Voltar para a lista" aria-label={`Voltar ${item.name} para a lista`}>
              <RotateCcw className="size-4" aria-hidden />
            </Button>
          </>
        )}
        <Button variant="ghost" size="icon-sm" onClick={onEdit} disabled={busy} title="Editar" aria-label={`Editar ${item.name}`}>
          <Pencil className="size-4" aria-hidden />
        </Button>
        <Button variant="danger-ghost" size="icon-sm" onClick={onRemove} disabled={busy} title="Excluir" aria-label={`Excluir ${item.name}`}>
          <Trash2 className="size-4" aria-hidden />
        </Button>
      </div>
    </li>
  );
}

function WishFilters({ filters, setFilters, categories }) {
  const change = (key, value) => setFilters({ ...filters, [key]: value });
  // `cn` does not merge classes, so `!` beats the w-full/h-10/px-3 that Select brings.
  const small = "w-auto! h-8! text-[13px]! pl-2.5! pr-8!";
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div role="group" aria-label="Status" className="flex rounded-md bg-sunk p-0.5">
        {Object.entries(STATUSES).map(([value, label]) => (
          <button key={value} type="button" aria-pressed={filters.status === value} onClick={() => change("status", value)}
            className={cn("rounded-sm px-2.5 py-1 text-[12.5px] font-[560]", filters.status === value ? "bg-paper text-ink shadow-sm" : "text-muted hover:text-ink")}>
            {label}
          </button>
        ))}
      </div>
      <Select aria-label="Prioridade" className={small} value={filters.priority} onChange={(e) => change("priority", e.target.value)}>
        <option value="">Prioridade</option>
        {Object.entries(PRIORITIES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </Select>
      <Select aria-label="Categoria" className={cn(small, "max-w-40")} value={filters.categoryId} onChange={(e) => change("categoryId", e.target.value)}>
        <option value="">Categoria</option>
        <option value="none">Sem categoria</option>
        {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
      </Select>
      <div className="flex items-center gap-1">
        <div role="group" aria-label="Até ou a partir do valor" className="flex rounded-md bg-sunk p-0.5">
          {Object.entries(PRICE_DIRS).map(([value, { label, icon: Icon, title }]) => (
            <button key={value} type="button" aria-pressed={filters.priceDir === value} onClick={() => change("priceDir", value)} title={title}
              className={cn("flex items-center gap-1 rounded-sm px-2 py-1 text-[12.5px] font-[560]", filters.priceDir === value ? "bg-paper text-ink shadow-sm" : "text-muted hover:text-ink")}>
              <Icon className="size-3.5" aria-hidden /> {label}
            </button>
          ))}
        </div>
        <MoneyInput aria-label="Valor do filtro" className="w-28 [&_input]:h-8 [&_input]:text-[13px]" value={filters.priceCents} onChange={(cents) => change("priceCents", cents)} />
        {filters.priceCents > 0 && (
          <Button variant="ghost" size="icon-sm" onClick={() => change("priceCents", 0)} title="Limpar valor" aria-label="Limpar filtro de valor">
            <X className="size-4" aria-hidden />
          </Button>
        )}
      </div>
    </div>
  );
}

export function WishList({ accounts, cards, onExpenseSaved }) {
  const { data, meta, error, loading, reload } = useApi("/wishes");
  const { data: categoryTree, error: categoryError, reload: reloadCategories } = useApi("/categories", { kind: "WISH", includeArchived: true });
  const categories = (categoryTree ?? []).flatMap((category) => [category, ...category.children]);
  const categoriesById = new Map(categories.map((category) => [category.id, category]));
  const [filters, setFilters] = useState({ status: "all", priority: "", categoryId: "", priceDir: "upTo", priceCents: 0 });
  const [view, setView] = useState(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const totals = meta?.totals;
  const visible = (data ?? []).filter((item) =>
    (!filters.priority || item.priority === filters.priority)
    && (!filters.categoryId || (item.categoryId ?? "none") === filters.categoryId)
    && matchesPrice(item, filters));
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
            <div className="grid gap-4">
              <WishFilters filters={filters} setFilters={setFilters} categories={filteredCategories} />
              {pending.length > 0 && (
                <section>
                  <h3 className="mb-1 text-sm font-[650]">Para comprar <span className="ml-1 text-muted">· {pending.length}<SectionTotal items={pending} /></span></h3>
                  <ul className="divide-y divide-rule">{pending.map(renderRow)}</ul>
                </section>
              )}
              {bought.length > 0 && (
                <section>
                  <h3 className="mb-1 flex flex-wrap items-center gap-2 text-sm font-[650]">
                    <Trophy className="size-4 text-paid" aria-hidden /> Conquistas <span className="text-muted">· {bought.length}<SectionTotal items={bought} /></span>
                    {totals?.boughtDifferenceCents !== null && totals?.boughtDifferenceCents !== undefined && (
                      <Difference cents={totals.boughtDifferenceCents} className="ml-auto text-[12px]" />
                    )}
                  </h3>
                  <ul className="divide-y divide-rule">{bought.map(renderRow)}</ul>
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
