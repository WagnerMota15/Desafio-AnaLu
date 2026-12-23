import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CLINIC_OPERATORS } from "@/contracts/inbox";
import {
  ClinicTrafficSimulator,
  InboxEventBus,
} from "@/server/event-bus";
import { InboxService } from "@/server/inbox-service";

const CARLA = CLINIC_OPERATORS[0]!;
const FIXED_NOW = new Date("2026-04-01T15:00:00.000Z");

describe("InboxEventBus", () => {
  it("atribui eventSeq monotônico, notifica subscribers e suporta getEventsAfter", () => {
    const bus = new InboxEventBus({ maxBufferSize: 200 });
    const receivedSeqs: number[] = [];

    const unsubscribe = bus.subscribe((event) => {
      receivedSeqs.push(event.eventSeq);
    });

    const e1 = bus.publish({
      type: "agent:typing",
      payload: { conversationId: "conv-001", isTyping: true },
    });
    const e2 = bus.publish({
      type: "agent:typing",
      payload: { conversationId: "conv-001", isTyping: false },
    });

    unsubscribe();

    const e3 = bus.publish({
      type: "agent:typing",
      payload: { conversationId: "conv-002", isTyping: true },
    });

    expect(e1.eventSeq).toBe(1);
    expect(e2.eventSeq).toBe(2);
    expect(e3.eventSeq).toBe(3);
    expect(receivedSeqs).toEqual([1, 2]);
    expect(bus.getLatestSeq()).toBe(3);

    const sync = bus.getEventsAfter(1);
    expect(sync.events.map((e) => e.eventSeq)).toEqual([2, 3]);
    expect(sync.latestSeq).toBe(3);
    expect(sync.truncated).toBe(false);
  });

  it("respeita maxBufferSize e sinaliza truncated quando eventos antigos foram descartados", () => {
    const bus = new InboxEventBus({ maxBufferSize: 3 });

    for (let i = 1; i <= 5; i++) {
      bus.publish({
        type: "agent:typing",
        payload: { conversationId: `conv-00${i}`, isTyping: true },
      });
    }

    const syncFromOne = bus.getEventsAfter(1);
    expect(syncFromOne.events.map((e) => e.eventSeq)).toEqual([3, 4, 5]);
    expect(syncFromOne.truncated).toBe(true);

    const syncFromTwo = bus.getEventsAfter(2);
    expect(syncFromTwo.events.map((e) => e.eventSeq)).toEqual([3, 4, 5]);
    expect(syncFromTwo.truncated).toBe(false);
  });
});

describe("ClinicTrafficSimulator", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("emite mensagem de paciente, agent:typing true e resposta da Analu após 2,5s", () => {
    const service = new InboxService({
      seedDate: FIXED_NOW,
      simulatedDelayMs: 0,
    });
    const bus = new InboxEventBus();
    const events: string[] = [];

    bus.subscribe((event) => {
      events.push(event.type);
    });

    const simulator = new ClinicTrafficSimulator({
      service,
      bus,
      random: () => 0,
      typingDurationMs: 2_500,
    });

    simulator.triggerTick();
    expect(events).toEqual(["message:new", "agent:typing"]);

    vi.advanceTimersByTime(2_500);
    expect(events).toEqual([
      "message:new",
      "agent:typing",
      "agent:typing",
      "message:new",
    ]);

    simulator.stop();
  });

  it("não envia resposta da Analu se um atendente assumir durante a digitação", () => {
    const service = new InboxService({
      seedDate: FIXED_NOW,
      simulatedDelayMs: 0,
    });
    const bus = new InboxEventBus();
    const published: Array<{ type: string; conversationId: string }> = [];

    bus.subscribe((event) => {
      if (event.type === "agent:typing") {
        published.push({
          type: event.type,
          conversationId: event.payload.conversationId,
        });
      } else if (event.type === "message:new") {
        published.push({
          type: `${event.type}:${event.payload.message.senderType}`,
          conversationId: event.payload.conversation.id,
        });
      }
    });

    const simulator = new ClinicTrafficSimulator({
      service,
      bus,
      random: () => 0,
      typingDurationMs: 2_500,
    });

    simulator.triggerTick();
    const targetId = published[0]!.conversationId;

    service.assumeConversation(targetId, {
      operatorId: CARLA.id,
      operatorName: CARLA.displayName,
    });

    vi.advanceTimersByTime(3_000);
    expect(published).toHaveLength(2);
    expect(published.some((e) => e.type === "message:new:agent")).toBe(false);

    simulator.stop();
  });
});
