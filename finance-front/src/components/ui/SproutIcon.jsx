import { cn } from "@/lib/cn";

/**
 * The lucide "sprout" drawing split in two colors: leaves in --leaf (the
 * olive green of the GrowthVine) and stem and ground in --cacau.
 */
export default function SproutIcon({ className, strokeWidth = 2 }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn("size-4", className)}
      aria-hidden
    >
      <g stroke="var(--cacau)">
        <path d="M16 9a4 4 0 0 0-4 4c0 2 1 3 1 5a5 5 0 0 1-1 3" />
        <path d="M5 21h14" />
      </g>
      <g stroke="var(--leaf)">
        <path d="M14 9.536V7a4 4 0 0 1 4-4h1.5a.5.5 0 0 1 .5.5V5a4 4 0 0 1-4 4" />
        <path d="M4 9a5 5 0 0 1 8 4 5 5 0 0 1-8-4" />
      </g>
    </svg>
  );
}
