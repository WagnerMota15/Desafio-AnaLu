import {
  CLINIC_OPERATORS,
  type AssumeConversationRequest,
  type Conversation,
  type ConversationFilter,
  type ListConversationsResponse,
  type ListMessagesResponse,
  type Message,
  type Operator,
  type ReleaseConversationRequest,
  type SendMessageRequest,
} from "@/contracts/inbox";
import {
  ConversationLockedError,
  NotFoundError,
  OwnershipRequiredError,
  ServiceUnavailableError,
  ValidationError,
} from "@/server/domain-errors";
import { createInitialSeed } from "@/server/seed";

export interface InboxServiceOptions {
  now?: () => Date;
  random?: () => number;
  failureRate?: number;
  simulatedDelayMs?: number | (() => number);
  seedDate?: Date;
}

export interface SendMessageOptions {
  forceFail?: boolean;
  skipDelay?: boolean;
}

const DEFAULT_FAILURE_RATE = 0.15;

function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function extractDigits(value: string): string {
  return value.replace(/\D/g, "");
}

function resolveOperator(operatorId: string, operatorName: string): Operator {
  const known = CLINIC_OPERATORS.find((op) => op.id === operatorId);
  if (known) {
    return known;
  }
  const [namePart, rolePart] = operatorName.split("—").map((s) => s.trim());
  return {
    id: operatorId,
    name: namePart || operatorName,
    role: rolePart || "Atendimento",
    displayName: operatorName,
  };
}

function cloneConversation(conversation: Conversation): Conversation {
  return {
    ...conversation,
    assignedOperator: conversation.assignedOperator
      ? { ...conversation.assignedOperator }
      : null,
  };
}

function cloneMessage(message: Message): Message {
  return { ...message };
}

export class InboxService {
  private readonly conversationsById = new Map<string, Conversation>();
  private readonly messagesByConversationId = new Map<string, Message[]>();
  private readonly idempotencyIndex = new Map<string, Message>();
  private readonly now: () => Date;
  private readonly random: () => number;
  private readonly failureRate: number;
  private readonly simulatedDelayMs: number | (() => number);
  private messageSeq = 0;

  constructor(options: InboxServiceOptions = {}) {
    this.now = options.now ?? (() => new Date());
    this.random = options.random ?? (() => Math.random());
    this.failureRate = options.failureRate ?? DEFAULT_FAILURE_RATE;
    this.simulatedDelayMs =
      options.simulatedDelayMs ??
      (() =>
        process.env.NODE_ENV === "test"
          ? 0
          : 300 + Math.floor(this.random() * 200));

    const seed = createInitialSeed(options.seedDate ?? this.now());
    for (const conv of seed.conversations) {
      this.conversationsById.set(conv.id, conv);
    }
    for (const [convId, messages] of seed.messagesByConversationId.entries()) {
      this.messagesByConversationId.set(convId, messages);
    }
  }

  private getConversationOrThrow(conversationId: string): Conversation {
    const conversation = this.conversationsById.get(conversationId);
    if (!conversation) {
      throw new NotFoundError("Conversa não encontrada.", { conversationId });
    }
    return conversation;
  }

  private getSortedConversations(): Conversation[] {
    return Array.from(this.conversationsById.values()).sort((a, b) => {
      const timeDiff = b.lastMessageAt.localeCompare(a.lastMessageAt);
      if (timeDiff !== 0) {
        return timeDiff;
      }
      return a.id.localeCompare(b.id);
    });
  }

  private assertTeamOwnership(
    conversation: Conversation,
    operatorId: string,
  ): asserts conversation is Conversation & { assignedOperator: Operator } {
    if (
      conversation.ownerType !== "team" ||
      conversation.assignedOperator?.id !== operatorId
    ) {
      throw new OwnershipRequiredError(
        "Você precisa assumir esta conversa antes de enviar mensagens.",
        {
          ownerType: conversation.ownerType,
          assignedOperator: conversation.assignedOperator
            ? { ...conversation.assignedOperator }
            : null,
        },
      );
    }
  }

