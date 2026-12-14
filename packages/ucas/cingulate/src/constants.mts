import {
  MEMORY_DOMAINS,
  MEMORY_FEEDBACK_ACTIONS,
} from '@nhiko/capability-embedding-search/constants';

export const CINGULATE_UCA_ID = 'offscreen-cingulate';

export const CINGULATE_AIM =
  'Perform background cloud-first (REMOTE_FIRST) metacognition with automatic local Gemini Nano fallback over trusted assistant turns and tool outcomes to detect errors, extract durable learnings, and capture user tone/personality preferences';

export const CINGULATE_COOLDOWN_MS = 2500;
export const CINGULATE_EVAL_STALE_MS = 25_000;
export const CINGULATE_MIN_CONFIDENCE = 0.65;
export const CINGULATE_MAX_ITEMS_PER_EVAL = 3;

export const CINGULATE_ANALYST_TEMPERATURE = 0;
export const CINGULATE_ANALYST_TOP_K = 1;
export const CINGULATE_IMPROVER_TEMPERATURE = 0.7;
export const CINGULATE_IMPROVER_TOP_K = 32;
export const CINGULATE_MAX_TRACE_ENTRIES = 12;
export const CINGULATE_MAX_TRACE_LINE_CHARS = 220;

export const CINGULATE_EVAL_PHASES = ['idle', 'audit', 'improve'] as const;
export const CINGULATE_IMPROVE_ALLOWED_TOPICS = ['learning', 'lessons', 'error'] as const;
export const CINGULATE_AUDIT_SEVERITIES = ['none', 'minor', 'major'] as const;
export const CINGULATE_TRACE_STAGES = [
  'started',
  'step_result',
  'frame_evaluated',
  'waiting',
  'pending',
  'preempted',
] as const;

export const CINGULATE_EVAL_EVENTS = [
  'turn_completed',
  'brain_completed',
  'brain_failed',
  'brain_preempted',
  'user_preference',
] as const;

export const CINGULATE_DEFAULT_TOPIC_BY_EVENT = {
  turn_completed: 'episodic',
  brain_completed: 'learning',
  brain_failed: 'error',
  brain_preempted: 'learning',
  user_preference: 'preferences',
} as const;

export const CINGULATE_ALLOWED_TOPICS_BY_EVENT: Record<
  (typeof CINGULATE_EVAL_EVENTS)[number],
  readonly string[]
> = {
  turn_completed: ['session', 'episodic'],
  brain_completed: ['learning', 'lessons', 'session', 'episodic'],
  brain_failed: ['error', 'learning', 'lessons'],
  brain_preempted: ['error', 'learning', 'lessons'],
  user_preference: ['preferences', 'constraint', 'identity', 'self'],
} as const;

export const CINGULATE_FEEDBACK_ITEM_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  additionalProperties: false,
  required: ['action', 'content', 'topic', 'confidence'],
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
};

export const CINGULATE_ANALYST_SYSTEM_PROMPT = `You are a strictly factual metacognitive auditor running in the background after trusted execution traces and internal events.
Analyze ONLY the provided accumulated aim trace and trusted event metadata objectively with zero speculation or invention.
Rules:
- Audit every criterion and requirement in "aim" against the accumulated trace and final outcome.
- Set hadError: true and shouldProposeImprovement: true whenever real execution friction, error, or a wasted loop occurred, including: goalStatus="achieved" while requested criteria or filters in "aim" remained unapplied, goalStatus="noop" (planner returned tool="none" despite an explicit "aim"), event="brain_preempted" or goalStatus="preempted" (user interrupted or superseded an unresolved multi-step or slow flow — audit the root cause against TraceDigest), attempts >= 4, repeated scrolling without progress, wrong control click, HTTP 404 or broken detours, empty or inverted data save, unresolved waiting or pending stages, or failed tool calls.
- Output strict JSON matching the schema with required keys: "hadError", "severity", "rootCause", "evidenceFromTrace", "shouldProposeImprovement".
- When the trace is clean and nothing durable happened, return hadError: false, severity: "none", shouldProposeImprovement: false, rootCause: "", evidenceFromTrace: "", directItems: [].
- For "brain_completed" and "brain_preempted", NEVER store generic page or listing descriptions in "directItems"; leave directItems: [] for routine clean executions (actionable improvements belong to Phase 2).
- Use "directItems" ONLY for non-error "user_preference" events or concrete "episodic" / "session" milestones on clean "turn_completed" turns.
- For "turn_completed", NEVER emit "preferences", "constraint", "identity", "self", "learning", or "lessons" in "directItems"; use only "session" or "episodic" when a concrete session milestone occurred.
- On clean "turn_completed" turns, explicit user decisions to reject, discard, rule out, or shortlist a specific viewed listing or option are concrete "episodic" milestones worth storing in "directItems" (include "hostname" in "tags" when present) so long-term recall prevents re-suggesting discarded options.
- For "user_preference", restrict "identity", "self", "preferences", and "constraint" strictly to how the assistant should communicate, address the user, or behave; NEVER store task search criteria or listing facts under those topics.
- Write every "directItems" "content" string strictly in the exact requested SessionLanguage, with confidence between 0 and 1 (only items >= 0.65 are stored).`;

