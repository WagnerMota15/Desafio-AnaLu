import * as TooltipPrimitive from "@radix-ui/react-tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { InboxShell } from "@/components/domain/inbox-shell";
import { InboxSessionProvider } from "@/components/providers/inbox-session-provider";
import { ToastProvider } from "@/components/ui/toaster";
import {
  CLINIC_OPERATORS,
  type Conversation,
  type ConversationFilter,
  type Message,
  type Operator,
} from "@/contracts/inbox";
import { writeOfflineQueue } from "@/lib/offline-queue";

const [OP_CARLA, OP_MARCOS] = CLINIC_OPERATORS;
if (!OP_CARLA || !OP_MARCOS) {
  throw new Error("Expected at least two clinic operators");
}

interface FakeInboxState {
  conversations: Conversation[];
  messagesByConversation: Record<string, Message[]>;
  failNextSendWith503: boolean;
  assumeConflictWithOperator: Operator | null;
  sentRequests: Array<{
    conversationId: string;
    clientMessageId: string;
    content: string;
    operatorId: string;
  }>;
  seenClientMessageIds: Map<string, Message>;
}

function makeConversation(
  overrides: Partial<Conversation> & Pick<Conversation, "id" | "patientName">,
): Conversation {
  return {
    patientPhone: "(79) 90000-1001",
    ownerType: "agent",
    assignedOperator: null,
    unreadCount: 0,
    lastMessagePreview: "Olá, gostaria de agendar.",
    lastMessageAt: "2026-12-23T12:00:00.000Z",
    lastMessageSender: "patient",
    isAgentTyping: false,
    needsHumanAttention: false,
    handoffReason: null,
    ...overrides,
  };
}

