/**
 * All forms, grouped by resource. Explicit imports (no filesystem
 * auto-import): routes use forms.account.Create.validate.
 */
import ChangeEmail from "./auth/ChangeEmail.js";
import ChangePassword from "./auth/ChangePassword.js";
import EmailOnly from "./auth/EmailOnly.js";
import Login from "./auth/Login.js";
import LoginTwoFactor from "./auth/LoginTwoFactor.js";
import SecurityCode from "./security/Code.js";
import SecurityCurrentPassword from "./security/CurrentPassword.js";
import SecurityDeleteAccount from "./security/DeleteAccount.js";
import SecurityPasswordAndCode from "./security/PasswordAndCode.js";
import SecuritySessionById from "./security/SessionById.js";
import Register from "./auth/Register.js";
import ResetPassword from "./auth/ResetPassword.js";
import TokenOnly from "./auth/TokenOnly.js";
import UpdateProfile from "./auth/UpdateProfile.js";
import AccountCreate from "./account/Create.js";
import AccountList from "./account/List.js";
import AccountUpdate from "./account/Update.js";
import AccountAdjust from "./account/Adjust.js";
import AccountBenefitCredit from "./account/BenefitCredit.js";
import AccountEntries from "./account/Entries.js";
import AccountTransfer from "./account/Transfer.js";
import CardCreate from "./card/Create.js";
import CardCreatePurchase from "./card/CreatePurchase.js";
import CardList from "./card/List.js";
import CardUpdate from "./card/Update.js";
import CardUpdatePurchase from "./card/UpdatePurchase.js";
import DebtCreate from "./debt/Create.js";
import DebtPay from "./debt/Pay.js";
import DebtUpdate from "./debt/Update.js";
import LoanCreate from "./loan/Create.js";
import LoanUpdate from "./loan/Update.js";
import CategoryCreate from "./category/Create.js";
import CategoryList from "./category/List.js";
import CategoryUpdate from "./category/Update.js";
import MonthAdvance from "./month/Advance.js";
import MonthAdvanceById from "./month/AdvanceById.js";
import MonthCreateItem from "./month/CreateItem.js";
import MonthGet from "./month/Get.js";
import MonthPayItem from "./month/PayItem.js";
import MonthRange from "./month/Range.js";
import MonthUpdateItem from "./month/UpdateItem.js";
import RecurringCreate from "./recurring/Create.js";
import RecurringEnd from "./recurring/End.js";
import RecurringList from "./recurring/List.js";
import RecurringUpdate from "./recurring/Update.js";
import ById from "./shared/ById.js";
import Prepay from "./shared/Prepay.js";
import PrepaymentById from "./shared/PrepaymentById.js";

const forms = {
  shared: { ById },
  auth: { Login, LoginTwoFactor, Register, EmailOnly, TokenOnly, ResetPassword, UpdateProfile, ChangePassword, ChangeEmail },
  security: {
    CurrentPassword: SecurityCurrentPassword,
    Code: SecurityCode,
    PasswordAndCode: SecurityPasswordAndCode,
    DeleteAccount: SecurityDeleteAccount,
    SessionById: SecuritySessionById,
  },
  account: {
    List: AccountList,
    Create: AccountCreate,
    Update: AccountUpdate,
    Transfer: AccountTransfer,
    Adjust: AccountAdjust,
    BenefitCredit: AccountBenefitCredit,
    Entries: AccountEntries,
    ById,
  },
  card: { List: CardList, Create: CardCreate, Update: CardUpdate, CreatePurchase: CardCreatePurchase, UpdatePurchase: CardUpdatePurchase, Prepay, PrepaymentById, ById },
  loan: { Create: LoanCreate, Update: LoanUpdate, Prepay, PrepaymentById, ById },
  debt: { Create: DebtCreate, Update: DebtUpdate, Pay: DebtPay, ById },
  category: { List: CategoryList, Create: CategoryCreate, Update: CategoryUpdate, ById },
  recurring: { List: RecurringList, Create: RecurringCreate, Update: RecurringUpdate, End: RecurringEnd, ById },
  month: { Get: MonthGet, Range: MonthRange, CreateItem: MonthCreateItem, UpdateItem: MonthUpdateItem, PayItem: MonthPayItem, Advance: MonthAdvance, AdvanceById: MonthAdvanceById, ById },
};

export default forms;
