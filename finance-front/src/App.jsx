import { createBrowserRouter, Navigate, RouterProvider } from "react-router";
import { AuthProvider } from "@/auth/AuthProvider";
import { RequireAuth } from "@/auth/RequireAuth";
import { AppLayout } from "@/components/layout/AppLayout";
import { LoadingScreen } from "@/components/layout/LoadingScreen";
import { ToastProvider } from "@/components/ui/Toast";
import { NotFoundPage } from "@/pages/NotFoundPage";

/** Loads a route's component on demand (one chunk per screen). */
const page = (loader, exportName) => async () => ({ Component: (await loader())[exportName] });

// While a screen's code loads on the first visit: the logo loading screen.
const router = createBrowserRouter(
  [
  // Public presentation: always shown at "/", signed in or not (no personal data on it).
  { path: "/", lazy: page(() => import("@/pages/LandingPage"), "LandingPage") },
  { path: "/contato", lazy: page(() => import("@/pages/ContactPage"), "ContactPage") },
  // Signed-out screens.
  { path: "/login", lazy: page(() => import("@/pages/LoginPage"), "LoginPage") },
  { path: "/criar-conta", lazy: page(() => import("@/pages/SignupPage"), "SignupPage") },
  { path: "/esqueci-senha", lazy: page(() => import("@/pages/PasswordPages"), "ForgotPasswordPage") },
  { path: "/redefinir-senha", lazy: page(() => import("@/pages/PasswordPages"), "ResetPasswordPage") },
  // Links from the e-mails (work signed in or not).
  { path: "/confirmar-email", lazy: page(() => import("@/pages/EmailLinkPages"), "VerifyEmailPage") },
  { path: "/confirmar-novo-email", lazy: page(() => import("@/pages/EmailLinkPages"), "ConfirmEmailChangePage") },
  ...(import.meta.env.DEV
    ? [{
        path: "/dev/inicio/:month?",
        lazy: page(() => import("@/features/month/MonthLayoutPreview"), "MonthPreviewGate"),
        HydrateFallback: LoadingScreen,
        children: [{
          element: <AppLayout />,
          children: [{ index: true, lazy: page(() => import("@/features/month/MonthLayoutPreview"), "MonthLayoutPreview") }],
        }],
      }]
    : []),
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AppLayout />,
        HydrateFallback: LoadingScreen,
        children: [
          { path: "mes", lazy: page(() => import("@/features/month/MonthPage"), "MonthPage") },
          { path: "mes/:month", lazy: page(() => import("@/features/month/MonthPage"), "MonthPage") },
          { path: "dinheiro", lazy: page(() => import("@/features/accounts/AccountsPage"), "AccountsPage") },
          { path: "relatorios", lazy: page(() => import("@/features/reports/ReportsPage"), "ReportsPage") },
          { path: "ajuda", lazy: page(() => import("@/features/help/HelpPage"), "HelpPage") },
          // Set-up screens, used once in a while, live under Configurações.
          {
            path: "configuracoes",
            lazy: page(() => import("@/features/settings/SettingsLayout"), "SettingsLayout"),
            children: [
              { index: true, element: <Navigate to="/configuracoes/contas-fixas" replace /> },
              { path: "contas-fixas", lazy: page(() => import("@/features/recurring/RecurringPage"), "RecurringPage") },
              { path: "cartoes", lazy: page(() => import("@/features/cards/CardsPage"), "CardsPage") },
              { path: "emprestimos", lazy: page(() => import("@/features/loans/LoansPage"), "LoansPage") },
              { path: "contas", lazy: page(() => import("@/features/accounts/AccountsPage"), "ManageAccountsPage") },
              { path: "metas", lazy: page(() => import("@/features/settings/BudgetSettings"), "BudgetSettings") },
              { path: "telegram", lazy: page(() => import("@/features/settings/TelegramSettings"), "TelegramSettings") },
              { path: "instalar", lazy: page(() => import("@/features/settings/InstallSettings"), "InstallSettings") },
              { path: "perfil", lazy: page(() => import("@/features/settings/ProfileSettings"), "ProfileSettings") },
              { path: "seguranca", lazy: page(() => import("@/features/settings/SecuritySettings"), "SecuritySettings") },
              { path: "categorias", lazy: page(() => import("@/features/categories/CategoriesSettings"), "CategoriesSettings") },
              { path: "historico", lazy: page(() => import("@/features/settings/HistorySettings"), "HistorySettings") },
              { path: "usuarios", lazy: page(() => import("@/features/settings/UsersSettings"), "UsersSettings") },
            ],
          },
          // Old addresses.
          { path: "cartoes", element: <Navigate to="/configuracoes/cartoes" replace /> },
          { path: "emprestimos", element: <Navigate to="/configuracoes/emprestimos" replace /> },
          { path: "contas-fixas", element: <Navigate to="/configuracoes/contas-fixas" replace /> },
          { path: "dashboard", element: <Navigate to="/mes" replace /> },
          { path: "contas", element: <Navigate to="/dinheiro" replace /> },
          { path: "recorrencias", element: <Navigate to="/configuracoes/contas-fixas" replace /> },
          { path: "*", element: <NotFoundPage /> },
        ],
      },
    ],
  },
  ].map((route) => ({ HydrateFallback: LoadingScreen, ...route })),
);

export function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </ToastProvider>
  );
}
