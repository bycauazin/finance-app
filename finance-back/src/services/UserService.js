import CategoryDao from "../daos/CategoryDao.js";
import UserDao from "../daos/UserDao.js";
import { withTransaction } from "../database/transaction.js";
import { DEFAULT_CATEGORIES } from "../shared/constants.js";
import { ConflictError, isUniqueViolation } from "../shared/errors.js";
import AuditService from "./AuditService.js";
import PasswordService from "./security/PasswordService.js";

class UserService {
  /**
   * Creates a user with settings and default categories, atomically.
   * There is no public sign-up: used by the `user:create` script.
   * @param {{ email: string, name: string, password: string, role?: "ADMIN" | "USER" }} input (validated)
   */
  async create({ email, name, password, role = "USER" }) {
    const passwordHash = await PasswordService.hash(password);
    try {
      return await withTransaction(async (tx) => {
        const user = await UserDao.createWithSettings({ email, name, passwordHash, role }, { tx });
        await CategoryDao.createManyForUser(user.id, DEFAULT_CATEGORIES.map((c, i) => ({ ...c, sortOrder: i })), { tx });
        await AuditService.record({ userId: user.id, action: "user.created", entityType: "user", entityId: user.id }, { tx });
        return { id: user.id, email: user.email, name: user.name, role: user.role };
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictError("Já existe um usuário com esse e-mail.");
      throw error;
    }
  }
}

export default new UserService();
