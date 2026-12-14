import { z } from 'zod';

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
  compact: z.boolean().optional(),
  title: z.string().optional(),
  assistantGreeting: z.string().optional(),
  requirements: z.record(z.string(), z.unknown()).optional(),
  language: z.string().optional(),
});

export const confirmationCategorySchema = z.enum([
  'site_access',
  'page_interaction',
  'filters',
  'form_fill',
  'form_submit',
]);

export const pendingConfirmationSchema = z.object({
  taskId: z.string(),
  confirmationId: z.string(),
  title: z.string().min(1),
  summary: z.string(),
  summaries: z.array(z.string()).optional(),
  category: confirmationCategorySchema.optional(),
  origin: z.string().optional(),
  rememberable: z.boolean().optional(),
  rememberVoiceCommand: z.string().optional(),
  voiceCommand: z.string().min(1),
  expiresAt: z.number().optional(),
});

export const compactPromptSchema = z.object({
  mode: z.enum(['compact', 'expand']),
  reason: z.enum(['voice', 'navigation']).optional(),
  timestamp: z.number().optional(),
});

export const updatePayloadSchema = z.object({
  transcriptChunk: transcriptDeltaSchema.optional(),
  transcriptStream: z.custom<ReadableStream<z.infer<typeof transcriptDeltaSchema>>>().optional(),
  assistantText: z.string().optional(),
  statusText: z.string().optional(),
  requirements: z.record(z.string(), z.unknown()).optional(),
  language: z.string().optional(),
  isMuted: z.boolean().optional(),
  pendingConfirmation: pendingConfirmationSchema.nullable().optional(),
  compactPrompt: compactPromptSchema.nullable().optional(),
});

export const closePayloadSchema = z.object({
  reason: z.string().optional(),
}).optional();

export const openedResultSchema = z.object({
  width: z.number(),
  height: z.number(),
  timestamp: z.number().optional(),
});

export const updatedResultSchema = z.object({
  lines: z.array(z.string()),
  activeText: z.string().optional(),
  timestamp: z.number().optional(),
});

export const closedResultSchema = z.object({
  reason: z.string().optional(),
  timestamp: z.number().optional(),
});

export const eventResultSchema = z.object({
  type: z.enum(['toggle-mute', 'open-side-panel', 'open-workspace', 'confirm-action']),
  muted: z.boolean().optional(),
  tab: z.string().optional(),
  taskId: z.string().optional(),
  confirmationId: z.string().optional(),
  approved: z.boolean().optional(),
  rememberForSite: z.boolean().optional(),
  timestamp: z.number().optional(),
});

export const errorSchema = z.object({
  error: z.string(),
  timestamp: z.number().optional(),
});

export const documentPipBodySchema = z.object({
  isOpen: z.boolean().optional(),
  isMuted: z.boolean().optional(),
  isCompact: z.boolean().optional(),
  expandedDimensions: z.object({ width: z.number(), height: z.number() }).optional(),
  lines: z.array(z.string()).optional(),
  currentInterim: z.string().optional(),
  activePipWindow: z.custom<Window | null>().nullable().optional(),
  pipLines: z.array(z.string()).optional(),
  pipCurrentInterim: z.string().optional(),
  pipPreview: z.string().optional(),
  pipAssistantText: z.string().optional(),
  pipRequirements: z.record(z.string(), z.unknown()).nullable().optional(),
  pendingConfirmation: pendingConfirmationSchema.nullable().optional(),
  pendingCompactPrompt: compactPromptSchema.nullable().optional(),
  language: z.string().optional(),
  pendingOpened: openedResultSchema.nullable().optional(),
  pendingUpdated: updatedResultSchema.nullable().optional(),
  pendingClosed: closedResultSchema.nullable().optional(),
  pendingEvent: eventResultSchema.nullable().optional(),
  pendingError: errorSchema.nullable().optional(),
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

