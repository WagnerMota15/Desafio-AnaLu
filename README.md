# Analu — Inbox de Conversas

Painel web para a equipe de uma clínica acompanhar atendimentos automatizados no WhatsApp pelo agente de IA da **Analu**, assumir conversas com controle de concorrência, responder pacientes com envio otimista e devolver o atendimento ao agente.

> **Demo em produção (VPS Hostinger):** [https://analu.altarissoftware.tech](https://analu.altarissoftware.tech)  
> **Protótipo no Figma:** [Analu — Inbox de Conversas](https://www.figma.com/design/xyoM6BEWiJ18Mryy2aS75E)

---

## Sumário

1. [Visão Geral e Funcionalidades](#visão-geral-e-funcionalidades)
2. [Identidade Visual, Protótipo e Cores](#identidade-visual-protótipo-e-cores)
3. [Como Rodar e Testar](#como-rodar-e-testar)
4. [Arquitetura e Contratos](#arquitetura-e-contratos)
5. [Por que SSE (vs. Polling e WebSocket)](#por-que-sse-vs-polling-e-websocket)
6. [Decisões Técnicas e Itens Hard Core](#decisões-técnicas-e-itens-hard-core)
7. [O que Ficou de Fora (e por quê)](#o-que-ficou-de-fora-e-por-quê)

---

## Visão Geral e Funcionalidades

- **Lista virtualizada de 500 conversas:** renderização fluida com `@tanstack/react-virtual`, ordenação automática pela mensagem mais recente (*bump*) e contador de não lidas em tempo real.
- **Filtros e busca:** abas acessíveis (**Todas**, **Com a equipe**, **Com o agente**) com Radix `Tabs` e busca por nome ou telefone fictício com *debounce* (~400 ms), cancelamento via `AbortSignal` e botão de limpar com retorno de foco.
- **Controle de posse e concorrência (`409 Conflict`):** conversas com o agente são somente leitura; ao clicar em **Assumir conversa**, a API fake valida a posse de forma autoritativa e recusa tentativas simultâneas de outro atendente com `409 Conflict`.
- **Envio otimista idempotente:** mensagens da equipe entram imediatamente como `sending` (ou `queued` offline) e transitam para `sent` ou `failed` (~15% de falha simulada `503`), com botão *"Tentar novamente"* usando `clientMessageId` estável para evitar duplicações.
- **Experiência no chat:** balões distintos (paciente, agente Analu e equipe), separadores de dia (`Hoje`, `Ontem`, datas em `pt-BR`), indicador *"Analu está digitando..."*, rascunho preservado por conversa e auto-scroll condicional com atalho *"Nova mensagem ↓"*.
- **Hard Core 1 — Paginação reversa sem pulo visual:** carregamento de mensagens antigas para cima por cursor (`before`) preservando exatamente a posição de leitura na viewport.
- **Hard Core 2 — Resiliência offline e reconexão:** *catch-up* via `eventSeq` (`Last-Event-ID` + `/api/events/sync`) e drenagem ordenada da fila local sem perda nem duplicação.
- **Mobile e Acessibilidade:** layout em telas separadas (`375px–390px`) com botão voltar `>= 44×44px`, navegação por teclado, gerenciamento de foco e anúncios em `aria-live="polite"`.
- **Privacidade (LGPD):** 100% dos nomes, telefones e diálogos clínicos são fictícios e gerados por seed determinístico.

---

## Identidade Visual, Protótipo e Cores

Antes da implementação do código, o layout, os componentes e a matriz de estados (Loading, Empty, Somente Leitura, Conflito `409`, Falha + Retry, Offline e Mobile) foram estruturados no [protótipo do Figma](https://www.figma.com/design/xyoM6BEWiJ18Mryy2aS75E) — construído via integração **Figma MCP** — tendo como referência visual a **home page da Analu (`analu.app`)**. A direção visual busca um ambiente clínico acolhedor, limpo e objetivo, usando bordas finas (`1px`) e contraste de superfícies em vez de excesso de sombras.

### Paleta de Cores Escolhida (`src/app/globals.css` / `docs/design-tokens.md`)

| Papel Visual | Token CSS | Cor | Aplicação Principal |
| :--- | :--- | :--- | :--- |
| **Fundo da aplicação** | `--brand-bg` | `#FAFAF7` | Off-white quente da página e canvas do chat |
| **Superfícies** | `--brand-surface` | `#FFFFFF` | Lista de conversas, cabeçalhos, composer e balão do paciente |
| **Bordas e divisores** | `--brand-line` | `#E3E2E0` | Separação entre painéis, cards e borda do balão do paciente |
| **Grafite principal** | `--brand-dark` | `#1D1C20` | Textos principais, ações primárias e **balão da equipe humana** |
| **Laranja da marca** | `--brand-orange` | `#E85D1F` | Acento da Analu, indicador de aba ativa e anel de foco |
| **Laranja acessível (AA)** | `--brand-orange-strong` | `#C9480F` | Botões e badges com texto branco (`>= 4.7:1` WCAG AA), contador de não lidas |
| **Laranja suave (IA)** | `--brand-orange-soft` | `#FDEFE7` | **Balão do Agente Analu**, conversa selecionada (borda `#F3C9B4` e selo `#7A2818`) |
| **Status conectado** | `--brand-ok` / `--brand-ok-tint` | `#10843B` / `#E6F4EC` | Badge de conexão ativa em tempo real |
| **Erro, conflito e offline** | `--brand-error` / `--brand-error-tint` | `#DC2626` / `#FEF2F2` | Falha de envio, alerta `409 Conflict` e indicador offline |

**Tipografia:** `Geist` para leitura geral e `Geist Mono` (`tabular-nums`) para horários, telefones fictícios e contadores numéricos.

---

## Como Rodar e Testar

### Pré-requisitos
- **Node.js** `v24.14.0` (ou compatível com v24+) e `npm`.

### Instalação e Execução Local

```bash
npm install
npm run dev
```

Acesse `http://localhost:3000`.

### Build de Produção

```bash
npm run build
npm run start
```

### Verificações Estáticas e Suítes de Teste

```bash
# TypeScript estrito (tsc --noEmit)
npm run types

# Lint (ESLint + regras Next.js)
npm run lint

# Testes unitários e de integração (Vitest + React Testing Library)
npm test

# Testes End-to-End (Playwright — Desktop 1280x800 e Mobile 390x844)
npm run test:e2e
```

> **Dica para testar concorrência e offline manualmente:**  
> No cabeçalho da aplicação há um **seletor de atendente** (persistido por aba em `sessionStorage`, ex.: `Carla — Recepção` / `Marcos — Atendimento`) e um **indicador interativo de conexão** (`Conectado` / `Offline — reconectando...`) que permite simular queda e retorno de rede em 1 clique.  
> Há também um [Manual de Teste com Prints (PDF)](docs/manual-teste-analu-inbox.pdf) passo a passo.

### O que as Suítes de Teste e o QA Final Cobrem

- **Unitários e Integração (`npm test` — Vitest + React Testing Library):**
  - Regras de domínio da API fake (seed determinístico LGPD de 500 conversas, ordenação por `lastMessageAt`, paginação por cursor `before`, lock `409 Conflict`, idempotência por `clientMessageId`, buffer `eventSeq` e `/api/events/sync`).
  - Fluxos de UI e hooks: `assumir → enviar (sucesso e falha 503 + retry) → devolver`, preservação de rascunho por conversa, filtros por abas/busca e drenagem da fila offline.
- **End-to-End (`npm run test:e2e` — Playwright em Desktop `1280×800` e Mobile `390×844`):**
  - **Fluxo principal + Retry determinístico:** `assumir → enviar → falha simulada (header de teste) + tentar novamente sem duplicar → devolver`.
  - **Concorrência `409 Conflict`:** disputa simultânea entre duas abas/operadores com sincronização imediata de posse.
  - **Tempo real (SSE):** *bump* e incremento de não lidas em conversa fechada + auto-scroll condicional em conversa aberta.
  - **Hard Core 1 (Paginação reversa):** carregamento de mensagens antigas para cima validando que o elemento-âncora permanece na mesma posição visual (sem pulo de scroll).
  - **Hard Core 2 (Resiliência offline):** simulação de queda, envio enfileirado (`queued`), recebimento no servidor durante a queda e reconexão com *catch-up* sem perda nem duplicação.
  - **Mobile (`390×844`):** navegação lista ↔ conversa, botão voltar (`>= 44×44px`) e ausência de overflow horizontal.
- **QA Final Interativo:** além dos testes automatizados, o projeto passou por **QA interativo real no navegador em contexto limpo** (Desktop e Mobile), simulando uso real em estados de borda (duplo clique, busca vazia, offline, conflito `409`) e validando navegação por teclado, gerenciamento de foco e anúncios em `aria-live="polite"`.

---

## Arquitetura e Contratos

```text
src/
├── contracts/inbox.ts          # Única fonte de verdade (schemas Zod + tipos TS compartilhados)
├── server/
│   ├── seed.ts                 # Gerador determinístico de 500 conversas fictícias (LGPD)
│   ├── inbox-service.ts        # Regras de domínio, paginação por cursor, lock 409 e idempotência
│   ├── event-bus.ts            # Event bus SSE com eventSeq monotônico e simulador periódico
│   └── domain-errors.ts        # Exceções semânticas mapeadas para HTTP
├── app/api/
│   ├── conversations/...       # Route Handlers REST finos validando entrada via Zod
│   └── events/                 # GET /api/events (SSE) e GET /api/events/sync (catch-up)
├── lib/
│   ├── api-client.ts           # Wrapper sobre fetch nativo com validação Zod
│   ├── http-error.ts           # Normalização de erros da API
│   ├── offline-queue.ts        # Fila local ordenada e deduplicação
│   └── realtime-cache.ts       # Atualizações incrementais no cache do TanStack Query
├── hooks/                      # Hooks de query/mutação, SSE, fila offline e debounce
└── components/
    ├── domain/                 # Lista virtualizada, chat, composer, cabeçalho e balões
    ├── providers/              # TanStack Query + sessão do operador por aba
    └── ui/                     # Primitivos Radix (Toaster, Tabs, Select, Tooltip, AlertDialog)
```

### Separação de Estado
- **Estado de Servidor (TanStack Query):** lista de conversas, páginas de mensagens (`useInfiniteQuery`), posse/lock e mutações otimistas.
- **Estado Local (React / `sessionStorage`):** aba ativa, busca, conversa selecionada, operador atual da aba, mapa de rascunhos por `conversationId` e fila offline de mensagens `queued`.

---

## Por que SSE (vs. Polling e WebSocket)

A comunicação em tempo real deste inbox é assimétrica:
- **Servidor → Cliente:** chegada de novas mensagens de pacientes, indicador de digitação do agente e sincronização de mudanças de posse entre abas.
- **Cliente → Servidor:** ações explícitas do atendente (`assumir`, `devolver`, `marcar como lida`, `enviar mensagem`) que exigem resposta HTTP imediata (`200`, `409 Conflict`, `503`).

**Comparativo da escolha:**
- **SSE vs. Polling:** elimina requisições repetitivas desnecessárias e reduz a latência de entrega para eventos instantâneos.
- **SSE vs. WebSocket:** roda nativamente sobre HTTP nos Route Handlers do Next.js sem exigir servidor WebSocket dedicado, e oferece reconexão automática pelo navegador com suporte padrão ao header `Last-Event-ID`.

---

## Decisões Técnicas e Itens Hard Core

1. **Paginação Reversa Sem Pulo Visual (Hard Core 1):**
   - Ao rolar próximo ao topo do histórico (ou acionar *"Carregar mensagens anteriores"*), `useInfiniteQuery` busca lotes de 30 mensagens usando `before=<messageId>`.
   - Antes da atualização do DOM, o componente registra `prevScrollHeight` e `prevScrollTop` e ajusta `scrollTop = prevScrollTop + (nextScrollHeight - prevScrollHeight)` dentro de `useLayoutEffect` (antes do *paint*), mantendo exatamente a mesma mensagem parada na tela.

2. **Resiliência de Conexão Sem Perda nem Duplicação (Hard Core 2):**
   - Cada evento publicado no `event-bus` recebe um `eventSeq` incremental e fica armazenado em um buffer circular recente.
   - Ao reconectar (via `Last-Event-ID` ou `GET /api/events/sync?afterSeq=<seq>`), o cliente recupera os eventos perdidos durante a queda e aplica deduplicação por `message.id` e `clientMessageId`.
   - Mensagens enviadas enquanto offline permanecem em fila local ordenada (`queued`) e são drenadas em FIFO assim que a conexão retorna, preservando o mesmo `clientMessageId` idempotente.

3. **Primitivos Acessíveis e Performance:**
   - Uso de `@tanstack/react-virtual` para manter 60 fps com 500 conversas e atualização incremental do cache sem *refetch* global a cada mensagem.
   - Uso de **Radix UI** (`Tabs`, `Toast`, `Tooltip`, `Select`, `AlertDialog`) garantindo navegação por teclado e semântica ARIA.

---

## O que Ficou de Fora (e por quê)

- **Banco de dados persistente (PostgreSQL / Redis):** substituído por um store *in-memory* isolado atrás de `src/server/inbox-service.ts`, permitindo rodar o projeto localmente sem dependências externas e mantendo a troca para um repositório real direta no futuro.
- **Integração real com WhatsApp Business API e autenticação corporativa (JWT/OAuth):** substituídos por simulador periódico no backend fake e seletor de operador em `sessionStorage`, priorizando a reprodução determinística de concorrência (`409`) e tempo real pelo avaliador.
- **Envio/recebimento de mídia rica (áudios, imagens e documentos):** fora do escopo do desafio, que priorizou fluxo de posse, envio otimista, tempo real e os dois itens Hard Core em texto.
