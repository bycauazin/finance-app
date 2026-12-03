# finance-app · estado atual

## Entrega (2026-12-03) · escrita CACAU e imagem de prévia

- O usuário autorizou aplicar o lettering ao site inteiro, fazer commit e publicar em produção. O componente `BrandWord` atende os cabeçalhos públicos, a área autenticada, as telas de demonstração e a abertura. A prévia reaproveita o desenho do A com a semente.
- Aplicada à prévia a opção B, “Marrom escuro”, escolhida pelo usuário. A semente forma a barra do segundo A, o U foi aproximado e a assinatura bycauazin ganhou peso. As pranchas editáveis estão em `finance-front/brand/`.
- A composição mantém a logo oficial grande acima do nome e o fundo carvão com notas e grãos suaves. Os três gráficos usam cartões escuros e uma paleta sem marrom. As barras de gastos e a linha de saldo têm totais em reais, uma cédula com “R$” e uma pilha de moedas redesenhada. Os valores são fictícios e vêm da landing.
- O usuário escolheu a frase da página inicial: “Seu dinheiro, organizado e sem planilha.” A prévia e os metadados usam a mesma frase, com “dinheiro” e “sem planilha.” em destaque na imagem.
- `finance-front/public/og-image.png` (1200×630) gerada por código com `npm run og-image` (HTML e fontes embutidas, Chrome/Edge headless e sharp). Metadados Open Graph e Twitter no index.html. O service worker exclui a imagem do precache e do fallback de navegação.
- Build, 36 testes e lint passaram com avisos preexistentes. PNG, metadados e service worker conferidos no build. A escrita com a semente apareceu no Chrome na página inicial, no login e na abertura.
- A publicação é disparada pelo push na `main`. Conferir a imagem de prévia e o site no domínio de produção após o deploy.

## Publicado (2026-11-30) · notas do cursor vazias no app

- O rastro de notas do cursor dentro do app (AppLayout) estava com MoneyTrail solid (notas com fundo opaco/branco). Agora sem solid: notas vazias como na landing; só a tela de login (AuthShell) mantém solid. Testes front 36 ok, build ok.

## Em andamento (2026-11-29) · cores do ícone · não commitado

- public/logo.svg: contorno afinado para 80 e depois voltou a 150 (pedido do usuário). Regerados pwa-192, pwa-512, maskable (npm run icons) e apple-touch-icon 180 px (sharp). Depois: contorno creme #F2E9DC → branco #FFFFFF e fita #B8865F → #8B5A3C (mais escura), ícones regerados. Site com o mesmo padrão: logo-sticker.svg (contorno branco, fita #8B5A3C), logo-sticker-light.svg (contorno #8B5A3C, fita branca), favicon.svg (as duas versões pelo tema) e favicon.ico regerado; ?v= subiu para 7. README do front e comentário do Brand.jsx atualizados. Nome CACAU e "by" da assinatura em #8B5A3C no claro e #A5714C no escuro (--brand-word em index.css; --cacau da abertura em site-intro.css). Falta: commit quando o usuário pedir.

## Domínio novo (2026-11-28)

- Site agora em https://cacau.bycauazin.com.br (cacaubc.vercel.app e os antigos dão DEPLOYMENT_NOT_FOUND). Webhook do Telegram registrado em https://cacau.bycauazin.com.br/api/telegram/webhook (pending 0, sem erro). Textos da landing, telegram-setup, README e CONTEXT com o domínio novo. APP_ORIGIN na Vercel conferido pelo usuário (domínio novo).

## Publicado (2026-11-28) · entrada prevista (a receber)

- Bug: entrada extra com data futura (13º em 18/12, lançado em 28/11) era gravada como recebida e somava no saldo na hora. Agora: data futura → linha PENDING "a receber" (Entrada rápida, formulário do mês e bot do Telegram); entra na previsão (summary.extras.plannedCents, balanceCents, "+ A receber"); o saldo só muda no "Recebi". Servidor recusa criar item pago com data futura (422 em paidAt). Saída rápida com data futura vira "a pagar". Empréstimo recebido e compra de desejo exigem data de hoje ou anterior.
- Testes: back 397 ok (+2 integração em months.test.js, +1 unitário), front 36 ok, build ok. Sem migração.

## Publicado (2026-11-28) · empréstimos visíveis · main em 59cad92

