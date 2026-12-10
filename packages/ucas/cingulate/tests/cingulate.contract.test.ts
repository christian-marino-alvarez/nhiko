import assert from 'node:assert/strict';
import test from 'node:test';
import { DispositionSignal } from '@christian-marino-alvarez/uca-core';
import {
  LlmDriver,
  LlmIntent,
  LlmProvider,
  LlmRoutingPolicy,
  SignalType as LlmSignalType,
} from '@nhiko/uca-llm/constants';
import {
  CINGULATE_ALLOWED_TOPICS_BY_EVENT,
  CINGULATE_ANALYST_SYSTEM_PROMPT,
  CINGULATE_ANALYST_TEMPERATURE,
  CINGULATE_ANALYST_TOP_K,
  CINGULATE_AUDIT_JSON_SCHEMA,
  CINGULATE_DEFAULT_TOPIC_BY_EVENT,
  CINGULATE_EVAL_EVENTS,
  CINGULATE_EVAL_STALE_MS,
  CINGULATE_EVALUATOR_JSON_SCHEMA,
  CINGULATE_IMPROVE_ALLOWED_TOPICS,
  CINGULATE_IMPROVER_SYSTEM_PROMPT,
  CINGULATE_IMPROVER_TEMPERATURE,
  CINGULATE_IMPROVER_TOP_K,
  CINGULATE_MAX_TRACE_ENTRIES,
  CINGULATE_MAX_TRACE_LINE_CHARS,
  CINGULATE_TRACE_STAGES,
  SignalType as CingulateSignalType,
} from '../src/constants.mjs';
import { OffscreenCingulateUca } from '../src/engine/offscreen.mjs';

function emitSignal(
  uca: { target?: EventTarget },
  property: string,
  value: unknown,
  source = 'test',
): void {
  uca.target?.dispatchEvent(
    new CustomEvent(property, {
      detail: { source, property, value, timestamp: Date.now() },
      bubbles: true,
    }),
  );
}

function listenSignal<T = unknown>(
  uca: { target?: EventTarget },
  property: string,
  handler: (value: T) => void,
): void {
  uca.target?.addEventListener(property, (event) => {
    const detail = (event as CustomEvent<{ value?: T }>).detail;
    if (detail && 'value' in detail) {
      handler(detail.value as T);
    }
  });
}

test('Cingulate schemas and prompts enforce two-phase contract and strict topic gating', () => {
  const evalProperties = CINGULATE_EVALUATOR_JSON_SCHEMA.properties as {
    items?: { items?: { required?: string[] } };
  };
  const evalRequired = evalProperties.items?.items?.required ?? [];
  assert.deepEqual(evalRequired, ['action', 'content', 'topic', 'confidence']);

  const auditRequired = (CINGULATE_AUDIT_JSON_SCHEMA.required ?? []) as string[];
  assert.deepEqual(auditRequired, [
    'hadError',
    'severity',
    'rootCause',
    'evidenceFromTrace',
    'shouldProposeImprovement',
  ]);

  assert.ok(CINGULATE_ANALYST_SYSTEM_PROMPT.includes('SessionLanguage'));
  assert.ok(CINGULATE_ANALYST_SYSTEM_PROMPT.includes('goalStatus="noop"'));
  assert.ok(CINGULATE_ANALYST_SYSTEM_PROMPT.includes('event="brain_preempted"'));
  assert.ok(CINGULATE_IMPROVER_SYSTEM_PROMPT.includes('Tier-2'));
  assert.ok(CINGULATE_IMPROVER_SYSTEM_PROMPT.includes('SessionLanguage'));
  assert.ok(CINGULATE_IMPROVER_SYSTEM_PROMPT.includes('imperative tactical instruction'));
  assert.ok(
    CINGULATE_IMPROVER_SYSTEM_PROMPT.includes('NEVER attribute automated tool clicks or scrolls to the user'),
  );
  assert.ok(
    CINGULATE_IMPROVER_SYSTEM_PROMPT.includes(
      'NEVER propose software-engineering, source-code, architecture, or internal implementation changes for the assistant itself',
    ),
  );
  assert.ok(
    CINGULATE_IMPROVER_SYSTEM_PROMPT.includes('NEVER save one-off user search preferences'),
  );
  assert.ok(CINGULATE_TRACE_STAGES.includes('preempted'));
  assert.ok(CINGULATE_EVAL_EVENTS.includes('brain_preempted'));
  assert.equal(CINGULATE_DEFAULT_TOPIC_BY_EVENT.brain_preempted, 'learning');
  assert.deepEqual(CINGULATE_ALLOWED_TOPICS_BY_EVENT.brain_preempted, [
    'error',
    'learning',
    'lessons',
  ]);
  assert.deepEqual(CINGULATE_ALLOWED_TOPICS_BY_EVENT.turn_completed, ['session', 'episodic']);
  assert.deepEqual(CINGULATE_IMPROVE_ALLOWED_TOPICS, ['learning', 'lessons', 'error']);
});

test('cingulate.configure creates isolated REMOTE_FIRST analyst session with T=0 and topK=1', () => {
  const cingulate = new OffscreenCingulateUca();
  cingulate.innervate();

  const createSessions: Array<{
    policy?: string;
    temperature?: number;
    topK?: number;
    systemInstruction?: string;
    language?: string;
    isolatedBridge?: boolean;
  }> = [];
  listenSignal<(typeof createSessions)[number]>(
    cingulate,
    LlmSignalType.CREATE_SESSION,
    (v) => createSessions.push(v),
  );

  emitSignal(cingulate, CingulateSignalType.CONFIGURE, {
    sessionId: 'sess-1',
    language: 'es',
    minConfidence: 0.7,
  });

  assert.equal(createSessions.length, 1);
  assert.equal(createSessions[0].policy, LlmRoutingPolicy.REMOTE_FIRST);
  assert.equal(createSessions[0].temperature, CINGULATE_ANALYST_TEMPERATURE);
  assert.equal(createSessions[0].topK, CINGULATE_ANALYST_TOP_K);
  assert.equal(createSessions[0].systemInstruction, CINGULATE_ANALYST_SYSTEM_PROMPT);
  assert.equal(createSessions[0].language, 'es');
  assert.equal(createSessions[0].isolatedBridge, true);

  cingulate.denervate();
});

test('cingulate.ready is deduplicated across llm.status transitions and llm.session-created', () => {
  const cingulate = new OffscreenCingulateUca();
  cingulate.innervate();

  const readyEvents: Array<{ llmAvailable: boolean }> = [];
  listenSignal<(typeof readyEvents)[number]>(cingulate, CingulateSignalType.READY, (v) =>
    readyEvents.push(v),
  );

  emitSignal(
    cingulate,
    LlmSignalType.STATUS,
    { status: 'ready' },
    'offscreen-cingulate:offscreen-llm',
  );
  emitSignal(
    cingulate,
    LlmSignalType.SESSION_CREATED,
    { created: true, driver: 'prompt-api', timestamp: Date.now() },
    'offscreen-cingulate:offscreen-llm',
  );
  emitSignal(
    cingulate,
    LlmSignalType.STATUS,
    { status: 'inferring' },
    'offscreen-cingulate:offscreen-llm',
  );
  emitSignal(
    cingulate,
    LlmSignalType.STATUS,
    { status: 'ready', suitability: { promptApiStatus: 'readily' } },
    'offscreen-cingulate:offscreen-llm',
  );

  assert.equal(readyEvents.length, 1);
  assert.equal(readyEvents[0].llmAvailable, true);

  cingulate.denervate();
});