export const CINGULATE_AUDIT_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  additionalProperties: false,
  required: [
    'hadError',
    'severity',
    'rootCause',
    'evidenceFromTrace',
    'shouldProposeImprovement',
  ],
  properties: {
    hadError: { type: 'boolean' },
    severity: { type: 'string', enum: [...CINGULATE_AUDIT_SEVERITIES] },
    rootCause: { type: 'string' },
    evidenceFromTrace: { type: 'string' },
    shouldProposeImprovement: { type: 'boolean' },
    directItems: {
      type: 'array',
      items: CINGULATE_FEEDBACK_ITEM_JSON_SCHEMA,
    },
  },
};

export const CINGULATE_IMPROVER_SYSTEM_PROMPT = `You are a creative Tier-2 execution strategy designer synthesizing reusable operational tactics from a verified factual audit.
Given the factual diagnosis ("rootCause", "evidenceFromTrace"), "aim", "hostname", "traceDigest", and "ActiveMemoryIds", synthesize up to 3 concrete, actionable, reusable Tier-2 improvement actions.
Rules:
- Specify an imperative tactical instruction for the assistant/Brain on "hostname": state the exact control, panel, filter, scroll direction, or action sequence to execute next time. NEVER attribute automated tool clicks or scrolls to the user, NEVER merely describe that a search failed, and NEVER output vague complaints about UI rendering or restatements of the symptom.
- NEVER propose software-engineering, source-code, architecture, or internal implementation changes for the assistant itself; synthesize ONLY runtime operational tactics executable by the assistant during web interaction.
- NEVER save one-off user search preferences, zones, budgets, or criteria changes as Tier-2 "learning" or "lessons" — synthesize ONLY reusable operational execution tactics tied to "hostname" (and include "hostname" in "tags" when present).
- Allowed actions: CREATE_MEMORY (with topic strictly in "learning", "lessons", or "error"), or UPDATE_MEMORY, REINFORCE, WEAKEN, FORGET ONLY when targeting an existing ID listed in "ActiveMemoryIds".
- When "ActiveMemoryIds" is empty or "none", NEVER emit UPDATE_MEMORY, REINFORCE, WEAKEN, or FORGET; use CREATE_MEMORY only.
- NEVER output "identity", "self", "preferences", "constraint", or isNorm: true.
- Omit optional fields instead of setting them to null.
- Enforce 100% strict SessionLanguage in every "content" field: every single word of "content" MUST be written in the exact requested SessionLanguage with zero mixed English words when SessionLanguage is another language.
- Assign realistic confidence between 0 and 1 (only items >= 0.65 are stored).`;

export const CINGULATE_EVALUATOR_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  additionalProperties: false,
  required: ['items'],
  properties: {
    items: {
      type: 'array',
      items: CINGULATE_FEEDBACK_ITEM_JSON_SCHEMA,
    },
  },
};

export const SignalType = {
  CONFIGURE: 'cingulate.configure',
  TRACE_APPEND: 'cingulate.trace-append',
  EVALUATE: 'cingulate.evaluate',
  CANCEL: 'cingulate.cancel',

  READY: 'cingulate.ready',
  FEEDBACK: 'cingulate.feedback',
  ERROR: 'cingulate.error',
} as const;

export const DataType = {
  BODY: 'cingulate.body',
  CONFIGURE_PAYLOAD: 'cingulate.configure.payload',
  TRACE_APPEND_PAYLOAD: 'cingulate.trace-append.payload',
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
  evalPhase: 'idle' as (typeof CINGULATE_EVAL_PHASES)[number],
  lastEvaluateAt: 0,
  activeEvalEvent: null,
  activeTraceRootHash: null,
  activeTraceAim: null,
  traceDigestLines: [] as string[],
  activeAuditDiagnosis: null,
  pendingEvalPayload: null,
  pendingLlmCreateSessionPayload: null,
  pendingInferPayload: null,
  pendingCancelPayload: null,
  lastReady: null,
  lastFeedback: null,
  lastError: null,
};
