# Cacau Front

Interface React com Vite e Tailwind. [src](src/README.md) mapeia as telas, os componentes e os temas. `npm test` roda os testes em `src` e `npm run build` gera o pacote de produção.

O fluxo da conta de demonstração está descrito em [src/auth](src/auth/README.md).

## Prévia do Início

Com o frontend e a API de desenvolvimento em execução, abra `/dev/inicio` no endereço do Vite. A rota usa os painéis reais do [Início](src/features/month/README.md) e uma sessão da conta de demonstração. O tema segue o controle de tema da barra do Cacau. Para a API aceitar a criação da sessão, `APP_ORIGIN` deve corresponder ao endereço do Vite.

## Marca e cores

- Cores: o visual original do Finance com o azul-marinho trocado pelo carvão `#222222`; o verde continua (lima no escuro, `#4f7f00` no claro). Marrom cacau `#694633` só em detalhes (~10%): nome CACAU, "by" da assinatura, pontinhos dos marcadores, rótulos acima dos títulos e o slogan "Plante hoje, colha amanhã." Marrom escuro `#694633` só no tema claro; no escuro, texto e fita da logo usam o marrom claro `#b8865f`, que lê sobre o carvão. Tokens em [src/index.css](src/index.css) (`--cacau`, classe `text-cacau`/`bg-cacau`).
- Logo: modelo adesivo oficial do bycauazin, gerado por `../../landing-page/brand/make-logo.mjs` (fundo escuro: contorno `#F2E9DC`, fita `#B8865F`, interior `#89B978`; fundo claro: contorno `#694633`, fita bege). Arquivos: `public/logo-sticker.svg`, `public/logo-sticker-light.svg` e `public/logo.svg` (ícone em quadrado carvão, base do `npm run icons`). Componentes em [src/components/layout/Brand.jsx](src/components/layout/Brand.jsx): `BrandMark`, `BrandWord` (CACAU em DM Serif Display) e `BrandSignature` (`<bycauazin/>` em Major Mono Display). Ícone da aba: `public/favicon.svg` sem fundo, seguindo o tema do sistema (contorno bege no escuro, marrom no claro), e `public/favicon.ico` transparente; os ícones do iPhone e do app instalado mantêm o quadrado carvão. Ao trocar os SVGs, suba o `?v=` deles.
- Tela de carregamento: logo num anel verde que gira e três sementes que brotam. CSS e marcação inline no [index.html](index.html) (aparece antes do JavaScript, depois de 180 ms); o mesmo desenho em [src/components/layout/LoadingScreen.jsx](src/components/layout/LoadingScreen.jsx), usado como `HydrateFallback` das rotas e na verificação de sessão.
- Abertura: [SiteIntro.jsx](src/components/layout/SiteIntro.jsx) e [site-intro.css](src/components/layout/site-intro.css), ligada pelo script do [index.html](index.html). Roda uma vez por sessão; `?intro` no endereço força.

## PWA

O Cacau pode ser instalado como app: abre em tela cheia, com nome, ícone e cor próprios, e se atualiza sozinho. Depois de uma atualização, mostra o aviso "Atualizado".

- Configuração: `VitePWA` em [vite.config.js](vite.config.js) (manifesto e cache) e registro em [src/lib/pwa.js](src/lib/pwa.js). As metas do iPhone ficam em [index.html](index.html).
- Cache: só os arquivos do build. Nada de `/api` é guardado (`NetworkOnly` e `navigateFallbackDenylist`), porque são dados financeiros privados ligados ao cookie de sessão.
- Sem internet: o app abre e mostra "Sem conexão. Seus dados aparecem quando a internet voltar." (mensagem de `NETWORK_ERROR` em [api.js](src/lib/api.js); a sessão fica "offline" e é conferida de novo quando a conexão volta).
- Ícones: `npm run icons` gera `pwa-192x192`, `pwa-512x512` e `maskable-icon-512x512` em `public/` a partir de `public/logo.svg` ([pwa-assets.config.js](pwa-assets.config.js)). O favicon e o apple-touch-icon continuam os mesmos.
- No `npm run dev` não há service worker. Para testar, rode `npm run build` e `npm run preview` e confira em DevTools → Application: manifesto, service worker e "Installable". Para simular a falta de internet, marque Offline. A instalação de verdade só funciona com https, em produção.