test('cingulate.trace-append buffers bounded traceDigestLines in disposition with zero llm.append pulses', () => {
  const cingulate = new OffscreenCingulateUca();
  cingulate.innervate();

  const appends: unknown[] = [];
  listenSignal(cingulate, LlmSignalType.APPEND, (v) => appends.push(v));

  emitSignal(cingulate, CingulateSignalType.TRACE_APPEND, {
    rootActionHash: 'root-0',
    actionHash: 'root-0',
    aim: 'Buscar pisos antes de ready',
    stage: 'started',
    attempt: 1,
    maxAttempts: 6,
    timestamp: Date.now(),
  });
  assert.equal(appends.length, 0);
  assert.equal(cingulate.body?.activeTraceRootHash, 'root-0');
  assert.equal(cingulate.body?.traceDigestLines.length, 1);

  emitSignal(
    cingulate,
    LlmSignalType.STATUS,
    { status: 'ready' },
    'offscreen-cingulate:offscreen-llm',
  );

  // New rootActionHash resets traceDigestLines and caps line length without emitting llm.append
  const longSummary = 'x'.repeat(400);
  emitSignal(cingulate, CingulateSignalType.TRACE_APPEND, {
    rootActionHash: 'root-1',
    actionHash: 'root-1',
    aim: 'Filtrar por 2 habitaciones',
    stage: 'started',
    attempt: 1,
    maxAttempts: 6,
    hostname: 'example.com',
    actionsSummary: longSummary,
    timestamp: Date.now(),
  });

  assert.equal(appends.length, 0);
  assert.equal(cingulate.body?.activeTraceRootHash, 'root-1');
  assert.equal(cingulate.body?.traceDigestLines.length, 1);
  const firstLine = cingulate.body?.traceDigestLines[0] ?? '';
  assert.ok(firstLine.length <= CINGULATE_MAX_TRACE_LINE_CHARS);
  assert.ok(firstLine.includes('[TRACE #1/6 started]'));

  // Subsequent steps cap at CINGULATE_MAX_TRACE_ENTRIES with zero llm.append pulses
  for (let i = 2; i <= CINGULATE_MAX_TRACE_ENTRIES + 3; i += 1) {
    emitSignal(cingulate, CingulateSignalType.TRACE_APPEND, {
      rootActionHash: 'root-1',
      actionHash: `root-1:try_${i}`,
      aim: 'Filtrar por 2 habitaciones',
      stage: 'step_result',
      attempt: i,
      maxAttempts: 6,
      stepSummary: `step ${i}`,
      timestamp: Date.now(),
    });
  }

  assert.equal(appends.length, 0);
  assert.equal(cingulate.body?.traceDigestLines.length, CINGULATE_MAX_TRACE_ENTRIES);

  cingulate.denervate();
});

test('Phase 1 uses fresh clone with inline TraceDigest and short-circuits cleanly when hadError is false', () => {
  const cingulate = new OffscreenCingulateUca();
  cingulate.innervate();

  const appends: unknown[] = [];
  const infers: Array<{
    prompt: string;
    intent?: string;
    temperature?: number;
    topK?: number;
    adoptDraftClone?: boolean;
    useFreshClone?: boolean;
    omitResponseConstraintInput?: boolean;
    responseConstraint?: Record<string, unknown>;
  }> = [];
  const feedbacks: Array<{
    event: string;
    source: string;
    items: Array<{ action: string; content?: string; topic?: string; confidence: number }>;
  }> = [];

  listenSignal(cingulate, LlmSignalType.APPEND, (v) => appends.push(v));
  listenSignal<(typeof infers)[number]>(cingulate, LlmSignalType.INFER, (v) => infers.push(v));
  listenSignal<(typeof feedbacks)[number]>(cingulate, CingulateSignalType.FEEDBACK, (v) =>
    feedbacks.push(v),
  );

  emitSignal(
    cingulate,
    LlmSignalType.STATUS,
    { status: 'ready' },
    'offscreen-cingulate:offscreen-llm',
  );

  emitSignal(cingulate, CingulateSignalType.TRACE_APPEND, {
    rootActionHash: 'root-clean',
    actionHash: 'root-clean',
    aim: 'Abrir listado',
    stage: 'started',
    attempt: 1,
    maxAttempts: 6,
    hostname: 'portal.example',
    timestamp: Date.now(),
  });

  emitSignal(cingulate, CingulateSignalType.EVALUATE, {
    event: 'brain_completed',
    language: 'es',
    aim: 'Abrir listado',
    goalStatus: 'achieved',
    attempts: 1,
    maxAttempts: 6,
    rootActionHash: 'root-clean',
    hostname: 'portal.example',
    toolName: 'page.click_at',
    toolOk: true,
  });

  assert.equal(appends.length, 0);
  assert.equal(infers.length, 1);
  assert.equal(infers[0].intent, LlmIntent.FAST);
  assert.equal(infers[0].temperature, CINGULATE_ANALYST_TEMPERATURE);
  assert.equal(infers[0].topK, CINGULATE_ANALYST_TOP_K);
  assert.equal(infers[0].adoptDraftClone, undefined);
  assert.equal(infers[0].useFreshClone, true);
  assert.equal(infers[0].omitResponseConstraintInput, true);
  assert.ok(infers[0].prompt.includes('TraceDigest:'));
  assert.ok(infers[0].prompt.includes('[TRACE #1/6 started]'));
  assert.equal(infers[0].responseConstraint, CINGULATE_AUDIT_JSON_SCHEMA);
  assert.equal(cingulate.body?.evalPhase, 'audit');
  assert.equal(cingulate.body?.activeTraceRootHash, null);

  emitSignal(
    cingulate,
    LlmSignalType.RESPONSE,
    {
      text: JSON.stringify({
        hadError: false,
        severity: 'none',
        rootCause: '',
        evidenceFromTrace: '',
        shouldProposeImprovement: false,
        directItems: [],
      }),
    },
    'offscreen-cingulate:offscreen-llm',
  );

  // Short-circuited: zero Phase 2 calls, zero feedback, trace cleared
  assert.equal(infers.length, 1);
  assert.equal(infers[0].adoptDraftClone, undefined);
  assert.equal(infers[0].useFreshClone, true);
  assert.equal(feedbacks.length, 0);
  assert.equal(cingulate.body?.evalPhase, 'idle');
  assert.equal(cingulate.body?.isEvaluating, false);
  assert.deepEqual(cingulate.body?.traceDigestLines, []);

  cingulate.denervate();
});

