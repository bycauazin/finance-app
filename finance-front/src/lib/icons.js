import {
  Baby,
  Banknote,
  BookOpen,
  Brain,
  Briefcase,
  Building2,
  Bus,
  Car,
  CircleEllipsis,
  Coins,
  CookingPot,
  CreditCard,
  Droplet,
  Dumbbell,
  Film,
  Flame,
  Fuel,
  Gamepad2,
  Gift,
  GraduationCap,
  HandCoins,
  HeartPulse,
  House,
  Key,
  Landmark,
  Languages,
  Laptop,
  Lightbulb,
  Music,
  PartyPopper,
  PawPrint,
  PiggyBank,
  Pill,
  Plane,
  PlusCircle,
  Receipt,
  Repeat,
  RotateCcw,
  Scissors,
  ShieldCheck,
  Shirt,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Stethoscope,
  Tag,
  TrendingUp,
  Tv,
  Utensils,
  Wallet,
  Wifi,
  Wrench,
  Zap,
} from "lucide-react";

/**
 * Whitelist of icons for accounts, categories and monthly items. The API
 * stores the kebab-case name; unknown names fall back to a tag.
 */
export const ICONS = {
  // money & work
  briefcase: Briefcase,
  laptop: Laptop,
  "hand-coins": HandCoins,
  "credit-card": CreditCard,
  landmark: Landmark,
  wallet: Wallet,
  "piggy-bank": PiggyBank,
  banknote: Banknote,
  coins: Coins,
  "trending-up": TrendingUp,
  "building-2": Building2,
  // home & bills
  house: House,
  key: Key,
  wifi: Wifi,
  smartphone: Smartphone,
  lightbulb: Lightbulb,
  zap: Zap,
  droplet: Droplet,
  flame: Flame,
  tv: Tv,
  receipt: Receipt,
  // food
  "cooking-pot": CookingPot,
  utensils: Utensils,
  "shopping-cart": ShoppingCart,
  // health & care
  brain: Brain,
  "heart-pulse": HeartPulse,
  stethoscope: Stethoscope,
  pill: Pill,
  dumbbell: Dumbbell,
  scissors: Scissors,
  sparkles: Sparkles,
  // study
  "graduation-cap": GraduationCap,
  languages: Languages,
  "book-open": BookOpen,
  // leisure & subscriptions
  music: Music,
  film: Film,
  "gamepad-2": Gamepad2,
  "party-popper": PartyPopper,
  repeat: Repeat,
  // transport
  car: Car,
  fuel: Fuel,
  bus: Bus,
  plane: Plane,
  // other
  "shopping-bag": ShoppingBag,
  shirt: Shirt,
  gift: Gift,
  baby: Baby,
  "paw-print": PawPrint,
  "shield-check": ShieldCheck,
  wrench: Wrench,
  "rotate-ccw": RotateCcw,
  "plus-circle": PlusCircle,
  tag: Tag,
  "circle-ellipsis": CircleEllipsis,
};

/** The same icons by theme, so the picker shows a few at a time. */
export const ICON_GROUPS = [
  { key: "money", label: "Dinheiro", icons: ["briefcase", "laptop", "hand-coins", "credit-card", "landmark", "wallet", "piggy-bank", "banknote", "coins", "trending-up", "building-2"] },
  { key: "home", label: "Casa e contas", icons: ["house", "key", "wifi", "smartphone", "lightbulb", "zap", "droplet", "flame", "tv", "receipt"] },
  { key: "food", label: "Comida", icons: ["cooking-pot", "utensils", "shopping-cart"] },
  { key: "health", label: "Saúde", icons: ["brain", "heart-pulse", "stethoscope", "pill", "dumbbell", "scissors", "sparkles"] },
  { key: "study", label: "Estudo", icons: ["graduation-cap", "languages", "book-open"] },
  { key: "fun", label: "Lazer", icons: ["music", "film", "gamepad-2", "party-popper", "repeat"] },
  { key: "transport", label: "Transporte", icons: ["car", "fuel", "bus", "plane"] },
  { key: "other", label: "Outros", icons: ["shopping-bag", "shirt", "gift", "baby", "paw-print", "shield-check", "wrench", "rotate-ccw", "plus-circle", "tag", "circle-ellipsis"] },
];

export function iconFor(name) {
  return ICONS[name] ?? Tag;
}

/** Colors offered everywhere (readable in both themes). */
export const SWATCHES = [
  "#578cff", "#5b8fd1", "#7b8cde", "#d16fa8",
  "#d16570", "#c77d4f", "#d4a03f", "#6cae5a", "#4f9d7e", "#4fa3a3",
  "#5aa9b8", "#8a93a6",
];

/** Suggests an icon from the name the user types ("Psicólogo" → brain). */
const HINTS = [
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

export function suggestIcon(name) {
  return HINTS.find(([re]) => re.test(name))?.[1] ?? null;
}
