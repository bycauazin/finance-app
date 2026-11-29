import { Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/Layout";
import { LoansBoard } from "./LoansBoard";

/** Configurações → Empréstimos. The same list also lives in Meu dinheiro → Dívidas. */
export function LoansPage() {
  const [newOpen, setNewOpen] = useState(false);
  return (
    <div className="flex flex-col gap-7">
      <PageHeader
        eyebrow="Empréstimos"
        title="Parcelas e saldo devedor"
        description="Cada parcela aparece no mês dela. Quando você marca como paga, o saldo devedor diminui. Para pagar as últimas antes, use “Quitar últimas parcelas”."
        actions={
          <Button onClick={() => setNewOpen(true)}>
            <Plus className="size-4" aria-hidden /> Novo empréstimo
          </Button>
        }
      />
      <LoansBoard newOpen={newOpen} onNewClose={() => setNewOpen(false)} />
    </div>
  );
}
