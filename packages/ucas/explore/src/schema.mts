import { z } from 'zod';

export const exploreRenderPayloadSchema = z.object({
  parentTo: z.string().optional(),
  title: z.string().optional(),
  message: z.string().optional(),
  language: z.string().optional(),
  requirements: z.record(z.string(), z.unknown()).nullable().optional(),
  isModelActive: z.boolean().optional(),
  openPipImmediate: z.boolean().optional(),
});

export const exploreUpdatePayloadSchema = z.object({
  isModelActive: z.boolean().optional(),
  status: z.string().optional(),
  message: z.string().optional(),
  language: z.string().optional(),
  assistantText: z.string().optional(),
  statusText: z.string().optional(),
  transcriptChunk: z.unknown().optional(),
  requirements: z.record(z.string(), z.unknown()).optional(),
  isMuted: z.boolean().optional(),
  pendingConfirmation: z
    .object({
      taskId: z.string(),
      confirmationId: z.string(),
      title: z.string().min(1),
      summary: z.string(),
      voiceCommand: z.string().min(1),
      expiresAt: z.number().optional(),
    })
    .nullable()
    .optional(),
  compactPrompt: z
    .object({
      mode: z.enum(['compact', 'expand']),
      reason: z.enum(['voice', 'navigation']).optional(),
      timestamp: z.number().optional(),
    })
    .nullable()
    .optional(),
});

export const exploreBodySchema = z.object({
  parentTo: z.string().optional(),
  title: z.string().optional(),
  message: z.string().optional(),
  language: z.string().optional(),
  requirements: z.record(z.string(), z.unknown()).nullable().optional(),
  status: z.string().optional(),
  isModelActive: z.boolean().optional(),
  isPipActive: z.boolean().optional(),
  openPipImmediate: z.boolean().optional(),
  isMounted: z.boolean().optional(),
  pendingPipUpdate: z.record(z.string(), z.unknown()).nullable().optional(),
  pendingPipEvent: z.record(z.string(), z.unknown()).nullable().optional(),
  pendingPipOpenedEvent: z.object({ timestamp: z.number() }).nullable().optional(),
  pendingPipClosedEvent: z.object({ timestamp: z.number() }).nullable().optional(),
  pendingModelActiveAction: z.object({ timestamp: z.number() }).nullable().optional(),
});

export const exploreEventPayloadSchema = z.object({
  action: z.string(),
  elementId: z.string().optional(),
  data: z.unknown().optional(),
});

export type ExploreRenderPayload = z.infer<typeof exploreRenderPayloadSchema>;
export type ExploreUpdatePayload = z.infer<typeof exploreUpdatePayloadSchema>;
export type ExploreBody = z.infer<typeof exploreBodySchema>;
export type ExploreEventPayload = z.infer<typeof exploreEventPayloadSchema>;

