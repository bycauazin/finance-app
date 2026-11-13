# Utils — Contrato da pasta

## 1. Responsabilidade

Funções **puras** e reutilizáveis: mesma entrada → mesma saída, sem I/O, sem Express, sem banco.

| Arquivo | Conteúdo |
| --- | --- |
| `moneyUtils.js` | centavos: formatar, interpretar texto, dividir parcelas sem perder centavos |
| `dateUtils.js` | datas civis e meses (`AAAA-MM`), "hoje" em America/Sao_Paulo, somar meses sem "somar 30 dias" |
| `monthSummary.js` | resumo do mês: salário − contas, pago, falta pagar, atrasadas, contas por origem |
| `cardUtils.js` | em que fatura cai uma compra, parcela de cada mês, calendário de parcelas |
| `monthLabel.js` | "2026-11" → "nov/26" para mensagens |

## 2. Contrato

- Recebe só dados; pode lançar `Error`; não define status HTTP.
- 100% coberto por testes unitários (`__tests__/unit`).