function makeMessage(
  overrides: Partial<Message> & Pick<Message, "id" | "conversationId" | "content">,
): Message {
  return {
    clientMessageId: null,
    senderType: "patient",
    senderName: "Paciente",
    status: "sent",
    createdAt: "2026-12-23T12:00:00.000Z",
    ...overrides,
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function createFetchMock(state: FakeInboxState) {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const rawUrl = typeof input === "string" ? input : input.toString();
    const url = new URL(rawUrl, "http://localhost");
    const method = (init?.method ?? "GET").toUpperCase();

    if (url.pathname === "/api/conversations" && method === "GET") {
      const filter = (url.searchParams.get("filter") ?? "all") as ConversationFilter;
      const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();

      const counts = {
        all: state.conversations.length,
        team: state.conversations.filter((c) => c.ownerType === "team").length,
        agent: state.conversations.filter((c) => c.ownerType === "agent").length,
      };

      const filtered = state.conversations.filter((conv) => {
        if (filter === "team" && conv.ownerType !== "team") return false;
        if (filter === "agent" && conv.ownerType !== "agent") return false;
        if (q) {
          const matchesName = conv.patientName.toLowerCase().includes(q);
          const matchesPhone = conv.patientPhone.toLowerCase().includes(q);
          if (!matchesName && !matchesPhone) return false;
        }
        return true;
      });

      return jsonResponse({
        data: filtered,
        meta: { total: filtered.length, counts },
      });
    }

    const messagesMatch = url.pathname.match(
      /^\/api\/conversations\/([^/]+)\/messages$/,
    );
    if (messagesMatch && messagesMatch[1] && method === "GET") {
      const conversationId = decodeURIComponent(messagesMatch[1]);
      const conv = state.conversations.find((c) => c.id === conversationId);
      if (!conv) {
        return jsonResponse(
          { error: { code: "NOT_FOUND", message: "Conversa não encontrada." } },
          404,
        );
      }
      return jsonResponse({
        data: {
          conversation: conv,
          messages: state.messagesByConversation[conversationId] ?? [],
        },
        meta: { nextCursor: null, hasMore: false },
      });
    }

    if (messagesMatch && messagesMatch[1] && method === "POST") {
      const conversationId = decodeURIComponent(messagesMatch[1]);
      const body = JSON.parse(String(init?.body ?? "{}")) as {
        clientMessageId: string;
        content: string;
        operatorId: string;
      };

      state.sentRequests.push({
        conversationId,
        clientMessageId: body.clientMessageId,
        content: body.content,
        operatorId: body.operatorId,
      });

      if (state.failNextSendWith503) {
        state.failNextSendWith503 = false;
        return jsonResponse(
          {
            error: {
              code: "SERVICE_UNAVAILABLE",
              message: "Serviço temporariamente indisponível.",
            },
          },
          503,
        );
      }

      const conv = state.conversations.find((c) => c.id === conversationId);
      if (!conv) {
        return jsonResponse(
          { error: { code: "NOT_FOUND", message: "Conversa não encontrada." } },
          404,
        );
      }

      const existing = state.seenClientMessageIds.get(body.clientMessageId);
      if (existing) {
        return jsonResponse({ data: { message: existing, conversation: conv } });
      }

      const operator =
        CLINIC_OPERATORS.find((op) => op.id === body.operatorId) ?? OP_CARLA;
      const createdAt = new Date().toISOString();
      const createdMessage = makeMessage({
        id: `msg-srv-${state.seenClientMessageIds.size + 1}`,
        conversationId,
        clientMessageId: body.clientMessageId,
        senderType: "team",
        senderName: operator.name,
        content: body.content,
        status: "sent",
        createdAt,
      });

      state.seenClientMessageIds.set(body.clientMessageId, createdMessage);
      state.messagesByConversation[conversationId] = [
        ...(state.messagesByConversation[conversationId] ?? []),
        createdMessage,
      ];
      conv.lastMessagePreview = body.content;
      conv.lastMessageAt = createdAt;
      conv.lastMessageSender = "team";

      return jsonResponse({ data: { message: createdMessage, conversation: conv } });
    }

    const assumeMatch = url.pathname.match(
      /^\/api\/conversations\/([^/]+)\/assume$/,
    );
    if (assumeMatch && assumeMatch[1] && method === "POST") {
      const conversationId = decodeURIComponent(assumeMatch[1]);
      const body = JSON.parse(String(init?.body ?? "{}")) as {
        operatorId: string;
      };
      const conv = state.conversations.find((c) => c.id === conversationId);
      if (!conv) {
        return jsonResponse(
          { error: { code: "NOT_FOUND", message: "Conversa não encontrada." } },
          404,
        );
      }

      if (state.assumeConflictWithOperator) {
        conv.ownerType = "team";
        conv.assignedOperator = state.assumeConflictWithOperator;
        return jsonResponse(
          {
            error: {
              code: "CONVERSATION_LOCKED",
              message: `Conversa já assumida por ${state.assumeConflictWithOperator.displayName}.`,
            },
          },
          409,
        );
      }

      const operator =
        CLINIC_OPERATORS.find((op) => op.id === body.operatorId) ?? OP_CARLA;
      conv.ownerType = "team";
      conv.assignedOperator = operator;
      return jsonResponse({ data: conv });
    }

    const releaseMatch = url.pathname.match(
      /^\/api\/conversations\/([^/]+)\/release$/,
    );
    if (releaseMatch && releaseMatch[1] && method === "POST") {
      const conversationId = decodeURIComponent(releaseMatch[1]);
      const conv = state.conversations.find((c) => c.id === conversationId);
      if (!conv) {
        return jsonResponse(
          { error: { code: "NOT_FOUND", message: "Conversa não encontrada." } },
          404,
        );
      }
      conv.ownerType = "agent";
      conv.assignedOperator = null;
      return jsonResponse({ data: conv });
    }

    const readMatch = url.pathname.match(/^\/api\/conversations\/([^/]+)\/read$/);
    if (readMatch && readMatch[1] && method === "POST") {
      const conversationId = decodeURIComponent(readMatch[1]);
      const conv = state.conversations.find((c) => c.id === conversationId);
      if (!conv) {
        return jsonResponse(
          { error: { code: "NOT_FOUND", message: "Conversa não encontrada." } },
          404,
        );
      }
      conv.unreadCount = 0;
      return jsonResponse({ data: conv });
    }

    if (url.pathname === "/api/events/sync" && method === "GET") {
      return jsonResponse({
        data: { events: [], latestSeq: 0, truncated: false },
      });
    }

    return jsonResponse(
      { error: { code: "NOT_FOUND", message: `Rota não mockada: ${url.pathname}` } },
      404,
    );
  });
}

