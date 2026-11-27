import { CircleHelp, CreditCard, Gauge, HandCoins, History, Repeat, Send, ShieldCheck, Smartphone, Tags, UserRound, Users, Wallet } from "lucide-react";
import { useEffect, useRef } from "react";
import { NavLink, Outlet, useLocation } from "react-router";
import { useAuth } from "@/auth/AuthProvider";
import { cn } from "@/lib/cn";

/** Set-up screens: things you register once and touch now and then. */
const TABS = [
  { to: "/configuracoes/contas-fixas", label: "Contas fixas", icon: Repeat },
  { to: "/configuracoes/cartoes", label: "Cartões", icon: CreditCard },
  { to: "/configuracoes/emprestimos", label: "Empréstimos", icon: HandCoins },
  { to: "/configuracoes/contas", label: "Contas e caixinhas", icon: Wallet },
  { to: "/configuracoes/metas", label: "Metas", icon: Gauge },
  { to: "/configuracoes/telegram", label: "Telegram", icon: Send },
  { to: "/configuracoes/instalar", label: "Instalar app", icon: Smartphone },
  { to: "/configuracoes/perfil", label: "Perfil e senha", icon: UserRound },
  { to: "/configuracoes/seguranca", label: "Segurança", icon: ShieldCheck },
  { to: "/configuracoes/categorias", label: "Categorias", icon: Tags },
  { to: "/configuracoes/historico", label: "Histórico", icon: History },
];

/** Admins only: new sign-ups wait here to be let in. */
const ADMIN_TABS = [{ to: "/configuracoes/usuarios", label: "Usuários", icon: Users }];

export function SettingsLayout() {
  const { user } = useAuth();
  const tabs = user?.role === "ADMIN" && !user?.demo ? [...TABS, ...ADMIN_TABS] : TABS;
  const { pathname } = useLocation();
  const navRef = useRef(null);
  // Phone row: keep the open tab in view (Telegram, Histórico… sit past the screen's edge).
  useEffect(() => {
    const nav = navRef.current;
    const active = nav?.querySelector("a[aria-current=page]");
    if (nav && active && nav.scrollWidth > nav.clientWidth) nav.scrollTo({ left: active.offsetLeft - 16, behavior: "smooth" });
  }, [pathname]);
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="label">Configurações</p>
          <p className="mt-1 text-[14px] text-muted">Cadastros que você mexe de vez em quando. No dia a dia, use os botões da tela do Mês.</p>
        </div>
        <NavLink to="/ajuda" className="inline-flex items-center gap-1.5 text-[13px] font-[540] text-accent hover:underline">
          <CircleHelp className="size-4" aria-hidden /> Como usar
        </NavLink>
      </div>
      {/* Phone: one row that scrolls sideways. From md up: a column on the left, the screen on the right. */}
      <div className="flex flex-col gap-6 md:grid md:grid-cols-[210px_minmax(0,1fr)] md:items-start md:gap-8">
        <nav
          ref={navRef}
          aria-label="Seções de configurações"
          className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 md:sticky md:top-24 md:overflow-visible [&::-webkit-scrollbar]:hidden"
        >
          <ul className="flex w-max gap-1 rounded-sm bg-sunk p-1 md:w-full md:flex-col">
            {tabs.map((tab) => (
              <li key={tab.to}>
                <NavLink
                  to={tab.to}
                  className={({ isActive }) =>
                    cn(
                      "flex items-center gap-2 rounded-sm px-3 py-2 text-[13.5px] whitespace-nowrap transition-colors",
                      isActive ? "bg-paper font-[580] text-ink shadow-sm" : "text-muted hover:text-ink",
                    )
                  }
                >
                  <tab.icon className="size-4 shrink-0" aria-hidden />
                  {tab.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <div className="min-w-0">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
