import { getEventBus } from "@/server/event-bus";
import { handleApiError, jsonSuccess } from "@/server/http";
import { getInboxService } from "@/server/inbox-service";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const conversation = getInboxService().markAsRead(id);

    getEventBus().publish({
      type: "conversation:updated",
      payload: { conversation },
    });

    return jsonSuccess(conversation);
  } catch (error) {
    return handleApiError(error);
  }
}
