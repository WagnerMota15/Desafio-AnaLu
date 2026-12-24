"use client";

import type { Message } from "@/contracts/inbox";
import { Spinner } from "@/components/ui/spinner";
import { formatMessageTime } from "@/lib/date-format";

interface MessageBubbleProps {
  message: Message;
  onRetry?: (message: Message) => void;
  canRetry?: boolean;
}

export function MessageBubble({
  message,
  onRetry,
  canRetry = true,
}: MessageBubbleProps) {
  const timeLabel = formatMessageTime(message.createdAt);

  if (message.senderType === "patient") {
    return (
      <div className="flex justify-start">
        <article
          aria-label={`Mensagem do paciente às ${timeLabel}`}
          className="max-w-[85%] rounded-[10px] rounded-tl-[2px] border border-brand-line bg-brand-patient-bubble px-3.5 py-2.5 text-brand-dark sm:max-w-[70%]"
        >
          <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">
            {message.content}
          </p>
          <p className="mt-1.5 font-mono text-[11px] font-medium tabular-nums text-brand-ink-3">
            {timeLabel}
          </p>
        </article>
      </div>
    );
  }

  if (message.senderType === "agent") {
    return (
      <div className="flex justify-end">
        <article
          aria-label={`Mensagem da Analu IA às ${timeLabel}`}
          className="max-w-[85%] rounded-[10px] rounded-tr-[2px] border border-brand-urgent-line bg-brand-orange-soft px-3.5 py-2.5 text-brand-dark sm:max-w-[70%]"
        >
          <p className="text-xs font-semibold text-brand-urgent-ink">
            Analu · IA
          </p>
          <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed">
            {message.content}
          </p>
          <p className="mt-1.5 font-mono text-[11px] font-medium tabular-nums text-brand-ink-3">
            {timeLabel}
          </p>
        </article>
      </div>
    );
  }

  const isFailed = message.status === "failed";

  return (
    <div className="flex justify-end">
      <article
        aria-label={`Mensagem de ${message.senderName} (${message.status})`}
        className={`max-w-[85%] rounded-[10px] rounded-tr-[2px] bg-brand-team-bubble px-3.5 py-2.5 text-white sm:max-w-[70%] ${
          isFailed ? "border-2 border-brand-error" : ""
        }`}
      >
        <p className="text-xs font-medium text-brand-team-bubble-meta">
          {message.senderName} · Equipe
        </p>
        <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed">
          {message.content}
        </p>

        {message.status === "queued" ? (
          <p className="mt-1.5 font-mono text-[11px] font-medium text-brand-team-bubble-meta">
            Na fila (offline)
          </p>
        ) : message.status === "sending" ? (
          <p className="mt-1.5 inline-flex items-center gap-1.5 font-mono text-[11px] font-medium text-brand-team-bubble-meta">
            <Spinner size={12} />
            <span>Enviando...</span>
          </p>
        ) : isFailed ? (
          <div className="mt-2 flex min-w-0 flex-col items-start gap-2 rounded-lg bg-brand-error-tint px-2.5 py-1.5 text-xs text-brand-error-ink sm:flex-row sm:items-center sm:justify-between">
            <span className="font-medium">Falhou ao enviar</span>
            {canRetry && onRetry ? (
              <button
                type="button"
                onClick={() => onRetry(message)}
                className="inline-flex min-h-8 shrink-0 items-center rounded-lg border border-brand-error-line bg-brand-surface px-2.5 py-1 text-xs font-semibold text-brand-error-ink transition-colors hover:bg-brand-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange sm:min-h-7"
              >
                Tentar novamente
              </button>
            ) : (
              <span className="text-[11px] font-medium text-brand-error-ink/90">
                Assuma para reenviar
              </span>
            )}
          </div>
        ) : (
          <p className="mt-1.5 font-mono text-[11px] font-medium tabular-nums text-brand-team-bubble-meta">
            Enviada · {timeLabel}
          </p>
        )}
      </article>
    </div>
  );
}
