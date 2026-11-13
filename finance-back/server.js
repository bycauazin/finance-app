import { createApp } from "./src/app.js";
import { env } from "./src/config/env.js";
import { prisma } from "./src/database/prisma.js";
import logger from "./src/services/logger.js";

const app = createApp();

const server = app.listen(env.PORT, () => {
  logger.info("finance-back listening", { port: env.PORT, env: env.NODE_ENV });
});

function shutdown(signal) {
  logger.info("Shutting down", { signal });
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
