import { z } from "zod";

const GENERATE_SECRET = `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`;

/** Only the test suite runs without its own secret. */
const TEST_AUTH_SECRET = "test-only-secret-never-use-this-outside-the-test-suite";

const schema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().positive().default(3333),
    DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
    /** Origin of the web app (finance-front). Mutating requests from other origins are rejected; e-mail links point here. */
    APP_ORIGIN: z.url().default("http://localhost:5173"),
    /** Set when running behind a reverse proxy (Nginx, Render, Railway…), so req.ip is the client IP. */
    TRUST_PROXY: z
      .enum(["true", "false"])
      .default("false")
      .transform((v) => v === "true"),
    /**
     * Server secret (at least 32 characters). It is mixed into every password
     * hash (pepper) and signs the session and e-mail link tokens, so a copy of
     * the database alone is useless. Never change it: passwords stop working.
     */
    AUTH_SECRET: z.string().optional(),
    /** "false" closes the public sign-up page (accounts only through `npm run user:create`). */
    SIGNUP_ENABLED: z
      .enum(["true", "false"])
      .default("true")
      .transform((v) => v === "true"),
    /** "console" prints e-mails in the terminal (development); "resend" sends them for real. */
    MAIL_PROVIDER: z.enum(["console", "resend"]).default("console"),
    RESEND_API_KEY: z.string().optional(),
    /** Sender shown in the e-mails, e.g. "Finance <nao-responda@seudominio.com.br>". */
    MAIL_FROM: z.string().default("Finance <onboarding@resend.dev>"),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV !== "test" && (!data.AUTH_SECRET || data.AUTH_SECRET.length < 32)) {
      ctx.addIssue({
        code: "custom",
        path: ["AUTH_SECRET"],
        message: `missing or shorter than 32 characters. Generate one with:\n      ${GENERATE_SECRET}\n    and paste it in .env as AUTH_SECRET="..."`,
      });
    }
    if (data.MAIL_PROVIDER === "resend" && !data.RESEND_API_KEY) {
      ctx.addIssue({ code: "custom", path: ["RESEND_API_KEY"], message: "required when MAIL_PROVIDER=resend" });
    }
  });

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  const details = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n");
  throw new Error(`Invalid environment configuration:\n${details}\nCopy .env.example to .env and fill it in.`);
}

export const env = Object.freeze({
  ...parsed.data,
  AUTH_SECRET: parsed.data.AUTH_SECRET ?? TEST_AUTH_SECRET,
  isProduction: parsed.data.NODE_ENV === "production",
  isTest: parsed.data.NODE_ENV === "test",
});
