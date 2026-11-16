import { Router } from "express";
import accounts from "./accounts.js";
import auth from "./auth.js";
import cards from "./cards.js";
import categories from "./categories.js";
import debts from "./debts.js";
import loans from "./loans.js";
import months from "./months.js";
import recurring from "./recurring.js";
import security from "./security.js";

/** All /api/v1 routes. Each file only connects auth → Form → Controller. */
const router = Router();

router.use(auth);
router.use(security);
router.use(accounts);
router.use(categories);
router.use(recurring);
router.use(months);
router.use(cards);
router.use(loans);
router.use(debts);

export default router;
