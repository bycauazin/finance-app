import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/cn";
import { ItemChip, ItemIcon } from "./ItemIcon";

function Chip({ category, label, on, onPick }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      onClick={() => onPick(category)}
      className={cn(
        "inline-flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-[13px] transition-colors",
        on ? "border-accent bg-accent-soft font-[600] text-ink" : "border-rule-strong text-muted hover:border-accent hover:text-ink",
      )}
    >
      <ItemIcon name={category.icon} className="size-3.5 shrink-0" style={{ color: category.color }} aria-hidden />
      {label ?? category.name}
    </button>
  );
}

/**
 * Category of a line: what it is, used by the reports. Groups with
 * subcategories (Alimentação → Mercado, Lanches e delivery) come first, then
 * the single categories. Shows the chosen one (or a "choose" button); opens
 * the list to change — the list scrolls inside a limited box, so the form
 * stays short on a phone.
 * @param {{ categories: object[], value: string | null, onChange: (c: object | null) => void, suggested?: boolean, error?: string }} props
 *   categories: flat list with parentId (lib/categories flattenCategories)
 */
export function CategoryPicker({ categories, value, onChange, suggested = false, error }) {
  const selected = categories.find((c) => c.id === value) ?? null;
  const parentOf = (c) => (c?.parentId ? categories.find((p) => p.id === c.parentId) : null);
  const [open, setOpen] = useState(false);
  const expanded = open;

  const roots = categories.filter((c) => !c.parentId);
  const childrenOf = (root) => categories.filter((c) => c.parentId === root.id);
  const groups = roots.filter((r) => childrenOf(r).length > 0);
  const singles = roots.filter((r) => childrenOf(r).length === 0);
  const pick = (c) => {
    onChange(c);
    setOpen(false);
  };

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[13px] font-[560]">Categoria</span>
        {(selected || open) && (
          <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={expanded} className="inline-flex items-center gap-1 text-[12.5px] text-accent hover:underline">
            {expanded ? "fechar" : "trocar"}
            <ChevronDown className={cn("size-3.5 transition-transform", expanded && "rotate-180")} aria-hidden />
          </button>
        )}
      </div>

      {!selected && !expanded && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex items-center justify-between gap-2.5 rounded-[10px] border border-dashed border-rule-strong px-3 py-2 text-left text-[14px] text-muted hover:border-accent hover:text-ink"
        >
          Escolher categoria
          <ChevronDown className="size-4 shrink-0" aria-hidden />
        </button>
      )}

      {selected && !expanded && (
        <button type="button" onClick={() => setOpen(true)} className="flex items-center gap-2.5 rounded-[10px] border border-rule bg-paper px-3 py-2 text-left hover:border-accent">
          <ItemChip name={selected.icon} color={selected.color} size="sm" />
          <span className="min-w-0 flex-1 truncate text-[14px] font-[540]">
            {selected.name}
            {parentOf(selected) && <span className="font-[450] text-muted"> · {parentOf(selected).name}</span>}
          </span>
          {suggested && <span className="shrink-0 rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-[560] text-accent">sugerida</span>}
        </button>
      )}

      {expanded && (
        <div role="radiogroup" aria-label="Categoria" className="flex max-h-[38dvh] flex-col gap-2.5 overflow-y-auto overscroll-contain rounded-[12px] border border-rule bg-sunk/40 p-2.5 animate-[fade-up_160ms_ease-out] sm:max-h-none">
          {groups.map((root) => (
            <div key={root.id}>
              <p className="mb-1 text-[11.5px] font-[560] text-faint">{root.name}</p>
              <div className="flex flex-wrap gap-1.5">
                {childrenOf(root).map((c) => (
                  <Chip key={c.id} category={c} on={c.id === value} onPick={pick} />
                ))}
                <Chip category={root} label={`${root.name} (outros)`} on={root.id === value} onPick={pick} />
              </div>
            </div>
          ))}
          {singles.length > 0 && (
            <div>
              {groups.length > 0 && <p className="mb-1 text-[11.5px] font-[560] text-faint">Outras categorias</p>}
              <div className="flex flex-wrap gap-1.5">
                {singles.map((c) => (
                  <Chip key={c.id} category={c} on={c.id === value} onPick={pick} />
                ))}
                {value && (
                  <button type="button" onClick={() => pick(null)} className="inline-flex h-8 items-center rounded-full border border-dashed border-rule-strong px-2.5 text-[13px] text-faint hover:text-ink">
                    sem categoria
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
      {error && <p className="text-[13px] text-late">{error}</p>}
    </div>
  );
}
