# scripts

Geradores de arquivos da marca, rodados à mão (não fazem parte do build).

- [make-og-image.mjs](make-og-image.mjs): gera `../public/og-image.png` (1200×630), a imagem de prévia de link. Rode com `npm run og-image` na pasta `finance-front`.
  - Monta um HTML com Geist e Major Mono Display embutidas a partir de `node_modules` e a logo `../public/logo-sticker.svg`, tira o print com o Chrome ou o Edge instalados (modo headless) e confere/comprime com `sharp`.
  - Precisa de Chrome ou Edge na máquina; para outro navegador, `CHROME_PATH=/caminho/do/navegador`. O `sharp` vem instalado junto do `@vite-pwa/assets-generator`.
  - Os traços radiais seguem [RadialTicks](../src/components/charts/charts.jsx). Os três gráficos usam dados fictícios de [demo-data.js](../src/pages/landing/demo-data.js). O desenho da semente e do A vem da [mesma fonte usada pelo site](../src/components/layout/cacau-wordmark.js). A imagem e seus metadados estão no [README do frontend](../README.md#prévia-de-link-ogimage).

Sem testes automáticos: confira a imagem gerada abrindo o PNG.
