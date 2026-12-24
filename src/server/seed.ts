import {
  CLINIC_OPERATORS,
  type Conversation,
  type Message,
  type MessageSenderType,
  type Operator,
} from "@/contracts/inbox";

export interface SeedDataset {
  conversations: Conversation[];
  messagesByConversationId: Map<string, Message[]>;
}

const DEFAULT_SEED = 20260401;
const TOTAL_CONVERSATIONS = 500;

const FIRST_NAMES = [
  "Ana",
  "Beatriz",
  "Bruno",
  "Camila",
  "Carlos",
  "Carolina",
  "Daniel",
  "Eduarda",
  "Felipe",
  "Fernanda",
  "Gabriel",
  "Gabriela",
  "Gustavo",
  "Helena",
  "Henrique",
  "Isabela",
  "João",
  "Juliana",
  "Larissa",
  "Leonardo",
  "Lucas",
  "Mariana",
  "Mateus",
  "Natália",
  "Rafael",
] as const;

const LAST_NAMES = [
  "Almeida",
  "Barbosa",
  "Cardoso",
  "Carvalho",
  "Castro",
  "Costa",
  "Dias",
  "Duarte",
  "Ferreira",
  "Freitas",
  "Gomes",
  "Lima",
  "Machado",
  "Martins",
  "Melo",
  "Mendes",
  "Monteiro",
  "Moraes",
  "Moreira",
  "Nogueira",
  "Oliveira",
  "Pereira",
  "Ribeiro",
  "Rocha",
  "Souza",
] as const;

const PATIENT_MESSAGES = [
  "Olá, gostaria de agendar uma consulta com o Dr. Ricardo para esta semana.",
  "Bom dia! Vocês atendem pelo convênio Unimed?",
  "Preciso remarcar meu retorno de quinta-feira para o período da tarde.",
  "Qual o valor da consulta particular de dermatologia?",
  "Já enviei a foto da guia do convênio por aqui, receberam?",
  "Preciso fazer jejum antes do exame de sangue de amanhã?",
  "Oi, tudo bem? Confirmo minha presença para amanhã às 14h30.",
  "Gostaria de falar com a recepção sobre o resultado do meu exame.",
  "Tem horário disponível para sexta-feira pela manhã?",
  "Estou com uma dúvida sobre a receita que o médico passou ontem.",
] as const;

const AGENT_MESSAGES = [
  "Olá! Sou a Analu, assistente da clínica. Vou verificar os horários disponíveis para você.",
  "Sim, atendemos esse convênio! Pode me informar seu nome completo e número da carteirinha?",
  "Perfeito, horário remarcado! Você receberá a confirmação por aqui um dia antes.",
  "Para esse exame recomendamos jejum de 8 horas, mantendo a ingestão normal de água.",
  "Recebemos sua solicitação. Caso prefira, posso transferir para nossa equipe da recepção.",
  "Consulta confirmada! Chegue com 15 minutos de antecedência, por favor.",
  "Temos horários livres às 09h00 e às 10h30 na sexta-feira. Qual prefere?",
  "Vou encaminhar sua dúvida para a equipe de atendimento dar seguimento.",
] as const;

const TEAM_MESSAGES = [
  "Olá! Aqui é da recepção da clínica, já estou verificando sua solicitação.",
  "Confirmado! Deixei seu agendamento reservado no sistema para o horário combinado.",
  "Acabei de atualizar sua guia no cadastro. Qualquer dúvida estou por aqui.",
  "Prontinho, seu laudo já foi liberado no portal do paciente.",
  "Pode comparecer no horário normal, sua autorização já está aprovada.",
] as const;

export function createSeededRandom(seed: number = DEFAULT_SEED): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildUniquePatientNames(count: number, rand: () => number): string[] {
  const pool: string[] = [];
  for (const first of FIRST_NAMES) {
    for (const last of LAST_NAMES) {
      pool.push(`${first} ${last}`);
    }
  }
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const current = pool[i];
    const swapTarget = pool[j];
    if (current !== undefined && swapTarget !== undefined) {
      pool[i] = swapTarget;
      pool[j] = current;
    }
  }
  return pool.slice(0, count);
}

function buildClinicPhone(index: number): string {
  const suffix = String(1000 + index).padStart(4, "0");
  return `(79) 90000-${suffix}`;
}

function pickFrom<T>(items: readonly T[], rand: () => number): T {
  const selected = items[Math.floor(rand() * items.length)];
  if (selected === undefined) {
    throw new Error("Lista de seed vazia.");
  }
  return selected;
}

