import { useId } from "react";
import { cn } from "@/lib/cn";

export const controlClass = cn(
  "w-full h-10 rounded-sm border border-rule-strong bg-paper-2 px-3 text-sm text-ink",
  "placeholder:text-faint transition-[border-color,box-shadow] duration-200",
  "hover:border-muted focus:outline-none focus:border-accent focus:shadow-[0_0_0_3px_var(--focus-ring)]",
  "disabled:opacity-60 disabled:cursor-not-allowed",
  "aria-[invalid=true]:border-late aria-[invalid=true]:focus:shadow-[0_0_0_3px_var(--late-soft)]",
);

/**
 * Label + control + hint/error, wired with ids for screen readers.
 * `children` is a render function receiving the a11y props for the control.
 * @param {{ label: string, error?: string, hint?: string, optional?: boolean, className?: string, children: (props: object) => React.ReactNode }} props
 */
export function Field({ label, error, hint, optional, className, children }) {
  const id = useId();
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={id} className="text-[13px] font-[560] text-fg">
        {label}
        {optional && <span className="ml-1.5 font-normal text-subtle">(opcional)</span>}
      </label>
      {children({ id, "aria-invalid": error ? true : undefined, "aria-describedby": describedBy })}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-[13px] text-negative">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-[13px] text-subtle">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function Input({ className, ...props }) {
  return <input className={cn(controlClass, className)} {...props} />;
}

export function Select({ className, children, ...props }) {
  return (
    <select className={cn(controlClass, "appearance-none bg-[length:16px] bg-[right_10px_center] bg-no-repeat pr-9 select-chevron", className)} {...props}>
      {children}
    </select>
  );
}

export function Textarea({ className, ...props }) {
  return <textarea className={cn(controlClass, "h-auto min-h-20 py-2.5", className)} {...props} />;
}
