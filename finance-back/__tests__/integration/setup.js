import { config } from "dotenv";

// Runs before each test file's imports: point the app at the test database.
config({ quiet: true });
process.env.NODE_ENV = "test";
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.APP_ORIGIN = "http://localhost:5173";
// Tests never read the developer's secret or send real e-mails.
delete process.env.AUTH_SECRET;
process.env.MAIL_PROVIDER = "console";
process.env.SIGNUP_ENABLED = "true";
// The Telegram bot runs against a fake API in tests (telegramApi is mocked); never the real bot or the AI.
process.env.TELEGRAM_BOT_TOKEN = "test-token";
process.env.TELEGRAM_BOT_USERNAME = "test_finance_bot";
process.env.TELEGRAM_WEBHOOK_SECRET = "test-webhook-secret-0123456789abcdef";
delete process.env.ANTHROPIC_API_KEY;
delete process.env.GEMINI_API_KEY;
