import { ArrowDown, ArrowRight, Check, CreditCard, Download, EyeOff, KeyRound, Landmark, Monitor, PiggyBank, Send, ShieldCheck, Smartphone, TrendingUp, Utensils, Wallet } from "lucide-react";
import { useEffect, useRef } from "react";
import { Link } from "react-router";
import { useAuth } from "@/auth/AuthProvider";
import { Brand } from "@/components/layout/Brand";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { cn } from "@/lib/cn";
import { useTheme } from "@/lib/theme";

const YEAR = new Date().getFullYear();
const PORTFOLIO = "https://bycauazin.web.app";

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

/** "Entrar" for visitors, "Abrir o Finance" when already signed in. */
function AccessButton({ size = "md", className }) {
  const { status } = useAuth();
  const signedIn = status === "authenticated";
  return (
    <Link
      to={signedIn ? "/mes" : "/login"}
      className={cn(
        "group inline-flex items-center justify-center gap-2 rounded-md bg-accent font-[580] whitespace-nowrap text-accent-ink transition-[filter,transform] duration-200 hover:brightness-110 active:scale-[0.97]",
        size === "lg" ? "h-12 px-6 text-[15px]" : "h-10 px-4 text-sm",
        className,
      )}
    >
      {signedIn ? "Abrir o Finance" : "Acessar"}
      <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
    </Link>
  );
}

// ───────────── Fictional screens (no real data) ─────────────

const Tick = ({ on }) => (
  <span className={cn("grid size-[18px] shrink-0 place-items-center rounded-[5px] border-[1.5px]", on ? "border-paid bg-paid text-paper" : "border-rule-strong")} aria-hidden>
    {on && <Check className="size-3" strokeWidth={3} />}
  </span>
);

