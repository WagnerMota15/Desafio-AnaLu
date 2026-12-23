import { NotFoundError } from "@/server/domain-errors";
import { resetEventBus } from "@/server/event-bus";
import { handleApiError, jsonSuccess } from "@/server/http";
import { resetInboxService } from "@/server/inbox-service";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    if (process.env.NODE_ENV === "production") {
      throw new NotFoundError("Rota disponível apenas em desenvolvimento e teste.");
    }

    resetInboxService();
    resetEventBus();

    return jsonSuccess({ reset: true });
  } catch (error) {
    return handleApiError(error);
  }
}