function generateConversationMessages(params: {
  conversationId: string;
  count: number;
  endTimeMs: number;
  spanDays: number;
  assignedOperator: Operator | null;
  rand: () => number;
}): Message[] {
  const {
    conversationId,
    count,
    endTimeMs,
    spanDays,
    assignedOperator,
    rand,
  } = params;

  const totalSpanMs = spanDays * 24 * 60 * 60 * 1000;
  const startTimeMs = endTimeMs - totalSpanMs;
  const stepMs = count > 1 ? Math.floor(totalSpanMs / (count - 1)) : 0;

  const messages: Message[] = [];

  for (let idx = 0; idx < count; idx++) {
    const isLast = idx === count - 1;
    const jitter = isLast ? 0 : Math.floor((rand() - 0.5) * Math.min(stepMs * 0.4, 180_000));
    const rawTime = idx === 0 ? startTimeMs : isLast ? endTimeMs : startTimeMs + idx * stepMs + jitter;
    const previousMessage = idx > 0 ? messages[idx - 1] : undefined;
    const prevTime = previousMessage
      ? new Date(previousMessage.createdAt).getTime()
      : 0;
    const safeTimeMs = Math.min(endTimeMs, Math.max(prevTime + 1_000, rawTime));

    let senderType: MessageSenderType;
    let senderName: string;
    let content: string;

    if (idx % 2 === 0) {
      senderType = "patient";
      senderName = "Paciente";
      content = pickFrom(PATIENT_MESSAGES, rand);
    } else if (assignedOperator && idx >= count - 3) {
      senderType = "team";
      senderName = assignedOperator.name;
      content = pickFrom(TEAM_MESSAGES, rand);
    } else {
      senderType = "agent";
      senderName = "Analu";
      content = pickFrom(AGENT_MESSAGES, rand);
    }

    messages.push({
      id: `${conversationId}-msg-${String(idx + 1).padStart(4, "0")}`,
      conversationId,
      clientMessageId: null,
      senderType,
      senderName,
      content,
      status: "sent",
      createdAt: new Date(safeTimeMs).toISOString(),
    });
  }

  return messages;
}

export function createInitialSeed(now: Date = new Date()): SeedDataset {
  const rand = createSeededRandom(DEFAULT_SEED);
  const patientNames = buildUniquePatientNames(TOTAL_CONVERSATIONS, rand);
  const baseTimeMs = now.getTime();

  const conversations: Conversation[] = [];
  const messagesByConversationId = new Map<string, Message[]>();

  let currentEndTimeMs = baseTimeMs - 45_000;

  for (let i = 0; i < TOTAL_CONVERSATIONS; i++) {
    const id = `conv-${String(i + 1).padStart(3, "0")}`;
    const patientName = patientNames[i] ?? `Paciente ${i + 1}`;
    const patientPhone = buildClinicPhone(i);

    const isTeamOwned = i % 5 === 1;
    const assignedOperator: Operator | null = isTeamOwned
      ? (CLINIC_OPERATORS[Math.floor(i / 5) % CLINIC_OPERATORS.length] ?? null)
      : null;

    const hasUnread = i % 7 === 0 || (i < 10 && i % 4 === 2);
    const isLongHistory = i < 5;
    const rawMessageCount = isLongHistory
      ? 90 + Math.floor(rand() * 31)
      : 4 + Math.floor(rand() * 7);
    const messageCount =
      hasUnread && rawMessageCount % 2 === 0
        ? rawMessageCount + 1
        : rawMessageCount;
    const spanDays = isLongHistory ? 5 : 1 + Math.floor(rand() * 3);

    const messages = generateConversationMessages({
      conversationId: id,
      count: messageCount,
      endTimeMs: currentEndTimeMs,
      spanDays,
      assignedOperator,
      rand,
    });

    const lastMessage = messages[messages.length - 1];
    if (!lastMessage) {
      throw new Error(`Conversa ${id} gerada sem mensagens.`);
    }
    const unreadCount =
      hasUnread && lastMessage.senderType === "patient"
        ? 1 + Math.floor(rand() * 5)
        : 0;

    const needsHumanAttention = !isTeamOwned && (i === 0 || i === 2 || i === 7);
    const handoffReasons = [
      "Paciente solicitou falar com um atendente",
      "Assunto clínico sensível — confirmar com a equipe",
      "Analu solicitou apoio da recepção",
    ] as const;
    const handoffReason = needsHumanAttention
      ? handoffReasons[i % handoffReasons.length] ?? null
      : null;

    conversations.push({
      id,
      patientName,
      patientPhone,
      ownerType: isTeamOwned ? "team" : "agent",
      assignedOperator,
      unreadCount,
      lastMessagePreview: lastMessage.content,
      lastMessageAt: lastMessage.createdAt,
      lastMessageSender: lastMessage.senderType,
      isAgentTyping: false,
      needsHumanAttention,
      handoffReason,
    });

    messagesByConversationId.set(id, messages);

    const gapMs = (2 + Math.floor(rand() * 8)) * 60_000;
    currentEndTimeMs -= gapMs;
  }

  return {
    conversations,
    messagesByConversationId,
  };
}
