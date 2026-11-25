# finance-app · contexto

## O que é
Controle financeiro pessoal no formato da "planilha do mês": contas fixas e salário, faturas de cartão com parcelas, empréstimos, avulsos, saldos (disponível, reserva, investido, benefício) e relatórios. Bot do Telegram para lançar gastos e consultar. No ar em https://financebycauazin.vercel.app (Vercel publica a cada push na `main`).

## Tecnologias e estrutura
- `finance-back/`: Node 24+, Express 5, Prisma 7, PostgreSQL (Neon em produção). Camadas: routes → forms (zod) → controllers → services → daos.
- `finance-front/`: React 19, Vite, React Router, Tailwind 4.
- `api/index.js`: o Express como função da Vercel. Bot: `finance-back/src/services/telegram/` (regras + IA Gemini de reserva).
- Arquitetura e regras contábeis: `docs/ARCHITECTURE.md` (leia antes de mexer em dinheiro).

## Regras de negócio essenciais
- Dinheiro em centavos inteiros; datas civis "YYYY-MM-DD"; "hoje" em America/Sao_Paulo.
- Todo cálculo financeiro fica no backend. Toda consulta filtra por `userId`.
- Mudanças de dinheiro entram no Histórico (desfazer). Pagamento em partes usa o mecanismo de adiantamento (AccountEntry INVOICE_ADVANCE).

## Padrões de desenvolvimento
- Commits em `feat:/fix:/style:` em inglês. Textos da interface em português.
- Migração de banco: `prisma/migrations/<data>_nome`; produção com `npm run db:deploy:prod` só com autorização.
- Segredos só em `.env` / `.env.production` (fora do git) e na Vercel.

## Como rodar e testar
- Back: `cd finance-back && npm test` (vitest; unit + integration com banco de testes local).
- Front: `cd finance-front && npm run build` e `npx vitest run`.
