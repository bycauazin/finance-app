import { Router } from "express";
import accounts from "./accounts.js";
import admin from "./admin.js";
import auth from "./auth.js";
import cards from "./cards.js";
import categories from "./categories.js";
import debts from "./debts.js";
import history from "./history.js";
import { recordHistory } from "../middlewares/history.js";
import loans from "./loans.js";
import months from "./months.js";
import recurring from "./recurring.js";
import security from "./security.js";
import telegram from "./telegram.js";
import wishes from "./wishes.js";

/** All /api/v1 routes. Each file only connects auth → Form → Controller. */
const router = Router();

router.use(auth);
router.use(security);
router.use(telegram);
router.use(admin);
router.use(history);
// From here on, every request that changes money data goes to the Histórico (login/security above do not).
router.use(recordHistory);
router.use(accounts);
router.use(categories);
router.use(recurring);
router.use(months);
router.use(cards);
router.use(loans);
router.use(debts);
router.use(wishes);

export default router;
