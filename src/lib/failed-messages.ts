import type { Operator } from "@/contracts/inbox";

export const FAILED_MESSAGES_STORAGE_KEY = "analu:failed-messages";
const FAILED_MESSAGES_CHANGE_EVENT = "analu:failed-messages-change";
const EMPTY_FAILED: FailedMessageItem[] = [];

let cachedRawFailed: string | null = null;
let cachedParsedFailed: FailedMessageItem[] = EMPTY_FAILED;

export interface FailedMessageItem {
  clientMessageId: string;
  conversationId: string;
  content: string;
  operator: Operator;
  createdAt: string;
}

export function getFailedMessagesSnapshot(): FailedMessageItem[] {
  if (typeof window === "undefined") {
    return EMPTY_FAILED;
  }
  try {
    const raw = window.sessionStorage.getItem(FAILED_MESSAGES_STORAGE_KEY);
    if (!raw) {
      cachedRawFailed = null;
      cachedParsedFailed = EMPTY_FAILED;
      return EMPTY_FAILED;
    }
    if (raw === cachedRawFailed) {
      return cachedParsedFailed;
    }
    cachedRawFailed = raw;
    cachedParsedFailed = parseFailedJson(raw);
    return cachedParsedFailed;
  } catch {
    return EMPTY_FAILED;
  }
}

export function getFailedMessagesServerSnapshot(): FailedMessageItem[] {
  return EMPTY_FAILED;
}

export function subscribeFailedMessages(onStoreChange: () => void): () => void {
  window.addEventListener("storage", onStoreChange);
  window.addEventListener(FAILED_MESSAGES_CHANGE_EVENT, onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener(FAILED_MESSAGES_CHANGE_EVENT, onStoreChange);
  };
}

function parseFailedJson(raw: string): FailedMessageItem[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return EMPTY_FAILED;
    }
    return parsed.filter(
      (item): item is FailedMessageItem =>
        typeof item === "object" &&
        item !== null &&
        typeof (item as FailedMessageItem).clientMessageId === "string" &&
        typeof (item as FailedMessageItem).conversationId === "string" &&
        typeof (item as FailedMessageItem).content === "string" &&
        typeof (item as FailedMessageItem).createdAt === "string" &&
        typeof (item as FailedMessageItem).operator?.id === "string",
    );
  } catch {
    return EMPTY_FAILED;
  }
}

export function readFailedMessages(): FailedMessageItem[] {
  return [...getFailedMessagesSnapshot()];
}

export function writeFailedMessages(items: FailedMessageItem[]): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    if (items.length === 0) {
      window.sessionStorage.removeItem(FAILED_MESSAGES_STORAGE_KEY);
      cachedRawFailed = null;
      cachedParsedFailed = EMPTY_FAILED;
    } else {
      const serialized = JSON.stringify(items);
      window.sessionStorage.setItem(FAILED_MESSAGES_STORAGE_KEY, serialized);
      cachedRawFailed = serialized;
      cachedParsedFailed = items;
    }
    window.dispatchEvent(new Event(FAILED_MESSAGES_CHANGE_EVENT));
  } catch {
    // Ignora restrições de sessionStorage
  }
}

export function upsertFailedMessage(
  item: FailedMessageItem,
): FailedMessageItem[] {
  const current = readFailedMessages();
  const exists = current.some(
    (entry) => entry.clientMessageId === item.clientMessageId,
  );
  const next = exists
    ? current.map((entry) =>
        entry.clientMessageId === item.clientMessageId ? item : entry,
      )
    : [...current, item];
  writeFailedMessages(next);
  return next;
}

export function removeFailedMessage(
  clientMessageId: string,
): FailedMessageItem[] {
  const current = readFailedMessages();
  const next = current.filter(
    (entry) => entry.clientMessageId !== clientMessageId,
  );
  if (next.length === current.length) {
    return current;
  }
  writeFailedMessages(next);
  return next;
}