function MonthScreen({ compact = false }) {
  const rows = [
    ["Salário", "+ 5.200,00", true, true],
    ["Aluguel", "1.400,00", true],
    ["Academia", "99,90", true],
    ["Fatura do cartão", "843,70", true],
    ["Internet", "110,00", false],
    ["Conta de luz", "161,20", false],
  ];
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-end justify-between">
        <div>
          <p className="label">Novembro</p>
          <p className="display text-[22px] whitespace-nowrap">R$ 2.586,70</p>
          <p className="text-[11.5px] text-muted">sobram no mês</p>
        </div>
        <span className="mb-1 rounded-full bg-paid-soft px-2 py-0.5 text-[11px] font-[620] whitespace-nowrap text-paid">4/6 pagos</span>
      </div>
      {!compact && (
        <div className="grid grid-cols-3 gap-1.5 text-center text-[11.5px] font-[580]">
          <span className="rounded-[8px] bg-late-soft py-1.5 text-late">− Saída</span>
          <span className="rounded-[8px] bg-paid-soft py-1.5 text-paid">+ Entrada</span>
          <span className="rounded-[8px] bg-accent-soft py-1.5 text-accent">Guardar</span>
        </div>
      )}
      <ul className="divide-y divide-rule rounded-[10px] border border-rule bg-paper">
        {rows.map(([name, value, paid, income]) => (
          <li key={name} className="flex items-center gap-2.5 px-3 py-2">
            <Tick on={paid} />
            <span className={cn("flex-1 truncate text-[13px]", paid && "text-ink-2")}>{name}</span>
            <span className={cn("num text-[13px]", income && "text-paid")}>{value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Phone({ children, className }) {
  return (
    <div className={cn("relative w-[268px] rounded-[38px] border border-rule-strong bg-ink/90 p-[9px] shadow-[0_30px_80px_-30px_rgba(16,24,40,.45)]", className)}>
      <div className="overflow-hidden rounded-[30px] bg-bg">
        <div className="flex h-7 items-center justify-center">
          <span className="h-[5px] w-16 rounded-full bg-rule-strong" aria-hidden />
        </div>
        <div className="px-3.5 pt-1 pb-5">{children}</div>
      </div>
    </div>
  );
}

function ChartScreen() {
  const bars = [
    ["Alimentação", 812, "#e0843c"],
    ["Moradia", 1400, "#c77d4f"],
    ["Transporte", 288, "#4fb3c8"],
    ["Lazer", 252, "#d16fa8"],
    ["Saúde", 164, "#2ba39a"],
  ];
  const max = 1400;
  const months = [["Ago", 72], ["Set", 81], ["Out", 68], ["Nov", 54]];
  return (
    <div className="sheet flex flex-col gap-5 p-5">
      <div className="flex items-baseline justify-between">
        <p className="text-[14px] font-[620]">Para onde foi o dinheiro</p>
        <p className="label">outubro</p>
      </div>
      <ul className="flex flex-col gap-2.5">
        {bars.map(([name, value, color], i) => (
          <li key={name} className="grid grid-cols-[92px_1fr_64px] items-center gap-3 text-[12.5px]">
            <span className="truncate text-ink-2">{name}</span>
            <span className="h-2.5 overflow-hidden rounded-full bg-sunk">
              <span className="grow-x block h-full rounded-full" style={{ width: `${(value / max) * 100}%`, background: color, "--grow-delay": `${250 + i * 80}ms` }} />
            </span>
            <span className="num text-right">{value.toLocaleString("pt-BR")},00</span>
          </li>
        ))}
      </ul>
      <div className="border-t border-rule pt-4">
        <p className="label mb-3">Quanto do salário foi embora</p>
        <div className="flex h-28 items-end gap-3">
          {months.map(([m, pct], i) => (
            <div key={m} className="flex flex-1 flex-col items-center gap-1.5">
              <span className="num text-[11px] text-muted">{pct}%</span>
              <span
                className={cn("grow-y w-full rounded-t-[6px]", i === months.length - 1 ? "bg-accent" : "bg-accent/35")}
                style={{ height: `${Math.round(pct * 0.8)}px`, "--grow-delay": `${400 + i * 90}ms` }}
              />
              <span className="text-[11px] text-muted">{m}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function AccountsScreen() {
  const accounts = [
    [Landmark, "Nubank", "2.847,30", "#8a05be"],
    [Landmark, "Itaú", "1.215,00", "#ec7000"],
    [PiggyBank, "Reserva de emergência", "6.300,00", "#4f9d7e"],
    [TrendingUp, "Tesouro Selic", "3.512,40", "#5b8fd1"],
  ];
  return (
    <div className="sheet flex flex-col gap-4 p-5">
      <div>
        <p className="label">Seu dinheiro hoje</p>
        <p className="display text-[28px]">R$ 13.874,70</p>
      </div>
      <ul className="flex flex-col gap-2">
        {accounts.map(([Icon, name, value, color]) => (
          <li key={name} className="flex items-center gap-3 rounded-[10px] bg-sunk/60 px-3 py-2.5">
            <span className="grid size-8 place-items-center rounded-[8px] text-white" style={{ background: color }}>
              <Icon className="size-4" aria-hidden />
            </span>
            <span className="flex-1 text-[13.5px]">{name}</span>
            <span className="num text-[13.5px]">{value}</span>
          </li>
        ))}
      </ul>
      <div className="flex items-center gap-3 rounded-[10px] border border-dashed border-rule-strong px-3 py-2.5">
        <span className="grid size-8 place-items-center rounded-[8px] bg-[#f25c54] text-white">
          <Utensils className="size-4" aria-hidden />
        </span>
        <span className="flex-1 text-[13.5px]">
          Caju <span className="ml-1 rounded-full bg-sunk px-1.5 py-0.5 text-[10.5px] font-[600] text-muted">benefício</span>
        </span>
        <span className="num text-[13.5px]">412,60</span>
      </div>
    </div>
  );
}

function CardScreen() {
  const lines = [
    ["Celular novo", "3/10", "240,00"],
    ["Tênis de corrida", "2/3", "150,00"],
    ["Netflix", "assinatura", "44,90"],
    ["iFood", "à vista", "72,90"],
  ];
  return (
    <div className="sheet flex flex-col gap-4 p-5">
      <div className="flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-[10px] bg-[#8a05be] text-white">
          <CreditCard className="size-5" aria-hidden />
        </span>
        <div className="flex-1">
          <p className="text-[14px] font-[620]">Fatura de dezembro</p>
          <p className="label">fecha dia 3 · vence dia 10</p>
        </div>
        <p className="display text-[20px]">507,80</p>
      </div>
      <ul className="divide-y divide-rule">
        {lines.map(([name, tag, value]) => (
          <li key={name} className="flex items-center gap-3 py-2 text-[13px]">
            <span className="flex-1">{name}</span>
            <span className="rounded-full bg-sunk px-2 py-0.5 text-[11px] text-muted">{tag}</span>
            <span className="num w-16 text-right">{value}</span>
          </li>
        ))}
      </ul>
      <div>
        <div className="mb-1.5 flex justify-between text-[11.5px] text-muted">
          <span>Limite usado</span>
          <span className="num">R$ 1.893,80 de 5.000,00</span>
        </div>
        <span className="block h-2 overflow-hidden rounded-full bg-sunk">
          <span className="grow-x block h-full w-[38%] rounded-full bg-[#8a05be]" style={{ "--grow-delay": "350ms" }} />
        </span>
      </div>
    </div>
  );
}

function ChatScreen() {
  const bubble = "max-w-[85%] rounded-[16px] px-3.5 py-2 text-[13.5px] leading-snug";
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center gap-2.5 border-b border-rule pb-3">
        <span className="grid size-9 place-items-center rounded-full bg-accent text-[13px] font-[700] text-accent-ink">F</span>
        <div>
          <p className="text-[13.5px] font-[620]">Finance</p>
          <p className="text-[11px] text-muted">bot</p>
        </div>
      </div>
      <p data-reveal className={cn(bubble, "self-end rounded-br-[6px] bg-accent text-accent-ink")} style={{ "--reveal-delay": "100ms" }}>
        gastei 35 no almoço
      </p>
      <div data-reveal className={cn(bubble, "self-start rounded-bl-[6px] bg-sunk")} style={{ "--reveal-delay": "450ms" }}>
        <p className="font-[600]">💸 Saída · R$ 35,00</p>
        <p className="text-[12.5px] text-muted">Almoço · Alimentação · Nubank · hoje</p>
        <div className="mt-2 grid grid-cols-2 gap-1.5 text-center text-[12px] font-[600]">
          <span className="rounded-[8px] bg-paper py-1.5 text-paid">✅ Salvar</span>
          <span className="rounded-[8px] bg-paper py-1.5">✏️ Corrigir</span>
        </div>
      </div>
      <p data-reveal className={cn(bubble, "self-end rounded-br-[6px] bg-accent text-accent-ink")} style={{ "--reveal-delay": "800ms" }}>
        comprei um tênis de 450 em 3x no cartão
      </p>
      <p data-reveal className={cn(bubble, "self-start rounded-bl-[6px] bg-sunk")} style={{ "--reveal-delay": "1150ms" }}>
        💳 3x de R$ 150,00 no cartão Nubank, a partir da fatura de dezembro. Salvo!
      </p>
    </div>
  );
}

// ───────────── Page ─────────────

function Feature({ id, eyebrow, title, text, points, visual, flip = false }) {
  return (
    <section id={id} className="mx-auto grid max-w-[1080px] items-center gap-10 px-4 py-16 sm:px-6 md:grid-cols-2 md:gap-16 md:py-24">
      <div data-reveal className={cn(flip && "md:order-2")}>
        <p className="label mb-3 text-accent">{eyebrow}</p>
        <h2 className="display text-[28px] leading-[1.12] sm:text-[34px]">{title}</h2>
        <p className="mt-4 text-[15.5px] leading-relaxed text-ink-2">{text}</p>
        {points && (
          <ul className="mt-6 flex flex-col gap-2.5">
            {points.map((p) => (
              <li key={p} className="flex items-start gap-2.5 text-[14.5px]">
                <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-accent-soft text-accent">
                  <Check className="size-3" strokeWidth={3} aria-hidden />
                </span>
                {p}
              </li>
            ))}
          </ul>
        )}
      </div>
      <div data-reveal className={cn("flex justify-center", flip && "md:order-1")} style={{ "--reveal-delay": "120ms" }}>
        <div className="w-full max-w-[420px]">{visual}</div>
      </div>
    </section>
  );
}

const SECURITY = [
  [ShieldCheck, "Verificação em duas etapas", "Além da senha, um código do app autenticador do seu celular."],
  [KeyRound, "Senhas bem guardadas", "Argon2id com sal e um segredo do servidor: nem quem roubasse o banco leria."],
  [Monitor, "Aparelhos conectados", "Veja onde sua conta está aberta e desconecte com um toque."],
  [EyeOff, "Modo privado", "Esconda os valores da tela quando estiver em público."],
  [Download, "Seus dados são seus", "Baixe tudo num arquivo ou exclua a conta quando quiser (LGPD)."],
  [Smartphone, "Feito para o celular", "Pensado primeiro para a tela pequena, ótimo também no computador."],
];

export function LandingPage() {
  useTheme();
  const ref = useReveal();

  return (
    <div ref={ref} className="min-h-dvh overflow-x-hidden bg-bg">
      <header className="sticky top-0 z-30 border-b border-rule/70 bg-bg/85 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-[1080px] items-center gap-6 px-4 sm:px-6 md:h-16">
          <Link to="/" aria-label="Finance — início">
            <Brand />
          </Link>
          <nav aria-label="Seções" className="hidden flex-1 items-center gap-1 text-[13.5px] font-[520] text-muted md:flex">
            {[
              ["#recursos", "Recursos"],
              ["#telegram", "Telegram"],
              ["#seguranca", "Segurança"],
            ].map(([href, label]) => (
              <a key={href} href={href} className="rounded-[8px] px-3 py-1.5 transition-colors hover:bg-sunk hover:text-ink">
                {label}
              </a>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <ThemeToggle />
            <AccessButton />
          </div>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="relative">
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-[520px] opacity-60"
            style={{ background: "radial-gradient(60% 60% at 70% 20%, var(--accent-soft), transparent 70%)" }}
            aria-hidden
          />
          <div className="relative mx-auto grid max-w-[1080px] items-center gap-12 px-4 pt-12 pb-16 sm:px-6 md:grid-cols-[1.1fr_1fr] md:pt-20 md:pb-24">
            <div>
              <p data-reveal className="mb-4 inline-flex items-center gap-2 rounded-full border border-rule bg-paper px-3 py-1 text-[12.5px] font-[540] text-muted">
                <span className="size-1.5 rounded-full bg-paid" aria-hidden /> Finanças pessoais, do jeito simples
              </p>
              <h1 data-reveal className="display text-[38px] leading-[1.05] sm:text-[52px]" style={{ "--reveal-delay": "80ms" }}>
                Seu dinheiro do mês, <span className="text-accent">na palma da mão.</span>
              </h1>
              <p data-reveal className="mt-5 max-w-lg text-[16.5px] leading-relaxed text-ink-2" style={{ "--reveal-delay": "160ms" }}>
                Registre o que entra e o que sai, veja para onde foi cada real e saiba quanto ainda sobra. Do celular, do computador ou numa mensagem no Telegram.
              </p>
              <div data-reveal className="mt-8 flex flex-wrap items-center gap-3" style={{ "--reveal-delay": "240ms" }}>
                <AccessButton size="lg" />
                <a href="#recursos" className="inline-flex h-12 items-center gap-2 rounded-md px-4 text-[15px] font-[560] text-ink-2 transition-colors hover:bg-sunk hover:text-ink">
                  Ver como funciona <ArrowDown className="size-4" aria-hidden />
                </a>
              </div>
            </div>

            <div data-reveal className="relative flex justify-center" style={{ "--reveal-delay": "200ms" }}>
              <div className="animate-[float-y_6s_ease-in-out_infinite]">
                <Phone>
                  <MonthScreen />
                </Phone>
              </div>
              <div className="sheet absolute top-0 left-0 hidden -translate-y-1/3 items-center gap-2 px-3 py-2 text-[12.5px] sm:flex">
                <span className="grid size-6 place-items-center rounded-full bg-paid-soft text-paid">
                  <Wallet className="size-3.5" aria-hidden />
                </span>
                Salário recebido <span className="num font-[620] text-paid">+5.200</span>
              </div>
              <div className="sheet absolute right-0 bottom-0 hidden translate-y-1/3 items-center gap-2 px-3 py-2 text-[12.5px] sm:flex">
                <span className="grid size-6 place-items-center rounded-full bg-accent-soft text-accent">
                  <Send className="size-3.5" aria-hidden />
                </span>
                “gastei 35 no almoço” <span className="font-[620] text-paid">salvo</span>
              </div>
            </div>
          </div>
        </section>

        {/* Pillars */}
        <section className="border-y border-rule bg-paper">
          <div className="mx-auto grid max-w-[1080px] gap-px px-4 sm:px-6 md:grid-cols-3">
            {[
              ["Entradas e saídas", "Salário, contas fixas, compras e extras numa lista que você marca como pago."],
              ["Gráficos que respondem", "Para onde foi o dinheiro, quanto do salário sobrou e o que se repete."],
              ["Tudo num lugar", "Contas, reserva, investimentos, cartões, parcelas e empréstimos."],
            ].map(([title, text], i) => (
              <div key={title} data-reveal className="py-8 md:px-6 md:first:pl-0" style={{ "--reveal-delay": `${i * 90}ms` }}>
                <p className="num mb-2 text-[13px] text-accent">0{i + 1}</p>
                <p className="text-[16px] font-[620]">{title}</p>
                <p className="mt-1.5 text-[14px] leading-relaxed text-muted">{text}</p>
              </div>
            ))}
          </div>
        </section>

        <Feature
          id="recursos"
          eyebrow="Registrar"
          title="Lançar um gasto leva segundos."
          text="O mês vira uma lista: o que já foi pago fica marcado, o que falta aparece com a data. Salário e contas fixas entram sozinhos todo mês."
          points={["Botões de Saída, Entrada e Guardar sempre à mão", "Contas fixas e salário se repetem sozinhos", "Avisa o que está atrasado e o que vence logo"]}
          visual={
            <div className="sheet p-5">
              <MonthScreen />
            </div>
          }
        />

        <Feature
          eyebrow="Entender"
          title="Gráficos que mostram para onde foi o dinheiro."
          text="Cada mês fechado vira um relatório: categorias que mais pesaram, quanto do salário foi embora, o que se repete e se as contas foram pagas em dia."
          points={["Gastos por categoria e subcategoria", "Comparação mês a mês", "Pontualidade das contas"]}
          visual={<ChartScreen />}
          flip
        />

        <Feature
          eyebrow="Controlar"
          title="Todo o seu dinheiro, num lugar só."
          text="Contas, reserva de emergência e investimentos somam o seu patrimônio. O vale-refeição fica separado, porque só serve para comida."
          points={["Saldo de cada conta, sempre atualizado", "Meta da reserva de emergência", "Transferências entre contas"]}
          visual={<AccountsScreen />}
        />

        <Feature
          eyebrow="Cartões"
          title="Parcelas sem susto na fatura."
          text="Cada compra parcelada cai na fatura certa, com a parcela da vez. Assinaturas entram sozinhas, e você vê o limite usado antes de passar o cartão."
          points={["Fatura do mês com o que tem dentro", "Parcelas futuras já previstas", "Adiantar parcelas quando quiser"]}
          visual={<CardScreen />}
          flip
        />

        {/* Telegram */}
        <section id="telegram" className="border-y border-rule bg-paper">
          <div className="mx-auto grid max-w-[1080px] items-center gap-12 px-4 py-16 sm:px-6 md:grid-cols-2 md:py-24">
            <div data-reveal>
              <p className="label mb-3 text-accent">Telegram</p>
              <h2 className="display text-[28px] leading-[1.12] sm:text-[34px]">Mandou uma mensagem, está lançado.</h2>
              <p className="mt-4 text-[15.5px] leading-relaxed text-ink-2">
                Escreva do seu jeito, como falaria com alguém: “gastei 35 no almoço”, “paguei 22 de uber ontem”, “recebi 200 do freela”. O bot entende, mostra o resumo e lança no Finance com um toque.
              </p>
              <ul className="mt-6 flex flex-col gap-2.5 text-[14.5px]">
                {["Entende datas, parcelas e cartões", "Confirma antes de salvar", "Responde “quanto gastei esse mês?”"].map((p) => (
                  <li key={p} className="flex items-start gap-2.5">
                    <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-accent-soft text-accent">
                      <Check className="size-3" strokeWidth={3} aria-hidden />
                    </span>
                    {p}
                  </li>
                ))}
              </ul>
            </div>
            <div data-reveal className="flex justify-center" style={{ "--reveal-delay": "120ms" }}>
              <Phone>
                <ChatScreen />
              </Phone>
            </div>
          </div>
        </section>

        {/* Security */}
        <section id="seguranca" className="mx-auto max-w-[1080px] px-4 py-16 sm:px-6 md:py-24">
          <div data-reveal className="max-w-xl">
            <p className="label mb-3 text-accent">Segurança</p>
            <h2 className="display text-[28px] leading-[1.12] sm:text-[34px]">Dados financeiros pedem cuidado de verdade.</h2>
          </div>
          <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {SECURITY.map(([Icon, title, text], i) => (
              <div key={title} data-reveal className="sheet p-5" style={{ "--reveal-delay": `${(i % 3) * 80}ms` }}>
                <span className="mb-3 grid size-9 place-items-center rounded-[10px] bg-accent-soft text-accent">
                  <Icon className="size-[18px]" aria-hidden />
                </span>
                <p className="text-[15px] font-[620]">{title}</p>
                <p className="mt-1 text-[13.5px] leading-relaxed text-muted">{text}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Final call */}
        <section className="px-4 pb-20 sm:px-6">
          <div data-reveal className="relative mx-auto max-w-[1080px] overflow-hidden rounded-[22px] bg-accent px-6 py-14 text-center text-accent-ink sm:py-16">
            <div className="pointer-events-none absolute inset-0 opacity-25" style={{ background: "radial-gradient(50% 80% at 50% 0%, #ffffff, transparent 70%)" }} aria-hidden />
            <h2 className="display relative text-[28px] leading-[1.12] sm:text-[38px]">Comece pelo mês de hoje.</h2>
            <p className="relative mx-auto mt-3 max-w-md text-[15.5px] opacity-85">Cadastre suas contas fixas uma vez e acompanhe o resto no dia a dia.</p>
            <Link
              to="/login"
              className="group relative mt-8 inline-flex h-12 items-center gap-2 rounded-md bg-paper px-6 text-[15px] font-[600] text-ink transition-transform active:scale-[0.97]"
            >
              Acessar o Finance <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-rule">
        <div className="mx-auto flex max-w-[1080px] flex-col gap-3 px-4 py-8 text-[13px] text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span>
            © {YEAR} Cauã ·{" "}
            <a href={PORTFOLIO} target="_blank" rel="noreferrer" className="font-[560] text-ink-2 hover:text-accent">
              bycauazin
            </a>
          </span>
          <span>React · Node.js · PostgreSQL</span>
        </div>
      </footer>
    </div>
  );
}
