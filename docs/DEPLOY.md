# Publicar (Vercel + Neon)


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

