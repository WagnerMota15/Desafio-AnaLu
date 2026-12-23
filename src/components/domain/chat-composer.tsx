"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import type { KeyboardEvent, RefObject } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import type { Conversation, Operator } from "@/contracts/inbox";
import { Spinner } from "@/components/ui/spinner";

const composerSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, "Digite uma mensagem antes de enviar.")
    .max(2000, "A mensagem deve ter no máximo 2000 caracteres."),
});

type ComposerFormValues = z.infer<typeof composerSchema>;

interface ChatComposerProps {
  conversation: Conversation;
  currentOperator: Operator;
  draft: string;
  onDraftChange: (nextDraft: string) => void;
  onSend: (content: string) => void;
  onAssume: () => void;
  isAssuming: boolean;
  isSending: boolean;
  isOnline: boolean;
  inputRef?: RefObject<HTMLTextAreaElement | null>;
}

export function ChatComposer({
  conversation,
  currentOperator,
  draft,
  onDraftChange,
  onSend,
  onAssume,
  isAssuming,
  isSending,
  isOnline,
  inputRef,
}: ChatComposerProps) {
  const isOwnedByCurrentOperator =
    conversation.ownerType === "team" &&
    conversation.assignedOperator?.id === currentOperator.id;

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ComposerFormValues>({
    resolver: zodResolver(composerSchema),
    values: { content: draft },
  });

  if (conversation.ownerType === "agent") {
    return (
      <div className="border-t border-brand-line bg-brand-surface px-4 py-3 sm:px-5">
        <div className="flex flex-col items-start justify-between gap-3 rounded-lg border border-brand-urgent-line bg-brand-orange-soft px-4 py-3 sm:flex-row sm:items-center">
          <p className="text-xs font-medium text-brand-urgent-ink sm:text-sm">
            {isOnline
              ? "Analu está atendendo esta conversa. Assuma o atendimento para responder ao paciente."
              : "Analu está atendendo esta conversa. Reconecte-se para assumir o atendimento."}
          </p>
          <button
            type="button"
            onClick={onAssume}
            disabled={isAssuming || !isOnline}
            aria-busy={isAssuming}
            className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg bg-brand-orange-strong px-3.5 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange sm:min-h-9"
          >
            {isAssuming ? <Spinner size={14} /> : null}
            <span>{isAssuming ? "Assumindo..." : "Assumir conversa"}</span>
          </button>
        </div>
      </div>
    );
  }

  if (!isOwnedByCurrentOperator) {
    const ownerName =
      conversation.assignedOperator?.displayName ?? "outro atendente";
    return (
      <div className="border-t border-brand-line bg-brand-surface px-4 py-3 sm:px-5">
        <div className="flex items-center justify-between gap-3 rounded-lg border border-brand-line bg-brand-bg-3 px-4 py-3">
          <p className="text-xs font-medium text-brand-ink-2 sm:text-sm">
            Somente leitura — em atendimento por{" "}
            <strong className="font-semibold text-brand-dark">
              {ownerName}
            </strong>
            .
          </p>
        </div>
      </div>
    );
  }

  const contentRegister = register("content", {
    onChange: (event: React.ChangeEvent<HTMLTextAreaElement>) => {
      onDraftChange(event.target.value);
    },
  });

  const submitForm = handleSubmit((values) => {
    onSend(values.content);
  });

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void submitForm();
    }
  }

  const canSend = draft.trim().length > 0 && !isSending;

  return (
    <form
      onSubmit={submitForm}
      className="border-t border-brand-line bg-brand-surface px-4 py-3 sm:px-5"
    >
      <div className="flex items-end gap-2.5 rounded-lg border border-brand-line-2 bg-brand-bg p-2 focus-within:border-brand-orange focus-within:outline-2 focus-within:outline-offset-0 focus-within:outline-brand-orange">
        <label htmlFor="chat-composer-input" className="sr-only">
          Mensagem para {conversation.patientName}
        </label>
        <textarea
          id="chat-composer-input"
          rows={1}
          {...contentRegister}
          ref={(node) => {
            contentRegister.ref(node);
            if (inputRef) {
              inputRef.current = node;
            }
          }}
          onKeyDown={handleKeyDown}
          aria-invalid={Boolean(errors.content)}
          aria-describedby={errors.content ? "composer-error" : undefined}
          placeholder={`Escreva sua resposta para ${conversation.patientName}...`}
          className="max-h-32 min-h-[38px] flex-1 resize-none bg-transparent px-2 py-1.5 text-sm text-brand-dark placeholder:text-brand-ink-3 focus:outline-none"
        />
        <button
          type="submit"
          disabled={!canSend}
          aria-busy={isSending}
          className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg bg-brand-dark px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange sm:min-h-9"
        >
          {isSending ? <Spinner size={14} /> : null}
          <span>Enviar</span>
        </button>
      </div>
      {errors.content ? (
        <p
          id="composer-error"
          role="alert"
          className="mt-1.5 text-xs font-medium text-brand-error-ink"
        >
          {errors.content.message}
        </p>
      ) : null}
    </form>
  );
}
