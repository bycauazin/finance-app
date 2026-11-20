# Finance — Arquitetura e regras de negócio

Documento vivo. Registra as decisões que valem para todas as fases.

## Visão geral

```
finance-app/
├── finance-back/    API REST — Node.js 24, Express 5, Prisma 7, PostgreSQL
└── finance-front/   Interface — React 19, Vite, React Router, Tailwind CSS 4
```

- Tudo em **JavaScript** (ES Modules). Tipos documentados com JSDoc onde ajudam.
- O front nunca calcula valores financeiros que importam: **toda regra e todo cálculo ficam no backend**. O front formata e envia centavos.
- Em desenvolvimento, o Vite (porta 5173) encaminha `/api` para o Express (porta 3333). Para o navegador, front e API têm a **mesma origem** — o cookie de sessão funciona sem CORS.
- Em produção, a recomendação é a mesma topologia: um único domínio, com o build estático do front e `/api` roteado para o backend (Nginx, Caddy, ou a plataforma de deploy).

## Backend (`finance-back`)

Estrutura em camadas no padrão do Desk-API (cada pasta tem um README com o seu contrato):

```
server.js             entrypoint
src/
  app.js              monta o Express (sem listen — usado pelos testes)
  config/             env validado (Zod) e opções do cookie de sessão
  routes/             URL → requireAuth → Form.validate → Controller
  forms/              validação (req.validated); falha → 422 com mensagem por campo
  controllers/        handlers finos: { meta: { success: true }, data }
  services/           regras de negócio, transações, logger
  daos/               todo acesso ao banco, sempre filtrado por userId
  database/           Prisma Client e withTransaction
  middlewares/        sessão, CSRF, no-store, erros
  utils/              puros: dinheiro, datas, resumo do mês (100% testados)
  shared/             erros de domínio e constantes
prisma/               schema e migrations
__tests__/            unit + integration
```

Resposta da API: `{ meta: { success: true, ...meta }, data }` em sucesso e `{ meta: { success: false }, code, message, fields? }` em erro.

## A planilha do mês (centro do app)

- **Contas fixas e salário** (`recurring_items`): cadastrados uma vez, valem de `start_month` a `end_month`.
- **Linhas do mês** (`month_items`): materializadas a partir das regras **na primeira vez que o mês é aberto**, de forma idempotente (chave única regra+mês + `skipDuplicates`). Não depende de cron.
- **Editar "só este mês"** muda a linha (`is_overridden`). **Editar "daqui pra frente"** fecha a regra no mês anterior e cria uma nova a partir do mês escolhido, então os meses passados nunca mudam.
- **"Não houve este mês"** marca a linha como `SKIPPED` (ela não é recriada).
- **Pagar** cria o lançamento no livro-razão (conta principal por padrão). **Desfazer** remove o lançamento e fica registrado na auditoria.
- **Resultado do mês** = salário − contas do mês, como na planilha do usuário. Entradas extras (freela) ficam fora dessa conta. O resumo também separa as contas por origem (`bySource`: fixas, cartões, empréstimos, avulsos), usado nos relatórios.

## Telas (front)

- **Menu principal** (uso diário): Mês, Meu dinheiro, Relatórios, Configurações.
- **Mês** tem os atalhos **Saída**, **Entrada** e **Guardar / investir**. A Saída no Pix/débito cria uma linha avulsa já paga, que sai da conta. A Saída no crédito cria uma compra no cartão, à vista ou parcelada, que entra nas faturas. A Entrada cria uma entrada extra já recebida. Guardar / investir é uma transferência.
- **Configurações** (de vez em quando): Contas fixas, Cartões, Empréstimos, Contas e caixinhas, Perfil e senha, Categorias.
- **Primeiros passos**: checklist no Mês até o usuário fechar (`users.onboarding_completed_at`, via `PATCH /me { onboardingCompleted }`).

## Cartões

