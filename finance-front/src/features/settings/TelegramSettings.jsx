import { ExternalLink, Send, Unplug } from "lucide-react";
import { useState } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { Button } from "@/components/ui/Button";
import { Badge, Card, CardHeader } from "@/components/ui/Layout";
import { QrCode } from "@/components/ui/QrCode";
import { ErrorState, Skeleton } from "@/components/ui/States";
import { useToast } from "@/components/ui/Toast";
import { api } from "@/lib/api";
import { useApi } from "@/lib/use-api";

const EXAMPLES = ["gastei 35 no almoço", "uber 22 ontem", "tênis 450 em 3x no nubank", "recebi 200 do freela", "paguei a internet", "paguei 45 da professora de inglês"];
const QUESTIONS = ["Quanto eu gastei hoje?", "O que falta pagar esse mês?", "Quanto ainda posso gastar?", "Qual o saldo das minhas contas?"];

/** Configurações → Telegram: link this account to the bot and see how to use it. */
export function TelegramSettings() {
  const { user } = useAuth();
  const toast = useToast();
  const status = useApi("/telegram");
  const [link, setLink] = useState(null);
  const [busy, setBusy] = useState(false);
  const s = status.data;

  async function createLink() {
    setBusy(true);
    try {
      setLink((await api("/telegram/link", { method: "POST" })).data);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function unlink() {
    setBusy(true);
    try {
      await api("/telegram/link", { method: "DELETE" });
      setLink(null);
      toast.success("Telegram desconectado.");
      status.reload();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  }

  if (status.error) return <ErrorState error={status.error} onRetry={status.reload} />;
  if (!s) return <Skeleton className="h-56" />;

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader
          title="Lançar pelo Telegram"
          description="Mande uma mensagem do seu jeito e o bot lança no Finance. Antes de salvar, ele mostra o resumo para você conferir."
          actions={s.linked ? <Badge tone="positive">Conectado</Badge> : null}
        />
        <div className="flex flex-col gap-4 px-5 py-5">
          {!s.enabled ? (
            <p className="text-sm text-muted">O bot ainda não está disponível neste servidor.</p>
          ) : user?.demo ? (
            <p className="text-sm text-muted">Na conta de demonstração não dá para conectar o Telegram. Crie sua conta para usar o bot.</p>
          ) : s.linked ? (
            <>
              <p className="text-sm">
                Conectado{s.username ? (
                  <>
                    {" "}
                    como <strong className="font-[620]">@{s.username}</strong>
                  </>
                ) : null}
                . Abra a conversa com{" "}
                <a className="font-[560] text-accent hover:underline" href={`https://t.me/${s.botUsername}`} target="_blank" rel="noreferrer">
                  @{s.botUsername}
                </a>{" "}
                e mande um gasto.
              </p>
              <div>
                <Button variant="secondary" size="sm" onClick={unlink} loading={busy}>
                  <Unplug className="size-4" aria-hidden /> Desconectar
                </Button>
              </div>
            </>
          ) : link ? (
            <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
              <div className="hidden rounded-[12px] bg-white p-2 sm:block">
                <QrCode value={link.url} size={152} label="QR code para abrir o bot no celular" />
              </div>
              <div className="flex flex-col gap-3">
                <p className="text-sm">
                  Toque no botão e depois em <strong className="font-[620]">Iniciar</strong> no Telegram. No computador, leia o QR code com o celular.
                </p>
                <a
                  href={link.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-10 w-fit items-center gap-2 rounded-full bg-accent px-4 text-[14px] font-[600] text-accent-ink hover:opacity-90"
                >
                  <Send className="size-4" aria-hidden /> Abrir o Telegram <ExternalLink className="size-3.5" aria-hidden />
                </a>
                <p className="text-[12.5px] text-muted">
                  O link vale por {link.expiresInMinutes} minutos e funciona uma vez.{" "}
                  <button type="button" className="font-[560] text-accent hover:underline" onClick={status.reload}>
                    Já conectei
                  </button>
                </p>
              </div>
            </div>
          ) : (
            <div>
              <Button onClick={createLink} loading={busy}>
                <Send className="size-4" aria-hidden /> Conectar Telegram
              </Button>
            </div>
          )}
        </div>
      </Card>

      <Card>
        <CardHeader title="Como escrever" description="Converse com o bot do seu jeito. As frases abaixo são exemplos, não comandos fixos." />
        <div className="grid gap-6 px-5 py-5 sm:grid-cols-2">
          <div>
            <p className="label mb-2">Para lançar</p>
            <ul className="flex flex-col gap-1.5 text-sm">
              {EXAMPLES.map((e) => (
                <li key={e} className="rounded-[8px] bg-sunk px-3 py-2 font-mono text-[13px]">
                  {e}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[13px] text-muted">
              Sem dizer a conta, sai da conta principal. Com “no cartão”, “3x” ou o nome do cartão, vira compra no cartão, na fatura certa. Se for uma conta do mês
              (“paguei a internet”), ele marca como paga; com um valor menor, paga só uma parte.
            </p>
          </div>
          <div>
            <p className="label mb-2">Para perguntar</p>
            <ul className="flex flex-col gap-1.5 text-sm">
              {QUESTIONS.map((q) => (
                <li key={q} className="rounded-[8px] bg-sunk px-3 py-2 font-mono text-[13px]">
                  {q}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[13px] text-muted">
              Escreveu com erro ou de outro jeito? A IA tenta entender, e o resumo vem marcado com 🤖 para você conferir. Tudo que o bot salva aparece no Histórico e pode ser
              desfeito.
            </p>
          </div>
        </div>
      </Card>
    </div>
  );
}
