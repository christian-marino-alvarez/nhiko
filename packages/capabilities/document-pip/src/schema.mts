import { z } from 'zod';
import { isReadableStreamLike } from './helpers.mts';

export const transcriptDeltaSchema = z.object({
  delta: z.string(),
  text: z.string().optional(),
  accumulated: z.string().optional(),
  preview: z.string().optional(),
  isFinal: z.boolean(),
  timestamp: z.number().optional(),
});

export const openPayloadSchema = z.object({
  width: z.number().optional().default(380),
  height: z.number().optional().default(480),
  title: z.string().optional(),
  assistantGreeting: z.string().optional(),
  requirements: z.record(z.string(), z.unknown()).optional(),
  language: z.string().optional(),
});

export const updatePayloadSchema = z.object({
  transcriptChunk: transcriptDeltaSchema.optional(),
  transcriptStream: z.custom<ReadableStream<z.infer<typeof transcriptDeltaSchema>>>(isReadableStreamLike).optional(),
  assistantText: z.string().optional(),
  statusText: z.string().optional(),
  requirements: z.record(z.string(), z.unknown()).optional(),
  language: z.string().optional(),
  isMuted: z.boolean().optional(),
});

export const closePayloadSchema = z.object({
  reason: z.string().optional(),
}).optional();

export const openedResultSchema = z.object({
  width: z.number(),
  height: z.number(),
});

export const updatedResultSchema = z.object({
  lines: z.array(z.string()),
  activeText: z.string().optional(),
});

export const closedResultSchema = z.object({
  reason: z.string().optional(),
});

export const eventResultSchema = z.object({
  type: z.enum(['toggle-mute', 'open-side-panel']),
  muted: z.boolean().optional(),
});

export const errorSchema = z.object({
  error: z.string(),
});

export const documentPipBodySchema = z.object({
  isOpen: z.boolean().optional(),
  isMuted: z.boolean().optional(),
  lines: z.array(z.string()).optional(),
  currentInterim: z.string().optional(),
  activePipWindow: z.custom<Window | null>().nullable().optional(),
  pipLines: z.array(z.string()).optional(),
  pipCurrentInterim: z.string().optional(),
  pipPreview: z.string().optional(),
  pipAssistantText: z.string().optional(),
  pipRequirements: z.record(z.string(), z.unknown()).nullable().optional(),
  language: z.string().optional(),
  muteEventId: z.number().optional(),
  lastEventPayload: eventResultSchema.optional(),
  transcriptInputController: z.custom<ReadableStreamDefaultController<any> | null>().nullable().optional(),
  transcriptInputStream: z.custom<ReadableStream<any> | null>().nullable().optional(),
  pipelineAbortController: z.custom<AbortController | null>().nullable().optional(),
});

export const pipViewModelSchema = z.object({
  pastLine: z.string().nullable(),
  activeLine: z.string(),
  preview: z.string(),
  isFinal: z.boolean(),
  isEmpty: z.boolean(),
});

