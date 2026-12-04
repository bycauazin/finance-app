# Cacau · controle financeiro

[![CI](https://github.com/bycauazin/finance-app/actions/workflows/ci.yml/badge.svg)](https://github.com/bycauazin/finance-app/actions/workflows/ci.yml)

[![Cacau: controle financeiro](https://cacau.bycauazin.com.br/og-image.png)](https://cacau.bycauazin.com.br)

**[Abrir o app](https://cacau.bycauazin.com.br)** (tem conta de demonstração, sem cadastro)

Comecei o Cacau porque a minha planilha do mês, com faturas parceladas, empréstimos e reserva, estava ficando
impossível de manter. Hoje eu e algumas pessoas próximas usamos todo mês: contas fixas e salário, cartões com cada
parcela na fatura certa, empréstimos, saldos e relatórios com previsão. Para anotar um gasto, mando uma mensagem para
o bot no Telegram.

## Decisões técnicas

- **Dinheiro em centavos inteiros.** Nada de `float`: somas e parcelas nunca têm erro de arredondamento. Os
  centavos que sobram de uma compra parcelada vão na primeira parcela, como fazem os bancos.
- **Parcela na fatura certa.** O dia de fechamento de cada cartão decide em que fatura cai cada compra, e adiantar
  ou quitar as últimas parcelas recalcula o que falta.
- **Cálculo só no backend.** A API é em camadas (rotas → validação com Zod → controllers → services → DAOs) e toda
  consulta é filtrada pelo usuário da sessão: um registro de outra pessoa responde 404.
- **Histórico com desfazer.** Cada mudança em dados de dinheiro guarda o antes e o depois, e pode ser desfeita.
- **Segurança de conta.** Verificação em duas etapas, aparelhos conectados, limite de requisições, proteção CSRF,
  cadastro com aprovação do admin, exportar e excluir a conta.
- **Bot do Telegram por regras.** O bot entende as mensagens por regras; a IA só entra quando as regras não dão
  conta, com limite por hora.

## Stack e testes

React 19, Vite e Tailwind no front (PWA instalável); Node.js 24, Express 5, Prisma e PostgreSQL na API. Publicado
na Vercel, com o banco no Neon.

Cerca de 270 testes na API (Vitest + Supertest, unitários e de integração com banco real) e 36 no front. Rodam a
cada push no GitHub Actions.

## Estrutura

```
finance-app/
├── finance-back/    API (Node.js, Express, Prisma, PostgreSQL)
├── finance-front/   Interface (React, Vite, Tailwind)
├── api/             a API como função da Vercel
└── docs/            arquitetura, como rodar e como publicar
```

- [Arquitetura e regras de negócio](docs/ARCHITECTURE.md)
- [Como rodar no computador e os testes](docs/DESENVOLVIMENTO.md)
- [Como publicar (Vercel + Neon)](docs/DEPLOY.md)

## Como foi feito

Com a ajuda de agentes de IA (Claude Code e Codex): eu decido o que construir, as regras e a arquitetura, reviso e
testo o que eles escrevem. As pastas `.agents/`, `AGENTS.md` e `CLAUDE.md` são a memória que os dois compartilham.
