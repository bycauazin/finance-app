# Services — Contrato da pasta

## 1. Responsabilidade

Regras de negócio e orquestração dos casos de uso: o "como" e o "quando" do domínio financeiro.

> Regra prática: se a lógica faz sentido fora do HTTP, ela pertence a Services.

## 2. Contrato

- **Entrada:** dados já validados. Nunca recebe `req`, `res` ou `next`.
- **Saída:** dados puros (DTOs). Não formata resposta HTTP.
- **Erros:** lança erros de domínio de `src/shared/errors.js` (`NotFoundError`, `ConflictError`, `ValidationError`, `StatusError`).
- **Banco:** só via DAOs. Operações que mexem em mais de uma tabela rodam em `withTransaction` (`src/database/transaction.js`), passando `{ tx }` a cada DAO.
- **Logs:** apenas `logger.js`, só metadados (ids, contagens), nunca valores digitados ou senhas.

## 3. Convenções

- Arquivo `XyzService.js`, classe exportada como instância (`export default new XyzService()`).
- `security/`: senha (Argon2id) e sessões.
- [`telegram/`](telegram/README.md) interpreta as mensagens do bot e aciona os serviços de lançamentos e desejos.

| Service | Domínio |
| --- | --- |
| `AuthService` | login com rate limit, perfil, troca de senha |
| `UserService` | criação de usuário (script `user:create`) |
| `AccountService` | Meu dinheiro: contas, conta principal, saldos derivados, transferência, ajuste de saldo, crédito do benefício, histórico |
| `LedgerService` | livro-razão: única forma de mexer em saldo |
| `CategoryService` | categorias |
| `RecurringService` | contas fixas e salário ("a partir deste mês") |
| `MonthService` | a planilha do mês: materialização (fixas, faturas, parcelas), pagar, pular, avulsos |
| `CardService` | cartões, compras parceladas, valor e detalhe de cada fatura |
| `LoanService` | empréstimos: parcelas por mês, saldo devedor, quitação |
| `DemoService` | conta de demonstração: pessoa fictícia com 3 meses de histórico, que mostra cada tela (contas, cartão e assinaturas, fixas, avulsos, adiantamento de fatura, empréstimo, dívidas, desejos e conquista). Ao criar uma tela nova, dê dados a ela aqui. Teste: [demo.test.js](../../__tests__/integration/demo.test.js) |
| `AuditService` | trilha de auditoria |
| `logger` | log estruturado (o único lugar que escreve no console) |
