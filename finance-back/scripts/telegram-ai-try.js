/**
 * Tries the bot's AI fallback with real calls (costs a fraction of a cent per phrase).
 *   npm run telegram:ai-try                       the sample phrases below
 *   npm run telegram:ai-try -- "gatei 35 no amoço" your own phrase
 * Uses fictional card/account names; reads nothing from the database.
 */
const { interpret, aiEnabled, aiProvider } = await import("../src/services/telegram/ai.js");
const { todayIn } = await import("../src/utils/dateUtils.js");

if (!aiEnabled()) {
  console.error("Set GEMINI_API_KEY (or ANTHROPIC_API_KEY) in .env");
  process.exit(1);
}
console.log(`AI: ${aiProvider()}
`);

const phrases = process.argv.slice(2).length
  ? process.argv.slice(2)
  : [
      "gatei trinta e cinco no amoço",
      "segunda passada paguei 50 de gasolina",
      "vendi minha bike por 300",
      "pão e leite deu 18",
      "almocei, foi 32 conto no catão",
      "tenis 450 em 3x no nubank",
      "qnto q eu tenho na conta",
      "bom dia!",
      "gastei 20 no uber e 15 no café",
    ];

const ctx = { today: todayIn(), cards: [{ id: "c1", name: "Nubank" }, { id: "c2", name: "Inter" }], accounts: [{ id: "a1", name: "Caixa" }] };
for (const text of phrases) {
  const started = Date.now();
  const r = await interpret(text, ctx);
  const ms = Date.now() - started;
  const shown = !r
    ? "não entendeu"
    : r.type === "query"
      ? `consulta: ${r.query}${r.date ? ` · ${r.date}` : ""}`
      : `${r.kind === "EXPENSE" ? "saída" : "entrada"} R$ ${(r.amountCents / 100).toFixed(2)} · ${r.description} · ${r.date} · ${r.method === "card" ? `cartão ${r.cardId ?? "?"} ${r.installments}x` : `conta ${r.accountId ?? "principal"}`}`;
  console.log(`${text.padEnd(42)} → ${shown}  (${ms} ms)`);
}
