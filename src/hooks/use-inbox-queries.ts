"use client";

import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from "@tanstack/react-query";
import type {
  Conversation,
  ConversationFilter,
  ListConversationsResponse,
  ListMessagesResponse,
  Message,
  Operator,
} from "@/contracts/inbox";
import {
  assumeConversation,
  fetchConversationMessages,
  fetchConversations,
  markConversationAsRead,
  releaseConversation,
  sendConversationMessage,
} from "@/lib/api-client";
import {
  removeFailedMessage,
  upsertFailedMessage,
} from "@/lib/failed-messages";
import { getErrorMessage, isHttpError } from "@/lib/http-error";

export const inboxQueryKeys = {
  all: ["inbox"] as const,
  conversationsRoot: ["inbox", "conversations"] as const,
  conversations: (filter: ConversationFilter, q: string) =>
    ["inbox", "conversations", filter, q] as const,
  messages: (conversationId: string) =>
    ["inbox", "messages", conversationId] as const,
};

type MessagesInfiniteData = InfiniteData<
  ListMessagesResponse,
  string | undefined
>;

function updateConversationInMessagesCache(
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

export function useConversationsQuery(filter: ConversationFilter, q: string) {
  return useQuery({
    queryKey: inboxQueryKeys.conversations(filter, q),
    queryFn: ({ signal }) => fetchConversations({ filter, q, signal }),
    placeholderData: keepPreviousData,
  });
}

export function useConversationMessagesQuery(conversationId: string | null) {
  return useInfiniteQuery({
    queryKey: inboxQueryKeys.messages(conversationId ?? ""),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      fetchConversationMessages({
        conversationId: conversationId ?? "",
        before: pageParam,
        limit: 30,
        signal,
      }),
    getNextPageParam: (lastPage) =>
      lastPage.meta.hasMore
        ? (lastPage.meta.nextCursor ?? undefined)
        : undefined,
    enabled: Boolean(conversationId),
  });
}

export function useMarkAsReadMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (conversationId: string) =>
      markConversationAsRead(conversationId),
    onSuccess: (response) => {
      const updated = response.data;
      queryClient.setQueriesData<ListConversationsResponse>(
        { queryKey: inboxQueryKeys.conversationsRoot },
        (old) => {
          if (!old) return old;
          return {
            ...old,
            data: old.data.map((conv) =>
              conv.id === updated.id ? { ...conv, unreadCount: 0 } : conv,
            ),
          };
        },
      );
      queryClient.setQueryData<MessagesInfiniteData>(
        inboxQueryKeys.messages(updated.id),
        (old) => updateConversationInMessagesCache(old, updated),
      );
    },
  });
}

export function useAssumeConversationMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (params: {
      conversationId: string;
      operator: Operator;
    }) =>
      assumeConversation(params.conversationId, {
        operatorId: params.operator.id,
        operatorName: params.operator.displayName,
      }),
    onSuccess: (response, variables) => {
      queryClient.setQueryData<MessagesInfiniteData>(
        inboxQueryKeys.messages(variables.conversationId),
        (old) => updateConversationInMessagesCache(old, response.data),
      );
      void queryClient.invalidateQueries({
        queryKey: inboxQueryKeys.conversationsRoot,
      });
    },
    onError: (error, variables) => {
      if (isHttpError(error) && error.status === 409) {
        void queryClient.invalidateQueries({
          queryKey: inboxQueryKeys.messages(variables.conversationId),
        });
        void queryClient.invalidateQueries({
          queryKey: inboxQueryKeys.conversationsRoot,
        });
      }
    },
  });
}

export function useReleaseConversationMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (params: {
      conversationId: string;
      operatorId: string;
    }) =>
      releaseConversation(params.conversationId, {
        operatorId: params.operatorId,
      }),
    onSuccess: (response, variables) => {
      queryClient.setQueryData<MessagesInfiniteData>(
        inboxQueryKeys.messages(variables.conversationId),
        (old) => updateConversationInMessagesCache(old, response.data),
      );
      void queryClient.invalidateQueries({
        queryKey: inboxQueryKeys.conversationsRoot,
      });
    },
    onError: (error, variables) => {
      if (isHttpError(error) && error.status === 409) {
        void queryClient.invalidateQueries({
          queryKey: inboxQueryKeys.messages(variables.conversationId),
        });
        void queryClient.invalidateQueries({
          queryKey: inboxQueryKeys.conversationsRoot,
        });
      }
    },
  });
}

export interface SendMessageVariables {
  conversationId: string;
  content: string;
  operator: Operator;
  clientMessageId: string;
  isRetry?: boolean;
}

export interface SendMessageMutationOptions {
  onConflictRestoreDraft?: (
    conversationId: string,
    content: string,
    errorMessage: string,
  ) => void;
  onSendFailed?: (conversationId: string) => void;
}

