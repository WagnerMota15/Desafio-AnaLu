import type { ApiErrorCode } from "@/contracts/inbox";

export type HttpErrorCode = ApiErrorCode | "NETWORK_ERROR" | "UNKNOWN_ERROR";

export class HttpError extends Error {
  readonly status: number;
  readonly code: HttpErrorCode;
  readonly details?: Record<string, unknown>;

  constructor(
    status: number,
    code: HttpErrorCode,
    message: string,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function isHttpError(error: unknown): error is HttpError {
  return error instanceof HttpError;
}

export function getErrorMessage(error: unknown): string {
  if (isHttpError(error)) {
    if (error.code === "NETWORK_ERROR" || error.status === 0) {
      return "Sem conexão com o servidor. Verifique sua rede.";
    }
    if (error.message.trim().length > 0) {
      return error.message;
    }
    if (error.status === 409) {
      return "Esta conversa está sendo atendida por outro profissional.";
    }
    if (error.status === 503) {
      return "Serviço temporariamente indisponível. Tente novamente.";
    }
    return "Não foi possível concluir a solicitação.";
  }

  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }

  return "Ocorreu um erro inesperado.";
}
