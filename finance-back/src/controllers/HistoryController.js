import HistoryService from "../services/HistoryService.js";
import { BaseController } from "./BaseController.js";

/** "Histórico": the latest actions on money data, each one undoable. */
class HistoryController extends BaseController {
  get routes() {
    return {
      base: "/history",
      undo: "/history/:id/undo",
      undoFrom: "/history/:id/undo-from",
    };
  }

  list() {
    return async (req, res) => this.ok(res, await HistoryService.list(this.userId(req)));
  }

  undo() {
    return async (req, res) => this.ok(res, await HistoryService.undo(this.userId(req), req.validated.params.id));
  }

  undoFrom() {
    return async (req, res) => this.ok(res, await HistoryService.undoFrom(this.userId(req), req.validated.params.id));
  }
}

export default new HistoryController();
