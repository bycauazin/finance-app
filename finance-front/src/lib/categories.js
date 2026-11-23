import { useMemo, useState } from "react";
import { useApi } from "./use-api";

/**
 * Category suggested from what the user typed ("Uber" → Uber e 99,
 * "Pastelândia" → Lanches e delivery). Matches the user's category by name,
 * so a renamed or archived category is simply not suggested.
 * Order matters: the first rule that matches wins.
 */
const EXPENSE_RULES = [
  ["Dívidas e empréstimos", /\b(pago a|empr[eé]stimo|d[ií]vida|adiantamento)\b/],
  [["Uber e 99", "Transporte por app", "Uber"], /\b(uber|99 ?pop|99|cabify|t[aá]xi|indrive)\b/],
  ["Assinaturas", /(netflix|spotify|prime video|amazon prime|disney|hbo|\bmax\b|youtube|deezer|claude|chatgpt|openai|icloud|google one|globoplay|crunchyroll|assinatura|apple tv|paramount)/],
  ["Lanches e delivery", /(ifood|rappi|delivery|lanche|pastel|hot ?dog|burger|hamb[uú]rguer|pizza|a[cç]a[ií]|padaria|caf[eé]|sorvete|salgad|gourmet|restaurante|bebida|cerveja|distribuidora|mc ?donald|bk\b|subway|marmita|quentinha|almo[cç]o|janta)/],
  ["Mercado", /(supermercado|mercado(?! ?(livre|pago))|atacad|assa[ií]|carrefour|guanabara|prezunic|feira|hortifruti|tempero|a[cç]ougue|comida)/],
  ["Moradia", /(aluguel|condom[ií]nio|iptu)/],
  ["Contas da casa", /(internet|celular|\bluz\b|energia|enel|light\b|[aá]gua|cedae|sabesp|\bg[aá]s\b|telefone|\bclaro\b|\bvivo\b|\btim\b|\boi\b)/],
  ["Saúde", /(farm[aá]cia|drogaria|droga ?raia|pacheco|rem[eé]dio|psic|m[eé]dic|dentist|consulta|exame|academia|smart ?fit|plano de sa[uú]de|hospital|cl[ií]nica)/],
  ["Cuidados pessoais", /(cabelo|barbe|sal[aã]o|manicure|unha|perfume|cosm[eé]t|skincare|maquiagem)/],
  ["Educação", /(faculdade|curso|escola|ingl[eê]s|aula|livro|apostila|mensalidade|udemy|alura)/],
  ["Lazer", /(cinema|show|ingresso|\bbar\b|balada|festa|viagem|passagem|hotel|airbnb|jogo|steam|playstation|xbox)/],
  ["Combustível", /(combust|gasolina|[aá]lcool|etanol|posto)/],
  ["Transporte", /([oô]nibus|metr[oô]|bilhete|riocard|estacionamento|ped[aá]gio|\btrem\b|barca)/],
  ["Compras", /(shopee|shein|mercado ?livre|aliexpress|amazon|magalu|americanas|roupa|t[eê]nis|loja|presente|tiktok shop)/],
  ["Família", /(\bm[aã]e\b|\bpai\b|irm[aã]|\bav[oó]\b|filh[oa])/],
];

const INCOME_RULES = [
  ["Salário", /(sal[aá]rio|pagto sal|holerite)/],
  ["Freelancer", /(freela|freelance|\bbico\b|\bjob\b|aula|gar[cç]om)/],
  ["Reembolsos", /(reembolso|devolu|estorno)/],
  ["Rendimentos", /(rendimento|juros|cdb|rdb|tesouro|dividendo)/],
];

const norm = (s) => s.normalize("NFC").toLowerCase().trim();

/**
 * @param {string} text what the user typed
 * @param {{ id: string, name: string, kind: string }[]} categories flat list (one kind)
 * @param {"EXPENSE" | "INCOME"} kind
 */
export function suggestCategory(text, categories, kind = "EXPENSE") {
  const t = norm(text ?? "");
  if (!t) return null;
  for (const [names, re] of kind === "INCOME" ? INCOME_RULES : EXPENSE_RULES) {
    if (!re.test(t)) continue;
    const wanted = (Array.isArray(names) ? names : [names]).map(norm);
    const found = categories.find((c) => wanted.includes(norm(c.name)));
    if (found) return found;
  }
  return null;
}

/** Tree from the API → flat list (subcategories after their parent), active only. */
export function flattenCategories(tree = []) {
  return tree.flatMap((c) => [c, ...(c.children ?? [])]).filter((c) => !c.isArchived);
}

/** The user's active categories of one kind, flat. */
export function useCategories(kind) {
  const { data, ...rest } = useApi("/categories", { kind });
  const list = useMemo(() => flattenCategories(data), [data]);
  return { ...rest, list };
}

/**
 * Category choice for a form: suggested from the name until the user picks
 * one. Call `reset(initialId)` when the form opens.
 * @param {"EXPENSE" | "INCOME"} kind
 */
export function useCategoryChoice(kind) {
  const { list } = useCategories(kind);
  const [state, setState] = useState({ id: null, picked: false });
  return {
    categories: list,
    categoryId: state.id,
    category: list.find((c) => c.id === state.id) ?? null,
    suggested: !state.picked && Boolean(state.id),
    reset: (initialId = null) => setState({ id: initialId, picked: Boolean(initialId) }),
    /** Suggests from the typed name; returns the suggestion (or null). */
    fromName: (text) => {
      if (state.picked) return null;
      const found = suggestCategory(text, list, kind);
      setState({ id: found?.id ?? null, picked: false });
      return found;
    },
    pick: (c) => setState({ id: c?.id ?? null, picked: true }),
  };
}
