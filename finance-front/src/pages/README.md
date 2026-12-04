# Páginas públicas

[LandingPage.jsx](LandingPage.jsx) apresenta o Cacau, [ContactPage.jsx](ContactPage.jsx) reúne os canais de contato e [LoginPage.jsx](LoginPage.jsx) abre a sessão padrão ou a de demonstração. Os componentes da apresentação ficam em [landing](landing/README.md).

Os cabeçalhos públicos e as telas de exemplo usam a escrita compartilhada em [Brand.jsx](../components/layout/Brand.jsx).

A página de apresentação e o login usam o [botão compartilhado](../components/ui/DemoButton.jsx). Na apresentação, o botão fica no início da página e aparece com ou sem sessão.

As seções da apresentação e do contato levam `data-rail` para a [barra lateral de seções](../components/ui/SectionRail.jsx). Ao criar uma seção nova, dê a ela um nome e um ícone.

Os testes do frontend estão descritos no [guia de desenvolvimento](../../../docs/DESENVOLVIMENTO.md#testes).