test('Phase 1 -> Phase 2 transitions at T=0.7/topK=32, blocks Tier-1 topics and strips isNorm', () => {
  const cingulate = new OffscreenCingulateUca();
  cingulate.innervate();

  const infers: Array<{
    prompt: string;
    intent?: string;
    temperature?: number;
    topK?: number;
    systemInstruction?: string;
    adoptDraftClone?: boolean;
    useFreshClone?: boolean;
    omitResponseConstraintInput?: boolean;
    responseConstraint?: Record<string, unknown>;
  }> = [];
  const feedbacks: Array<{
    event: string;
    items: Array<{
      action: string;
      targetId?: string;
      content?: string;
      topic?: string;
      confidence: number;
      isNorm?: boolean;
    }>;
  }> = [];

  listenSignal<(typeof infers)[number]>(cingulate, LlmSignalType.INFER, (v) => infers.push(v));
  listenSignal<(typeof feedbacks)[number]>(cingulate, CingulateSignalType.FEEDBACK, (v) =>
    feedbacks.push(v),
  );

  emitSignal(
    cingulate,
    LlmSignalType.STATUS,
    { status: 'ready' },
    'offscreen-cingulate:offscreen-llm',
  );

  emitSignal(cingulate, CingulateSignalType.TRACE_APPEND, {
    rootActionHash: 'root-err',
    actionHash: 'root-err',
    aim: 'Aplicar filtro de precio',
    stage: 'started',
    attempt: 1,
    maxAttempts: 6,
    hostname: 'portal.example',
    actionsSummary: 'page.scroll',
    timestamp: Date.now(),
  });
  emitSignal(cingulate, CingulateSignalType.TRACE_APPEND, {
    rootActionHash: 'root-err',
    actionHash: 'root-err:try_2',
    aim: 'Aplicar filtro de precio',
    stage: 'frame_evaluated',
    attempt: 2,
    maxAttempts: 6,
    goalStatus: 'in_progress',
    visualSummary: 'Scrolled without opening filter panel',
    timestamp: Date.now(),
  });

  emitSignal(cingulate, CingulateSignalType.EVALUATE, {
    event: 'brain_failed',
    language: 'es',
    aim: 'Aplicar filtro de precio',
    goalStatus: 'blocked',
    attempts: 2,
    maxAttempts: 6,
    rootActionHash: 'root-err',
    hostname: 'portal.example',
    toolName: 'page.scroll',
    toolOk: false,
    errorMessage: 'Reached bottom without applying filter',
    recalledMemoryIds: ['mem-bad-1'],
  });

  assert.equal(infers.length, 1);
  assert.equal(infers[0].adoptDraftClone, undefined);
  assert.equal(infers[0].useFreshClone, true);
  assert.ok(infers[0].prompt.includes('TraceDigest:'));
  assert.ok(infers[0].prompt.includes('[TRACE #1/6 started]'));
  assert.ok(infers[0].prompt.includes('[TRACE #2/6 frame_evaluated]'));

  // Phase 1 reports a verified error requiring improvement
  emitSignal(
    cingulate,
    LlmSignalType.RESPONSE,
    {
      text: JSON.stringify({
        hadError: true,
        severity: 'major',
        rootCause: 'Repeated page.scroll instead of opening the filter button.',
        evidenceFromTrace: '[TRACE #2/6 frame_evaluated] Scrolled without opening filter panel',
        shouldProposeImprovement: true,
      }),
    },
    'offscreen-cingulate:offscreen-llm',
  );

  assert.equal(infers.length, 2);
  assert.equal(cingulate.body?.evalPhase, 'improve');
  assert.equal(infers[1].intent, LlmIntent.REASONING);
  assert.equal(infers[1].temperature, CINGULATE_IMPROVER_TEMPERATURE);
  assert.equal(infers[1].topK, CINGULATE_IMPROVER_TOP_K);
  assert.equal(infers[1].systemInstruction, CINGULATE_IMPROVER_SYSTEM_PROMPT);
  assert.equal(infers[1].useFreshClone, true);
  assert.equal(infers[1].omitResponseConstraintInput, true);
  assert.equal(infers[1].responseConstraint, CINGULATE_EVALUATOR_JSON_SCHEMA);
  assert.ok(infers[1].prompt.includes('TraceDigest:'));
  assert.ok(infers[1].prompt.includes('Repeated page.scroll'));

  // Phase 2 emits a blocked Tier-1 topic, a valid Tier-2 lesson with isNorm: true, and a WEAKEN
  emitSignal(
    cingulate,
    LlmSignalType.RESPONSE,
    {
      text: JSON.stringify({
        items: [
          {
            action: 'CREATE_MEMORY',
            content: 'Intento indebido de modificar identidad.',
            topic: 'identity',
            confidence: 0.95,
          },
          {
            action: 'CREATE_MEMORY',
            content: 'Intento indebido de preferencia.',
            topic: 'preferences',
            confidence: 0.95,
          },
          {
            action: 'CREATE_MEMORY',
            content: 'En portal.example abrir primero el panel de filtros antes de hacer scroll.',
            topic: 'lessons',
            confidence: 0.88,
            isNorm: true,
          },
          {
            action: 'WEAKEN',
            targetId: 'mem-bad-1',
            content: 'Estrategia de scroll repetido causó bloqueo.',
            topic: 'error',
            confidence: 0.8,
            isNorm: true,
          },
        ],
      }),
    },
    'offscreen-cingulate:offscreen-llm',
  );

  assert.equal(feedbacks.length, 1);
  assert.equal(feedbacks[0].items.length, 2);
  assert.equal(feedbacks[0].items[0].action, 'CREATE_MEMORY');
  assert.equal(feedbacks[0].items[0].topic, 'lessons');
  assert.equal(feedbacks[0].items[0].isNorm, undefined);
  assert.equal(feedbacks[0].items[1].action, 'WEAKEN');
  assert.equal(feedbacks[0].items[1].targetId, 'mem-bad-1');
  assert.equal(feedbacks[0].items[1].isNorm, undefined);
  assert.equal(cingulate.body?.evalPhase, 'idle');
  assert.deepEqual(cingulate.body?.traceDigestLines, []);

  cingulate.denervate();
});

test('turn_completed blocks preferences/constraint/identity/self/learning/lessons and accepts session/episodic', () => {
  const cingulate = new OffscreenCingulateUca();
  cingulate.innervate();

  const feedbacks: Array<{
    items: Array<{ action: string; content?: string; topic?: string; isNorm?: boolean }>;
  }> = [];
  listenSignal<(typeof feedbacks)[number]>(cingulate, CingulateSignalType.FEEDBACK, (v) =>
    feedbacks.push(v),
  );

  emitSignal(
    cingulate,
    LlmSignalType.STATUS,
    { status: 'ready' },
    'offscreen-cingulate:offscreen-llm',
  );

  emitSignal(cingulate, CingulateSignalType.EVALUATE, {
    event: 'turn_completed',
    language: 'es',
    userMessage: 'Prefiero pisos con terraza en Salamanca',
    assistantSpeech: 'Anotado, buscamos en Salamanca.',
  });

  emitSignal(
    cingulate,
    LlmSignalType.RESPONSE,
    {
      text: JSON.stringify({
        hadError: false,
        severity: 'none',
        rootCause: '',
        evidenceFromTrace: '',
        shouldProposeImprovement: false,
        directItems: [
          {
            action: 'CREATE_MEMORY',
            content: 'No debe guardarse como preferencia.',
            topic: 'preferences',
            confidence: 0.95,
          },
          {
            action: 'CREATE_MEMORY',
            content: 'No debe guardarse como norma.',
            topic: 'constraint',
            confidence: 0.95,
            isNorm: true,
          },
          {
            action: 'CREATE_MEMORY',
            content: 'No debe guardarse como identidad.',
            topic: 'identity',
            confidence: 0.95,
          },
          {
            action: 'CREATE_MEMORY',
            reason: 'Búsqueda iniciada en Salamanca con terraza.',
            confidence: 0.85,
          },
          {
            action: 'CREATE_MEMORY',
            content: 'Hito de sesión confirmado.',
            topic: 'session',
            confidence: 0.82,
          },
        ],
      }),
    },
    'offscreen-cingulate:offscreen-llm',
  );

  assert.equal(feedbacks.length, 1);
  assert.deepEqual(
    feedbacks[0].items.map((item) => item.topic),
    [CINGULATE_DEFAULT_TOPIC_BY_EVENT.turn_completed, 'session'],
  );
  assert.equal(feedbacks[0].items[0].content, 'Búsqueda iniciada en Salamanca con terraza.');

  cingulate.denervate();
});

