# Prompt: tela de carregamento no nuCorre

Cole no agente aberto em `routine-app` (Claude Code ou Codex).

---

Quero no nuCorre a mesma tela de carregamento que acabei de colocar no Cacau, com as cores do nuCorre.

**Referência (só leia, não edite o finance-app):**
- `C:/Users/cauas/OneDrive/Documentos/Projetos/finance-app/finance-front/index.html`: o bloco `<style>` com as regras `.boot-*` e a marcação `<div class="boot">` dentro de `#root`.
- `C:/Users/cauas/OneDrive/Documentos/Projetos/finance-app/finance-front/src/components/layout/LoadingScreen.jsx`: o mesmo desenho em React.
- `C:/Users/cauas/OneDrive/Documentos/Projetos/finance-app/finance-front/src/App.jsx` e `src/auth/RequireAuth.jsx`: onde ela é usada.

**Como funciona no Cacau:**
1. A tela cheia mostra a logo no centro, dentro de um anel fino. Um arco na cor de destaque gira e aumenta e diminui de tamanho (`stroke-dasharray` animado). A logo "respira" (escala 1 → 0,94 → 1 em 2,8 s). Embaixo há três "sementes" que sobem e mudam para a cor de destaque, uma depois da outra.
2. O CSS fica inline no `index.html` e a marcação fica dentro do `#root`. Assim ela aparece antes do JavaScript carregar, e o React a substitui ao montar. A tela só aparece depois de 180 ms (`animation-delay` no fade), para não piscar quando o carregamento é rápido.
3. O mesmo componente (`LoadingScreen`) é o `HydrateFallback` de todas as rotas lazy (com um `.map` nas rotas de topo) e a tela de "Verificando sessão…" do `RequireAuth`, no lugar do spinner.
4. Ela segue o tema pelo `data-theme` do `<html>`, que um script já define antes da primeira pintura: fundo, trilha do anel, arco e sementes têm uma cor para o claro e outra para o escuro. Há duas `<img>` da logo (versão do tema claro e do escuro), e o CSS mostra uma de cada vez.
5. Com `prefers-reduced-motion`, o anel para e o resto fica bem lento.
6. Leva `role="status"` e um texto escondido "Carregando o …" para leitores de tela.

**No nuCorre:**
- Leia antes o `README.md` da raiz e do `routine-front`, o `.agents/STATE.md` e os tokens de cor em `routine-front/src/index.css`.
- Use as cores do nuCorre: fundo do tema, cor de destaque no arco e nas sementes "acesas", tom neutro de borda na trilha e a cor de detalhe do projeto nas sementes apagadas. Garanta contraste no tema escuro, sem cor escura sobre fundo escuro.
- Use a logo do próprio nuCorre (as versões de cada tema que já estão em `public/`). Se só existir uma versão, pergunte antes de gerar outra.
- Se o nuCorre tiver abertura animada (intro), confira se ela continua cobrindo a tela de carregamento e não briga com ela.
- As sementes são do Cacau, por causa do nome. Me proponha um detalhe equivalente que combine com o nuCorre (por exemplo, três passos ou pontinhos de "corrida") antes de trocar. Se eu não responder, mantenha três pontos simples.
- Atualize os READMEs das pastas que mudarem, rode testes, lint e build e mostre um print nos dois temas. Não faça commit sem eu pedir.