- O cartão guarda só nome, dia de fechamento, dia de vencimento e limite opcional. **Nunca** número, CVV ou credenciais.
- Cada cartão ativo gera **uma linha por mês** no mês (`source = CARD_INVOICE`, chave única cartão+mês). O valor é **parcelas do mês + assinaturas + "outros gastos"** (`extra_cents`).
- **Mês da fatura** = mês em que ela vence. Compra antes do dia de fechamento entra na fatura que fecha naquele mês; no dia do fechamento ou depois, na seguinte. Se o vencimento é antes do fechamento (fecha 28, vence 5), a fatura vence no mês seguinte ao fechamento (`utils/cardUtils.js`).
- Compra parcelada: a parcela *i* cai na fatura de `first_month + i`. A sobra de centavos vai para as primeiras parcelas.
- Digitar o total da fatura (ex.: o cartão "gastos do mês passado") guarda a diferença como `extra_cents`. O total não pode ser menor que parcelas + assinaturas.
- **Fatura paga fica congelada.** Compras novas ou editadas que mexeriam numa fatura paga são recusadas (409). Uma compra com parcela em fatura paga só aceita mudar nome, ícone e observações, e não pode ser excluída.
- Parcelas de meses anteriores à "primeira fatura no app" (`start_month` do cartão) contam como já pagas, para cadastrar compras que já estavam em andamento.
- **Assinaturas no cartão** (Spotify, Claude…): uma conta fixa com `card_id` não gera linha própria; entra todo mês dentro da fatura daquele cartão (só contas a pagar, nunca o salário — CHECK). Passar uma conta fixa para o cartão (ou tirar) vale "a partir do mês X" e é recusado se esse mês já foi pago do outro jeito, para nunca contar duas vezes. Uma assinatura também não pode começar, mudar de preço ou acabar dentro de uma fatura já paga.
- Desativar o cartão remove as faturas em aberto do mês atual em diante. Cartão com fatura paga não pode ser excluído. Cartão com assinatura ativa não pode ser desativado nem excluído (mova a assinatura antes).

## Empréstimos

- Parcela *n* fica no mês `first_month + (n − 1)` (`source = LOAN`, chave única empréstimo+mês). As parcelas `1..paid_outside_count` foram pagas antes do app e não aparecem.
- Saldo devedor = soma das parcelas não pagas. Juros = total das parcelas − valor recebido (quando informado).
- Mudar o valor da parcela atualiza as parcelas em aberto que não foram editadas individualmente. Diminuir o número de parcelas ("quitar") remove as futuras em aberto, mas nunca abaixo de uma parcela já paga.

## Movimentos entre contas

- **Transferência**: duas linhas no livro-razão com o mesmo `transfer_group_id` (sai de uma, entra na outra). Não é gasto nem entrada. Desfazer remove as duas.
- **Ajustar saldo**: "o saldo real hoje é X". A diferença vira um lançamento `ADJUSTMENT`, registrado na auditoria.
- **Benefício (Caju)**: o crédito é digitado pelo usuário todo mês (botão Entrada → Benefício), porque os dias na empresa variam. Vira um lançamento `BENEFIT_CREDIT` na conta `BENEFIT`. Pode haver mais de um no mês (correções). O benefício fica fora do patrimônio e fora do resultado salário − contas.
- Lançamentos com data anterior ao saldo inicial da conta são recusados (não entrariam no saldo).

## Dívidas com pessoas

- Dinheiro que o usuário deve para alguém (amigo, família), com **data opcional** (sem data = "pagar quando der"). Fica fora das contas do mês até ser pago.
- `paid_outside_cents` guarda o que já foi pago antes de anotar no app.
- Cada pagamento é uma linha `EXPENSE` paga no mês em que aconteceu (sai da conta). O valor e a data vêm dessa linha (`debt_payments` só liga a dívida à linha): editar, desfazer ou excluir a linha no mês mantém a dívida certa. Só linhas pagas contam.
- Dívida com pagamento lançado não pode ser excluída (desfaça os pagamentos antes).

## Metas e nota do mês

- Metas por usuário (`users.budget_*_pct`, padrão **50/30/20**, soma sempre 100%) e meta da reserva de emergência em meses (`reserve_goal_months`, padrão 6). Editadas em Configurações → Metas.
- A nota (0–10) é calculada no front (`lib/score.js`, função pura e testada) a partir do resumo do mês: renda = salário + extras (empréstimo não é renda); contas fixas e parcelas = fixas + empréstimos; cartão e dia a dia = faturas + avulsas; sobra = renda − as duas. Pesos: sobra 40%, contas fixas 25%, cartão/dia a dia 20%, reserva 15%.
- "Pode gastar até" = renda × (100% − meta de guardar).
- Relatórios começam no mês em que o usuário começou a usar o app (`startMonth`).