test('user_preference allows identity/preferences/constraint and filters low-confidence items', () => {
  const cingulate = new OffscreenCingulateUca();
  cingulate.innervate();

  const feedbacks: Array<{
    items: Array<{ topic?: string; confidence: number }>;
  }> = [];
  listenSignal<(typeof feedbacks)[number]>(cingulate, CingulateSignalType.FEEDBACK, (v) =>
    feedbacks.push(v),
  );

  emitSignal(
    cingulate,
    LlmSignalType.STATUS,
    { status: 'ready' },
    'offscreen-cingulate:offscreen-llm',
  );

  emitSignal(cingulate, CingulateSignalType.EVALUATE, {
    event: 'user_preference',
    language: 'es',
    userMessage: 'Háblame siempre de tú y sin tecnicismos',
  });

  emitSignal(
    cingulate,
    LlmSignalType.RESPONSE,
    {
      text: JSON.stringify({
        hadError: false,
        severity: 'none',
        rootCause: '',
        evidenceFromTrace: '',
        shouldProposeImprovement: false,
        directItems: [
          {
            action: 'CREATE_MEMORY',
            content: 'Tutear siempre al usuario.',
            topic: 'identity',
            confidence: 0.92,
          },
          {
            action: 'CREATE_MEMORY',
            content: 'Mantener tono cercano.',
            topic: 'preferences',
            confidence: 0.88,
          },
          {
            action: 'CREATE_MEMORY',
            content: 'Evitar tecnicismos.',
            topic: 'constraint',
            confidence: 0.85,
            isNorm: true,
          },
          {
            action: 'CREATE_MEMORY',
            content: 'Item de baja confianza.',
            topic: 'preferences',
            confidence: 0.4,
          },
        ],
      }),
    },
    'offscreen-cingulate:offscreen-llm',
  );

  assert.equal(feedbacks.length, 1);
  assert.deepEqual(
    feedbacks[0].items.map((item) => item.topic),
    ['identity', 'preferences', 'constraint'],
  );

  cingulate.denervate();
});

test('brain_completed and brain_failed bypass cooldown while turn_completed respects it', () => {
  const cingulate = new OffscreenCingulateUca();
  cingulate.innervate();

  const infers: Array<{ prompt: string }> = [];
  listenSignal<(typeof infers)[number]>(cingulate, LlmSignalType.INFER, (v) => infers.push(v));

  emitSignal(
    cingulate,
    LlmSignalType.STATUS,
    { status: 'ready' },
    'offscreen-cingulate:offscreen-llm',
  );

  emitSignal(cingulate, CingulateSignalType.EVALUATE, {
    event: 'turn_completed',
    language: 'es',
    userMessage: 'Hola',
    assistantSpeech: 'Hola.',
  });
  emitSignal(
    cingulate,
    LlmSignalType.RESPONSE,
    {
      text: JSON.stringify({
        hadError: false,
        severity: 'none',
        rootCause: '',
        evidenceFromTrace: '',
        shouldProposeImprovement: false,
      }),
    },
    'offscreen-cingulate:offscreen-llm',
  );
  assert.equal(infers.length, 1);

  // Another turn_completed within 2500ms cooldown is dropped
  emitSignal(cingulate, CingulateSignalType.EVALUATE, {
    event: 'turn_completed',
    language: 'es',
    userMessage: 'Gracias',
    assistantSpeech: 'De nada.',
  });
  assert.equal(infers.length, 1);

  // brain_completed within cooldown bypasses cooldown immediately
  emitSignal(cingulate, CingulateSignalType.EVALUATE, {
    event: 'brain_completed',
    language: 'es',
    aim: 'Abrir página',
    goalStatus: 'achieved',
  });
  assert.equal(infers.length, 2);

  cingulate.denervate();
});

test('handleLlmError and handleCancel reset evalPhase, activeAuditDiagnosis, and traceDigestLines', () => {
  const cingulate = new OffscreenCingulateUca();
  cingulate.innervate();

  const errors: Array<{ operation: string }> = [];
  listenSignal<(typeof errors)[number]>(cingulate, CingulateSignalType.ERROR, (v) =>
    errors.push(v),
  );

  emitSignal(
    cingulate,
    LlmSignalType.STATUS,
    { status: 'ready' },
    'offscreen-cingulate:offscreen-llm',
  );

  emitSignal(cingulate, CingulateSignalType.TRACE_APPEND, {
    rootActionHash: 'root-cancel',
    actionHash: 'root-cancel',
    aim: 'Buscar',
    stage: 'started',
    attempt: 1,
    maxAttempts: 6,
    timestamp: Date.now(),
  });
  emitSignal(cingulate, CingulateSignalType.EVALUATE, {
    event: 'brain_completed',
    language: 'es',
    rootActionHash: 'root-cancel',
  });
  emitSignal(cingulate, CingulateSignalType.CANCEL, { reason: 'barge_in' });

  assert.equal(cingulate.body?.evalPhase, 'idle');
  assert.equal(cingulate.body?.activeAuditDiagnosis, null);
  assert.deepEqual(cingulate.body?.traceDigestLines, []);
  assert.equal(cingulate.body?.isEvaluating, false);

  // Now verify handleLlmError resets Phase 2 state cleanly
  emitSignal(cingulate, CingulateSignalType.TRACE_APPEND, {
    rootActionHash: 'root-err-2',
    actionHash: 'root-err-2',
    aim: 'Filtrar',
    stage: 'started',
    attempt: 1,
    maxAttempts: 6,
    timestamp: Date.now(),
  });
  emitSignal(cingulate, CingulateSignalType.EVALUATE, {
    event: 'brain_failed',
    language: 'es',
    rootActionHash: 'root-err-2',
  });
  emitSignal(
    cingulate,
    LlmSignalType.RESPONSE,
    {
      text: JSON.stringify({
        hadError: true,
        severity: 'minor',
        rootCause: 'Click failed',
        evidenceFromTrace: 'line 1',
        shouldProposeImprovement: true,
      }),
    },
    'offscreen-cingulate:offscreen-llm',
  );
  assert.equal(cingulate.body?.evalPhase, 'improve');

  emitSignal(
    cingulate,
    LlmSignalType.ERROR,
    { operation: 'infer', message: 'Nano session failed' },
    'offscreen-cingulate:offscreen-llm',
  );

  assert.equal(errors.length, 1);
  assert.equal(cingulate.body?.evalPhase, 'idle');
  assert.equal(cingulate.body?.activeAuditDiagnosis, null);
  assert.deepEqual(cingulate.body?.traceDigestLines, []);
  assert.equal(cingulate.body?.isEvaluating, false);

  cingulate.denervate();
});

test('Buffered trace-append during isEvaluating inlines full TraceDigest into Phase 1 with fresh clone', () => {
  const cingulate = new OffscreenCingulateUca();
  cingulate.innervate();

  const appends: unknown[] = [];
  const infers: Array<{
    prompt: string;
    adoptDraftClone?: boolean;
    useFreshClone?: boolean;
  }> = [];
  listenSignal(cingulate, LlmSignalType.APPEND, (v) => appends.push(v));
  listenSignal<(typeof infers)[number]>(cingulate, LlmSignalType.INFER, (v) => infers.push(v));

  emitSignal(
    cingulate,
    LlmSignalType.STATUS,
    { status: 'ready' },
    'offscreen-cingulate:offscreen-llm',
  );

  // Start an unrelated turn_completed evaluation so isEvaluating === true
  emitSignal(cingulate, CingulateSignalType.EVALUATE, {
    event: 'turn_completed',
    language: 'es',
    userMessage: 'Busca pisos en Bilbao',
    assistantSpeech: 'Buscando pisos en Bilbao.',
  });
  assert.equal(infers.length, 1);
  assert.equal(cingulate.body?.isEvaluating, true);

  // trace-append arrives while isEvaluating === true -> buffered in disposition, zero llm.append
  emitSignal(cingulate, CingulateSignalType.TRACE_APPEND, {
    rootActionHash: 'root-buffered',
    actionHash: 'root-buffered',
    aim: 'Buscar pisos en Bilbao',
    stage: 'started',
    attempt: 1,
    maxAttempts: 6,
    hostname: 'portal.example',
    actionsSummary: 'tabs.search',
    timestamp: Date.now(),
  });
  assert.equal(appends.length, 0);
  assert.equal(cingulate.body?.traceDigestLines.length, 1);

  // Finish turn_completed cleanly; buffered trace for root-buffered must survive
  emitSignal(
    cingulate,
    LlmSignalType.RESPONSE,
    {
      text: JSON.stringify({
        hadError: false,
        severity: 'none',
        rootCause: '',
        evidenceFromTrace: '',
        shouldProposeImprovement: false,
      }),
    },
    'offscreen-cingulate:offscreen-llm',
  );
  assert.equal(cingulate.body?.isEvaluating, false);
  assert.equal(cingulate.body?.traceDigestLines.length, 1);

  // Subsequent brain_completed with matching rootActionHash uses fresh clone + inline TraceDigest
  emitSignal(cingulate, CingulateSignalType.EVALUATE, {
    event: 'brain_completed',
    language: 'es',
    aim: 'Buscar pisos en Bilbao',
    goalStatus: 'achieved',
    rootActionHash: 'root-buffered',
  });
  assert.equal(appends.length, 0);
  assert.equal(infers.length, 2);
  assert.equal(infers[1].adoptDraftClone, undefined);
  assert.equal(infers[1].useFreshClone, true);
  assert.ok(infers[1].prompt.includes('TraceDigest:'));
  assert.ok(infers[1].prompt.includes('[TRACE #1/6 started]'));

  cingulate.denervate();
});

