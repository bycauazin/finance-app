/**
 * Icon, color and category suggested from what the user typed. Same rules as
 * the web app (finance-front/src/lib/icons.js and lib/categories.js): a line
 * created by the Telegram bot must look exactly like one typed on the screen.
 * Keep both copies in sync when a rule changes.
 */

const ICON_GROUPS = [
  { color: "#3fae74", icons: ["briefcase", "laptop", "banknote", "coins", "trending-up", "piggy-bank"] },
  { color: "#578cff", icons: ["credit-card", "landmark", "wallet", "hand-coins", "building-2"] },
  { color: "#d4a03f", icons: ["house", "key", "wifi", "smartphone", "lightbulb", "zap", "droplet", "flame", "receipt"] },
  { color: "#e0843c", icons: ["cooking-pot", "utensils", "shopping-cart"] },
  { color: "#2ba39a", icons: ["brain", "heart-pulse", "stethoscope", "pill", "dumbbell", "scissors", "sparkles"] },
  { color: "#7b8cde", icons: ["graduation-cap", "languages", "book-open"] },
  { color: "#d16fa8", icons: ["music", "film", "tv", "gamepad-2", "party-popper", "repeat"] },
  { color: "#4fb3c8", icons: ["car", "fuel", "bus", "plane"] },
  { color: "#d16570", icons: ["shopping-bag", "shirt", "gift"] },
  { color: "#8a93a6", icons: ["baby", "paw-print", "shield-check", "wrench", "rotate-ccw", "plus-circle", "tag", "user-round", "circle-ellipsis"] },
];

/** Color of the theme an icon belongs to ("wifi" → amber). */
export function colorForIcon(name) {
  return (ICON_GROUPS.find((g) => g.icons.includes(name)) ?? ICON_GROUPS[ICON_GROUPS.length - 1]).color;
}

const ICON_HINTS = [
  [/sal[aá]rio|pagamento|holerite/i, "briefcase"],
  [/freela|projeto|site|servi[cç]o/i, "laptop"],
  [/fatura|cart[aã]o|nubank|ita[uú]|mercado ?livre|\binter\b|\bc6\b/i, "credit-card"],
  [/empr[eé]stimo|financiamento|parcela/i, "hand-coins"],
  [/aluguel|condom[ií]nio|casa|moradia/i, "house"],
  [/internet|wi-?fi|fibra/i, "wifi"],
  [/celular|telefone|plano|chip/i, "smartphone"],
  [/luz|energia|enel|cemig|light/i, "lightbulb"],
  [/[aá]gua|saneamento/i, "droplet"],
  [/g[aá]s/i, "flame"],
  [/comida|marmita|feij[aã]o|m[aã]e/i, "cooking-pot"],
  [/mercado|supermercado|feira/i, "shopping-cart"],
  [/restaurante|lanche|ifood|almo[cç]o/i, "utensils"],
  [/psic[oó]log|terapia/i, "brain"],
  [/m[eé]dico|consulta|plano de sa[uú]de|dentista/i, "stethoscope"],
  [/farm[aá]cia|rem[eé]dio/i, "pill"],
  [/academia|gym|crossfit|treino/i, "dumbbell"],
  [/cabelo|barbe|sal[aã]o/i, "scissors"],
  [/faculdade|curso|escola|mensalidade/i, "graduation-cap"],
  [/ingl[eê]s|espanhol|idioma|aula/i, "languages"],
  [/spotify|deezer|m[uú]sica/i, "music"],
  [/netflix|prime|disney|hbo|max|streaming|youtube/i, "tv"],
  [/jogo|game|xbox|playstation|steam/i, "gamepad-2"],
  [/uber|99|[oô]nibus|metr[oô]|transporte/i, "bus"],
  [/gasolina|combust[ií]vel|posto/i, "fuel"],
  [/carro|ipva|seguro auto/i, "car"],
  [/seguro/i, "shield-check"],
  [/pet|ra[cç][aã]o|veterin/i, "paw-print"],
  [/presente/i, "gift"],
];

/** Icon from the description ("Psicólogo" → brain), or null. */
export function suggestIcon(name) {
  return ICON_HINTS.find(([re]) => re.test(name))?.[1] ?? null;
}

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
 * The user's category that fits the text, or null.
 * @param {string} text
 * @param {{ id: string, name: string }[]} categories active categories of that kind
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
