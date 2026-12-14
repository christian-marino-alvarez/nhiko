import {
  MEMORY_DOMAINS,
  MEMORY_FEEDBACK_ACTIONS,
} from '@nhiko/capability-embedding-search/constants';

export const CINGULATE_UCA_ID = 'offscreen-cingulate';

export const CINGULATE_AIM =
  'Perform background cloud-first (REMOTE_FIRST) metacognition with automatic local Gemini Nano fallback over a sequential StreamPipeline (OffscreenStreamPipeline) to detect errors, extract durable learnings, and capture user tone/personality preferences';

export const CINGULATE_COOLDOWN_MS = 2500;
export const CINGULATE_MIN_CONFIDENCE = 0.65;
export const CINGULATE_MAX_ITEMS_PER_EVAL = 3;
export const CINGULATE_MAX_KNOWN_MEMORY_IDS = 32;
export const CINGULATE_STREAM_MAX_BUFFERED = 8;
export const CINGULATE_TRANSFORM_TIMEOUT_MS = 30_000;
export const CINGULATE_WRITE_TIMEOUT_MS = 15_000;

export const CINGULATE_EVAL_PRIORITY_BY_EVENT = {
  brain_failed: 3,
  brain_preempted: 3,
  brain_completed: 2,
  turn_completed: 1,
  passive_observation: 0,
} as const;

export const CINGULATE_ANALYST_TEMPERATURE = 0;
export const CINGULATE_ANALYST_TOP_K = 1;
export const CINGULATE_IMPROVER_TEMPERATURE = 0.7;
export const CINGULATE_IMPROVER_TOP_K = 32;
export const CINGULATE_MAX_TRACE_ENTRIES = 12;
export const CINGULATE_MAX_TRACE_LINE_CHARS = 220;

export const CINGULATE_EVAL_PHASES = ['idle', 'audit', 'improve'] as const;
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
  'passive_observation',
] as const;

export const CINGULATE_DEFAULT_TOPIC_BY_EVENT = {
  turn_completed: 'episodic',
  brain_completed: 'learning',
  brain_failed: 'error',
  brain_preempted: 'learning',
  passive_observation: 'episodic',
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
  SET_GATE: 'cingulate.set-gate',
  WRITE_ACK: 'cingulate.write-ack',
  CANCEL: 'cingulate.cancel',

  READY: 'cingulate.ready',
  FEEDBACK: 'cingulate.feedback',
  EVALUATED: 'cingulate.evaluated',
  ERROR: 'cingulate.error',
} as const;

export const DataType = {
  BODY: 'cingulate.body',
  CONFIGURE_PAYLOAD: 'cingulate.configure.payload',
  TRACE_APPEND_PAYLOAD: 'cingulate.trace-append.payload',
  EVALUATE_PAYLOAD: 'cingulate.evaluate.payload',
  SET_GATE_PAYLOAD: 'cingulate.set-gate.payload',
  WRITE_ACK_PAYLOAD: 'cingulate.write-ack.payload',
  CANCEL_PAYLOAD: 'cingulate.cancel.payload',

  READY_RESULT: 'cingulate.ready.result',
  FEEDBACK_RESULT: 'cingulate.feedback.result',
  EVALUATED_RESULT: 'cingulate.evaluated.result',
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
  activePipelineId: null,
  activeWritePipelineId: null,
  activeWriteEvent: null,
  activeWriteItemCount: 0,
  activeWriteBatchTopics: [] as string[],
  knownMemoryEntries: [] as Array<{ id: string; isTier1: boolean }>,
  activeEvalEvent: null,
  activeTraceRootHash: null,
  activeTraceAim: null,
  traceDigestLines: [] as string[],
  activeEvalTraceLines: [] as string[],
  activeEvalTraceAim: null,
  activeAuditDiagnosis: null,
  pendingPipelineConfigurePayload: null,
  pendingPipelineResetPayload: null,
  pendingCancelPayload: null,
  pendingLlmCreateSessionPayload: null,
  pendingPipelineFailPayload: null,
  pendingPipelineTransformedPayload: null,
  pendingPipelineWrittenPayload: null,
  pendingInferPayload: null,
  lastReady: null,
  lastFeedback: null,
  lastEvaluated: null,
  lastError: null,
};
