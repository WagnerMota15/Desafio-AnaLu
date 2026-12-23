import { NextResponse } from "next/server";
import { ZodError } from "zod";
import type { ApiErrorResponse } from "@/contracts/inbox";
import {
  ConversationLockedError,
  DomainError,
  NotFoundError,
  OwnershipRequiredError,
  ServiceUnavailableError,
  ValidationError,
} from "@/server/domain-errors";

export function jsonSuccess<TData, TMeta = undefined>(
  data: TData,
  meta?: TMeta,
  status = 200,
) {
  const body = meta !== undefined ? { data, meta } : { data };
  return NextResponse.json(body, { status });
}

function resolveStatusCode(error: DomainError): number {
  if (error instanceof ValidationError) return 400;
  if (error instanceof NotFoundError) return 404;
  if (error instanceof ConversationLockedError) return 409;
  if (error instanceof OwnershipRequiredError) return 409;
  if (error instanceof ServiceUnavailableError) return 503;
  return 500;
}

export function handleApiError(error: unknown) {
  if (error instanceof ZodError) {
    const payload: ApiErrorResponse = {
      error: {
        code: "VALIDATION_ERROR",
        message: "Dados de entrada inválidos.",
        details: { issues: error.issues },
      },
    };
    return NextResponse.json(payload, { status: 400 });
  }

  if (error instanceof DomainError) {
    const payload: ApiErrorResponse = {
      error: {
        code: error.code,
        message: error.message,
        ...(error.details ? { details: error.details } : {}),
      },
    };
    return NextResponse.json(payload, { status: resolveStatusCode(error) });
  }

  const payload: ApiErrorResponse = {
    error: {
      code: "INTERNAL_ERROR",
      message: "Ocorreu um erro interno inesperado.",
    },
  };
  return NextResponse.json(payload, { status: 500 });
}

export async function parseJsonBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new ValidationError("Corpo da requisição JSON inválido.");
  }
}
