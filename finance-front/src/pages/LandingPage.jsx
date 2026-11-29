import SproutIcon from "@/components/ui/SproutIcon";
import { ArrowLeftRight, ArrowRight, CheckCheck, CreditCard, Download, EyeOff, HandCoins, KeyRound, Link2, MessageCircle, Monitor, PiggyBank, Repeat, RotateCcw, Send, ShieldCheck, Smartphone, Target, TrendingDown, Wallet } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { SLOGAN } from "@/components/layout/Brand";
import { DemoButton } from "@/components/ui/DemoButton";
import { GrowthVine } from "@/components/ui/GrowthVine";
import { SectionRail } from "@/components/ui/SectionRail";
import { cn } from "@/lib/cn";
import { useTheme } from "@/lib/theme";
import { AreaChart, CategoryLegend, Kpi, RadialTicks, ShareBars } from "./landing/charts";
import { CATEGORIES, CHAT, HISTORY, MONTH, OCT_SPENT, SAVED_TOTAL, brl, brlShort } from "./landing/demo-data";
import { CoinRun, MoneyTrail } from "./landing/money-motion";
import { NoteField } from "./landing/NoteField";
import { FloatingActions, PublicFooter, PublicHeader, StartButton } from "./landing/public-chrome";
import { btnGhost, useHashScroll } from "./landing/public-links";
import { BrowserFrame, ChatThread, DesktopMoney, DesktopMonth, DesktopReports, Phone, PhoneMoney, PhoneMonth, PhoneReports } from "./landing/screens";
import "./landing/landing.css";

/** Adds `is-visible` to every [data-reveal] inside the page as it scrolls into view. */
function useReveal() {
  const ref = useRef(null);
  useEffect(() => {
    const nodes = ref.current?.querySelectorAll("[data-reveal]") ?? [];
    if (!("IntersectionObserver" in window)) {
      nodes.forEach((n) => n.classList.add("is-visible"));
      return undefined;
    }
    const observer = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("is-visible");
            observer.unobserve(e.target);
          }
        }),
      { threshold: 0.15, rootMargin: "0px 0px -40px 0px" },
    );
    nodes.forEach((n) => observer.observe(n));
    return () => observer.disconnect();
  }, []);
  return ref;
}

/** Whether the element is on screen; with `once`, stays true after the first time. */
function useInView(ref, threshold = 0.35, once = false) {
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!once) setInView(e.isIntersecting);
        else if (e.isIntersecting) {
          setInView(true);
          io.disconnect();
        }
      },
      { threshold },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ref, threshold, once]);
  return inView;
}

const SectionTitle = ({ kicker, children, className }) => (
  <div data-reveal className={className}>
    <p className="mb-3 flex items-center gap-2 text-[12.5px] font-[600] text-cacau">
      <span className="size-1.5 rounded-full bg-accent" aria-hidden /> {kicker}
    </p>
    <h2 className="display text-[28px] leading-[1.08] font-[560] sm:text-[44px] sm:leading-[1.06]">{children}</h2>
  </div>
);

// ───────── Hero ─────────

