# Relatórios

[ReportsPage.jsx](ReportsPage.jsx) organiza os relatórios mensais. [ReportBlocks.jsx](ReportBlocks.jsx) contém o gráfico Dia a dia, com verde floresta para Pix, débito e dinheiro e verde oliva para cartão à vista. As cores são ajustadas por tema. [insights.js](insights.js) monta as séries e conta apenas gastos avulsos pagos e compras à vista no cartão. "O que mais se repete" junta Pix, débito, dinheiro e compras 1x no cartão (`cardOneOffLines`), contadas no mês da compra. Os testes de cálculo estão em [insights.test.js](insights.test.js).
