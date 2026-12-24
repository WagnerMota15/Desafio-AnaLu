import { z } from "zod";

const isoDateTimeSchema = z.iso.datetime({ offset: true });

export const apiErrorCodeSchema = z.enum([
  "VALIDATION_ERROR",
  "NOT_FOUND",
  "CONVERSATION_LOCKED",
  "OWNERSHIP_REQUIRED",
  "SERVICE_UNAVAILABLE",
  "INTERNAL_ERROR",
]);

export const apiErrorSchema = z.object({
  error: z.object({
    code: apiErrorCodeSchema,
    message: z.string(),
    details: z.record(z.string(), z.unknown()).optional(),
  }),
});

export function createApiSuccessSchema<TData extends z.ZodTypeAny>(
  dataSchema: TData,
): z.ZodObject<{ data: TData }>;
export function createApiSuccessSchema<
  TData extends z.ZodTypeAny,
  TMeta extends z.ZodTypeAny,
>(dataSchema: TData, metaSchema: TMeta): z.ZodObject<{ data: TData; meta: TMeta }>;
export function createApiSuccessSchema<
  TData extends z.ZodTypeAny,
  TMeta extends z.ZodTypeAny | undefined = undefined,
>(dataSchema: TData, metaSchema?: TMeta) {
  if (metaSchema) {
    return z.object({
      data: dataSchema,
      meta: metaSchema,
    });
  }
  return z.object({
    data: dataSchema,
  });
}

export const operatorSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  role: z.string().min(1),
  displayName: z.string().min(1),
});

export type Operator = z.infer<typeof operatorSchema>;

export const CLINIC_OPERATORS: readonly Operator[] = [
  {
    id: "op-carla",
    name: "Carla",
    role: "Recepção",
    displayName: "Carla — Recepção",
  },
  {
    id: "op-marcos",
    name: "Marcos",
    role: "Atendimento",
    displayName: "Marcos — Atendimento",
  },
] as const;

export const ownerTypeSchema = z.enum(["agent", "team"]);
export const conversationFilterSchema = z.enum(["all", "team", "agent"]);
export const messageSenderTypeSchema = z.enum(["patient", "agent", "team"]);
export const messageStatusSchema = z.enum(["queued", "sending", "sent", "failed"]);

export const conversationSchema = z.object({
  id: z.string().min(1),
  patientName: z.string().min(1),
  patientPhone: z.string().min(1),
  ownerType: ownerTypeSchema,
  assignedOperator: operatorSchema.nullable(),
  unreadCount: z.number().int().nonnegative(),
  lastMessagePreview: z.string(),
  lastMessageAt: isoDateTimeSchema,
  lastMessageSender: messageSenderTypeSchema,
  isAgentTyping: z.boolean(),
  needsHumanAttention: z.boolean().default(false),
  handoffReason: z.string().nullable().default(null),
});

export const messageSchema = z.object({
  id: z.string().min(1),
  conversationId: z.string().min(1),
  clientMessageId: z.string().nullable(),
  senderType: messageSenderTypeSchema,
  senderName: z.string().min(1),
  content: z.string().min(1),
  status: messageStatusSchema,
  createdAt: isoDateTimeSchema,
});

export const listConversationsQuerySchema = z.object({
  filter: conversationFilterSchema.default("all"),
  q: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value && value.length > 0 ? value : undefined)),
});

export const listConversationsResponseSchema = createApiSuccessSchema(
  z.array(conversationSchema),
  z.object({
    total: z.number().int().nonnegative(),
    counts: z.object({
      all: z.number().int().nonnegative(),
      team: z.number().int().nonnegative(),
      agent: z.number().int().nonnegative(),
    }),
  }),
);

