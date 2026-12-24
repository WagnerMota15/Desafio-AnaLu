"use client";

import {
  Alert02Icon,
  ArrowLeft01Icon,
  Cancel01Icon,
  Message01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import * as AlertDialogPrimitive from "@radix-ui/react-alert-dialog";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
} from "react";
import { ChatComposer } from "@/components/domain/chat-composer";
import { MessageBubble } from "@/components/domain/message-bubble";
import {
  useConnectionStatus,
  useOperator,
} from "@/components/providers/inbox-session-provider";
import { Spinner } from "@/components/ui/spinner";
import { useToast } from "@/components/ui/toaster";
import type { Conversation, Message, Operator } from "@/contracts/inbox";
import {
  useAssumeConversationMutation,
  useConversationMessagesQuery,
  useReleaseConversationMutation,
  type SendMessageVariables,
} from "@/hooks/use-inbox-queries";
import { formatDayDivider } from "@/lib/date-format";
import {
  getFailedMessagesServerSnapshot,
  getFailedMessagesSnapshot,
  removeFailedMessage,
  subscribeFailedMessages,
} from "@/lib/failed-messages";
import { getErrorMessage, isHttpError } from "@/lib/http-error";

interface ConversationPanelProps {
  conversationId: string;
  summaryConversation: Conversation | null;
  draft: string;
  onDraftChange: (nextDraft: string) => void;
  onBackToList?: () => void;
  onEscapeToList?: () => void;
  onAtBottomChange?: (atBottom: boolean) => void;
  unseenIncomingCount: number;
  onClearUnseenIncoming: () => void;
  queuedMessages: Message[];
  onEnqueueOfflineMessage: (params: {
    conversationId: string;
    content: string;
    operator: Operator;
    clientMessageId: string;
  }) => void;
  onRetryOfflineMessage: (clientMessageId: string) => void;
  onSendMessage: (
    variables: SendMessageVariables,
    callbacks?: {
      onSuccess?: () => void;
      onError?: (error: Error) => void;
    },
  ) => void;
  isSendingMessage: boolean;
  otherTeamUnreadCount?: number;
  onAnnounce: (text: string) => void;
}

