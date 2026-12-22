---
name: code-hygiene
description: >-
  Higiene de código inspirada em /unslop e /no-comments (Lauren Tan): remove AI slop (abstrações artificiais,
  checagens redundantes, código morto, casts inseguros, logs soltos) e aplica política pragmática de comentários.
  Consulte ao revisar diffs antes de concluir implementações ou durante o QA final.
---

# Skill: Higiene de Código (`unslop` + `no-comments` Pragmático)

Esta skill elimina ruído típico de código gerado por IA (*AI slop*) e mantém a base limpa, enxuta e legível por humanos.

---

## 1. Modo `unslop` — Remoção de AI Slop

Ao revisar arquivos criados ou alterados (especialmente o diff da tarefa atual), identifique e elimine:

1. **Abstrações e Wrappers Artificiais:**
   - Funções de 1–2 linhas usadas em um único lugar sem ganho semântico real.
   - Interfaces/classes base genéricas criadas especulativamente para uma única implementação.
2. **Checagens Defensivas Redundantes:**
   - Validações duplicadas de algo já garantido pelo sistema de tipos (TypeScript `strict`, Pydantic) ou por uma camada anterior confiável no mesmo fluxo interno.
   - Blocos `try/catch` que apenas capturam e relançam erro sem enriquecer contexto, ou que engolem exceções silenciosamente.
3. **Casts e Escape Hatches Inseguros:**
   - `any`, `as unknown as`, `!` (non-null assertion) desnecessários ou supressões de lint sem justificativa real.
4. **Código Morto e Resíduos de Desenvolvimento:**
   - Imports não utilizados, variáveis mortas, branches inalcançáveis, `console.log`/`print` de debug e código comentado deixado para trás.
5. **Diff Poluído Fora de Escopo:**
   - Reformatações desnecessárias em arquivos não relacionados à tarefa.

> **Regra de cautela:** nunca remova validações de fronteira (entrada HTTP, formulários de usuário, dados de APIs externas ou regras de segurança/autorização). O alvo do `unslop` é ruído interno redundante, não proteção de fronteira.

---

## 2. Política `no-comments` Pragmática

Código bem escrito comunica **o quê** faz através de nomes claros de funções, variáveis e tipos.

### Proibido (Remover Sempre)
- Comentários que narram o óbvio linha a linha (ex.: `// Incrementa contador`, `// Retorna usuário`, `// Loop pelos itens`).
- Comentários decorativos de seção que poluem arquivos curtos (`// ===== HELPER FUNCTIONS =====`).
- Código antigo comentado ("para caso precise depois" — histórico pertence ao Git).
- Comentários explicando o que um agente alterou no diff (ex.: `// Alterado para corrigir bug X`).

### Permitido (Exceções Justificadas)
- **O "por quê" não óbvio:** invariantes de domínio sutis, workarounds de bug de biblioteca/navegador, decisões de concorrência/lock ou restrições externas que não podem ser expressas apenas pelo código.
- **Diretivas técnicas obrigatórias:** pragmas de compilador/linter com motivo explícito (ex.: `// eslint-disable-next-line ...`, `# noqa: ...`, `@ts-expect-error ...`).
- **Documentação de contrato público:** docstrings/JSDoc/descrições OpenAPI (`Field(description=...)`) exigidas para gerar documentação automática ou bibliotecas públicas.

---

## 3. Checklist Rápido Pré-Entrega

- [ ] Nenhum comentário narra o que o código já deixa evidente.
- [ ] Não há `console.log`, `print` de debug ou código comentado.
- [ ] Não há abstrações artificiais, wrappers redundantes ou imports mortos.
- [ ] Não há `any` / `as unknown as` injustificados.
- [ ] O diff contém apenas mudanças estritamente ligadas ao escopo da tarefa.