class MockEventSource {
  onopen: ((ev: Event) => unknown) | null = null;
  onerror: ((ev: Event) => unknown) | null = null;
  addEventListener = vi.fn();
  removeEventListener = vi.fn();
  close = vi.fn();

  constructor() {
    queueMicrotask(() => {
      this.onopen?.(new Event("open"));
    });
  }
}

class MockResizeObserver {
  private callback: ResizeObserverCallback;
  constructor(callback: ResizeObserverCallback) {
    this.callback = callback;
  }
  observe = vi.fn((target: Element) => {
    this.callback(
      [
        {
          target,
          contentRect: {
            width: 360,
            height: 600,
            top: 0,
            left: 0,
            bottom: 600,
            right: 360,
            x: 0,
            y: 0,
            toJSON: () => ({}),
          },
          borderBoxSize: [],
          contentBoxSize: [],
          devicePixelContentBoxSize: [],
        } as ResizeObserverEntry,
      ],
      this,
    );
  });
  unobserve = vi.fn();
  disconnect = vi.fn();
}

function renderInbox() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        staleTime: 0,
      },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <TooltipPrimitive.Provider delayDuration={0}>
        <InboxSessionProvider>
          <ToastProvider>
            <InboxShell />
          </ToastProvider>
        </InboxSessionProvider>
      </TooltipPrimitive.Provider>
    </QueryClientProvider>,
  );
}