function getLocalDayKey(isoDate: string): string {
  const date = new Date(isoDate);
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

function createClientMessageId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function MessagesSkeleton() {
  return (
    <div
      aria-label="Carregando histórico da conversa"
      className="flex flex-col gap-3 p-5"
    >
      <div className="h-14 w-64 animate-pulse rounded-[10px] bg-brand-bg-3" />
      <div className="ml-auto h-16 w-72 animate-pulse rounded-[10px] bg-brand-bg-3" />
      <div className="h-14 w-56 animate-pulse rounded-[10px] bg-brand-bg-3" />
      <div className="ml-auto h-14 w-64 animate-pulse rounded-[10px] bg-brand-bg-3" />
    </div>
  );
}

export function ConversationPanel({
  conversationId,
  summaryConversation,
  draft,
  onDraftChange,
  onBackToList,
  onEscapeToList,
  onAtBottomChange,
  unseenIncomingCount,
  onClearUnseenIncoming,
  queuedMessages,
  onEnqueueOfflineMessage,
  onRetryOfflineMessage,
  onSendMessage,
  isSendingMessage,
  otherTeamUnreadCount = 0,
  onAnnounce,
}: ConversationPanelProps) {
  const { operator } = useOperator();
  const { isOnline, toggleSimulatedOffline } = useConnectionStatus();
  const { toast } = useToast();
  const [conflictBanner, setConflictBanner] = useState<string | null>(null);
  const [releaseDialogOpen, setReleaseDialogOpen] = useState(false);

  const messagesQuery = useConversationMessagesQuery(conversationId);
  const assumeMutation = useAssumeConversationMutation();
  const releaseMutation = useReleaseConversationMutation();
  const allFailedMessages = useSyncExternalStore(
    subscribeFailedMessages,
    getFailedMessagesSnapshot,
    getFailedMessagesServerSnapshot,
  );

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const backButtonRef = useRef<HTMLButtonElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const assumeButtonRef = useRef<HTMLButtonElement>(null);
  const composerInputRef = useRef<HTMLTextAreaElement>(null);

  const hasScrolledInitialRef = useRef(false);
  const isNearBottomRef = useRef(true);
  const shouldForceScrollBottomRef = useRef(false);
  const shouldFocusAssumeAfterReleaseRef = useRef(false);
  const lastMessageIdRef = useRef<string | null>(null);
  const wasAgentTypingRef = useRef(false);
  const prependAnchorRef = useRef<{
    anchorMessageId: string;
    anchorOffsetTop: number;
  } | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined" && window.innerWidth < 768) {
      const target = backButtonRef.current ?? headingRef.current;
      target?.focus({ preventScroll: true });
    }
  }, []);

  const pages = messagesQuery.data?.pages;
  const activeConversation =
    pages?.[0]?.data.conversation ?? summaryConversation;

  const messages = useMemo(() => {
    const serverMessages =
      pages && pages.length > 0
        ? [...pages].reverse().flatMap((page) => page.data.messages)
        : ([] as Message[]);

    const failedForConversation: Message[] = allFailedMessages
      .filter((item) => item.conversationId === conversationId)
      .map((item) => ({
        id: `failed-${item.clientMessageId}`,
        conversationId: item.conversationId,
        clientMessageId: item.clientMessageId,
        senderType: "team" as const,
        senderName: item.operator.name,
        content: item.content,
        status: "failed" as const,
        createdAt: item.createdAt,
      }));

    const mergedExtras = [...queuedMessages, ...failedForConversation];
    if (mergedExtras.length === 0) {
      return serverMessages;
    }

    const existingClientIds = new Set(
      serverMessages
        .map((m) => m.clientMessageId)
        .filter((id): id is string => Boolean(id)),
    );
    const seenExtraClientIds = new Set<string>();
    const missingExtras = mergedExtras.filter((extra) => {
      if (!extra.clientMessageId) {
        return true;
      }
      if (
        existingClientIds.has(extra.clientMessageId) ||
        seenExtraClientIds.has(extra.clientMessageId)
      ) {
        return false;
      }
      seenExtraClientIds.add(extra.clientMessageId);
      return true;
    });

    return missingExtras.length > 0
      ? [...serverMessages, ...missingExtras]
      : serverMessages;
  }, [allFailedMessages, conversationId, pages, queuedMessages]);

  const triggerLoadOlderMessages = useCallback(() => {
    const el = scrollContainerRef.current;
    const firstMsg = messages[0];
    if (
      !el ||
      !firstMsg ||
      !messagesQuery.hasNextPage ||
      messagesQuery.isFetchingNextPage
    ) {
      return;
    }

    const anchorEl = el.querySelector<HTMLElement>(
      `[data-message-id="${CSS.escape(firstMsg.id)}"]`,
    );
    if (anchorEl) {
      prependAnchorRef.current = {
        anchorMessageId: firstMsg.id,
        anchorOffsetTop:
          anchorEl.getBoundingClientRect().top - el.getBoundingClientRect().top,
      };
    } else {
      prependAnchorRef.current = null;
    }

    void messagesQuery.fetchNextPage().catch(() => {
      prependAnchorRef.current = null;
    });
  }, [messages, messagesQuery]);

  useLayoutEffect(() => {
    const el = scrollContainerRef.current;
    if (!el || messages.length === 0) {
      return;
    }

    if (!hasScrolledInitialRef.current) {
      el.scrollTop = el.scrollHeight;
      hasScrolledInitialRef.current = true;
      isNearBottomRef.current = true;
      onAtBottomChange?.(true);
      lastMessageIdRef.current = messages[messages.length - 1]?.id ?? null;
      wasAgentTypingRef.current = Boolean(activeConversation?.isAgentTyping);
      return;
    }

    if (prependAnchorRef.current) {
      if (messages[0]?.id !== prependAnchorRef.current.anchorMessageId) {
        const anchorEl = el.querySelector<HTMLElement>(
          `[data-message-id="${CSS.escape(prependAnchorRef.current.anchorMessageId)}"]`,
        );
        if (anchorEl) {
          const nextOffsetTop =
            anchorEl.getBoundingClientRect().top -
            el.getBoundingClientRect().top;
          el.scrollTop +=
            nextOffsetTop - prependAnchorRef.current.anchorOffsetTop;
        }
        prependAnchorRef.current = null;
      } else if (!messagesQuery.isFetchingNextPage) {
        prependAnchorRef.current = null;
      }
    }

    const currentLastMsg = messages[messages.length - 1];
    const currentLastId = currentLastMsg?.id ?? null;
    const isNewTail =
      currentLastId !== null && currentLastId !== lastMessageIdRef.current;
    const typingJustStarted =
      Boolean(activeConversation?.isAgentTyping) && !wasAgentTypingRef.current;

    if (shouldForceScrollBottomRef.current) {
      el.scrollTop = el.scrollHeight;
      shouldForceScrollBottomRef.current = false;
      isNearBottomRef.current = true;
      onAtBottomChange?.(true);
    } else if ((isNewTail || typingJustStarted) && isNearBottomRef.current) {
      el.scrollTop = el.scrollHeight;
    }

    lastMessageIdRef.current = currentLastId;
    wasAgentTypingRef.current = Boolean(activeConversation?.isAgentTyping);
  }, [
    messages,
    activeConversation?.isAgentTyping,
    messagesQuery.isFetchingNextPage,
    onAtBottomChange,
  ]);

  function handleScroll() {
    const el = scrollContainerRef.current;
    if (!el) {
      return;
    }

    const isNearBottom = el.scrollHeight - el.scrollTop - el.clientHeight <= 80;
    isNearBottomRef.current = isNearBottom;
    onAtBottomChange?.(isNearBottom);

    if (isNearBottom && unseenIncomingCount > 0) {
      onClearUnseenIncoming();
    }

    if (
      hasScrolledInitialRef.current &&
      el.scrollTop <= 120 &&
      messagesQuery.hasNextPage &&
      !messagesQuery.isFetchingNextPage
    ) {
      triggerLoadOlderMessages();
    }
  }

  function jumpToBottom() {
    const el = scrollContainerRef.current;
    if (!el) {
      return;
    }
    el.scrollTop = el.scrollHeight;
    isNearBottomRef.current = true;
    onAtBottomChange?.(true);
    onClearUnseenIncoming();
  }

  function handleAssume() {
    if (!isOnline) {
      return;
    }
    setConflictBanner(null);
    assumeMutation.mutate(
      { conversationId, operator },
      {
        onSuccess: () => {
          toast({
            title: "Conversa assumida",
            description: `Você agora responde como ${operator.displayName}.`,
            variant: "success",
          });
          onAnnounce(
            `Conversa assumida por ${operator.displayName}. Campo de mensagem liberado.`,
          );
          requestAnimationFrame(() => {
            composerInputRef.current?.focus();
          });
        },
        onError: (error) => {
          const message = getErrorMessage(error);
          if (isHttpError(error) && error.status === 409) {
            setConflictBanner(message);
          }
          toast({
            title: "Não foi possível assumir",
            description: message,
            variant: "error",
          });
          onAnnounce(message);
        },
      },
    );
  }

  function handleConfirmRelease() {
    if (!isOnline) {
      return;
    }
    setConflictBanner(null);
    releaseMutation.mutate(
      { conversationId, operatorId: operator.id },
      {
        onSuccess: () => {
          shouldFocusAssumeAfterReleaseRef.current = true;
          setReleaseDialogOpen(false);
          toast({
            title: "Conversa devolvida para a Analu",
            description: "O agente de IA voltou a responder este paciente.",
            variant: "default",
          });
          onAnnounce("Conversa devolvida para a Analu.");
        },
        onError: (error) => {
          shouldFocusAssumeAfterReleaseRef.current = false;
          setReleaseDialogOpen(false);
          const message = getErrorMessage(error);
          if (isHttpError(error) && error.status === 409) {
            setConflictBanner(message);
          }
          toast({
            title: "Não foi possível devolver",
            description: message,
            variant: "error",
          });
          onAnnounce(message);
        },
      },
    );
  }

  function handleSend(content: string) {
    onDraftChange("");
    const clientMessageId = createClientMessageId();
    shouldForceScrollBottomRef.current = true;

    if (!isOnline) {
      onEnqueueOfflineMessage({
        conversationId,
        content,
        operator,
        clientMessageId,
      });
      onAnnounce("Mensagem na fila — aguardando conexão.");
      return;
    }

    onSendMessage(
      {
        conversationId,
        content,
        operator,
        clientMessageId,
      },
      {
        onSuccess: () => {
          onAnnounce("Mensagem enviada.");
        },
        onError: (error) => {
          if (isHttpError(error) && error.status === 409) {
            setConflictBanner(getErrorMessage(error));
          }
        },
      },
    );
  }

  function handleRetryMessage(message: Message) {
    if (!message.clientMessageId) {
      return;
    }
    const isOfflineQueueItem = queuedMessages.some(
      (q) => q.clientMessageId === message.clientMessageId,
    );
    if (isOfflineQueueItem) {
      onRetryOfflineMessage(message.clientMessageId);
      onAnnounce("Reenviando mensagem da fila...");
      return;
    }
    if (!isOnline) {
      removeFailedMessage(message.clientMessageId);
      onEnqueueOfflineMessage({
        conversationId,
        content: message.content,
        operator,
        clientMessageId: message.clientMessageId,
      });
      onAnnounce("Mensagem recolocada na fila offline.");
      return;
    }

    onSendMessage(
      {
        conversationId,
        content: message.content,
        operator,
        clientMessageId: message.clientMessageId,
        isRetry: true,
      },
      {
        onSuccess: () => {
          onAnnounce("Mensagem reenviada com sucesso.");
        },
        onError: (error) => {
          if (isHttpError(error) && error.status === 409) {
            setConflictBanner(getErrorMessage(error));
          }
        },
      },
    );
  }

  function handlePanelKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key !== "Escape" || releaseDialogOpen) {
      return;
    }
    event.preventDefault();
    if (typeof window !== "undefined" && window.innerWidth < 768) {
      onBackToList?.();
    } else {
      onEscapeToList?.();
    }
  }

  const isOwnedByCurrentOperator =
    activeConversation?.ownerType === "team" &&
    activeConversation.assignedOperator?.id === operator.id;

  const ownershipStatusText = activeConversation
    ? activeConversation.ownerType === "team" &&
      activeConversation.assignedOperator
      ? `Assumida por ${activeConversation.assignedOperator.displayName}`
      : "Com o agente Analu"
    : "";

  const mobileOwnershipStatusText = activeConversation
    ? activeConversation.ownerType === "team" &&
      activeConversation.assignedOperator
      ? `Com ${activeConversation.assignedOperator.name}`
      : "Com Analu"
    : "";

  return (
    <section
      aria-label="Painel da conversa"
      onKeyDown={handlePanelKeyDown}
      className="relative flex min-w-0 flex-1 flex-col bg-brand-bg"
    >
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-brand-line bg-brand-surface px-3 py-2.5 sm:gap-3 sm:px-5 sm:py-3">
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
          {onBackToList ? (
            <button
              ref={backButtonRef}
              type="button"
              onClick={onBackToList}
              aria-label="Voltar para a lista de conversas"
              title={
                otherTeamUnreadCount > 0
                  ? `${otherTeamUnreadCount} mensagens não lidas em outras conversas da equipe`
                  : undefined
              }
              className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange md:hidden ${
                otherTeamUnreadCount > 0
                  ? "bg-brand-orange-strong text-white hover:opacity-95"
                  : "text-brand-dark hover:bg-brand-bg-3"
              }`}
            >
              {otherTeamUnreadCount > 0 ? (
                <span className="relative inline-flex items-center justify-center">
                  <HugeiconsIcon
                    icon={Message01Icon}
                    size={26}
                    strokeWidth={1.65}
                    aria-hidden="true"
                  />
                  <span className="absolute inset-0 flex items-center justify-center pb-[1px] font-mono text-[9px] leading-none font-bold tabular-nums">
                    {otherTeamUnreadCount > 99 ? "99+" : otherTeamUnreadCount}
                  </span>
                </span>
              ) : (
                <HugeiconsIcon
                  icon={ArrowLeft01Icon}
                  size={20}
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              )}
            </button>
          ) : null}

          <div className="min-w-0">
            <h2
              ref={headingRef}
              tabIndex={-1}
              className="truncate text-base font-semibold text-brand-dark focus:outline-none"
            >
              {activeConversation?.patientName ?? "Carregando..."}
            </h2>
            {activeConversation ? (
              <p className="mt-0.5 truncate font-mono text-xs tabular-nums text-brand-ink-3">
                <span className="sm:hidden">{mobileOwnershipStatusText}</span>
                <span className="hidden sm:inline">
                  {activeConversation.patientPhone} · {ownershipStatusText}
                </span>
              </p>
            ) : null}
          </div>
        </div>

        {activeConversation ? (
          <div className="flex shrink-0 items-center gap-2">
            {activeConversation.ownerType === "agent" ? (
              <button
                ref={assumeButtonRef}
                type="button"
                onClick={handleAssume}
                disabled={assumeMutation.isPending || !isOnline}
                aria-busy={assumeMutation.isPending}
                title={
                  isOnline
                    ? undefined
                    : "Reconecte-se para assumir esta conversa"
                }
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-brand-orange-strong px-3 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange sm:min-h-9 sm:px-3.5"
              >
                {assumeMutation.isPending ? <Spinner size={14} /> : null}
                <span>
                  {assumeMutation.isPending
                    ? "Assumindo..."
                    : "Assumir conversa"}
                </span>
              </button>
            ) : isOwnedByCurrentOperator ? (
              <AlertDialogPrimitive.Root
                open={releaseDialogOpen}
                onOpenChange={setReleaseDialogOpen}
              >
                <AlertDialogPrimitive.Trigger asChild>
                  <button
                    type="button"
                    disabled={!isOnline}
                    title={
                      isOnline
                        ? undefined
                        : "Reconecte-se para devolver esta conversa"
                    }
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-brand-line bg-brand-bg px-3 py-2 text-xs font-medium text-brand-dark transition-colors hover:bg-brand-bg-3 disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange sm:min-h-9 sm:px-3.5"
                  >
                    Devolver ao agente
                  </button>
                </AlertDialogPrimitive.Trigger>
                <AlertDialogPrimitive.Portal>
                  <AlertDialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/40" />
                  <AlertDialogPrimitive.Content
                    onCloseAutoFocus={(event) => {
                      if (shouldFocusAssumeAfterReleaseRef.current) {
                        event.preventDefault();
                        shouldFocusAssumeAfterReleaseRef.current = false;
                        assumeButtonRef.current?.focus();
                      }
                    }}
                    className="fixed top-1/2 left-1/2 z-50 w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-lg border border-brand-line bg-brand-surface p-5 shadow-xl focus:outline-none"
                  >
                    <AlertDialogPrimitive.Title className="text-base font-semibold text-brand-dark">
                      Deseja devolver esta conversa para a Analu?
                    </AlertDialogPrimitive.Title>
                    <AlertDialogPrimitive.Description className="mt-2 text-sm text-brand-ink-2">
                      O agente de IA voltará a responder{" "}
                      <strong className="font-medium text-brand-dark">
                        {activeConversation.patientName}
                      </strong>{" "}
                      automaticamente e o campo de envio será bloqueado até que
                      alguém assuma novamente.
                    </AlertDialogPrimitive.Description>
                    <div className="mt-5 flex justify-end gap-2.5">
                      <AlertDialogPrimitive.Cancel asChild>
                        <button
                          type="button"
                          className="inline-flex min-h-9 items-center rounded-lg border border-brand-line bg-brand-surface px-3.5 py-2 text-xs font-medium text-brand-dark transition-colors hover:bg-brand-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange"
                        >
                          Cancelar
                        </button>
                      </AlertDialogPrimitive.Cancel>
                      <AlertDialogPrimitive.Action asChild>
                        <button
                          type="button"
                          onClick={(event) => {
                            event.preventDefault();
                            handleConfirmRelease();
                          }}
                          disabled={releaseMutation.isPending || !isOnline}
                          aria-busy={releaseMutation.isPending}
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-brand-team-bubble px-3.5 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange"
                        >
                          {releaseMutation.isPending ? (
                            <Spinner size={14} />
                          ) : null}
                          <span>Confirmar devolução</span>
                        </button>
                      </AlertDialogPrimitive.Action>
                    </div>
                  </AlertDialogPrimitive.Content>
                </AlertDialogPrimitive.Portal>
              </AlertDialogPrimitive.Root>
            ) : null}
          </div>
        ) : null}
      </header>

      {!isOnline ? (
        <div
          role="status"
          className="flex shrink-0 items-center justify-between gap-2 border-b border-brand-error-line bg-brand-error-tint px-4 py-1.5 text-xs font-medium text-brand-error-ink md:hidden"
        >
          <span>Offline — reconectando...</span>
          <button
            type="button"
            onClick={toggleSimulatedOffline}
            className="inline-flex min-h-11 items-center rounded-lg border border-brand-error-line bg-brand-surface px-3 py-1.5 text-xs font-semibold text-brand-error-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange sm:min-h-8"
          >
            Reconectar
          </button>
        </div>
      ) : null}

      {activeConversation?.needsHumanAttention &&
      activeConversation.ownerType === "agent" ? (
        <div
          role="status"
          className="mx-4 mt-3 flex items-center gap-2 rounded-lg border border-brand-error-line bg-brand-error-tint px-3.5 py-2 text-xs font-medium text-brand-error-ink sm:mx-5"
        >
          <HugeiconsIcon
            icon={Alert02Icon}
            size={15}
            strokeWidth={1.75}
            aria-hidden="true"
            className="shrink-0"
          />
          <span className="min-w-0 truncate">
            {activeConversation.handoffReason ??
              "A Analu sinalizou que esta conversa precisa de atendimento humano."}
          </span>
        </div>
      ) : null}

      {conflictBanner ? (
        <div
          role="alert"
          className="mx-4 mt-3 flex items-center justify-between gap-2 rounded-lg border border-brand-error-line bg-brand-error-tint px-3.5 py-2 text-xs font-medium text-brand-error-ink sm:mx-5"
        >
          <span>{conflictBanner}</span>
          <button
            type="button"
            onClick={() => setConflictBanner(null)}
            aria-label="Fechar alerta de conflito"
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg hover:bg-brand-error-line/40 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-orange sm:size-6 sm:min-h-0 sm:min-w-0"
          >
            <HugeiconsIcon
              icon={Cancel01Icon}
              size={14}
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </button>
        </div>
      ) : null}

      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6"
      >
        {messagesQuery.isLoading ? (
          <MessagesSkeleton />
        ) : messagesQuery.error && messages.length === 0 ? (
          <div
            role="alert"
            className="mx-auto my-8 max-w-sm rounded-lg border border-brand-error-line bg-brand-error-tint p-4 text-center"
          >
            <p className="text-xs font-medium text-brand-error-ink">
              {getErrorMessage(messagesQuery.error)}
            </p>
            <button
              type="button"
              onClick={() => {
                void messagesQuery.refetch();
              }}
              className="mt-3 inline-flex min-h-11 items-center rounded-lg border border-brand-error-line bg-brand-surface px-3 py-1.5 text-xs font-medium text-brand-error-ink hover:bg-brand-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange sm:min-h-8"
            >
              Tentar novamente
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {messagesQuery.error || messagesQuery.isFetchNextPageError ? (
              <div
                role="alert"
                className="flex items-center justify-between gap-2 rounded-lg border border-brand-error-line bg-brand-error-tint px-3 py-2 text-xs text-brand-error-ink"
              >
                <span className="min-w-0 truncate">
                  {messagesQuery.error
                    ? getErrorMessage(messagesQuery.error)
                    : "Falha ao carregar mensagens anteriores."}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (messagesQuery.isFetchNextPageError) {
                      void messagesQuery.fetchNextPage();
                    } else {
                      void messagesQuery.refetch();
                    }
                  }}
                  className="shrink-0 font-semibold underline underline-offset-2 hover:opacity-80"
                >
                  Tentar novamente
                </button>
              </div>
            ) : null}
            {messagesQuery.hasNextPage ? (
              <div className="flex justify-center pb-1">
                <button
                  type="button"
                  onClick={triggerLoadOlderMessages}
                  disabled={messagesQuery.isFetchingNextPage}
                  aria-busy={messagesQuery.isFetchingNextPage}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-brand-line bg-brand-surface px-3.5 py-1 text-xs font-medium text-brand-ink-2 transition-colors hover:bg-brand-bg-3 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange sm:min-h-8"
                >
                  {messagesQuery.isFetchingNextPage ? (
                    <Spinner size={12} />
                  ) : null}
                  <span>
                    {messagesQuery.isFetchingNextPage
                      ? "Carregando anteriores..."
                      : "↑ Carregar mensagens anteriores"}
                  </span>
                </button>
              </div>
            ) : null}

            {messages.map((message, index) => {
              const currentDayKey = getLocalDayKey(message.createdAt);
              const previousMsg = index > 0 ? messages[index - 1] : undefined;
              const showDayDivider =
                !previousMsg ||
                getLocalDayKey(previousMsg.createdAt) !== currentDayKey;

              return (
                <div
                  key={message.id}
                  data-message-id={message.id}
                  className="flex flex-col gap-3"
                >
                  {showDayDivider ? (
                    <div className="my-1 flex justify-center">
                      <span className="rounded-full bg-brand-bg-3 px-3 py-1 text-[11px] font-medium text-brand-ink-3">
                        {formatDayDivider(message.createdAt)}
                      </span>
                    </div>
                  ) : null}
                  <MessageBubble
                    message={message}
                    onRetry={handleRetryMessage}
                    canRetry={isOwnedByCurrentOperator}
                  />
                </div>
              );
            })}

            {activeConversation?.isAgentTyping ? (
              <div className="flex justify-end">
                <div className="inline-flex items-center gap-2 rounded-full border border-brand-urgent-line bg-brand-orange-soft px-3 py-1.5 text-xs font-medium text-brand-urgent-ink">
                  <span
                    aria-hidden="true"
                    className="size-1.5 animate-pulse rounded-full bg-brand-orange"
                  />
                  <span>Analu está digitando...</span>
                </div>
              </div>
            ) : null}
          </div>
        )}
      </div>

      {unseenIncomingCount > 0 ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-20 z-10 flex justify-center">
          <button
            type="button"
            onClick={jumpToBottom}
            className="pointer-events-auto inline-flex min-h-11 items-center gap-1.5 rounded-full border border-brand-urgent-line bg-brand-team-bubble px-4 py-1.5 text-xs font-semibold text-white shadow-lg transition-transform hover:scale-[1.02] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange sm:min-h-9 sm:px-3.5"
          >
            {unseenIncomingCount === 1
              ? "1 nova mensagem ↓"
              : `${unseenIncomingCount} novas mensagens ↓`}
          </button>
        </div>
      ) : null}

      {activeConversation ? (
        <ChatComposer
          conversation={activeConversation}
          currentOperator={operator}
          draft={draft}
          onDraftChange={onDraftChange}
          onSend={handleSend}
          isSending={isSendingMessage}
          isOnline={isOnline}
          inputRef={composerInputRef}
        />
      ) : null}
    </section>
  );
}