export const listMessagesQuerySchema = z.object({
  before: z.string().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

export const listMessagesResponseSchema = createApiSuccessSchema(
  z.object({
    conversation: conversationSchema,
    messages: z.array(messageSchema),
  }),
  z.object({
    nextCursor: z.string().nullable(),
    hasMore: z.boolean(),
  }),
);

export const markAsReadResponseSchema = createApiSuccessSchema(conversationSchema);

export const assumeConversationRequestSchema = z.object({
  operatorId: z.string().min(1),
  operatorName: z.string().min(1),
});

export const assumeConversationResponseSchema =
  createApiSuccessSchema(conversationSchema);

export const releaseConversationRequestSchema = z.object({
  operatorId: z.string().min(1),
});

export const releaseConversationResponseSchema =
  createApiSuccessSchema(conversationSchema);

export const sendMessageRequestSchema = z.object({
  clientMessageId: z.string().min(1),
  content: z
    .string()
    .trim()
    .min(1, "A mensagem não pode estar vazia.")
    .max(2000, "A mensagem deve ter no máximo 2000 caracteres."),
  operatorId: z.string().min(1),
});

export const sendMessageResponseSchema = createApiSuccessSchema(
  z.object({
    message: messageSchema,
    conversation: conversationSchema,
  }),
);

export const sseEventSchema = z.discriminatedUnion("type", [
  z.object({
    eventSeq: z.number().int().positive(),
    type: z.literal("message:new"),
    timestamp: isoDateTimeSchema,
    payload: z.object({
      conversation: conversationSchema,
      message: messageSchema,
    }),
  }),
  z.object({
    eventSeq: z.number().int().positive(),
    type: z.literal("agent:typing"),
    timestamp: isoDateTimeSchema,
    payload: z.object({
      conversationId: z.string().min(1),
      isTyping: z.boolean(),
    }),
  }),
  z.object({
    eventSeq: z.number().int().positive(),
    type: z.literal("conversation:updated"),
    timestamp: isoDateTimeSchema,
    payload: z.object({
      conversation: conversationSchema,
    }),
  }),
]);

export const syncEventsQuerySchema = z.object({
  afterSeq: z.coerce.number().int().nonnegative().default(0),
});

export const syncEventsResponseSchema = createApiSuccessSchema(
  z.object({
    events: z.array(sseEventSchema),
    latestSeq: z.number().int().nonnegative(),
    truncated: z.boolean(),
  }),
);

export type ApiErrorCode = z.infer<typeof apiErrorCodeSchema>;
export type ApiErrorResponse = z.infer<typeof apiErrorSchema>;
export type OwnerType = z.infer<typeof ownerTypeSchema>;
export type ConversationFilter = z.infer<typeof conversationFilterSchema>;
export type MessageSenderType = z.infer<typeof messageSenderTypeSchema>;
export type MessageStatus = z.infer<typeof messageStatusSchema>;
export type Conversation = z.infer<typeof conversationSchema>;
export type Message = z.infer<typeof messageSchema>;
export type ListConversationsQuery = z.infer<typeof listConversationsQuerySchema>;
export type ListConversationsResponse = z.infer<
  typeof listConversationsResponseSchema
>;
export type ListMessagesQuery = z.infer<typeof listMessagesQuerySchema>;
export type ListMessagesResponse = z.infer<typeof listMessagesResponseSchema>;
export type MarkAsReadResponse = z.infer<typeof markAsReadResponseSchema>;
export type AssumeConversationRequest = z.infer<
  typeof assumeConversationRequestSchema
>;
export type AssumeConversationResponse = z.infer<
  typeof assumeConversationResponseSchema
>;
export type ReleaseConversationRequest = z.infer<
  typeof releaseConversationRequestSchema
>;
export type ReleaseConversationResponse = z.infer<
  typeof releaseConversationResponseSchema
>;
export type SendMessageRequest = z.infer<typeof sendMessageRequestSchema>;
export type SendMessageResponse = z.infer<typeof sendMessageResponseSchema>;
export type SseEvent = z.infer<typeof sseEventSchema>;
export type SyncEventsQuery = z.infer<typeof syncEventsQuerySchema>;
export type SyncEventsResponse = z.infer<typeof syncEventsResponseSchema>;
