import { ArrowLeft, ArrowRight, BookOpen, CircleHelp, Compass, X } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { cn } from "@/lib/cn";

/**
 * Guided tour of the app: it travels between screens by itself and lights up
 * one part at a time (the spotlight glides from one place to the next).
 * Targets are marked in the screens with data-tour="…"; a step without a
 * target (or whose target is not on screen) shows the card in the middle.
 */
const STEPS = [
  {
    title: "Bem-vindo ao Finance",
    text: "Um passeio rápido pelas telas, menos de um minuto. Use as setas do teclado ou os botões abaixo.",
  },
  {
    route: "/mes",
    target: "nav",
    title: "Quatro telas e só",
    text: "Início, Meu dinheiro, Relatórios e Configurações. O dia a dia acontece quase todo no Início.",
  },
  {
    route: "/mes",
    target: "actions",
    title: "Tudo que entra e sai passa aqui",
    text: "Saída para gastos, Entrada para dinheiro que chegou, Guardar para a reserva. Em Mais: conta fixa, compra parcelada, empréstimo.",
  },
  { route: "/mes", target: "balance", title: "Seu saldo de hoje", text: "O saldo da conta principal. Cada conta marcada como paga já desconta daqui." },
  { route: "/mes", target: "summary", title: "O mês num olhar", text: "Quanto entrou, quanto saiu, quanto ainda falta pagar e se o mês fecha no azul." },
  {
    route: "/mes",
    target: "topay",
    title: "Pagou? Um toque",
    text: "Toque no círculo de uma conta para marcar como paga. O valor pode ser só deste mês ou daqui para frente.",
  },
  {
    route: "/mes",
    target: "privacy",
    title: "Valores escondidos",
    text: "Os valores abrem escondidos. O olhinho mostra ou esconde, para ninguém espiar por cima do ombro.",
  },
  {
    route: "/dinheiro",
    target: "page",
    title: "Meu dinheiro",
    text: "Contas do dia a dia, reserva e investimentos, e dívidas com pessoas, cada um na sua aba.",
  },
  {
    route: "/relatorios",
    target: "page",
    title: "Relatórios",
    text: "Cada mês fechado vira relatório: para onde foi o dinheiro, quanto sobrou e a nota do mês.",
  },
  {
    route: "/configuracoes",
    target: "page",
    title: "Cadastre uma vez",
    text: "Contas fixas, cartões, empréstimos e metas ficam aqui. Depois aparecem sozinhos todo mês.",
  },
  { route: "/mes", target: "help", title: "Sempre por perto", text: "Este botão reabre o tour e o tutorial completo, em qualquer tela. Bom uso!" },
];

const SEEN_KEY = "finance-tour-seen";
export function tourSeen() {
  try {
    return localStorage.getItem(SEEN_KEY) === "1";
  } catch {
    return true; // no storage: never auto-open
  }
}
function markSeen() {
  try {
    localStorage.setItem(SEEN_KEY, "1");
  } catch {
    /* private mode */
  }
}

const TourContext = createContext({ start: () => {} });
export const useTour = () => useContext(TourContext);

/** The visible element for a data-tour key (desktop and phone may each have one). */
function findTarget(key) {
  const all = document.querySelectorAll(`[data-tour="${key}"]`);
  for (const el of all) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return el;
  }
  return null;
}

const PAD = 8;

