import { describe, expect, it } from "vitest";
import { CLINIC_OPERATORS } from "@/contracts/inbox";
import {
  ConversationLockedError,
  NotFoundError,
  OwnershipRequiredError,
  ServiceUnavailableError,
  ValidationError,
} from "@/server/domain-errors";
import { InboxService } from "@/server/inbox-service";

const CARLA = CLINIC_OPERATORS[0]!;
const MARCOS = CLINIC_OPERATORS[1]!;
const FIXED_NOW = new Date("2026-04-01T15:00:00.000Z");

function createTestService(overrides?: {
  now?: () => Date;
  random?: () => number;
  failureRate?: number;
}) {
  let tick = 0;
  return new InboxService({
    seedDate: FIXED_NOW,
    now:
      overrides?.now ??
      (() => new Date(FIXED_NOW.getTime() + ++tick * 1_000)),
    random: overrides?.random ?? (() => 0.99),
    failureRate: overrides?.failureRate ?? 0.15,
    simulatedDelayMs: 0,
  });
}

describe("InboxService", () => {
  describe("listConversations", () => {
    it("retorna 500 conversas ordenadas por lastMessageAt desc e contadores por aba", () => {
      const service = createTestService();
      const result = service.listConversations({ filter: "all" });

      expect(result.data).toHaveLength(500);
      expect(result.meta.total).toBe(500);
      expect(result.meta.counts).toEqual({
        all: 500,
        team: 100,
        agent: 400,
      });

      const teamResult = service.listConversations({ filter: "team" });
      expect(teamResult.data).toHaveLength(100);
      expect(teamResult.data.every((c) => c.ownerType === "team")).toBe(true);
      expect(teamResult.meta.counts.all).toBe(500);

      const agentResult = service.listConversations({ filter: "agent" });
      expect(agentResult.data).toHaveLength(400);
      expect(agentResult.data.every((c) => c.ownerType === "agent")).toBe(true);
    });

    it("filtra por nome sem acento/case e por telefone com ou sem máscara", () => {
      const service = createTestService();
      const sample = service.listConversations({ filter: "all" }).data[0]!;

      const byPhoneDigits = service.listConversations({
        filter: "all",
        q: sample.patientPhone.replace(/\D/g, "").slice(-4),
      });
      expect(byPhoneDigits.data.some((c) => c.id === sample.id)).toBe(true);

      const joaoResults = service.listConversations({
        filter: "all",
        q: "joao",
      });
      expect(joaoResults.data.length).toBeGreaterThan(0);
      expect(
        joaoResults.data.every((c) =>
          c.patientName
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .includes("joao"),
        ),
      ).toBe(true);
    });
  });

  describe("getConversationMessages & markAsRead", () => {
    it("pagina histórico para cima com cursor before sem sobreposição e sem pular mensagens", () => {
      const service = createTestService();

      const page1 = service.getConversationMessages("conv-001", { limit: 30 });
      expect(page1.data.conversation.id).toBe("conv-001");
      expect(page1.data.messages).toHaveLength(30);
      expect(page1.meta.hasMore).toBe(true);
      expect(page1.meta.nextCursor).toBe(page1.data.messages[0]!.id);

      const page2 = service.getConversationMessages("conv-001", {
        before: page1.meta.nextCursor!,
        limit: 30,
      });
      expect(page2.data.messages).toHaveLength(30);
      const p1Ids = new Set(page1.data.messages.map((m) => m.id));
      expect(page2.data.messages.some((m) => p1Ids.has(m.id))).toBe(false);

      const lastMsgP2 = page2.data.messages[page2.data.messages.length - 1]!;
      const firstMsgP1 = page1.data.messages[0]!;
      expect(new Date(lastMsgP2.createdAt).getTime()).toBeLessThanOrEqual(
        new Date(firstMsgP1.createdAt).getTime(),
      );

      let cursor = page2.meta.nextCursor;
      let hasMore = page2.meta.hasMore;
      let totalLoaded = page1.data.messages.length + page2.data.messages.length;

      while (hasMore && cursor) {
        const nextPage = service.getConversationMessages("conv-001", {
          before: cursor,
          limit: 30,
        });
        totalLoaded += nextPage.data.messages.length;
        cursor = nextPage.meta.nextCursor;
        hasMore = nextPage.meta.hasMore;
      }

      expect(hasMore).toBe(false);
      expect(cursor).toBeNull();
      expect(totalLoaded).toBeGreaterThanOrEqual(90);
    });

    it("lança NotFoundError para conversa inexistente e ValidationError para cursor inválido", () => {
      const service = createTestService();

      expect(() =>
        service.getConversationMessages("conv-inexistente", { limit: 30 }),
      ).toThrow(NotFoundError);

      expect(() =>
        service.getConversationMessages("conv-001", {
          before: "msg-inexistente",
          limit: 30,
        }),
      ).toThrow(ValidationError);
    });

    it("markAsRead zera unreadCount e lança NotFoundError se conversa não existir", () => {
      const service = createTestService();
      const unread = service
        .listConversations({ filter: "all" })
        .data.find((c) => c.unreadCount > 0)!;

      const updated = service.markAsRead(unread.id);
      expect(updated.unreadCount).toBe(0);

      expect(() => service.markAsRead("conv-inexistente")).toThrow(
        NotFoundError,
      );
    });
  });

  describe("assumeConversation & releaseConversation", () => {
    it("assume conversa do agente, mantém idempotência para o mesmo operador e bloqueia outro com 409", () => {
      const service = createTestService();
      const agentConv = service
        .listConversations({ filter: "agent" })
        .data[0]!;

      const assumed = service.assumeConversation(agentConv.id, {
        operatorId: CARLA.id,
        operatorName: CARLA.displayName,
      });
      expect(assumed.ownerType).toBe("team");
      expect(assumed.assignedOperator?.id).toBe(CARLA.id);
      expect(assumed.isAgentTyping).toBe(false);

      const idempotent = service.assumeConversation(agentConv.id, {
        operatorId: CARLA.id,
        operatorName: CARLA.displayName,
      });
      expect(idempotent.ownerType).toBe("team");
      expect(idempotent.assignedOperator?.id).toBe(CARLA.id);

      expect(() =>
        service.assumeConversation(agentConv.id, {
          operatorId: MARCOS.id,
          operatorName: MARCOS.displayName,
        }),
      ).toThrow(ConversationLockedError);
    });

    it("devolve conversa ao agente, mantém idempotência se já com agente e bloqueia outro operador", () => {
      const service = createTestService();
      const agentConv = service
        .listConversations({ filter: "agent" })
        .data[0]!;

      const alreadyAgent = service.releaseConversation(agentConv.id, {
        operatorId: CARLA.id,
      });
      expect(alreadyAgent.ownerType).toBe("agent");

      service.assumeConversation(agentConv.id, {
        operatorId: CARLA.id,
        operatorName: CARLA.displayName,
      });

      expect(() =>
        service.releaseConversation(agentConv.id, {
          operatorId: MARCOS.id,
        }),
      ).toThrow(ConversationLockedError);

      const released = service.releaseConversation(agentConv.id, {
        operatorId: CARLA.id,
      });
      expect(released.ownerType).toBe("agent");
      expect(released.assignedOperator).toBeNull();
    });
  });

  describe("sendMessage", () => {
    it("exige posse do atendente antes de enviar", async () => {
      const service = createTestService();
      const agentConv = service
        .listConversations({ filter: "agent" })
        .data[0]!;

      await expect(
        service.sendMessage(agentConv.id, {
          clientMessageId: "client-1",
          content: "Olá!",
          operatorId: CARLA.id,
        }),
      ).rejects.toThrow(OwnershipRequiredError);
    });

    it("envia mensagem, atualiza preview/topo e garante idempotência sem duplicar no retry", async () => {
      const service = createTestService();
      const olderAgentConv = service
        .listConversations({ filter: "agent" })
        .data[20]!;

      service.assumeConversation(olderAgentConv.id, {
        operatorId: CARLA.id,
        operatorName: CARLA.displayName,
      });

      await expect(
        service.sendMessage(
          olderAgentConv.id,
          {
            clientMessageId: "client-retry-1",
            content: "Seu exame ficou pronto!",
            operatorId: CARLA.id,
          },
          { forceFail: true },
        ),
      ).rejects.toThrow(ServiceUnavailableError);

      const afterFailureMsgs = service.getConversationMessages(
        olderAgentConv.id,
        { limit: 10 },
      ).data.messages;
      expect(
        afterFailureMsgs.some((m) => m.clientMessageId === "client-retry-1"),
      ).toBe(false);

      const sent = await service.sendMessage(
        olderAgentConv.id,
        {
          clientMessageId: "client-retry-1",
          content: "Seu exame ficou pronto!",
          operatorId: CARLA.id,
        },
        { forceFail: false },
      );

      expect(sent.message.content).toBe("Seu exame ficou pronto!");
      expect(sent.message.status).toBe("sent");
      expect(sent.message.senderType).toBe("team");
      expect(sent.conversation.lastMessagePreview).toBe(
        "Seu exame ficou pronto!",
      );

      const topList = service.listConversations({ filter: "all" }).data;
      expect(topList[0]!.id).toBe(olderAgentConv.id);

      const duplicate = await service.sendMessage(
        olderAgentConv.id,
        {
          clientMessageId: "client-retry-1",
          content: "Seu exame ficou pronto!",
          operatorId: CARLA.id,
        },
        { forceFail: true },
      );
      expect(duplicate.message.id).toBe(sent.message.id);

      const finalMsgs = service.getConversationMessages(olderAgentConv.id, {
        limit: 50,
      }).data.messages;
      const matching = finalMsgs.filter(
        (m) => m.clientMessageId === "client-retry-1",
      );
      expect(matching).toHaveLength(1);
    });

    it("aplica falha ~15% quando random < failureRate", async () => {
      const service = createTestService({
        random: () => 0.05,
        failureRate: 0.15,
      });
      const conv = service.listConversations({ filter: "agent" }).data[0]!;
      service.assumeConversation(conv.id, {
        operatorId: CARLA.id,
        operatorName: CARLA.displayName,
      });

      await expect(
        service.sendMessage(conv.id, {
          clientMessageId: "client-rand-fail",
          content: "Teste de falha",
          operatorId: CARLA.id,
        }),
      ).rejects.toThrow(ServiceUnavailableError);
    });
  });

  describe("receiveSimulatedMessage & setAgentTyping", () => {
    it("registra mensagem recebida de paciente, incrementa unreadCount e controla typing do agente", () => {
      const service = createTestService();
      const target = service.listConversations({ filter: "agent" }).data[15]!;
      const initialUnread = target.unreadCount;

      const typingConv = service.setAgentTyping(target.id, true);
      expect(typingConv.isAgentTyping).toBe(true);

      const received = service.receiveSimulatedMessage(target.id, {
        senderType: "patient",
        content: "Conseguiram confirmar meu horário?",
      });
      expect(received.conversation.unreadCount).toBe(initialUnread + 1);
      expect(received.conversation.lastMessagePreview).toBe(
        "Conseguiram confirmar meu horário?",
      );

      const top = service.listConversations({ filter: "all" }).data[0]!;
      expect(top.id).toBe(target.id);

      const agentReply = service.receiveSimulatedMessage(target.id, {
        senderType: "agent",
        content: "Horário confirmado para amanhã às 10h!",
      });
      expect(agentReply.conversation.isAgentTyping).toBe(false);
    });
  });

  describe("regressões de busca e idempotência", () => {
    it("não casa dígitos genéricos quando busca tem letras (ex.: 'ana 9') e suporta DDI +55 no telefone", () => {
      const service = createTestService();
      const mixedResult = service.listConversations({
        filter: "all",
        q: "ana 9",
      });
      expect(mixedResult.data.length).toBeLessThan(10);

      const ddiResult = service.listConversations({
        filter: "all",
        q: "+55 79 90000-1000",
      });
      expect(ddiResult.data.length).toBeGreaterThanOrEqual(1);
      expect(
        ddiResult.data.some((c) => c.patientPhone === "(79) 90000-1000"),
      ).toBe(true);
    });

    it("retorna mensagem deduplicada mesmo se a conversa tiver sido devolvida ao agente após o envio original", async () => {
      const service = createTestService();
      const conv = service.listConversations({ filter: "agent" }).data[0]!;
      service.assumeConversation(conv.id, {
        operatorId: CARLA.id,
        operatorName: CARLA.displayName,
      });

      const first = await service.sendMessage(
        conv.id,
        {
          clientMessageId: "client-idem-after-release",
          content: "Mensagem já entregue",
          operatorId: CARLA.id,
        },
        { forceFail: false },
      );

      service.releaseConversation(conv.id, { operatorId: CARLA.id });

      const retry = await service.sendMessage(
        conv.id,
        {
          clientMessageId: "client-idem-after-release",
          content: "Mensagem já entregue",
          operatorId: CARLA.id,
        },
        { forceFail: false },
      );
      expect(retry.deduplicated).toBe(true);
      expect(retry.message.id).toBe(first.message.id);
    });
  });
});
