import SproutIcon from "@/components/ui/SproutIcon";
import { cn } from "@/lib/cn";

/**
 * The official bycauazin sticker logo (spiral ribbon) in Cacau colors: white outline and
 * ribbon #8B5A3C on dark, #8B5A3C outline and white ribbon on light; inside #89B978.
 * Drawn by ../landing-page/brand/make-logo.mjs, colors changed by hand (see finance-front/README).
 * - onBrand: white outline whatever the theme (/logo-sticker.svg), for dark surfaces.
 * - otherwise it follows the page theme: brown outline on the light page
 *   (/logo-sticker-light.svg), white outline on the dark one.
 * Height comes from className (h-10 by default); the width follows the ribbon (826 × 1760).
 */
export function BrandMark({ onBrand = false, className }) {
  // cn() does not resolve conflicts: the default height only applies when none is given.
  const size = cn(!/(^|\s)h-/.test(className ?? "") && "h-10", "w-auto shrink-0", className);
  if (onBrand) return <img src="/logo-sticker.svg?v=7" alt="" width={19} height={40} className={size} />;
  return (
    <>
      <img src="/logo-sticker-light.svg?v=7" alt="" width={19} height={40} className={cn(size, "dark:hidden")} />
      <img src="/logo-sticker.svg?v=7" alt="" width={19} height={40} className={cn(size, "hidden dark:block")} />
    </>
  );
}

/** Signature chosen on 2026-11-25 for every project: <bycauazin/> in Major Mono Display, "by" in the CACAU brown (--brand-word). */
export function BrandSignature({ className }) {
  return (
    <b className={cn("brand-signature", className)}>
      <i className="opacity-50">&lt;</i>
      <i className="brand-signature-by">by</i>cauazin<i className="opacity-50">/&gt;</i>
    </b>
  );
}

/** CACAU in the wordmark font (.brand-word in index.css: DM Serif Display), in the logo ribbon brown #8B5A3C (--brand-word; #A5714C on dark). */
export function BrandWord({ className }) {
  return <span className={cn("brand-word", className)}>Cacau</span>;
}

/** The slogan that ties the name to the idea: cacau is a seed, money grows when you plant it. */
export const SLOGAN = "Plante hoje, colha amanhã.";

export function BrandSlogan({ className }) {
  return (
    <span className={cn("brand-slogan inline-flex min-w-0 items-center gap-1", className)}>
      <SproutIcon className="size-3.5 shrink-0" />
      <span className="truncate">{SLOGAN}</span>
    </span>
  );
}

/** Wordmark: logo + CACAU, signed <bycauazin/>; with `slogan`, the slogan on a second line. */
export function Brand({ className, signature = true, onBrand = false, slogan = false }) {
  const word = (
    <>
      <BrandWord className="text-[17px]" />
      {signature && <BrandSignature className="hidden text-[11px] text-faint sm:inline" />}
    </>
  );
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-2.5", className)}>
      <BrandMark onBrand={onBrand} />
      {slogan ? (
        <span className="flex min-w-0 flex-col gap-1">
          <span className="flex items-center gap-2.5 leading-none">{word}</span>
          <BrandSlogan className="text-[11.5px] leading-none text-muted" />
        </span>
      ) : (
        word
      )}
    </span>
  );
}
