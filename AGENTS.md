# AGENTS.md — Analu: Inbox de Conversas

Este documento é o **guia central de engenharia** para agentes de IA atuando no desenvolvimento do desafio **Inbox de Conversas** da [Analu](https://analu.app). Ele adapta a Base Reutilizável de Engenharia de Software para o contexto específico da vaga de **Product Engineer Intern**.

---

## 1. Contexto do Projeto

- **Nome / Objetivo:** **Analu — Inbox de Conversas** (Desafio Técnico para *Product Engineer Intern*). Painel web para a equipe de uma clínica acompanhar conversas do agente de IA no WhatsApp, assumir atendimentos com controle de concorrência, responder com envio otimista e devolver a conversa ao agente.
- **Idioma da interface e comunicação:** Português do Brasil (`pt-BR`) em toda a interface, microcopy, mensagens de erro, documentação e comunicação.
- **Fontes de Verdade de Requisitos e Design:**
  - Regras gerais do processo seletivo: [`docs/regras-gerais-analu.md`](docs/regras-gerais-analu.md)
  - Especificação completa e checklist do desafio: [`docs/desafio-inbox-conversas.md`](docs/desafio-inbox-conversas.md)
  - Tokens visuais e identidade da marca: [`docs/design-tokens.md`](docs/design-tokens.md)
  - Plano modular de tarefas: [`docs/tasks.md`](docs/tasks.md)
- **Runtime e Gerenciador:** Node.js `v24.14.0` + `npm` (`11.9.0`).
- **Stack Oficial & Overrides sobre `stack-react-ts-tailwind`:**
  - **Framework:** Next.js (App Router) + React + TypeScript (`strict: true`, `noImplicitAny: true`).
  - **Estilização e Primitivos:** Tailwind CSS + **Radix UI** nos primitivos acessíveis (`Tabs`, `Dialog`/`AlertDialog`, `Tooltip`, e `Toast` encapsulado em um único componente global — **substituindo** `react-toastify` do pack base).
  - **Ícones:** Hugeicons (`@hugeicons/react` + `@hugeicons/core-free-icons`), mantendo `size` e `strokeWidth` padronizados.
  - **Estado de Servidor & Lista:** TanStack Query (`@tanstack/react-query`) para cache, polling/SSE e envio otimista + `@tanstack/react-virtual` para lista fluida com **500 conversas**.
  - **Formulários & Validação:** React Hook Form + Zod.
  - **Cliente HTTP:** `fetch` nativo encapsulado em `src/lib/api-client.ts` + normalização de erro em `src/lib/http-error.ts` (**substituindo** `axios` do pack base).
  - **API Fake & Tempo Real:** Next.js Route Handlers (`src/app/api/**`) + serviço de domínio isolado com store *in-memory* + **SSE (`GET /api/events`)** para push servidor→cliente (novas mensagens, indicador de digitação do agente e atualizações de posse/lock).
- **Referência Visual (UI):** Paleta oficial extraída de `analu.app` e matriz de estados documentadas em [`docs/design-tokens.md`](docs/design-tokens.md) + protótipo oficial no **Figma**: [Analu — Inbox de Conversas (Figma)](https://www.figma.com/design/xyoM6BEWiJ18Mryy2aS75E).
- **Invariantes de Domínio Inegociáveis:**
  1. **LGPD / Saúde:** 100% dados fictícios em seeds, testes, prints e exemplos (jamais nomes, telefones ou CPFs reais).
  2. **Posse e Concorrência:** Enquanto uma conversa está com o agente (`ownerType: "agent"`), a equipe é somente leitura; duas pessoas da equipe nunca podem assumir a mesma conversa simultaneamente (a API retorna `409 Conflict` de forma autoritativa).
  3. **Envio Otimista Idempotente:** Mensagens enviadas aparecem imediatamente como `sending` (ou `queued` se offline), mudando para `sent` ou `failed` com ação *"Tentar novamente"* usando `clientMessageId` idempotente (sem duplicação em *retry* ou reconexão).
  4. **Auto-scroll Condicional:** Nova mensagem na conversa aberta só rola ao fim se o usuário já estava no fundo; caso esteja lendo histórico, preservar a posição atual e exibir indicador discreto de nova mensagem.
  5. **Paginação Reversa Estável (Hard Core 1):** Carregar mensagens antigas para cima (cursor `before`) jamais provoca pulo visual de scroll (`scrollHeight`/`scrollTop` preservados em `useLayoutEffect`).
  6. **Resiliência de Conexão Sem Perda nem Duplicação (Hard Core 2):** Quedas e reconexões executam *catch-up* via `eventSeq` (`Last-Event-ID` + `/api/events/sync`) e drenam a fila local ordenada de envios pendentes de forma idempotente.
  7. **Sem Trava em 500 Conversas:** Lista virtualizada e atualizações incrementais no cache do TanStack Query.
  8. **Domínio da Base de Código:** Toda linha escrita precisa ser limpa, legível e explicável pelo candidato na entrevista (aplicar `code-hygiene`).
- **Política de Execução de Testes:**
  - **Unitários e Integração (`vitest` + `@testing-library/react`):** executados automaticamente pelo agente em ciclo TDD no serviço de domínio/API fake e nos hooks/fluxos críticos.
  - **E2E (`@playwright/test`):** executados automaticamente em ambiente local quando disponível (Desktop `1280x800` e Mobile `390x844`), utilizando header de controle de teste para tornar determinístico o cenário de falha (~15%). Caso o ambiente restrinja a execução, fornecer os comandos exatos ao desenvolvedor.
- **Telas / Fluxos Críticos (QA no Navegador):**
  - URL local: `http://localhost:3000`
  - Fluxos obrigatórios no QA:
    1. `Assumir → Enviar (sucesso e falha + tentar novamente) → Devolver ao agente`.
    2. Concorrência `409 Conflict` trocando de atendente no seletor do cabeçalho ou usando 2 abas simultâneas.
    3. Chegada de mensagem via SSE em conversa fechada (*bump* + contador de não lidas) e aberta (auto-scroll condicional).
    4. Filtros em abas (`Todas`, `Com a equipe`, `Com o agente`) + busca por nome/telefone + rascunho preservado por conversa.
    5. Layout Mobile (`390px`) com navegação lista ↔ conversa + acessibilidade completa por teclado e `aria-live`.
    6. Paginação do histórico para cima carregando mensagens antigas sem pulo de scroll.
    7. Simulação de queda e retorno da conexão verificando *catch-up* de mensagens e drenagem da fila local sem perda nem duplicação.
- **Packs Tecnológicos Ativos:** `stack-react-ts-tailwind` (com os overrides de Radix UI, `fetch` nativo + Zod documentados acima).

---

## 2. Hierarquia de Instruções e Fontes de Verdade

Sempre respeite esta ordem de precedência:

1. **Instruções e requisitos explícitos deste projeto** (`AGENTS.md`, `docs/regras-gerais-analu.md` e `docs/desafio-inbox-conversas.md`).
2. **Código existente validado no repositório** — investigue o código antes de alterar; nunca presuma que a documentação descreve perfeitamente a implementação atual.
3. **Referências visuais aprovadas** (protótipo no Figma da Fase 1 ou telas já existentes no repositório).
4. **Pack tecnológico ativo** (`.agents/skills/stack-react-ts-tailwind/SKILL.md`), respeitando os overrides da Seção 1.
5. **Skills Core globais** (`.agents/skills/`).

### Resolução de Conflitos
- **Conflito entre base genérica e regra do projeto:** prevalece a regra deste projeto, desde que tecnicamente segura.
- **Conflito entre fontes de mesma precedência ou ausência de definição:** **pare imediatamente**, descreva a divergência com opções objetivas (prós/contras) e pergunte ao usuário antes de implementar. Nunca invente requisitos, endpoints, campos ou comportamentos.

---

## 3. Princípios Gerais de Engenharia

1. **Simplicidade e Anti-Over-Engineering:** Resolva o problema real com o mínimo de complexidade necessária. Não crie abstrações artificiais, camadas extras sem justificativa ou padrões genéricos aplicados indiscriminadamente.
2. **Modularidade e SRP:** Unidades pequenas com responsabilidade única e coesa. Separe Route Handlers (transporte), serviço de domínio da API fake, cliente HTTP/hooks e componentes visuais.
3. **Reutilize Antes de Criar:** Inspecione `components/ui/`, `components/domain/`, hooks e utilitários existentes antes de escrever código novo.
4. **Tipagem Estrita e Contratos Reais:** Espelhe fielmente contratos entre API fake e front-end usando TypeScript `strict` e schemas Zod. Evite `any` e casts inseguros (`as unknown as`).
5. **Decisões Arquiteturais Justificadas:** Qualquer decisão estrutural relevante deve ser explicada objetivamente e documentada para o `README.md`.
6. **Segurança e Privacidade por Padrão:** Validação e lock de posse são autoritativos na API fake; 100% dados fictícios (LGPD).
7. **Honestidade Operacional:** Nunca declare testes como aprovados sem executá-los, nunca remova assertions para forçar sucesso e informe explicitamente qualquer validação pendente ou limitação.

---

## 4. Autonomia, Permissões e Human-in-the-Loop

Classifique toda ação antes de executá-la:

- **Rotineiras:** executar diretamente conforme as instruções do projeto (ex.: ajustes pontuais, tipagem, testes unitários/integração, lint).
- **Relevantes:** investigar impactos e apresentar um **plano curto** antes de implementar (ex.: tarefas com múltiplos arquivos, novos fluxos ou mudanças estruturais).
- **Críticas:** **solicitar autorização explícita antes de executar**.

### Ações que Sempre Exigem Permissão Explícita
- Alterar regras de negócio ou invariantes de domínio descritos na Seção 1 e em `docs/desafio-inbox-conversas.md`.
- Instalar, atualizar ou remover dependências externas (`package.json`).
- Excluir arquivos relevantes, resetar dados ou executar refatorações amplas fora do escopo solicitado.
- Alterar configurações de deploy, `.env` ou infraestrutura (ex.: preparação para VPS Hostinger).
- Executar `git commit` (sempre pedir permissão antes de commitar; nunca commitar automaticamente em tasks pequenas).
- Fazer merge na branch `main` ou dar `git push` para o repositório remoto.

### Fluxo Git (1 Branch por Módulo)
- Nunca desenvolver módulos diretamente na `main` (apenas o commit inicial de fundação da Fase 0 vai na `main`).
- Ao iniciar cada módulo definido em [`docs/tasks.md`](docs/tasks.md), criar uma branch dedicada a partir da `main` atualizada (ex.: `feat/fase-2-api-fake-sse`).
- Dentro da branch do módulo, **sempre pedir permissão explícita ao desenvolvedor antes de fazer qualquer `git commit`**, pois em tasks pequenas pode não valer a pena commitar isoladamente — agrupe apenas quando o desenvolvedor autorizar.
- Ao concluir todas as tasks do módulo e validar (`npm run types`, `npm run lint` e testes aplicáveis), **parar e apresentar o resumo do módulo** para o desenvolvedor revisar, autorizar o(s) commit(s) e fazer o **merge na `main`** (via Pull Request no GitHub ou `git merge --no-ff`).

---

## 5. Índice de Skills e Quando Consultar

Consulte apenas as Skills relevantes para a tarefa atual — não carregue todas indiscriminadamente.

| Skill | Arquivo | Quando consultar |
| :--- | :--- | :--- |
| **Arquitetura de Software** | `.agents/skills/software-architecture/SKILL.md` | Ao estruturar módulos, Route Handlers, serviço de domínio, store in-memory ou decisões arquiteturais. |
| **Contratos & Tipagem** | `.agents/skills/api-contracts-typing/SKILL.md` | Ao definir/alterar endpoints, payloads, envelopes de resposta/erro, schemas Zod, idempotência ou tipos compartilhados. |
| **Frontend & UI Standards** | `.agents/skills/frontend-ui-standards/SKILL.md` | Ao criar/alterar telas, layouts, tokens de design, matriz de estados, busca, spinner, responsividade Mobile-First e acessibilidade. |
| **Segurança & Privacidade** | `.agents/skills/security-privacy/SKILL.md` | Ao gerar seeds fictícios (LGPD/saúde), validar posse no servidor e lidar com armazenamento local (`sessionStorage`). |
| **Testes & QA** | `.agents/skills/testing-and-qa/SKILL.md` | Ao escrever testes Vitest/RTL em TDD, E2E Playwright com seletores semânticos ou executar o QA final interativo no navegador. |
| **Higiene de Código** | `.agents/skills/code-hygiene/SKILL.md` | Ao revisar diffs antes de concluir entregas para remover *AI slop* (`/unslop`) e aplicar política de comentários (`/no-comments`). |
| **Pack React + TS + Tailwind** | `.agents/skills/stack-react-ts-tailwind/SKILL.md` | Ao implementar componentes React/Tailwind, TypeScript estrito, Hugeicons, busca com debounce e verificações estáticas (observando os overrides da Seção 1). |

---

## 6. Fluxo Padrão e Fases do Projeto

### Fases do Desenvolvimento (detalhadas em [`docs/tasks.md`](docs/tasks.md))
1. **Fase 0 — Governança, Tokens e Requisitos (Concluída):** `AGENTS.md`, `CLAUDE.md`, `.agents/skills/` e `docs/*` consolidados.
2. **Fase 1 — Protótipo Figma e Tokens:** Desenhar telas (Desktop e Mobile) e matriz de estados no Figma usando [`docs/design-tokens.md`](docs/design-tokens.md).
3. **Fase 2 — Scaffold Next.js, Contratos e API Fake/SSE em TDD:** Estruturar projeto Next.js App Router, contratos Zod/TS em `src/contracts/`, store in-memory (500 conversas fictícias + histórico longo), endpoints REST com cursor + SSE com `eventSeq` e testes unitários/integração em TDD.
4. **Fase 3 — Interface do Inbox, Bônus, Hard Core e Acessibilidade:** Implementar lista virtualizada, abas Radix, chat com balões distintos, assumir/devolver com lock `409`, envio otimista + retry, auto-scroll condicional, paginação reversa sem pulo, resiliência offline/reconexão, busca, digitando, separadores de dia, mobile em telas separadas, rascunho por conversa e `aria-live`.
5. **Fase 4 — Testes E2E Playwright e QA Final Interativo:** Suíte Playwright (Desktop + Mobile) e simulação completa no navegador em contexto limpo.
6. **Fase 5 — Polimento, `README.md` e Entrega:** Revisão `/unslop`, `README.md` completo (como rodar, decisões, justificativa SSE, link do Figma, o que ficou de fora e por quê), revisão de commits e deploy opcional na VPS Hostinger.

### Fluxo Padrão por Tarefa
1. **Investigar primeiro:** Leia o código existente, contratos reais e a documentação aplicável antes de propor ou editar arquivos.
2. **Consultar Skills pertinentes:** Carregue apenas as Skills correspondentes ao escopo da tarefa.
3. **Planejar quando relevante:** Para mudanças multi-arquivo ou de impacto médio/alto, apresente um plano objetivo antes de codificar.
4. **Travar contratos antes da implementação:** Alinhe primeiro os schemas Zod e tipos compartilhados entre API fake e front-end.
5. **Implementar de forma incremental e limpa:**
   - Na **API fake / regras de domínio**, aplicar **TDD em fatias verticais** (Red → Green → Refactor).
   - Aplicar modularidade, reutilização e as regras de `code-hygiene`.
6. **Validar conforme cadência:**
   - Rodar `typecheck`, `lint` e testes Vitest automaticamente após alterações relevantes.
   - Rodar suíte Playwright em Desktop e Mobile ao fechar fluxos críticos.
7. **Executar QA Final Interativo (obrigatório em entregas relevantes):**
   - Auditoria em **contexto limpo** (ou via subagente somente leitura) exclusivamente sobre arquivos criados/alterados.
   - Simulação real no navegador percorrendo os fluxos da Seção 1 e tentando quebrar cada estado.
   - Classificar achados em **BLOQUEANTE** e **SUGESTÃO**, apresentando perguntas objetivas ao desenvolvedor antes de aplicar correções fora do escopo.
8. **Relatar o encerramento com transparência:** Resumo do que foi feito, arquivos alterados, testes executados (com resultados reais), o que **não** foi executado e eventuais pendências.

---

## 7. Orquestração Condicional com Subagentes

Quando a tarefa envolver múltiplas frentes independentes (ex.: API fake/SSE e componentes de UI):
1. Trave primeiro os contratos compartilhados (`types` + `zod`).
2. Delegue implementações paralelas com escopo claro de diretórios.
3. Use um subagente leve para verificações estáticas (`tsc --noEmit`, `lint`, `build`).
4. Use um subagente somente leitura em contexto limpo para o **QA Final Interativo** (Seção 6, passo 7).

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
