import { CircleHelp, Compass, Globe, LogOut, Presentation, Settings } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { useAuth } from "@/auth/AuthProvider";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Menu } from "@/components/ui/Menu";
import { useToast } from "@/components/ui/Toast";
import { HelpLauncher, TourProvider, useTour } from "@/features/tour/Tour";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { usePrivacy } from "@/lib/privacy";
import { useTheme } from "@/lib/theme";
import { Brand } from "./Brand";
import { NAV_ITEMS } from "./navigation";
import { PrivacyToggle } from "./PrivacyToggle";
import { ThemeToggle } from "./ThemeToggle";

/** E-mail of the admin who opened the demo on this device, to fill the login when going back. */
const DEMO_RETURN_KEY = "finance-demo-return";

function rememberReturn(email) {
  try {
    sessionStorage.setItem(DEMO_RETURN_KEY, email);
  } catch {
    /* private mode: the login just starts empty */
  }
}

function returnEmail() {
  try {
    return sessionStorage.getItem(DEMO_RETURN_KEY) ?? "";
  } catch {
    return "";
  }
}

/** Leaving the demo: sign out of it and sign back in with the password. */
function useLeaveDemo() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  return async () => {
    await logout();
    navigate("/login", { replace: true, state: { email: returnEmail(), notice: "Você saiu da conta de demonstração. Entre com sua senha para voltar à sua conta." } });
  };
}

/** Admin only: rebuilds the fictional account and switches this device to it. */
function OpenDemoDialog({ onClose }) {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const [loading, setLoading] = useState(false);

  async function open() {
    setLoading(true);
    try {
      rememberReturn(user.email);
      const res = await api("/me/demo", { method: "POST" });
      setUser(res.data.user);
      // Full reload: nothing from the real account stays in memory.
      window.location.assign("/mes");
    } catch (error) {
      toast.error(error.message);
      setLoading(false);
    }
  }

  return (
    <Dialog
      open
      onClose={loading ? () => {} : onClose}
      title="Abrir a conta de demonstração"
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={loading}>
            Cancelar
          </Button>
          <Button onClick={open} loading={loading}>
            <Presentation className="size-4" aria-hidden /> Abrir demonstração
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3 text-sm text-ink-2">
        <p>Uma conta com dados fictícios e alguns meses de histórico, para mostrar o Finance sem expor os seus números. Ela é recriada do zero a cada vez.</p>
        <p className="rounded-[8px] bg-warn-soft px-3 py-2 text-warn">
          Você sai da sua conta neste aparelho. Para voltar, toque em “Voltar para minha conta” e entre com a sua senha. Assim, quem estiver com o celular não chega aos seus dados.
        </p>
      </div>
    </Dialog>
  );
}

/** Shown on every screen of the demo account. */
function DemoBanner() {
  const leave = useLeaveDemo();
  return (
    <div className="border-b border-warn/30 bg-warn-soft text-warn">
      <div className="mx-auto flex max-w-[1080px] flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2 text-[13px] sm:px-6">
        <span className="flex items-center gap-2 font-[560]">
          <Presentation className="size-4 shrink-0" aria-hidden /> Conta de demonstração · dados fictícios
        </span>
        <button type="button" onClick={leave} className="font-[620] underline underline-offset-2 hover:no-underline">
          Voltar para minha conta
        </button>
      </div>
    </div>
  );
}

function UserMenu() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const leaveDemo = useLeaveDemo();
  const [demoDialog, setDemoDialog] = useState(false);
  const tour = useTour();
  const initials = user?.name?.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  const items = [
    { label: "Tour pelo Finance", icon: Compass, onSelect: tour.start },
    { label: "Como usar", icon: CircleHelp, onSelect: () => navigate("/ajuda") },
    { label: "Configurações", icon: Settings, onSelect: () => navigate("/configuracoes") },
    { label: "Página de apresentação", icon: Globe, onSelect: () => navigate("/") },
    ...(user?.role === "ADMIN" && !user?.demo ? [{ label: "Conta de demonstração", icon: Presentation, onSelect: () => setDemoDialog(true) }] : []),
    user?.demo
      ? { label: "Voltar para minha conta", icon: LogOut, danger: true, onSelect: leaveDemo }
      : {
          label: "Sair",
          icon: LogOut,
          danger: true,
          onSelect: async () => {
            await logout();
            navigate("/login", { replace: true });
          },
        },
  ];
  return (
    <>
      {demoDialog && <OpenDemoDialog onClose={() => setDemoDialog(false)} />}
      <UserMenuButton items={items} initials={initials} name={user?.name} />
    </>
  );
}

function UserMenuButton({ items, initials, name }) {
  return (
    <Menu
      items={items}
      trigger={(props) => (
        <button
          type="button"
          onClick={props.toggle}
          aria-expanded={props["aria-expanded"]}
          aria-haspopup="menu"
          aria-label={`Conta de ${name}`}
          className="group flex items-center gap-1.5 rounded-full py-0.5 pr-0.5 pl-0.5 active:scale-95"
        >
          <span className="grid size-9 place-items-center rounded-full bg-accent text-[13px] font-[650] text-accent-ink transition-transform group-hover:scale-105">{initials}</span>
          {/* small caret: there are more options here */}
          <svg
            viewBox="0 0 10 6"
            className={cn("h-[6px] w-[10px] text-muted transition-[transform,color] duration-300 group-hover:text-ink", props["aria-expanded"] && "rotate-180 text-ink")}
            aria-hidden
          >
            <path d="M0 0h10L5 6z" fill="currentColor" />
          </svg>
        </button>
      )}
    />
  );
}

