import { z } from 'zod';
import {
  ASSISTANT_SESSION_STORAGE_KEY,
  DEFAULT_EXPLORE_RETAINED_TURNS,
  DEFAULT_MAX_PERSISTED_TURNS,
  EXPLORE_SEED_ACK_BY_LANGUAGE,
  SESSION_WORKFLOW_STATE_NAMES,
  SETUP_COMPLETION_SUMMARY_BY_LANGUAGE,
} from './constants.mjs';

export const sessionWorkflowStateNameSchema = z.enum(SESSION_WORKFLOW_STATE_NAMES);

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
  navigationSessionId: z.string().nullable(),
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
  navigationSessionId: z.string().nullable(),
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

export function resolveSetupCompletionSummary(language?: string): string {
  const langKey = (language ?? 'es').split('-')[0].toLowerCase() === 'en' ? 'en' : 'es';
  return SETUP_COMPLETION_SUMMARY_BY_LANGUAGE[langKey] ?? SETUP_COMPLETION_SUMMARY_BY_LANGUAGE.es;
}

export function buildSetupCompletionSeedPrompts(
  language?: string,
): Array<{ role: 'user' | 'assistant'; content: string }> {
  const langKey = (language ?? 'es').split('-')[0].toLowerCase() === 'en' ? 'en' : 'es';
  const summary = resolveSetupCompletionSummary(langKey);
  const ack = EXPLORE_SEED_ACK_BY_LANGUAGE[langKey] ?? EXPLORE_SEED_ACK_BY_LANGUAGE.es;
  return [
    { role: 'user', content: summary },
    { role: 'assistant', content: ack },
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
      parts.push(`${turn.role === 'user' ? 'Usuario' : 'Nhiko'}: ${clean}`);
    }
  }
  return parts.join(' | ').slice(0, 480);
}

export function buildExploreRotationSeedPrompts(
  summary: string,
  turns: ReadonlyArray<{ role: 'user' | 'assistant'; text: string }>,
  language?: string,
): Array<{ role: 'user' | 'assistant'; content: string }> {
  const langKey = (language ?? 'es').split('-')[0].toLowerCase() === 'en' ? 'en' : 'es';
  const seeds: Array<{ role: 'user' | 'assistant'; content: string }> = [];
  const trimmedSummary = summary.trim();
  if (trimmedSummary) {
    const prefixed = trimmedSummary.startsWith('[')
      ? trimmedSummary
      : `[RESUMEN DE SESIÓN PREVIA]: ${trimmedSummary}`;
    const ack = EXPLORE_SEED_ACK_BY_LANGUAGE[langKey] ?? EXPLORE_SEED_ACK_BY_LANGUAGE.es;
    seeds.push({ role: 'user', content: prefixed });
    seeds.push({ role: 'assistant', content: ack });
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

export function resolveSessionGoalCandidate(
  prevGoal: string | undefined,
  latestUserText: string,
): string | undefined {
  const trimmedLatest = latestUserText.trim();
  const trimmedPrev = prevGoal?.trim() ?? '';
  let resolvedGoal: string | undefined;

  if (trimmedLatest) {
    const explicitGoalReset =
      /\b(empezar\s+de\s+cero|nueva\s+b[uú]squeda|cambi\w+\s+de\s+b[uú]squeda|olvida\s+lo\s+anterior|busca\w*\s+otra\s+cosa)\b/i.test(
        trimmedLatest,
      );
    resolvedGoal = !trimmedPrev || explicitGoalReset ? trimmedLatest : trimmedPrev;
  } else if (trimmedPrev) {
    resolvedGoal = trimmedPrev;
  }

  return resolvedGoal;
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

export function resolveLatestUserUtterance(
  dialogs: ReadonlyArray<{ role: 'user' | 'assistant'; text: string }>,
  fallbackFinalizedText?: string | null,
  fallbackGoal?: string,
): string {
  let latest = '';
  for (let i = dialogs.length - 1; i >= 0; i--) {
    if (dialogs[i]?.role === 'user' && dialogs[i]?.text?.trim()) {
      latest = dialogs[i].text.trim();
      break;
    }
  }
  return latest || fallbackFinalizedText?.trim() || fallbackGoal?.trim() || '';
}

export function resolvePreviousAssistantOffer(
  dialogs: ReadonlyArray<{ role: 'user' | 'assistant'; text: string }>,
): string {
  let lastUserIdx = -1;
  for (let i = dialogs.length - 1; i >= 0; i--) {
    if (dialogs[i]?.role === 'user') {
      lastUserIdx = i;
      break;
    }
  }
  const startIdx = lastUserIdx >= 0 ? lastUserIdx - 1 : dialogs.length - 1;
  let offer = '';
  for (let i = startIdx; i >= 0; i--) {
    if (dialogs[i]?.role === 'assistant' && dialogs[i]?.text?.trim()) {
      offer = dialogs[i].text.trim().slice(0, 320);
      break;
    }
  }
  return offer;
}

export function collectSessionUserText(
  dialogs: ReadonlyArray<{ role: 'user' | 'assistant'; text: string }>,
  latestUtterance?: string,
): string {
  const parts: string[] = [];
  for (const entry of dialogs) {
    if (entry?.role === 'user' && entry.text?.trim()) {
      parts.push(entry.text.trim());
    }
  }
  if (latestUtterance?.trim()) {
    parts.push(latestUtterance.trim());
  }
  return parts.join(' ').toLowerCase();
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
