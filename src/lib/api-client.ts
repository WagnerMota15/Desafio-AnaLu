import type { z } from "zod";
import {
  apiErrorSchema,
  assumeConversationResponseSchema,
  listConversationsResponseSchema,
  listMessagesResponseSchema,
  markAsReadResponseSchema,
  releaseConversationResponseSchema,
  sendMessageResponseSchema,
  syncEventsResponseSchema,
  type AssumeConversationRequest,
  type AssumeConversationResponse,
  type ConversationFilter,
  type ListConversationsResponse,
  type ListMessagesResponse,
  type MarkAsReadResponse,
  type ReleaseConversationRequest,
  type ReleaseConversationResponse,
  type SendMessageRequest,
  type SendMessageResponse,
  type SyncEventsResponse,
} from "@/contracts/inbox";
import { HttpError } from "@/lib/http-error";

async function parseJsonSafely(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

const DEFAULT_REQUEST_TIMEOUT_MS = 15_000;

export async function requestJson<TSchema extends z.ZodTypeAny>(
  url: string,
  schema: TSchema,
  init?: RequestInit,
): Promise<z.infer<TSchema>> {
  const timeoutController = new AbortController();
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    timeoutController.abort();
  }, DEFAULT_REQUEST_TIMEOUT_MS);

  const externalSignal = init?.signal;
  const onExternalAbort = () => {
    timeoutController.abort();
  };
  if (externalSignal) {
    if (externalSignal.aborted) {
      timeoutController.abort();
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      signal: timeoutController.signal,
    });
  } catch (error) {
    if (timedOut) {
      throw new HttpError(
        0,
        "NETWORK_ERROR",
        "Tempo limite da requisição excedido. Tente novamente.",
      );
    }
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }
    throw new HttpError(
      0,
      "NETWORK_ERROR",
      "Sem conexão com o servidor. Verifique sua rede.",
    );
  } finally {
    clearTimeout(timeoutId);
    externalSignal?.removeEventListener("abort", onExternalAbort);
  }

  const rawBody = await parseJsonSafely(response);

  if (!response.ok) {
    const parsedError = apiErrorSchema.safeParse(rawBody);
    if (parsedError.success) {
      const { code, message, details } = parsedError.data.error;
      throw new HttpError(response.status, code, message, details);
    }
    throw new HttpError(
      response.status,
      "UNKNOWN_ERROR",
      `Erro na requisição (${response.status}).`,
    );
  }

  return schema.parse(rawBody);
}

export function fetchConversations(params: {
  filter: ConversationFilter;
  q?: string;
  signal?: AbortSignal;
}): Promise<ListConversationsResponse> {
  const search = new URLSearchParams();
  search.set("filter", params.filter);
  if (params.q && params.q.trim().length > 0) {
    search.set("q", params.q.trim());
  }

  return requestJson(
    `/api/conversations?${search.toString()}`,
    listConversationsResponseSchema,
    { signal: params.signal },
  );
}

export function fetchConversationMessages(params: {
  conversationId: string;
  before?: string;
  limit?: number;
  signal?: AbortSignal;
}): Promise<ListMessagesResponse> {
  const search = new URLSearchParams();
  if (params.before) {
    search.set("before", params.before);
  }
  if (params.limit !== undefined) {
    search.set("limit", String(params.limit));
  }
  const query = search.toString();
  const url = `/api/conversations/${encodeURIComponent(params.conversationId)}/messages${query ? `?${query}` : ""}`;

  return requestJson(url, listMessagesResponseSchema, {
    signal: params.signal,
  });
}

export function markConversationAsRead(
  conversationId: string,
): Promise<MarkAsReadResponse> {
  return requestJson(
    `/api/conversations/${encodeURIComponent(conversationId)}/read`,
    markAsReadResponseSchema,
    { method: "POST" },
  );
}

export function assumeConversation(
  conversationId: string,
  payload: AssumeConversationRequest,
): Promise<AssumeConversationResponse> {
  return requestJson(
    `/api/conversations/${encodeURIComponent(conversationId)}/assume`,
    assumeConversationResponseSchema,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
}

export function releaseConversation(
  conversationId: string,
  payload: ReleaseConversationRequest,
): Promise<ReleaseConversationResponse> {
  return requestJson(
    `/api/conversations/${encodeURIComponent(conversationId)}/release`,
    releaseConversationResponseSchema,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
}

export function sendConversationMessage(
  conversationId: string,
  payload: SendMessageRequest,
): Promise<SendMessageResponse> {
  return requestJson(
    `/api/conversations/${encodeURIComponent(conversationId)}/messages`,
    sendMessageResponseSchema,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
}

export function syncEvents(
  afterSeq: number,
  signal?: AbortSignal,
): Promise<SyncEventsResponse> {
  return requestJson(
    `/api/events/sync?afterSeq=${afterSeq}`,
    syncEventsResponseSchema,
    { signal },
  );
}
