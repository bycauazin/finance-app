/**
 * Registers the bot with Telegram: the webhook (APP_ORIGIN/api/telegram/webhook,
 * protected by TELEGRAM_WEBHOOK_SECRET) and the "/" command menu.
 *
 *   npm run telegram:setup              uses .env.production (the live site)
 *   npm run telegram:setup -- --info    only shows the current webhook
 *
 * Run it again whenever the domain or the secret changes.
 */
// This script only talks to Telegram: it never hashes passwords or signs tokens, so the
// server secret is not needed here (.env.production usually does not have it).
process.env.AUTH_SECRET ??= "telegram-setup-does-not-use-the-auth-secret";
process.env.APP_ORIGIN ??= "https://financebycauazin.vercel.app";
const { env } = await import("../src/config/env.js");
const { telegramApi } = await import("../src/services/telegram/telegramApi.js");

if (!env.TELEGRAM_BOT_TOKEN) {
  console.error("TELEGRAM_BOT_TOKEN is not set.");
  process.exit(1);
}

if (process.argv.includes("--info")) {
  const info = await telegramApi.getWebhookInfo();
  console.log({ url: info.url || "(none)", pending: info.pending_update_count, lastError: info.last_error_message ?? null });
  process.exit(0);
}

if (!env.APP_ORIGIN.startsWith("https://")) {
  console.error(`APP_ORIGIN must be the public https address (now: ${env.APP_ORIGIN}). Telegram cannot reach localhost.`);
  process.exit(1);
}

const url = `${env.APP_ORIGIN}/api/telegram/webhook`;
await telegramApi.setWebhook(url, env.TELEGRAM_WEBHOOK_SECRET);
await telegramApi.setCommands([
  { command: "hoje", description: "Quanto gastei hoje" },
  { command: "entradas", description: "Quanto entrou hoje" },
  { command: "saldo", description: "Saldo das contas" },
  { command: "ajuda", description: "Como lançar pelo bot" },
  { command: "desconectar", description: "Desligar este chat do Finance" },
]);
console.log(`Webhook set: ${url}`);
console.log("Commands set: /hoje /entradas /saldo /ajuda /desconectar");
