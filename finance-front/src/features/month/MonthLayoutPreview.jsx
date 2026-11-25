import { useState } from "react";
import { Link, Outlet } from "react-router";
import { useAuth } from "@/auth/AuthProvider";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/States";
import { api } from "@/lib/api";
import { MonthPage } from "./MonthPage";
import "./month-layout-preview.css";

const MONTH_PREVIEW_PATH = "/dev/inicio";
const layouts = [
  { key: "previous", label: "Anterior", note: "Composição anterior, com painéis de 14 px." },
  { key: "discreet", label: "Cantos discretos", note: "Padrão atual, com cantos de 4 px nos painéis." },
  { key: "sheet", label: "Planilha", note: "Cantos retos, resumo unido ao saldo e divisórias finas." },
  { key: "statement", label: "Extrato", note: "Saldo em destaque, divisórias horizontais e resumo ao lado em telas largas." },
];

export function MonthPreviewGate() {
  const { status, user } = useAuth();
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState(null);

  if (status === "loading") return <div className="grid min-h-dvh place-items-center"><Spinner /></div>;
  if (user?.demo) return <Outlet />;

  async function openDemo() {
    setOpening(true);
    setError(null);
    try {
      await api("/auth/demo", { method: "POST" });
      window.location.reload();
    } catch (err) {
      setError(err.message);
      setOpening(false);
    }
  }

  return (
    <main className="mx-auto grid min-h-dvh max-w-xl place-content-center px-5">
      <section className="sheet grid gap-4 p-6 sm:p-8">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Prévia do Início</h1>
          <p className="mt-1 text-sm text-muted">
            Compare propostas de layout na conta de demonstração do Finance.
          </p>
        </div>
        {status === "authenticated" ? (
          <>
            <p className="text-sm text-muted">Abra este endereço em uma janela anônima para preservar sua sessão atual.</p>
            <Link to="/mes" className="text-sm font-semibold text-accent">Voltar ao Finance</Link>
          </>
        ) : (
          <Button onClick={openDemo} loading={opening}>Abrir conta de demonstração</Button>
        )}
        {error && <p role="alert" className="text-sm text-late">{error}</p>}
      </section>
    </main>
  );
}

export function MonthLayoutPreview() {
  const [layout, setLayout] = useState(layouts[1]);

  return (
    <div className="month-preview">
      <section className="mb-5 border-y border-rule py-3 md:mb-6" aria-labelledby="month-preview-title">
        <h1 id="month-preview-title" className="mb-2 text-sm font-semibold">Comparar o Início</h1>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Versões de layout">
          {layouts.map((option) => (
            <button
              key={option.key}
              type="button"
              aria-pressed={layout === option}
              onClick={() => setLayout(option)}
              className="rounded-sm border border-rule-strong px-3 py-2 text-[13px] hover:bg-paper aria-pressed:border-accent aria-pressed:font-semibold aria-pressed:text-accent"
            >
              {option.label}
            </button>
          ))}
        </div>
        <p className="mt-2 text-[13px] text-muted" aria-live="polite">{layout.note}</p>
      </section>
      <div className="month-preview-content" data-layout={layout.key}>
        <MonthPage monthPath={MONTH_PREVIEW_PATH} />
      </div>
      <details className="mt-6 border-t border-rule pt-3 text-[13px]">
        <summary className="w-fit cursor-pointer text-muted">Referências visuais</summary>
        <ul className="mt-2 space-y-1.5">
          <li><a className="text-accent underline" href="https://actualbudget.org/docs/tour/accounts/" target="_blank" rel="noreferrer">Actual Budget</a> · tabelas</li>
          <li><a className="text-accent underline" href="https://www.copilot.money/dispatch/web-app" target="_blank" rel="noreferrer">Copilot Money</a> · destaque para o saldo</li>
          <li><a className="text-accent underline" href="https://help.monarch.com/hc/en-us/articles/21846787088916-Using-Reports" target="_blank" rel="noreferrer">Monarch Money</a> · barras empilhadas</li>
        </ul>
      </details>
    </div>
  );
}
