# Bot do Telegram

[TelegramService.js](TelegramService.js) recebe mensagens e encaminha as ações do bot. [parser.js](parser.js) interpreta pedidos diretos antes da [IA de reserva](ai.js). Pedidos para adicionar à lista de desejos aceitam um valor estimado, por exemplo “colocar na lista de desejos escova elétrica com valor estimado de 30 reais”.

A IA é chamada quando as regras não entendem ou provavelmente leram errado (palavra com erro de digitação, sobra longa, ou uma "saída" que fala em desejo/lista). Ela só escolhe o tipo de pedido e os campos; nunca recebe dados do app. Tipos: lançamento, perguntas (gasto, entradas, saldo, contas, faturas, desejos, dívidas…) e `add_wish` (adicionar à lista de desejos).

As regras são cobertas por [testes do parser](../../../__tests__/unit/telegram-parser.test.js), a checagem da leitura da IA por [testes da IA](../../../__tests__/unit/telegram-ai.test.js) e o fluxo pelo [teste de webhook](../../../__tests__/integration/telegram.test.js) (lá a IA é falsa, controlada por cada teste).
