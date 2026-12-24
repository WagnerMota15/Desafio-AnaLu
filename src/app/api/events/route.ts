import type { SseEvent } from "@/contracts/inbox";
import { ensureSimulatorStarted, getEventBus } from "@/server/event-bus";

export const dynamic = "force-dynamic";

const HEARTBEAT_INTERVAL_MS = 25_000;

function formatSseFrame(event: SseEvent): string {
  return `id: ${event.eventSeq}\nevent: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
}

function parseLastEventId(request: Request): number {
  const headerValue = request.headers.get("last-event-id");
  const queryValue = new URL(request.url).searchParams.get("lastEventId");
  const raw = headerValue || queryValue;
  if (!raw) {
    return 0;
  }
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

export async function GET(request: Request) {
  ensureSimulatorStarted();

  const bus = getEventBus();
  const encoder = new TextEncoder();
  const lastEventId = parseLastEventId(request);

  let cleanup: (() => void) | undefined;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;

      const closeStream = () => {
        if (closed) {
          return;
        }
        closed = true;
        cleanup?.();
        try {
          controller.close();
        } catch {
          // Stream já encerrada pelo cliente
        }
      };

      const sendFrame = (text: string) => {
        if (closed) {
          return;
        }
        try {
          controller.enqueue(encoder.encode(text));
        } catch {
          closeStream();
        }
      };

      sendFrame(": connected\n\n");

      if (lastEventId > 0) {
        const missed = bus.getEventsAfter(lastEventId);
        for (const event of missed.events) {
          sendFrame(formatSseFrame(event));
        }
      }

      const unsubscribe = bus.subscribe((event) => {
        sendFrame(formatSseFrame(event));
      });

      const heartbeat = setInterval(() => {
        sendFrame(": ping\n\n");
      }, HEARTBEAT_INTERVAL_MS);

      const onAbort = () => {
        closeStream();
      };

      cleanup = () => {
        unsubscribe();
        clearInterval(heartbeat);
        request.signal.removeEventListener("abort", onAbort);
      };

      request.signal.addEventListener("abort", onAbort, { once: true });
    },
    cancel() {
      cleanup?.();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