  listConversations(query: {
    filter?: ConversationFilter;
    q?: string;
  }): ListConversationsResponse {
    const filter = query.filter ?? "all";
    const allSorted = this.getSortedConversations();

    const teamCount = allSorted.filter((c) => c.ownerType === "team").length;
    const agentCount = allSorted.length - teamCount;

    let filtered =
      filter === "all"
        ? allSorted
        : allSorted.filter((c) => c.ownerType === filter);

    if (query.q) {
      const normalizedQuery = normalizeSearchText(query.q.trim());
      const hasLetters = /[a-z]/.test(normalizedQuery);
      const digitQuery = extractDigits(query.q);
      const phoneDigitsQuery = digitQuery.replace(/^55(?=\d{2,11}$)/, "");

      filtered = filtered.filter((conv) => {
        const matchesName = normalizeSearchText(conv.patientName).includes(
          normalizedQuery,
        );
        const matchesRawPhone = conv.patientPhone
          .toLowerCase()
          .includes(normalizedQuery);
        const convDigits = extractDigits(conv.patientPhone);
        const matchesDigits =
          !hasLetters &&
          phoneDigitsQuery.length > 0 &&
          (convDigits.includes(phoneDigitsQuery) ||
            `55${convDigits}`.includes(digitQuery));

        return matchesName || matchesRawPhone || matchesDigits;
      });
    }

    return {
      data: filtered.map(cloneConversation),
      meta: {
        total: filtered.length,
        counts: {
          all: allSorted.length,
          team: teamCount,
          agent: agentCount,
        },
      },
    };
  }

  getConversationMessages(
    conversationId: string,
    query: { before?: string; limit?: number } = {},
  ): ListMessagesResponse {
    const conversation = this.getConversationOrThrow(conversationId);
    const allMessages = this.messagesByConversationId.get(conversationId) ?? [];
    const limit = query.limit ?? 30;

    let endIndex = allMessages.length;
    if (query.before) {
      const cursorIndex = allMessages.findIndex((m) => m.id === query.before);
      if (cursorIndex === -1) {
        throw new ValidationError(
          "Cursor de paginação inválido para esta conversa.",
          { before: query.before, conversationId },
        );
      }
      endIndex = cursorIndex;
    }

    const startIndex = Math.max(0, endIndex - limit);
    const slice = allMessages.slice(startIndex, endIndex);
    const hasMore = startIndex > 0;
    const firstMessage = slice[0];
    const nextCursor = hasMore && firstMessage ? firstMessage.id : null;

    return {
      data: {
        conversation: cloneConversation(conversation),
        messages: slice.map(cloneMessage),
      },
      meta: {
        nextCursor,
        hasMore,
      },
    };
  }

  markAsRead(conversationId: string): Conversation {
    const conversation = this.getConversationOrThrow(conversationId);
    conversation.unreadCount = 0;
    return cloneConversation(conversation);
  }

  assumeConversation(
    conversationId: string,
    payload: AssumeConversationRequest,
  ): Conversation {
    const conversation = this.getConversationOrThrow(conversationId);

    if (conversation.ownerType === "team" && conversation.assignedOperator) {
      if (conversation.assignedOperator.id === payload.operatorId) {
        return cloneConversation(conversation);
      }
      throw new ConversationLockedError(
        `Conversa já está em atendimento por ${conversation.assignedOperator.displayName}.`,
        { assignedOperator: { ...conversation.assignedOperator } },
      );
    }

    conversation.ownerType = "team";
    conversation.assignedOperator = resolveOperator(
      payload.operatorId,
      payload.operatorName,
    );
    conversation.isAgentTyping = false;
    conversation.needsHumanAttention = false;
    conversation.handoffReason = null;

    return cloneConversation(conversation);
  }

  releaseConversation(
    conversationId: string,
    payload: ReleaseConversationRequest,
  ): Conversation {
    const conversation = this.getConversationOrThrow(conversationId);

    if (conversation.ownerType === "agent") {
      return cloneConversation(conversation);
    }

    if (
      conversation.assignedOperator &&
      conversation.assignedOperator.id !== payload.operatorId
    ) {
      throw new ConversationLockedError(
        `Apenas ${conversation.assignedOperator.displayName} pode devolver esta conversa no momento.`,
        { assignedOperator: { ...conversation.assignedOperator } },
      );
    }

    conversation.ownerType = "agent";
    conversation.assignedOperator = null;
    conversation.isAgentTyping = false;

    return cloneConversation(conversation);
  }

