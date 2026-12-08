import {
  DEFAULT_EXPLORE_RETAINED_TURNS,
  DEFAULT_MAX_PERSISTED_TURNS,
  EXPLORE_SEED_ACK,
  LEGACY_SESSION_STATE_NAMES,
  QUOTA_ROTATION_SEED_ACK,
  SETUP_COMPLETION_SUMMARY,
} from './constants.mjs';
import type { SessionActiveContext, SessionRotationStateContext } from './types.mjs';

export interface ExploreTransitionPlanParams {
  language?: string;
  hasInitializedExploreSession?: boolean;
  existingSummary?: string;
  goal?: string;
  requirements?: Record<string, unknown>;
  activeContext?: SessionActiveContext;
  dialogs?: ReadonlyArray<{ role: 'user' | 'assistant'; text: string; timestamp: number }>;
}

export interface ExploreTransitionPlan {
  hasExistingExploreSession: boolean;
  exploreSummary: string;
  retainedTurns: Array<{ role: 'user' | 'assistant'; text: string; timestamp: number }>;
  seedPrompts: Array<{ role: 'user' | 'assistant'; content: string }>;
  recreateMode: 'clone' | 'reset';
}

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

function compactNonEmptyRequirements(requirements?: Record<string, unknown>): Record<string, unknown> {
  const compactRequirements: Record<string, unknown> = {};
  if (requirements && typeof requirements === 'object') {
    for (const [key, value] of Object.entries(requirements)) {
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
  return compactRequirements;
}

export function formatRotationStateContextBlock(
  stateContext?: SessionRotationStateContext,
): string {
  let block = '';
  if (stateContext) {
    const compactRequirements = compactNonEmptyRequirements(stateContext.requirements);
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

function appendCoalescedSeedTurn(
  seeds: Array<{ role: 'user' | 'assistant'; content: string }>,
  role: 'user' | 'assistant',
  cleanText: string,
): void {
  const last = seeds[seeds.length - 1];
  if (last && last.role === role) {
    last.content = `${last.content}\n${cleanText}`;
  } else {
    seeds.push({ role, content: cleanText });
  }
}

export function buildExploreRotationSeedPrompts(
  summary: string,
  turns: ReadonlyArray<{ role: 'user' | 'assistant'; text: string }>,
  _language?: string,
  options?: {
    stateContext?: SessionRotationStateContext;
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
      appendCoalescedSeedTurn(seeds, turn.role, clean);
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
  const stateContext: SessionRotationStateContext = {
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
    lines.push(`Previous summary: ${priorSummary.trim()}`);
  }
  for (const turn of turns) {
    lines.push(`${turn.role === 'user' ? 'User' : 'Assistant'}: ${turn.text}`);
  }
  return lines.join('\n').trim();
}
