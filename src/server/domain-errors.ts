import type { ApiErrorCode } from "@/contracts/inbox";

export class DomainError extends Error {
  readonly code: ApiErrorCode;
  readonly details?: Record<string, unknown>;

  constructor(
    code: ApiErrorCode,
    message: string,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = new.target.name;
    this.code = code;
    this.details = details;
  }
}

export class NotFoundError extends DomainError {
  constructor(message = "Recurso não encontrado.", details?: Record<string, unknown>) {
    super("NOT_FOUND", message, details);
  }
}

export class ConversationLockedError extends DomainError {
  constructor(
    message = "Esta conversa já está sendo atendida por outro profissional.",
    details?: Record<string, unknown>,
  ) {
    super("CONVERSATION_LOCKED", message, details);
  }
}

export class OwnershipRequiredError extends DomainError {
  constructor(
    message = "Você precisa assumir esta conversa antes de enviar mensagens.",
    details?: Record<string, unknown>,
  ) {
    super("OWNERSHIP_REQUIRED", message, details);
  }
}

export class ServiceUnavailableError extends DomainError {
  constructor(
    message = "Falha temporária ao enviar a mensagem. Tente novamente.",
    details?: Record<string, unknown>,
  ) {
    super("SERVICE_UNAVAILABLE", message, details);
  }
}

export class ValidationError extends DomainError {
  constructor(
    message = "Parâmetros inválidos.",
    details?: Record<string, unknown>,
  ) {
    super("VALIDATION_ERROR", message, details);
  }
}
