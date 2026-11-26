# finance-app · decisões técnicas

<!-- Uma entrada por decisão: o que foi decidido e por quê. Só acrescente; não reescreva entradas antigas. -->

### 2026-11-23 07:34 · claude
Memória entre agentes em .agents/ (Markdown versionado) + kit agent-handoff com hooks iguais no Claude e no Codex; journal com um arquivo por registro para nenhum agente sobrescrever o outro.

### 2026-11-23 11:16 · codex
Desejos são dados por usuário; a estimativa é apenas planejamento. O formulário de saída usa as rotas financeiras existentes e confirma a conquista na mesma transação. O Histórico desfaz a ação em conjunto. A conquista conserva o valor e a forma de pagamento do registro original.

### 2026-11-23 11:43 · codex
Categorias de desejos usam o tipo WISH no cadastro existente, com vínculo por usuário. A migração mapeia as categorias antigas e os snapshots do Histórico para os IDs novos.

### 2026-11-23 13:08 · claude
Gastos do mês = avulsos + cartão à vista (como o do dia); contas e faturas pagas aparecem à parte, porque a fatura paga compras de outros meses

### 2026-11-23 13:20 · claude
Lista de desejos não é ligada a mês: aparece sempre no início. 'Cabe na sobra' usa a mesma sobra da pergunta 'quanto posso gastar' do bot (MonthService.leftThisMonth)

### 2026-11-24 22:49 · claude
IA do bot so classifica a pergunta em intents fixos; nao recebe dados financeiros. Perguntas novas = rota nova + intent.

### 2026-11-24 23:13 · claude
Assinatura no cartao continua guardada pelo mes da fatura; o mes da cobranca e calculado (dia + fechamento do cartao) so para mostrar.

### 2026-11-25 11:15 · claude
Adicionar desejo também pela IA (intent add_wish); a IA continua sem receber dados do app.

## 2026-11-25 · Testes do front e a letra do drive
O vitest do finance-front falha em todos os arquivos ("reading 'config'") quando o diretório atual usa `c:` minúsculo (VS Code/Git Bash). Rodar a partir de `C:\Users\...\finance-front` (PowerShell `Set-Location` com C maiúsculo) passa. Não é problema de código.

## 2026-11-25 · Visual do Cacau
Decisão do usuário: manter o visual original do Finance e trocar só o azul-marinho pelo carvão `#222222`; o verde continua igual (lima no escuro, `#4f7f00` no claro); marrom cacau `#694633` só como detalhe (~10%: nome CACAU, "by" da assinatura, pontinhos dos marcadores, "sem planilha."). No escuro o texto marrom usa `#b07f60` (o `#694633` não lê sobre carvão). Logo adesivo: contorno bege, fita marrom, interior verde.