test('stepAim is formatted before actions/step/visual in trace-append lines', () => {
  const cingulate = new OffscreenCingulateUca();
  cingulate.innervate();

  const appends: unknown[] = [];
  listenSignal(cingulate, LlmSignalType.APPEND, (v) => appends.push(v));

  emitSignal(
    cingulate,
    LlmSignalType.STATUS,
    { status: 'ready' },
    'offscreen-cingulate:offscreen-llm',
  );

  emitSignal(cingulate, CingulateSignalType.TRACE_APPEND, {
    rootActionHash: 'root-step-aim',
    actionHash: 'root-step-aim',
    aim: 'Buscar pisos con terraza',
    stepAim: 'Aplicar filtro terraza',
    stage: 'started',
    attempt: 1,
    maxAttempts: 6,
    hostname: 'portal.example',
    actionsSummary: 'page.click_at',
    stepSummary: 'clicked filter',
    visualSummary: 'filter opened',
    timestamp: Date.now(),
  });

  assert.equal(appends.length, 0);
  const line = cingulate.body?.traceDigestLines[0] ?? '';
  assert.ok(line.includes('stepAim=Aplicar filtro terraza'));
  assert.ok(line.indexOf('stepAim=') < line.indexOf('actions='));
  assert.ok(line.indexOf('actions=') < line.indexOf('step='));
  assert.ok(line.indexOf('step=') < line.indexOf('visual='));

  cingulate.denervate();
});

test('Multi-step trace survives unrelated mid-flow evaluation and inlines all TraceDigest lines on fresh clone', () => {
  const cingulate = new OffscreenCingulateUca();
  cingulate.innervate();

  const appends: unknown[] = [];
  const infers: Array<{
    prompt: string;
    adoptDraftClone?: boolean;
    useFreshClone?: boolean;
  }> = [];
  listenSignal(cingulate, LlmSignalType.APPEND, (v) => appends.push(v));
  listenSignal<(typeof infers)[number]>(cingulate, LlmSignalType.INFER, (v) => infers.push(v));

  emitSignal(
    cingulate,
    LlmSignalType.STATUS,
    { status: 'ready' },
    'offscreen-cingulate:offscreen-llm',
  );

  // Step 1 buffered in disposition
  emitSignal(cingulate, CingulateSignalType.TRACE_APPEND, {
    rootActionHash: 'root-mono',
    actionHash: 'root-mono',
    aim: 'Filtrar pisos en Centro',
    stepAim: 'Abrir filtros',
    stage: 'started',
    attempt: 1,
    maxAttempts: 6,
    timestamp: Date.now(),
  });

  // Simulate an unrelated evaluation running while step 2 arrives
  emitSignal(cingulate, CingulateSignalType.EVALUATE, {
    event: 'user_preference',
    language: 'es',
    userMessage: 'Prefiero respuestas cortas',
  });
  assert.equal(cingulate.body?.isEvaluating, true);

  // Step 2 arrives while isEvaluating === true -> buffered in disposition
  emitSignal(cingulate, CingulateSignalType.TRACE_APPEND, {
    rootActionHash: 'root-mono',
    actionHash: 'root-mono:try_2',
    aim: 'Filtrar pisos en Centro',
    stepAim: 'Seleccionar 2 habitaciones',
    stage: 'step_result',
    attempt: 2,
    maxAttempts: 6,
    stepSummary: 'selected 2 rooms',
    timestamp: Date.now(),
  });

  // Finish the unrelated evaluation so isEvaluating returns to false
  emitSignal(
    cingulate,
    LlmSignalType.RESPONSE,
    {
      text: JSON.stringify({
        hadError: false,
        severity: 'none',
        rootCause: '',
        evidenceFromTrace: '',
        shouldProposeImprovement: false,
      }),
    },
    'offscreen-cingulate:offscreen-llm',
  );
  assert.equal(cingulate.body?.isEvaluating, false);

  // Step 3 arrives after isEvaluating === false
  emitSignal(cingulate, CingulateSignalType.TRACE_APPEND, {
    rootActionHash: 'root-mono',
    actionHash: 'root-mono:try_3',
    aim: 'Filtrar pisos en Centro',
    stepAim: 'Confirmar resultados',
    stage: 'frame_evaluated',
    attempt: 3,
    maxAttempts: 6,
    visualSummary: 'results updated',
    timestamp: Date.now(),
  });
  assert.equal(appends.length, 0);
  assert.equal(cingulate.body?.traceDigestLines.length, 3);

  // Final brain_completed uses fresh clone with all 3 TraceDigest lines inlined
  emitSignal(cingulate, CingulateSignalType.EVALUATE, {
    event: 'brain_completed',
    language: 'es',
    aim: 'Filtrar pisos en Centro',
    goalStatus: 'achieved',
    attempts: 3,
    maxAttempts: 6,
    rootActionHash: 'root-mono',
  });
  assert.equal(infers.length, 2);
  assert.equal(infers[1].adoptDraftClone, undefined);
  assert.equal(infers[1].useFreshClone, true);
  assert.ok(infers[1].prompt.includes('TraceDigest:'));
  assert.ok(infers[1].prompt.includes('[TRACE #1/6 started]'));
  assert.ok(infers[1].prompt.includes('[TRACE #2/6 step_result]'));
  assert.ok(infers[1].prompt.includes('[TRACE #3/6 frame_evaluated]'));

  cingulate.denervate();
});

