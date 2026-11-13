const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/** "2026-11" → "nov/26" (used in user-facing messages). */
export function formatMonthShort(ym) {
  const [year, month] = ym.split("-");
  return `${MONTHS[Number(month) - 1]}/${year.slice(2)}`;
}
