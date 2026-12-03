import { z } from 'zod';
import {
  ASSISTANT_SESSION_STORAGE_KEY,
  SESSION_STATE_NAMES,
} from './constants.mjs';

export const sessionStateNameSchema = z.enum(SESSION_STATE_NAMES);

export const sessionTurnSchema = z.object({
  role: z.enum(['user', 'assistant']),
  text: z.string(),
  timestamp: z.number(),
});

export const sessionPromptSeedSchema = z.object({
  role: z.enum(['system', 'user', 'assistant']),
  content: z.string(),
});

export const sessionActiveContextSchema = z.object({
  pageTitle: z.string().optional(),
  pageFacts: z.string().optional(),
  openQuestion: z.string().optional(),
});

export const persistedSessionMemorySchema = z.object({
  id: z.string(),
  goal: z.string(),
  status: sessionStateNameSchema,
  workflow: z.record(z.string(), z.unknown()).nullable().optional().default(null),
  timestamp: z.number(),
  summary: z.string().nullable().default(null),
  activeContext: sessionActiveContextSchema.nullable().optional().default(null),
  dialogs: z.array(sessionTurnSchema),
});

export const sessionMemoryHydratePayloadSchema = z.object({
  key: z.string().default(ASSISTANT_SESSION_STORAGE_KEY).optional(),
  language: z.string().optional(),
});

export const sessionMemoryPersistPayloadSchema = z.object({
  key: z.string().default(ASSISTANT_SESSION_STORAGE_KEY).optional(),
  session: z.record(z.string(), z.unknown()),
});

export const sessionMemoryRotateQuotaPayloadSchema = z.object({
  ratio: z.number(),
  overflow: z.boolean().optional(),
  language: z.string().optional(),
  goal: z.string().optional(),
  requirements: z.record(z.string(), z.unknown()).optional(),
  activeContext: sessionActiveContextSchema.optional(),
  priorSummary: z.string().optional(),
  dialogs: z.array(sessionTurnSchema).default([]),
});

export const sessionMemoryHydratedResultSchema = z.object({
  id: z.string(),
  goal: z.string(),
  status: sessionStateNameSchema,
  workflow: z.record(z.string(), z.unknown()).optional(),
  timestamp: z.number(),
  summary: z.string().optional(),
  activeContext: sessionActiveContextSchema.optional(),
  dialogs: z.array(sessionTurnSchema),
  initialPrompts: z.array(sessionPromptSeedSchema),
});

export const sessionMemoryPersistedResultSchema = z.object({
  key: z.string(),
  timestamp: z.number(),
});

export const sessionMemoryRotationReadyResultSchema = z.object({
  mode: z.enum(['clone', 'reset']),
  summary: z.string(),
  retainedTurns: z.array(sessionTurnSchema),
  seedPrompts: z.array(sessionPromptSeedSchema),
  usedFallback: z.boolean().optional(),
});

export const sessionMemoryErrorSchema = z.object({
  operation: z.string(),
  message: z.string(),
});

export const sessionMemoryBodySchema = z.object({
  pendingHydratedResult: sessionMemoryHydratedResultSchema.optional(),
  hydratedEventId: z.number().int(),
  lastPersistedKey: z.string().optional(),
  lastPersistedAt: z.number().optional(),
  persistedEventId: z.number().int(),
  pendingRotationResult: sessionMemoryRotationReadyResultSchema.optional(),
  rotationReadyEventId: z.number().int(),
  lastError: sessionMemoryErrorSchema.optional(),
  errorEventId: z.number().int(),
});

export const sessionRotationStateContextSchema = z.object({
  goal: z.string().optional(),
  requirements: z.record(z.string(), z.unknown()).optional(),
  activeContext: sessionActiveContextSchema.optional(),
});
