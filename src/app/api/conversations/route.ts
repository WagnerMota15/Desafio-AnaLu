import { listConversationsQuerySchema } from "@/contracts/inbox";
import { handleApiError, jsonSuccess } from "@/server/http";
import { getInboxService } from "@/server/inbox-service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const query = listConversationsQuerySchema.parse({
      filter: searchParams.get("filter") ?? undefined,
      q: searchParams.get("q") ?? undefined,
    });

    const result = getInboxService().listConversations(query);
    return jsonSuccess(result.data, result.meta);
  } catch (error) {
    return handleApiError(error);
  }
}
