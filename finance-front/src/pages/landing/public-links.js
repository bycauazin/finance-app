import { useEffect } from "react";
import { useLocation } from "react-router";

export const WHATSAPP = "https://wa.me/5521988120757";
export const PORTFOLIO = "https://bycauazin.web.app";
export const SOCIALS = [
  ["GitHub", "https://github.com/bycauazin"],
  ["Instagram", "https://www.instagram.com/bycauazin/"],
  ["LinkedIn", "https://www.linkedin.com/in/caua-santana-dev/"],
];
export const YEAR = new Date().getFullYear();

/** The two button styles of the public pages (same role = same look). Primary uses the theme green:
 * lime with navy text in the dark theme, the deep green with white text in the light one. */
export const btnPrimary =
  "group inline-flex items-center justify-center gap-2.5 rounded-full bg-accent px-5 font-[620] whitespace-nowrap text-accent-ink transition-[filter,transform] duration-200 hover:-translate-y-0.5 hover:brightness-110 active:translate-y-0";
export const btnGhost =
  "group inline-flex items-center justify-center gap-2.5 rounded-full border px-5 font-[560] whitespace-nowrap transition-[background,border-color] duration-200";

/** Links to "/#x" from another page land on x, scrolling smoothly. */
export function useHashScroll() {
  const { hash, pathname } = useLocation();
  useEffect(() => {
    if (!hash) return;
    const el = document.getElementById(hash.slice(1));
    if (el) requestAnimationFrame(() => el.scrollIntoView({ behavior: "smooth" }));
  }, [hash, pathname]);
}
