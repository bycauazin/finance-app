# Desenvolvimento

Como rodar o Cacau no seu computador. Para publicar, veja [DEPLOY.md](DEPLOY.md).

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

## Testes

```bash
cd finance-back
npm run test:unit           # regras de dinheiro e datas
npm run test:integration    # API + banco finance_test (isolamento, auth, CSRF…)

cd finance-front
npm test
```

Os mesmos testes rodam no GitHub Actions a cada push ([.github/workflows/ci.yml](../.github/workflows/ci.yml)), com um PostgreSQL descartável.
