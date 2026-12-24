import type { Conversation, Message, SseEvent } from "@/contracts/inbox";
import { getInboxService, type InboxService } from "@/server/inbox-service";

export type SseEventInput =
  | {
      type: "message:new";
      payload: { conversation: Conversation; message: Message };
    }
  | {
      type: "agent:typing";
      payload: { conversationId: string; isTyping: boolean };
    }
  | {
      type: "conversation:updated";
      payload: { conversation: Conversation };
    };

export type SseListener = (event: SseEvent) => void;

export interface EventBusOptions {
  maxBufferSize?: number;
  now?: () => Date;
}

const DEFAULT_MAX_BUFFER_SIZE = 200;

export class InboxEventBus {
  private eventSeq = 0;
  private readonly buffer: SseEvent[] = [];
  private readonly listeners = new Set<SseListener>();
  private readonly maxBufferSize: number;
  private readonly now: () => Date;

  constructor(options: EventBusOptions = {}) {
    this.maxBufferSize = options.maxBufferSize ?? DEFAULT_MAX_BUFFER_SIZE;
    this.now = options.now ?? (() => new Date());
  }

  publish(input: SseEventInput): SseEvent {
    const eventSeq = ++this.eventSeq;
    const timestamp = this.now().toISOString();
    let event: SseEvent;

    switch (input.type) {
      case "message:new":
        event = {
          eventSeq,
          timestamp,
          type: "message:new",
          payload: input.payload,
        };
        break;
      case "agent:typing":
        event = {
          eventSeq,
          timestamp,
          type: "agent:typing",
          payload: input.payload,
        };
        break;
      case "conversation:updated":
        event = {
          eventSeq,
          timestamp,
          type: "conversation:updated",
          payload: input.payload,
        };
        break;
    }

    this.buffer.push(event);
    if (this.buffer.length > this.maxBufferSize) {
      this.buffer.shift();
    }

    for (const listener of this.listeners) {
      listener(event);
    }

    return event;
  }

  subscribe(listener: SseListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getEventsAfter(afterSeq: number): {
    events: SseEvent[];
    latestSeq: number;
    truncated: boolean;
  } {
    const firstBufferedSeq = this.buffer[0]?.eventSeq;
    const truncated =
      afterSeq > 0 &&
      firstBufferedSeq !== undefined &&
      firstBufferedSeq > afterSeq + 1;

    const events = this.buffer.filter((event) => event.eventSeq > afterSeq);
    return {
      events,
      latestSeq: this.eventSeq,
      truncated,
    };
  }

  getLatestSeq(): number {
    return this.eventSeq;
  }
}

const SIMULATED_PATIENT_PROMPTS = [
  "Oi! Gostaria de confirmar se o meu exame sai hoje ainda.",
  "Boa tarde, consigo antecipar minha consulta desta semana?",
  "Vocês aceitam cartão de débito para consulta particular?",
  "Acabei de chegar na recepção, tudo certo para o atendimento?",
  "Qual o endereço certinho da clínica e tem estacionamento?",
  "Preciso reagendar meu horário de amanhã para a próxima terça.",
] as const;

const SIMULATED_AGENT_REPLIES = [
  "Olá! Recebi sua mensagem aqui. Já estou consultando os detalhes no sistema da clínica.",
  "Temos horários disponíveis na terça às 09h30 e às 15h00. Qual fica melhor para você?",
  "Sim, aceitamos débito, crédito e PIX. Se precisar, posso transferir para a recepção finalizar.",
  "Seu atendimento está confirmado! Nossa equipe já foi avisada.",
] as const;

const SIMULATED_HANDOFF_REPLY =
  "Entendi! Este assunto precisa de validação humana. Já sinalizei nossa equipe para assumir seu atendimento.";

export interface SimulatorOptions {
  service: InboxService;
  bus: InboxEventBus;
  random?: () => number;
  minIntervalMs?: number;
  maxIntervalMs?: number;
  typingDurationMs?: number;
}

export class ClinicTrafficSimulator {
  private readonly service: InboxService;
  private readonly bus: InboxEventBus;
  private readonly random: () => number;
  private readonly minIntervalMs: number;
  private readonly maxIntervalMs: number;
  private readonly typingDurationMs: number;
  private running = false;
  private loopTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly pendingTimers = new Set<ReturnType<typeof setTimeout>>();

  constructor(options: SimulatorOptions) {
    this.service = options.service;
    this.bus = options.bus;
    this.random = options.random ?? (() => Math.random());
    this.minIntervalMs = options.minIntervalMs ?? 10_000;
    this.maxIntervalMs = options.maxIntervalMs ?? 15_000;
    this.typingDurationMs = options.typingDurationMs ?? 2_500;
  }

