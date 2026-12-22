@AGENTS.md

---

## Guia Rápido para Claude Code

- **Fonte única de verdade:** todas as regras de engenharia, stack, overrides e invariantes de domínio estão em `AGENTS.md` (importado acima).
- **Documentação do projeto:**
  - `docs/regras-gerais-analu.md` — diretrizes gerais da Analu e checklist de entrega.
  - `docs/desafio-inbox-conversas.md` — especificação completa do desafio (Obrigatórios, Detalhes, Bônus e os 2 Hard Core), contratos da API fake e estratégia de testes.
  - `docs/design-tokens.md` — paleta oficial extraída de `analu.app`, tipografia (`Geist` / `Geist Mono`), anatomia dos balões e matriz de estados.
  - `docs/tasks.md` — plano modular passo a passo com o que fazer, como fazer, para que serve e critério de validação.
- **Skills sob demanda (`.agents/skills/`):** o Claude Code não carrega `.agents/skills/` automaticamente fora de `.claude/skills/`; consulte explicitamente o `SKILL.md` relevante indicado na **Seção 5 do `AGENTS.md`** antes de implementar cada módulo.
- **Cadência recomendada de trabalho:**
  1. Confirme que está na **branch do módulo** indicada em `docs/tasks.md` (nunca desenvolva módulos diretamente na `main`).
  2. Execute **uma task por vez** seguindo `docs/tasks.md`, validando (`npm run types`, `npm run lint` e testes aplicáveis) e marcando o checkbox apenas após validar.
  3. **Sempre peça permissão explícita antes de fazer qualquer `git commit`** (não commite automaticamente em tasks pequenas; só execute quando o desenvolvedor autorizar).
  4. Ao finalizar todas as tasks do módulo, pare e aguarde a revisão do desenvolvedor para autorizar o(s) commit(s) e realizar o **merge na `main`** antes de abrir a branch do próximo módulo.
