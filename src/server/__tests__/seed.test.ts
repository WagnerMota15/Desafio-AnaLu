import { describe, expect, it } from "vitest";
import { conversationSchema, messageSchema } from "@/contracts/inbox";
import { createInitialSeed } from "@/server/seed";

describe("createInitialSeed", () => {
  const fixedNow = new Date("2026-04-01T15:00:00.000Z");

  it("gera exatamente 500 conversas fictícias únicas e ordenadas por lastMessageAt desc", () => {
    const { conversations, messagesByConversationId } =
      createInitialSeed(fixedNow);

    expect(conversations).toHaveLength(500);
    expect(messagesByConversationId.size).toBe(500);

    const ids = new Set(conversations.map((c) => c.id));
    const phones = new Set(conversations.map((c) => c.patientPhone));
    const names = new Set(conversations.map((c) => c.patientName));

    expect(ids.size).toBe(500);
    expect(phones.size).toBe(500);
    expect(names.size).toBe(500);

    for (let i = 1; i < conversations.length; i++) {
      const prev = new Date(conversations[i - 1]!.lastMessageAt).getTime();
      const curr = new Date(conversations[i]!.lastMessageAt).getTime();
      expect(prev).toBeGreaterThanOrEqual(curr);
    }

    for (const phone of phones) {
      expect(phone).toMatch(/^\(79\) 90000-\d{4}$/);
    }
  });

  it("gera 90–120 mensagens distribuídas em múltiplos dias nas 5 primeiras conversas", () => {
    const { conversations, messagesByConversationId } =
      createInitialSeed(fixedNow);

    for (const conv of conversations.slice(0, 5)) {
      const msgs = messagesByConversationId.get(conv.id)!;
      expect(msgs.length).toBeGreaterThanOrEqual(90);
      expect(msgs.length).toBeLessThanOrEqual(120);

      const distinctDays = new Set(
        msgs.map((m) => m.createdAt.slice(0, 10)),
      );
      expect(distinctDays.size).toBeGreaterThanOrEqual(3);

      for (let i = 1; i < msgs.length; i++) {
        const prev = new Date(msgs[i - 1]!.createdAt).getTime();
        const curr = new Date(msgs[i]!.createdAt).getTime();
        expect(curr).toBeGreaterThanOrEqual(prev);
      }

      const lastMsg = msgs[msgs.length - 1]!;
      expect(conv.lastMessagePreview).toBe(lastMsg.content);
      expect(conv.lastMessageAt).toBe(lastMsg.createdAt);
      expect(conv.lastMessageSender).toBe(lastMsg.senderType);
    }
  });

  it("respeita distribuição de posse (~80% agente / ~20% equipe) e não lidas", () => {
    const { conversations } = createInitialSeed(fixedNow);

    const teamConvs = conversations.filter((c) => c.ownerType === "team");
    const agentConvs = conversations.filter((c) => c.ownerType === "agent");
    const unreadConvs = conversations.filter((c) => c.unreadCount > 0);

    expect(agentConvs.length).toBe(400);
    expect(teamConvs.length).toBe(100);
    expect(unreadConvs.length).toBeGreaterThanOrEqual(65);
    expect(unreadConvs.length).toBeLessThanOrEqual(85);

    const carlaCount = teamConvs.filter(
      (c) => c.assignedOperator?.id === "op-carla",
    ).length;
    const marcosCount = teamConvs.filter(
      (c) => c.assignedOperator?.id === "op-marcos",
    ).length;
    expect(carlaCount).toBe(50);
    expect(marcosCount).toBe(50);

    for (const conv of unreadConvs) {
      expect(conv.lastMessageSender).toBe("patient");
    }
  });

  it("é determinístico para a mesma data e válido contra os schemas Zod", () => {
    const first = createInitialSeed(fixedNow);
    const second = createInitialSeed(fixedNow);

    expect(first.conversations[0]).toEqual(second.conversations[0]);
    expect(first.conversations[499]).toEqual(second.conversations[499]);

    for (const conv of first.conversations.slice(0, 10)) {
      expect(() => conversationSchema.parse(conv)).not.toThrow();
      const msgs = first.messagesByConversationId.get(conv.id)!;
      for (const msg of msgs.slice(0, 5)) {
        expect(() => messageSchema.parse(msg)).not.toThrow();
      }
    }
  });
});
