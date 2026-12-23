"use client";

import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import * as AlertDialogPrimitive from "@radix-ui/react-alert-dialog";
import { Fragment, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ChatComposer } from "@/components/domain/chat-composer";
import { MessageBubble } from "@/components/domain/message-bubble";
import { useOperator } from "@/components/providers/inbox-session-provider";
import { Spinner } from "@/components/ui/spinner";
import { useToast } from "@/components/ui/toaster";
import type { Conversation, Message } from "@/contracts/inbox";
import {
  useAssumeConversationMutation,
  useConversationMessagesQuery,
  useReleaseConversationMutation,
  useSendMessageMutation,
} from "@/hooks/use-inbox-queries";
import { formatDayDivider } from "@/lib/date-format";
import { getErrorMessage, isHttpError } from "@/lib/http-error";

interface ConversationPanelProps {
  conversationId: string;
  summaryConversation: Conversation | null;
  draft: string;
  onDraftChange: (nextDraft: string) => void;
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
}: ConversationPanelProps) {
  const { operator } = useOperator();
  const { toast } = useToast();
  const [conflictBanner, setConflictBanner] = useState<string | null>(null);
  const [releaseDialogOpen, setReleaseDialogOpen] = useState(false);

  const messagesQuery = useConversationMessagesQuery(conversationId);
  const assumeMutation = useAssumeConversationMutation();
  const releaseMutation = useReleaseConversationMutation();
  const sendMutation = useSendMessageMutation();

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const hasScrolledInitialRef = useRef(false);

  const pages = messagesQuery.data?.pages;
  const activeConversation =
    pages?.[0]?.data.conversation ?? summaryConversation;

  const messages = useMemo(() => {
    if (!pages || pages.length === 0) {
      return [] as Message[];
    }
    return [...pages].reverse().flatMap((page) => page.data.messages);
  }, [pages]);

  useLayoutEffect(() => {
    const el = scrollContainerRef.current;
    if (!el || messages.length === 0 || hasScrolledInitialRef.current) {
      return;
    }
    el.scrollTop = el.scrollHeight;
    hasScrolledInitialRef.current = true;
  }, [messages.length]);

  function handleAssume() {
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
        },
      },
    );
  }

  function handleConfirmRelease() {
    setConflictBanner(null);
    releaseMutation.mutate(
      { conversationId, operatorId: operator.id },
      {
        onSuccess: () => {
          setReleaseDialogOpen(false);
          toast({
            title: "Conversa devolvida para a Analu",
            description: "O agente de IA voltou a responder este paciente.",
            variant: "default",
          });
        },
        onError: (error) => {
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
        },
      },
    );
  }

  function scrollToBottom() {
    const el = scrollContainerRef.current;
    if (el) {
      requestAnimationFrame(() => {
        el.scrollTop = el.scrollHeight;
      });
    }
  }

  function handleSend(content: string) {
    const previousDraft = draft;
    onDraftChange("");
    const clientMessageId = createClientMessageId();
    scrollToBottom();

    sendMutation.mutate(
      {
        conversationId,
        content,
        operator,
        clientMessageId,
      },
      {
        onSuccess: () => {
          scrollToBottom();
        },
        onError: (error) => {
          const message = getErrorMessage(error);
          if (isHttpError(error) && error.status === 409) {
            onDraftChange(previousDraft);
            setConflictBanner(message);
            toast({
              title: "Envio bloqueado",
              description: message,
              variant: "error",
            });
            return;
          }
          toast({
            title: "Falha ao enviar mensagem",
            description: "Você pode tentar novamente direto no balão.",
            variant: "error",
          });
        },
      },
    );
  }

  function handleRetryMessage(message: Message) {
    if (!message.clientMessageId) {
      return;
    }
    sendMutation.mutate(
      {
        conversationId,
        content: message.content,
        operator,
        clientMessageId: message.clientMessageId,
        isRetry: true,
      },
      {
        onError: (error) => {
          const errorMessage = getErrorMessage(error);
          if (isHttpError(error) && error.status === 409) {
            setConflictBanner(errorMessage);
          }
          toast({
            title: "Falha ao reenviar",
            description: errorMessage,
            variant: "error",
          });
        },
      },
    );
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

  return (
    <section
      aria-label="Painel da conversa"
      className="flex min-w-0 flex-1 flex-col bg-brand-bg"
    >
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-brand-line bg-brand-surface px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <h2 className="truncate text-base font-semibold text-brand-dark">
            {activeConversation?.patientName ?? "Carregando..."}
          </h2>
          {activeConversation ? (
            <p className="mt-0.5 truncate font-mono text-xs tabular-nums text-brand-ink-3">
              {activeConversation.patientPhone} · {ownershipStatusText}
            </p>
          ) : null}
        </div>

        {activeConversation ? (
          <div className="flex shrink-0 items-center gap-2">
            {activeConversation.ownerType === "agent" ? (
              <button
                type="button"
                onClick={handleAssume}
                disabled={assumeMutation.isPending}
                aria-busy={assumeMutation.isPending}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-brand-orange-strong px-3.5 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange"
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
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-brand-line bg-brand-bg px-3.5 py-2 text-xs font-medium text-brand-dark transition-colors hover:bg-brand-bg-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange"
                  >
                    Devolver ao agente
                  </button>
                </AlertDialogPrimitive.Trigger>
                <AlertDialogPrimitive.Portal>
                  <AlertDialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/40" />
                  <AlertDialogPrimitive.Content className="fixed top-1/2 left-1/2 z-50 w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-lg border border-brand-line bg-brand-surface p-5 shadow-xl focus:outline-none">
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
                          disabled={releaseMutation.isPending}
                          aria-busy={releaseMutation.isPending}
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-brand-dark px-3.5 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange"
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

      {conflictBanner ? (
        <div
          role="alert"
          className="mx-4 mt-3 flex items-center justify-between gap-3 rounded-lg border border-brand-error-line bg-brand-error-tint px-3.5 py-2.5 text-xs font-medium text-brand-error-ink sm:mx-5"
        >
          <span>{conflictBanner}</span>
          <button
            type="button"
            onClick={() => setConflictBanner(null)}
            aria-label="Fechar alerta de conflito"
            className="inline-flex size-6 shrink-0 items-center justify-center rounded-lg hover:bg-brand-error-line/40 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-orange"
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
        className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6"
      >
        {messagesQuery.isLoading ? (
          <MessagesSkeleton />
        ) : messagesQuery.error ? (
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
              className="mt-3 inline-flex min-h-8 items-center rounded-lg border border-brand-error-line bg-brand-surface px-3 py-1.5 text-xs font-medium text-brand-error-ink hover:bg-brand-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange"
            >
              Tentar novamente
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {messagesQuery.hasNextPage ? (
              <div className="flex justify-center pb-1">
                <button
                  type="button"
                  onClick={() => {
                    void messagesQuery.fetchNextPage();
                  }}
                  disabled={messagesQuery.isFetchingNextPage}
                  aria-busy={messagesQuery.isFetchingNextPage}
                  className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-brand-line bg-brand-surface px-3.5 py-1 text-xs font-medium text-brand-ink-2 transition-colors hover:bg-brand-bg-3 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange"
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
                <Fragment key={message.id}>
                  {showDayDivider ? (
                    <div className="my-1 flex justify-center">
                      <span className="rounded-full bg-brand-bg-3 px-3 py-1 text-[11px] font-medium text-brand-ink-3">
                        {formatDayDivider(message.createdAt)}
                      </span>
                    </div>
                  ) : null}
                  <MessageBubble message={message} onRetry={handleRetryMessage} />
                </Fragment>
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

      {activeConversation ? (
        <ChatComposer
          conversation={activeConversation}
          currentOperator={operator}
          draft={draft}
          onDraftChange={onDraftChange}
          onSend={handleSend}
          onAssume={handleAssume}
          isAssuming={assumeMutation.isPending}
          isSending={sendMutation.isPending}
        />
      ) : null}
    </section>
  );
}