export function useSendMessageMutation(
  options?: SendMessageMutationOptions,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (variables: SendMessageVariables) =>
      sendConversationMessage(variables.conversationId, {
        clientMessageId: variables.clientMessageId,
        content: variables.content,
        operatorId: variables.operator.id,
      }),
    onMutate: async (variables) => {
      const queryKey = inboxQueryKeys.messages(variables.conversationId);
      await queryClient.cancelQueries({ queryKey });

      const optimisticMessage: Message = {
        id: `optimistic-${variables.clientMessageId}`,
        conversationId: variables.conversationId,
        clientMessageId: variables.clientMessageId,
        senderType: "team",
        senderName: variables.operator.name,
        content: variables.content,
        status: "sending",
        createdAt: new Date().toISOString(),
      };

      queryClient.setQueryData<MessagesInfiniteData>(queryKey, (old) => {
        if (!old || old.pages.length === 0) {
          return old;
        }
        const [latestPage, ...olderPages] = old.pages;
        if (!latestPage) {
          return old;
        }

        const existsInLatest = latestPage.data.messages.some(
          (msg) => msg.clientMessageId === variables.clientMessageId,
        );

        const nextMessages = existsInLatest
          ? latestPage.data.messages.map((msg) =>
              msg.clientMessageId === variables.clientMessageId
                ? { ...msg, status: "sending" as const }
                : msg,
            )
          : [...latestPage.data.messages, optimisticMessage];

        return {
          ...old,
          pages: [
            {
              ...latestPage,
              data: {
                ...latestPage.data,
                messages: nextMessages,
              },
            },
            ...olderPages,
          ],
        };
      });
    },
    onSuccess: (response, variables) => {
      removeFailedMessage(variables.clientMessageId);
      const queryKey = inboxQueryKeys.messages(variables.conversationId);
      const { message: confirmedMessage, conversation: updatedConversation } =
        response.data;

      queryClient.setQueryData<MessagesInfiniteData>(queryKey, (old) => {
        if (!old || old.pages.length === 0) {
          return old;
        }
        const [latestPage, ...olderPages] = old.pages;
        if (!latestPage) {
          return old;
        }

        const hasMatch = latestPage.data.messages.some(
          (msg) =>
            msg.clientMessageId === variables.clientMessageId ||
            msg.id === confirmedMessage.id,
        );

        const nextMessages = hasMatch
          ? latestPage.data.messages.map((msg) =>
              msg.clientMessageId === variables.clientMessageId ||
              msg.id === confirmedMessage.id
                ? confirmedMessage
                : msg,
            )
          : [...latestPage.data.messages, confirmedMessage];

        return {
          ...old,
          pages: [
            {
              ...latestPage,
              data: {
                conversation: updatedConversation,
                messages: nextMessages,
              },
            },
            ...olderPages.map((page) => ({
              ...page,
              data: {
                ...page.data,
                conversation: updatedConversation,
              },
            })),
          ],
        };
      });

      void queryClient.invalidateQueries({
        queryKey: inboxQueryKeys.conversationsRoot,
      });
    },
    onError: (error, variables) => {
      const queryKey = inboxQueryKeys.messages(variables.conversationId);

      if (isHttpError(error) && error.status === 409) {
        removeFailedMessage(variables.clientMessageId);
        queryClient.setQueryData<MessagesInfiniteData>(queryKey, (old) => {
          if (!old || old.pages.length === 0) {
            return old;
          }
          const [latestPage, ...olderPages] = old.pages;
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
                  messages: latestPage.data.messages.filter(
                    (msg) => msg.clientMessageId !== variables.clientMessageId,
                  ),
                },
              },
              ...olderPages,
            ],
          };
        });
        void queryClient.invalidateQueries({ queryKey });
        void queryClient.invalidateQueries({
          queryKey: inboxQueryKeys.conversationsRoot,
        });
        options?.onConflictRestoreDraft?.(
          variables.conversationId,
          variables.content,
          getErrorMessage(error),
        );
        return;
      }

      upsertFailedMessage({
        clientMessageId: variables.clientMessageId,
        conversationId: variables.conversationId,
        content: variables.content,
        operator: variables.operator,
        createdAt: new Date().toISOString(),
      });
      options?.onSendFailed?.(variables.conversationId);

      queryClient.setQueryData<MessagesInfiniteData>(queryKey, (old) => {
        if (!old || old.pages.length === 0) {
          return old;
        }
        const [latestPage, ...olderPages] = old.pages;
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
                messages: latestPage.data.messages.map((msg) =>
                  msg.clientMessageId === variables.clientMessageId
                    ? { ...msg, status: "failed" as const }
                    : msg,
                ),
              },
            },
            ...olderPages,
          ],
        };
      });
    },
  });
}
