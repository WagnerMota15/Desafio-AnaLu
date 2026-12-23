import { releaseConversationRequestSchema } from "@/contracts/inbox";
import { getEventBus } from "@/server/event-bus";
import { handleApiError, jsonSuccess, parseJsonBody } from "@/server/http";
import { getInboxService } from "@/server/inbox-service";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const rawBody = await parseJsonBody(request);
    const payload = releaseConversationRequestSchema.parse(rawBody);

    const conversation = getInboxService().releaseConversation(id, payload);

    getEventBus().publish({
      type: "conversation:updated",
      payload: { conversation },
    });

    return jsonSuccess(conversation);
  } catch (error) {
    return handleApiError(error);
  }
}
