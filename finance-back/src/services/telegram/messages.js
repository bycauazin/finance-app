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

export const EXAMPLES = ["gastei 35 no almoço", "uber 22 ontem", "tênis 450 em 3x no nubank", "recebi 200 do freela", "paguei a internet", "paguei 45 da professora de inglês"];
/** Shown as examples, not as the only way to ask: any similar sentence works. */
export const QUESTION_EXAMPLES = ["Quanto eu gastei hoje?", "O que falta pagar esse mês?", "Quanto ainda posso gastar?", "Minhas faturas", "Qual o saldo das minhas contas?"];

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
