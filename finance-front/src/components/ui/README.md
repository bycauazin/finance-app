# Controles da interface

[Dialog.jsx](Dialog.jsx), [Menu.jsx](Menu.jsx) e [Toast.jsx](Toast.jsx) cuidam de sobreposições e feedback. [Pickers.jsx](Pickers.jsx) e [CategoryPicker.jsx](CategoryPicker.jsx) cuidam de seleção. Use os raios definidos em [index.css](../../index.css).

[DemoButton.jsx](DemoButton.jsx) renderiza o acesso à demonstração na página de apresentação e no login.

[SectionRail.jsx](SectionRail.jsx) é a barra lateral de seções: uma coluna de ícones à direita, um por seção, com marcador deslizante, nome no hover, progresso da rolagem e entrada animada. As paradas são blocos com `data-rail="Nome"` (e `data-rail-icon` opcional) ou, sem marcação, os cartões `.sheet` de primeiro nível. Só aparece se houver 88 px livres à direita do conteúdo, janela com 520 px de altura e 2 seções. O visual fica no bloco "Section rail" de [index.css](../../index.css). Ela é usada no [AppLayout](../layout/AppLayout.jsx), na apresentação e no contato. No login, não aparece.

[GrowthVine.jsx](GrowthVine.jsx) é o espelho dela à esquerda, só decoração: um galho de cacau que cresce com a rolagem, solta uma folha a cada seção (as mesmas paradas da barra, via `findSections`) e termina num fruto. Mesma regra de espaço (88 px à esquerda). Cores: caule `--cacau`, folhas `--leaf` (oliva, para o verde vivo continuar sendo dinheiro). Visual no bloco "GrowthVine" de [index.css](../../index.css). Usado no AppLayout e na apresentação.

[SproutIcon.jsx](SproutIcon.jsx) é o brotinho do slogan (topo, login e landing): o desenho "sprout" do lucide em duas cores, folhas `--leaf` e caule e chão `--cacau`, igual ao GrowthVine.

[Toast.jsx](Toast.jsx) também mostra "Atualizado" depois que o app instalado recarrega numa versão nova ([pwa.js](../../lib/pwa.js)).

Os testes do frontend estão descritos no [guia de desenvolvimento](../../../../docs/DESENVOLVIMENTO.md#testes).

No celular, o `Dialog` vira uma folha presa ao fundo que acompanha o teclado: ela sobe pela altura coberta (`--kb`) e cabe na área visível (`--vvh`), calculadas pelo `visualViewport`. Os campos ficam com 16 px no celular (regra em index.css) para o iPhone não dar zoom, e a página de trás não rola enquanto a janela está aberta.
