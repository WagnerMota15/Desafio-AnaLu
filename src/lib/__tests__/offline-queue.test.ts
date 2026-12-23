import { beforeEach, describe, expect, it } from "vitest";
import { CLINIC_OPERATORS } from "@/contracts/inbox";
import {
  enqueueOfflineMessage,
  OFFLINE_QUEUE_STORAGE_KEY,
  readOfflineQueue,
  removeOfflineMessage,
  removeOfflineMessagesForConversation,
  type QueuedOutgoingMessage,
} from "@/lib/offline-queue";

const operator = CLINIC_OPERATORS[0] ?? {
  id: "op-carla",
  name: "Carla",
  role: "Recepção",
  displayName: "Carla — Recepção",
};

function makeQueued(
  clientMessageId: string,
  conversationId = "conv-1",
): QueuedOutgoingMessage {
  return {
    clientMessageId,
    conversationId,
    content: `Mensagem ${clientMessageId}`,
    operator,
    createdAt: "2026-12-23T12:00:00.000Z",
  };
}

describe("offline-queue", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
  });

  it("enfileira em ordem FIFO e deduplica por clientMessageId", () => {
    enqueueOfflineMessage(makeQueued("c1"));
    enqueueOfflineMessage(makeQueued("c2"));
    enqueueOfflineMessage(makeQueued("c1"));

    const queue = readOfflineQueue();
    expect(queue.map((item) => item.clientMessageId)).toEqual(["c1", "c2"]);
  });

  it("remove item individual e limpa storage quando fica vazia", () => {
    enqueueOfflineMessage(makeQueued("c1"));
    enqueueOfflineMessage(makeQueued("c2"));

    removeOfflineMessage("c1");
    expect(readOfflineQueue().map((i) => i.clientMessageId)).toEqual(["c2"]);

    removeOfflineMessage("c2");
    expect(readOfflineQueue()).toEqual([]);
    expect(window.sessionStorage.getItem(OFFLINE_QUEUE_STORAGE_KEY)).toBeNull();
  });

  it("remove todos os itens de uma conversa específica (ex: conflito 409)", () => {
    enqueueOfflineMessage(makeQueued("c1", "conv-1"));
    enqueueOfflineMessage(makeQueued("c2", "conv-2"));
    enqueueOfflineMessage(makeQueued("c3", "conv-1"));

    const remaining = removeOfflineMessagesForConversation("conv-1");
    expect(remaining.map((i) => i.clientMessageId)).toEqual(["c2"]);
  });
});