- Pedido: empréstimos na tela Início e em Meu dinheiro → Dívidas (junto de "quem eu devo"); botão visível para quitar as últimas parcelas (valor da parcela, quanto paguei, desconto nos juros registrado); empréstimo sempre separado de cartão.
- Feito (só front): LoansBoard.jsx (lista + ações, variant page/section) e loan-totals.js; LoansPage virou cabeçalho + LoansBoard; botão "Quitar últimas parcelas" em cada empréstimo ativo (PrepayDialog com verb="Quitar"); quadro "Desconto nos juros". DebtsTab.jsx: total devido (pessoas + empréstimos) + DebtsSection + LoansBoard section (#emprestimos). Início: atalho "Empréstimos: faltam R$…" e grupos "Cartões" e "Empréstimos" separados no Para pagar. Relatórios: quadros Cartões e Empréstimos separados (Metrics aceita 5 itens).
- Testes front 36 ok, build ok, lint sem avisos novos. Publicado na main (59cad92). Falta: usuário conferir no site depois do deploy.

## Em andamento (2026-11-26, noite) · não commitado

- "O que mais se repete" conta compras 1x no cartão no mês da compra (cardOneOffLines). Nova aba Configurações → Instalar app (InstallSettings.jsx, useInstallPrompt em lib/pwa.js). Testes 36 ok, lint e build ok. Falta: usuário testar no celular depois do deploy; commit quando pedir.

## Ponto de retomada (2026-11-26, madrugada)

- Cacau no ar em https://cacaubc.vercel.app (financebycauazin.vercel.app redireciona com 308). main em f8c05ef.
- Publicado nesta sessão: rename Finance→Cacau, visual (carvão #222222, verde original, marrom #694633 em detalhes), logo adesivo + CACAU (DM Serif Display) + <bycauazin/>, abertura animada (toda carga da landing), ícones verdes, CSRF aceita o próprio host (582d72c), janelas no celular acompanham o teclado e rastro do cursor no app (1a8bddd), ícone da aba sem fundo (f8c05ef).
- Conferido em 2026-11-26: APP_ORIGIN na Vercel já é o domínio novo (o antigo é recusado) e o webhook do Telegram está em https://cacaubc.vercel.app/api/telegram/webhook (pending 0, sem erro). Falta só o usuário conferir o nome do bot no BotFather e testar as janelas no celular.
- Prompt de revisão de segurança/visual guardado em .agents/prompts/revisao-seguranca-visual.md: só rodar com ok do usuário.
- Testes do front: rodar a partir de C:\ maiúsculo (ver DECISIONS).

## Tarefa atual (2026-11-25, noite): Finance → Cacau · branch feat/cacau → main

Pedido do usuário: renomear para **Cacau**, logo oficial (adesivo do landing-page), assinatura `<bycauazin/>`, abertura animada, e o visual: **manter o original do Finance trocando só o azul-marinho pelo carvão `#222222`; o verde continua igual; marrom `#694633` como detalhe (~10%)**. Ver DECISIONS.md (2026-11-25 · Visual do Cacau).

Feito: tokens (index.css, --cacau), landing (painel "bolha" #2b2b2b, notas e moedas verdes, "sem planilha." marrom, pontinhos e rótulos marrons), nome CACAU (BrandWord, DM Serif Display, escolhida pelo usuário) + <bycauazin/> no topo da landing, login e app; logo e ícones (fita marrom, interior verde, quadrado carvão); SiteIntro; textos Finance→Cacau em front/back/docs; endereço cacaubc.vercel.app nos prints e no telegram-setup.
Testes: front 35 ok (rodar de C:\ maiúsculo, ver DECISIONS), lint sem erros, build ok; back 392 ok.
Fonte do CACAU: DM Serif Display (opção 04 da página de fontes), em .brand-word e .intro-word.
Depois do deploy (usuário): domínio cacaubc.vercel.app na Vercel, APP_ORIGIN, webhook do Telegram (npm run telegram:setup ou scripts/telegram-setup.js), nome do bot no BotFather.

## Anotações do usuário (2026-11-25) · a fazer

1. **Escolher a logo.** Decidir estilo e paleta na página de estudo (https://claude.ai/artifact/DReu3JXyue83X4RCfkNGvs): selo com cor fixa x seguir o site, traçado/fita engrossada, nome "bycauazin" e monograma "BC". O usuário cola a escolha no chat e aí aplica nos projetos.
2. **Animação de entrada no site.** Ao abrir o site, uma animação de abertura. Em aberto: cada projeto com uma animação diferente, ou a mesma animação com as cores de cada um.
3. **Tela de carregamento.** Enquanto o site carrega, a logo no meio da tela com um indicador de carregamento animado e bonito.
4. **Transição de janela.** Animação ao trocar de tela/janela no Finance. O routine-app já tem (keyframes em `routine-front/src/index.css`: dialog-in, slide-from-right/left); usar como referência.


## Ponto de retomada (2026-11-25, tarde)

- Tudo publicado na main: bot entende pedidos livres de desejo, também pela IA com o intent add_wish (1708a5a); a demo mostra todas as telas (96e2861); PWA instalável (cace7b9); barra lateral de seções no app, na landing e no contato (7f1416a); botão de demonstração e prévia /dev/inicio; memória .agents e READMEs.
- Conferir depois do deploy: "Instalar app" no Android e tela cheia no iPhone (só em https); abrir o app instalado sem internet já logado (não testado localmente por causa do limite de demonstrações por IP).
- Migração de produção dos desejos: já feita em 23/11 (registro 13:44, commit 67a7175). Nenhuma migração nova desde então.
- Pendências antigas que continuam: lembrete de vencimento no bot, não renomear Finance → Cacau ainda.

## Bot do Telegram e lista de desejos (2026-11-25)

- Corrigido localmente: “colocar na lista de desejos escova eletrica com valor estimado de 30 reais” caía no fluxo de despesa. O parser agora retorna desejo “Escova eletrica” com 3.000 centavos. Aceita também o item antes da lista e preserva números do nome quando o valor estimado é explícito.
- Adicionados testes de parser, regressão pelo webhook e mapa da documentação. Os 111 testes direcionados do parser passaram. Uma tentativa de integração concorrente encontrou impasses no banco finance_test enquanto a suíte anterior ainda executava.
- Próximo passo: depois que a suíte anterior terminar, rodar a integração do Telegram sozinha no finance_test e confirmar a persistência do desejo pelo webhook. A correção está no workspace local e não foi publicada. As mudanças anteriores da demonstração e da prévia continuam no workspace.

## Acesso à demonstração (2026-11-25)

- Implementado no frontend local: botão na landing com ou sem sessão, botão no login e item no avatar das contas reais. useOpenDemo compartilha o POST /api/v1/auth/demo e o recarregamento de /mes. A saída da demonstração segue para /login.
- O backend já aceitava sessão autenticada no endpoint. Sem alterações no servidor. No Chrome local, conferidos landing anônima, login, avatar autenticado e landing autenticada. Conferidos também item oculto na conta fictícia, saída para o login e dados preservados da conta sintética.
- Front: lint terminou com avisos do projeto e sem erros; 35 testes e build passaram. A verificação de navegador foi feita em etapas após o limite de requisições local.
- Alterações no workspace, sem commit ou deploy. A prévia do estudo visual continua separada.

## Ponto de retomada (2026-11-25)

- Produção confirmada na Vercel. A main e a origin/main estão em 4801a8d, com cantos de 4 px nos painéis e controles retangulares. O gráfico Relatórios → Dia a dia usa verde floresta e verde oliva nos dois temas desde 28b7487.
- A prévia da conta de demonstração fica só em dev, em http://127.0.0.1:5180/dev/inicio, com API local na porta 3344. A rota e a API responderam HTTP 200 na rechecagem. As mudanças locais desse estudo e sua documentação estão fora de commit.
- Validação já feita: 35 testes do frontend, build e Chrome. Os arquivos públicos da Vercel confirmaram os cantos, a paleta e a ausência da rota de prévia.
- Nenhuma pendência de publicação para este ajuste.

## Objetivos anteriores
1. Bot: corrigir travamento (504) e responder "quanto gastei no mês" — FEITO localmente, aguardando o usuário autorizar commit/push só desses arquivos.
2. Lista de desejos (feita pelo Codex): ajustes pedidos pelo usuário + 4 ideias novas — EM ANDAMENTO.

## Status
Bot e lista de desejos prontos localmente (356 testes back, 35 front, build ok). Prévia local para o usuário: http://localhost:5180 (back na 3344, banco local de dev). Aguardando: (1) ok do usuário na prévia; (2) autorização de commit/push + migração de produção.

## Feito
- Bot: causa do travamento = SDK do Gemini tentava de novo até 4x (429/5xx), passava dos 30s da Vercel → 504 → Telegram reenviava a mesma mensagem e segurava as seguintes. Agora: sem retry, 10s + prazo total; mesmo update_id é ignorado (request_counters `telegram-update:<id>`); "digitando…" enquanto a IA lê.
- Bot: nova pergunta `spent_month` ("quanto gastei no mês", "…com avulsos", "…no cartão", "…em contas", "mês passado", "em outubro", "/mes"). Regras em parser.js + intent na IA. Total = avulsos + cartão à vista (igual à pergunta do dia); contas/faturas pagas à parte.
- Desejos: 4 migrações viraram 2 (20261123160000_wish_category_kind, 20261123160100_wishes). O ADD VALUE do enum precisa de migração própria. Banco de teste recriado; banco local de dev recebeu as 2 (antes não tinha as tabelas de desejos).
- Desejos: "Registrar saída" começa com o valor estimado.

- 2026-11-24: bot lista os desejos ("listar/mostrar lista de desejos", "meus desejos", "/desejos", "desejos de prioridade alta") por regra e por IA (intent "wishes"); resposta curta com N itens + soma das estimativas. Antes a IA não tinha esse intent (respondia "none"). Na janela da lista de desejos: soma dos itens filtrados ao lado da contagem ("Para comprar · 3 · R$ 1.200", conquistas somam o pago). Commit 30deaed, push na main (deploy Vercel).

- 2026-11-24 (2): mês mostra "Avulsos no cartão" (compras no cartão feitas no mês, só informativo, abre o mês da fatura; API /months/:ym devolve cardPurchases). Bot: 4 perguntas novas por regra + IA: wishes_fit (o que da lista cabe na sobra), income_month, fixed_bills, debts (dívidas + empréstimos). Decisão do usuário: IA continua só escolhendo a pergunta (sem receber dados); cada pergunta nova vira rota. 380 back, 35 front. Commit 68d35b5, push na main.

- 2026-11-24 (3): bloco virou "No cartão neste mês", logo depois de Adiantamentos (antes das Saídas avulsas). Inclui assinaturas no cartão cobradas no mês (MonthService.subscriptionsChargedIn: dia da assinatura + fechamento → fatura; sem dia = depois do fechamento, data null). 382 back, 35 front. Commit ba8d523, push na main.

## Próximos passos
1. Usuário: autorizar commit+push dos arquivos do bot (telegram/*, TelegramDao, testes telegram*) separado da lista de desejos.
2. ~~Ideias da lista de desejos~~ feitas: "cabe na sobra do mês" (MonthService.leftThisMonth, por prioridade, API calcula), "na lista há N dias", pago × estimado (por item e total das conquistas), bot "quero comprar X [valor]" cria desejo e gasto parecido oferece botão "⭐ É o desejo X". Lista fica sempre visível em todos os meses (decisão do usuário).
3. ~~Desejos: commit e `npm run db:deploy:prod`~~ feito em 23/11 (67a7175).
4. NÃO renomear Finance → Cacau ainda (usuário está fazendo a logo). Ao renomear: nunca mudar os rótulos "finance:..." em src/services/security/secrets.js.
5. Bot: lembrete de vencimento (tarefa diária na Vercel).

## Problemas conhecidos / pendências
- Testes no Windows: rodar de um caminho com "C:" maiúsculo (PowerShell Set-Location C:\...). Com "c:" minúsculo o vitest falha em todos os arquivos ("Cannot read properties of undefined (reading 'config')").
- Landing page: publicar no Firebase (precisa de `npx firebase-tools login` do usuário).
- Arquivos de memória (`.agents/`, `AGENTS.md`, `CLAUDE.md`) ainda não commitados — decisão do usuário.

## Testes
Back 354 passando (2026-11-23 13:10). Front não rodado desde a mudança de 1 linha no QuickEntryDialog.

## Estudo visual do início do Finance (2026-11-25)
- Prévia interativa pronta em http://127.0.0.1:5180/dev/inicio (API local na 3344). Rota exclusiva de dev com a conta de demonstração e as três abas reais do Início. Quatro layouts: Atual, Cantos discretos, Planilha e Extrato. Validada no Chrome, incluindo tema e navegação de mês. Mudanças da prévia ficaram no workspace para avaliação.
- Gráfico Relatórios > Dia a dia publicado com dois tons de verde (claro e escuro), commit c524f50 na main. CSS confirmado na Vercel, 35 testes do front e build passaram. Prévia ausente do bundle de produção.

## Cantos discretos no Finance (2026-11-25)
- Aplicado raio de 4 px em painéis e controles do frontend, incluindo telas públicas e autenticadas. A prévia continua em http://127.0.0.1:5180/dev/inicio e abre no padrão aprovado. 35 testes, build e Chrome passaram. As mudanças globais estão no workspace.
- Nova paleta do gráfico: verde floresta e oliva, ajustados por tema. Commit isolado 28b7487 enviado à main.
- A nova paleta foi confirmada no CSS público da Vercel. A prévia local respondeu HTTP 200 na rechecagem.
- Cantos de 4 px publicados no commit 4801a8d. CSS público da Vercel confirmou os raios, a paleta verde do gráfico e o bundle sem a rota temporária.
