import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  InboxSessionProvider,
  useConnectionStatus,
} from "@/components/providers/inbox-session-provider";
import { ToastProvider } from "@/components/ui/toaster";
import {
  CLINIC_OPERATORS,
  type Conversation,
  type ListMessagesResponse,
} from "@/contracts/inbox";
import { inboxQueryKeys } from "@/hooks/use-inbox-queries";
import { useOfflineQueue } from "@/hooks/use-offline-queue";
import * as apiClient from "@/lib/api-client";
import { HttpError } from "@/lib/http-error";

const operator = CLINIC_OPERATORS[0] ?? {
  id: "op-carla",
  name: "Carla",
  role: "Recepção",
  displayName: "Carla — Recepção",
};

function makeTeamConversation(id = "conv-1"): Conversation {
  return {
    id,
    patientName: "Ana Paula Silva",
    patientPhone: "(79) 90000-0001",
    ownerType: "team",
    assignedOperator: operator,
    unreadCount: 0,
    lastMessagePreview: "Olá",
    lastMessageAt: "2026-12-23T12:00:00.000Z",
    lastMessageSender: "patient",
    isAgentTyping: false,
    needsHumanAttention: false,
    handoffReason: null,
  };
}

function createWrapper(queryClient: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <InboxSessionProvider>
          <ToastProvider>{children}</ToastProvider>
        </InboxSessionProvider>
      </QueryClientProvider>
    );
  };
}

