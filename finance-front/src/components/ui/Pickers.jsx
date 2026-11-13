import { Check } from "lucide-react";
import { cn } from "@/lib/cn";
import { ICONS, SWATCHES } from "@/lib/icons";

/** Radio group of color swatches. */
export function ColorPicker({ value, onChange, label = "Cor" }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {SWATCHES.map((color) => {
        const selected = value?.toLowerCase() === color;
        return (
          <button
            key={color}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={color}
            onClick={() => onChange(color)}
            className={cn(
              "grid size-7 place-items-center rounded-full ring-offset-2 ring-offset-surface transition-transform duration-150 hover:scale-110",
              selected && "ring-2 ring-fg",
            )}
            style={{ backgroundColor: color }}
          >
            {selected && <Check className="size-3.5 text-white" aria-hidden />}
          </button>
        );
      })}
    </div>
  );
}

/** Radio group of icons, tinted with the chosen color. */
export function IconPicker({ value, onChange, color, options = Object.keys(ICONS), label = "Ícone" }) {
  return (
    <div role="radiogroup" aria-label={label} className="grid grid-cols-8 gap-1.5 sm:grid-cols-10">
      {options.map((name) => {
        const Icon = ICONS[name];
        const selected = value === name;
        return (
          <button
            key={name}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={name}
            title={name}
            onClick={() => onChange(name)}
            className={cn(
              "grid aspect-square place-items-center rounded-xs border transition-colors duration-150",
              selected ? "border-accent bg-accent-soft" : "border-line hover:border-line-strong hover:bg-surface-hover",
            )}
          >
            <Icon className="size-4" style={{ color: selected ? color : undefined }} aria-hidden />
          </button>
        );
      })}
    </div>
  );
}

/** Colored icon chip used in lists. */
export function IconBadge({ icon: Icon, color, size = "md" }) {
  return (
    <span
      className={cn("grid shrink-0 place-items-center rounded-xs", size === "sm" ? "size-7" : "size-9")}
      style={{ backgroundColor: `${color}1f`, color }}
      aria-hidden
    >
      <Icon className={size === "sm" ? "size-3.5" : "size-4"} />
    </span>
  );
}
