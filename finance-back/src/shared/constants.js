/**
 * Domain constants shared by forms, services and DAOs.
 * No imports from other layers, no process.env (see src/shared/README.md).
 */

// ───────────── Auth ─────────────

export const SESSION_TTL_DAYS = 30;
/** Sessions are extended when less than this many days remain (sliding expiration). */
export const SESSION_RENEW_THRESHOLD_DAYS = 15;

/** Login rate limits (failed attempts within the window). */
export const LOGIN_WINDOW_MINUTES = 15;
export const LOGIN_MAX_FAILURES_PER_EMAIL = 5;
export const LOGIN_MAX_FAILURES_PER_IP = 30;

export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 128;

// ───────────── Accounts ("Meu dinheiro") ─────────────

export const ACCOUNT_TYPES = [
  "CHECKING",
  "SAVINGS",
  "DIGITAL_WALLET",
  "CASH",
  "INVESTMENT",
  "EMERGENCY_RESERVE",
  "BENEFIT",
  "OTHER",
];

/** How each account type is grouped in "Meu dinheiro". */
export const ACCOUNT_GROUP = Object.freeze({
  CHECKING: "available",
  SAVINGS: "available",
  DIGITAL_WALLET: "available",
  CASH: "available",
  OTHER: "available",
  EMERGENCY_RESERVE: "reserve",
  INVESTMENT: "invested",
  // Restricted money (food only): shown apart, not part of net worth.
  BENEFIT: "benefit",
});

// ───────────── Categories ─────────────

export const CATEGORY_KINDS = ["INCOME", "EXPENSE"];

/**
 * Categories created for every new user. Users can rename, archive or add
 * more; nothing depends on these exact names. Icons are Lucide names.
 */
export const DEFAULT_CATEGORIES = Object.freeze([
  { kind: "INCOME", name: "Salário", icon: "briefcase", color: "#4f9d7e" },
  { kind: "INCOME", name: "Freelancer", icon: "laptop", color: "#578cff" },
  { kind: "INCOME", name: "Serviços", icon: "wrench", color: "#7b8cde" },
  { kind: "INCOME", name: "Reembolsos", icon: "rotate-ccw", color: "#5aa9b8" },
  { kind: "INCOME", name: "Rendimentos", icon: "trending-up", color: "#6cae5a" },
  { kind: "INCOME", name: "Outras entradas", icon: "plus-circle", color: "#8a93a6" },
  { kind: "EXPENSE", name: "Moradia", icon: "house", color: "#c77d4f" },
  { kind: "EXPENSE", name: "Alimentação", icon: "utensils", color: "#d4a03f" },
  { kind: "EXPENSE", name: "Transporte", icon: "car", color: "#5b8fd1" },
  { kind: "EXPENSE", name: "Saúde", icon: "heart-pulse", color: "#d16570" },
  { kind: "EXPENSE", name: "Educação", icon: "graduation-cap", color: "#5b8fd1" },
  { kind: "EXPENSE", name: "Lazer", icon: "party-popper", color: "#d16fa8" },
  { kind: "EXPENSE", name: "Assinaturas", icon: "repeat", color: "#4fa3a3" },
  { kind: "EXPENSE", name: "Compras", icon: "shopping-bag", color: "#d16570" },
  { kind: "EXPENSE", name: "Outras despesas", icon: "circle-ellipsis", color: "#8a93a6" },
]);

// ───────────── Monthly sheet ─────────────

export const RECURRING_KINDS = ["EXPENSE", "SALARY"];
/** One-off lines a user can add to a month. */
export const ONE_OFF_KINDS = ["EXPENSE", "EXTRA_INCOME", "LOAN_RECEIVED"];
/** Largest month range a report can request. */
export const MAX_REPORT_MONTHS = 24;
