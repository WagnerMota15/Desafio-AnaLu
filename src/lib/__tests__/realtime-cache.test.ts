import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it } from "vitest";
import type {
  Conversation,
  ListConversationsResponse,
  ListMessagesResponse,
  Message,
  SseEvent,
} from "@/contracts/inbox";
import { inboxQueryKeys } from "@/hooks/use-inbox-queries";
import {
  applyAgentTypingToCache,
  applyConversationUpdatedToCache,
  applyMessageNewToCache,
  upsertMessageInCache,
} from "@/lib/realtime-cache";

function makeConversation(
  overrides: Partial<Conversation> = {},
): Conversation {
  return {
    id: "conv-1",
    patientName: "Ana Paula Silva",
    patientPhone: "(79) 90000-0001",
    ownerType: "agent",
    assignedOperator: null,
    unreadCount: 0,
    lastMessagePreview: "Olá",
    lastMessageAt: "2026-12-23T12:00:00.000Z",
    lastMessageSender: "patient",
    isAgentTyping: false,
    needsHumanAttention: false,
    handoffReason: null,
    ...overrides,
  };
}

function makeMessage(overrides: Partial<Message> = {}): Message {
  return {
    id: "msg-1",
    conversationId: "conv-1",
    clientMessageId: null,
    senderType: "patient",
    senderName: "Ana Paula Silva",
    content: "Oi, tudo bem?",
    status: "sent",
    createdAt: "2026-12-23T12:00:00.000Z",
    ...overrides,
  };
}

