# Empréstimos

- [LoansBoard.jsx](LoansBoard.jsx): a lista de empréstimos com todas as ações (novo, editar, **Quitar últimas parcelas**, encerrar, excluir). `variant="page"` mostra os quadros de totais (Configurações → Empréstimos); `variant="section"` é o bloco compacto de Meu dinheiro → Dívidas.
- [LoansPage.jsx](LoansPage.jsx): Configurações → Empréstimos (cabeçalho + `LoansBoard`).
- [loan-totals.js](loan-totals.js): saldo devedor, parcelas do mês, desconto nos juros e mês final. Usado também no atalho da tela Início.
- [LoanFormDialog.jsx](LoanFormDialog.jsx): registra ou edita contratos.

"Quitar últimas parcelas" usa o [PrepayDialog](../prepay/PrepayDialog.jsx) (com `verb="Quitar"`): você escolhe as parcelas a partir da última e informa quanto pagou ou o desconto. O desconto fica guardado no empréstimo (`discountCents`).

Empréstimo é separado de cartão em todas as telas (Para pagar, Relatórios).

Os testes do frontend estão descritos no [guia de desenvolvimento](../../../../docs/DESENVOLVIMENTO.md#testes).
