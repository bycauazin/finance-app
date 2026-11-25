import { addDays } from "../../utils/dateUtils.js";
import { formatMonthShort } from "../../utils/monthLabel.js";
import { formatBRL, splitInstallments } from "../../utils/moneyUtils.js";

/**
 * Texts the bot sends (Telegram HTML mode). Pure functions: easy to test and
 * to change the wording without touching the logic.
 */

/** Anything typed by the user goes through this before entering a message. */
export const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const ddmm = (date) => `${date.slice(8, 10)}/${date.slice(5, 7)}`;

/** "hoje", "ontem" or "20/11". */
export function dayLabel(date, today) {
  if (date === today) return "hoje";
  if (date === addDays(today, -1)) return "ontem";
  return ddmm(date);
}

export const EXAMPLES = ["gastei 35 no almoço", "uber 22 ontem", "tênis 450 em 3x no nubank", "recebi 200 do freela", "paguei a internet", "paguei 45 da professora de inglês", "quero comprar uma alexa de 350"];
/** Shown as examples, not as the only way to ask: any similar sentence works. */
export const QUESTION_EXAMPLES = ["Quanto eu gastei hoje?", "Quanto gastei esse mês?", "O que falta pagar esse mês?", "Quanto ainda posso gastar?", "Minhas faturas", "Qual o saldo das minhas contas?", "Mostrar minha lista de desejos", "O que da lista dá pra comprar?", "Quanto recebi esse mês?", "Minhas contas fixas", "Quanto eu devo?"];

export function help(name) {
  return [
    `Oi${name ? `, ${esc(name.split(" ")[0])}` : ""}! Escreva do seu jeito e eu lanço no Finance:`,
    "",
    ...EXAMPLES.map((e) => `• <i>${e}</i>`),
    "",
    "",
    "Também pode me perguntar, por exemplo:",
    "",
    ...QUESTION_EXAMPLES.map((e) => `• <i>${e}</i>`),
    "",
    "São só exemplos: escreva do jeito que preferir. Antes de salvar qualquer coisa eu mostro o resumo para você conferir.",
  ].join("\n");
}

export const notLinked = () =>
  "Este chat ainda não está ligado a uma conta do Finance.\n\nAbra o Finance → <b>Configurações → Telegram</b> e toque em <b>Conectar Telegram</b>.";

export const linkInvalid = () => "Esse link de conexão é inválido ou expirou. Gere um novo em <b>Configurações → Telegram</b>.";

export const linked = (name) => `✅ Pronto${name ? `, ${esc(name.split(" ")[0])}` : ""}! Este chat está ligado ao seu Finance.\n\n${help()}`;

export const unlinked = () => "Chat desconectado do Finance. Para voltar, gere um novo link em Configurações → Telegram.";

export function notUnderstood(reason, amountCents) {
  if (reason === "no_description" && amountCents) {
    return `${formatBRL(amountCents)} em quê? Escreva junto com o valor, por exemplo: <i>gastei ${formatBRL(amountCents).replace("R$ ", "")} no mercado</i>.`;
  }
  return `Não entendi 🤔 Tente assim:\n\n${EXAMPLES.map((e) => `• <i>${e}</i>`).join("\n")}\n\nOu pergunte, por exemplo: <i>${QUESTION_EXAMPLES[0]}</i>`;
}

/**
 * The summary shown before "Salvar".
 * @param {object} d draft: kind, amountCents, description, date, method, installments, categoryName, accountName, cardName, firstMonth
 */
export function draftSummary(d, today) {
  const lines = draftLines(d, today);
  return d.viaAI ? `🤖 <i>Entendi com ajuda da IA, confira:</i>\n${lines}` : lines;
}

function draftLines(d, today) {
  const what = `${esc(d.description)}${d.categoryName ? ` · ${esc(d.categoryName)}` : ""}`;
  const when = dayLabel(d.date, today);
  if (d.method === "card") {
    const parts = splitInstallments(d.amountCents, d.installments);
    const plan = d.installments > 1 ? `${d.installments}x de ${formatBRL(parts[parts.length - 1])}` : "à vista";
    return [
      `💳 <b>Cartão ${esc(d.cardName)} · ${formatBRL(d.amountCents)}</b>`,
      what,
      `${plan} · compra ${when}${d.firstMonth ? ` · fatura de ${formatMonthShort(d.firstMonth)}` : ""}`,
    ].join("\n");
  }
  const income = d.kind === "EXTRA_INCOME";
  return [
    `${income ? "💰" : "💸"} <b>${income ? "Entrada" : "Saída"} · ${formatBRL(d.amountCents)}</b>`,
    what,
    `${d.accountName ? `${income ? "Na" : "Da"} conta ${esc(d.accountName)}` : "Sem conta ligada"} · ${when}`,
  ].join("\n");
}