describe("realtime-cache", () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient();
  });

  it("faz bump para o topo e mantém unreadCount quando a conversa está fechada", () => {
    const conv1 = makeConversation({
      id: "conv-1",
      lastMessageAt: "2026-12-23T10:00:00.000Z",
      unreadCount: 0,
    });
    const conv2 = makeConversation({
      id: "conv-2",
      patientName: "Bruno Costa",
      lastMessageAt: "2026-12-23T11:00:00.000Z",
      unreadCount: 0,
    });

    queryClient.setQueryData<ListConversationsResponse>(
      inboxQueryKeys.conversations("all", ""),
      {
        data: [conv2, conv1],
        meta: { total: 2, counts: { all: 2, team: 0, agent: 2 } },
      },
    );

    const event: Extract<SseEvent, { type: "message:new" }> = {
      eventSeq: 10,
      type: "message:new",
      timestamp: "2026-12-23T12:05:00.000Z",
      payload: {
        conversation: {
          ...conv1,
          unreadCount: 1,
          lastMessageAt: "2026-12-23T12:05:00.000Z",
          lastMessagePreview: "Nova pergunta",
        },
        message: makeMessage({
          id: "msg-new",
          conversationId: "conv-1",
          content: "Nova pergunta",
          createdAt: "2026-12-23T12:05:00.000Z",
        }),
      },
    };

    applyMessageNewToCache(queryClient, event, {
      selectedConversationId: "conv-2",
      isSelectedAtBottom: true,
    });

    const cached = queryClient.getQueryData<ListConversationsResponse>(
      inboxQueryKeys.conversations("all", ""),
    );
    expect(cached?.data.map((c) => c.id)).toEqual(["conv-1", "conv-2"]);
    expect(cached?.data[0]?.unreadCount).toBe(1);
  });

  it("zera unreadCount quando a conversa está aberta no fundo", () => {
    const conv1 = makeConversation({ id: "conv-1", unreadCount: 0 });
    queryClient.setQueryData<ListConversationsResponse>(
      inboxQueryKeys.conversations("all", ""),
      {
        data: [conv1],
        meta: { total: 1, counts: { all: 1, team: 0, agent: 1 } },
      },
    );

    const event: Extract<SseEvent, { type: "message:new" }> = {
      eventSeq: 11,
      type: "message:new",
      timestamp: "2026-12-23T12:05:00.000Z",
      payload: {
        conversation: { ...conv1, unreadCount: 1 },
        message: makeMessage({ id: "msg-2" }),
      },
    };

    applyMessageNewToCache(queryClient, event, {
      selectedConversationId: "conv-1",
      isSelectedAtBottom: true,
    });

    const cached = queryClient.getQueryData<ListConversationsResponse>(
      inboxQueryKeys.conversations("all", ""),
    );
    expect(cached?.data[0]?.unreadCount).toBe(0);
  });

  it("preserva unreadCount quando a conversa aberta NÃO está no fundo", () => {
    const conv1 = makeConversation({ id: "conv-1", unreadCount: 0 });
    queryClient.setQueryData<ListConversationsResponse>(
      inboxQueryKeys.conversations("all", ""),
      {
        data: [conv1],
        meta: { total: 1, counts: { all: 1, team: 0, agent: 1 } },
      },
    );

    const event: Extract<SseEvent, { type: "message:new" }> = {
      eventSeq: 12,
      type: "message:new",
      timestamp: "2026-12-23T12:05:00.000Z",
      payload: {
        conversation: { ...conv1, unreadCount: 2 },
        message: makeMessage({ id: "msg-3" }),
      },
    };

    applyMessageNewToCache(queryClient, event, {
      selectedConversationId: "conv-1",
      isSelectedAtBottom: false,
    });

    const cached = queryClient.getQueryData<ListConversationsResponse>(
      inboxQueryKeys.conversations("all", ""),
    );
    expect(cached?.data[0]?.unreadCount).toBe(2);
  });

  it("deduplica mensagem por id e por clientMessageId no cache de mensagens", () => {
    const conv1 = makeConversation({ id: "conv-1" });
    queryClient.setQueryData<{
      pages: ListMessagesResponse[];
      pageParams: Array<string | undefined>;
    }>(inboxQueryKeys.messages("conv-1"), {
      pages: [
        {
          data: {
            conversation: conv1,
            messages: [
              makeMessage({
                id: "optimistic-cid-1",
                clientMessageId: "cid-1",
                senderType: "team",
                status: "sending",
              }),
            ],
          },
          meta: { nextCursor: null, hasMore: false },
        },
      ],
      pageParams: [undefined],
    });

    upsertMessageInCache(
      queryClient,
      "conv-1",
      makeMessage({
        id: "server-msg-1",
        clientMessageId: "cid-1",
        senderType: "team",
        status: "sent",
      }),
    );

    upsertMessageInCache(
      queryClient,
      "conv-1",
      makeMessage({
        id: "server-msg-1",
        clientMessageId: "cid-1",
        senderType: "team",
        status: "sent",
      }),
    );

    const cached = queryClient.getQueryData<{
      pages: ListMessagesResponse[];
    }>(inboxQueryKeys.messages("conv-1"));
    expect(cached?.pages[0]?.data.messages).toHaveLength(1);
    expect(cached?.pages[0]?.data.messages[0]?.id).toBe("server-msg-1");
    expect(cached?.pages[0]?.data.messages[0]?.status).toBe("sent");
  });

  it("atualiza isAgentTyping e move conversa entre abas em conversation:updated", () => {
    const conv1 = makeConversation({ id: "conv-1", ownerType: "agent" });

    queryClient.setQueryData<ListConversationsResponse>(
      inboxQueryKeys.conversations("agent", ""),
      {
        data: [conv1],
        meta: { total: 1, counts: { all: 1, team: 0, agent: 1 } },
      },
    );
    queryClient.setQueryData<ListConversationsResponse>(
      inboxQueryKeys.conversations("team", ""),
      {
        data: [],
        meta: { total: 0, counts: { all: 1, team: 0, agent: 1 } },
      },
    );

    applyAgentTypingToCache(queryClient, {
      eventSeq: 13,
      type: "agent:typing",
      timestamp: "2026-12-23T12:06:00.000Z",
      payload: { conversationId: "conv-1", isTyping: true },
    });

    expect(
      queryClient.getQueryData<ListConversationsResponse>(
        inboxQueryKeys.conversations("agent", ""),
      )?.data[0]?.isAgentTyping,
    ).toBe(true);

    applyConversationUpdatedToCache(queryClient, {
      eventSeq: 14,
      type: "conversation:updated",
      timestamp: "2026-12-23T12:07:00.000Z",
      payload: {
        conversation: {
          ...conv1,
          ownerType: "team",
          assignedOperator: {
            id: "op-carla",
            name: "Carla",
            role: "Recepção",
            displayName: "Carla — Recepção",
          },
          isAgentTyping: false,
        },
      },
    });

    const agentList = queryClient.getQueryData<ListConversationsResponse>(
      inboxQueryKeys.conversations("agent", ""),
    );
    const teamList = queryClient.getQueryData<ListConversationsResponse>(
      inboxQueryKeys.conversations("team", ""),
    );

    expect(agentList?.data).toHaveLength(0);
    expect(teamList?.data).toHaveLength(1);
    expect(teamList?.meta.counts).toEqual({ all: 1, team: 1, agent: 0 });
  });

  it("não infla counts.all quando chega SSE de conversa fora do filtro/busca ativo", () => {
    const convVisible = makeConversation({
      id: "conv-1",
      patientName: "Ana Paula Silva",
      ownerType: "team",
    });
    const convOutside = makeConversation({
      id: "conv-99",
      patientName: "Carlos Eduardo",
      ownerType: "agent",
    });

    queryClient.setQueryData<ListConversationsResponse>(
      inboxQueryKeys.conversations("team", ""),
      {
        data: [convVisible],
        meta: { total: 1, counts: { all: 500, team: 1, agent: 499 } },
      },
    );

    queryClient.setQueryData<ListConversationsResponse>(
      inboxQueryKeys.conversations("all", "Ana"),
      {
        data: [convVisible],
        meta: { total: 1, counts: { all: 500, team: 1, agent: 499 } },
      },
    );

    const event: Extract<SseEvent, { type: "message:new" }> = {
      eventSeq: 20,
      type: "message:new",
      timestamp: "2026-12-23T12:10:00.000Z",
      payload: {
        conversation: { ...convOutside, unreadCount: 1 },
        message: makeMessage({
          id: "msg-out",
          conversationId: "conv-99",
          senderName: "Carlos Eduardo",
        }),
      },
    };

    applyMessageNewToCache(queryClient, event, {
      selectedConversationId: null,
      isSelectedAtBottom: true,
    });

    const teamCached = queryClient.getQueryData<ListConversationsResponse>(
      inboxQueryKeys.conversations("team", ""),
    );
    const searchCached = queryClient.getQueryData<ListConversationsResponse>(
      inboxQueryKeys.conversations("all", "Ana"),
    );

    expect(teamCached?.meta.counts).toEqual({ all: 500, team: 1, agent: 499 });
    expect(searchCached?.meta.counts).toEqual({ all: 500, team: 1, agent: 499 });
  });

  it("não gera contagem dupla quando a query all já está atualizada e a aba filtrada está stale", () => {
    const convAgent = makeConversation({ id: "conv-1", ownerType: "agent" });
    const convTeam = {
      ...convAgent,
      ownerType: "team" as const,
      assignedOperator: {
        id: "op-carla",
        name: "Carla",
        role: "Recepção",
        displayName: "Carla — Recepção",
      },
    };

    // Simula query "all" já refetched após assume (counts já atualizados)
    queryClient.setQueryData<ListConversationsResponse>(
      inboxQueryKeys.conversations("all", ""),
      {
        data: [convTeam],
        meta: { total: 1, counts: { all: 1, team: 1, agent: 0 } },
      },
    );

    // Simula query "agent" ainda stale antes do evento SSE
    queryClient.setQueryData<ListConversationsResponse>(
      inboxQueryKeys.conversations("agent", ""),
      {
        data: [convAgent],
        meta: { total: 1, counts: { all: 1, team: 0, agent: 1 } },
      },
    );

    applyConversationUpdatedToCache(queryClient, {
      eventSeq: 21,
      type: "conversation:updated",
      timestamp: "2026-12-23T12:12:00.000Z",
      payload: { conversation: convTeam },
    });

    const allList = queryClient.getQueryData<ListConversationsResponse>(
      inboxQueryKeys.conversations("all", ""),
    );
    const agentList = queryClient.getQueryData<ListConversationsResponse>(
      inboxQueryKeys.conversations("agent", ""),
    );

    expect(allList?.meta.counts).toEqual({ all: 1, team: 1, agent: 0 });
    expect(agentList?.data).toHaveLength(0);
    expect(agentList?.meta.counts).toEqual({ all: 1, team: 1, agent: 0 });
  });
});
