"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { useConnectionStatus } from "@/components/providers/inbox-session-provider";
import { useToast } from "@/components/ui/toaster";
import type { Message, Operator } from "@/contracts/inbox";
import { inboxQueryKeys } from "@/hooks/use-inbox-queries";
import { sendConversationMessage } from "@/lib/api-client";
import { removeFailedMessage } from "@/lib/failed-messages";
import { getErrorMessage, isHttpError } from "@/lib/http-error";
import {
  enqueueOfflineMessage,
  getOfflineQueueServerSnapshot,
  getOfflineQueueSnapshot,
  readOfflineQueue,
  removeOfflineMessage,
  removeOfflineMessagesForConversation,
  subscribeOfflineQueue,
  updateOfflineMessage,
  type QueuedOutgoingMessage,
} from "@/lib/offline-queue";
import {
  removeMessageByClientIdFromCache,
  upsertMessageInCache,
} from "@/lib/realtime-cache";

const MAX_RETRY_DELAY_MS = 10_000;

function toQueuedMessage(
  item: QueuedOutgoingMessage,
  status: "queued" | "sending" | "failed" = "queued",
): Message {
  return {
    id: `optimistic-${item.clientMessageId}`,
    conversationId: item.conversationId,
    clientMessageId: item.clientMessageId,
    senderType: "team",
    senderName: item.operator.name,
    content: item.content,
    status,
    createdAt: item.createdAt,
  };
}