test('turn_completed arriving while activeTraceRootHash is set is skipped cleanly without interrupting trace accumulation', () => {
  const cingulate = new OffscreenCingulateUca();
  cingulate.innervate();

  const appends: unknown[] = [];
  const infers: Array<{
    prompt: string;
    adoptDraftClone?: boolean;
    useFreshClone?: boolean;
  }> = [];
  listenSignal(cingulate, LlmSignalType.APPEND, (v) => appends.push(v));
  listenSignal<(typeof infers)[number]>(cingulate, LlmSignalType.INFER, (v) => infers.push(v));

  emitSignal(
    cingulate,
    LlmSignalType.STATUS,
    { status: 'ready' },
    'offscreen-cingulate:offscreen-llm',
  );

  // Start an active trace
  emitSignal(cingulate, CingulateSignalType.TRACE_APPEND, {
    rootActionHash: 'root-active',
    actionHash: 'root-active',
    aim: 'Buscar alquiler en Madrid',
    stepAim: 'Escribir Madrid en buscador',
    stage: 'started',
    attempt: 1,
    maxAttempts: 6,
    timestamp: Date.now(),
  });
  assert.equal(cingulate.body?.activeTraceRootHash, 'root-active');
  assert.equal(appends.length, 0);

  // Mid-flow turn_completed must be skipped cleanly
  emitSignal(cingulate, CingulateSignalType.EVALUATE, {
    event: 'turn_completed',
    language: 'es',
    userMessage: 'Busca alquiler en Madrid',
    assistantSpeech: 'Voy buscando pisos en Madrid.',
  });
  assert.equal(infers.length, 0);
  assert.equal(Boolean(cingulate.body?.isEvaluating), false);
  assert.equal(cingulate.body?.pendingEvalPayload ?? null, null);
  assert.equal(cingulate.body?.activeTraceRootHash, 'root-active');

  // Subsequent trace-append continues cleanly in disposition
  emitSignal(cingulate, CingulateSignalType.TRACE_APPEND, {
    rootActionHash: 'root-active',
    actionHash: 'root-active:try_2',
    aim: 'Buscar alquiler en Madrid',
    stepAim: 'Leer listado',
    stage: 'frame_evaluated',
    attempt: 2,
    maxAttempts: 6,
    visualSummary: 'Listado cargado',
    timestamp: Date.now(),
  });
  assert.equal(appends.length, 0);
  assert.equal(cingulate.body?.traceDigestLines.length, 2);

  // brain_completed consumes the trace on fresh clone with full inline TraceDigest
  emitSignal(cingulate, CingulateSignalType.EVALUATE, {
    event: 'brain_completed',
    language: 'es',
    aim: 'Buscar alquiler en Madrid',
    goalStatus: 'achieved',
    attempts: 2,
    maxAttempts: 6,
    rootActionHash: 'root-active',
  });
  assert.equal(infers.length, 1);
  assert.equal(infers[0].adoptDraftClone, undefined);
  assert.equal(infers[0].useFreshClone, true);
  assert.ok(infers[0].prompt.includes('TraceDigest:'));
  assert.ok(infers[0].prompt.includes('[TRACE #1/6 started]'));
  assert.ok(infers[0].prompt.includes('[TRACE #2/6 frame_evaluated]'));

  cingulate.denervate();
});

test('brain_preempted accepts preempted trace stage, bypasses cooldown, inlines TraceDigest, and synthesizes Tier-2 learning', () => {
  const cingulate = new OffscreenCingulateUca();
  cingulate.innervate();

  const appends: unknown[] = [];
  const infers: Array<{
    prompt: string;
    useFreshClone?: boolean;
    adoptDraftClone?: boolean;
  }> = [];
  const feedbacks: Array<{
    event: string;
    items: Array<{ action: string; topic?: string; content?: string }>;
  }> = [];
  listenSignal(cingulate, LlmSignalType.APPEND, (v) => appends.push(v));
  listenSignal<(typeof infers)[number]>(cingulate, LlmSignalType.INFER, (v) => infers.push(v));
  listenSignal<(typeof feedbacks)[number]>(cingulate, CingulateSignalType.FEEDBACK, (v) =>
    feedbacks.push(v),
  );

  emitSignal(
    cingulate,
    LlmSignalType.STATUS,
    { status: 'ready' },
    'offscreen-cingulate:offscreen-llm',
  );

  // Trigger recent turn_completed to enter cooldown window
  emitSignal(cingulate, CingulateSignalType.EVALUATE, {
    event: 'turn_completed',
    language: 'es',
    userMessage: 'Hola',
    assistantSpeech: 'Hola.',
  });
  emitSignal(
    cingulate,
    LlmSignalType.RESPONSE,
    {
      text: JSON.stringify({
        hadError: false,
        severity: 'none',
        rootCause: '',
        evidenceFromTrace: '',
        shouldProposeImprovement: false,
      }),
    },
    'offscreen-cingulate:offscreen-llm',
  );
  assert.equal(infers.length, 1);

  // Append started + preempted trace lines
  emitSignal(cingulate, CingulateSignalType.TRACE_APPEND, {
    rootActionHash: 'root-preempt',
    actionHash: 'root-preempt',
    aim: 'Aplicar filtro de ascensor',
    stage: 'started',
    attempt: 1,
    maxAttempts: 10,
    hostname: 'portal.example',
    actionsSummary: 'page.scroll',
    timestamp: Date.now(),
  });
  emitSignal(cingulate, CingulateSignalType.TRACE_APPEND, {
    rootActionHash: 'root-preempt',
    actionHash: 'root-preempt:try_3',
    aim: 'Aplicar filtro de ascensor',
    stage: 'preempted',
    attempt: 3,
    maxAttempts: 10,
    hostname: 'portal.example',
    goalStatus: 'preempted',
    stepSummary: 'superseded_by_turn',
    timestamp: Date.now(),
  });
  assert.equal(appends.length, 0);

  // brain_preempted bypasses cooldown immediately and inlines TraceDigest on fresh clone
  emitSignal(cingulate, CingulateSignalType.EVALUATE, {
    event: 'brain_preempted',
    language: 'es',
    aim: 'Aplicar filtro de ascensor',
    goalStatus: 'preempted',
    attempts: 3,
    maxAttempts: 10,
    rootActionHash: 'root-preempt',
    hostname: 'portal.example',
    toolOk: false,
    toolSummary: 'Flow superseded by new user turn',
  });
  assert.equal(infers.length, 2);
  assert.equal(infers[1].useFreshClone, true);
  assert.equal(infers[1].adoptDraftClone, undefined);
  assert.ok(infers[1].prompt.includes('Event: brain_preempted'));
  assert.ok(infers[1].prompt.includes('GoalStatus: preempted'));
  assert.ok(infers[1].prompt.includes('TraceDigest:'));
  assert.ok(infers[1].prompt.includes('[TRACE #3/10 preempted]'));

  // Phase 1 diagnoses slow multi-step preemption -> triggers Phase 2
  emitSignal(
    cingulate,
    LlmSignalType.RESPONSE,
    {
      text: JSON.stringify({
        hadError: true,
        severity: 'minor',
        rootCause: 'Scrolled repeatedly instead of opening filter panel directly.',
        evidenceFromTrace: '[TRACE #3/10 preempted] aim=Aplicar filtro de ascensor',
        shouldProposeImprovement: true,
      }),
    },
    'offscreen-cingulate:offscreen-llm',
  );
  assert.equal(infers.length, 3);
  assert.equal(cingulate.body?.evalPhase, 'improve');
  assert.ok(infers[2].prompt.includes('[TRACE #3/10 preempted]'));

  // Phase 2 emits learning item
  emitSignal(
    cingulate,
    LlmSignalType.RESPONSE,
    {
      text: JSON.stringify({
        items: [
          {
            action: 'CREATE_MEMORY',
            content: 'En portal.example abrir primero el panel de filtros para marcar ascensor.',
            topic: 'learning',
            confidence: 0.85,
            tags: ['portal.example'],
          },
        ],
      }),
    },
    'offscreen-cingulate:offscreen-llm',
  );
  assert.equal(feedbacks.length, 1);
  assert.equal(feedbacks[0].event, 'brain_preempted');
  assert.equal(feedbacks[0].items.length, 1);
  assert.equal(feedbacks[0].items[0].topic, 'learning');

  cingulate.denervate();
});

