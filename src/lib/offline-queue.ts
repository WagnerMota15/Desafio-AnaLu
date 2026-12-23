import type { Operator } from "@/contracts/inbox";

export const OFFLINE_QUEUE_STORAGE_KEY = "analu:offline-queue";
const OFFLINE_QUEUE_CHANGE_EVENT = "analu:offline-queue-change";
const EMPTY_QUEUE: QueuedOutgoingMessage[] = [];

let cachedRawQueue: string | null = null;
let cachedParsedQueue: QueuedOutgoingMessage[] = EMPTY_QUEUE;

export interface QueuedOutgoingMessage {
  clientMessageId: string;
  conversationId: string;
  content: string;
  operator: Operator;
  createdAt: string;
  status?: "queued" | "failed";
  attempts?: number;
}

export function getOfflineQueueSnapshot(): QueuedOutgoingMessage[] {
  if (typeof window === "undefined") {
    return EMPTY_QUEUE;
  }
  try {
    const raw = window.sessionStorage.getItem(OFFLINE_QUEUE_STORAGE_KEY);
    if (!raw) {
      cachedRawQueue = null;
      cachedParsedQueue = EMPTY_QUEUE;
      return EMPTY_QUEUE;
    }
    if (raw === cachedRawQueue) {
      return cachedParsedQueue;
    }
    cachedRawQueue = raw;
    cachedParsedQueue = parseQueueJson(raw);
    return cachedParsedQueue;
  } catch {
    return EMPTY_QUEUE;
  }
}

export function getOfflineQueueServerSnapshot(): QueuedOutgoingMessage[] {
  return EMPTY_QUEUE;
}

export function subscribeOfflineQueue(onStoreChange: () => void): () => void {
  window.addEventListener("storage", onStoreChange);
  window.addEventListener(OFFLINE_QUEUE_CHANGE_EVENT, onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener(OFFLINE_QUEUE_CHANGE_EVENT, onStoreChange);
  };
}

function parseQueueJson(raw: string): QueuedOutgoingMessage[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return EMPTY_QUEUE;
    }
    return parsed.filter(
      (item): item is QueuedOutgoingMessage =>
        typeof item === "object" &&
        item !== null &&
        typeof (item as QueuedOutgoingMessage).clientMessageId === "string" &&
        typeof (item as QueuedOutgoingMessage).conversationId === "string" &&
        typeof (item as QueuedOutgoingMessage).content === "string" &&
        typeof (item as QueuedOutgoingMessage).createdAt === "string" &&
        typeof (item as QueuedOutgoingMessage).operator?.id === "string",
    );
  } catch {
    return EMPTY_QUEUE;
  }
}

export function readOfflineQueue(): QueuedOutgoingMessage[] {
  return [...getOfflineQueueSnapshot()];
}

export function writeOfflineQueue(items: QueuedOutgoingMessage[]): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    if (items.length === 0) {
      window.sessionStorage.removeItem(OFFLINE_QUEUE_STORAGE_KEY);
      cachedRawQueue = null;
      cachedParsedQueue = EMPTY_QUEUE;
    } else {
      const serialized = JSON.stringify(items);
      window.sessionStorage.setItem(OFFLINE_QUEUE_STORAGE_KEY, serialized);
      cachedRawQueue = serialized;
      cachedParsedQueue = items;
    }
    window.dispatchEvent(new Event(OFFLINE_QUEUE_CHANGE_EVENT));
  } catch {
    // Ignora restrições de sessionStorage
  }
}

export function enqueueOfflineMessage(
  item: QueuedOutgoingMessage,
): QueuedOutgoingMessage[] {
  const current = readOfflineQueue();
  if (current.some((entry) => entry.clientMessageId === item.clientMessageId)) {
    return current;
  }
  const next = [...current, item];
  writeOfflineQueue(next);
  return next;
}

export function removeOfflineMessage(
  clientMessageId: string,
): QueuedOutgoingMessage[] {
  const current = readOfflineQueue();
  const next = current.filter(
    (entry) => entry.clientMessageId !== clientMessageId,
  );
  writeOfflineQueue(next);
  return next;
}

export function updateOfflineMessage(
  clientMessageId: string,
  patch: { status?: "queued" | "failed"; attempts?: number },
): QueuedOutgoingMessage[] {
  const current = readOfflineQueue();
  const next = current.map((entry) =>
    entry.clientMessageId === clientMessageId ? { ...entry, ...patch } : entry,
  );
  writeOfflineQueue(next);
  return next;
}

export function removeOfflineMessagesForConversation(
  conversationId: string,
): QueuedOutgoingMessage[] {
  const current = readOfflineQueue();
  const next = current.filter(
    (entry) => entry.conversationId !== conversationId,
  );
  writeOfflineQueue(next);
  return next;
}
