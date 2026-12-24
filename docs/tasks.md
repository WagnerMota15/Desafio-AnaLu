# Plano Modular de Desenvolvimento (`tasks.md`) — Analu Inbox de Conversas

Roadmap passo a passo quebrado em tarefas pequenas e atômicas. Cada tarefa explica **o que fazer**, **como fazer**, **para que serve** e **como validar**, facilitando commits limpos e a explicação técnica na entrevista.

---

## Fluxo de Branches (Git)

Cada módulo abaixo deve ser desenvolvido em sua própria branch a partir da `main` atualizada:

`main` → `git checkout -b <branch-do-modulo>` → desenvolvimento das tasks → validação (`types`, `lint`, testes) → **pedir permissão ao desenvolvedor para commitar** → revisão do módulo → **merge na `main`** (Pull Request no GitHub ou `git merge --no-ff`) antes de iniciar o próximo módulo.

| Módulo      | Branch                              | Conteúdo                                                   |
| :---------- | :---------------------------------- | :--------------------------------------------------------- |
| **Fase 0**  | `main`                              | Commit inicial com governança, skills e documentação       |
| **Fase 1**  | `docs/fase-1-figma`                 | Protótipo Figma (`T1.1`–`T1.2`)                            |
| **Fase 2**  | `feat/fase-2-api-fake-sse`          | Scaffold Next.js, contratos e API Fake/SSE (`T2.1`–`T2.6`) |
| **Fase 3A** | `feat/fase-3a-inbox-core`           | Core, UI do Inbox e Bônus principais (`T3.1`–`T3.5`)       |
| **Fase 3B** | `feat/fase-3b-hardcore-mobile-a11y` | Os 2 Hard Core, Mobile e Acessibilidade (`T3.6`–`T3.8`)    |
| **Fase 4**  | `test/fase-4-testes-qa`             | Testes RTL, E2E Playwright e QA Final (`T4.1`–`T4.3`)      |
| **Fase 5**  | `docs/fase-5-readme-entrega`        | `README.md`, checks finais e entrega (`T5.1`–`T5.2`)       |

---

## Fase 0 — Governança, Tokens e Requisitos (Branch: `main`)

- [x] **T0.1 — Estruturar `AGENTS.md`, `CLAUDE.md`, `.agents/skills/` e `docs/*`**
  - **O que foi feito:** criação do guia central ([`AGENTS.md`](../AGENTS.md)), ponte para Claude Code ([`CLAUDE.md`](../CLAUDE.md)), cópia das 7 skills aplicáveis, requisitos gerais ([`regras-gerais-analu.md`](regras-gerais-analu.md)), especificação completa incluindo os 2 Hard Core ([`desafio-inbox-conversas.md`](desafio-inbox-conversas.md)), tokens oficiais da marca ([`design-tokens.md`](design-tokens.md)) e este plano (`docs/tasks.md`).
  - **Para que serve:** garantir alinhamento estrito com a stack da Analu, consistência entre agentes (Antigravity e Claude Code) e rastreabilidade de todos os requisitos.

---

## Fase 1 — Protótipo Figma e Direção Visual (Branch: `docs/fase-1-figma`)

- [x] **T1.1 — Criar tokens e componentes base no Figma**
  - **O que fazer:** criar arquivo no Figma com os estilos/variáveis de cor e tipografia de [`design-tokens.md`](design-tokens.md) + componentes reutilizáveis (item da lista de conversa, abas, balões de paciente/agente/equipe, badge de status/conexão, composer bloqueado vs. liberado).
  - **Como fazer:** usar o plugin/MCP do Figma (ou editor Figma) aplicando Auto Layout e espaçamentos consistentes.
  - **Para que serve:** atender diretamente à responsabilidade de _Product Engineer Intern_ (protótipo no Figma) e evitar retrabalho visual no código.
  - **Validação:** componentes cobrem os 3 tipos de balão e todos os estados de posse.