## Dinheiro

- Valores são **centavos inteiros** (`*_cents`, `integer`). Nunca `float`.
- Limite por valor: R$ 20.000.000,00 (cabe em `integer`; somas no Postgres viram `bigint`).
- Parcelamentos usam `splitInstallments`: a sobra de centavos vai para as primeiras parcelas e a soma é sempre exatamente o total (R$ 100 / 3 = 33,34 + 33,33 + 33,33).

## Datas

- **Datas civis** (competência, vencimento, data de referência) são `date` no banco e `"YYYY-MM-DD"` na API. Não sofrem com fuso.
- **Instantes** (criação, login, sessão) são `timestamptz`.
- "Hoje" é sempre calculado em `America/Sao_Paulo`.
- Somar meses respeita o calendário (31/01 + 1 mês = 28/02 ou 29/02). Nunca "somar 30 dias".

## Multiusuário e isolamento

1. Toda tabela de dados do usuário tem `user_id`.
2. Toda consulta do repository filtra por `user_id` da sessão. Updates e deletes usam a chave composta `(id, user_id)`.
3. Tabelas filhas referenciam pais por **FK composta `(pai_id, user_id)`**. O próprio PostgreSQL recusa vincular um registro a outro de um usuário diferente, mesmo que haja bug no código.
4. IDs inválidos ou de outro usuário retornam **404**, nunca 403. Não se revela que o registro existe.

## Autenticação e segurança

- **Sessões no banco**, não JWT, porque o logout e a troca de senha precisam revogar sessões na hora. O cookie guarda um token aleatório de 256 bits. O banco guarda só o **HMAC-SHA256** do token (chave derivada do `AUTH_SECRET`).
- Cookie `HttpOnly`, `SameSite=Lax`, `Secure` + prefixo `__Host-` em produção.
- **Duração da sessão**: termina depois de 30 dias sem uso (renovada quando restam menos de 15) e, mesmo usada todo dia, **no máximo 90 dias depois do login**. O "último acesso" é atualizado no máximo uma vez por hora.
- **Aparelhos conectados**: o usuário vê onde está logado e encerra um aparelho ou todos os outros (Configurações → Segurança).
- Senhas com **Argon2id** (19 MiB, t=2, p=1) com sal e um *pepper* derivado do `AUTH_SECRET`.
- **Verificação em duas etapas** (opcional, TOTP/RFC 6238, a mesma dos apps Google/Microsoft Authenticator). A chave fica cifrada com AES-256-GCM (chave derivada do `AUTH_SECRET`). Cada código vale uma vez (o último passo de 30 s aceito fica gravado). 10 códigos de recuperação, guardados só como HMAC. Depois da senha, o login devolve um *ticket* de 10 minutos; o ticket sobrevive a um código digitado errado, e 5 erros em 15 minutos bloqueiam. Ativar desconecta os outros aparelhos. Desativar, gerar novos códigos e excluir a conta pedem senha + código. Emergência: `npm run user:disable-2fa -- email`.
- **Rate limits**: login com 5 falhas por e-mail ou 30 por IP a cada 15 minutos (mesma mensagem e tempo para "e-mail inexistente" e "senha errada"); ações que mandam e-mail ou criam conta; e um limite geral de **120 requisições por minuto por IP** em toda a API, contado no banco (vale para todas as instâncias da Vercel).
- **CSRF**: requisições que alteram dados precisam do header `Origin` igual a `APP_ORIGIN` e de corpo JSON.
- Helmet (CSP restritiva na API), `Cache-Control: no-store` em todas as respostas da API, limite de 100 kB no corpo.
- Logs de erro não incluem corpo de requisição (senhas, valores).
- Cadastro público com confirmação por e-mail **e aprovação de um admin** (desligável de vez com `SIGNUP_ENABLED=false`). Depois de confirmar o e-mail, a conta fica esperando (`users.approved_at` nulo, login recusado com `ACCOUNT_PENDING`) e cada admin recebe um e-mail. Em Configurações → Usuários (só admins) o pedido é liberado (a pessoa recebe um e-mail) ou recusado (a conta é excluída). Contas criadas por `npm run user:create` já nascem liberadas. As respostas de cadastro e "esqueci a senha" são iguais exista o e-mail ou não, e os e-mails saem em segundo plano para o tempo de resposta não revelar nada.
- Troca de senha encerra todas as outras sessões; redefinição por e-mail encerra todas.
- **Demonstração**: qualquer pessoa toca em "Ver demonstração" na tela de entrada (`POST /auth/demo`) e ganha uma cópia só sua de uma pessoa fictícia (Júlia Andrade), montada pelos mesmos serviços do app, com alguns meses de histórico. Cada cópia tem `users.demo_expires_at`: some quando o visitante sai e para de funcionar depois de 24 horas (é apagada quando a próxima demo é aberta). No máximo 30 ao mesmo tempo (abrir mais uma apaga a mais antiga) e 6 por IP a cada hora. Se alguém estava logado no aparelho, a sessão dele termina. A demo não entra por senha (e-mail `demo-…@finance.invalid`, domínio reservado), não recebe e-mail, não troca senha, e-mail ou 2FA, não se exclui e não aparece em Configurações → Usuários.
- **LGPD**: "Baixar meus dados" exporta tudo o que é do usuário em JSON (sem segredos). "Excluir conta" apaga o usuário e, em cascata, todas as tabelas dele.

