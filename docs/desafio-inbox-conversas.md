# Requisitos Específicos — Desafio: Inbox de Conversas

Fonte: [`desafios/inbox-conversas.md`](https://github.com/analu-hq/jobs/blob/main/desafios/inbox-conversas.md) em `analu-hq/jobs`.

---

## 1. Contexto do Produto

O agente da Analu responde os pacientes no WhatsApp de forma autônoma, mas a equipe da clínica precisa acompanhar as conversas e, quando necessário (paciente pede atendimento humano, assunto delicado ou o agente solicita ajuda), **assumir** uma conversa. Ao concluir o atendimento humano, a equipe **devolve** a conversa para o agente.

---

## 2. Escopo Fechado no Planejamento

Meta definida: **100% do desafio — Entregáveis Obrigatórios + Todos os "Detalhes que fazem diferença" + Todos os Bônus + Os 2 itens Hard Core**.  
A execução é dividida em tarefas pequenas e testáveis em [`docs/tasks.md`](tasks.md), mantendo a identidade visual de [`docs/design-tokens.md`](design-tokens.md).

---

## 3. Entregáveis Obrigatórios

- [ ] **Lista de conversas à esquerda:** exibir nome fictício do paciente, última mensagem, horário e contador de não lidas.
- [ ] **Ordenação pela mensagem mais recente:** conversas mais recentes sempre no topo.
- [ ] **Filtros em abas:** **Todas**, **Com a equipe** e **Com o agente** (usando Radix `Tabs` com acessibilidade por teclado).
- [ ] **Conversa aberta à direita:** balões visualmente distintos para **paciente**, **agente** e **equipe** (com indicação clara de quem enviou).
- [ ] **Botão "Assumir conversa":** transfere a posse para a equipe (atendente atual) e libera o campo de texto.
- [ ] **Botão "Devolver ao agente":** transfere a posse de volta ao agente e bloqueia o campo de texto.
- [ ] **Modo somente leitura com o agente:** enquanto a conversa está com o agente, a equipe apenas lê (composer bloqueado com explicação clara de como assumir).
- [ ] **Envio otimista:** a mensagem aparece imediatamente como **"enviando"** e transita para **"enviada"** ou **"falhou — tentar de novo"** (retry idempotente via `clientMessageId`).
- [ ] **API fake funcional:**
  - Gera novas mensagens de pacientes de tempos em tempos.
  - Falha em parte dos envios (ex.: ~15% de falha `503`), com suporte a header determinístico para testes automatizados.
- [ ] **Atualização em tempo real sem reload:** novas mensagens aparecem automaticamente via **SSE** (`GET /api/events`), com justificativa documentada no `README.md`.
- [ ] **Testes automatizados do fluxo principal:** cobrindo `assumir → responder (sucesso e falha/retry) → devolver`.

---

## 4. Detalhes que Fazem Diferença

- [ ] **Bump + contador em conversa fechada:** quando chega mensagem nova em uma conversa que não está aberta, ela sobe para o topo da lista e incrementa o contador de não lidas.
- [ ] **Auto-scroll condicional na conversa aberta:** quando chega mensagem nova na conversa aberta, rola para o fim **apenas se** o usuário já estava no fim do histórico; se subiu para ler mensagens antigas, mantém a posição de leitura e exibe um indicador discreto (ex.: *"Nova mensagem ↓"*).
- [ ] **Bloqueio de concorrência (lock):** duas pessoas da equipe não podem assumir a mesma conversa simultaneamente — a API fake recusa a segunda tentativa com `409 Conflict` e informa qual atendente já está com a conversa.
- [ ] **Performance com 500 conversas:** seed inicial com **500 conversas fictícias** renderizadas sem travar a interface (virtualização com `@tanstack/react-virtual`).

---

## 5. Bônus (Incluídos no Escopo)

- [ ] **Busca por nome ou telefone:** filtro instantâneo/debounced (~400 ms) com botão limpar ("X") e estado vazio citando o termo buscado.
- [ ] **Indicador "o agente está digitando...":** exibido na conversa (e/ou preview da lista) quando o agente simulado estiver preparando resposta via SSE.
- [ ] **Separadores de dia:** agrupamento cronológico no chat com rótulos humanos (`Hoje`, `Ontem`, `12 de março`, etc.).
- [ ] **Layout mobile em telas separadas:** em viewports pequenos (`375px–390px`), exibir lista de conversas **ou** conversa aberta com botão voltar acessível e alvos de toque `>= 44x44px`.
- [ ] **Rascunho por conversa:** texto digitado no composer é preservado em estado local por `conversationId` ao alternar entre conversas (limpo apenas quando enviado com sucesso).

---

## 6. Hard Core (Incluídos no Escopo)

- [ ] **Paginação do histórico para cima sem a tela pular:**
  - Seed com histórico longo (ex.: 90–120 mensagens nas primeiras conversas) para exercitar o carregamento real.
  - Carregar lotes anteriores (ex.: 30 mensagens por página) por cursor (`before=<messageId>`) ao chegar próximo ao topo do scroll (ou via botão acessível *"Carregar mensagens anteriores"* como apoio de teclado).
  - Preservar exatamente a posição visual de leitura calculando a diferença de `scrollHeight` em `useLayoutEffect` antes do *paint* (`nextScrollTop = prevScrollTop + (nextScrollHeight - prevScrollHeight)`), sem pulo de tela.
- [ ] **Funcionar com a conexão caindo e voltando, sem perder nem duplicar mensagens:**
  - **Catch-up de recebimento:** cada evento SSE carrega `id: <eventSeq>` monotônico; na reconexão automática (`Last-Event-ID`) ou via `GET /api/events/sync?afterSeq=<seq>`, o cliente recupera exatamente os eventos perdidos durante a queda, deduplicando por `message.id` e `clientMessageId`.
  - **Fila local de envio offline:** mensagens enviadas enquanto offline entram com status `queued` (*"Na fila — aguardando conexão"*); ao voltar a conexão, são drenadas em ordem FIFO com `clientMessageId` idempotente, sem perda nem duplicação.
  - **Indicador discreto no cabeçalho:** exibe o estado real (`Conectado` / `Offline — reconectando...`) e permite alternar manualmente em 1 clique para o avaliador testar queda e retorno com facilidade (além de reagir a `navigator.onLine` / DevTools Network Offline).

---

## 7. Design da API Fake, Contratos e Tempo Real

### Modelo de Atendente (Simulação de Concorrência)
- Cada aba gera/persiste uma identidade padrão em `sessionStorage` e oferece um **seletor discreto de atendente no cabeçalho** (ex.: `Carla — Recepção` / `Marcos — Atendimento`).
- Isso permite testar o conflito `409 Conflict` tanto abrindo **2 abas reais** quanto alternando o atendente na **mesma aba** sem poluir a interface com painéis de debug.

### Endpoints Planejados (`src/app/api/**`)
Contratos Zod e tipos compartilhados residem em `src/contracts/` (única fonte de verdade entre API Route Handlers e UI). Tokens visuais em [`docs/design-tokens.md`](design-tokens.md) e plano de execução em [`docs/tasks.md`](tasks.md).

- `GET /api/conversations` — retorna as 500 conversas fictícias ordenadas por `lastMessageAt desc`, com suporte a filtro de aba (`all | team | agent`) e busca (`q`).
- `GET /api/conversations/:id/messages?before=<messageId>&limit=30` — retorna o lote de mensagens da conversa em ordem cronológica + metadados de posse e paginação por cursor (`{ data: { conversation, messages }, meta: { nextCursor, hasMore } }`).
- `POST /api/conversations/:id/read` — zera `unreadCount` da conversa aberta.
- `POST /api/conversations/:id/assume` — recebe `{ operatorId, operatorName }`; retorna `200` com a conversa atualizada ou `409 Conflict` se `ownerType === "team"` com outro `operatorId`.
- `POST /api/conversations/:id/release` — devolve a conversa para `ownerType: "agent"`, validando que o solicitante detém a posse (ou retornando erro `409`/`403` semântico).
- `POST /api/conversations/:id/messages` — recebe `{ clientMessageId, content, operatorId }`:
  - Valida posse da equipe (`409` se não estiver com o atendente solicitante).
  - Garante idempotência por `clientMessageId` (evita duplicação no *retry* e na drenagem da fila offline).
  - Simula ~15% de falha (`503 SERVICE_UNAVAILABLE`), aceitando header opcional de teste (ex.: `x-mock-force-fail: true|false`) para testes determinísticos.
- `GET /api/events` — stream **SSE (`text/event-stream`)** com `id: <eventSeq>` e suporte a `Last-Event-ID`, emitindo:
  - `message:new` (mensagem periódica de paciente e resposta simulada do agente)
  - `agent:typing` (início/fim de digitação do agente)
  - `conversation:updated` (mudança de posse ao assumir/devolver, sincronizando outras abas)
- `GET /api/events/sync?afterSeq=<seq>` — fallback explícito de *catch-up* para recuperar eventos perdidos após reconexão.

### Justificativa de SSE (vs. Polling e WebSocket)
- **Por que SSE:** a atualização em tempo real do inbox é majoritariamente unidirecional (servidor → cliente: chegada de mensagens do WhatsApp, digitação do agente e atualização de lock), enquanto ações do atendente (assumir, devolver, enviar) são mutações HTTP explícitas com resposta síncrona (`200` / `409` / `503`).
- **Comparativo:** mais eficiente e sem latência/ruído de rede do que **Polling**, e mais simples e nativo sobre HTTP/Next.js Route Handlers do que **WebSocket** (sem necessidade de servidor WS dedicado).

---

## 8. Critérios de Avaliação Específicos e Plano de Qualidade

### O que será avaliado diretamente
1. **Gerenciamento de estado (servidor vs. local) e cache:**
   - **Servidor (TanStack Query):** lista de conversas, mensagens por conversa, posse/lock e mutações.
   - **Local (React / `sessionStorage`):** aba ativa, termo de busca, conversa selecionada, operador atual da aba e mapa de rascunhos por `conversationId`.
2. **Atualização otimista e tratamento de falha:** UI imediata, rollback/estado `failed` claro, retry sem duplicar mensagem.
3. **Experiência de uso nos detalhes:** 500 conversas fluidas, auto-scroll inteligente, microcopy humana, estados de loading/empty/error/locked bem resolvidos.
4. **Acessibilidade:**
   - Navegação completa por teclado (abas Radix, lista de conversas, foco ao assumir/devolver e ao alternar telas no mobile).
   - Região `aria-live="polite"` anunciando novas mensagens recebidas e status de envio/erro para leitores de tela.
   - Contraste adequado, foco visível (`focus-visible`) e área de toque `>= 44x44px`.

### Estratégia de Testes
- **Unitário & Integração (Vitest + Testing Library):**
  - Regras de domínio da API fake (ordenação, paginação cursor `before`, concorrência `409`, idempotência por `clientMessageId`, buffer `eventSeq` / sync e transição `agent ↔ team`).
  - Fluxo `assumir → responder (sucesso e falha + retry) → devolver`, fila offline e preservação de rascunho.
- **E2E (Playwright):**
  - Fluxo completo `assumir → enviar → falha/retry → devolver` em Desktop (`1280x800`) e Mobile (`390x844`).
  - Concorrência `409` entre dois atendentes.
  - Chegada de nova mensagem via SSE (bump + não lidas + auto-scroll condicional).
  - Paginação do histórico para cima verificando preservação da posição visual de scroll (sem pulo).
  - Queda e retorno de conexão verificando catch-up de mensagens recebidas e drenagem da fila local sem perda nem duplicação.
  - Busca, abas e navegação por teclado.