  async sendMessage(
    conversationId: string,
    payload: SendMessageRequest,
    options: SendMessageOptions = {},
  ): Promise<{ message: Message; conversation: Conversation; deduplicated: boolean }> {
    const conversation = this.getConversationOrThrow(conversationId);

    const idempotencyKey = `${conversationId}:${payload.clientMessageId}`;
    const existingBeforeDelay = this.idempotencyIndex.get(idempotencyKey);
    if (existingBeforeDelay) {
      return {
        message: cloneMessage(existingBeforeDelay),
        conversation: cloneConversation(conversation),
        deduplicated: true,
      };
    }

    this.assertTeamOwnership(conversation, payload.operatorId);

    if (!options.skipDelay) {
      const delayMs =
        typeof this.simulatedDelayMs === "function"
          ? this.simulatedDelayMs()
          : this.simulatedDelayMs;
      if (delayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }

    const existingAfterDelay = this.idempotencyIndex.get(idempotencyKey);
    if (existingAfterDelay) {
      return {
        message: cloneMessage(existingAfterDelay),
        conversation: cloneConversation(conversation),
        deduplicated: true,
      };
    }
    this.assertTeamOwnership(conversation, payload.operatorId);

    const shouldFail =
      options.forceFail === true ||
      (options.forceFail !== false && this.random() < this.failureRate);

    if (shouldFail) {
      throw new ServiceUnavailableError(
        "Não foi possível enviar a mensagem. Tente novamente.",
        { clientMessageId: payload.clientMessageId },
      );
    }

    const createdAt = this.now().toISOString();
    const message: Message = {
      id: `${conversationId}-msg-live-${++this.messageSeq}`,
      conversationId,
      clientMessageId: payload.clientMessageId,
      senderType: "team",
      senderName: conversation.assignedOperator.name,
      content: payload.content,
      status: "sent",
      createdAt,
    };

    const messages = this.messagesByConversationId.get(conversationId) ?? [];
    messages.push(message);
    this.messagesByConversationId.set(conversationId, messages);
    this.idempotencyIndex.set(idempotencyKey, message);

    conversation.lastMessagePreview = message.content;
    conversation.lastMessageAt = message.createdAt;
    conversation.lastMessageSender = "team";
    conversation.unreadCount = 0;

    return {
      message: cloneMessage(message),
      conversation: cloneConversation(conversation),
      deduplicated: false,
    };
  }

  receiveSimulatedMessage(
    conversationId: string,
    payload: {
      senderType: "patient" | "agent";
      content: string;
      needsHumanAttention?: boolean;
      handoffReason?: string | null;
    },
  ): { message: Message; conversation: Conversation } {
    const conversation = this.getConversationOrThrow(conversationId);
    const createdAt = this.now().toISOString();

    const message: Message = {
      id: `${conversationId}-msg-sim-${++this.messageSeq}`,
      conversationId,
      clientMessageId: null,
      senderType: payload.senderType,
      senderName: payload.senderType === "agent" ? "Analu" : "Paciente",
      content: payload.content,
      status: "sent",
      createdAt,
    };

    const messages = this.messagesByConversationId.get(conversationId) ?? [];
    messages.push(message);
    this.messagesByConversationId.set(conversationId, messages);

    conversation.lastMessagePreview = message.content;
    conversation.lastMessageAt = message.createdAt;
    conversation.lastMessageSender = payload.senderType;

    if (payload.senderType === "patient") {
      conversation.unreadCount += 1;
    } else {
      conversation.isAgentTyping = false;
    }

    if (
      conversation.ownerType === "agent" &&
      payload.needsHumanAttention === true
    ) {
      conversation.needsHumanAttention = true;
      conversation.handoffReason =
        payload.handoffReason ?? "Analu solicitou apoio da equipe";
    }

    return {
      message: cloneMessage(message),
      conversation: cloneConversation(conversation),
    };
  }

  setAgentTyping(conversationId: string, isTyping: boolean): Conversation {
    const conversation = this.getConversationOrThrow(conversationId);
    conversation.isAgentTyping = isTyping;
    return cloneConversation(conversation);
  }
}

const globalForInbox = globalThis as typeof globalThis & {
  __analuInboxService?: InboxService;
};

export function getInboxService(): InboxService {
  if (!globalForInbox.__analuInboxService) {
    globalForInbox.__analuInboxService = new InboxService();
  }
  return globalForInbox.__analuInboxService;
}

export function resetInboxService(options?: InboxServiceOptions): InboxService {
  globalForInbox.__analuInboxService = new InboxService(options);
  return globalForInbox.__analuInboxService;
}
