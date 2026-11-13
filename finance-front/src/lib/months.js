import { today } from "./dates";

const MONTHS = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const SHORT = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

export const currentMonth = () => today().slice(0, 7);

export function isYearMonth(value) {
  return typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

/** "2026-11" + 1 → "2026-12" */
export function shiftMonth(ym, delta) {
  const [y, m] = ym.split("-").map(Number);
  const index = y * 12 + (m - 1) + delta;
  const year = Math.floor(index / 12);
  return `${year}-${String(index - year * 12 + 1).padStart(2, "0")}`;
}

/** "2026-11" → "Novembro de 2026" */
export function monthLabel(ym) {
  const [y, m] = ym.split("-").map(Number);
  return `${MONTHS[m - 1]} de ${y}`;
}

/** "2026-11" → "nov/26" */
export function monthShort(ym) {
  const [y, m] = ym.split("-").map(Number);
  return `${SHORT[m - 1]}/${String(y).slice(2)}`;
}

/** Whole days from today until a civil date (negative = past). */
export function daysUntil(civilDate) {
  const a = Date.UTC(...today().split("-").map((v, i) => (i === 1 ? Number(v) - 1 : Number(v))));
  const b = Date.UTC(...civilDate.split("-").map((v, i) => (i === 1 ? Number(v) - 1 : Number(v))));
  return Math.round((b - a) / 86_400_000);
}
