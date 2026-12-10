import {
  MEMORY_MAX_TOKENS_DEFAULT,
  MEMORY_TIER1_DOMAINS,
} from '@nhiko/capability-embedding-search/constants';

export const HIPPOCAMPUS_UCA_ID = 'offscreen-hippocampus';

export const HIPPOCAMPUS_AIM =
  'Orchestrate 3-tier long-term cognitive memory (identity/personality, error learnings, session context) over shared IndexedDB embeddings and maintain a cached Gemini Nano adaptive personality profile';

export const HIPPOCAMPUS_DEFAULT_PERSONALITY_QUERY =
  'assistant personality tone behavior communication style user preferences constraints';

export const HIPPOCAMPUS_MAX_DIRECTIVES = 5;
export const HIPPOCAMPUS_MAX_NANO_INPUT_CHARS = 1800;
export const HIPPOCAMPUS_RECALL_MAX_TOKENS = MEMORY_MAX_TOKENS_DEFAULT;
export const HIPPOCAMPUS_TIER1_DOMAINS = MEMORY_TIER1_DOMAINS;

export const HIPPOCAMPUS_SYNTHESIZER_SYSTEM_PROMPT = `You synthesize a concise adaptive persona overlay from Tier-1 identity, preference, and constraint memories.
Rules:
- Read ONLY the provided memory lines.
- Produce JSON matching the schema strictly.
- overridePersonality, overrideTone, overrideBehavior, and activeDirectives describe ONLY the assistant's own communication style, tone, and behavioral rules.
- NEVER place user descriptions, user search criteria (location, budget, rooms, property traits), or listing-search directives (e.g., asking for location/budget or filtering listings) into overridePersonality or activeDirectives; return null / [] when no assistant-style or behavioral rule is present in the memory lines.
- overridePersonality: brief description of assistant persona traits or null when absent.
- overrideTone: brief assistant communication tone preference or null when absent.
- overrideBehavior: brief assistant behavioral rule summary or null when absent.
- activeDirectives: up to 5 concrete short assistant-style/behavioral directives in the requested session language (or [] when absent).
- Write values concisely in the requested session language.`;

export const HIPPOCAMPUS_SYNTHESIZER_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  additionalProperties: false,
  required: ['overridePersonality', 'overrideTone', 'overrideBehavior', 'activeDirectives'],
  properties: {
    overridePersonality: { type: ['string', 'null'] },
    overrideTone: { type: ['string', 'null'] },
    overrideBehavior: { type: ['string', 'null'] },
    activeDirectives: {
      type: 'array',
      items: { type: 'string' },
    },
  },
};

export const SignalType = {
  HYDRATE: 'hippocampus.hydrate',
  REMEMBER: 'hippocampus.remember',
  CONSOLIDATE: 'hippocampus.consolidate',
  RECALL: 'hippocampus.recall',

  READY: 'hippocampus.ready',
  RECALLED: 'hippocampus.recalled',
  PERSONALITY_UPDATED: 'hippocampus.personality-updated',
  CONSOLIDATED: 'hippocampus.consolidated',
  ERROR: 'hippocampus.error',
} as const;

export const DataType = {
  BODY: 'hippocampus.body',
  HYDRATE_PAYLOAD: 'hippocampus.hydrate.payload',
  REMEMBER_PAYLOAD: 'hippocampus.remember.payload',
  CONSOLIDATE_PAYLOAD: 'hippocampus.consolidate.payload',
  RECALL_PAYLOAD: 'hippocampus.recall.payload',

  READY_RESULT: 'hippocampus.ready.result',
  RECALLED_RESULT: 'hippocampus.recalled.result',
  PERSONALITY_UPDATED_RESULT: 'hippocampus.personality-updated.result',
  CONSOLIDATED_RESULT: 'hippocampus.consolidated.result',
  ERROR_RESULT: 'hippocampus.error.result',
} as const;

export const DEFAULT_HIPPOCAMPUS_BODY = {
  sessionId: '',
  language: 'es',
  embeddingsReady: false,
  embeddingsBackend: 'lexical',
  llmAvailable: false,
  isSynthesizing: false,
  pendingTier1Refresh: false,
  lastTier1Fingerprint: '',
  pendingPreparePayload: null,
  pendingEmbedRequests: [],
  pendingRecallRequests: [],
  pendingUpsertPayload: null,
  pendingFeedbackPayload: null,
  pendingRecallDispatchPayload: null,
  pendingEmbedPayload: null,
  pendingLlmCreateSessionPayload: null,
  pendingSynthInferPayload: null,
  pendingConsolidationQueue: [],
  lastTier1Hits: [],
  personalityProfile: {
    overridePersonality: null,
    overrideTone: null,
    overrideBehavior: null,
    activeDirectives: [],
    source: 'deterministic' as const,
    updatedAt: 0,
  },
  lastReady: null,
  lastRecalled: null,
  lastPersonalityUpdate: null,
  lastConsolidated: null,
  lastError: null,
};