test('brain_completed with goalStatus noop routes full friction metadata into Phase 1 and Phase 2', () => {
  const cingulate = new OffscreenCingulateUca();
  cingulate.innervate();

  const infers: Array<{ prompt: string; useFreshClone?: boolean }> = [];
  const feedbacks: Array<{
    event: string;
    items: Array<{ action: string; topic?: string; content?: string }>;
  }> = [];
  listenSignal<(typeof infers)[number]>(cingulate, LlmSignalType.INFER, (v) => infers.push(v));
  listenSignal<(typeof feedbacks)[number]>(cingulate, CingulateSignalType.FEEDBACK, (v) =>
    feedbacks.push(v),
  );

  emitSignal(
    cingulate,
    LlmSignalType.STATUS,
    { status: 'ready' },
    'offscreen-cingulate:offscreen-llm',
  );

  emitSignal(cingulate, CingulateSignalType.EVALUATE, {
    event: 'brain_completed',
    language: 'es',
    aim: 'Filtrar por garaje en portal.example',
    goalStatus: 'noop',
    hostname: 'portal.example',
    toolName: 'none',
    toolOk: false,
    toolSummary: 'Planner returned none despite explicit aim',
  });

  assert.equal(infers.length, 1);
  assert.equal(infers[0].useFreshClone, true);
  assert.ok(infers[0].prompt.includes('GoalStatus: noop'));
  assert.ok(infers[0].prompt.includes('Tool: none | Ok: false'));
  assert.ok(infers[0].prompt.includes('Aim: Filtrar por garaje en portal.example'));

  emitSignal(
    cingulate,
    LlmSignalType.RESPONSE,
    {
      text: JSON.stringify({
        hadError: true,
        severity: 'minor',
        rootCause: 'Planner returned tool none despite explicit filter aim.',
        evidenceFromTrace: 'GoalStatus: noop | Tool: none',
        shouldProposeImprovement: true,
      }),
    },
    'offscreen-cingulate:offscreen-llm',
  );
  assert.equal(infers.length, 2);
  assert.equal(cingulate.body?.evalPhase, 'improve');

  emitSignal(
    cingulate,
    LlmSignalType.RESPONSE,
    {
      text: JSON.stringify({
        items: [
          {
            action: 'CREATE_MEMORY',
            content: 'En portal.example usar el boton de filtros para activar garaje.',
            topic: 'lessons',
            confidence: 0.84,
            tags: ['portal.example'],
          },
        ],
      }),
    },
    'offscreen-cingulate:offscreen-llm',
  );
  assert.equal(feedbacks.length, 1);
  assert.equal(feedbacks[0].items[0].topic, 'lessons');

  cingulate.denervate();
});

test('Stale evaluation recovery emits llm.cancel strictly before llm.infer', () => {
  const cingulate = new OffscreenCingulateUca();
  cingulate.innervate();

  const order: string[] = [];
  listenSignal(cingulate, LlmSignalType.CANCEL, () => order.push('llm.cancel'));
  listenSignal(cingulate, LlmSignalType.INFER, () => order.push('llm.infer'));

  emitSignal(
    cingulate,
    LlmSignalType.STATUS,
    { status: 'ready' },
    'offscreen-cingulate:offscreen-llm',
  );

  const realNow = Date.now;
  let currentNow = 1_000_000;
  Date.now = () => currentNow;
  try {
    emitSignal(cingulate, CingulateSignalType.EVALUATE, {
      event: 'brain_completed',
      language: 'es',
      aim: 'Primera tarea',
      goalStatus: 'achieved',
    });
    assert.deepEqual(order, ['llm.infer']);
    assert.equal(cingulate.body?.isEvaluating, true);

    // Advance past CINGULATE_EVAL_STALE_MS so next evaluation triggers stale recovery
    currentNow += CINGULATE_EVAL_STALE_MS + 100;
    order.length = 0;

    emitSignal(cingulate, CingulateSignalType.EVALUATE, {
      event: 'brain_failed',
      language: 'es',
      aim: 'Segunda tarea tras cuelgue',
      errorMessage: 'Timeout',
    });

    assert.deepEqual(order, ['llm.cancel', 'llm.infer']);
  } finally {
    Date.now = realNow;
  }

  cingulate.denervate();
});

test('Remote Gemini driver stays llmAvailable=true even when promptApiStatus is no', () => {
  const cingulate = new OffscreenCingulateUca();
  cingulate.innervate();

  const readyEvents: Array<{ llmAvailable: boolean }> = [];
  listenSignal<(typeof readyEvents)[number]>(cingulate, CingulateSignalType.READY, (v) =>
    readyEvents.push(v),
  );

  // Cloud driver ready while local Nano is unavailable ('no')
  emitSignal(
    cingulate,
    LlmSignalType.STATUS,
    {
      status: 'ready',
      driver: LlmDriver.GEMINI,
      resolvedDriver: LlmDriver.GEMINI,
      provider: LlmProvider.REMOTE,
      suitability: { promptApiStatus: 'no' },
    },
    'offscreen-cingulate:offscreen-llm',
  );
  assert.equal(cingulate.body?.llmAvailable, true);
  assert.equal(readyEvents.length, 1);
  assert.equal(readyEvents[0].llmAvailable, true);

  // Subsequent cloud inferring transition with promptApiStatus='no' must NOT flip llmAvailable to false
  emitSignal(
    cingulate,
    LlmSignalType.STATUS,
    {
      status: 'inferring',
      driver: LlmDriver.GEMINI,
      provider: LlmProvider.REMOTE,
      suitability: { promptApiStatus: 'no' },
    },
    'offscreen-cingulate:offscreen-llm',
  );
  assert.equal(cingulate.body?.llmAvailable, true);
  assert.equal(readyEvents.length, 1);

  cingulate.denervate();
});

test('cingulate.feedback attributes source=cloud for in_cloud responses and source=nano for on_device or omitted', () => {
  const cingulate = new OffscreenCingulateUca();
  cingulate.innervate();

  const feedbacks: Array<{
    event: string;
    source: string;
    items: Array<{ content?: string }>;
  }> = [];
  listenSignal<(typeof feedbacks)[number]>(cingulate, CingulateSignalType.FEEDBACK, (v) =>
    feedbacks.push(v),
  );

  emitSignal(
    cingulate,
    LlmSignalType.STATUS,
    { status: 'ready', driver: LlmDriver.GEMINI },
    'offscreen-cingulate:offscreen-llm',
  );

  const realNow = Date.now;
  let currentNow = 3_000_000;
  Date.now = () => currentNow;
  try {
    // 1) Cloud response -> source: 'cloud'
    emitSignal(cingulate, CingulateSignalType.EVALUATE, {
      event: 'brain_failed',
      language: 'es',
      aim: 'Abrir filtros',
      errorMessage: 'Click missed',
    });
    emitSignal(
      cingulate,
      LlmSignalType.RESPONSE,
      {
        text: JSON.stringify({
          hadError: true,
          severity: 'minor',
          rootCause: 'Clicked wrong control',
          evidenceFromTrace: 'Click missed',
          shouldProposeImprovement: true,
        }),
        inferenceSource: 'in_cloud',
      },
      'offscreen-cingulate:offscreen-llm',
    );
    emitSignal(
      cingulate,
      LlmSignalType.RESPONSE,
      {
        text: JSON.stringify({
          items: [
            {
              action: 'CREATE_MEMORY',
              content: 'Abrir primero el boton de filtros en el encabezado.',
              topic: 'learning',
              confidence: 0.9,
            },
          ],
        }),
        inferenceSource: 'in_cloud',
      },
      'offscreen-cingulate:offscreen-llm',
    );

    assert.equal(feedbacks.length, 1);
    assert.equal(feedbacks[0].source, 'cloud');

    // Advance past cooldown for non-brain user_preference evaluation
    currentNow += 3_000;

    // 2) On-device fallback response -> source: 'nano'
    emitSignal(cingulate, CingulateSignalType.EVALUATE, {
      event: 'user_preference',
      language: 'es',
      userMessage: 'Prefiero tono directo',
    });
    emitSignal(
      cingulate,
      LlmSignalType.RESPONSE,
      {
        text: JSON.stringify({
          hadError: false,
          severity: 'none',
          rootCause: '',
          evidenceFromTrace: '',
          shouldProposeImprovement: false,
          directItems: [
            {
              action: 'CREATE_MEMORY',
              content: 'Usar tono directo.',
              topic: 'preferences',
              confidence: 0.9,
            },
          ],
        }),
        inferenceSource: 'on_device',
      },
      'offscreen-cingulate:offscreen-llm',
    );

    assert.equal(feedbacks.length, 2);
    assert.equal(feedbacks[1].source, 'nano');

    // 3) Omitted inferenceSource -> source: 'nano'
    emitSignal(cingulate, CingulateSignalType.EVALUATE, {
      event: 'brain_completed',
      language: 'es',
      aim: 'Revisar listado',
      goalStatus: 'achieved',
    });
    emitSignal(
      cingulate,
      LlmSignalType.RESPONSE,
      {
        text: JSON.stringify({
          hadError: true,
          severity: 'minor',
          rootCause: 'Extra scroll',
          evidenceFromTrace: 'Scrolled twice',
          shouldProposeImprovement: true,
        }),
      },
      'offscreen-cingulate:offscreen-llm',
    );
    emitSignal(
      cingulate,
      LlmSignalType.RESPONSE,
      {
        text: JSON.stringify({
          items: [
            {
              action: 'CREATE_MEMORY',
              content: 'Ir directo al filtro sin bajar.',
              topic: 'lessons',
              confidence: 0.85,
            },
          ],
        }),
      },
      'offscreen-cingulate:offscreen-llm',
    );

    assert.equal(feedbacks.length, 3);
    assert.equal(feedbacks[2].source, 'nano');
  } finally {
    Date.now = realNow;
  }

  cingulate.denervate();
});

