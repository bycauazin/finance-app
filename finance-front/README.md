# Finance Front

Interface React com Vite e Tailwind. [src](src/README.md) mapeia as telas, os componentes e os temas. `npm test` roda os testes em `src` e `npm run build` gera o pacote de produção.

O fluxo da conta de demonstração está descrito em [src/auth](src/auth/README.md).

## Prévia do Início

Com o frontend e a API de desenvolvimento em execução, abra `/dev/inicio` no endereço do Vite. A rota usa os painéis reais do [Início](src/features/month/README.md) e uma sessão da conta de demonstração. O tema segue o controle de tema da barra do Finance. Para a API aceitar a criação da sessão, `APP_ORIGIN` deve corresponder ao endereço do Vite.

## PWA

O Finance pode ser instalado como app: abre em tela cheia, com nome, ícone e cor próprios, e se atualiza sozinho. Depois de uma atualização, mostra o aviso "Atualizado".

- Configuração: `VitePWA` em [vite.config.js](vite.config.js) (manifesto e cache) e registro em [src/lib/pwa.js](src/lib/pwa.js). As metas do iPhone ficam em [index.html](index.html).
- Cache: só os arquivos do build. Nada de `/api` é guardado (`NetworkOnly` e `navigateFallbackDenylist`), porque são dados financeiros privados ligados ao cookie de sessão.
- Sem internet: o app abre e mostra "Sem conexão. Seus dados aparecem quando a internet voltar." (mensagem de `NETWORK_ERROR` em [api.js](src/lib/api.js); a sessão fica "offline" e é conferida de novo quando a conexão volta).
- Ícones: `npm run icons` gera `pwa-192x192`, `pwa-512x512` e `maskable-icon-512x512` em `public/` a partir de `public/logo.svg` ([pwa-assets.config.js](pwa-assets.config.js)). O favicon e o apple-touch-icon continuam os mesmos.
- No `npm run dev` não há service worker. Para testar, rode `npm run build` e `npm run preview` e confira em DevTools → Application: manifesto, service worker e "Installable". Para simular a falta de internet, marque Offline. A instalação de verdade só funciona com https, em produção.
