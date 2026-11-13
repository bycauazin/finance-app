import { ArrowDownLeft, ArrowUpRight, Check, ListChecks, MousePointerClick, PiggyBank, Settings } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { useAuth } from "@/auth/AuthProvider";
import { Button } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/Layout";
import { useToast } from "@/components/ui/Toast";
import { api } from "@/lib/api";

function Card({ icon: Icon, tone = "accent", title, children }) {
  const tones = { accent: "bg-accent-soft text-accent", paid: "bg-paid-soft text-paid", late: "bg-late-soft text-late" };
  return (
    <div className="sheet flex gap-3.5 px-5 py-4">
      <span className={`grid size-9 shrink-0 place-items-center rounded-[10px] ${tones[tone]}`} aria-hidden>
        <Icon className="size-[18px]" />
      </span>
      <div className="min-w-0 text-[14px] leading-relaxed text-ink-2 [&_strong]:font-[600] [&_strong]:text-ink">
        <p className="mb-0.5 text-[15px] font-[620] text-ink">{title}</p>
        {children}
      </div>
    </div>
  );
}

/** "Como usar": short — the everyday buttons and where the set-up lives. */
export function HelpPage() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [reopening, setReopening] = useState(false);

  async function reopenGuide() {
    setReopening(true);
    try {
      const res = await api("/me", { method: "PATCH", body: { onboardingCompleted: false } });
      setUser(res.data.user);
      navigate("/mes");
    } catch (e) {
      toast.error(e.message);
      setReopening(false);
    }
  }

  return (
    <div className="flex max-w-3xl flex-col gap-7">
      <PageHeader
        eyebrow="Como usar"
        title="Seu mês, sem planilha"
        description="Uma lista do que pagar e receber no mês. O que se repete aparece sozinho; o resto você registra com dois botões."
        actions={
          user?.onboardingCompletedAt && (
            <Button variant="secondary" onClick={reopenGuide} loading={reopening}>
              <ListChecks className="size-4" aria-hidden /> Mostrar primeiros passos
            </Button>
          )
        }
      />

      <section className="flex flex-col gap-3">
        <h2 className="label">No dia a dia (tela do Mês)</h2>
        <Card icon={ArrowUpRight} title="Saída: gastei dinheiro">
          Valor, com o quê e <strong>como pagou</strong>. <strong>Pix/Débito</strong> sai na hora do saldo da conta. <strong>Crédito</strong> vai para a fatura do cartão: à vista ou em <strong>2x, 3x, 10x…</strong>, e as parcelas aparecem sozinhas nos próximos meses.
        </Card>
        <Card icon={ArrowDownLeft} tone="paid" title="Entrada: entrou dinheiro">
          Freela, venda, reembolso… Soma ao saldo da conta. O salário não precisa: ele já aparece todo mês, é só marcar ✓ quando cair.
        </Card>
        <Card icon={Check} tone="paid" title="✓ Paguei uma conta da lista">
          Contas fixas, faturas e parcelas já estão na lista do mês. Quando pagar, clique no círculo. Veio um valor diferente? Clique no valor e digite.
        </Card>
        <Card icon={PiggyBank} title="Guardar / investir">
          Passa dinheiro do Nubank para a reserva ou para os investimentos. Não conta como gasto.
        </Card>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="label">De vez em quando (Configurações)</h2>
        <div className="sheet overflow-hidden">
          <table className="w-full text-[14px]">
            <tbody className="divide-y divide-rule">
              {[
                ["Contas fixas", "O que se repete todo mês (psicólogo, internet, salário). Mudou o valor? Edite aqui “daqui pra frente”.", "/configuracoes/contas-fixas"],
                ["Cartões", "Nome, dia que fecha e dia que vence. Aqui você vê as faturas e as compras parceladas.", "/configuracoes/cartoes"],
                ["Empréstimos", "Valor da parcela, quantas são e quantas já pagou.", "/configuracoes/emprestimos"],
                ["Contas e caixinhas", "Nubank (principal), reserva, investimentos e Caju (benefício).", "/configuracoes/contas"],
              ].map(([name, what, to]) => (
                <tr key={name} className="align-top">
                  <td className="w-40 px-4 py-3">
                    <Link to={to} className="font-[580] text-accent hover:underline">
                      {name}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-ink-2">{what}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="label">Primeira vez</h2>
        <Card icon={Settings} title="Cadastre uma vez, em Configurações">
          <ol className="mt-1 list-decimal space-y-1 pl-5">
            <li>
              <strong>Contas e caixinhas:</strong> o Nubank com o saldo de hoje (e reserva, investimentos, Caju se tiver).
            </li>
            <li>
              <strong>Contas fixas:</strong> salário e contas que se repetem, começando no mês atual.
            </li>
            <li>
              <strong>Cartões</strong> e <strong>Empréstimos</strong>, se tiver.
            </li>
          </ol>
        </Card>
        <Card icon={MousePointerClick} title="Depois, é só o Mês">
          Marque o ✓ no que já pagou e use <strong>Saída</strong> e <strong>Entrada</strong> no dia a dia. Os outros meses e os Relatórios mostram o que vem pela frente.
        </Card>
      </section>
    </div>
  );
}
