/** "Parcelas 11 a 12" / "Parcela 12". */
export function prepaidRange(p) {
  return p.fromNumber === p.toNumber ? `Parcela ${p.fromNumber}` : `Parcelas ${p.fromNumber} a ${p.toNumber}`;
}

/** Last month with an installment still to pay (prepaid ones don't count). */
export function endsIn(installments, fallback) {
  const left = installments.filter((i) => i.status !== "PREPAID");
  return left.length ? left[left.length - 1].month : fallback;
}
