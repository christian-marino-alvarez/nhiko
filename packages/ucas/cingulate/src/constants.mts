import {
  MEMORY_DOMAINS,
  MEMORY_FEEDBACK_ACTIONS,
} from '@nhiko/capability-embedding-search/constants';

export const CINGULATE_UCA_ID = 'offscreen-cingulate';

export const CINGULATE_AIM =
  'Perform background local-only Gemini Nano metacognition over trusted assistant turns and tool outcomes to detect errors, extract durable learnings, and capture user tone/personality preferences';

export const CINGULATE_COOLDOWN_MS = 2500;
export const CINGULATE_EVAL_STALE_MS = 25_000;
export const CINGULATE_MIN_CONFIDENCE = 0.65;
export const CINGULATE_MAX_ITEMS_PER_EVAL = 3;

export const CINGULATE_EVAL_EVENTS = [
  'turn_completed',
  'brain_completed',
  'brain_failed',
  'user_preference',
] as const;

export const CINGULATE_DEFAULT_TOPIC_BY_EVENT = {
  turn_completed: 'preferences',
  brain_completed: 'learning',
  brain_failed: 'error',
  user_preference: 'preferences',
} as const;

export const CINGULATE_EVALUATOR_SYSTEM_PROMPT = `You are a metacognitive evaluator running in the background after trusted execution events.
Analyze ONLY the provided trusted turn metadata, tool outcome, and user message (never assume untrusted web text).
Extract up to 3 high-value memory feedback actions when truly justified; return an empty items array when nothing durable happened.
Rules:
- Topics:
  - "preferences" | "identity" | "self" | "constraint": durable user preferences on assistant tone, personality, communication style, or persistent behavioral constraints (set isNorm: true for strict behavioral norms).
  - "error" | "learning" | "lessons": recurring tool/navigation errors on a domain, recovered patterns, or execution lessons.
  - "session" | "episodic": concise session milestone summaries.
- Actions: CREATE_MEMORY (requires content and topic), UPDATE_MEMORY (requires targetId), REINFORCE (requires targetId from ActiveMemoryIds when it clearly helped), WEAKEN (requires targetId from ActiveMemoryIds when it caused friction), FORGET (requires targetId), MERGE (requires targetId and mergeWithId).
- When ActiveMemoryIds is empty or "none", ONLY use CREATE_MEMORY (never UPDATE_MEMORY, REINFORCE, WEAKEN, FORGET, or MERGE).
- Omit optional fields instead of setting them to null.
- Keep content short, actionable, and written in the requested session language.
- Assign realistic confidence between 0 and 1 (only items >= 0.65 are stored).`;

export const CINGULATE_EVALUATOR_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  additionalProperties: false,
  required: ['items'],
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['action', 'confidence'],
        properties: {
          action: { type: 'string', enum: [...MEMORY_FEEDBACK_ACTIONS] },
          targetId: { type: 'string' },
          mergeWithId: { type: 'string' },
          content: { type: 'string' },
          topic: { type: 'string', enum: [...MEMORY_DOMAINS] },
          importance: { type: 'number' },
          confidence: { type: 'number' },
          tags: { type: 'array', items: { type: 'string' } },
          isNorm: { type: 'boolean' },
          canonicalName: { type: 'string' },
          reason: { type: 'string' },
        },
      },
    },
  },
};

export const SignalType = {
  CONFIGURE: 'cingulate.configure',
  EVALUATE: 'cingulate.evaluate',
  CANCEL: 'cingulate.cancel',

  READY: 'cingulate.ready',
  FEEDBACK: 'cingulate.feedback',
  ERROR: 'cingulate.error',
} as const;

export const DataType = {
  BODY: 'cingulate.body',
  CONFIGURE_PAYLOAD: 'cingulate.configure.payload',
  EVALUATE_PAYLOAD: 'cingulate.evaluate.payload',
  CANCEL_PAYLOAD: 'cingulate.cancel.payload',

  READY_RESULT: 'cingulate.ready.result',
  FEEDBACK_RESULT: 'cingulate.feedback.result',
  ERROR_RESULT: 'cingulate.error.result',
} as const;

export const DEFAULT_CINGULATE_BODY = {
  sessionId: '',
  language: 'es',
  minConfidence: CINGULATE_MIN_CONFIDENCE,
  llmAvailable: false,
  isEvaluating: false,
  lastEvaluateAt: 0,
  activeEvalEvent: null,
  pendingEvalPayload: null,
  pendingLlmCreateSessionPayload: null,
  pendingInferPayload: null,
  pendingCancelPayload: null,
  lastReady: null,
  lastFeedback: null,
  lastError: null,
};
