# Cacau · bycauazin

[![Cacau: controle financeiro](https://cacau.bycauazin.com.br/og-image.png)](https://cacau.bycauazin.com.br)

**[Abrir o app](https://cacau.bycauazin.com.br)** (tem conta de demonstração)

Comecei o Cacau porque a minha planilha do mês, com faturas parceladas, empréstimos e reserva, estava ficando impossível de manter. Hoje é o que eu e algumas pessoas próximas usamos todo mês: contas fixas e salário, cartões com cada parcela na fatura certa, empréstimos, saldos e relatórios com previsão. Para anotar um gasto, mando uma mensagem para o bot no Telegram.

## Por dentro

- Dinheiro guardado em **centavos inteiros**, para nunca dar erro de arredondamento.
- Todo cálculo fica no backend, numa API em camadas (rotas → validação com Zod → controllers → services → DAOs), e toda consulta é filtrada pelo usuário.
- Cada mudança de dinheiro entra num histórico que dá para desfazer.
- O bot entende as mensagens por regras; a IA (Gemini) só entra quando as regras não dão conta.

Testes com Vitest, unitários e de integração.

## Como foi feito

Fiz com a ajuda de agentes de IA (Claude Code e Codex): eu decido o que construir e como, e eles me ajudam a escrever. As pastas `.agents/`, `AGENTS.md` e `CLAUDE.md` são a memória que os dois compartilham.

## Estrutura

```
finance-app/
├── finance-back/    API — Node.js + Express + PostgreSQL (Prisma), estrutura em camadas no padrão do Desk-API
├── finance-front/   Interface — React + Vite + Tailwind
└── docs/            Arquitetura e regras de negócio
```

Tudo em **JavaScript**. Decisões técnicas e regras contábeis: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

Em [docs/README.md](docs/README.md) está o mapa da documentação. A [prévia interativa do Início em desenvolvimento](finance-front/README.md#prévia-do-início) usa a conta de demonstração do Cacau.

O [README do frontend](finance-front/README.md#prévia-de-link-ogimage) explica como gerar a imagem que acompanha o link do Cacau.

Os [estilos compartilhados do frontend](finance-front/src/README.md) definem cantos de 4 px para painéis e controles retangulares.

O botão **Ver demonstração** aparece na página de apresentação, no login e, para contas reais, no menu do avatar. Abrir a demonstração troca a sessão atual por uma conta fictícia temporária.

O [bot do Telegram](finance-back/src/services/telegram/README.md) aceita pedidos como “colocar na lista de desejos escova elétrica com valor estimado de 30 reais”.

## Requisitos

- Node.js 24+
- PostgreSQL 15+ (testado no 18)

## Como rodar (desenvolvimento)

### 1. Banco de dados

Crie um usuário próprio do app e os bancos de dev e de testes. Rode como superusuário (`postgres`) e troque a senha:

```sql
CREATE ROLE finance LOGIN PASSWORD 'troque-esta-senha' CREATEDB;
CREATE DATABASE finance OWNER finance ENCODING 'UTF8';
CREATE DATABASE finance_test OWNER finance ENCODING 'UTF8';
```

### 2. API

```bash
cd finance-back
cp .env.example .env        # preencha DATABASE_URL, TEST_DATABASE_URL e AUTH_SECRET (veja abaixo)
npm install
npm run db:deploy           # aplica as migrations
npm run user:create         # cria o primeiro usuário (admin), de forma interativa
npm run dev                 # http://localhost:3333
```

**AUTH_SECRET** é o segredo do servidor: entra no hash de cada senha e assina os tokens de sessão e
dos links por e-mail. Gere um seu (um para desenvolvimento, outro para produção) e cole no `.env`:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Não troque depois que houver contas: as senhas deixam de funcionar. Em desenvolvimento
(`MAIL_PROVIDER="console"`), os e-mails de confirmação e de nova senha aparecem no terminal do back,
com o link para abrir.

### 3. Interface

```bash
cd finance-front
npm install
npm run dev                 # http://localhost:5173
```

Abra http://localhost:5173 e entre com o usuário criado.

## Publicar (Vercel + Neon)

Site e API ficam num só projeto da Vercel, no mesmo endereço:

- `finance-front` é compilado e servido como site;
- `api/index.js` roda o mesmo Express do `finance-back` como função (`/api/*`);
- o banco é um PostgreSQL no [Neon](https://neon.tech).

A configuração está em `vercel.json`. Em produção, as variáveis ficam no painel da Vercel
(**Settings → Environment Variables**), nunca em arquivo:

| Variável | Valor |
|---|---|
| `DATABASE_URL` | endereço **pooled** do Neon (o host tem `-pooler`) |
| `AUTH_SECRET` | um segredo **novo**, diferente do de desenvolvimento |
| `APP_ORIGIN` | o endereço do site, ex.: `https://cacau.bycauazin.com.br` |
| `MAIL_PROVIDER`, `GMAIL_USER`, `GMAIL_APP_PASSWORD` | iguais aos do `.env` |
| `SIGNUP_ENABLED` | `"false"` para fechar o cadastro público |

`NODE_ENV` e `TRUST_PROXY` são definidos pelo próprio `api/index.js`.

As tabelas são criadas (e atualizadas a cada migração nova) do seu computador. Guarde o endereço
**direto** do Neon (sem `-pooler`) num arquivo próprio, `finance-back/.env.production` (o Git ignora),
com uma linha só:

```
DATABASE_URL="postgresql://...neon.tech/neondb?sslmode=require&channel_binding=require"
```

e rode:

```powershell
cd finance-back
npm run db:deploy:prod
```

Ele lê só esse arquivo, então o `.env` (banco local) nunca aponta para produção. Toda migração nova
vai primeiro para o Neon e só depois o código vai para o `main`.

Para levar os dados do banco local para o Neon (uma vez, com o Neon já com as tabelas e vazio):

```powershell
cd finance-back
$env:TARGET_DATABASE_URL="postgresql://...neon.tech/neondb?sslmode=require"; npm run db:copy
Remove-Item Env:TARGET_DATABASE_URL
```

Tudo vai numa transação só (ou copia tudo, ou nada), e no fim ele confere a quantidade de cada tabela.
Sessões e links de e-mail não são copiados. Como o `AUTH_SECRET` de produção é outro, entre no site
publicado com "Esqueci minha senha".

Função e banco na mesma região (`gru1` = São Paulo, em `vercel.json`) deixam cada resposta rápida.

## Testes

```bash
cd finance-back
npm run test:unit           # regras de dinheiro e datas
npm run test:integration    # API + banco finance_test (isolamento, auth, CSRF…)

cd finance-front
npm test
```

## Status

| Etapa | Escopo | Situação |
|---|---|---|
| 1 | Fundação: login, segurança, multiusuário | ✅ |
| 2 | Mês (planilha pago/não pago), contas fixas, salário, Meu dinheiro | ✅ |
| 3 | Cartões: fatura mensal e compras parceladas | ✅ |
| 4 | Empréstimos | ✅ |
| 5 | Relatórios e previsões, transferências, ajuste de saldo, Caju | ✅ |
| 6 | Testes E2E, deploy, backups | ⏳ |
