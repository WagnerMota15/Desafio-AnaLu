"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, type RefObject } from "react";
import { useConnectionStatus } from "@/components/providers/inbox-session-provider";
import { sseEventSchema, type SseEvent } from "@/contracts/inbox";
import { inboxQueryKeys } from "@/hooks/use-inbox-queries";
import { markConversationAsRead, syncEvents } from "@/lib/api-client";
import {
  applyAgentTypingToCache,
  applyConversationUpdatedToCache,
  applyMessageNewToCache,
} from "@/lib/realtime-cache";

interface UseInboxRealtimeOptions {
  selectedConversationId: string | null;
  isSelectedAtBottomRef: RefObject<boolean>;
  onUnseenIncoming?: () => void;
  onAnnounce?: (text: string) => void;
  onConnectionChange?: (connected: boolean) => void;
}

const MAX_RECONNECT_DELAY_MS = 10_000;

export function useInboxRealtime({
  selectedConversationId,
  isSelectedAtBottomRef,
  onUnseenIncoming,
  onAnnounce,
  onConnectionChange,
}: UseInboxRealtimeOptions) {
  const queryClient = useQueryClient();
  const { isTransportOnline } = useConnectionStatus();

  const lastEventSeqRef = useRef<number>(0);
  const wasDisconnectedRef = useRef<boolean>(false);
  const hasAnnouncedOfflineRef = useRef<boolean>(false);
  const reconnectAttemptRef = useRef<number>(0);

  const selectedConversationIdRef = useRef(selectedConversationId);
  const onUnseenIncomingRef = useRef(onUnseenIncoming);
  const onAnnounceRef = useRef(onAnnounce);
  const onConnectionChangeRef = useRef(onConnectionChange);

  useEffect(() => {
    selectedConversationIdRef.current = selectedConversationId;
  }, [selectedConversationId]);

  useEffect(() => {
    onUnseenIncomingRef.current = onUnseenIncoming;
  }, [onUnseenIncoming]);

  useEffect(() => {
    onAnnounceRef.current = onAnnounce;
  }, [onAnnounce]);

  useEffect(() => {
    onConnectionChangeRef.current = onConnectionChange;
  }, [onConnectionChange]);

  useEffect(() => {
    function handleVisibilityChange() {
      if (
        document.visibilityState === "visible" &&
        selectedConversationIdRef.current &&
        isSelectedAtBottomRef.current
      ) {
        void markConversationAsRead(selectedConversationIdRef.current).catch(
          () => {},
        );
      }
    }
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [isSelectedAtBottomRef]);

  useEffect(() => {
    if (!isTransportOnline) {
      wasDisconnectedRef.current = true;
      onConnectionChangeRef.current?.(false);
      if (!hasAnnouncedOfflineRef.current) {
        hasAnnouncedOfflineRef.current = true;
        onAnnounceRef.current?.(
          "Conexão perdida. Novas mensagens serão sincronizadas ao reconectar.",
        );
      }
      return;
    }

    hasAnnouncedOfflineRef.current = false;
    let disposed = false;
    let eventSource: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    const syncAbortController = new AbortController();

    function processEvent(event: SseEvent) {
      if (event.eventSeq <= lastEventSeqRef.current) {
        return;
      }
      lastEventSeqRef.current = event.eventSeq;

      if (event.type === "message:new") {
        const currentSelected = selectedConversationIdRef.current;
        const isSelected = currentSelected === event.payload.conversation.id;
        const isAtBottom = Boolean(isSelectedAtBottomRef.current);

        applyMessageNewToCache(queryClient, event, {
          selectedConversationId: currentSelected,
          isSelectedAtBottom: isAtBottom,
        });

        if (event.payload.message.senderType !== "team") {
          const isTabVisible =
            typeof document === "undefined" ||
            document.visibilityState === "visible";

          if (isSelected) {
            if (isAtBottom && isTabVisible) {
              void markConversationAsRead(event.payload.conversation.id).catch(
                () => {},
              );
            } else if (!isAtBottom) {
              onUnseenIncomingRef.current?.();
            }

            const senderLabel =
              event.payload.message.senderType === "patient"
                ? event.payload.conversation.patientName
                : event.payload.message.senderName;
            onAnnounceRef.current?.(
              `Nova mensagem de ${senderLabel}: ${event.payload.message.content}`,
            );
          }
        }
        return;
      }

      if (event.type === "agent:typing") {
        applyAgentTypingToCache(queryClient, event);
        return;
      }

      if (event.type === "conversation:updated") {
        applyConversationUpdatedToCache(queryClient, event);
      }
    }

    function handleRawSseMessage(rawEvent: MessageEvent<string>) {
      try {
        const parsedJson: unknown = JSON.parse(rawEvent.data);
        const parsed = sseEventSchema.safeParse(parsedJson);
        if (parsed.success) {
          processEvent(parsed.data);
        }
      } catch {
        // Ignora frames malformados
      }
    }

    function connectEventSource() {
      if (disposed) {
        return;
      }
      const es = new EventSource(
        `/api/events?lastEventId=${lastEventSeqRef.current}`,
      );
      eventSource = es;

      es.onopen = () => {
        reconnectAttemptRef.current = 0;
        onConnectionChangeRef.current?.(true);
        if (wasDisconnectedRef.current) {
          wasDisconnectedRef.current = false;
          onAnnounceRef.current?.("Conexão restaurada.");
        }
      };

      es.addEventListener("message:new", handleRawSseMessage);
      es.addEventListener("agent:typing", handleRawSseMessage);
      es.addEventListener("conversation:updated", handleRawSseMessage);

      es.onerror = () => {
        if (disposed) {
          return;
        }
        es.close();
        eventSource = null;
        wasDisconnectedRef.current = true;
        onConnectionChangeRef.current?.(false);

        const attempt = reconnectAttemptRef.current;
        reconnectAttemptRef.current = Math.min(attempt + 1, 5);
        const delay = Math.min(1000 * 2 ** attempt, MAX_RECONNECT_DELAY_MS);

        reconnectTimer = setTimeout(() => {
          void runCatchUpAndConnect();
        }, delay);
      };
    }

    async function runCatchUpAndConnect() {
      if (disposed) {
        return;
      }

      if (wasDisconnectedRef.current || lastEventSeqRef.current > 0) {
        try {
          const response = await syncEvents(
            lastEventSeqRef.current,
            syncAbortController.signal,
          );
          if (disposed) {
            return;
          }

          const serverRestarted =
            response.data.latestSeq < lastEventSeqRef.current;

          if (response.data.truncated || serverRestarted) {
            lastEventSeqRef.current = response.data.latestSeq;
            void queryClient.invalidateQueries({
              queryKey: inboxQueryKeys.conversationsRoot,
            });
            if (selectedConversationIdRef.current) {
              void queryClient.invalidateQueries({
                queryKey: inboxQueryKeys.messages(
                  selectedConversationIdRef.current,
                ),
              });
            }
          } else {
            for (const ev of response.data.events) {
              processEvent(ev);
            }
          }

          if (wasDisconnectedRef.current) {
            wasDisconnectedRef.current = false;
            onAnnounceRef.current?.("Conexão restaurada.");
          }
        } catch {
          // O fallback de reconexão do EventSource tentará novamente
        }
      }

      connectEventSource();
    }

    void runCatchUpAndConnect();

    return () => {
      disposed = true;
      syncAbortController.abort();
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
      }
      if (eventSource) {
        eventSource.close();
      }
    };
  }, [isTransportOnline, isSelectedAtBottomRef, queryClient]);
}
