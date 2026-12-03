# Cacau Front

Interface React com Vite e Tailwind. [src](src/README.md) mapeia as telas, os componentes e os temas. `npm test` roda os testes em `src` e `npm run build` gera o pacote de produção.

O fluxo da conta de demonstração está descrito em [src/auth](src/auth/README.md).

## Prévia do Início

Com o frontend e a API de desenvolvimento em execução, abra `/dev/inicio` no endereço do Vite. A rota usa os painéis reais do [Início](src/features/month/README.md) e uma sessão da conta de demonstração. O tema segue o controle de tema da barra do Cacau. Para a API aceitar a criação da sessão, `APP_ORIGIN` deve corresponder ao endereço do Vite.

## Marca e cores

- [Prancha de lettering](brand/README.md) com opções para a escrita Cacau.
- Cores: carvão `#222222`, verde-lima no escuro e verde `#4f7f00` no claro. Os marrons aparecem na fita, na semente, na assinatura e nos detalhes de interface. A escrita CACAU usa carvão no tema claro e creme no escuro. Os tokens de tema ficam em [src/index.css](src/index.css).
- Logo: modelo adesivo oficial do bycauazin, gerado por `../../landing-page/brand/make-logo.mjs` com as cores do Cacau trocadas à mão em 2026-11-29 (fundo escuro: contorno branco `#FFFFFF`, fita `#8B5A3C`, interior `#89B978`; fundo claro: contorno `#8B5A3C`, fita branca). Gerar de novo pelo make-logo.mjs volta as cores antigas. Arquivos: `public/logo-sticker.svg`, `public/logo-sticker-light.svg` e `public/logo.svg` (ícone em quadrado carvão, base do `npm run icons`). [Brand.jsx](src/components/layout/Brand.jsx) contém a logo, a escrita CACAU em Geist com a semente marrom no segundo A e a assinatura `<bycauazin/>` em Major Mono Display. Ícone da aba: `public/favicon.svg` sem fundo, seguindo o tema do sistema (contorno branco no escuro, marrom no claro), e `public/favicon.ico` transparente (48 px, versão do escuro); os ícones do iPhone e do app instalado mantêm o quadrado carvão. Ao trocar os SVGs, suba o `?v=` deles.
- Tela de carregamento: logo num anel verde que gira e três sementes que brotam. CSS e marcação inline no [index.html](index.html) (aparece antes do JavaScript, depois de 180 ms); o mesmo desenho em [src/components/layout/LoadingScreen.jsx](src/components/layout/LoadingScreen.jsx), usado como `HydrateFallback` das rotas e na verificação de sessão.
- Abertura: [SiteIntro.jsx](src/components/layout/SiteIntro.jsx) e [site-intro.css](src/components/layout/site-intro.css), ligada pelo script do [index.html](index.html). Roda uma vez por sessão; `?intro` no endereço força.

## Prévia de link (og:image)

- [Imagem de prévia](public/og-image.png) (1200×630) para WhatsApp, Telegram, LinkedIn e X. Três cartões escuros mostram os gastos por categoria, as barras de gastos mensais e a linha de saldo, com valores fictícios em reais. Sobre o fundo carvão, a logo fica acima do nome CACAU, com a semente marrom-escura no segundo A, e da frase da página inicial “Seu dinheiro, organizado e sem planilha.”
- Gerar de novo: `npm run og-image` ([scripts/make-og-image.mjs](scripts/README.md)). Rode depois de mudar a logo, as cores ou os textos.
- Metas `og:*` e `twitter:*` no [index.html](index.html), com URLs absolutas em `https://cacau.bycauazin.com.br`. O service worker não guarda a imagem (`globIgnores`) e não troca `/og-image.png` pelo index.html (`navigateFallbackDenylist`), em [vite.config.js](vite.config.js).
- Conferir depois do deploy: o [Sharing Debugger](https://developers.facebook.com/tools/debug/) lê de novo a prévia (o WhatsApp guarda a antiga por um tempo).

## PWA

O Cacau pode ser instalado como app: abre em tela cheia, com nome, ícone e cor próprios, e se atualiza sozinho. Depois de uma atualização, mostra o aviso "Atualizado".

- Configuração: `VitePWA` em [vite.config.js](vite.config.js) (manifesto e cache) e registro em [src/lib/pwa.js](src/lib/pwa.js). As metas do iPhone ficam em [index.html](index.html).
- Cache: só os arquivos do build. Nada de `/api` é guardado (`NetworkOnly` e `navigateFallbackDenylist`), porque são dados financeiros privados ligados ao cookie de sessão.
- Sem internet: o app abre e mostra "Sem conexão. Seus dados aparecem quando a internet voltar." (mensagem de `NETWORK_ERROR` em [api.js](src/lib/api.js); a sessão fica "offline" e é conferida de novo quando a conexão volta).
- Ícones: `npm run icons` gera `pwa-192x192`, `pwa-512x512` e `maskable-icon-512x512` em `public/` a partir de `public/logo.svg` ([pwa-assets.config.js](pwa-assets.config.js)). O apple-touch-icon (180 px) e o favicon.ico não saem do `npm run icons`: gerados à parte com sharp.
- No `npm run dev` não há service worker. Para testar, rode `npm run build` e `npm run preview` e confira em DevTools → Application: manifesto, service worker e "Installable". Para simular a falta de internet, marque Offline. A instalação de verdade só funciona com https, em produção.
