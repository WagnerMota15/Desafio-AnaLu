"use client";

import { Alert02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import * as TabsPrimitive from "@radix-ui/react-tabs";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useCallback, useEffect, useRef, type KeyboardEvent } from "react";
import type { Conversation, ConversationFilter } from "@/contracts/inbox";
import { SearchInput } from "@/components/ui/search-input";
import { formatListTimestamp } from "@/lib/date-format";
import { getErrorMessage } from "@/lib/http-error";

interface ConversationCounts {
  all: number;
  team: number;
  agent: number;
}

interface ConversationListProps {
  conversations: Conversation[];
  counts: ConversationCounts;
  filter: ConversationFilter;
  onFilterChange: (filter: ConversationFilter) => void;
  searchText: string;
  activeQuery: string;
  onSearchChange: (nextValue: string) => void;
  onSearchSubmit: () => void;
  onSearchClear: () => void;
  selectedConversationId: string | null;
  onSelectConversation: (conversationId: string) => void;
  isLoading: boolean;
  isFetching: boolean;
  error: unknown;
  onRetry: () => void;
  className?: string;
  registerFocusItem?: (fn: (conversationId: string) => void) => void;
}

const EMPTY_LABELS_BY_FILTER: Record<ConversationFilter, string> = {
  all: "Nenhuma conversa registrada no momento.",
  team: "Nenhuma conversa com a equipe no momento.",
  agent: "Nenhuma conversa com o agente no momento.",
};

const FILTER_TABS: ReadonlyArray<{
  value: ConversationFilter;
  label: string;
}> = [
  { value: "all", label: "Todas" },
  { value: "team", label: "Com a equipe" },
  { value: "agent", label: "Com o agente" },
];

function ConversationListSkeleton() {
  return (
    <div
      aria-label="Carregando conversas"
      className="flex flex-col gap-1.5 px-2.5 py-2"
    >
      {Array.from({ length: 8 }).map((_, idx) => (
        <div
          key={idx}
          className="h-[88px] animate-pulse rounded-lg border border-brand-line bg-brand-bg p-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="h-3.5 w-36 rounded bg-brand-bg-3" />
            <div className="h-3 w-10 rounded bg-brand-bg-3" />
          </div>
          <div className="mt-2.5 h-3 w-52 rounded bg-brand-bg-3" />
          <div className="mt-2.5 h-4 w-24 rounded-full bg-brand-bg-3" />
        </div>
      ))}
    </div>
  );
}

