// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { CLINIC_OPERATORS } from "@/contracts/inbox";
import { GET as getConversations } from "@/app/api/conversations/route";
import { POST as assumeConversation } from "@/app/api/conversations/[id]/assume/route";
import {
  GET as getMessages,
  POST as sendMessage,
} from "@/app/api/conversations/[id]/messages/route";
import { POST as markAsRead } from "@/app/api/conversations/[id]/read/route";
import { POST as releaseConversation } from "@/app/api/conversations/[id]/release/route";
import { GET as streamEvents } from "@/app/api/events/route";
import { GET as syncEvents } from "@/app/api/events/sync/route";
import { POST as simulateMessage } from "@/app/api/test/simulate-message/route";
import { resetEventBus } from "@/server/event-bus";
import { resetInboxService } from "@/server/inbox-service";

const CARLA = CLINIC_OPERATORS[0]!;
const MARCOS = CLINIC_OPERATORS[1]!;

function idContext(id: string) {
  return { params: Promise.resolve({ id }) };
}

describe("API Route Handlers", () => {
  beforeEach(() => {
    resetInboxService({
      seedDate: new Date("2026-04-01T15:00:00.000Z"),
      simulatedDelayMs: 0,
    });
    resetEventBus();
  });

  it("GET /api/conversations retorna 500 conversas e filtra por aba e busca", async () => {
    const res = await getConversations(
      new Request("http://localhost:3000/api/conversations?filter=team"),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).toHaveLength(100);
    expect(body.meta.counts).toEqual({ all: 500, team: 100, agent: 400 });

    const searchRes = await getConversations(
      new Request("http://localhost:3000/api/conversations?q=90000-1000"),
    );
    expect(searchRes.status).toBe(200);
    const searchBody = await searchRes.json();
    expect(searchBody.data).toHaveLength(1);
    expect(searchBody.data[0].id).toBe("conv-001");
  });

  it("GET /api/conversations/[id]/messages pagina por cursor e retorna 404 se inexistente", async () => {
    const notFoundRes = await getMessages(
      new Request("http://localhost:3000/api/conversations/nao-existe/messages"),
      idContext("nao-existe"),
    );
    expect(notFoundRes.status).toBe(404);
    const notFoundBody = await notFoundRes.json();
    expect(notFoundBody.error.code).toBe("NOT_FOUND");

    const page1Res = await getMessages(
      new Request(
        "http://localhost:3000/api/conversations/conv-001/messages?limit=30",
      ),
      idContext("conv-001"),
    );
    expect(page1Res.status).toBe(200);
    const page1 = await page1Res.json();
    expect(page1.data.messages).toHaveLength(30);
    expect(page1.meta.hasMore).toBe(true);
    expect(page1.meta.nextCursor).toBe(page1.data.messages[0].id);
  });

  it("fluxo completo: assume -> 409 lock -> sendMessage (503/retry/200) -> read -> release", async () => {
    const unownedSendRes = await sendMessage(
      new Request("http://localhost:3000/api/conversations/conv-001/messages", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          clientMessageId: "c-unowned",
          content: "Oi",
          operatorId: CARLA.id,
        }),
      }),
      idContext("conv-001"),
    );
    expect(unownedSendRes.status).toBe(409);

    const assumeRes = await assumeConversation(
      new Request("http://localhost:3000/api/conversations/conv-001/assume", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          operatorId: CARLA.id,
          operatorName: CARLA.displayName,
        }),
      }),
      idContext("conv-001"),
    );
    expect(assumeRes.status).toBe(200);
    const assumed = await assumeRes.json();
    expect(assumed.data.ownerType).toBe("team");

    const conflictRes = await assumeConversation(
      new Request("http://localhost:3000/api/conversations/conv-001/assume", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          operatorId: MARCOS.id,
          operatorName: MARCOS.displayName,
        }),
      }),
      idContext("conv-001"),
    );
    expect(conflictRes.status).toBe(409);
    const conflictBody = await conflictRes.json();
    expect(conflictBody.error.code).toBe("CONVERSATION_LOCKED");

    const failRes = await sendMessage(
      new Request("http://localhost:3000/api/conversations/conv-001/messages", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-mock-force-fail": "true",
          "x-mock-delay": "0",
        },
        body: JSON.stringify({
          clientMessageId: "c-retry-1",
          content: "Horário confirmado!",
          operatorId: CARLA.id,
        }),
      }),
      idContext("conv-001"),
    );
    expect(failRes.status).toBe(503);

    const okRes = await sendMessage(
      new Request("http://localhost:3000/api/conversations/conv-001/messages", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-mock-force-fail": "false",
          "x-mock-delay": "0",
        },
        body: JSON.stringify({
          clientMessageId: "c-retry-1",
          content: "Horário confirmado!",
          operatorId: CARLA.id,
        }),
      }),
      idContext("conv-001"),
    );
    expect(okRes.status).toBe(200);
    const okBody = await okRes.json();
    expect(okBody.data.message.content).toBe("Horário confirmado!");

    const seqBeforeRetryRes = await syncEvents(
      new Request("http://localhost:3000/api/events/sync?afterSeq=0"),
    );
    const seqBeforeRetry = (await seqBeforeRetryRes.json()).data.latestSeq;

    const retryRes = await sendMessage(
      new Request("http://localhost:3000/api/conversations/conv-001/messages", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-mock-force-fail": "false",
          "x-mock-delay": "0",
        },
        body: JSON.stringify({
          clientMessageId: "c-retry-1",
          content: "Horário confirmado!",
          operatorId: CARLA.id,
        }),
      }),
      idContext("conv-001"),
    );
    expect(retryRes.status).toBe(200);
    const retryBody = await retryRes.json();
    expect(retryBody.data.message.id).toBe(okBody.data.message.id);

    const seqAfterRetryRes = await syncEvents(
      new Request("http://localhost:3000/api/events/sync?afterSeq=0"),
    );
    expect((await seqAfterRetryRes.json()).data.latestSeq).toBe(
      seqBeforeRetry,
    );

    const readRes = await markAsRead(
      new Request("http://localhost:3000/api/conversations/conv-001/read", {
        method: "POST",
      }),
      idContext("conv-001"),
    );
    expect(readRes.status).toBe(200);
    const readBody = await readRes.json();
    expect(readBody.data.unreadCount).toBe(0);

    const releaseRes = await releaseConversation(
      new Request("http://localhost:3000/api/conversations/conv-001/release", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ operatorId: CARLA.id }),
      }),
      idContext("conv-001"),
    );
    expect(releaseRes.status).toBe(200);
    const releaseBody = await releaseRes.json();
    expect(releaseBody.data.ownerType).toBe("agent");
  });

  it("SSE GET /api/events faz replay via Last-Event-ID e GET /api/events/sync recupera eventos perdidos", async () => {
    const sim1 = await simulateMessage(
      new Request("http://localhost:3000/api/test/simulate-message", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          conversationId: "conv-001",
          senderType: "patient",
          content: "Mensagem 1",
        }),
      }),
    );
    expect(sim1.status).toBe(200);
    const sim1Body = await sim1.json();
    expect(sim1Body.data.eventSeq).toBe(1);

    const sim2 = await simulateMessage(
      new Request("http://localhost:3000/api/test/simulate-message", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          conversationId: "conv-001",
          senderType: "patient",
          content: "Mensagem 2",
        }),
      }),
    );
    expect(sim2.status).toBe(200);

    const syncRes = await syncEvents(
      new Request("http://localhost:3000/api/events/sync?afterSeq=1"),
    );
    expect(syncRes.status).toBe(200);
    const syncBody = await syncRes.json();
    expect(syncBody.data.events).toHaveLength(1);
    expect(syncBody.data.events[0].eventSeq).toBe(2);
    expect(syncBody.data.latestSeq).toBe(2);

    const abortController = new AbortController();
    const sseRes = await streamEvents(
      new Request("http://localhost:3000/api/events", {
        headers: { "last-event-id": "1" },
        signal: abortController.signal,
      }),
    );
    expect(sseRes.status).toBe(200);
    expect(sseRes.headers.get("content-type")).toContain("text/event-stream");

    const reader = sseRes.body!.getReader();
    const decoder = new TextDecoder();
    const chunk1 = decoder.decode((await reader.read()).value);
    const chunk2 = decoder.decode((await reader.read()).value);
    const text = chunk1 + chunk2;
    expect(text).toContain(": connected");
    expect(text).toContain("id: 2");
    expect(text).toContain("event: message:new");
    expect(text).toContain("Mensagem 2");

    abortController.abort();
    await reader.cancel();
  });
});