export const saved = (summary) => `${summary}\n\n✅ <b>Salvo!</b> Dá para desfazer no app, em Configurações → Histórico.`;
export const cancelled = (summary) => `<s>${summary}</s>\n\nCancelado. Mande de novo do jeito certo quando quiser.`;
export const expired = () => "Esse resumo expirou. Mande a mensagem de novo.";
export const aiLimit = () => "Você usou bastante a IA na última hora. Mande no formato simples, por exemplo: <i>gastei 35 no almoço</i>.";

const line = (name, cents) => `• ${esc(name)} — ${formatBRL(cents)}`;

/**
 * @param {{ account: { name: string, amountCents: number }[], cardOnce: { description: string, totalCents: number, card: { name: string } }[], cardInstallments: typeof cardOnce }} data
 */
/** "Hoje (23/11)", "Ontem (22/11)" or "Em 20/11". */
function dayTitle(date, today) {
  if (date === today) return `Hoje (${ddmm(date)})`;
  if (date === addDays(today, -1)) return `Ontem (${ddmm(date)})`;
  return `Em ${ddmm(date)}`;
}

/** Answers read with the AI say so, like the summaries do. */
export const viaAI = (text) => `🤖 <i>Entendi com ajuda da IA:</i>\n${text}`;

export function spentOn({ account, cardOnce, cardInstallments }, date, today) {
  const accountTotal = account.reduce((t, i) => t + i.amountCents, 0);
  const cardTotal = cardOnce.reduce((t, p) => t + p.totalCents, 0);
  const total = accountTotal + cardTotal;
  const title = dayTitle(date, today);
  const out = [];
  if (total === 0) out.push(`📅 ${title} você ${date === today ? "ainda não gastou" : "não gastou"} nada.`);
  else {
    out.push(`📅 <b>${title} você gastou ${formatBRL(total)}</b>`);
    if (accountTotal && cardTotal) out.push(`Conta: ${formatBRL(accountTotal)} · Cartão: ${formatBRL(cardTotal)}`);
    out.push("", ...account.map((i) => line(i.name, i.amountCents)), ...cardOnce.map((p) => `${line(p.description, p.totalCents)} 💳`));
  }
  if (cardInstallments.length) {
    out.push("", `<b>Parcelado ${date === today ? "hoje" : "nesse dia"}</b> (entra nas faturas, fora do total):`);
    for (const p of cardInstallments) {
      const parts = splitInstallments(p.totalCents, p.installmentCount);
      out.push(`• ${esc(p.description)} — ${formatBRL(p.totalCents)} em ${p.installmentCount}x de ${formatBRL(parts[parts.length - 1])} (${esc(p.card.name)})`);
    }
  }
  return out.join("\n");
}

const MONTH_NAMES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const MAX_LINES = 15;
const sum = (rows, key) => rows.reduce((t, r) => t + r[key], 0);
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
/** At most MAX_LINES lines, then "… e mais N". */
const capped = (lines) => (lines.length > MAX_LINES ? [...lines.slice(0, MAX_LINES), `… e mais ${lines.length - MAX_LINES}`] : lines);
const withDay = (date, text) => `${ddmm(date)} ${text}`;

/**
 * The spending of a month. The total is what was spent day to day (one-offs +
 * card purchases paid at once), the same as the daily answer; bills and
 * invoices paid are shown apart, since an invoice pays purchases of other months.
 * @param {{ oneOff: object[], bills: object[], cardOnce: object[], cardInstallments: object[] }} data
 * @param {string} ym "YYYY-MM"
 * @param {"one_off" | "card" | "bills" | null} filter
 */
