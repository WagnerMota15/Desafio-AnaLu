"use client";

import { Message01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useState } from "react";
import { ClinicHeader } from "@/components/domain/clinic-header";
import { ConversationList } from "@/components/domain/conversation-list";
import { ConversationPanel } from "@/components/domain/conversation-panel";
import type { ConversationFilter } from "@/contracts/inbox";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import {
  useConversationsQuery,
  useMarkAsReadMutation,
} from "@/hooks/use-inbox-queries";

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

  const activeQuery = debouncedQuery.trim();
  const conversationsQuery = useConversationsQuery(filter, activeQuery);
  const markAsReadMutation = useMarkAsReadMutation();

  const conversations = conversationsQuery.data?.data ?? [];
  const counts = conversationsQuery.data?.meta.counts ?? {
    all: 0,
    team: 0,
    agent: 0,
  };

  const selectedConversation =
    conversations.find((c) => c.id === selectedConversationId) ?? null;

  function handleSelectConversation(conversationId: string) {
    setSelectedConversationId(conversationId);
    const target = conversations.find((c) => c.id === conversationId);
    if (target && target.unreadCount > 0) {
      markAsReadMutation.mutate(conversationId);
    }
  }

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
      <ClinicHeader />

      <main className="flex h-[calc(100dvh-3.5rem)] overflow-hidden">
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
        />

        {selectedConversationId ? (
          <div className="hidden min-w-0 flex-1 md:flex">
            <ConversationPanel
              key={selectedConversationId}
              conversationId={selectedConversationId}
              summaryConversation={selectedConversation}
              draft={draftsByConversationId[selectedConversationId] ?? ""}
              onDraftChange={(nextDraft) =>
                handleDraftChange(selectedConversationId, nextDraft)
              }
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
