import { z } from 'zod';
import {
  ASSISTANT_SESSION_STORAGE_KEY,
  DEFAULT_EXPLORE_RETAINED_TURNS,
  DEFAULT_MAX_PERSISTED_TURNS,
  EXPLORE_SEED_ACK,
  SESSION_WORKFLOW_STATE_NAMES,
  SETUP_COMPLETION_SUMMARY,
} from './constants.mjs';

export const sessionWorkflowStateNameSchema = z.enum(SESSION_WORKFLOW_STATE_NAMES);

export function normalizeLegacySessionMemoryPayload(rawValue: unknown): unknown {
  let normalized: unknown = rawValue;
  if (rawValue && typeof rawValue === 'object' && !Array.isArray(rawValue)) {
    const record = rawValue as Record<string, unknown>;
    const rawWorkflow =
      record.workflow && typeof record.workflow === 'object' && !Array.isArray(record.workflow)
        ? (record.workflow as Record<string, unknown>)
        : null;
    const migratedWorkflow =
      rawWorkflow && rawWorkflow.current === 'speech'
        ? { ...rawWorkflow, current: 'onboarding' }
        : rawWorkflow;
    const migratedStatus = record.status === 'speech' ? 'onboarding' : record.status;
    normalized = {
      ...record,
      status: migratedStatus,
      ...(migratedWorkflow !== null ? { workflow: migratedWorkflow } : {}),
    };
  }
  return normalized;
}

export const sessionTurnSchema = z.object({
  role: z.enum(['user', 'assistant']),
  text: z.string(),
  timestamp: z.number(),
});

export const sessionPromptSeedSchema = z.object({
  role: z.enum(['system', 'user', 'assistant']),
  content: z.string(),
});

export const persistedSessionMemorySchema = z.object({
  id: z.string(),
  goal: z.string(),
  status: sessionWorkflowStateNameSchema,
  workflow: z.record(z.string(), z.unknown()).nullable().default(null),
  timestamp: z.number(),
  summary: z.string().nullable().default(null),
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
  priorSummary: z.string().optional(),
  dialogs: z.array(sessionTurnSchema).default([]),
});