test('Phase 2 transition refreshes lastEvaluateAt to prevent premature stale cancellation', () => {
  const cingulate = new OffscreenCingulateUca();
  cingulate.innervate();

  const cancels: unknown[] = [];
  listenSignal(cingulate, LlmSignalType.CANCEL, (v) => cancels.push(v));

  emitSignal(
    cingulate,
    LlmSignalType.STATUS,
    { status: 'ready' },
    'offscreen-cingulate:offscreen-llm',
  );

  const realNow = Date.now;
  let currentNow = 2_000_000;
  Date.now = () => currentNow;
  try {
    emitSignal(cingulate, CingulateSignalType.EVALUATE, {
      event: 'brain_failed',
      language: 'es',
      aim: 'Filtrar garaje',
      errorMessage: 'Missing filter',
    });
    const phase1StartedAt = cingulate.body?.lastEvaluateAt ?? 0;
    assert.equal(phase1StartedAt, 2_000_000);

    // Slow Phase 1 takes almost CINGULATE_EVAL_STALE_MS
    currentNow += CINGULATE_EVAL_STALE_MS - 1_000;
    emitSignal(
      cingulate,
      LlmSignalType.RESPONSE,
      {
        text: JSON.stringify({
          hadError: true,
          severity: 'minor',
          rootCause: 'Missed filter panel',
          evidenceFromTrace: 'line 1',
          shouldProposeImprovement: true,
        }),
      },
      'offscreen-cingulate:offscreen-llm',
    );

    assert.equal(cingulate.body?.evalPhase, 'improve');
    assert.equal(cingulate.body?.lastEvaluateAt, currentNow);
    assert.ok((cingulate.body?.lastEvaluateAt ?? 0) > phase1StartedAt);

    // 5s into Phase 2 (past phase1StartedAt + CINGULATE_EVAL_STALE_MS, but fresh relative to Phase 2)
    currentNow += 5_000;
    emitSignal(cingulate, CingulateSignalType.EVALUATE, {
      event: 'brain_completed',
      language: 'es',
      aim: 'Siguiente tarea',
      goalStatus: 'achieved',
    });
    // Must queue cleanly instead of prematurely cancelling Phase 2!
    assert.equal(cancels.length, 0);
    assert.equal(cingulate.body?.evalPhase, 'improve');
    assert.equal(cingulate.body?.pendingEvalPayload?.aim, 'Siguiente tarea');
  } finally {
    Date.now = realNow;
  }

  cingulate.denervate();
});

test('handleLlmStatus and handleLlmSessionCreated clear transient pending slots so parent syncCatalog bursts cannot replay Phase 2 llm.infer', () => {
  const cingulate = new OffscreenCingulateUca();
  cingulate.innervate();

  const infers: Array<{ prompt: string; intent?: string }> = [];
  const readyEvents: Array<{ llmAvailable: boolean }> = [];
  listenSignal<(typeof infers)[number]>(cingulate, LlmSignalType.INFER, (v) => infers.push(v));
  listenSignal<(typeof readyEvents)[number]>(cingulate, CingulateSignalType.READY, (v) =>
    readyEvents.push(v),
  );

  // Ready state established via llm.status
  emitSignal(
    cingulate,
    LlmSignalType.STATUS,
    { status: 'ready', driver: LlmDriver.GEMINI },
    'offscreen-cingulate:offscreen-llm',
  );
  assert.equal(readyEvents.length, 1);

  // Configure while already llmAvailable=true -> pendingLlmCreateSessionPayload is cleared on llm.session-created without re-emitting ready
  emitSignal(cingulate, CingulateSignalType.CONFIGURE, { language: 'es' });
  assert.ok(cingulate.body?.pendingLlmCreateSessionPayload);
  emitSignal(
    cingulate,
    LlmSignalType.SESSION_CREATED,
    { created: true, driver: LlmDriver.GEMINI, timestamp: Date.now() },
    'offscreen-cingulate:offscreen-llm',
  );
  assert.equal(cingulate.body?.pendingLlmCreateSessionPayload, null);
  assert.equal(readyEvents.length, 1);

  // Start Phase 1 audit -> llm.status('inferring') clears pendingInferPayload immediately
  emitSignal(cingulate, CingulateSignalType.EVALUATE, {
    event: 'brain_failed',
    language: 'es',
    aim: 'Aplicar filtro de ascensor',
    hostname: 'portal.example',
    errorMessage: 'Control not found',
  });
  assert.equal(infers.length, 1);
  emitSignal(
    cingulate,
    LlmSignalType.STATUS,
    { status: 'inferring', driver: LlmDriver.GEMINI },
    'offscreen-cingulate:offscreen-llm',
  );
  assert.equal(cingulate.body?.pendingInferPayload, null);

  // Phase 1 reports verified friction -> Phase 2 sets pendingInferPayload and pulses llm.infer
  emitSignal(
    cingulate,
    LlmSignalType.RESPONSE,
    {
      text: JSON.stringify({
        hadError: true,
        severity: 'minor',
        rootCause: 'Missed filter drawer toggle',
        evidenceFromTrace: 'Control not found',
        shouldProposeImprovement: true,
      }),
      inferenceSource: 'in_cloud',
    },
    'offscreen-cingulate:offscreen-llm',
  );
  assert.equal(infers.length, 2);
  assert.equal(cingulate.body?.evalPhase, 'improve');
  assert.ok(cingulate.body?.pendingInferPayload);

  // OffscreenLlmUca immediately emits llm.status('inferring') -> pendingInferPayload MUST be cleared to null
  emitSignal(
    cingulate,
    LlmSignalType.STATUS,
    { status: 'inferring', driver: LlmDriver.GEMINI },
    'offscreen-cingulate:offscreen-llm',
  );
  assert.equal(cingulate.body?.pendingInferPayload, null);

  // Simulate parent Assistant.syncCatalog() snapshotting Cingulate.body before trace-append and delivering DispositionSignal.UPDATE after it
  const parentSyncSnapshot = { ...(cingulate.body ?? {}) };
  emitSignal(cingulate, CingulateSignalType.TRACE_APPEND, {
    rootActionHash: 'root-next',
    actionHash: 'root-next',
    aim: 'Abrir nueva busqueda',
    stage: 'started',
    attempt: 1,
    maxAttempts: 10,
    timestamp: Date.now(),
  });
  emitSignal(
    cingulate,
    DispositionSignal.UPDATE,
    { aim: { body: parentSyncSnapshot } },
    'offscreen-assistant',
  );

  // Phase 2 llm.infer MUST NOT replay!
  assert.equal(infers.length, 2);
  assert.equal(cingulate.body?.pendingInferPayload, null);

  cingulate.denervate();
});
