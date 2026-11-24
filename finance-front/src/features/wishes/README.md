# wishes

Lista de desejos, aberta pelo botão "Lista de desejos" da tela do mês ([MonthPage](../month/MonthPage.jsx)).

- [WishList.jsx](WishList.jsx): tudo da lista. `WishList` (botão + diálogo), `WishRow` (um item por linha: ícone, nome, ponto de prioridade, valor e ações em ícones; categoria, prioridade e dias na lista ficam no tooltip), `WishFilters` (status + prioridade + categoria + valor numa linha; valor = botões "Até" / "A partir de" + campo de valor, R$ 0 = sem filtro; usa o valor pago nas conquistas e o estimado nos pendentes, itens sem valor somem com o filtro ativo) e `WishForm` (criar/editar).
- Marcar como comprado abre a escolha entre só marcar ou registrar a saída ([QuickEntryDialog](../quick/QuickEntryDialog.jsx) com `wish`).
- API: `/wishes` (back em `finance-back`). A API ainda calcula `fitsInLeftover`/`leftCents`, mas a tela não mostra mais a sobra do mês.
- Sem testes próprios no front.