  start(): void {
    if (this.running) {
      return;
    }
    this.running = true;
    this.scheduleNextTick();
  }

  stop(): void {
    this.running = false;
    if (this.loopTimer) {
      clearTimeout(this.loopTimer);
      this.loopTimer = null;
    }
    for (const timer of this.pendingTimers) {
      clearTimeout(timer);
    }
    this.pendingTimers.clear();
  }

  private scheduleNextTick(): void {
    if (!this.running) {
      return;
    }
    const span = Math.max(0, this.maxIntervalMs - this.minIntervalMs);
    const delay = this.minIntervalMs + Math.floor(this.random() * span);
    this.loopTimer = setTimeout(() => {
      this.triggerTick();
      this.scheduleNextTick();
    }, delay);
  }

  triggerTick(): void {
    const allConversations = this.service.listConversations({
      filter: "all",
    }).data;
    if (allConversations.length === 0) {
      return;
    }

    const topSliceSize = Math.min(15, allConversations.length);
    const pickFromTop =
      allConversations.length <= 15 || this.random() < 0.5;
    const pool = pickFromTop
      ? allConversations.slice(0, topSliceSize)
      : allConversations.slice(topSliceSize);

    const target = pool[Math.floor(this.random() * pool.length)];
    const patientContent =
      SIMULATED_PATIENT_PROMPTS[
        Math.floor(this.random() * SIMULATED_PATIENT_PROMPTS.length)
      ];
    if (!target || !patientContent) {
      return;
    }

    const received = this.service.receiveSimulatedMessage(target.id, {
      senderType: "patient",
      content: patientContent,
    });

    this.bus.publish({
      type: "message:new",
      payload: {
        conversation: received.conversation,
        message: received.message,
      },
    });

    if (received.conversation.ownerType !== "agent") {
      return;
    }

    const typingConv = this.service.setAgentTyping(target.id, true);
    this.bus.publish({
      type: "agent:typing",
      payload: {
        conversationId: typingConv.id,
        isTyping: true,
      },
    });

    const replyTimer = setTimeout(() => {
      this.pendingTimers.delete(replyTimer);

      const current = this.service.getConversationMessages(target.id, {
        limit: 1,
      }).data.conversation;
      if (current.ownerType !== "agent") {
        return;
      }

      const shouldRequestHuman = this.random() < 0.2;
      const agentContent = shouldRequestHuman
        ? SIMULATED_HANDOFF_REPLY
        : SIMULATED_AGENT_REPLIES[
            Math.floor(this.random() * SIMULATED_AGENT_REPLIES.length)
          ];
      if (!agentContent) {
        return;
      }

      const agentReply = this.service.receiveSimulatedMessage(target.id, {
        senderType: "agent",
        content: agentContent,
        ...(shouldRequestHuman
          ? {
              needsHumanAttention: true,
              handoffReason: "Analu sinalizou necessidade de atendimento humano",
            }
          : {}),
      });

      this.bus.publish({
        type: "agent:typing",
        payload: {
          conversationId: target.id,
          isTyping: false,
        },
      });
      this.bus.publish({
        type: "message:new",
        payload: {
          conversation: agentReply.conversation,
          message: agentReply.message,
        },
      });
    }, this.typingDurationMs);

    this.pendingTimers.add(replyTimer);
  }
}

const globalForBus = globalThis as typeof globalThis & {
  __analuEventBus?: InboxEventBus;
  __analuSimulator?: ClinicTrafficSimulator;
};

export function getEventBus(): InboxEventBus {
  if (!globalForBus.__analuEventBus) {
    globalForBus.__analuEventBus = new InboxEventBus();
  }
  return globalForBus.__analuEventBus;
}

export function ensureSimulatorStarted(): void {
  if (
    process.env.NODE_ENV === "test" ||
    process.env.DISABLE_SIMULATOR === "true"
  ) {
    return;
  }

  if (!globalForBus.__analuSimulator) {
    globalForBus.__analuSimulator = new ClinicTrafficSimulator({
      service: getInboxService(),
      bus: getEventBus(),
    });
  }
  globalForBus.__analuSimulator.start();
}

export function resetEventBus(options?: EventBusOptions): InboxEventBus {
  if (globalForBus.__analuSimulator) {
    globalForBus.__analuSimulator.stop();
    globalForBus.__analuSimulator = undefined;
  }
  globalForBus.__analuEventBus = new InboxEventBus(options);
  return globalForBus.__analuEventBus;
}
