"use client";

import { Message01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { ClinicHeader } from "@/components/domain/clinic-header";
import { ConversationList } from "@/components/domain/conversation-list";
import { ConversationPanel } from "@/components/domain/conversation-panel";
import { useConnectionStatus } from "@/components/providers/inbox-session-provider";
import { useToast } from "@/components/ui/toaster";
import type {
  ConversationFilter,
  ListConversationsResponse,
} from "@/contracts/inbox";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import {
  inboxQueryKeys,
  useConversationsQuery,
  useMarkAsReadMutation,
  useSendMessageMutation,
  type SendMessageVariables,
} from "@/hooks/use-inbox-queries";
import { useInboxRealtime } from "@/hooks/use-inbox-realtime";
import { useOfflineQueue } from "@/hooks/use-offline-queue";

export function InboxShell() {
  const [filter, setFilter] = useState<ConversationFilter>("all");
  const [searchText, setSearchText] = useState("");
  const [debouncedQuery, setImmediateQuery] = useDebouncedValue(searchText, 400);
  const [selectedConversationId, setSelectedConversationId] = useState<
    string | null
  >(null);
  const [draftsByConversationId, setDraftsByConversationId] = useState<
    Record<string, string>
  >({});
  const [unseenIncomingCount, setUnseenIncomingCount] = useState(0);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");

  const isSelectedAtBottomRef = useRef(true);
  const focusListItemFnRef = useRef<((id: string) => void) | null>(null);
  const announceRafRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (announceRafRef.current !== null) {
        cancelAnimationFrame(announceRafRef.current);
      }
    };
  }, []);

  const announce = useCallback((text: string) => {
    if (announceRafRef.current !== null) {
      cancelAnimationFrame(announceRafRef.current);
    }
    setLiveAnnouncement("");
    announceRafRef.current = requestAnimationFrame(() => {
      announceRafRef.current = null;
      setLiveAnnouncement(text);
    });
  }, []);

  const { toast } = useToast();
  const { setSseConnected } = useConnectionStatus();
  const queryClient = useQueryClient();
  const activeQuery = debouncedQuery.trim();
  const conversationsQuery = useConversationsQuery(filter, activeQuery);
  const { mutate: markAsRead } = useMarkAsReadMutation();

  const restoreDraft = useCallback((conversationId: string, text: string) => {
    if (!text.trim()) {
      return;
    }
    setDraftsByConversationId((prev) => {
      const existing = prev[conversationId] ?? "";
      return {
        ...prev,
        [conversationId]: existing.trim() ? `${existing}\n${text}` : text,
      };
    });
  }, []);

  const sendMessageMutation = useSendMessageMutation({
    onConflictRestoreDraft: (conversationId, content, errorMessage) => {
      restoreDraft(conversationId, content);
      toast({
        title: "Envio bloqueado",
        description: `${errorMessage} Texto devolvido ao rascunho.`,
        variant: "error",
      });
      announce(errorMessage);
    },
    onSendFailed: () => {
      toast({
        title: "Falha ao enviar mensagem",
        description: "Você pode tentar novamente direto no balão.",
        variant: "error",
      });
      announce("Falha ao enviar mensagem. Tente novamente no balão.");
    },
  });

  const handleSendMessage = useCallback(
    (
      variables: SendMessageVariables,
      callbacks?: {
        onSuccess?: () => void;
        onError?: (error: Error) => void;
      },
    ) => {
      sendMessageMutation.mutate(variables, callbacks);
    },
    [sendMessageMutation],
  );

  const { getQueuedForConversation, enqueueMessage, retryOfflineMessage } =
    useOfflineQueue(announce, restoreDraft);

  const handleUnseenIncoming = useCallback(() => {
    setUnseenIncomingCount((prev) => prev + 1);
  }, []);

  useInboxRealtime({
    selectedConversationId,
    isSelectedAtBottomRef,
    onUnseenIncoming: handleUnseenIncoming,
    onAnnounce: announce,
    onConnectionChange: setSseConnected,
  });

  const conversations = conversationsQuery.data?.data ?? [];
  const counts = conversationsQuery.data?.meta.counts ?? {
    all: 0,
    team: 0,
    agent: 0,
  };

  const selectedConversation =
    conversations.find((c) => c.id === selectedConversationId) ?? null;

  const allCachedConversations =
    queryClient.getQueryData<ListConversationsResponse>(
      inboxQueryKeys.conversations("all", ""),
    )?.data ?? conversations;
  const otherTeamUnreadCount = allCachedConversations.reduce((acc, conv) => {
    if (
      conv.ownerType === "team" &&
      conv.id !== selectedConversationId &&
      conv.unreadCount > 0
    ) {
      return acc + conv.unreadCount;
    }
    return acc;
  }, 0);

  function handleSelectConversation(conversationId: string) {
    setSelectedConversationId(conversationId);
    setUnseenIncomingCount(0);
    isSelectedAtBottomRef.current = true;
    const target = conversations.find((c) => c.id === conversationId);
    if (target && target.unreadCount > 0) {
      markAsRead(conversationId);
    }
  }

  function handleBackToList() {
    const previousId = selectedConversationId;
    setSelectedConversationId(null);
    setUnseenIncomingCount(0);
    if (previousId) {
      requestAnimationFrame(() => {
        focusListItemFnRef.current?.(previousId);
      });
    }
  }

  function handleEscapeToList() {
    if (selectedConversationId) {
      focusListItemFnRef.current?.(selectedConversationId);
    }
  }

  const handleAtBottomChange = useCallback((atBottom: boolean) => {
    isSelectedAtBottomRef.current = atBottom;
  }, []);

  const handleClearUnseenIncoming = useCallback(() => {
    setUnseenIncomingCount(0);
    if (selectedConversationId) {
      markAsRead(selectedConversationId);
    }
  }, [markAsRead, selectedConversationId]);

  const registerFocusItem = useCallback((fn: (id: string) => void) => {
    focusListItemFnRef.current = fn;
  }, []);

  function handleDraftChange(conversationId: string, nextDraft: string) {
    setDraftsByConversationId((prev) => ({
      ...prev,
      [conversationId]: nextDraft,
    }));
  }

  function handleSearchSubmit() {
    setImmediateQuery(searchText);
  }

  function handleSearchClear() {
    setSearchText("");
    setImmediateQuery("");
  }

  return (
    <div className="flex min-h-dvh flex-col bg-brand-bg">
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="sr-only"
      >
        {liveAnnouncement}
      </div>

      <div className={selectedConversationId ? "hidden md:block" : "block"}>
        <ClinicHeader />
      </div>

      <main
        className={`flex overflow-hidden ${
          selectedConversationId
            ? "h-dvh md:h-[calc(100dvh-3.5rem)]"
            : "h-[calc(100dvh-3.5rem)]"
        }`}
      >
        <ConversationList
          conversations={conversations}
          counts={counts}
          filter={filter}
          onFilterChange={setFilter}
          searchText={searchText}
          activeQuery={activeQuery}
          onSearchChange={setSearchText}
          onSearchSubmit={handleSearchSubmit}
          onSearchClear={handleSearchClear}
          selectedConversationId={selectedConversationId}
          onSelectConversation={handleSelectConversation}
          isLoading={conversationsQuery.isLoading}
          isFetching={conversationsQuery.isFetching}
          error={conversationsQuery.error}
          onRetry={() => {
            void conversationsQuery.refetch();
          }}
          className={selectedConversationId ? "hidden md:flex" : "flex"}
          registerFocusItem={registerFocusItem}
        />

        {selectedConversationId ? (
          <div className="flex min-w-0 flex-1">
            <ConversationPanel
              key={selectedConversationId}
              conversationId={selectedConversationId}
              summaryConversation={selectedConversation}
              draft={draftsByConversationId[selectedConversationId] ?? ""}
              onDraftChange={(nextDraft) =>
                handleDraftChange(selectedConversationId, nextDraft)
              }
              onBackToList={handleBackToList}
              onEscapeToList={handleEscapeToList}
              onAtBottomChange={handleAtBottomChange}
              unseenIncomingCount={unseenIncomingCount}
              onClearUnseenIncoming={handleClearUnseenIncoming}
              queuedMessages={getQueuedForConversation(selectedConversationId)}
              onEnqueueOfflineMessage={enqueueMessage}
              onRetryOfflineMessage={retryOfflineMessage}
              onSendMessage={handleSendMessage}
              isSendingMessage={sendMessageMutation.isPending}
              otherTeamUnreadCount={otherTeamUnreadCount}
              onAnnounce={announce}
            />
          </div>
        ) : (
          <section
            aria-label="Painel da conversa"
            className="hidden min-w-0 flex-1 flex-col items-center justify-center bg-brand-bg p-6 md:flex"
          >
            <div className="max-w-sm text-center">
              <div className="mx-auto flex size-12 items-center justify-center rounded-lg border border-brand-line bg-brand-surface text-brand-orange">
                <HugeiconsIcon
                  icon={Message01Icon}
                  size={22}
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </div>
              <h2 className="mt-4 text-base font-semibold text-brand-dark">
                Nenhuma conversa selecionada
              </h2>
              <p className="mt-1.5 text-sm text-brand-ink-2">
                Selecione uma conversa à esquerda para acompanhar o atendimento
                da Analu ou assumir o diálogo com o paciente.
              </p>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