export const sessionMemoryHydratedResultSchema = z.object({
  id: z.string(),
  goal: z.string(),
  status: sessionWorkflowStateNameSchema,
  workflow: z.record(z.string(), z.unknown()).optional(),
  timestamp: z.number(),
  summary: z.string().optional(),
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

export function resolveSetupCompletionSummary(_language?: string): string {
  return SETUP_COMPLETION_SUMMARY;
}

export function buildSetupCompletionSeedPrompts(
  _language?: string,
): Array<{ role: 'user' | 'assistant'; content: string }> {
  return [
    { role: 'user', content: SETUP_COMPLETION_SUMMARY },
    { role: 'assistant', content: EXPLORE_SEED_ACK },
  ];
}

export function buildExtractiveFallbackSummary(
  turns: ReadonlyArray<{ role: 'user' | 'assistant'; text: string }>,
  priorSummary?: string,
): string {
  const parts: string[] = [];
  if (priorSummary?.trim()) {
    parts.push(priorSummary.trim());
  }
  const recent = turns.slice(-DEFAULT_EXPLORE_RETAINED_TURNS);
  for (const turn of recent) {
    const clean = turn.text.replace(/\s+/g, ' ').trim().slice(0, 140);
    if (clean) {
      parts.push(`${turn.role === 'user' ? 'User' : 'Nhiko'}: ${clean}`);
    }
  }
  return parts.join(' | ').slice(0, 480);
}

export function buildExploreRotationSeedPrompts(
  summary: string,
  turns: ReadonlyArray<{ role: 'user' | 'assistant'; text: string }>,
  _language?: string,
): Array<{ role: 'user' | 'assistant'; content: string }> {
  const seeds: Array<{ role: 'user' | 'assistant'; content: string }> = [];
  const trimmedSummary = summary.trim();
  if (trimmedSummary) {
    const prefixed = trimmedSummary.startsWith('[')
      ? trimmedSummary
      : `[PREVIOUS SESSION SUMMARY]: ${trimmedSummary}`;
    seeds.push({ role: 'user', content: prefixed });
    seeds.push({ role: 'assistant', content: EXPLORE_SEED_ACK });
  }

  for (const turn of turns.slice(-DEFAULT_EXPLORE_RETAINED_TURNS)) {
    const clean = turn.text.trim();
    if (clean) {
      const last = seeds[seeds.length - 1];
      if (last && last.role === turn.role) {
        last.content = `${last.content}\n${clean}`;
      } else {
        seeds.push({ role: turn.role, content: clean });
      }
    }
  }

  return seeds;
}

export function appendConversationTurn(
  existingTurns: ReadonlyArray<{ role: 'user' | 'assistant'; text: string; timestamp: number }>,
  role: 'user' | 'assistant',
  rawText: string,
  maxTurns: number = DEFAULT_MAX_PERSISTED_TURNS,
): Array<{ role: 'user' | 'assistant'; text: string; timestamp: number }> | undefined {
  const text = rawText.trim();
  let nextTurns: Array<{ role: 'user' | 'assistant'; text: string; timestamp: number }> | undefined;
  if (text) {
    const prevTurn = existingTurns[existingTurns.length - 1];
    const isDuplicate = prevTurn?.role === role && prevTurn?.text === text;
    nextTurns = (
      isDuplicate ? [...existingTurns] : [...existingTurns, { role, text, timestamp: Date.now() }]
    ).slice(-maxTurns);
  }
  return nextTurns;
}

export interface ExploreTransitionPlanParams {
  language?: string;
  hasInitializedExploreSession?: boolean;
  existingSummary?: string;
  dialogs?: ReadonlyArray<{ role: 'user' | 'assistant'; text: string; timestamp: number }>;
}

export interface ExploreTransitionPlan {
  hasExistingExploreSession: boolean;
  exploreSummary: string;
  retainedTurns: Array<{ role: 'user' | 'assistant'; text: string; timestamp: number }>;
  seedPrompts: Array<{ role: 'user' | 'assistant'; content: string }>;
  recreateMode: 'clone' | 'reset';
}

export function resolveExploreTransitionPlan(
  params: ExploreTransitionPlanParams,
): ExploreTransitionPlan {
  const allTurns = params.dialogs ?? [];
  const retainedTurns = allTurns.slice(-DEFAULT_EXPLORE_RETAINED_TURNS);
  const existingSummary = params.existingSummary?.trim() ?? '';
  const hasExistingExploreSession = Boolean(
    params.hasInitializedExploreSession || retainedTurns.length > 0 || existingSummary,
  );
  const exploreSummary = existingSummary || resolveSetupCompletionSummary(params.language);
  const seedPrompts = hasExistingExploreSession
    ? buildExploreRotationSeedPrompts(exploreSummary, retainedTurns, params.language)
    : buildSetupCompletionSeedPrompts(params.language);
  const recreateMode: 'clone' | 'reset' = params.hasInitializedExploreSession ? 'clone' : 'reset';

  return {
    hasExistingExploreSession,
    exploreSummary,
    retainedTurns,
    seedPrompts,
    recreateMode,
  };
}

export function buildQuotaSummarizeTranscript(
  turns: ReadonlyArray<{ role: 'user' | 'assistant'; text: string }>,
  priorSummary?: string,
): string {
  const lines: string[] = [];
  if (priorSummary?.trim()) {
    lines.push(`Resumen previo: ${priorSummary.trim()}`);
  }
  for (const turn of turns) {
    lines.push(`${turn.role === 'user' ? 'Usuario' : 'Nhiko'}: ${turn.text}`);
  }
  return lines.join('\n').trim();
}
