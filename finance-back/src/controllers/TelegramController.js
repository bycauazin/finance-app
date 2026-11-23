import { timingSafeEqual } from "node:crypto";
import { env } from "../config/env.js";
import TelegramService from "../services/telegram/TelegramService.js";
import { BaseController } from "./BaseController.js";

const sameSecret = (a, b) => {
  const x = Buffer.from(String(a ?? ""));
  const y = Buffer.from(String(b ?? ""));
  return x.length === y.length && timingSafeEqual(x, y);
};

class TelegramController extends BaseController {
  get routes() {
    return { telegram: "/telegram", link: "/telegram/link" };
  }

  status() {
    return async (req, res) => this.ok(res, await TelegramService.status(this.userId(req)));
  }

  createLink() {
    return async (req, res) => this.created(res, await TelegramService.createLink(this.userId(req)));
  }

  unlink() {
    return async (req, res) => {
      await TelegramService.unlink(this.userId(req));
      return this.noContent(res);
    };
  }

  /**
   * POST /api/telegram/webhook — called by Telegram, not by the browser (no
   * session, no CSRF). Only requests carrying the secret registered with
   * setWebhook get in. Answers 200 after handling, so on Vercel the work
   * finishes before the function stops; failures are answered in the chat.
   */
  webhook() {
    return async (req, res) => {
      if (!TelegramService.enabled || !env.TELEGRAM_WEBHOOK_SECRET || !sameSecret(req.get("x-telegram-bot-api-secret-token"), env.TELEGRAM_WEBHOOK_SECRET)) {
        return res.status(401).end();
      }
      await TelegramService.handleUpdate(req.body ?? {});
      return res.status(200).json({ ok: true });
    };
  }
}

export default new TelegramController();