## Modelo contábil (vale para todas as fases)

O sistema separa **o que aconteceu com o dinheiro** (caixa) de **a que período o fato pertence** (competência).

| Conceito | Afeta saldo? | Conta como receita/despesa? |
|---|---|---|
| Lançamento previsto/pendente | Não | Só na visão de previsão |
| Lançamento pago/recebido (Pix, débito, dinheiro…) | Sim, na data do pagamento | Sim, na competência |
| Compra no cartão de crédito | Não | Sim: cada parcela na competência da sua fatura |
| Pagamento de fatura | Sim (saída de caixa) | **Não** (as parcelas já foram a despesa) |
| Transferência entre contas | Sim, nas duas contas | **Não** |
| Empréstimo recebido | Sim (entrada) | **Não**. É entrada de financiamento, não renda |
| Parcela de empréstimo: amortização | Sim (saída) | **Não** |
| Parcela de empréstimo: juros e encargos | Sim (saída) | Sim, como custo financeiro |
| Ajuste/conciliação de saldo | Sim | Não, e fica registrado |

### Saldo das contas

O saldo **nunca é armazenado**. É sempre derivado:

```
saldo atual = saldo inicial + Σ movimentações liquidadas da conta
```

A partir da Fase 2, toda movimentação efetiva de caixa (transação paga, transferência, pagamento de fatura, empréstimo recebido ou pago, ajuste) gera uma linha no **livro-razão de movimentações**, criada na mesma transação do banco que o fato de origem e apontando para ele. O saldo de qualquer conta, em qualquer data, sai desse livro.

### Correções

Registros já liquidados não são apagados silenciosamente. Valem correção auditável, estorno ou exclusão lógica. Mudanças sensíveis (saldo inicial, exclusões, troca de senha) entram em `audit_logs` com antes e depois.

## Etapas

Replanejadas em torno da planilha do mês (o jeito como o usuário já controla as finanças):

1. **Fundação** ✅: ambiente, PostgreSQL/Prisma, autenticação, multiusuário, contas, categorias.
2. **Mês + contas fixas + Meu dinheiro** ✅: planilha mensal (pago/não pago, edição inline, "só este mês"/"daqui pra frente", avulsos, extras, atrasadas), salário, caixinhas (disponível, reserva, investido, benefício), livro-razão.
3. **Cartões** ✅: fatura mensal por cartão + compras parceladas que entram sozinhas nas faturas futuras e vão sumindo conforme são pagas.
4. **Empréstimos** ✅: parcelas mensais automáticas, saldo devedor, quitação.
5. **Relatórios e dinheiro** ✅: meses lado a lado com previsão, transferências, ajuste de saldo, Caju (crédito digitado todo mês).
6. Qualidade e publicação: E2E, backups, deploy.
