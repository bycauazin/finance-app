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

export const EXAMPLES = ["gastei 35 no almoço", "uber 22 ontem", "tênis 450 em 3x no nubank", "recebi 200 do freela"];
/** Shown as examples, not as the only way to ask: any similar sentence works. */
export const QUESTION_EXAMPLES = ["Quanto eu gastei hoje?", "Quanto entrou hoje?", "Qual o saldo das minhas contas?"];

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