describe("Inbox de Conversas — Fluxos Críticos", () => {
  const originalGetBoundingClientRect = HTMLElement.prototype.getBoundingClientRect;
  const originalClientHeight = Object.getOwnPropertyDescriptor(
    HTMLElement.prototype,
    "clientHeight",
  );
  const originalOffsetHeight = Object.getOwnPropertyDescriptor(
    HTMLElement.prototype,
    "offsetHeight",
  );

  beforeAll(() => {
    vi.stubGlobal("ResizeObserver", MockResizeObserver);
    vi.stubGlobal("EventSource", MockEventSource);

    Object.defineProperty(HTMLElement.prototype, "clientHeight", {
      configurable: true,
      get: () => 600,
    });
    Object.defineProperty(HTMLElement.prototype, "offsetHeight", {
      configurable: true,
      get: () => 88,
    });
    HTMLElement.prototype.getBoundingClientRect = function () {
      return {
        width: 360,
        height: 88,
        top: 0,
        left: 0,
        bottom: 88,
        right: 360,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      };
    };
  });

  afterAll(() => {
    vi.unstubAllGlobals();
    HTMLElement.prototype.getBoundingClientRect = originalGetBoundingClientRect;
    if (originalClientHeight) {
      Object.defineProperty(
        HTMLElement.prototype,
        "clientHeight",
        originalClientHeight,
      );
    }
    if (originalOffsetHeight) {
      Object.defineProperty(
        HTMLElement.prototype,
        "offsetHeight",
        originalOffsetHeight,
      );
    }
  });

  beforeEach(() => {
    window.sessionStorage.clear();
    writeOfflineQueue([]);
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it("executa o fluxo principal: assumir → enviar com sucesso → falha 503 + tentar novamente idempotente → devolver ao agente", async () => {
    const user = userEvent.setup();
    const state: FakeInboxState = {
      conversations: [
        makeConversation({
          id: "conv-1",
          patientName: "Ana Paula Silva",
          patientPhone: "(79) 90000-1001",
          ownerType: "agent",
        }),
      ],
      messagesByConversation: {
        "conv-1": [
          makeMessage({
            id: "msg-1",
            conversationId: "conv-1",
            senderType: "patient",
            senderName: "Ana Paula Silva",
            content: "Bom dia, quero agendar consulta.",
          }),
        ],
      },
      failNextSendWith503: false,
      assumeConflictWithOperator: null,
      sentRequests: [],
      seenClientMessageIds: new Map(),
    };

    vi.spyOn(globalThis, "fetch").mockImplementation(createFetchMock(state));
    renderInbox();

    const convButton = await screen.findByRole("button", {
      name: /Ana Paula Silva/i,
    });
    await user.click(convButton);

    expect(
      await screen.findByText("Bom dia, quero agendar consulta."),
    ).toBeInTheDocument();

    const panel = screen.getByRole("region", { name: "Painel da conversa" });
    const assumeButton = within(panel).getByRole("button", {
      name: "Assumir conversa",
    });
    await user.click(assumeButton);

    const composerInput = await screen.findByLabelText(
      "Mensagem para Ana Paula Silva",
    );
    expect(composerInput).toBeInTheDocument();

    await user.type(composerInput, "Olá Ana, vamos agendar!");
    await user.click(screen.getByRole("button", { name: "Enviar" }));

    expect(
      await within(panel).findByText("Olá Ana, vamos agendar!"),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(within(panel).getAllByText(/^Enviada · /)).toHaveLength(1);
    });

    state.failNextSendWith503 = true;
    await user.type(composerInput, "Prefere manhã ou tarde?");
    await user.click(screen.getByRole("button", { name: "Enviar" }));

    expect(
      await within(panel).findByText("Falhou ao enviar"),
    ).toBeInTheDocument();
    const retryButton = within(panel).getByRole("button", {
      name: "Tentar novamente",
    });

    await user.click(retryButton);

    await waitFor(() => {
      expect(
        within(panel).queryByText("Falhou ao enviar"),
      ).not.toBeInTheDocument();
    });
    expect(
      within(panel).getAllByText("Prefere manhã ou tarde?"),
    ).toHaveLength(1);

    const [firstRetry, secondRetry] = state.sentRequests.filter(
      (req) => req.content === "Prefere manhã ou tarde?",
    );
    expect(firstRetry).toBeDefined();
    expect(secondRetry).toBeDefined();
    expect(firstRetry?.clientMessageId).toBe(secondRetry?.clientMessageId);

    await user.click(
      screen.getByRole("button", { name: "Devolver ao agente" }),
    );
    const dialog = await screen.findByRole("alertdialog");
    expect(
      within(dialog).getByText("Deseja devolver esta conversa para a Analu?"),
    ).toBeInTheDocument();

    await user.click(
      within(dialog).getByRole("button", { name: "Confirmar devolução" }),
    );

    await waitFor(() => {
      expect(
        screen.getByText(/Analu está atendendo esta conversa/i),
      ).toBeInTheDocument();
    });
  });

  it("exibe conflito 409 e atualiza para somente leitura quando outro atendente já assumiu a conversa", async () => {
    const user = userEvent.setup();
    const state: FakeInboxState = {
      conversations: [
        makeConversation({
          id: "conv-1",
          patientName: "Bruno Costa",
          patientPhone: "(79) 90000-1002",
          ownerType: "agent",
        }),
      ],
      messagesByConversation: {
        "conv-1": [
          makeMessage({
            id: "msg-1",
            conversationId: "conv-1",
            senderType: "patient",
            senderName: "Bruno Costa",
            content: "Preciso remarcar.",
          }),
        ],
      },
      failNextSendWith503: false,
      assumeConflictWithOperator: OP_MARCOS,
      sentRequests: [],
      seenClientMessageIds: new Map(),
    };

    vi.spyOn(globalThis, "fetch").mockImplementation(createFetchMock(state));
    renderInbox();

    await user.click(
      await screen.findByRole("button", { name: /Bruno Costa/i }),
    );
    await screen.findByText("Preciso remarcar.");

    const panel = screen.getByRole("region", { name: "Painel da conversa" });
    const assumeButton = within(panel).getByRole("button", {
      name: "Assumir conversa",
    });
    await user.click(assumeButton);

    const conflictAlert = await within(panel).findByRole("alert");
    expect(conflictAlert).toHaveTextContent(
      `Conversa já assumida por ${OP_MARCOS.displayName}.`,
    );

    await waitFor(() => {
      expect(
        within(panel).getByText(/Somente leitura — em atendimento por/i),
      ).toBeInTheDocument();
      expect(
        within(panel).getByText(OP_MARCOS.displayName),
      ).toBeInTheDocument();
    });
  });

  it("preserva o rascunho individual de cada conversa ao alternar entre elas", async () => {
    const user = userEvent.setup();
    const state: FakeInboxState = {
      conversations: [
        makeConversation({
          id: "conv-1",
          patientName: "Ana Paula Silva",
          ownerType: "team",
          assignedOperator: OP_CARLA,
        }),
        makeConversation({
          id: "conv-2",
          patientName: "Bruno Costa",
          patientPhone: "(79) 90000-1002",
          ownerType: "team",
          assignedOperator: OP_CARLA,
        }),
      ],
      messagesByConversation: {
        "conv-1": [
          makeMessage({
            id: "msg-1",
            conversationId: "conv-1",
            content: "Oi Ana",
          }),
        ],
        "conv-2": [
          makeMessage({
            id: "msg-2",
            conversationId: "conv-2",
            content: "Oi Bruno",
          }),
        ],
      },
      failNextSendWith503: false,
      assumeConflictWithOperator: null,
      sentRequests: [],
      seenClientMessageIds: new Map(),
    };

    vi.spyOn(globalThis, "fetch").mockImplementation(createFetchMock(state));
    renderInbox();

    await user.click(
      await screen.findByRole("button", { name: /Ana Paula Silva/i }),
    );
    const inputAna = await screen.findByLabelText(
      "Mensagem para Ana Paula Silva",
    );
    await user.type(inputAna, "Rascunho para Ana");
    expect(inputAna).toHaveValue("Rascunho para Ana");

    await user.click(screen.getByRole("button", { name: /Bruno Costa/i }));
    const inputBruno = await screen.findByLabelText(
      "Mensagem para Bruno Costa",
    );
    expect(inputBruno).toHaveValue("");
    await user.type(inputBruno, "Rascunho para Bruno");
    expect(inputBruno).toHaveValue("Rascunho para Bruno");

    await user.click(screen.getByRole("button", { name: /Ana Paula Silva/i }));
    expect(
      await screen.findByLabelText("Mensagem para Ana Paula Silva"),
    ).toHaveValue("Rascunho para Ana");

    await user.click(screen.getByRole("button", { name: /Bruno Costa/i }));
    expect(
      await screen.findByLabelText("Mensagem para Bruno Costa"),
    ).toHaveValue("Rascunho para Bruno");
  });

  it("filtra por abas (Todas, Com a equipe, Com o agente) e busca por nome/telefone com empty state e botão limpar", async () => {
    const user = userEvent.setup();
    const state: FakeInboxState = {
      conversations: [
        makeConversation({
          id: "conv-1",
          patientName: "Camila Ferreira",
          patientPhone: "(79) 90000-1003",
          ownerType: "team",
          assignedOperator: OP_CARLA,
        }),
        makeConversation({
          id: "conv-2",
          patientName: "Diego Santos",
          patientPhone: "(79) 90000-1004",
          ownerType: "agent",
        }),
      ],
      messagesByConversation: {
        "conv-1": [],
        "conv-2": [],
      },
      failNextSendWith503: false,
      assumeConflictWithOperator: null,
      sentRequests: [],
      seenClientMessageIds: new Map(),
    };

    vi.spyOn(globalThis, "fetch").mockImplementation(createFetchMock(state));
    renderInbox();

    expect(
      await screen.findByRole("button", { name: /Camila Ferreira/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Diego Santos/i }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: /Com a equipe/i }));
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /Camila Ferreira/i }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: /Diego Santos/i }),
      ).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole("tab", { name: /Com o agente/i }));
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /Diego Santos/i }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: /Camila Ferreira/i }),
      ).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole("tab", { name: /Todas/i }));
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /Camila Ferreira/i }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: /Diego Santos/i }),
      ).toBeInTheDocument();
    });

    const searchInput = screen.getByLabelText(
      "Buscar conversas por nome ou telefone",
    );
    await user.type(searchInput, "90000-1004{Enter}");

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /Diego Santos/i }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: /Camila Ferreira/i }),
      ).not.toBeInTheDocument();
    });

    await user.clear(searchInput);
    await user.type(searchInput, "PacienteInexistente{Enter}");

    expect(
      await screen.findByText(
        'Nenhuma conversa encontrada para "PacienteInexistente"',
      ),
    ).toBeInTheDocument();

    const [firstClearButton] = screen.getAllByRole("button", {
      name: "Limpar busca",
    });
    expect(firstClearButton).toBeDefined();
    if (!firstClearButton) {
      throw new Error("Expected clear search button");
    }
    await user.click(firstClearButton);

    await waitFor(() => {
      expect(searchInput).toHaveValue("");
      expect(
        screen.getByRole("button", { name: /Camila Ferreira/i }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: /Diego Santos/i }),
      ).toBeInTheDocument();
    });
  });

  it("enfileira mensagens em modo offline (queued) e drena em ordem ao reconectar sem duplicação", async () => {
    const user = userEvent.setup();
    const state: FakeInboxState = {
      conversations: [
        makeConversation({
          id: "conv-1",
          patientName: "Elena Ribeiro",
          patientPhone: "(79) 90000-1005",
          ownerType: "team",
          assignedOperator: OP_CARLA,
        }),
      ],
      messagesByConversation: {
        "conv-1": [
          makeMessage({
            id: "msg-1",
            conversationId: "conv-1",
            senderType: "patient",
            senderName: "Elena Ribeiro",
            content: "Oi, estou aguardando.",
          }),
        ],
      },
      failNextSendWith503: false,
      assumeConflictWithOperator: null,
      sentRequests: [],
      seenClientMessageIds: new Map(),
    };

    vi.spyOn(globalThis, "fetch").mockImplementation(createFetchMock(state));
    renderInbox();

    await user.click(
      await screen.findByRole("button", { name: /Elena Ribeiro/i }),
    );
    const composerInput = await screen.findByLabelText(
      "Mensagem para Elena Ribeiro",
    );

    const connectionButton = screen.getByRole("button", {
      name: /Conectado\. Clique para simular queda de conexão/i,
    });
    await user.click(connectionButton);

    expect(
      screen.getByRole("button", {
        name: /Offline — reconectando\. Clique para restaurar conexão/i,
      }),
    ).toBeInTheDocument();

    await user.type(composerInput, "Primeira mensagem offline");
    await user.click(screen.getByRole("button", { name: "Enviar" }));

    await user.type(composerInput, "Segunda mensagem offline");
    await user.click(screen.getByRole("button", { name: "Enviar" }));

    const panel = screen.getByRole("region", { name: "Painel da conversa" });

    expect(
      await within(panel).findByText("Primeira mensagem offline"),
    ).toBeInTheDocument();
    expect(
      await within(panel).findByText("Segunda mensagem offline"),
    ).toBeInTheDocument();
    expect(within(panel).getAllByText("Na fila (offline)")).toHaveLength(2);
    expect(state.sentRequests).toHaveLength(0);

    await user.click(
      screen.getByRole("button", {
        name: /Offline — reconectando\. Clique para restaurar conexão/i,
      }),
    );

    await waitFor(() => {
      expect(
        within(panel).queryByText("Na fila (offline)"),
      ).not.toBeInTheDocument();
      expect(within(panel).getAllByText(/^Enviada · /)).toHaveLength(2);
    });

    expect(state.sentRequests.map((r) => r.content)).toEqual([
      "Primeira mensagem offline",
      "Segunda mensagem offline",
    ]);
    expect(
      within(panel).getAllByText("Primeira mensagem offline"),
    ).toHaveLength(1);
    expect(
      within(panel).getAllByText("Segunda mensagem offline"),
    ).toHaveLength(1);
  });

  it("persiste mensagem que falhou ao trocar de conversa e exibe 'Assuma para reenviar' após devolver ao agente", async () => {
    const user = userEvent.setup();
    const state: FakeInboxState = {
      conversations: [
        makeConversation({
          id: "conv-1",
          patientName: "Ana Paula Silva",
          patientPhone: "(79) 90000-1001",
          ownerType: "team",
          assignedOperator: OP_CARLA,
        }),
        makeConversation({
          id: "conv-2",
          patientName: "Bruno Costa",
          patientPhone: "(79) 90000-1002",
          ownerType: "team",
          assignedOperator: OP_CARLA,
        }),
      ],
      messagesByConversation: {
        "conv-1": [
          makeMessage({
            id: "msg-1",
            conversationId: "conv-1",
            content: "Oi Ana",
          }),
        ],
        "conv-2": [
          makeMessage({
            id: "msg-2",
            conversationId: "conv-2",
            content: "Oi Bruno",
          }),
        ],
      },
      failNextSendWith503: true,
      assumeConflictWithOperator: null,
      sentRequests: [],
      seenClientMessageIds: new Map(),
    };

    vi.spyOn(globalThis, "fetch").mockImplementation(createFetchMock(state));
    renderInbox();

    await user.click(
      await screen.findByRole("button", { name: /Ana Paula Silva/i }),
    );
    const panel = screen.getByRole("region", { name: "Painel da conversa" });

    const composerInput = await screen.findByLabelText(
      "Mensagem para Ana Paula Silva",
    );
    await user.type(composerInput, "Mensagem persistente após falha");
    await user.click(screen.getByRole("button", { name: "Enviar" }));

    expect(
      await within(panel).findByText("Falhou ao enviar"),
    ).toBeInTheDocument();

    // Troca para outra conversa e retorna — a mensagem falhada deve permanecer
    await user.click(
      screen.getByRole("button", { name: /Bruno Costa/i }),
    );
    await screen.findByText("Oi Bruno");

    await user.click(
      screen.getByRole("button", { name: /Ana Paula Silva/i }),
    );
    const reopenedPanel = screen.getByRole("region", {
      name: "Painel da conversa",
    });
    expect(
      await within(reopenedPanel).findByText("Mensagem persistente após falha"),
    ).toBeInTheDocument();
    expect(
      within(reopenedPanel).getByText("Falhou ao enviar"),
    ).toBeInTheDocument();

    // Ao devolver ao agente, o botão "Tentar novamente" dá lugar a "Assuma para reenviar"
    await user.click(
      within(reopenedPanel).getByRole("button", { name: "Devolver ao agente" }),
    );
    const dialog = await screen.findByRole("alertdialog");
    await user.click(
      within(dialog).getByRole("button", { name: "Confirmar devolução" }),
    );

    expect(
      await within(reopenedPanel).findByText("Assuma para reenviar"),
    ).toBeInTheDocument();
    expect(
      within(reopenedPanel).queryByRole("button", { name: "Tentar novamente" }),
    ).not.toBeInTheDocument();
  });

  it("exibe ícone de mensagem e contador laranja no botão voltar mobile quando há outras conversas da equipe não lidas", async () => {
    const user = userEvent.setup();
    const state: FakeInboxState = {
      conversations: [
        makeConversation({
          id: "conv-1",
          patientName: "Ana Paula Silva",
          patientPhone: "(79) 90000-1001",
          ownerType: "team",
          assignedOperator: OP_CARLA,
          unreadCount: 0,
        }),
        makeConversation({
          id: "conv-2",
          patientName: "Bruno Costa",
          patientPhone: "(79) 90000-1002",
          ownerType: "team",
          assignedOperator: OP_CARLA,
          unreadCount: 3,
        }),
      ],
      messagesByConversation: {
        "conv-1": [
          makeMessage({
            id: "msg-1",
            conversationId: "conv-1",
            content: "Oi Ana",
          }),
        ],
        "conv-2": [
          makeMessage({
            id: "msg-2",
            conversationId: "conv-2",
            content: "Oi Bruno",
          }),
        ],
      },
      failNextSendWith503: false,
      assumeConflictWithOperator: null,
      sentRequests: [],
      seenClientMessageIds: new Map(),
    };

    vi.spyOn(globalThis, "fetch").mockImplementation(createFetchMock(state));
    renderInbox();

    await user.click(
      await screen.findByRole("button", { name: /Ana Paula Silva/i }),
    );
    await screen.findByText("Oi Ana");

    const backButton = screen.getByRole("button", {
      name: "Voltar para a lista de conversas",
    });
    expect(backButton).toHaveClass("bg-brand-orange-strong");
    expect(within(backButton).getByText("3")).toBeInTheDocument();
  });
});