function TourOverlay({ index, onIndex, onClose }) {
  const step = STEPS[index];
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [rect, setRect] = useState(null);
  const [searching, setSearching] = useState(true);
  const cardRef = useRef(null);
  const targetRef = useRef(null);
  const indexRef = useRef(index);
  indexRef.current = index;

  // Travel to the step's screen, wait for its target, bring it into view.
  useEffect(() => {
    let cancelled = false;
    targetRef.current = null;
    setSearching(true);
    if (step.route && !pathname.startsWith(step.route)) navigate(step.route);
    if (!step.target) {
      setRect(null);
      setSearching(false);
      return undefined;
    }
    const started = performance.now();
    const look = () => {
      if (cancelled) return;
      // On a new screen, only search once the route has really changed (the old page is still mounted meanwhile).
      const onRoute = !step.route || window.location.pathname.startsWith(step.route);
      const el = onRoute ? findTarget(step.target) : null;
      if (el) {
        targetRef.current = el;
        el.scrollIntoView({ block: "center", behavior: "smooth" });
        setTimeout(() => {
          if (cancelled) return;
          const r = el.getBoundingClientRect();
          setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
          setSearching(false);
        }, 380);
      } else if (performance.now() - started < 3000) {
        requestAnimationFrame(look);
      } else {
        setRect(null);
        setSearching(false);
      }
    };
    look();
    return () => {
      cancelled = true;
    };
    // pathname deliberately left out: navigating must not restart the search
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  // Keep the spotlight glued to the target while scrolling/resizing.
  useEffect(() => {
    const follow = () => {
      let el = targetRef.current;
      if (!el) return;
      // The page re-mounts on navigation: look the target up again.
      if (!el.isConnected) {
        el = findTarget(STEPS[indexRef.current].target);
        targetRef.current = el;
        if (!el) return;
      }
      const r = el.getBoundingClientRect();
      setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
    };
    window.addEventListener("scroll", follow, { passive: true });
    window.addEventListener("resize", follow);
    return () => {
      window.removeEventListener("scroll", follow);
      window.removeEventListener("resize", follow);
    };
  }, []);

  // Keyboard: arrows move, Esc closes.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") onIndex(Math.min(index + 1, STEPS.length - 1));
      if (e.key === "ArrowLeft") onIndex(Math.max(index - 1, 0));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, onIndex, onClose]);

  useEffect(() => {
    cardRef.current?.focus({ preventScroll: true });
  }, [index]);

  // Card placement: under or over the target on wide screens; docked on phones.
  const [cardPos, setCardPos] = useState(null);
  useLayoutEffect(() => {
    const card = cardRef.current;
    if (!card) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const ch = card.offsetHeight;
    const cw = card.offsetWidth;
    if (!rect) return setCardPos({ top: (vh - ch) / 2, left: (vw - cw) / 2 });
    if (vw < 640) {
      const targetLow = rect.top + rect.height / 2 > vh / 2;
      return setCardPos({ top: targetLow ? 16 : vh - ch - 88, left: (vw - cw) / 2 });
    }
    const below = rect.top + rect.height + PAD + 14;
    const top = below + ch < vh - 12 ? below : Math.max(12, rect.top - PAD - 14 - ch);
    const left = Math.min(Math.max(12, rect.left + rect.width / 2 - cw / 2), vw - cw - 12);
    setCardPos({ top, left });
  }, [rect, index]);

  const last = index === STEPS.length - 1;
  return (
    <div className="fixed inset-0 z-[70]" aria-live="polite">
      {/* Spotlight: a hole in the dark veil that glides between targets. */}
      <div
        className={cn(
          "pointer-events-none fixed rounded-[16px] outline-2 outline-accent transition-[top,left,width,height,opacity] duration-500 ease-out-soft",
          searching && "opacity-80",
        )}
        style={
          rect
            ? {
                top: rect.top - PAD,
                left: rect.left - PAD,
                width: rect.width + PAD * 2,
                height: rect.height + PAD * 2,
                boxShadow: "0 0 0 9999px rgb(6 11 24 / 0.66)",
              }
            : { top: "50%", left: "50%", width: 0, height: 0, boxShadow: "0 0 0 9999px rgb(6 11 24 / 0.66)" }
        }
        aria-hidden
      />
      {/* Clicks outside the card do nothing (the tour is in charge until closed). */}
      <div className="absolute inset-0" onClick={(e) => e.stopPropagation()} aria-hidden />

      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        tabIndex={-1}
        className="fixed w-[min(360px,calc(100vw-24px))] rounded-[18px] border border-rule bg-paper p-5 text-ink shadow-[0_30px_80px_-20px_rgba(0,0,0,.6)] outline-none transition-[top,left,opacity] duration-500 ease-out-soft"
        style={cardPos ? { top: cardPos.top, left: cardPos.left } : { opacity: 0 }}
      >
        <div className="flex items-center justify-between gap-3">
          <span className="text-[12px] font-[600] text-accent tabular-nums">
            {index + 1} de {STEPS.length}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="grid size-8 place-items-center rounded-full text-muted hover:bg-sunk hover:text-ink"
            aria-label="Fechar o tour"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
        <h2 id="tour-title" key={`h${index}`} className="mt-1 text-[18px] font-[650] tracking-[-0.01em] animate-[fade-up_320ms_ease]">
          {step.title}
        </h2>
        <p key={`p${index}`} className="mt-1.5 text-[14px] leading-relaxed text-ink-2 animate-[fade-up_380ms_ease]">
          {step.text}
        </p>
        {/* progress dots */}
        <div className="mt-4 flex gap-1" aria-hidden>
          {STEPS.map((_, i) => (
            <span
              key={i}
              className={cn(
                "h-1 rounded-full transition-all duration-300",
                i === index ? "w-5 bg-accent" : i < index ? "w-2 bg-accent/45" : "w-2 bg-rule-strong",
              )}
            />
          ))}
        </div>
        <div className="mt-4 flex items-center justify-between gap-2">
          {index > 0 ? (
            <button
              type="button"
              onClick={() => onIndex(index - 1)}
              className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[13.5px] font-[560] text-muted hover:bg-sunk hover:text-ink"
            >
              <ArrowLeft className="size-4" aria-hidden /> Voltar
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-9 items-center rounded-full px-3 text-[13.5px] font-[560] text-muted hover:bg-sunk hover:text-ink"
            >
              Agora não
            </button>
          )}
          <button
            type="button"
            onClick={() => (last ? onClose() : onIndex(index + 1))}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-accent px-4 text-[13.5px] font-[620] text-accent-ink transition hover:brightness-110"
          >
            {last ? "Concluir" : index === 0 ? "Começar" : "Próximo"} {!last && <ArrowRight className="size-4" aria-hidden />}
          </button>
        </div>
      </div>
    </div>
  );
}