function Hero() {
  return (
    <section data-no-trail data-rail="Início" data-rail-icon="home" className="px-3 pt-3 sm:px-5 sm:pt-5" aria-labelledby="hero-title">
      <div className="navy-panel">
        <div className="panel-photo" aria-hidden>
          <BrowserFrame>
            <DesktopMonth />
          </BrowserFrame>
        </div>
        <NoteField className="panel-net" />
        <span className="panel-shade" aria-hidden />

        <div className="mx-auto grid min-h-[86svh] max-w-[1300px] items-center gap-10 px-5 pt-28 pb-16 sm:min-h-0 sm:px-8 sm:pb-24 md:pt-40 lg:grid-cols-[0.82fr_1.18fr] lg:gap-20 lg:pb-40">
          {/* data-calm: notes passing under the text, the buttons or the mosaic blur (see NoteField) */}
          <div data-calm>
            <p className="mb-7 inline-flex items-center gap-2.5 rounded-full border border-ink/20 bg-paper-2/85 px-3.5 py-1.5 text-[12.5px] font-[560] animate-[fade-up_600ms_ease_100ms_backwards]">
              <span className="size-1.5 rounded-full bg-cacau" aria-hidden /> Finanças pessoais · bycauazin
            </p>
            <h1 id="hero-title" className="text-[42px] leading-[0.98] font-[520] tracking-[-0.035em] [perspective:600px] sm:text-[64px] lg:text-[72px]">
              <span className="rise-line" style={{ "--d": "200ms" }}>
                Seu <em className="accent-word">dinheiro</em>,
              </span>
              <span className="rise-line" style={{ "--d": "320ms" }}>
                organizado e
              </span>
              <span className="rise-line" style={{ "--d": "440ms" }}>
                <em className="accent-word">sem planilha.</em>
              </span>
            </h1>
            <p className="mt-6 flex max-w-[520px] flex-wrap items-center gap-x-2 gap-y-1 text-[15px] animate-[fade-up_700ms_ease_600ms_backwards] sm:mt-7 sm:text-[16.5px]">
              <span className="inline-flex items-center gap-1.5 font-[620] whitespace-nowrap text-cacau">
                <SproutIcon className="size-[18px] shrink-0" /> {SLOGAN}
              </span>
              <span className="text-ink/70">Cada real guardado é uma semente.</span>
            </p>
            <p className="mt-3 max-w-[470px] text-[16px] leading-relaxed text-ink/80 animate-[fade-up_700ms_ease_650ms_backwards] sm:text-[17px]">
              Contas fixas, cartão, salário e cada gasto do dia num lugar só. E para lançar um gasto, basta mandar uma mensagem no Telegram.
            </p>
            <div className="mt-7 flex flex-row flex-wrap items-center gap-2.5 animate-[fade-up_700ms_ease_800ms_backwards] sm:mt-9 sm:gap-3">
              <StartButton compact />
              <DemoButton variant="ghost" className={cn(btnGhost, "h-10 border-ink/30 text-[13.5px] text-ink hover:border-ink hover:bg-ink/8 sm:h-12 sm:text-[14.5px]")} />
              <a href="#telegram" className={cn(btnGhost, "h-10 text-[13.5px] border-ink/30 sm:h-12 sm:text-[14.5px] text-ink hover:border-ink hover:bg-ink/8")}>
                <Send className="size-4 text-accent" aria-hidden /> Ver o bot no Telegram
              </a>
            </div>
          </div>

          {/* Mosaic: the computer and the phone at once, big enough to read what the app shows (also on phones). */}
          <div data-calm="box" className="relative mx-auto w-[78%] max-w-[720px] pb-8 sm:w-full animate-[fade-up_900ms_ease_500ms_backwards] sm:pb-10 lg:pb-0">
            <div className="float-a w-[88%]">
              <BrowserFrame url="cacau.bycauazin.com.br/relatorios">
                <DesktopReports />
              </BrowserFrame>
            </div>
            <div className="float-b absolute right-0 -bottom-2 w-[34%] min-w-[118px] sm:min-w-[150px] lg:-bottom-10">
              <Phone>
                <ChatThread />
              </Phone>
            </div>
            <div className="absolute top-[58%] -left-3 hidden items-center gap-2.5 rounded-full border border-ink/15 bg-bg/95 py-1.5 pr-4 pl-1.5 text-[12.5px] shadow-xl sm:flex">
              <span className="grid size-7 place-items-center rounded-full bg-paid text-paper">
                <Wallet className="size-3.5" aria-hidden />
              </span>
              Mês no azul · sobram <b className="tabular-nums">R$ {brl(MONTH.left)}</b>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

// ───────── Telegram (focal) ─────────

const BOT_STEPS = [
  [Link2, "Conecte uma vez", "Em Configurações, um toque abre o bot já ligado à sua conta."],
  [MessageCircle, "Escreva do seu jeito", "“gastei 35 no almoço”, “paguei 22 de uber ontem”, “recebi 200 do freela”."],
  [CheckCheck, "Confira e salve", "O bot mostra o resumo antes de lançar. Errou? Corrige ali mesmo."],
];

/** Messages already on screen when the phone appears; the rest of the conversation plays. */
const FIXED_MESSAGES = 2;

/** Plays the conversation once the phone is on screen (bot "types" before answering). */
function TelegramDemo() {
  const ref = useRef(null);
  const go = useInView(ref, 0.35, true);
  const [shown, setShown] = useState(FIXED_MESSAGES);
  const [typing, setTyping] = useState(false);
  const [run, setRun] = useState(0);
  useEffect(() => {
    if (!go) return undefined;
    const timers = [];
    let t = 500;
    CHAT.forEach((m, i) => {
      if (i < FIXED_MESSAGES) return;
      if (!m.me) {
        timers.push(setTimeout(() => setTyping(true), t));
        t += 900; // "digitando…"
      }
      timers.push(
        setTimeout(() => {
          setTyping(false);
          setShown(i + 1);
        }, t),
      );
      t += m.me ? 650 : 1000;
    });
    return () => timers.forEach(clearTimeout);
  }, [go, run]);

  const replay = () => {
    setShown(FIXED_MESSAGES);
    setTyping(false);
    setRun((r) => r + 1);
  };

  return (
    <div ref={ref} className="relative mx-auto w-[78%] max-w-[330px] sm:w-full">
      <Phone>
        <ChatThread shown={shown} typing={typing} />
      </Phone>
      <button
        type="button"
        onClick={replay}
        className="absolute -bottom-5 left-1/2 inline-flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-rule-strong bg-paper px-3.5 py-2 text-[12.5px] font-[560] shadow-lg transition-colors hover:border-accent hover:text-accent"
      >
        <RotateCcw className="size-3.5" aria-hidden /> Rever conversa
      </button>
    </div>
  );
}

function Telegram() {
  return (
    <section id="telegram" data-rail="Telegram" data-rail-icon="send" className="mx-auto max-w-[1180px] px-5 pt-12 pb-16 sm:px-8 sm:pt-16 sm:pb-20 md:pt-20">
      <div className="grid items-center gap-10 sm:gap-14 lg:grid-cols-[1.1fr_1fr]">
        <div className="contents lg:block">
          <SectionTitle kicker="Lançar pelo Telegram">
            Mandou uma mensagem, <em className="accent-word">tá lançado.</em>
          </SectionTitle>
          <p data-reveal className="mt-5 max-w-[520px] text-[15.5px] leading-relaxed text-ink-2 sm:text-[16.5px]" style={{ "--reveal-delay": "80ms" }}>
            Nada de abrir app e preencher formulário na fila do mercado. Escreva como falaria com alguém: o bot entende valor, data, parcelas e cartão, e lança
            no Cacau.
          </p>
          <ol className="order-3 flex flex-col sm:mt-10 lg:order-none">
            {BOT_STEPS.map(([Icon, title, text], i) => (
              <li
                key={title}
                data-reveal
                className="feature-row grid grid-cols-[40px_1fr] gap-3 border-t border-rule py-3.5 last:border-b sm:grid-cols-[52px_1fr] sm:gap-4 sm:py-5"
                style={{ "--reveal-delay": `${120 + i * 90}ms` }}
              >
                <span className="feature-num grid size-9 place-items-center rounded-sm bg-accent-soft text-accent transition-colors">
                  <Icon className="size-[18px]" strokeWidth={1.9} aria-hidden />
                </span>
                <span>
                  <span className="block text-[16px] font-[600] sm:text-[17px]">{title}</span>
                  <span className="mt-1 block text-[14px] leading-relaxed text-muted sm:text-[14.5px]">{text}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
        <div data-reveal className="order-2 lg:order-none" style={{ "--reveal-delay": "150ms" }}>
          <TelegramDemo />
        </div>
      </div>
    </section>
  );
}

// ───────── Showcase: desktop + phone carousel ─────────

const SCREENS = [
  {
    key: "mes",
    label: "Mês",
    url: "mes",
    desk: DesktopMonth,
    phone: PhoneMonth,
    text: "A lista do mês: o que entrou, o que já foi pago e quanto ainda falta. Um toque marca como pago.",
  },
  {
    key: "rel",
    label: "Relatórios",
    url: "relatorios",
    desk: DesktopReports,
    phone: PhoneReports,
    text: "Cada mês fechado vira relatório: para onde foi o dinheiro e quanto sobrou.",
  },
  {
    key: "din",
    label: "Meu dinheiro",
    url: "dinheiro",
    desk: DesktopMoney,
    phone: PhoneMoney,
    text: "Contas, reserva de emergência e investimentos, cada um no seu lugar.",
  },
];
const SLIDE_MS = 7000;

function Showcase() {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const ref = useRef(null);
  const inView = useInView(ref, 0.2);

  const next = useCallback(() => setActive((a) => (a + 1) % SCREENS.length), []);
  useEffect(() => {
    if (paused || !inView) return undefined;
    const t = setTimeout(next, SLIDE_MS);
    return () => clearTimeout(t);
  }, [active, paused, inView, next]);

  const s = SCREENS[active];
  const Desk = s.desk;
  const Mobile = s.phone;
  return (
    <section id="telas" data-rail="Telas" data-rail-icon="monitor" className="lazy-section border-y border-rule bg-sunk/60">
      <div ref={ref} className="mx-auto max-w-[1180px] px-5 py-16 sm:px-8 sm:py-20 md:py-28">
        <div className="flex flex-col justify-between gap-6 sm:gap-8 md:flex-row md:items-end">
          <SectionTitle kicker="No computador e no celular">
            O mesmo Cacau, <em className="accent-word">em qualquer tela.</em>
          </SectionTitle>
          {/* data-reveal on a wrapper: React rewrites the tablist's className and would drop is-visible. */}
          <div data-reveal>
            <div
              role="tablist"
              aria-label="Telas do Cacau"
              className={cn("flex w-fit gap-1 rounded-full border border-rule bg-paper p-1", (paused || !inView) && "paused")}
            >
              {SCREENS.map((sc, i) => (
                <button
                  key={sc.key}
                  type="button"
                  role="tab"
                  aria-selected={i === active}
                  aria-controls="showcase-panel"
                  onClick={() => setActive(i)}
                  className={cn(
                    "relative overflow-hidden rounded-full px-3.5 py-2 text-[13px] font-[560] transition-colors sm:px-4 sm:text-[13.5px]",
                    i === active ? "bg-ink text-bg" : "text-muted hover:text-ink",
                  )}
                >
                  {sc.label}
                  {i === active && (
                    <span
                      key={`${active}-${paused}`}
                      className="tab-progress absolute inset-x-3 bottom-1 h-[2px] rounded-full bg-accent"
                      style={{ "--dur": `${SLIDE_MS}ms` }}
                      aria-hidden
                    />
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div
          id="showcase-panel"
          role="tabpanel"
          aria-label={s.label}
          className="relative mt-8 sm:mt-12"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onFocus={() => setPaused(true)}
          onBlur={() => setPaused(false)}
        >
          <div key={s.key} className="relative">
            {/* The computer only from tablets up: on a phone, the phone screen says it all. */}
            <div className="screen-in hidden sm:block sm:w-[92%] md:w-[84%]">
              <BrowserFrame url={`cacau.bycauazin.com.br/${s.url}`}>
                <Desk />
              </BrowserFrame>
            </div>
            <div className="screen-in-late relative z-10 mx-auto w-[72%] max-w-[260px] sm:-mt-10 sm:mr-0 sm:ml-auto sm:w-[52%] sm:max-w-[230px] md:absolute md:right-0 md:-bottom-8 md:mt-0 md:w-[230px]">
              <Phone>
                <Mobile />
              </Phone>
            </div>
          </div>
          <p key={`t-${s.key}`} className="screen-in mt-6 max-w-[520px] text-center text-[15px] leading-relaxed text-ink-2 sm:mt-10 sm:text-left sm:text-[15.5px] md:mt-14" aria-live="polite">
            {s.text}
          </p>
        </div>
      </div>
    </section>
  );
}

// ───────── Charts mosaic ─────────

function Charts() {
  const last = HISTORY.at(-1);
  return (
    <section id="graficos" data-rail="Gráficos" data-rail-icon="chart" className="lazy-section mx-auto max-w-[1180px] px-5 py-16 sm:px-8 sm:py-20 md:py-28">
      <div className="grid gap-6 md:grid-cols-[1fr_auto] md:items-end">
        <SectionTitle kicker="Relatórios">
          Gráficos que mostram <em className="accent-word">para onde foi</em> o dinheiro.
        </SectionTitle>
        <p data-reveal className="max-w-[340px] text-[15px] leading-relaxed text-muted">
          Exemplo de um salário de R$ {brlShort(MONTH.income)}: categorias, mês a mês e quanto sobrou.
        </p>
      </div>

      {/* Phone: the three charts side by side, swiped one at a time. From sm up: the mosaic. */}
      <p className="mt-3 text-[13px] text-muted sm:hidden">Deslize para ver os gráficos →</p>
      <div className="-mx-5 mt-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-2 [scrollbar-width:none] sm:mx-0 sm:mt-12 sm:grid sm:snap-none sm:overflow-visible sm:px-0 sm:pb-0 md:grid-cols-6 [&::-webkit-scrollbar]:hidden">
        <div data-reveal className="grid w-[86%] shrink-0 snap-center grid-cols-1 content-center gap-3 sm:w-auto sm:grid-cols-3 md:col-span-6">
          <Kpi icon={TrendingDown} label="Gasto em outubro" value={`R$ ${brl(OCT_SPENT)}`} className="py-4" />
          <Kpi icon={Wallet} label="Do salário foi embora" value={`${last.share}%`} tone="ink" className="py-4" />
          <Kpi
            icon={PiggyBank}
            label={`Sobrou de ${HISTORY[0].m.toLowerCase()} a ${last.m.toLowerCase()}`}
            value={`R$ ${brl(SAVED_TOTAL)}`}
            tone="paid"
            className="py-4"
          />
        </div>

        <figure data-reveal className="w-[86%] shrink-0 snap-center rounded-sm border border-rule bg-paper p-5 sm:w-auto md:col-span-4" style={{ "--reveal-delay": "60ms" }}>
          <figcaption className="flex items-baseline justify-between">
            <span className="text-[15px] font-[620]">Sobra por mês</span>
            <span className="text-[12.5px] text-muted">salário − gastos</span>
          </figcaption>
          <AreaChart data={HISTORY} valueKey="left" width={640} height={230} className="mt-3 hidden w-full sm:block" />
          <AreaChart data={HISTORY} valueKey="left" width={340} height={250} className="mt-3 w-full sm:hidden" />
        </figure>

        <figure data-reveal className="flex w-[86%] shrink-0 snap-center flex-col rounded-sm border border-rule bg-paper p-5 sm:w-auto md:col-span-2" style={{ "--reveal-delay": "120ms" }}>
          <figcaption className="text-[15px] font-[620]">Para onde foi · outubro</figcaption>
          <RadialTicks items={CATEGORIES} total={`R$ ${brlShort(OCT_SPENT)}`} caption="em 5 categorias" className="mx-auto my-3 w-full max-w-[230px]" />
        </figure>

        <figure data-reveal className="w-[86%] shrink-0 snap-center rounded-sm border border-rule bg-paper p-5 sm:w-auto md:col-span-3" style={{ "--reveal-delay": "60ms" }}>
          <figcaption className="mb-4 text-[15px] font-[620]">Categorias que mais pesaram</figcaption>
          <CategoryLegend items={CATEGORIES} />
        </figure>

        <figure data-reveal className="w-[86%] shrink-0 snap-center rounded-sm border border-rule bg-paper p-5 sm:w-auto md:col-span-3" style={{ "--reveal-delay": "120ms" }}>
          <figcaption className="mb-4 flex items-baseline justify-between">
            <span className="text-[15px] font-[620]">Quanto do salário foi embora</span>
            <span className="text-[12.5px] text-muted">por mês</span>
          </figcaption>
          <ShareBars data={HISTORY} height={170} />
        </figure>
      </div>
    </section>
  );
}

// ───────── Features: a list with an icon each (green), not a grid of identical cards ─────────

const FEATURES = [
  ["Entradas e saídas", "Salário, contas e gastos numa lista que você marca como pago.", ArrowLeftRight],
  ["Contas fixas", "Aluguel, internet e assinaturas entram sozinhas todo mês.", Repeat],
  ["Cartões e parcelas", "Cada parcela cai na fatura certa, com o limite à vista.", CreditCard],
  ["Reserva e investimentos", "Caixinhas e investimentos para ver a reserva crescer, mês a mês.", PiggyBank],
  ["Empréstimos e dívidas", "Quanto falta pagar, para quem e quando vence.", HandCoins],
  ["Metas do mês", "50/30/20 ou do seu jeito, com uma nota para cada mês fechado.", Target],
];

function Features() {
  return (
    <section id="recursos" data-rail="Recursos" data-rail-icon="sparkles" className="lazy-section border-t border-rule">
      <div className="mx-auto grid max-w-[1180px] gap-8 px-5 py-16 sm:gap-12 sm:px-8 sm:py-20 md:py-28 lg:grid-cols-[0.8fr_1.2fr]">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <SectionTitle kicker="Recursos">
            Do salário à <em className="accent-word">última parcela.</em>
          </SectionTitle>
          <p data-reveal className="mt-5 max-w-[380px] text-[15.5px] leading-relaxed text-muted">
            Você vê o que já foi, o que falta e quanto sobra, sem montar fórmula.
          </p>
          <div data-reveal className="mt-6 sm:mt-8" style={{ "--reveal-delay": "100ms" }}>
            <StartButton label="Começar pelo mês de hoje" />
          </div>
        </div>
        <ol className="grid grid-cols-2 gap-x-4 sm:gap-x-10">
          {FEATURES.map(([title, text, Icon], i) => (
            <li key={title} data-reveal className="feature-row border-t border-rule py-4 sm:py-6" style={{ "--reveal-delay": `${(i % 2) * 80}ms` }}>
              <span className="feature-num grid size-9 place-items-center rounded-sm bg-accent-soft text-accent transition-colors">
                <Icon className="size-[18px]" strokeWidth={1.9} aria-hidden />
              </span>
              <p className="mt-2 text-[15px] leading-snug font-[600] sm:mt-3 sm:text-[18px]">{title}</p>
              <p className="mt-1.5 text-[13px] leading-relaxed text-muted sm:text-[14.5px]">{text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

// ───────── Security ─────────

const SECURITY = [
  [ShieldCheck, "Verificação em duas etapas", "Além da senha, um código do app autenticador."],
  [KeyRound, "Senhas bem guardadas", "Argon2id com sal e um segredo do servidor."],
  [Monitor, "Aparelhos conectados", "Veja onde sua conta está aberta e desconecte com um toque."],
  [EyeOff, "Modo privado", "Os valores abrem escondidos: ninguém espia por cima do ombro."],
  [Download, "Seus dados são seus", "Baixe tudo num arquivo ou exclua a conta quando quiser (LGPD)."],
  [Smartphone, "Feito para o celular", "Pensado primeiro para a tela pequena."],
];

function Security() {
  return (
    <section id="seguranca" data-rail="Segurança" data-rail-icon="shield" className="lazy-section border-t border-rule bg-sunk/60">
      <div className="mx-auto max-w-[1180px] px-5 py-16 sm:px-8 sm:py-20 md:py-28">
        <SectionTitle kicker="Segurança" className="max-w-[640px]">
          Dados financeiros pedem <em className="accent-word">cuidado de verdade.</em>
        </SectionTitle>
        <ul className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-sm border border-rule bg-rule sm:mt-12 lg:grid-cols-3">
          {SECURITY.map(([Icon, title, text], i) => (
            <li key={title} data-reveal className="flex flex-col gap-2.5 bg-paper p-4 sm:flex-row sm:gap-4 sm:p-6" style={{ "--reveal-delay": `${(i % 3) * 70}ms` }}>
              <Icon className="mt-0.5 size-5 shrink-0 text-accent" aria-hidden />
              <span>
                <span className="block text-[14px] leading-snug font-[600] sm:text-[15.5px]">{title}</span>
                <span className="mt-1 block text-[12.5px] leading-relaxed text-muted sm:text-[13.5px]">{text}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

// ───────── Final call ─────────

function FinalCall() {
  return (
    <section data-rail="Começar" data-rail-icon="rocket" className="px-3 pb-6 sm:px-5">
      <div data-reveal data-no-trail className="navy-panel">
        <NoteField className="panel-net" />
        <span className="panel-shade panel-shade-center" aria-hidden />
        <div data-calm className="mx-auto flex max-w-[760px] flex-col items-center px-5 py-16 text-center sm:py-28">
          <h2 className="text-[34px] leading-[1.02] font-[520] tracking-[-0.03em] sm:text-[54px]">
            Comece pelo <em className="accent-word">mês de hoje.</em>
          </h2>
          <p className="mt-5 max-w-[440px] text-[16px] leading-relaxed text-ink/80">
            Plante a primeira semente: cadastre as contas fixas uma vez e acompanhe o resto no dia a dia, pelo app ou pelo Telegram.
          </p>
          <div className="mt-8 flex w-full flex-col justify-center gap-3 sm:mt-9 sm:w-auto sm:flex-row sm:flex-wrap">
            <StartButton className="w-full sm:w-auto" />
            <Link to="/contato" className={cn(btnGhost, "h-12 w-full border-ink/30 sm:w-auto text-[14.5px] text-ink hover:border-ink hover:bg-ink/8")}>
              Falar comigo <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

export function LandingPage() {
  useTheme();
  useHashScroll();
  const ref = useReveal();

  return (
    <div ref={ref} className="min-h-dvh overflow-x-clip bg-bg text-ink">
      <PublicHeader />
      <main>
        <Hero />
        <Telegram />
        {/* a coin crosses on every line between sections as you scroll */}
        <CoinRun />
        <Showcase />
        <CoinRun />
        <Charts />
        <CoinRun />
        <Features />
        <CoinRun />
        <Security />
        <CoinRun />
        <FinalCall />
      </main>
      <PublicFooter />
      <FloatingActions />
      <MoneyTrail />
      {/* "the content" for the fits-beside rule: the 1180px column, not the full-width bands */}
      <GrowthVine fitSelector="#telegram > *" />
      <SectionRail fitSelector="#telegram > *" />
    </div>
  );
}
