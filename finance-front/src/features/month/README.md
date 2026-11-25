# Início

[MonthPage.jsx](MonthPage.jsx) é a tela real do mês, com o resumo, as saídas e as entradas. [MonthTabs.jsx](MonthTabs.jsx) faz a navegação por mês e [SheetRow.jsx](SheetRow.jsx) renderiza os lançamentos.

[MonthLayoutPreview.jsx](MonthLayoutPreview.jsx) reutiliza a tela na rota de desenvolvimento `/dev/inicio`, com uma sessão de demonstração. O padrão de 4 px vem de [index.css](../../index.css), e [month-layout-preview.css](month-layout-preview.css) guarda as variações da prévia. Para validar no navegador, alterne os quatro layouts, as três abas, o mês e o tema. Os testes automatizados do frontend são executados com `npm test`.
