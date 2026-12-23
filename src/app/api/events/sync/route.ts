import { syncEventsQuerySchema } from "@/contracts/inbox";
import { getEventBus } from "@/server/event-bus";
import { handleApiError, jsonSuccess } from "@/server/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const query = syncEventsQuerySchema.parse({
      afterSeq: searchParams.get("afterSeq") ?? undefined,
    });

    const result = getEventBus().getEventsAfter(query.afterSeq);
    return jsonSuccess(result);
  } catch (error) {
    return handleApiError(error);
  }
}