export function spentMonth({ oneOff, bills, cardOnce, cardInstallments }, ym, filter, today) {
  const current = ym === today.slice(0, 7);
  const name = MONTH_NAMES[Number(ym.slice(5, 7)) - 1];
  const title = `${current ? "Este mês" : `Em ${name}`}${current ? ` (${name}, até hoje)` : ""}`;
  const installmentLine = (p) => {
    const parts = splitInstallments(p.totalCents, p.installmentCount);
    return withDay(p.purchaseDate, `${esc(p.description)} — ${formatBRL(p.totalCents)} em ${p.installmentCount}x de ${formatBRL(parts[parts.length - 1])} (${esc(p.card.name)})`);
  };

  if (filter === "one_off") {
    if (!oneOff.length) return `🧾 ${title} você não teve gastos avulsos.`;
    return [`🧾 <b>Avulsos · ${title}: ${formatBRL(sum(oneOff, "amountCents"))}</b>`, count(oneOff.length, "gasto", "gastos"), "", ...capped(oneOff.map((i) => withDay(i.paidAt, line(i.name, i.amountCents).slice(2))))].join("\n");
  }
  if (filter === "card") {
    if (!cardOnce.length && !cardInstallments.length) return `💳 ${title} você não fez compras no cartão.`;
    const out = [`💳 <b>Cartão · ${title}: ${formatBRL(sum(cardOnce, "totalCents") + sum(cardInstallments, "totalCents"))} em compras</b>`];
    if (cardOnce.length) out.push("", `<b>À vista</b> (${formatBRL(sum(cardOnce, "totalCents"))})`, ...capped(cardOnce.map((p) => withDay(p.purchaseDate, line(p.description, p.totalCents).slice(2)))));
    if (cardInstallments.length) out.push("", "<b>Parceladas</b>", ...capped(cardInstallments.map(installmentLine)));
    return out.join("\n");
  }
  if (filter === "bills") {
    if (!bills.length) return `📄 ${title} você ainda não pagou contas.`;
    return [`📄 <b>Contas e faturas pagas · ${title}: ${formatBRL(sum(bills, "amountCents"))}</b>`, "", ...capped(bills.map((i) => withDay(i.paidAt, line(i.name, i.amountCents).slice(2))))].join("\n");
  }

  const oneOffCents = sum(oneOff, "amountCents");
  const cardCents = sum(cardOnce, "totalCents");
  const out = [];
  if (oneOffCents + cardCents === 0) out.push(`📅 ${title} você não teve gastos do dia a dia.`);
  else {
    out.push(`📅 <b>${title} você gastou ${formatBRL(oneOffCents + cardCents)}</b> no dia a dia`, "");
    if (oneOff.length) out.push(`• Avulsos (Pix, débito, dinheiro): ${formatBRL(oneOffCents)} · ${count(oneOff.length, "gasto", "gastos")}`);
    if (cardOnce.length) out.push(`• Cartão à vista: ${formatBRL(cardCents)} · ${count(cardOnce.length, "compra", "compras")}`);
  }
  if (cardInstallments.length) out.push(`• Parcelado no cartão: ${formatBRL(sum(cardInstallments, "totalCents"))} em ${count(cardInstallments.length, "compra", "compras")} (entra nas faturas, fora do total)`);
  if (bills.length) out.push("", `📄 Também pagou ${formatBRL(sum(bills, "amountCents"))} em contas e faturas (${bills.length}).`);
  out.push("", "Para ver a lista, pergunte: <i>quanto gastei com avulsos?</i>, <i>…no cartão?</i> ou <i>…em contas?</i>");
  return out.join("\n");
}

export const wishAdded = (w) =>
  [
    `⭐ <b>Na lista de desejos:</b> ${esc(w.name)}${w.estimatedCents ? ` · estimativa ${formatBRL(w.estimatedCents)}` : ""}`,
    "Prioridade média. Mude a prioridade e a categoria no app, na Lista de desejos.",
    "Quando comprar, é só me mandar o gasto (ex.: <i>comprei a alexa 320</i>) que eu ofereço marcar como conquista.",
  ].join("\n");

const PRIORITY_MARK = { HIGH: "🔴", MEDIUM: "🟡", LOW: "⚪" };
const PRIORITY_NAME = { HIGH: "alta", MEDIUM: "média", LOW: "baixa" };
const WISHES_SHOWN = 30;