- [x] **T1.2 — Montar telas Desktop, Mobile e Matriz de Estados no Figma**
  - **O que fazer:** compor tela Desktop (`1280px`) split-view, telas Mobile (`390px`) separadas (lista ↔ conversa) e frames para estados de Loading, Empty, Conflito `409`, Falha de envio + Retry e Offline/Reconectando; registrar link do Figma no `AGENTS.md`.
  - **Como fazer:** organizar páginas/frames nomeados em `pt-BR` com dados 100% fictícios (LGPD).
  - **Para que serve:** servir de referência visual única para a Fase 3 e compor o portfólio/link no `README.md`.
  - **Validação:** link do Figma salvo em `AGENTS.md` ([Analu — Inbox de Conversas](https://www.figma.com/design/xyoM6BEWiJ18Mryy2aS75E)).
- [x] **Fechamento da Fase 1:** revisar entregas de `T1.1`–`T1.2` e fazer merge da branch `docs/fase-1-figma` na `main`.

---

## Fase 2 — Scaffold Next.js, Contratos Compartilhados e API Fake/SSE em TDD (Branch: `feat/fase-2-api-fake-sse`)

- [x] **T2.1 — Inicializar projeto Next.js App Router + ferramentas de qualidade**
  - **O que fazer:** criar scaffold Next.js (`src/`, App Router, TypeScript `strict: true`, Tailwind CSS), configurar `Geist` + `Geist Mono`, CSS variables em `src/app/globals.css`, Radix UI, Hugeicons, TanStack Query, `@tanstack/react-virtual`, React Hook Form, Zod, Vitest + Testing Library e Playwright.
  - **Como fazer:** `npx create-next-app@latest` + instalação das dependências homologadas (após autorização de dependências) e scripts `types`, `lint`, `test`, `test:e2e`.
  - **Para que serve:** base limpa com tipagem estrita e verificações automatizadas desde o primeiro commit.
  - **Validação:** `npm run types && npm run lint && npm run build` passando.
  - **Commit sugerido:** `chore: initialize nextjs app with strict ts, tailwind tokens and test tooling`

- [x] **T2.2 — Travar contratos compartilhados (`src/contracts/`)**
  - **O que fazer:** criar schemas Zod e tipos TS para `Operator`, `Conversation`, `Message` (`senderType: "patient" | "agent" | "team"`, `status: "queued" | "sending" | "sent" | "failed"`), envelopes `{ data, meta }` / `{ error: { code, message, details } }`, paginação cursor (`before`, `nextCursor`, `hasMore`) e eventos SSE (`eventSeq`, `message:new`, `agent:typing`, `conversation:updated`).
  - **Como fazer:** consultar `.agents/skills/api-contracts-typing/SKILL.md`; exportar schemas e tipos inferidos (`z.infer`) em `src/contracts/inbox.ts`.
  - **Para que serve:** implementar **tipos compartilhados ponta a ponta** entre API fake e painel sem duplicação.
  - **Validação:** `npm run types` sem erros.
  - **Commit sugerido:** `feat(contracts): define shared zod schemas for inbox api and sse events`

- [x] **T2.3 — Criar gerador de seed fictício LGPD (500 conversas)**
  - **O que fazer:** implementar `src/server/seed.ts` gerando 500 conversas fictícias de clínica (nomes, telefones `(79) 90000-XXXX` e diálogos realistas de agendamento/confirmação/dúvidas), com as primeiras conversas contendo **90–120 mensagens** distribuídas em vários dias (_Hoje_, _Ontem_, datas anteriores).
  - **Como fazer:** usar gerador determinístico (seed fixa) para facilitar testes reproduzíveis; zero dados reais.
  - **Para que serve:** validar performance com 500 conversas, separadores de dia e paginação do histórico para cima (Hard Core 1).
  - **Validação:** teste unitário garantindo 500 conversas únicas, ordenação decrescente e ausência de campos vazios.
  - **Commit sugerido:** `feat(api-fake): add deterministic lgpd-safe seed with 500 clinic conversations`

- [x] **T2.4 — Implementar serviço de domínio da API fake em TDD (`src/server/inbox-service.ts`)**
  - **O que fazer:** implementar listagem com filtro (`all | team | agent`) e busca (`q` por nome/telefone), leitura paginada por cursor (`before`, `limit`), marcação de leitura (`markAsRead`), `assumeConversation` (lock `409 Conflict` se já assumida por outro atendente), `releaseConversation` e `sendMessage` (validação de posse, idempotência por `clientMessageId`, ~15% de falha `503` com override por flag/header).
  - **Como fazer:** aplicar ciclo **Red → Green → Refactor** (`.agents/skills/testing-and-qa/SKILL.md`) com exceções de domínio tipadas (`.agents/skills/software-architecture/SKILL.md`).
  - **Para que serve:** isolar toda regra de negócio em módulo testável sem depender de HTTP, garantindo concorrência autoritativa e idempotência.
  - **Validação:** `npm test` cobrindo todos os casos de borda (`409`, idempotência no retry, ordenação por `lastMessageAt`, cursor `before`).
  - **Commit sugerido:** `feat(domain): implement inbox service with concurrency lock and idempotent send via tdd`

- [x] **T2.5 — Criar event bus SSE com buffer `eventSeq` e simulador periódico**
  - **O que fazer:** implementar `src/server/event-bus.ts` com contador monotônico `eventSeq`, histórico circular de eventos recentes (para _catch-up_ via `Last-Event-ID` / `/api/events/sync`) e simulador que periodicamente gera mensagens de pacientes e ciclos `agent:typing` → resposta do agente em conversas sob posse do agente.
  - **Como fazer:** usar `globalThis` singleton seguro para HMR do Next.js em dev, evitando múltiplos timers duplicados.
  - **Para que serve:** viabilizar tempo real sem reload, indicador _"o agente está digitando..."_ e recuperação sem perdas após queda (Hard Core 2).
  - **Validação:** testes unitários de publicação, buffer de `eventSeq` e `getEventsAfter(seq)`.
  - **Commit sugerido:** `feat(sse): add in-memory event bus with sequence buffer and clinic traffic simulator`

- [x] **T2.6 — Expor Route Handlers REST e stream SSE (`src/app/api/**`)\*\*
  - **O que fazer:** criar `GET /api/conversations`, `GET /api/conversations/[id]/messages`, `POST /api/conversations/[id]/read`, `POST /api/conversations/[id]/assume`, `POST /api/conversations/[id]/release`, `POST /api/conversations/[id]/messages`, `GET /api/events` (SSE com `id: <seq>` e `Last-Event-ID`) e `GET /api/events/sync`.
  - **Como fazer:** Route Handlers finos validando entrada com Zod e mapeando exceções de domínio para HTTP (`200`, `400`, `404`, `409`, `503`).
  - **Para que serve:** expor HTTP real e SSE nativo para o frontend e testes.
  - **Validação:** testes de integração chamando os handlers/rotas verificando status e envelopes.
  - **Commit sugerido:** `feat(api): expose rest route handlers and sse stream with catch-up endpoint`
- [x] **Fechamento da Fase 2:** rodar `npm run types && npm run lint && npm test`, revisar o módulo e fazer merge da branch `feat/fase-2-api-fake-sse` na `main`.

---

## Fase 3A — Cliente HTTP, UI do Inbox Core e Bônus Principais (Branch: `feat/fase-3a-inbox-core`)

- [x] **T3.1 — Cliente HTTP (`fetch` + Zod), TanStack Query Provider, Radix Toast e Spinner**
  - **O que fazer:** criar `src/lib/api-client.ts`, `src/lib/http-error.ts`, `src/components/providers/query-provider.tsx`, `src/components/ui/toaster.tsx` (Radix Toast único global) e `src/components/ui/spinner.tsx` (Hugeicons).
  - **Como fazer:** seguir overrides do `AGENTS.md` (`fetch` nativo em vez de `axios`, Radix Toast em vez de `react-toastify`).
  - **Para que serve:** base de comunicação tipada, tratamento uniforme de erros (`409`, `503`, offline) e feedback acessível.
  - **Validação:** `npm run types && npm run lint`.
  - **Commit sugerido:** `feat(ui-core): add typed fetch client, query provider, radix toaster and spinner`

- [x] **T3.2 — Identidade do atendente (`sessionStorage`) e cabeçalho da clínica**
  - **O que fazer:** criar hook/store de operador da aba (`Carla — Recepção` / `Marcos — Atendimento`) persistido em `sessionStorage` + cabeçalho com seletor discreto de atendente e **indicador interativo de conexão** (`Conectado` / `Offline — reconectando...`).
  - **Como fazer:** usar Radix `Tooltip` / `Select` ou botão acessível para alternar atendente e simular queda/retorno de rede em 1 clique (além de ouvir eventos `online`/`offline` do browser).
  - **Para que serve:** permitir testar concorrência `409` em 1 ou 2 abas e testar resiliência offline (Hard Core 2).
  - **Validação:** alternar atendente mantém operador distinto por aba no `sessionStorage`.
  - **Commit sugerido:** `feat(header): add per-tab operator selector and interactive connection status badge`

- [x] **T3.3 — Lista virtualizada (500 conversas), Abas Radix e Busca debounced**
  - **O que fazer:** implementar painel esquerdo com Radix `Tabs` (**Todas**, **Com a equipe**, **Com o agente**), campo de busca (debounce ~400ms, botão limpar `"X"` devolvendo foco, `Enter` imediato, cancelamento via `AbortSignal` e empty state citando o termo) e lista virtualizada com `@tanstack/react-virtual`.
  - **Como fazer:** seguir `frontend-ui-standards` (seção 5) e `stack-react-ts-tailwind`; exibir nome, preview da última mensagem, horário `tabular-nums`, badge de não lidas e indicador de posse.
  - **Para que serve:** fluidez total em 500 conversas + entregáveis de filtro/ordenação + bônus de busca.
  - **Validação:** renderização fluida com 500 itens e filtros funcionais.
  - **Commit sugerido:** `feat(inbox-list): add virtualized 500-item conversation list, radix tabs and debounced search`

- [x] **T3.4 — Painel de conversa aberta, posse (`Assumir` / `Devolver`), balões e separadores de dia**
  - **O que fazer:** implementar cabeçalho da conversa com botões **Assumir conversa** / **Devolver ao agente**, tratamento explícito de conflito `409` (exibindo quem assumiu e sincronizando cache), balões distintos (paciente / agente Analu / equipe), separadores de dia (`Hoje`, `Ontem`, `12 de março`) e indicador `"Analu está digitando..."`.
  - **Como fazer:** formatar datas em `pt-BR` preservando UTC no tráfego da API; aplicar tokens de `docs/design-tokens.md`.
  - **Para que serve:** fluxo central de atendimento + bônus de separadores e indicador de digitação.
  - **Validação:** assumir libera composer; devolver bloqueia; conflito `409` exibe alerta claro sem quebrar estado.
  - **Commit sugerido:** `feat(chat-view): implement conversation header, ownership actions, message bubbles and day dividers`

- [x] **T3.5 — Composer, modo somente leitura, rascunho por conversa e envio otimista + retry**
  - **O que fazer:** implementar composer com React Hook Form + Zod, bloqueado enquanto com o agente (ou outro atendente), mapa de rascunhos por `conversationId` preservado ao trocar de conversa, e mutação otimista (`sending` → `sent` / `failed — tentar novamente`) com `clientMessageId` estável no retry.
  - **Como fazer:** `Enter` envia (com `Shift+Enter` para quebra de linha), spinner inline no envio e preservação do texto em erro.
  - **Para que serve:** entregável crítico de envio otimista sem duplicação + bônus de rascunho por conversa.
  - **Validação:** envio aparece instantaneamente; falha exibe retry; retry não duplica mensagem.
  - **Commit sugerido:** `feat(composer): add read-only lock, per-conversation drafts and idempotent optimistic send`
- [x] **Fechamento da Fase 3A:** rodar `npm run types && npm run lint && npm test`, revisar UI/fluxos básicos e fazer merge da branch `feat/fase-3a-inbox-core` na `main`.

---

## Fase 3B — Hard Core, Mobile e Acessibilidade (Branch: `feat/fase-3b-hardcore-mobile-a11y`)

- [x] **T3.6 — Auto-scroll condicional + Hard Core 1 (paginação para cima sem pulo)**
  - **O que fazer:** integrar `useInfiniteQuery` para carregar páginas anteriores (`before=<cursor>`) ao rolar próximo ao topo, preservando `scrollTop` com `useLayoutEffect` (zero pulo de tela) + auto-scroll ao fundo **somente** se o usuário já estava próximo ao fim, exibindo botão flutuante _"Nova mensagem ↓"_ quando estiver lendo histórico.
  - **Como fazer:** capturar `prevScrollHeight` e `prevScrollTop` antes do prepend de mensagens antigas e ajustar `scrollTop = prevScrollTop + (nextScrollHeight - prevScrollHeight)` antes do _paint_.
  - **Para que serve:** detalhe de UX essencial + Hard Core 1.
  - **Validação:** carregar páginas antigas mantém exatamente a mesma mensagem visível na viewport.
  - **Commit sugerido:** `feat(chat-scroll): implement conditional auto-scroll and jump-free upward history pagination`

- [x] **T3.7 — Hook SSE + Hard Core 2 (reconexão `Last-Event-ID`, fila offline e deduplicação)**
  - **O que fazer:** conectar `EventSource` em `/api/events`, atualizar cache do TanStack Query incrementalmente (bump + `unreadCount` em conversa fechada, append em conversa aberta), pausar/reconectar em modo offline, executar _catch-up_ via `/api/events/sync?afterSeq=` ao reconectar, e drenar fila local ordenada de mensagens `queued` com deduplicação por `id`/`clientMessageId`.
  - **Como fazer:** manter `lastEventSeq` em `ref`/estado e persistir fila offline por aba/conversa de forma segura (sem vazar dados sensíveis desnecessários).
  - **Para que serve:** tempo real sem reload + Hard Core 2 completo.
  - **Validação:** simular queda, enviar mensagem offline + receber mensagem no servidor, restaurar conexão e confirmar 0 perdas e 0 duplicações.
  - **Commit sugerido:** `feat(realtime): add sse cache sync, event catch-up and ordered offline send queue`

- [x] **T3.8 — Layout Mobile (`375px–390px`) em telas separadas e acessibilidade completa**
  - **O que fazer:** implementar navegação lista ↔ conversa no mobile com botão voltar (`>= 44×44px`), gerenciamento de foco ao abrir/voltar conversa e ao assumir/devolver, navegação por teclado na lista e região `aria-live="polite"` anunciando novas mensagens e status de envio/erro.
  - **Como fazer:** validar responsividade sem overflow horizontal e contraste WCAG AA em todos os tokens.
  - **Para que serve:** bônus mobile + critério explícito de acessibilidade da Analu.
  - **Validação:** navegação completa apenas com teclado (`Tab`, setas, `Enter`, `Escape`) e viewport `390x844` sem scroll horizontal.
  - **Commit sugerido:** `feat(a11y-mobile): add split mobile navigation, focus management and aria-live announcements`
- [x] **Fechamento da Fase 3B:** rodar `npm run types && npm run lint && npm test`, revisar Hard Core/Mobile/A11y e fazer merge da branch `feat/fase-3b-hardcore-mobile-a11y` na `main`.

---

## Fase 4 — Testes Automatizados e QA Final Interativo (Branch: `test/fase-4-testes-qa`)

- [x] **T4.1 — Testes Vitest + React Testing Library dos fluxos críticos**
  - **O que fazer:** escrever testes de integração de UI cobrindo `assumir → enviar (sucesso e falha + retry) → devolver`, preservação de rascunho por conversa, filtro por abas/busca e fila offline.
  - **Como fazer:** usar seletores semânticos (`getByRole`, `getByLabelText`, `getByText`) sem remover assertions.
  - **Para que serve:** entregável obrigatório de testes automatizados do fluxo principal.
  - **Validação:** `npm test` 100% verde.
  - **Commit sugerido:** `test(integration): cover assume, optimistic send retry, release and drafts with rtl`

- [x] **T4.2 — Suíte E2E Playwright (Desktop `1280x800` e Mobile `390x844`)**
  - **O que fazer:** cobrir E2E: (1) `assumir → enviar → falha determinística/retry → devolver`; (2) concorrência `409` entre 2 abas/operadores; (3) SSE bump/unread e auto-scroll condicional; (4) paginação para cima sem pulo; (5) queda e retorno de conexão sem perda nem duplicação; (6) layout mobile.
  - **Como fazer:** usar header de controle de falha apenas nos testes E2E para determinismo.
  - **Para que serve:** garantia real de funcionamento ponta a ponta em navegador real (stack oficial da Analu).
  - **Validação:** `npm run test:e2e` 100% verde.
  - **Commit sugerido:** `test(e2e): add playwright suite for desktop and mobile inbox flows`

- [x] **T4.3 — QA Final Interativo em contexto limpo**
  - **O que fazer:** executar auditoria de código (`code-hygiene`: `/unslop` + `/no-comments`) + simulação interativa no navegador tentando quebrar estados de erro, duplo clique, busca vazia, offline e mobile.
  - **Como fazer:** seguir Seção 7 de `.agents/skills/testing-and-qa/SKILL.md`.
  - **Para que serve:** capturar qualquer detalhe de UX/acessibilidade antes da entrega.
  - **Validação:** zero achados bloqueantes pendentes.
- [x] **Fechamento da Fase 4:** confirmar suíte unitária/RTL + Playwright + QA limpo aprovados e fazer merge da branch `test/fase-4-testes-qa` na `main`.

---

## Fase 5 — Polimento, `README.md` e Entrega (Branch: `docs/fase-5-readme-entrega`)

- [x] **T5.1 — Escrever `README.md` completo**
  - **O que fazer:** documentar visão geral, link do protótipo no **Figma**, como rodar e testar, arquitetura (Next.js App Router + `src/contracts/` compartilhados + API fake), justificativa de **SSE** vs. Polling/WebSocket, estratégia dos 2 **Hard Core**, decisões de UI/acessibilidade e o que ficou de fora (banco real/WhatsApp API real) e por quê.
  - **Para que serve:** critério explícito de avaliação da Analu (_"O README deixa claro como rodar e quais decisões foram tomadas?"_).
  - **Commit sugerido:** `docs: write comprehensive readme with architecture, sse rationale and figma link`

- [x] **T5.2 — Conferência final, checks estáticos e publicação**
  - **O que fazer:** rodar `npm run types`, `npm run lint`, `npm test`, `npm run test:e2e`, `npm run build`; auditar 100% dados fictícios (LGPD); revisar histórico de commits; subir para repositório público no GitHub e compartilhar com `@JulioPeixoto` (e opcionalmente publicar demo na VPS Hostinger).
  - **Validação:** todos os checks verdes e repositório acessível publicamente.
- [x] **Fechamento da Fase 5:** revisar `README.md` e fazer merge final da branch `docs/fase-5-readme-entrega` na `main`.
