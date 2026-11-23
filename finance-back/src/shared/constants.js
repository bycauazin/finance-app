/**
 * Domain constants shared by forms, services and DAOs.
 * No imports from other layers, no process.env (see src/shared/README.md).
 */

// ───────────── Auth ─────────────

/** A session unused for this long ends (idle limit). */
export const SESSION_TTL_DAYS = 30;
/** Sessions are extended when less than this many days remain (sliding expiration). */
export const SESSION_RENEW_THRESHOLD_DAYS = 15;
/** No session lives longer than this, even if used every day: then sign in again. */
export const SESSION_MAX_LIFETIME_DAYS = 90;
/** "Last access" of a session is updated at most this often (one write per hour). */
export const SESSION_TOUCH_MINUTES = 60;

/**
 * Demonstration accounts: anyone can open one from the login screen. Each
 * visitor gets their own copy of a fictional person, deleted when they leave
 * or after DEMO_LIFETIME_HOURS. `.invalid` is a reserved domain (no e-mail can
 * reach it) and the password is random, so a demo is never signed in to with
 * a password.
 */
export const DEMO_EMAIL_DOMAIN = "finance.invalid";
export const DEMO_NAME = "Júlia Andrade";
export const DEMO_LIFETIME_HOURS = 24;
/** Demos alive at once; opening one more removes the oldest. */
export const DEMO_MAX_ACCOUNTS = 30;
/** Demos one IP can open per window. */
export const DEMO_MAX_PER_IP = 6;
export const DEMO_WINDOW_MINUTES = 60;

/** True for the address of a demonstration account. */
export const isDemoEmail = (email) => typeof email === "string" && email.endsWith(`@${DEMO_EMAIL_DOMAIN}`);

/** Requests per client IP per minute across the whole API. */
export const API_RATE_LIMIT_PER_MINUTE = 120;

/** Two-step verification. */
export const TWO_FACTOR_LOGIN_TTL_MINUTES = 10;
export const TWO_FACTOR_MAX_FAILURES = 5;
export const TWO_FACTOR_WINDOW_MINUTES = 15;
export const RECOVERY_CODE_COUNT = 10;

/** Login rate limits (failed attempts within the window). */
export const LOGIN_WINDOW_MINUTES = 15;
export const LOGIN_MAX_FAILURES_PER_EMAIL = 5;
export const LOGIN_MAX_FAILURES_PER_IP = 30;

export const PASSWORD_MIN_LENGTH = 10;

/** How long each e-mail link works. */
export const EMAIL_VERIFY_TTL_MINUTES = 24 * 60;
export const PASSWORD_RESET_TTL_MINUTES = 30;
export const EMAIL_CHANGE_TTL_MINUTES = 60;

/** Limits for actions that send e-mails or create accounts (per window). */
export const EMAIL_ACTION_WINDOW_MINUTES = 15;
export const EMAIL_ACTION_MAX_PER_ADDRESS = 3;
export const EMAIL_ACTION_MAX_PER_IP = 20;
export const SIGNUP_WINDOW_MINUTES = 60;
export const SIGNUP_MAX_PER_IP = 5;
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

export const CATEGORY_KINDS = ["INCOME", "EXPENSE", "WISH"];

/**
 * Categories created for every new user, in groups (a group may have
 * subcategories). Users can rename, archive or add more. Only "Dívidas e
 * empréstimos" is looked up by name (automatic lines of debts and loans).
 * Icons are Lucide names.
 */
export const DEFAULT_CATEGORIES = Object.freeze([
  { kind: "INCOME", name: "Salário", icon: "briefcase", color: "#4f9d7e" },
  { kind: "INCOME", name: "Freelancer", icon: "laptop", color: "#578cff" },
  { kind: "INCOME", name: "Serviços", icon: "wrench", color: "#7b8cde" },
  { kind: "INCOME", name: "Reembolsos", icon: "rotate-ccw", color: "#5aa9b8" },
  { kind: "INCOME", name: "Rendimentos", icon: "trending-up", color: "#6cae5a" },
  { kind: "INCOME", name: "Outros", icon: "plus-circle", color: "#8a93a6" },
  // Specific enough to show where the money leaks (delivery vs market, Uber…).
  {
    kind: "EXPENSE",
    name: "Alimentação",
    icon: "utensils",
    color: "#e0843c",
    children: [
      { name: "Mercado", icon: "shopping-cart", color: "#6cae5a" },
      { name: "Lanches e delivery", icon: "utensils", color: "#e0843c" },
    ],
  },
  {
    kind: "EXPENSE",
    name: "Transporte",
    icon: "bus",
    color: "#4fb3c8",
    children: [
      { name: "Uber e 99", icon: "car", color: "#4fb3c8" },
      { name: "Combustível", icon: "fuel", color: "#5b8fd1" },
    ],
  },
  { kind: "EXPENSE", name: "Moradia", icon: "house", color: "#c77d4f", children: [{ name: "Contas da casa", icon: "lightbulb", color: "#d4a03f" }] },
  { kind: "EXPENSE", name: "Saúde", icon: "heart-pulse", color: "#2ba39a" },
  { kind: "EXPENSE", name: "Cuidados pessoais", icon: "scissors", color: "#b07fc7" },
  { kind: "EXPENSE", name: "Educação", icon: "graduation-cap", color: "#7b8cde" },
  { kind: "EXPENSE", name: "Lazer", icon: "party-popper", color: "#d16fa8" },
  { kind: "EXPENSE", name: "Assinaturas", icon: "repeat", color: "#4fa3a3" },
  { kind: "EXPENSE", name: "Compras", icon: "shopping-bag", color: "#d16570" },
  { kind: "EXPENSE", name: "Família", icon: "user-round", color: "#c98a5a" },
  { kind: "EXPENSE", name: "Dívidas e empréstimos", icon: "hand-coins", color: "#8b6fd1" },
  { kind: "EXPENSE", name: "Outros", icon: "circle-ellipsis", color: "#8a93a6" },
  { kind: "WISH", name: "Casa", icon: "house", color: "#c77d4f" },
  { kind: "WISH", name: "Utilidade", icon: "wrench", color: "#578cff" },
  { kind: "WISH", name: "Saúde", icon: "heart-pulse", color: "#2ba39a" },
  { kind: "WISH", name: "Esporte", icon: "dumbbell", color: "#4f9d7e" },
  { kind: "WISH", name: "Tecnologia", icon: "laptop", color: "#5b8fd1" },
  { kind: "WISH", name: "Lazer", icon: "party-popper", color: "#d16fa8" },
  { kind: "WISH", name: "Educação", icon: "graduation-cap", color: "#7b8cde" },
  { kind: "WISH", name: "Viagem", icon: "plane", color: "#4fa3a3" },
  { kind: "WISH", name: "Outros", icon: "circle-ellipsis", color: "#8a93a6" },
]);

// ───────────── Monthly sheet ─────────────

export const RECURRING_KINDS = ["EXPENSE", "SALARY"];
/** One-off lines a user can add to a month. */
export const ONE_OFF_KINDS = ["EXPENSE", "EXTRA_INCOME", "LOAN_RECEIVED"];
/** Largest month range a report can request. */
export const MAX_REPORT_MONTHS = 24;