export function ConversationList({
  conversations,
  counts,
  filter,
  onFilterChange,
  searchText,
  activeQuery,
  onSearchChange,
  onSearchSubmit,
  onSearchClear,
  selectedConversationId,
  onSelectConversation,
  isLoading,
  isFetching,
  error,
  onRetry,
  className,
  registerFocusItem,
}: ConversationListProps) {
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count: conversations.length,
    getScrollElement: () => scrollContainerRef.current,
    estimateSize: () => 88,
    overscan: 8,
    gap: 6,
  });

  const focusByIndex = useCallback(
    (nextIndex: number) => {
      const target = conversations[nextIndex];
      if (!target) {
        return;
      }
      virtualizer.scrollToIndex(nextIndex, { align: "auto" });
      requestAnimationFrame(() => {
        const button = scrollContainerRef.current?.querySelector<HTMLButtonElement>(
          `button[data-conversation-id="${CSS.escape(target.id)}"]`,
        );
        button?.focus();
      });
    },
    [conversations, virtualizer],
  );

  useEffect(() => {
    if (!registerFocusItem) {
      return;
    }
    registerFocusItem((conversationId: string) => {
      const targetIndex = conversations.findIndex(
        (c) => c.id === conversationId,
      );
      if (targetIndex >= 0) {
        focusByIndex(targetIndex);
        return;
      }
      if (conversations.length > 0) {
        focusByIndex(0);
        return;
      }
      const activeTab = document.querySelector<HTMLElement>(
        '[role="tab"][data-state="active"]',
      );
      activeTab?.focus();
    });
  }, [conversations, focusByIndex, registerFocusItem]);

  function handleItemKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (index + 1 < conversations.length) {
        focusByIndex(index + 1);
      }
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (index - 1 >= 0) {
        focusByIndex(index - 1);
      }
      return;
    }
    if (event.key === "Home") {
      event.preventDefault();
      if (conversations.length > 0) {
        focusByIndex(0);
      }
      return;
    }
    if (event.key === "End") {
      event.preventDefault();
      if (conversations.length > 0) {
        focusByIndex(conversations.length - 1);
      }
    }
  }

  const emptyStateLabel = EMPTY_LABELS_BY_FILTER[filter];

  return (
    <aside
      aria-label="Lista de conversas"
      className={`flex h-full w-full shrink-0 flex-col border-r border-brand-line bg-brand-surface md:w-[360px] ${className ?? ""}`}
    >
      <div className="border-b border-brand-line px-3.5 pt-3 pb-2.5">
        <SearchInput
          value={searchText}
          onChange={onSearchChange}
          onImmediateSubmit={onSearchSubmit}
          onClear={onSearchClear}
          isLoading={isFetching && !isLoading}
        />
      </div>

      <TabsPrimitive.Root
        value={filter}
        onValueChange={(value) => onFilterChange(value as ConversationFilter)}
        className="flex min-h-0 flex-1 flex-col"
      >
        <TabsPrimitive.List
          aria-label="Filtrar conversas por posse"
          className="flex shrink-0 items-stretch gap-1 border-b border-brand-line bg-brand-surface px-3 pt-1"
        >
          {FILTER_TABS.map((tab) => {
            const count = counts[tab.value];
            return (
              <TabsPrimitive.Trigger
                key={tab.value}
                value={tab.value}
                className="group relative flex items-center gap-1.5 px-2 py-2.5 text-xs font-medium text-brand-ink-3 transition-colors hover:text-brand-dark focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand-orange data-[state=active]:font-semibold data-[state=active]:text-brand-dark"
              >
                <span>{tab.label}</span>
                <span className="font-mono text-[11px] font-normal tabular-nums text-brand-ink-3 group-data-[state=active]:text-brand-orange-strong">
                  {count}
                </span>
                <span
                  aria-hidden="true"
                  className="absolute inset-x-2 bottom-0 hidden h-0.5 bg-brand-orange group-data-[state=active]:block"
                />
              </TabsPrimitive.Trigger>
            );
          })}
        </TabsPrimitive.List>

        <div
          ref={scrollContainerRef}
          className="min-h-0 flex-1 overflow-y-auto px-2.5 py-2"
        >
          {isLoading ? (
            <ConversationListSkeleton />
          ) : error && conversations.length === 0 ? (
            <div
              role="alert"
              className="m-2 rounded-lg border border-brand-error-line bg-brand-error-tint p-4 text-center"
            >
              <p className="text-xs font-medium text-brand-error-ink">
                {getErrorMessage(error)}
              </p>
              <button
                type="button"
                onClick={onRetry}
                className="mt-3 inline-flex min-h-8 items-center justify-center rounded-lg border border-brand-error-line bg-brand-surface px-3 py-1.5 text-xs font-medium text-brand-error-ink transition-colors hover:bg-brand-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange"
              >
                Tentar novamente
              </button>
            </div>
          ) : conversations.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
              <p className="text-sm font-medium text-brand-dark">
                {activeQuery
                  ? `Nenhuma conversa encontrada para "${activeQuery}"`
                  : emptyStateLabel}
              </p>
              {activeQuery ? (
                <button
                  type="button"
                  onClick={onSearchClear}
                  className="mt-3 inline-flex min-h-8 items-center justify-center rounded-lg border border-brand-line bg-brand-bg px-3 py-1.5 text-xs font-medium text-brand-dark transition-colors hover:bg-brand-bg-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange"
                >
                  Limpar busca
                </button>
              ) : null}
            </div>
          ) : (
            <>
              {error ? (
                <div
                  role="alert"
                  className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-brand-error-line bg-brand-error-tint px-3 py-2 text-xs text-brand-error-ink"
                >
                  <span className="min-w-0 truncate">
                    Falha ao atualizar lista.
                  </span>
                  <button
                    type="button"
                    onClick={onRetry}
                    className="shrink-0 font-semibold underline underline-offset-2 hover:opacity-80"
                  >
                    Tentar novamente
                  </button>
                </div>
              ) : null}
              <div
                style={{
                  height: `${virtualizer.getTotalSize()}px`,
                  width: "100%",
                  position: "relative",
                }}
              >
              {virtualizer.getVirtualItems().map((virtualRow) => {
                const conv = conversations[virtualRow.index];
                if (!conv) {
                  return null;
                }
                const isSelected = conv.id === selectedConversationId;
                const ownershipLabel =
                  conv.ownerType === "team" && conv.assignedOperator
                    ? `Com a equipe · ${conv.assignedOperator.name}`
                    : "Com o agente";

                return (
                  <div
                    key={conv.id}
                    data-index={virtualRow.index}
                    ref={virtualizer.measureElement}
                    style={{
                      position: "absolute",
                      top: 0,
                      left: 0,
                      width: "100%",
                      transform: `translateY(${virtualRow.start}px)`,
                    }}
                  >
                    <button
                      type="button"
                      data-conversation-id={conv.id}
                      onClick={() => onSelectConversation(conv.id)}
                      onKeyDown={(event) =>
                        handleItemKeyDown(event, virtualRow.index)
                      }
                      aria-current={isSelected ? "true" : undefined}
                      className={`flex w-full flex-col gap-1.5 rounded-lg border px-3 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-orange ${
                        isSelected
                          ? "border-brand-urgent-line bg-brand-orange-soft"
                          : "border-brand-line bg-brand-surface hover:bg-brand-bg"
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="truncate text-[13px] font-semibold text-brand-dark">
                          {conv.patientName}
                        </span>
                        <span className="shrink-0 font-mono text-[11px] tabular-nums text-brand-ink-3">
                          {formatListTimestamp(conv.lastMessageAt)}
                        </span>
                      </div>

                      <div className="flex w-full items-center justify-between gap-2">
                        {conv.isAgentTyping ? (
                          <span className="truncate text-xs font-medium text-brand-urgent-ink">
                            Analu está digitando...
                          </span>
                        ) : (
                          <span className="truncate text-xs text-brand-ink-2">
                            {conv.lastMessagePreview}
                          </span>
                        )}

                        {conv.unreadCount > 0 ? (
                          <span
                            aria-label={`${conv.unreadCount} não lidas`}
                            className="inline-flex min-w-5 shrink-0 items-center justify-center rounded-full bg-brand-orange-strong px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-white"
                          >
                            {conv.unreadCount > 99 ? "99+" : conv.unreadCount}
                          </span>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                            conv.ownerType === "team"
                              ? "border-brand-ok-line bg-brand-ok-tint text-brand-ok-ink"
                              : "border-brand-urgent-line bg-brand-orange-soft text-brand-urgent-ink"
                          }`}
                        >
                          {ownershipLabel}
                        </span>
                        {conv.needsHumanAttention && conv.ownerType === "agent" ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-brand-error-line bg-brand-error-tint px-2 py-0.5 text-[10px] font-semibold text-brand-error-ink">
                            <HugeiconsIcon
                              icon={Alert02Icon}
                              size={11}
                              strokeWidth={2}
                              aria-hidden="true"
                            />
                            <span>Precisa de humano</span>
                          </span>
                        ) : null}
                      </div>
                    </button>
                  </div>
                );
              })}
            </div>
            </>
          )}
        </div>
      </TabsPrimitive.Root>
    </aside>
  );
}
