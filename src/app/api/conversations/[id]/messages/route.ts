import {
  listMessagesQuerySchema,
  sendMessageRequestSchema,
} from "@/contracts/inbox";
import { getEventBus } from "@/server/event-bus";
import { handleApiError, jsonSuccess, parseJsonBody } from "@/server/http";
import { getInboxService } from "@/server/inbox-service";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const { searchParams } = new URL(request.url);
    const query = listMessagesQuerySchema.parse({
      before: searchParams.get("before") ?? undefined,
      limit: searchParams.get("limit") ?? undefined,
    });

    const result = getInboxService().getConversationMessages(id, query);
    return jsonSuccess(result.data, result.meta);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const rawBody = await parseJsonBody(request);
    const payload = sendMessageRequestSchema.parse(rawBody);

    const forceFailHeader = request.headers.get("x-mock-force-fail");
    const delayHeader = request.headers.get("x-mock-delay");

    const forceFail =
      forceFailHeader === "true"
        ? true
        : forceFailHeader === "false"
          ? false
          : undefined;
    const skipDelay = delayHeader === "0";

    const result = await getInboxService().sendMessage(id, payload, {
      forceFail,
      skipDelay,
    });

    if (!result.deduplicated) {
      getEventBus().publish({
        type: "message:new",
        payload: {
          conversation: result.conversation,
          message: result.message,
        },
      });
    }

    return jsonSuccess({
      message: result.message,
      conversation: result.conversation,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