/** Desktop sections with a pill that slides to the active one. */
function DesktopNav() {
  const { pathname } = useLocation();
  const listRef = useRef(null);
  const [pill, setPill] = useState(null);

  useLayoutEffect(() => {
    const measure = () => {
      const list = listRef.current;
      const active = list?.querySelector("a[aria-current=page]");
      if (!active) return setPill(null);
      // Relative to the list (the link sits inside a positioned <li>).
      const box = list.getBoundingClientRect();
      const r = active.getBoundingClientRect();
      setPill({ left: r.left - box.left, width: r.width });
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [pathname]);

  return (
    <nav aria-label="Principal" className="hidden flex-1 md:block">
      <ul ref={listRef} data-tour="nav" className="relative flex w-fit items-center gap-0.5">
        {pill && (
          <span
            className="absolute inset-y-0 rounded-[8px] bg-accent-soft transition-[left,width] duration-300 ease-out-soft"
            style={{ left: pill.left, width: pill.width }}
            aria-hidden
          />
        )}
        {NAV_ITEMS.map((item) => (
          <li key={item.to} className="relative">
            <NavLink
              to={item.to}
              className={({ isActive }) =>
                cn(
                  "group flex items-center gap-2 rounded-[8px] px-3 py-1.5 text-[13.5px] font-[520] transition-colors duration-200",
                  isActive ? "text-accent" : "text-muted hover:text-ink",
                )
              }
            >
              <item.icon className="size-4 transition-transform duration-300 group-hover:-translate-y-px group-hover:scale-110" aria-hidden />
              {item.label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** The guided tour wraps the shell; it opens by itself for a new account. */
export function AppLayout() {
  const { user } = useAuth();
  return (
    <TourProvider autoStart={!!user && !user.onboardingCompletedAt && !user.demo}>
      <AppShell />
    </TourProvider>
  );
}

/**
 * Shell, phone first: a slim top bar and a tab bar docked at the bottom.
 * From md up the same sections move to the top bar and the content widens.
 */
function AppShell() {
  useTheme(); // re-render toggles when the theme changes
  // Amounts are formatted with the privacy flag: redraw the page when it flips.
  const [hidden] = usePrivacy();
  const { pathname } = useLocation();
  // Month tabs (/mes/2026-12) slide on their own; only a new section replays the cascade.
  const section = pathname.split("/").slice(0, pathname.startsWith("/configuracoes") ? 3 : 2).join("/");
  const { user } = useAuth();
  return (
    <div className="min-h-dvh">
      {user?.demo && <DemoBanner />}
      <a href="#conteudo" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-ink focus:px-3 focus:py-2 focus:text-paper">
        Pular para o conteúdo
      </a>

      <header className="sticky top-0 z-30 border-b border-rule bg-bg">
        <div className="mx-auto flex h-14 max-w-[1080px] items-center gap-6 px-4 sm:px-6 md:h-16">
          <NavLink to="/mes" aria-label="Finance — início">
            <Brand />
          </NavLink>

          <DesktopNav />

          <div className="ml-auto flex items-center gap-2">
            <span data-tour="privacy" className="inline-flex">
              <PrivacyToggle />
            </span>
            <ThemeToggle />
            <UserMenu />
          </div>
        </div>
      </header>

      <main id="conteudo" className="mx-auto w-full max-w-[1080px] px-4 pt-5 pb-[calc(8rem+env(safe-area-inset-bottom))] sm:px-6 md:pt-9 md:pb-20">
        <div key={`${section}|${hidden}`} data-tour="page" className="page-enter">
          <Outlet />
        </div>
      </main>

      {/* Phone navigation: tab bar docked at the bottom */}
      <nav aria-label="Principal" className="fixed inset-x-0 bottom-0 z-30 border-t border-rule bg-paper md:hidden">
        <ul data-tour="nav" className="grid grid-cols-4 pb-[env(safe-area-inset-bottom)]">
          {NAV_ITEMS.map((item) => (
            <li key={item.to}>
              <NavLink
                to={item.to}
                className={({ isActive }) =>
                  cn("relative flex h-[60px] flex-col items-center justify-center gap-1 text-[11.5px] font-[520] transition-colors active:bg-sunk", isActive ? "text-accent" : "text-muted")
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && <span className="absolute inset-x-5 top-0 h-[2px] origin-center animate-[ink-fill_300ms_cubic-bezier(.2,.8,.2,1)] rounded-b-full bg-accent" aria-hidden />}
                    <item.icon className={cn("size-[21px]", isActive && "animate-[ring-pop_380ms_cubic-bezier(.34,1.56,.64,1)]")} strokeWidth={isActive ? 2.2 : 1.8} aria-hidden />
                    {item.short}
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <HelpLauncher />
    </div>
  );
}
