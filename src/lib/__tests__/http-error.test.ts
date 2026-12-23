import { describe, expect, it } from "vitest";
import { getErrorMessage, HttpError, isHttpError } from "@/lib/http-error";

describe("http-error", () => {
  it("identifica HttpError via isHttpError", () => {
    const err = new HttpError(409, "CONVERSATION_LOCKED", "Conversa bloqueada.");
    expect(isHttpError(err)).toBe(true);
    expect(isHttpError(new Error("comum"))).toBe(false);
    expect(isHttpError("texto")).toBe(false);
  });

  it("formata mensagens amigáveis para erro de rede, 409 e erro genérico", () => {
    const networkErr = new HttpError(0, "NETWORK_ERROR", "Timeout");
    expect(getErrorMessage(networkErr)).toBe(
      "Sem conexão com o servidor. Verifique sua rede.",
    );

    const lockErr = new HttpError(
      409,
      "CONVERSATION_LOCKED",
      "Conversa já está em atendimento por Marcos — Atendimento.",
      { assignedOperator: { id: "op-marcos", name: "Marcos" } },
    );
    expect(getErrorMessage(lockErr)).toBe(
      "Conversa já está em atendimento por Marcos — Atendimento.",
    );

    const emptyMsg409 = new HttpError(409, "CONVERSATION_LOCKED", "   ");
    expect(getErrorMessage(emptyMsg409)).toBe(
      "Esta conversa está sendo atendida por outro profissional.",
    );

    expect(getErrorMessage(new Error("Falha específica"))).toBe(
      "Falha específica",
    );
    expect(getErrorMessage({ unexpected: true })).toBe(
      "Ocorreu um erro inesperado.",
    );
  });
});
