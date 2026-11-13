import CategoryService from "../services/CategoryService.js";
import { BaseController } from "./BaseController.js";

class CategoryController extends BaseController {
  get routes() {
    return { base: "/categories", id: "/categories/:id" };
  }

  list() {
    return async (req, res) => this.ok(res, await CategoryService.list(this.userId(req), req.validated.query));
  }

  create() {
    return async (req, res) => this.created(res, await CategoryService.create(this.userId(req), req.validated.body));
  }

  update() {
    return async (req, res) => this.ok(res, await CategoryService.update(this.userId(req), req.validated.params.id, req.validated.body));
  }

  remove() {
    return async (req, res) => {
      await CategoryService.remove(this.userId(req), req.validated.params.id);
      this.noContent(res);
    };
  }
}

export default new CategoryController();
