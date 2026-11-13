import { z } from 'zod';
import { transcriptDeltaSchema } from '@nhiko/capability-document-pip/schema';

export const exploreRenderPayloadSchema = z.object({
  parentTo: z.string().optional(),
  title: z.string().optional(),
  message: z.string().optional(),
  isModelActive: z.boolean().optional(),
  openPipImmediate: z.boolean().optional(),
});

export const exploreUpdatePayloadSchema = z.object({
  isModelActive: z.boolean().optional(),
  status: z.string().optional(),
  message: z.string().optional(),
  transcriptChunk: transcriptDeltaSchema.optional(),
  transcriptStream: z.custom<ReadableStream<any>>((val) => {
    return Boolean(val && typeof val === 'object' && 'getReader' in (val as any));
  }).optional(),
  assistantText: z.string().optional(),
  statusText: z.string().optional(),
});

export const exploreBodySchema = z.object({
  parentTo: z.string().optional(),
  title: z.string().optional(),
  message: z.string().optional(),
  status: z.string().optional(),
  isModelActive: z.boolean().optional(),
  isPipActive: z.boolean().optional(),
  openPipImmediate: z.boolean().optional(),
  isMounted: z.boolean().optional(),
  pendingPipOpenedNotification: z.boolean().optional(),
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

