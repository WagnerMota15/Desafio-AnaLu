import { describe, expect, it } from "vitest";
import {
  formatDayDivider,
  formatListTimestamp,
  formatMessageTime,
} from "@/lib/date-format";

describe("date-format", () => {
  const now = new Date(2026, 3, 1, 15, 30, 0);

  it("formata horário da lista como HH:mm hoje, Ontem e dd/MM em dias anteriores", () => {
    const todayIso = new Date(2026, 3, 1, 14, 5, 0).toISOString();
    const yesterdayIso = new Date(2026, 2, 31, 18, 20, 0).toISOString();
    const olderIso = new Date(2026, 2, 12, 9, 0, 0).toISOString();

    expect(formatListTimestamp(todayIso, now)).toBe("14:05");
    expect(formatListTimestamp(yesterdayIso, now)).toBe("Ontem");
    expect(formatListTimestamp(olderIso, now)).toBe("12/03");
  });

  it("formata horário da mensagem e separadores de dia em pt-BR", () => {
    const todayIso = new Date(2026, 3, 1, 9, 45, 0).toISOString();
    const yesterdayIso = new Date(2026, 2, 31, 10, 0, 0).toISOString();
    const olderIso = new Date(2026, 2, 12, 9, 0, 0).toISOString();

    expect(formatMessageTime(todayIso)).toBe("09:45");
    expect(formatDayDivider(todayIso, now)).toBe("Hoje");
    expect(formatDayDivider(yesterdayIso, now)).toBe("Ontem");
    expect(formatDayDivider(olderIso, now)).toBe("12 de março");
  });
});
