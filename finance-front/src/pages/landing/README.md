# landing

Peças da página pública (landing em [LandingPage.jsx](../LandingPage.jsx) e contato em [ContactPage.jsx](../ContactPage.jsx)). A tela de login ([AuthShell](../../components/layout/AuthShell.jsx)) também reaproveita o painel e as notas, no tema escolhido.

- [landing.css](landing.css): estilos só das páginas públicas. `.navy-panel` (hero e chamada final) segue o tema: creme no claro, marinho no escuro (o login usa o mesmo painel, de fundo).
- [NoteField.jsx](NoteField.jsx): as notas de dinheiro flutuando no painel (canvas). [note-sprite.js](note-sprite.js) desenha cada nota; `NOTE_PALETTES` tem as cores por tema (escuro: branco-acinzentado que acende em lima; claro: só o verde escuro do tema claro, fraco parado e forte perto do mouse).
- [money-motion.jsx](money-motion.jsx): moeda que cruza entre as seções (`CoinRun`) e as notas que caem do cursor (`MoneyTrail`; no login, com `onlyOver`, só caem sobre a janela do formulário, e com `solid` têm papel opaco para aparecer sobre o botão verde; na landing ficam translúcidas), nas cores do tema (a moeda usa `--paper-2` e `--accent`).
- [public-chrome.jsx](public-chrome.jsx): cabeçalho, rodapé e botões flutuantes. [public-links.js](public-links.js): links e estilos dos botões.
- [screens.jsx](screens.jsx), [charts.jsx](charts.jsx), [demo-data.js](demo-data.js): telas do app de exemplo, com dados fictícios e a escrita compartilhada de [Brand.jsx](../../components/layout/Brand.jsx).
- Painéis e controles retangulares usam o raio de 4 px de [index.css](../../index.css). A moldura do celular reproduz a forma do aparelho.
- Cores: use os tokens do tema (`text-ink`, `bg-paper-2`, `bg-accent`), não hex fixos, para os dois temas funcionarem. O tema resolvido vem de `useResolvedTheme` ([lib/theme.js](../../lib/theme.js)).
- Sem testes próprios.
