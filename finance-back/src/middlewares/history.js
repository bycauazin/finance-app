import HistoryService from "../services/HistoryService.js";
import logger from "../services/logger.js";
import { changesOf, runWithHistory } from "../shared/history.js";

const READS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Records the request in the "Histórico" when it changes money data: the
 * DAO writes made while it runs are collected (shared/history.js) and, right
 * before the response goes out, saved as one action. Its id is sent in the
 * `X-History-Action` header, so the screen can offer "Desfazer" at once.
 * Failed requests (4xx/5xx) are not recorded: their transaction rolled back.
 */
export function recordHistory(req, res, next) {
  if (READS.has(req.method)) return next();
  return runWithHistory((context) => {
    const end = res.end;
    let finished = false;
    res.end = function endWithHistory(...args) {
      if (finished) return end.apply(this, args);
      finished = true;
      const userId = req.auth?.user?.id;
      const changes = changesOf(context);
      if (!userId || res.statusCode >= 400 || changes.length === 0) return end.apply(this, args);
      HistoryService.save(userId, changes)
        .then((id) => {
          if (id && !res.headersSent) res.setHeader("X-History-Action", id);
        })
        .catch((error) => logger.error("History not saved", { path: req.originalUrl, userId, error }))
        .finally(() => end.apply(this, args));
      return this;
    };
    next();
  });
}
