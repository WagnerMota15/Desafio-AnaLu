import { z } from "zod";
import { NotFoundError } from "@/server/domain-errors";
import { getEventBus } from "@/server/event-bus";
import { handleApiError, jsonSuccess, parseJsonBody } from "@/server/http";
import { getInboxService } from "@/server/inbox-service";

export const dynamic = "force-dynamic";

const simulateMessageRequestSchema = z.object({
  conversationId: z.string().min(1),
  senderType: z.enum(["patient", "agent"]).default("patient"),
  content: z.string().trim().min(1).max(2000),
});

export async function POST(request: Request) {
  try {
    if (process.env.NODE_ENV === "production") {
      throw new NotFoundError("Rota disponível apenas em desenvolvimento e teste.");
    }

    const rawBody = await parseJsonBody(request);
    const payload = simulateMessageRequestSchema.parse(rawBody);

    const result = getInboxService().receiveSimulatedMessage(
      payload.conversationId,
      {
        senderType: payload.senderType,
        content: payload.content,
      },
    );

    const event = getEventBus().publish({
      type: "message:new",
      payload: {
        conversation: result.conversation,
        message: result.message,
      },
    });

    return jsonSuccess({
      message: result.message,
      conversation: result.conversation,
      eventSeq: event.eventSeq,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