/** Pending wishes (optionally one priority), in the app's order, with the sum of the estimates. */
export function wishList(items, priority = null) {
  const pending = items.filter((w) => !w.purchasedOn && (!priority || w.priority === priority));
  const scope = priority ? ` (prioridade ${PRIORITY_NAME[priority]})` : "";
  if (pending.length === 0) {
    return priority ? `⭐ Nenhum desejo de prioridade ${PRIORITY_NAME[priority]}.` : "⭐ Sua lista de desejos está vazia. Mande, por exemplo: <i>quero comprar uma alexa de 350</i>";
  }
  const total = pending.reduce((sum, w) => sum + (w.estimatedCents ?? 0), 0);
  const rows = pending.slice(0, WISHES_SHOWN).map((w) => `${PRIORITY_MARK[w.priority] ?? "•"} ${esc(w.name)}${w.estimatedCents ? ` — ${formatBRL(w.estimatedCents)}` : ""}`);
  if (pending.length > WISHES_SHOWN) rows.push(`… e mais ${pending.length - WISHES_SHOWN} no app`);
  return [`⭐ <b>Lista de desejos${scope}: ${pending.length} ${pending.length === 1 ? "item" : "itens"}${total ? ` · ${formatBRL(total)}` : ""}</b>`, "", ...rows].join("\n");
}

/** "O que da lista dá para comprar?": pending wishes that fit in the month's leftover (same rule as the app). */
export function wishesFit(items, leftCents) {
  const pending = items.filter((w) => !w.purchasedOn);
  if (pending.length === 0) return "⭐ Sua lista de desejos está vazia.";
  if (leftCents <= 0) return `🔴 Não sobra nada no mês (${formatBRL(leftCents)}), então nada da lista cabe agora.`;
  const fit = pending.filter((w) => w.fitsInLeftover);
  if (fit.length === 0) return `⭐ Sobram ${formatBRL(leftCents)} no mês, mas nenhum desejo com valor estimado cabe nisso.`;
  const total = fit.reduce((t, w) => t + w.estimatedCents, 0);
  return [
    `⭐ <b>Cabem na sobra do mês (${formatBRL(leftCents)}): ${count(fit.length, "item", "itens")} · ${formatBRL(total)}</b>`,
    "",
    ...capped(fit.map((w) => `${PRIORITY_MARK[w.priority] ?? "•"} ${esc(w.name)} — ${formatBRL(w.estimatedCents)}`)),
    "",
    "<i>Pela ordem da lista: prioridade primeiro, depois os mais antigos.</i>",
  ].join("\n");
}

/** Money that came in during a month (salary, extras, loans received), and the salary still to come. */
export function incomeMonth(items, ym, today) {
  const current = ym === today.slice(0, 7);
  const title = current ? "Este mês" : `Em ${MONTH_NAMES[Number(ym.slice(5, 7)) - 1]}`;
  const incoming = items.filter((i) => ["SALARY", "EXTRA_INCOME", "LOAN_RECEIVED"].includes(i.kind) && i.status !== "SKIPPED");
  const received = incoming.filter((i) => i.status === "PAID");
  const salaryLeft = current ? incoming.filter((i) => i.kind === "SALARY" && i.status !== "PAID") : [];
  const out = received.length
    ? [`💰 <b>${title} entrou ${formatBRL(sum(received, "amountCents"))}</b>`, "", ...capped(received.map((i) => (i.paidAt ? withDay(i.paidAt, line(i.name, i.amountCents).slice(2)) : line(i.name, i.amountCents))))]
    : [`💰 ${title} ${current ? "ainda não entrou" : "não entrou"} nada.`];
  if (salaryLeft.length) out.push("", `A receber: ${salaryLeft.map((i) => `${esc(i.name)} ${formatBRL(i.amountCents)}`).join(", ")}`);
  return out.join("\n");
}

/** Active fixed bills (rules), with the day and the monthly total. */
export function fixedBills(rules) {
  if (rules.length === 0) return "📄 Você não tem contas fixas cadastradas.";
  const sorted = [...rules].sort((a, b) => a.dayOfMonth - b.dayOfMonth);
  return [
    `📄 <b>Contas fixas: ${count(rules.length, "conta", "contas")} · ${formatBRL(sum(rules, "amountCents"))} por mês</b>`,
    "",
    ...capped(sorted.map((r) => `• dia ${String(r.dayOfMonth).padStart(2, "0")} ${esc(r.name)} — ${formatBRL(r.amountCents)}${r.cardId ? " (no cartão)" : ""}`)),
  ].join("\n");
}

