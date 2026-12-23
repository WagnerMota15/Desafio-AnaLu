import type { InfiniteData, QueryClient } from "@tanstack/react-query";
import type {
  Conversation,
  ConversationFilter,
  ListConversationsResponse,
  ListMessagesResponse,
  Message,
  SseEvent,
} from "@/contracts/inbox";
import { inboxQueryKeys } from "@/hooks/use-inbox-queries";

type MessagesInfiniteData = InfiniteData<
  ListMessagesResponse,
  string | undefined
>;

export interface ApplyMessageNewOptions {
  selectedConversationId: string | null;
  isSelectedAtBottom: boolean;
}

function matchesConversationFilterAndQuery(
  conversation: Conversation,
  filter: ConversationFilter,
  q: string,
): boolean {
  if (filter === "team" && conversation.ownerType !== "team") {
    return false;
  }
  if (filter === "agent" && conversation.ownerType !== "agent") {
    return false;
  }

  const trimmed = q.trim().toLowerCase();
  if (!trimmed) {
    return true;
  }

  if (conversation.patientName.toLowerCase().includes(trimmed)) {
    return true;
  }

  const qDigits = trimmed.replace(/\D/g, "");
  if (qDigits.length > 0) {
    const phoneDigits = conversation.patientPhone.replace(/\D/g, "");
    return phoneDigits.includes(qDigits);
  }

  return false;
}

function sortConversationsByLastMessageDesc(
  conversations: Conversation[],
): Conversation[] {
  return [...conversations].sort(
    (a, b) => Date.parse(b.lastMessageAt) - Date.parse(a.lastMessageAt),
  );
}

function isSameMessage(a: Message, b: Message): boolean {
  if (a.id === b.id) {
    return true;
  }
  return Boolean(
    a.clientMessageId &&
      b.clientMessageId &&
      a.clientMessageId === b.clientMessageId,
  );
}

function updateMessagesConversationMeta(
  old: MessagesInfiniteData | undefined,
  updatedConversation: Conversation,
): MessagesInfiniteData | undefined {
  if (!old) {
    return old;
  }
  return {
    ...old,
    pages: old.pages.map((page) => ({
      ...page,
      data: {
        ...page.data,
        conversation: updatedConversation,
      },
    })),
  };
}

function parseConversationsQueryKey(queryKey: readonly unknown[]): {
  filter: ConversationFilter;
  q: string;
} {
  const rawFilter = queryKey[2];
  const filter: ConversationFilter =
    rawFilter === "all" || rawFilter === "team" || rawFilter === "agent"
      ? rawFilter
      : "all";
  const q = typeof queryKey[3] === "string" ? queryKey[3] : "";
  return { filter, q };
}

function updateConversationsListCache(
  queryClient: QueryClient,
  updatedConversation: Conversation,
  shouldSort: boolean,
): void {
  const queries = queryClient.getQueriesData<ListConversationsResponse>({
    queryKey: inboxQueryKeys.conversationsRoot,
  });

  let prevOwnerInAnyNonSearchQuery: Conversation["ownerType"] | undefined;
  for (const [queryKey, old] of queries) {
    const { q: qVal } = parseConversationsQueryKey(queryKey);
    if (qVal.trim()) {
      continue;
    }
    const match = old?.data.find((c) => c.id === updatedConversation.id);
    if (match) {
      prevOwnerInAnyNonSearchQuery = match.ownerType;
      break;
    }
  }

  for (const [queryKey, old] of queries) {
    if (!old) {
      continue;
    }

    const { filter, q } = parseConversationsQueryKey(queryKey);

    const prevConvInQuery = old.data.find(
      (c) => c.id === updatedConversation.id,
    );
    const nextCounts = { ...old.meta.counts };

    if (prevConvInQuery) {
      if (prevConvInQuery.ownerType !== updatedConversation.ownerType) {
        nextCounts[prevConvInQuery.ownerType] = Math.max(
          0,
          nextCounts[prevConvInQuery.ownerType] - 1,
        );
        nextCounts[updatedConversation.ownerType] += 1;
      }
    } else if (filter === "all" && !q.trim()) {
      nextCounts.all += 1;
      nextCounts[updatedConversation.ownerType] += 1;
    } else if (
      filter !== "all" &&
      !q.trim() &&
      updatedConversation.ownerType === filter &&
      prevOwnerInAnyNonSearchQuery &&
      prevOwnerInAnyNonSearchQuery !== updatedConversation.ownerType
    ) {
      nextCounts[prevOwnerInAnyNonSearchQuery] = Math.max(
        0,
        nextCounts[prevOwnerInAnyNonSearchQuery] - 1,
      );
      nextCounts[updatedConversation.ownerType] += 1;
    }

    const withoutTarget = old.data.filter(
      (c) => c.id !== updatedConversation.id,
    );
    const shouldInclude = matchesConversationFilterAndQuery(
      updatedConversation,
      filter,
      q,
    );

    const nextList = shouldInclude
      ? shouldSort
        ? sortConversationsByLastMessageDesc([
            updatedConversation,
            ...withoutTarget,
          ])
        : old.data.some((c) => c.id === updatedConversation.id)
          ? old.data.map((c) =>
              c.id === updatedConversation.id ? updatedConversation : c,
            )
          : sortConversationsByLastMessageDesc([
              updatedConversation,
              ...withoutTarget,
            ])
      : withoutTarget;

    queryClient.setQueryData<ListConversationsResponse>(queryKey, {
      data: nextList,
      meta: {
        total: nextList.length,
        counts: nextCounts,
      },
    });
  }
}

