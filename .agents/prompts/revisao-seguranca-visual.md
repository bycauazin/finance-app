# Prompt guardado: revisão de segurança e acabamento visual

Salvo em 2026-11-26 a pedido do usuário. **Só executar quando o usuário der "ok".**

Revisão de segurança e acabamento visual do Cacau (finance-app).

Antes de tudo:
- Leia .agents/STATE.md (se existir) e confira git status. Há ~12 mudanças não
  commitadas. Me mostre o resumo e pergunte se commito antes.
- Regras do AGENTS.md valem: não abrir .env, não commitar sem eu pedir.
- Este app guarda dados financeiros: segurança vem antes de visual.
- Economize tokens: uma etapa por vez, espere meu "ok".

Etapa 1 · Dependências (skill supply-chain-risk-auditor)
- finance-back e finance-front. Só relatório.

Etapa 2 · Segurança do backend (skill owasp-security)
1. Autenticação: uso do argon2, cookies (httpOnly/secure/sameSite), sessão,
   recuperação de senha por e-mail (nodemailer). Token de reset tem validade e
   uso único?
2. Permissões: todo dado (contas, cartões, parcelas, saldos) é filtrado pelo dono?
   Procure IDOR.
3. Conta de demonstração: "Ver demonstração" troca a sessão. Confirme que não dá
   pra cair em conta real nem alterar dados de outra pessoa.
4. Bot do Telegram e IA (@anthropic-ai/sdk, @google/genai): webhook com segredo,
   vínculo chat↔usuário, prompt injection, limite de uso e custo.
5. Zod em todas as entradas, helmet/CORS, erros sem detalhes internos, logs sem
   dados sensíveis.
6. Fluxos herdados de aprovação/e-mail: ainda fazem sentido para um dono só?
Tabela: gravidade · arquivo:linha · problema · correção sugerida. Não corrija ainda.

Etapa 3 · Correções aprovadas, com testes.

Etapa 4 · Visual (skill design-taste-frontend), só modo revisão
- Escopo: página de apresentação e login. Telas internas ficam como estão.
- Respeite os estilos compartilhados (cantos de 4 px, fontes atuais).
- Mostre opções. A decisão é minha.

Etapa 5 · differential-review no diff final e checkpoint no handoff.