/** What the user still owes: debts to people and loans. */
export function debts(debtItems, loans) {
  const open = debtItems.filter((d) => !d.isSettled);
  const running = loans.filter((l) => !l.isFinished);
  if (!open.length && !running.length) return "🙌 Você não tem dívidas nem empréstimos em aberto.";
  const out = [`🧾 <b>Você deve ${formatBRL(sum(open, "remainingCents") + sum(running, "remainingCents"))}</b>`];
  if (open.length) {
    out.push("", "<b>Dívidas</b>", ...capped(open.map((d) => `• ${esc(d.person)}${d.description ? ` (${esc(d.description)})` : ""} — ${formatBRL(d.remainingCents)}${d.isOverdue ? " ⚠️ atrasada" : ""}`)));
  }
  if (running.length) {
    out.push("", "<b>Empréstimos</b>", ...capped(running.map((l) => `• ${esc(l.name)} — ${formatBRL(l.remainingCents)} (faltam ${l.remainingCount}x de ${formatBRL(l.installmentCents)})`)));
  }
  return out.join("\n");
}

export function incomeOn(items, date, today) {
  const total = items.reduce((t, i) => t + i.amountCents, 0);
  const title = dayTitle(date, today);
  if (total === 0) return `💰 ${title} ${date === today ? "ainda não entrou" : "não entrou"} nada.`;
  return [`💰 <b>${title} entrou ${formatBRL(total)}</b>`, "", ...items.map((i) => line(i.name, i.amountCents))].join("\n");
}

const GROUP_LABEL = { available: "Disponível", reserve: "Reserva", invested: "Investido", benefit: "Benefício" };

/** @param {{ items: { name: string, group: string, currentBalanceCents: number, isActive: boolean }[], totals: object }} accounts */
export function balance({ items, totals }) {
  const active = items.filter((a) => a.isActive);
  if (active.length === 0) return "Você ainda não tem contas cadastradas. Crie em Configurações → Contas e caixinhas.";
  const out = [`🏦 <b>Disponível: ${formatBRL(totals.totalBalanceCents)}</b>`];
  for (const group of ["available", "reserve", "invested", "benefit"]) {
    const accounts = active.filter((a) => a.group === group);
    if (!accounts.length) continue;
    if (group !== "available") out.push("", `<b>${GROUP_LABEL[group]}</b>`);
    else out.push("");
    out.push(...accounts.map((a) => line(a.name, a.currentBalanceCents)));
  }
  return out.join("\n");
}

// ── Paying bills of the month ──

const billIcon = (b) => (b.source === "CARD_INVOICE" ? "💳" : b.source === "LOAN" ? "🏦" : "🧾");
const billTitle = (b) => (b.source === "CARD_INVOICE" ? `fatura ${esc(b.name)}` : esc(b.name));
const dueLabel = (b) => (b.dueDate ? `vence ${ddmm(b.dueDate)}` : null);

/**
 * Summary before paying a bill (all of it or a part).
 * @param {{ bill: object, plan: { mode: string, payCents: number, totalCents: number, leftAfterCents: number }, date: string, accountName: string | null }} d
 */
export function billSummary({ bill, plan, date, accountName }, today) {
  const from = `${accountName ? `Da conta ${esc(accountName)}` : "Sem conta ligada"} · ${dayLabel(date, today)}`;
  const paidBefore = bill.advancedCents ?? 0;
  if (plan.mode === "part") {
    return [
      `${billIcon(bill)} <b>Pagar parte · ${billTitle(bill)}</b>`,
      `${formatBRL(plan.payCents)} de ${formatBRL(plan.totalCents)}${paidBefore ? ` (já pago ${formatBRL(paidBefore)})` : ""} · fica faltando <b>${formatBRL(plan.leftAfterCents)}</b>`,
      from,
    ].join("\n");
  }
  return [
    `${billIcon(bill)} <b>Pagar ${billTitle(bill)} · ${formatBRL(plan.payCents)}</b>`,
    [paidBefore ? `já pago antes ${formatBRL(paidBefore)}, fecha os ${formatBRL(plan.totalCents)}` : null, plan.totalCents !== bill.amountCents ? `o valor era ${formatBRL(bill.amountCents)}` : null, dueLabel(bill)]
      .filter(Boolean)
      .join(" · ") || "conta do mês",
    from,
  ].join("\n");
}

