import { z } from 'zod';
import {
  ASSISTANT_SESSION_STORAGE_KEY,
  DEFAULT_EXPLORE_RETAINED_TURNS,
  DEFAULT_MAX_PERSISTED_TURNS,
  EXPLORE_SEED_ACK,
  LEGACY_SESSION_STATE_NAMES,
  QUOTA_ROTATION_SEED_ACK,
  SESSION_STATE_NAMES,
  SETUP_COMPLETION_SUMMARY,
} from './constants.mjs';

export const sessionStateNameSchema = z.enum(SESSION_STATE_NAMES);

export function normalizeLegacySessionMemoryPayload(rawValue: unknown): unknown {
  let normalized: unknown = rawValue;
  if (rawValue && typeof rawValue === 'object' && !Array.isArray(rawValue)) {
    const record = rawValue as Record<string, unknown>;
    const rawStatus = typeof record.status === 'string' ? record.status : '';
    const isLegacyStatus = (LEGACY_SESSION_STATE_NAMES as readonly string[]).includes(rawStatus);
    const migratedStatus = isLegacyStatus || rawStatus === 'active' ? 'active' : 'active';
    normalized = {
      ...record,
      status: migratedStatus,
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

export const sessionRotationStateContextSchema = z.object({
  goal: z.string().optional(),
  requirements: z.record(z.string(), z.unknown()).optional(),
  activeContext: sessionActiveContextSchema.optional(),
});

export function formatRotationStateContextBlock(
  stateContext?: z.infer<typeof sessionRotationStateContextSchema>,
): string {
  let block = '';
  if (stateContext) {
    const compactRequirements: Record<string, unknown> = {};
    if (stateContext.requirements && typeof stateContext.requirements === 'object') {
      for (const [key, value] of Object.entries(stateContext.requirements)) {
        const hasVal =
          value !== undefined &&
          value !== null &&
          value !== '' &&
          (!Array.isArray(value) || value.length > 0);
        if (hasVal) {
          compactRequirements[key] = value;
        }
      }
    }
    const payload: Record<string, unknown> = {
      ...(stateContext.goal?.trim() ? { goal: stateContext.goal.trim().slice(0, 140) } : {}),
      ...(Object.keys(compactRequirements).length > 0 ? { requirements: compactRequirements } : {}),
      ...(stateContext.activeContext?.pageTitle?.trim()
        ? { activePageTitle: stateContext.activeContext.pageTitle.trim().slice(0, 120) }
        : {}),
      ...(stateContext.activeContext?.pageFacts?.trim()
        ? { latestPageFacts: stateContext.activeContext.pageFacts.trim().slice(0, 260) }
        : {}),
      ...(stateContext.activeContext?.openQuestion?.trim()
        ? { openQuestion: stateContext.activeContext.openQuestion.trim().slice(0, 160) }
        : {}),
    };
    if (Object.keys(payload).length > 0) {
      block = `[ACTIVE_SESSION_STATE]: ${JSON.stringify(payload)}`;
    }
  }
  return block;
}

export function buildExtractiveFallbackSummary(
  turns: ReadonlyArray<{ role: 'user' | 'assistant'; text: string }>,
  priorSummary?: string,
): string {
  const parts: string[] = [];
  if (priorSummary?.trim()) {
    parts.push(priorSummary.trim());
  }
  const olderTurns =
    turns.length > DEFAULT_EXPLORE_RETAINED_TURNS
      ? turns.slice(0, -DEFAULT_EXPLORE_RETAINED_TURNS).slice(-6)
      : turns.slice(-DEFAULT_EXPLORE_RETAINED_TURNS);
  for (const turn of olderTurns) {
    const clean = turn.text.replace(/\s+/g, ' ').trim().slice(0, 120);
    if (clean) {
      parts.push(`${turn.role === 'user' ? 'User' : 'Nhiko'}: ${clean}`);
    }
  }
  return parts.join(' | ').slice(0, 520);
}

export function buildExploreRotationSeedPrompts(
  summary: string,
  turns: ReadonlyArray<{ role: 'user' | 'assistant'; text: string }>,
  _language?: string,
  options?: {
    stateContext?: z.infer<typeof sessionRotationStateContextSchema>;
    isQuotaRotation?: boolean;
  },
): Array<{ role: 'user' | 'assistant'; content: string }> {
  const seeds: Array<{ role: 'user' | 'assistant'; content: string }> = [];
  const trimmedSummary = summary.trim();
  const stateBlock = formatRotationStateContextBlock(options?.stateContext);
  const summaryParts: string[] = [];
  if (trimmedSummary) {
    summaryParts.push(
      trimmedSummary.startsWith('[')
        ? trimmedSummary
        : `[PREVIOUS SESSION SUMMARY]: ${trimmedSummary}`,
    );
  }
  if (stateBlock) {
    summaryParts.push(stateBlock);
  }
  if (summaryParts.length > 0) {
    seeds.push({ role: 'user', content: summaryParts.join('\n') });
    seeds.push({
      role: 'assistant',
      content: options?.isQuotaRotation ? QUOTA_ROTATION_SEED_ACK : EXPLORE_SEED_ACK,
    });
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
  goal?: string;
  requirements?: Record<string, unknown>;
  activeContext?: z.infer<typeof sessionActiveContextSchema>;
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
    params.hasInitializedExploreSession ||
      retainedTurns.length > 0 ||
      existingSummary ||
      params.activeContext?.pageTitle ||
      params.activeContext?.pageFacts,
  );
  const exploreSummary = existingSummary || resolveSetupCompletionSummary(params.language);
  const stateContext: z.infer<typeof sessionRotationStateContextSchema> = {
    ...(params.goal?.trim() ? { goal: params.goal.trim() } : {}),
    ...(params.requirements ? { requirements: params.requirements } : {}),
    ...(params.activeContext ? { activeContext: params.activeContext } : {}),
  };
  const seedPrompts = hasExistingExploreSession
    ? buildExploreRotationSeedPrompts(exploreSummary, retainedTurns, params.language, {
        stateContext,
        isQuotaRotation: true,
      })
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
