import { Archive, ArchiveRestore, CornerDownRight, Pencil, Plus, Tags, Trash2 } from "lucide-react";
import { useState } from "react";
import { useSearchParams } from "react-router";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { Badge, Card } from "@/components/ui/Layout";
import { IconBadge } from "@/components/ui/Pickers";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/States";
import { Switch } from "@/components/ui/Switch";
import { useToast } from "@/components/ui/Toast";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { iconFor } from "@/lib/icons";
import { useApi } from "@/lib/use-api";
import { CategoryFormDialog } from "./CategoryFormDialog";

const KINDS = [
  { value: "EXPENSE", label: "Despesas" },
  { value: "INCOME", label: "Receitas" },
  { value: "WISH", label: "Desejos" },
];

function CategoryActions({ category, isChild, onAddChild, onEdit, onArchive, onDelete }) {
  return (
    <div className="flex shrink-0 items-center gap-0.5">
      {!isChild && !category.isArchived && (
        <Button variant="ghost" size="icon-sm" onClick={onAddChild} aria-label={`Adicionar subcategoria em ${category.name}`} title="Adicionar subcategoria">
          <Plus className="size-4" />
        </Button>
      )}
      <Button variant="ghost" size="icon-sm" onClick={onEdit} aria-label={`Editar ${category.name}`} title="Editar">
        <Pencil className="size-4" />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        onClick={onArchive}
        aria-label={category.isArchived ? `Reativar ${category.name}` : `Arquivar ${category.name}`}
        title={category.isArchived ? "Reativar" : "Arquivar"}
      >
        {category.isArchived ? <ArchiveRestore className="size-4" /> : <Archive className="size-4" />}
      </Button>
      <Button variant="danger-ghost" size="icon-sm" onClick={onDelete} aria-label={`Excluir ${category.name}`} title="Excluir">
        <Trash2 className="size-4" />
      </Button>
    </div>
  );
}

export function CategoriesSettings() {
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const kind = params.get("tipo") === "desejos" ? "WISH" : params.get("tipo") === "receitas" ? "INCOME" : "EXPENSE";
  function selectKind(value) {
    const next = new URLSearchParams(params);
    if (value === "EXPENSE") next.delete("tipo");
    else next.set("tipo", value === "WISH" ? "desejos" : "receitas");
    setParams(next, { replace: true });
  }
  const [showArchived, setShowArchived] = useState(false);
  const { data: categories, error, loading, reload } = useApi("/categories", { kind, includeArchived: showArchived });
  const [form, setForm] = useState({ open: false, parent: null, category: null });
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  async function toggleArchive(category) {
    try {
      await api(`/categories/${category.id}`, { method: "PATCH", body: { isArchived: !category.isArchived } });
      toast.success(category.isArchived ? "Categoria reativada." : "Categoria arquivada.");
      reload();
    } catch (e) {
      toast.error(e.message);
    }
  }

  async function confirmDelete() {
    setDeleting(true);
    try {
      await api(`/categories/${toDelete.id}`, { method: "DELETE" });
      toast.success("Categoria excluída.");
      setToDelete(null);
      reload();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setDeleting(false);
    }
  }

  function row(category, isChild) {
    return (
      <div className={cn("flex items-center gap-3 py-3 pr-3", isChild ? "pl-12" : "pl-5", category.isArchived && "opacity-55")}>
        {isChild && <CornerDownRight className="size-4 shrink-0 text-subtle" aria-hidden />}
        <IconBadge icon={iconFor(category.icon)} color={category.color} size={isChild ? "sm" : "md"} />
        <p className="min-w-0 flex-1 truncate text-sm font-[540]">{category.name}</p>
        {category.isArchived && <Badge>Arquivada</Badge>}
        <CategoryActions
          category={category}
          isChild={isChild}
          onAddChild={() => setForm({ open: true, parent: category, category: null })}
          onEdit={() => setForm({ open: true, parent: null, category })}
          onArchive={() => toggleArchive(category)}
          onDelete={() => setToDelete(category)}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Tipo de categoria" className="inline-flex border border-line">
          {KINDS.map((k) => (
            <button
              key={k.value}
              role="tab"
              type="button"
              aria-selected={kind === k.value}
              onClick={() => selectKind(k.value)}
              className={cn("px-4 py-2 text-sm transition-colors", kind === k.value ? "bg-accent-soft text-fg" : "text-muted hover:text-fg")}
            >
              {k.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-4">
          <label className="flex items-center gap-2.5 text-sm text-muted">
            Arquivadas
            <Switch checked={showArchived} onChange={setShowArchived} label="Mostrar categorias arquivadas" />
          </label>
          <Button onClick={() => setForm({ open: true, parent: null, category: null })}>
            <Plus className="size-4" aria-hidden /> Nova categoria
          </Button>
        </div>
      </div>

      <p className="text-[13px] text-subtle">
        {kind === "WISH"
          ? "Use estas categorias para organizar a Lista de desejos. Ao arquivar uma, ela continua nos desejos que já a usam."
          : "Categorias em uso não podem ser excluídas — arquive-as para escondê-las de novos lançamentos sem alterar o histórico."}
      </p>

      <Card>
        {error ? (
          <ErrorState error={error} onRetry={reload} className="m-5" />
        ) : loading && !categories ? (
          <div className="flex flex-col gap-3 p-5">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-10" />
            ))}
          </div>
        ) : categories.length === 0 ? (
          <EmptyState className="m-5" icon={Tags} title="Nenhuma categoria" description="Crie categorias para organizar seus lançamentos." />
        ) : (
          <ul className="divide-y divide-line">
            {categories.map((category) => (
              <li key={category.id}>
                {row(category, false)}
                {category.children.length > 0 && (
                  <ul className="border-t border-line/60">
                    {category.children.map((child) => (
                      <li key={child.id}>{row(child, true)}</li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <CategoryFormDialog
        open={form.open}
        kind={kind}
        parent={form.parent}
        category={form.category}
        onClose={() => setForm({ open: false, parent: null, category: null })}
        onSaved={reload}
      />
      <ConfirmDialog
        open={Boolean(toDelete)}
        onClose={() => setToDelete(null)}
        onConfirm={confirmDelete}
        loading={deleting}
        title="Excluir categoria?"
        description={`"${toDelete?.name}" será excluída permanentemente. Se estiver em uso, prefira arquivar.`}
      />
    </div>
  );
}
