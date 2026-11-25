# Controles da interface

[Dialog.jsx](Dialog.jsx), [Menu.jsx](Menu.jsx) e [Toast.jsx](Toast.jsx) cuidam de sobreposições e feedback. [Pickers.jsx](Pickers.jsx) e [CategoryPicker.jsx](CategoryPicker.jsx) cuidam de seleção. Use os raios definidos em [index.css](../../index.css).

[DemoButton.jsx](DemoButton.jsx) renderiza o acesso à demonstração na página de apresentação e no login.

[SectionRail.jsx](SectionRail.jsx) é a barra lateral de seções: uma coluna de ícones à direita, um por seção, com marcador deslizante, nome no hover, progresso da rolagem e entrada animada. As paradas são blocos com `data-rail="Nome"` (e `data-rail-icon` opcional) ou, sem marcação, os cartões `.sheet` de primeiro nível. Só aparece se houver 88 px livres à direita do conteúdo, janela com 520 px de altura e 2 seções. O visual fica no bloco "Section rail" de [index.css](../../index.css). Ela é usada no [AppLayout](../layout/AppLayout.jsx), na apresentação e no contato. No login, não aparece.

[Toast.jsx](Toast.jsx) também mostra "Atualizado" depois que o app instalado recarrega numa versão nova ([pwa.js](../../lib/pwa.js)).

Os testes do frontend estão descritos no [README da raiz](../../../../README.md#testes).