export function TourProvider({ children, autoStart = false }) {
  const [index, setIndex] = useState(null);
  const start = useCallback(() => setIndex(0), []);
  const close = useCallback(() => {
    markSeen();
    setIndex(null);
  }, []);

  useEffect(() => {
    if (!autoStart || tourSeen()) return undefined;
    const t = setTimeout(() => setIndex(0), 900);
    return () => clearTimeout(t);
  }, [autoStart]);

  return (
    <TourContext.Provider value={{ start }}>
      {children}
      {index !== null && <TourOverlay index={index} onIndex={setIndex} onClose={close} />}
    </TourContext.Provider>
  );
}

/**
 * Floating help button: follows every screen (above the phone tab bar),
 * opens the tour or the full tutorial.
 */
export function HelpLauncher() {
  const { start } = useTour();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (!ref.current?.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const item = "flex w-full items-center gap-3 rounded-[12px] px-3 py-2.5 text-left text-[14px] transition-colors hover:bg-sunk";
  return (
    <div ref={ref} className="fixed right-4 bottom-[calc(76px+env(safe-area-inset-bottom))] z-40 md:right-6 md:bottom-6">
      {open && (
        <div
          role="menu"
          className="absolute right-0 bottom-14 w-[230px] rounded-[16px] border border-rule bg-paper p-1.5 shadow-[0_24px_60px_-20px_rgba(0,0,0,.55)] animate-[fade-up_220ms_ease]"
        >
          <button
            type="button"
            role="menuitem"
            className={item}
            onClick={() => {
              setOpen(false);
              start();
            }}
          >
            <Compass className="size-[18px] text-accent" aria-hidden />
            <span>
              <span className="block font-[580]">Fazer o tour</span>
              <span className="block text-[12px] text-muted">Passeio guiado pelas telas</span>
            </span>
          </button>
          <button
            type="button"
            role="menuitem"
            className={item}
            onClick={() => {
              setOpen(false);
              navigate("/ajuda");
            }}
          >
            <BookOpen className="size-[18px] text-muted" aria-hidden />
            <span>
              <span className="block font-[580]">Como usar</span>
              <span className="block text-[12px] text-muted">Tutorial completo</span>
            </span>
          </button>
        </div>
      )}
      <button
        type="button"
        data-tour="help"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="Ajuda"
        title="Ajuda"
        className={cn(
          "grid size-12 place-items-center rounded-full bg-accent text-accent-ink shadow-[0_14px_35px_-8px_rgba(0,0,0,.45)] transition-transform duration-200 hover:-translate-y-0.5 active:scale-95",
          open && "rotate-12",
        )}
      >
        {open ? <X className="size-5" aria-hidden /> : <CircleHelp className="size-[22px]" aria-hidden />}
      </button>
    </div>
  );
}