export function useOfflineQueue(
  onAnnounce?: (text: string) => void,
  onRestoreDraft?: (conversationId: string, text: string) => void,
) {
  const queryClient = useQueryClient();
  const { isOnline } = useConnectionStatus();
  const { toast } = useToast();

  const queuedItems = useSyncExternalStore(
    subscribeOfflineQueue,
    getOfflineQueueSnapshot,
    getOfflineQueueServerSnapshot,
  );
  const isMountedRef = useRef(false);
  const isDrainingRef = useRef(false);
  const isOnlineRef = useRef(isOnline);
  const onAnnounceRef = useRef(onAnnounce);
  const onRestoreDraftRef = useRef(onRestoreDraft);
  const retryAttemptRef = useRef(0);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    onAnnounceRef.current = onAnnounce;
  }, [onAnnounce]);

  useEffect(() => {
    onRestoreDraftRef.current = onRestoreDraft;
  }, [onRestoreDraft]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    isOnlineRef.current = isOnline;
    if (!isOnline) {
      retryAttemptRef.current = 0;
      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
    }
  }, [isOnline]);

  const getQueuedForConversation = useCallback(
    (conversationId: string): Message[] =>
      queuedItems
        .filter((item) => item.conversationId === conversationId)
        .map((item) => toQueuedMessage(item, item.status ?? "queued")),
    [queuedItems],
  );

  const enqueueMessage = useCallback(
    (params: {
      conversationId: string;
      content: string;
      operator: Operator;
      clientMessageId: string;
    }) => {
      const entry: QueuedOutgoingMessage = {
        clientMessageId: params.clientMessageId,
        conversationId: params.conversationId,
        content: params.content,
        operator: params.operator,
        createdAt: new Date().toISOString(),
      };
      enqueueOfflineMessage(entry);
      upsertMessageInCache(
        queryClient,
        params.conversationId,
        toQueuedMessage(entry, "queued"),
      );
    },
    [queryClient],
  );

  const drainQueue = useCallback(async () => {
    if (isDrainingRef.current || !isOnlineRef.current || !isMountedRef.current) {
      return;
    }

    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }

    isDrainingRef.current = true;

    try {
      while (isMountedRef.current && isOnlineRef.current) {
        const [item] = readOfflineQueue();
        if (!item || item.status === "failed") {
          break;
        }

        upsertMessageInCache(
          queryClient,
          item.conversationId,
          toQueuedMessage(item, "sending"),
        );

        try {
          const response = await sendConversationMessage(item.conversationId, {
            clientMessageId: item.clientMessageId,
            content: item.content,
            operatorId: item.operator.id,
          });

          retryAttemptRef.current = 0;
          removeOfflineMessage(item.clientMessageId);
          removeFailedMessage(item.clientMessageId);
          upsertMessageInCache(
            queryClient,
            item.conversationId,
            response.data.message,
            response.data.conversation,
          );
          void queryClient.invalidateQueries({
            queryKey: inboxQueryKeys.conversationsRoot,
          });
        } catch (error) {
          if (isHttpError(error) && error.status === 409) {
            retryAttemptRef.current = 0;
            const removedItems = readOfflineQueue().filter(
              (entry) => entry.conversationId === item.conversationId,
            );
            if (removedItems.length > 0) {
              onRestoreDraftRef.current?.(
                item.conversationId,
                removedItems.map((entry) => entry.content).join("\n"),
              );
            }
            for (const removed of removedItems) {
              removeFailedMessage(removed.clientMessageId);
              removeMessageByClientIdFromCache(
                queryClient,
                item.conversationId,
                removed.clientMessageId,
              );
            }
            removeOfflineMessagesForConversation(item.conversationId);

            void queryClient.invalidateQueries({
              queryKey: inboxQueryKeys.messages(item.conversationId),
            });
            void queryClient.invalidateQueries({
              queryKey: inboxQueryKeys.conversationsRoot,
            });

            const message = getErrorMessage(error);
            toast({
              title: "Envio bloqueado ao reconectar",
              description: `${message} Texto devolvido ao rascunho.`,
              variant: "error",
            });
            onAnnounceRef.current?.(message);
            continue;
          }

          if (isHttpError(error) && error.status === 0) {
            upsertMessageInCache(
              queryClient,
              item.conversationId,
              toQueuedMessage(item, "queued"),
            );

            if (isMountedRef.current && isOnlineRef.current) {
              const attempt = retryAttemptRef.current;
              retryAttemptRef.current = Math.min(attempt + 1, 5);
              const delay = Math.min(1000 * 2 ** attempt, MAX_RETRY_DELAY_MS);
              retryTimerRef.current = setTimeout(() => {
                void drainQueue();
              }, delay);
            }
            break;
          }

          const nextAttempts = (item.attempts ?? 0) + 1;
          if (isHttpError(error) && error.status >= 500 && nextAttempts < 3) {
            updateOfflineMessage(item.clientMessageId, {
              status: "queued",
              attempts: nextAttempts,
            });
            upsertMessageInCache(
              queryClient,
              item.conversationId,
              toQueuedMessage(item, "queued"),
            );

            if (isMountedRef.current && isOnlineRef.current) {
              const delay = Math.min(
                1000 * 2 ** (nextAttempts - 1),
                MAX_RETRY_DELAY_MS,
              );
              retryTimerRef.current = setTimeout(() => {
                void drainQueue();
              }, delay);
            }
            break;
          }

          retryAttemptRef.current = 0;
          updateOfflineMessage(item.clientMessageId, {
            status: "failed",
            attempts: nextAttempts,
          });
          upsertMessageInCache(
            queryClient,
            item.conversationId,
            toQueuedMessage(item, "failed"),
          );
          toast({
            title: "Falha ao enviar mensagem da fila",
            description:
              "A fila foi pausada para preservar a ordem. Tente novamente no balão.",
            variant: "error",
          });
          onAnnounceRef.current?.(
            "Uma mensagem da fila falhou após 3 tentativas. Tente novamente no balão.",
          );
          break;
        }
      }
    } finally {
      isDrainingRef.current = false;
    }
  }, [queryClient, toast]);

  const retryOfflineMessage = useCallback(
    (clientMessageId: string) => {
      updateOfflineMessage(clientMessageId, { status: "queued", attempts: 0 });
      if (isOnlineRef.current && !isDrainingRef.current) {
        void drainQueue();
      }
    },
    [drainQueue],
  );

  useEffect(() => {
    const hasPendingQueue = queuedItems.some(
      (entry) => entry.status !== "failed",
    );
    if (!isOnline || !hasPendingQueue || isDrainingRef.current) {
      return;
    }
    void drainQueue();
  }, [drainQueue, isOnline, queuedItems]);

  return {
    queuedItems,
    getQueuedForConversation,
    enqueueMessage,
    retryOfflineMessage,
  };
}
