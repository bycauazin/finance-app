# Routes — Contrato da pasta

## 1. Responsabilidade

Definição das rotas HTTP (Express Router): URL + método → cadeia de middlewares → handler do controller.

> Regra prática: Route só "conecta peças". Não implementa regra de negócio.

## 2. Contrato

- Ordem da cadeia, sempre:
    1. autenticação (`requireAuth`) — nas rotas privadas
    2. validação (`forms.<recurso>.<Ação>.validate`)
    3. controller (`XController.metodo()`)
- Caminhos vêm de `XController.routes` (constantes), não de strings soltas.
- Não acessa Service, DAO ou banco. Não processa dados.

## 3. Convenções

- Um arquivo por recurso, no plural quando fizer sentido: `accounts.js`, `categories.js`, `months.js`. Exceções: `auth.js`, `recurring.js`.
- `index.js` monta todos os arquivos; o `app.js` aplica, antes deles, `noStore`, `csrfProtection` e `loadSession` em `/api/v1`.

| Arquivo | Recurso |
| --- | --- |
| `auth.js` | login, logout, sessão, perfil e senha |
| `accounts.js` | Meu dinheiro (contas e caixinhas) |
| `categories.js` | categorias de receita/despesa |
| `recurring.js` | contas fixas e salário |
| `months.js` | a planilha do mês e as linhas dela |
| `cards.js` | cartões e compras parceladas |
| `loans.js` | empréstimos |