describe("useOfflineQueue", () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    window.sessionStorage.clear();
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it("drena mensagens em ordem estrita FIFO sem duplicação mesmo com enqueue concorrente", async () => {
    const conv = makeTeamConversation("conv-1");
    queryClient.setQueryData<{
      pages: ListMessagesResponse[];
      pageParams: Array<string | undefined>;
    }>(inboxQueryKeys.messages("conv-1"), {
      pages: [
        {
          data: { conversation: conv, messages: [] },
          meta: { nextCursor: null, hasMore: false },
        },
      ],
      pageParams: [undefined],
    });

    const sentOrder: string[] = [];
    let releaseFirstRequest!: () => void;
    const firstRequestGate = new Promise<void>((resolve) => {
      releaseFirstRequest = resolve;
    });

    const sendSpy = vi
      .spyOn(apiClient, "sendConversationMessage")
      .mockImplementation(async (conversationId, payload) => {
        sentOrder.push(payload.clientMessageId);
        if (payload.clientMessageId === "cid-1") {
          await firstRequestGate;
        }
        return {
          data: {
            conversation: conv,
            message: {
              id: `srv-${payload.clientMessageId}`,
              conversationId,
              clientMessageId: payload.clientMessageId,
              senderType: "team",
              senderName: operator.name,
              content: payload.content,
              status: "sent",
              createdAt: "2026-12-23T12:01:00.000Z",
            },
          },
        };
      });

    const { result } = renderHook(
      () => ({
        queue: useOfflineQueue(),
        conn: useConnectionStatus(),
      }),
      { wrapper: createWrapper(queryClient) },
    );

    act(() => {
      result.current.conn.setManualOffline(true);
    });

    act(() => {
      result.current.queue.enqueueMessage({
        conversationId: "conv-1",
        content: "Primeira",
        operator,
        clientMessageId: "cid-1",
      });
      result.current.queue.enqueueMessage({
        conversationId: "conv-1",
        content: "Segunda",
        operator,
        clientMessageId: "cid-2",
      });
    });

    expect(result.current.queue.queuedItems).toHaveLength(2);
    expect(sendSpy).not.toHaveBeenCalled();

    act(() => {
      result.current.conn.setManualOffline(false);
    });

    await waitFor(() => {
      expect(sendSpy).toHaveBeenCalledTimes(1);
    });

    // Enfileira uma 3ª mensagem enquanto a 1ª ainda está em voo
    act(() => {
      result.current.queue.enqueueMessage({
        conversationId: "conv-1",
        content: "Terceira",
        operator,
        clientMessageId: "cid-3",
      });
    });

    // Ainda não deve ter disparado a 2ª nem reenviado a 1ª em paralelo
    expect(sendSpy).toHaveBeenCalledTimes(1);

    await act(async () => {
      releaseFirstRequest();
    });

    await waitFor(() => {
      expect(result.current.queue.queuedItems).toHaveLength(0);
    });

    expect(sentOrder).toEqual(["cid-1", "cid-2", "cid-3"]);
    expect(sendSpy).toHaveBeenCalledTimes(3);
  });

  it("preserva ordem FIFO em 503 (pausa após 3 falhas até retry manual) e restaura rascunho em 409", async () => {
    const conv = makeTeamConversation("conv-1");
    queryClient.setQueryData<{
      pages: ListMessagesResponse[];
      pageParams: Array<string | undefined>;
    }>(inboxQueryKeys.messages("conv-1"), {
      pages: [
        {
          data: { conversation: conv, messages: [] },
          meta: { nextCursor: null, hasMore: false },
        },
      ],
      pageParams: [undefined],
    });

    let failCid503 = true;
    const sendOrder: string[] = [];
    vi.spyOn(apiClient, "sendConversationMessage").mockImplementation(
      async (conversationId, payload) => {
        sendOrder.push(payload.clientMessageId);
        if (payload.clientMessageId === "cid-fail-503" && failCid503) {
          throw new HttpError(503, "SERVICE_UNAVAILABLE", "Erro temporário");
        }
        if (payload.clientMessageId === "cid-lock-409") {
          throw new HttpError(409, "CONVERSATION_LOCKED", "Assumida por Marcos");
        }
        return {
          data: {
            conversation: conv,
            message: {
              id: `srv-${payload.clientMessageId}`,
              conversationId,
              clientMessageId: payload.clientMessageId,
              senderType: "team",
              senderName: operator.name,
              content: payload.content,
              status: "sent",
              createdAt: "2026-12-23T12:01:00.000Z",
            },
          },
        };
      },
    );

    const restoredDrafts: Array<{ conversationId: string; text: string }> = [];
    const { result } = renderHook(
      () => ({
        queue: useOfflineQueue(undefined, (conversationId, text) => {
          restoredDrafts.push({ conversationId, text });
        }),
        conn: useConnectionStatus(),
      }),
      { wrapper: createWrapper(queryClient) },
    );

    act(() => {
      result.current.conn.setManualOffline(true);
    });

    act(() => {
      result.current.queue.enqueueMessage({
        conversationId: "conv-1",
        content: "Vai falhar 503",
        operator,
        clientMessageId: "cid-fail-503",
      });
      result.current.queue.enqueueMessage({
        conversationId: "conv-1",
        content: "Vai passar depois",
        operator,
        clientMessageId: "cid-ok",
      });
    });

    act(() => {
      result.current.conn.setManualOffline(false);
    });

    // Após 3 tentativas com 503, o 1º item vira failed e pausa o 2º (não passa na frente)
    await waitFor(
      () => {
        expect(result.current.queue.queuedItems[0]?.status).toBe("failed");
      },
      { timeout: 6000 },
    );
    expect(sendOrder).toEqual([
      "cid-fail-503",
      "cid-fail-503",
      "cid-fail-503",
    ]);

    // Retry manual libera o 1º e drena o 2º em ordem
    failCid503 = false;
    act(() => {
      result.current.queue.retryOfflineMessage("cid-fail-503");
    });

    await waitFor(() => {
      expect(result.current.queue.queuedItems).toHaveLength(0);
    });
    expect(sendOrder).toEqual([
      "cid-fail-503",
      "cid-fail-503",
      "cid-fail-503",
      "cid-fail-503",
      "cid-ok",
    ]);

    // Agora testa 409 restaurando o rascunho de todos os itens da conversa
    act(() => {
      result.current.conn.setManualOffline(true);
    });
    act(() => {
      result.current.queue.enqueueMessage({
        conversationId: "conv-1",
        content: "Vai dar 409",
        operator,
        clientMessageId: "cid-lock-409",
      });
      result.current.queue.enqueueMessage({
        conversationId: "conv-1",
        content: "Devolvida ao rascunho",
        operator,
        clientMessageId: "cid-after-409",
      });
    });
    act(() => {
      result.current.conn.setManualOffline(false);
    });

    await waitFor(() => {
      expect(result.current.queue.queuedItems).toHaveLength(0);
    });
    expect(restoredDrafts).toEqual([
      {
        conversationId: "conv-1",
        text: "Vai dar 409\nDevolvida ao rascunho",
      },
    ]);
  }, 10_000);
});