export const billPaid = (summary, plan) =>
  `${summary}\n\n✅ <b>${plan.mode === "part" ? "Parte paga!" : "Paga!"}</b>${plan.mode === "part" ? ` Ainda falta ${formatBRL(plan.leftAfterCents)}.` : ""} Dá para desfazer no app, em Configurações → Histórico.`;

export const billPick = (bills) => `Qual conta você pagou?\n\n${bills.map((b) => `${billIcon(b)} ${billTitle(b)} · ${formatBRL(Math.max(0, b.amountCents - (b.advancedCents ?? 0)))}`).join("\n")}`;

/** A part of a card invoice or a loan installment: the bot points to the site. */
export function siteOnly(bill, url) {
  const where = bill.source === "CARD_INVOICE" ? "abra o Início, toque na fatura e use <b>Adiantar parte da fatura</b>" : "vá em Configurações → Empréstimos e use <b>Adiantar parcelas</b>";
  return `Pagar só uma parte ${bill.source === "CARD_INVOICE" ? "da fatura" : "da parcela"} é melhor pelo site: ${where}.\n\n<a href="${url}">Abrir o Finance</a>\n\nSe pagou tudo, mande sem o valor, por exemplo: <i>paguei a ${bill.source === "CARD_INVOICE" ? `fatura do ${esc(bill.name)}` : `parcela do ${esc(bill.name)}`}</i>.`;
}

// ── Month questions ──

/** @param {{ bills: object[], today: string }} data open bills (this month and earlier ones still open) */
export function toPay({ bills }, today) {
  if (bills.length === 0) return "✅ Nenhuma conta em aberto este mês. Tudo pago!";
  const left = (b) => Math.max(0, b.amountCents - (b.advancedCents ?? 0));
  const total = bills.reduce((t, b) => t + left(b), 0);
  const lines = bills.map((b) => {
    const late = b.dueDate && b.dueDate < today;
    const part = b.advancedCents ? ` (pago ${formatBRL(b.advancedCents)} de ${formatBRL(b.amountCents)})` : "";
    return `• ${billTitle(b)} — ${formatBRL(left(b))}${part}${b.dueDate ? ` · ${late ? "⚠️ venceu" : "vence"} ${ddmm(b.dueDate)}` : ""}`;
  });
  return [`📋 <b>Falta pagar ${formatBRL(total)}</b>`, "", ...lines].join("\n");
}

/** Same numbers as the "Sobra no mês" on the Início screen. */
export function canSpend({ availableCents, toReceiveCents, toPayCents, leftCents }) {
  const out = [
    leftCents >= 0 ? `🟢 <b>Sobram ${formatBRL(leftCents)} no mês</b>` : `🔴 <b>Faltam ${formatBRL(-leftCents)} no mês</b>`,
    "",
    `Na conta hoje: ${formatBRL(availableCents)}`,
  ];
  if (toReceiveCents > 0) out.push(`+ Salário a receber: ${formatBRL(toReceiveCents)}`);
  out.push(`− Contas a pagar: ${formatBRL(toPayCents)}`);
  out.push("", leftCents >= 0 ? "É o que dá para gastar sem atrasar nenhuma conta." : "As contas do mês passam do que você tem e vai receber.");
  return out.join("\n");
}

/** Every card's bill of the month and the total (what is still to pay). */
export function invoices(lines, today) {
  if (lines.length === 0) return "💳 Nenhuma fatura de cartão este mês.";
  const left = (i) => (i.status === "PAID" ? 0 : Math.max(0, i.amountCents - (i.advancedCents ?? 0)));
  const rows = lines.map((i) => {
    const state = i.status === "PAID" ? "✅ paga" : i.dueDate ? `${i.dueDate < today ? "⚠️ venceu" : "vence"} ${ddmm(i.dueDate)}` : "em aberto";
    return `• ${esc(i.name)} — ${formatBRL(i.amountCents)} · ${state}${i.advancedCents && i.status !== "PAID" ? ` (falta ${formatBRL(left(i))})` : ""}`;
  });
  const total = lines.reduce((t, i) => t + i.amountCents, 0);
  const open = lines.reduce((t, i) => t + left(i), 0);
  return [`💳 <b>Faturas do mês: ${formatBRL(total)}</b>`, open !== total ? `Falta pagar: ${formatBRL(open)}` : null, "", ...rows].filter((l) => l !== null).join("\n");
}
