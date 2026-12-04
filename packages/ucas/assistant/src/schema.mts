import { z } from 'zod';
import {
  sessionActiveContextSchema,
  sessionStateNameSchema,
  sessionTurnSchema as assistantTurnSchema,
} from '@nhiko/capability-session-memory/schema';
import {
  ALL_ASSISTANT_STATUSES,
} from './constants.mjs';

export { assistantTurnSchema, sessionActiveContextSchema, sessionStateNameSchema };

export const assistantStatusSchema = z.enum(
  ALL_ASSISTANT_STATUSES as [string, ...string[]],
);

export const assistantSetupResponseSchema = z
  .object({
    speech: z
      .string()
      .describe(
        'Spoken reply only (plain text: no markdown, URLs, emojis, or symbols).',
      ),
  })
  .describe('JSON per setup turn.');

export const assistantTurnResponseSchema = z
  .object({
    reasoning: z
      .boolean()
      .describe(
        'True ONLY when the user explicitly asks for numeric comparison across specific listings, mortgage or affordability math, or price-per-square-meter valuation; false for greetings, general portal comparisons or recommendations, criteria updates, searches, opening links, filtering, or straightforward replies.',
      ),
    speech: z
      .string()
      .describe(
        'Short spoken reply in ASSISTANT_RULES.language following <directive>. Plain text only: no markdown, URLs, emojis, brackets, or symbols.',
      ),
  })
  .describe('JSON per turn.');

export const assistantDownloadPayloadSchema = z.object({
  model: z.string().optional(),
});

export const assistantPreparePayloadSchema = z.object({
  language: z.string().optional(),
  systemInstruction: z.string().optional(),
});

export const assistantSpeakPayloadSchema = z.object({
  text: z.string().min(1),
  voice: z.string().optional(),
  rate: z.number().positive().optional(),
});

export const assistantThinkPayloadSchema = z.object({
  prompt: z.string().min(1),
  context: z.record(z.string(), z.unknown()).optional(),
});

export const assistantWaitPayloadSchema = z.object({
  reason: z.string().optional(),
  muted: z.boolean().optional(),
  timestamp: z.number().optional(),
});

export const assistantTypePayloadSchema = z.object({
  text: z.string(),
});

export const assistantListenPayloadSchema = z.object({
  language: z.string().optional(),
  continuous: z.boolean().optional(),
  deviceId: z.string().optional(),
});

export const assistantStatusResultSchema = z.object({
  status: assistantStatusSchema,
  timestamp: z.number(),
});

export const assistantSpeakResultSchema = z.object({
  text: z.string(),
  status: z.enum(['speaking', 'spoken']),
});

export const assistantThinkResultSchema = z.object({
  prompt: z.string(),
  result: z.string().optional(),
  status: z.enum(['thinking', 'thought']),
});

export const assistantTypeResultSchema = z.object({
  text: z.string(),
  status: z.enum(['typing', 'typed']),
});

export const assistantListenResultSchema = z.object({
  status: z.enum(['listening', 'listened']),
  language: z.string().optional(),
  transcript: z.string().optional(),
});

export const assistantConfigurePayloadSchema = z.object({
  intent: z.enum(['auto', 'fast', 'conversational', 'reasoning', 'tooling', 'private']).optional(),
  policy: z.enum(['auto', 'local-only', 'local-first', 'remote-first', 'remote-only']).optional(),
  systemInstruction: z.string().optional(),
  language: z.string().optional(),
});

export const assistantCheckSuitabilityPayloadSchema = z.object({}).optional();

export const assistantSuitabilityResultSchema = z.object({
  score: z.string(),
  isLocalFeasible: z.boolean(),
  promptApiStatus: z.string(),
  hasWebGpu: z.boolean(),
  ramGb: z.number(),
  freeStorageMb: z.number(),
  recommendation: z.string(),
});

export const assistantAppendPayloadSchema = z.object({
  content: z.string().min(1),
  role: z.enum(['system', 'user', 'assistant']).optional(),
});

export const assistantProgressResultSchema = z.object({
  percentage: z.number().min(0).max(100),
  loaded: z.number().optional(),
  total: z.number().optional(),
});

export const assistantAvailableResultSchema = z.object({
  available: z.boolean(),
  status: z.string(),
  isLocalFeasible: z.boolean().optional(),
});

export const assistantStreamResultSchema = z.union([
  z.object({
    stream: z.instanceof(ReadableStream),
  }),
  z.object({
    chunk: z.string(),
    accumulated: z.string(),
    done: z.boolean(),
  }),
]);

export const assistantResponseResultSchema = z.object({
  speakText: z.string(),
  status: assistantStatusSchema,
});

export const assistantErrorSchema = z.object({
  operation: z.string(),
  message: z.string(),
});

export const assistantInitialPromptMessageSchema = z.object({
  role: z.enum(['system', 'user', 'assistant']),
  content: z.string(),
});

export const pendingBrainReactionItemSchema = z.object({
  kind: z.enum(['page_loaded_summary', 'saved_user_data', 'tool_result', 'reasoning_analysis']),
  source: z.enum(['page_load', 'assisted_visual', 'user_scroll', 'error']).optional(),
  content: z.string(),
  spokenSummary: z.string().optional(),
  pageTitle: z.string().optional(),
  timestamp: z.number(),
});

export const pendingThinkAfterSessionSchema = z.object({
  prompt: z.string().min(1),
  priorSpoken: z.string().optional(),
});

export const sessionSchema = z.object({
  id: z.string(),
  goal: z.string(),
  status: sessionStateNameSchema,
  timestamp: z.number(),
  summary: z.string().optional(),
  activeContext: sessionActiveContextSchema.optional(),
  dialogs: z.array(assistantTurnSchema).default([]),
});