export function upsertMessageInCache(
  queryClient: QueryClient,
  conversationId: string,
  message: Message,
  updatedConversation?: Conversation,
): void {
  queryClient.setQueryData<MessagesInfiniteData>(
    inboxQueryKeys.messages(conversationId),
    (old) => {
      if (!old || old.pages.length === 0) {
        return old;
      }

      let found = false;
      const updatedPages = old.pages.map((page) => {
        const hasMatch = page.data.messages.some((msg) =>
          isSameMessage(msg, message),
        );
        if (hasMatch) {
          found = true;
        }
        return {
          ...page,
          data: {
            conversation: updatedConversation ?? page.data.conversation,
            messages: hasMatch
              ? page.data.messages.map((msg) =>
                  isSameMessage(msg, message) ? message : msg,
                )
              : page.data.messages,
          },
        };
      });

      if (found) {
        return {
          ...old,
          pages: updatedPages,
        };
      }

      const [latestPage, ...olderPages] = updatedPages;
      if (!latestPage) {
        return old;
      }

      return {
        ...old,
        pages: [
          {
            ...latestPage,
            data: {
              ...latestPage.data,
              messages: [...latestPage.data.messages, message],
            },
          },
          ...olderPages,
        ],
      };
    },
  );
}

export function removeMessageByClientIdFromCache(
  queryClient: QueryClient,
  conversationId: string,
  clientMessageId: string,
): void {
  queryClient.setQueryData<MessagesInfiniteData>(
    inboxQueryKeys.messages(conversationId),
    (old) => {
      if (!old || old.pages.length === 0) {
        return old;
      }
      return {
        ...old,
        pages: old.pages.map((page) => ({
          ...page,
          data: {
            ...page.data,
            messages: page.data.messages.filter(
              (msg) => msg.clientMessageId !== clientMessageId,
            ),
          },
        })),
      };
    },
  );
}

export function applyMessageNewToCache(
  queryClient: QueryClient,
  event: Extract<SseEvent, { type: "message:new" }>,
  options: ApplyMessageNewOptions,
): void {
  const isOpenAtBottom =
    options.selectedConversationId === event.payload.conversation.id &&
    options.isSelectedAtBottom;

  const effectiveConversation: Conversation = isOpenAtBottom
    ? { ...event.payload.conversation, unreadCount: 0 }
    : event.payload.conversation;

  updateConversationsListCache(queryClient, effectiveConversation, true);
  upsertMessageInCache(
    queryClient,
    effectiveConversation.id,
    event.payload.message,
    effectiveConversation,
  );
}

export function applyAgentTypingToCache(
  queryClient: QueryClient,
  event: Extract<SseEvent, { type: "agent:typing" }>,
): void {
  const { conversationId, isTyping } = event.payload;

  queryClient.setQueriesData<ListConversationsResponse>(
    { queryKey: inboxQueryKeys.conversationsRoot },
    (old) => {
      if (!old) {
        return old;
      }
      return {
        ...old,
        data: old.data.map((conv) =>
          conv.id === conversationId
            ? { ...conv, isAgentTyping: isTyping }
            : conv,
        ),
      };
    },
  );

  queryClient.setQueryData<MessagesInfiniteData>(
    inboxQueryKeys.messages(conversationId),
    (old) => {
      if (!old || old.pages.length === 0) {
        return old;
      }
      const firstPage = old.pages[0];
      if (!firstPage) {
        return old;
      }
      return updateMessagesConversationMeta(old, {
        ...firstPage.data.conversation,
        isAgentTyping: isTyping,
      });
    },
  );
}

export function applyConversationUpdatedToCache(
  queryClient: QueryClient,
  event: Extract<SseEvent, { type: "conversation:updated" }>,
): void {
  const updated = event.payload.conversation;
  updateConversationsListCache(queryClient, updated, false);
  queryClient.setQueryData<MessagesInfiniteData>(
    inboxQueryKeys.messages(updated.id),
    (old) => updateMessagesConversationMeta(old, updated),
  );
}
