# Estrutura das páginas

[AppLayout.jsx](AppLayout.jsx) contém a navegação e a estrutura da área autenticada. [AuthShell.jsx](AuthShell.jsx) envolve as telas de autenticação. Os painéis usam os cantos e as cores de [index.css](../../index.css).

[Brand.jsx](Brand.jsx) reúne o adesivo, a escrita CACAU e a assinatura. O desenho do A com a semente em [cacau-wordmark.js](cacau-wordmark.js) também é usado pelo [gerador da prévia](../../../scripts/make-og-image.mjs). [SiteIntro.jsx](SiteIntro.jsx) usa o mesmo componente para revelar uma letra por vez.

O menu do avatar oferece **Ver demonstração** para contas reais e **Sair da demonstração** para contas fictícias. A troca de sessão usa [useOpenDemo.js](../../auth/useOpenDemo.js).

Os testes do frontend estão descritos no [guia de desenvolvimento](../../../../docs/DESENVOLVIMENTO.md#testes).

[LoadingScreen.jsx](LoadingScreen.jsx) é a tela de carregamento (logo no anel verde e três sementes). Os estilos `.boot-*` ficam no `<style>` do [index.html](../../../index.html), junto com uma cópia estática que aparece antes do JavaScript. Para ver a tela parada, abra qualquer página com `?carregando` (ex.: `/login?carregando`). [Brand.jsx](Brand.jsx) também tem o slogan "Plante hoje, colha amanhã." (`SLOGAN`, `BrandSlogan`), mostrado embaixo do nome no cabeçalho do app (`<Brand slogan />`) e no início da landing. [SiteIntro.jsx](SiteIntro.jsx) é a abertura animada e [Brand.jsx](Brand.jsx) traz a logo, o nome CACAU e a assinatura.
