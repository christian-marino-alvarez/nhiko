import assert from 'node:assert/strict';
import test from 'node:test';
import { SignalType as LlmSignalType } from '@nhiko/uca-llm/constants';
import { SignalType as TaskContextSignalType } from '@nhiko/capability-task-context/constants';
import { SignalType as TaskInterpreterSignalType } from '@nhiko/capability-task-interpreter/constants';
import { OffscreenTaskInterpreter } from '@nhiko/capability-task-interpreter/engine/offscreen';
import { SignalType as TaskPlannerSignalType } from '@nhiko/capability-task-planner/constants';
import { SignalType as NavigationSignalType } from '@nhiko/uca-navigation/constants';
import { OffscreenNavigationUca } from '@nhiko/uca-navigation/engine/offscreen';
import { SignalType as ToolDispatcherSignalType } from '@nhiko/uca-tool-dispatcher/constants';
import { fillAtPayloadSchema } from '../../../capabilities/interaction-page/src/schema.mjs';
import { userDataDeleteInputSchema } from '../../user-data/src/schema.mjs';
import { SignalType as BrainSignalType } from '../src/constants.mjs';
import { OffscreenBrainUca } from '../src/engine/offscreen.mjs';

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

test('OffscreenBrainUca validates one-shot actionHash and never leaks it into LLM prompt', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const capturedLlmPrompts: string[] = [];
  let toolsPassedCount = -1;
  listenSignal<{ prompt?: string; tools?: unknown[] }>(brain, LlmSignalType.INFER, (val) => {
    if (val?.prompt) {
      capturedLlmPrompts.push(val.prompt);
    }
    toolsPassedCount = Array.isArray(val?.tools) ? val.tools.length : 0;
  });

  emitSignal(
    brain,
    ToolDispatcherSignalType.TOOLS_UPDATED,
    {
      domainTools: {},
      toolsByName: {
        search: {
          name: 'search',
          description: 'Search web',
          inputSchema: { type: 'object', properties: { query: { type: 'string' } } },
          domain: 'navigation',
          executor: 'navigation',
          resource: 'page',
          readOnly: false,
        },
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const secretHash = 'ah_super_secret_nonce_99999';
  const now = Date.now();
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn-1',
    language: 'es',
    userMessage: 'Busca pisos en Madrid',
    assistantSpeech: 'Voy a buscar pisos en Madrid.',
    actionHash: secretHash,
    actionHashExpiresAt: now + 45_000,
    timestamp: now,
  });

  emitSignal(
    brain,
    TaskContextSignalType.READY,
    {
      taskId: 'turn-1',
      goal: 'Busca pisos en Madrid',
      context: {},
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-task-context',
  );

  assert.equal(capturedLlmPrompts.length, 1);
  assert.equal(capturedLlmPrompts[0].includes(secretHash), false);
  assert.equal(capturedLlmPrompts[0].includes('actionHash'), false);
  assert.equal(capturedLlmPrompts[0].includes('Busca pisos en Madrid'), true);
  assert.ok(toolsPassedCount >= 2);
  brain.denervate();
});

test('OffscreenBrainUca drops tool calls when actionHash is expired or missing', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  let committedSteps = 0;
  listenSignal(brain, TaskPlannerSignalType.COMMIT, () => {
    committedSteps += 1;
  });

  emitSignal(
    brain,
    ToolDispatcherSignalType.TOOLS_UPDATED,
    {
      domainTools: {},
      toolsByName: {
        search: {
          name: 'search',
          description: 'Search web',
          inputSchema: { type: 'object', properties: {} },
          domain: 'navigation',
        },
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const expiredAt = Date.now() - 10_000;
  emitSignal(brain, BrainSignalType.SET_SYNC, {
    pendingAssistantInference: false,
    reason: 'pip-opened',
  });
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn-expired',
    language: 'es',
    userMessage: 'Busca pisos',
    actionHash: 'ah_expired',
    actionHashExpiresAt: expiredAt,
    timestamp: Date.now(),
  });
  emitSignal(
    brain,
    TaskContextSignalType.READY,
    {
      taskId: 'turn-expired',
      goal: 'Busca pisos',
      context: {},
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-task-context',
  );
  emitSignal(
    brain,
    LlmSignalType.RESPONSE,
    { text: JSON.stringify({ tool: 'search', args: { query: 'pisos' } }) },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(committedSteps, 0);
  brain.denervate();
});

test('OffscreenBrainUca derives requiresConfirmation declaratively from tool descriptors', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const commits: Array<{
    steps: Array<{ action: string; requiresConfirmation?: boolean; confirmationSummary?: string }>;
  }> = [];
  listenSignal<(typeof commits)[number]>(brain, TaskPlannerSignalType.COMMIT, (val) => {
    commits.push(val);
  });

  emitSignal(
    brain,
    ToolDispatcherSignalType.TOOLS_UPDATED,
    {
      domainTools: {},
      toolsByName: {
        delete_user_data: {
          name: 'delete_user_data',
          description: 'Delete user data',
          inputSchema: { type: 'object', properties: {} },
          domain: 'user-data',
          requiresConfirmation: true,
          persistOnCancel: true,
        },
        'page.fill_at': {
          name: 'page.fill_at',
          description: 'Fill input',
          inputSchema: { type: 'object', properties: {} },
          domain: 'interaction-page',
          requiresConfirmationArg: 'submit',
          visualPaced: true,
        },
        search: {
          name: 'search',
          description: 'Search web',
          inputSchema: { type: 'object', properties: {} },
          domain: 'navigation',
        },
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn-confirm',
    language: 'es',
    userMessage: 'Borra mis datos y envía el formulario',
    actionHash: 'ah_valid',
    actionHashExpiresAt: Date.now() + 30_000,
    timestamp: Date.now(),
  });
  emitSignal(
    brain,
    TaskContextSignalType.READY,
    {
      taskId: 'turn-confirm',
      goal: 'Borra mis datos y envía el formulario',
      context: {},
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-task-context',
  );
  emitSignal(
    brain,
    LlmSignalType.RESPONSE,
    {
      text: JSON.stringify({
        actions: [
          { tool: 'delete_user_data', args: { collection: 'requirements' } },
          { tool: 'page.fill_at', args: { x: 400, y: 200, value: 'Madrid', submit: true } },
          { tool: 'page.fill_at', args: { x: 400, y: 200, value: 'Madrid', submit: false } },
          { tool: 'search', args: { query: 'pisos madrid' } },
        ],
      }),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(commits.length, 1);
  assert.equal(commits[0].steps[0].requiresConfirmation, true);
  assert.ok(commits[0].steps[0].confirmationSummary?.includes('delete_user_data'));
  assert.equal(commits[0].steps[1].requiresConfirmation, true);
  assert.equal(commits[0].steps[2].requiresConfirmation, undefined);
  assert.equal(commits[0].steps[3].requiresConfirmation, undefined);
  brain.denervate();
});

test('executor schemas enforce closed collection allowlist and confirmed default false', () => {
  const validDelete = userDataDeleteInputSchema.parse({ collection: 'requirements' });
  assert.equal(validDelete.confirmed, false);

  const invalidCollection = userDataDeleteInputSchema.safeParse({
    collection: 'arbitrary_secret_key',
    confirmed: true,
  });
  assert.equal(invalidCollection.success, false);

  const parsedFill = fillAtPayloadSchema.parse({ x: 350, y: 220, value: 'Ana', submit: true });
  assert.equal(parsedFill.confirmed, false);
});

test('OffscreenTaskInterpreter extracts bounded visual elements and OffscreenNavigationUca merges DOM+visual viewportState', () => {
  const interpreter = new OffscreenTaskInterpreter();
  interpreter.innervate();

  let interpreted: { facts: string; elements?: unknown[]; needsFullText?: boolean } | null = null;
  listenSignal<typeof interpreted>(interpreter, TaskInterpreterSignalType.INTERPRETED, (val) => {
    interpreted = val;
  });

  emitSignal(interpreter, TaskInterpreterSignalType.PARSE, {
    taskId: 'parse-1',
    rawOutput: JSON.stringify({
      facts: 'Listado con 3 pisos y botón de filtros.',
      elements: [
        { label: 'Filtros', kind: 'button', x: 820, y: 140 },
        { label: 'Invalid out of range', kind: 'button', x: 1500, y: 100 },
      ],
      needsFullText: true,
    }),
  });

  assert.ok(interpreted);
  const resolvedInterpreted = interpreted as {
    facts: string;
    elements?: unknown[];
    needsFullText?: boolean;
  };
  assert.equal(resolvedInterpreted.facts, 'Listado con 3 pisos y botón de filtros.');
  assert.equal(resolvedInterpreted.elements?.length, 1);
  assert.deepEqual(resolvedInterpreted.elements?.[0], {
    label: 'Filtros',
    kind: 'button',
    x: 820,
    y: 140,
  });
  assert.equal(resolvedInterpreted.needsFullText, true);

  const nav = new OffscreenNavigationUca();
  nav.innervate();
  let updatedSession: {
    viewportState?: {
      elements: Array<{ label: string; source?: string; px?: number; py?: number }>;
    } | null;
  } | null = null;
  listenSignal<{ session?: typeof updatedSession }>(
    nav,
    NavigationSignalType.SESSION_UPDATED,
    (val) => {
      updatedSession = val.session ?? null;
    },
  );

  emitSignal(nav, NavigationSignalType.SET_SESSION, {
    currentUrl: 'https://example.com',
    viewportState: {
      url: 'https://example.com',
      tabId: 2,
      viewport: { width: 1000, height: 500 },
      scrollX: 0,
      scrollY: 0,
      maxScrollX: 0,
      maxScrollY: 0,
      elements: [{ label: 'Filtros', kind: 'button', x: 820, y: 140, source: 'dom' }],
      updatedAt: Date.now(),
    },
  });

  emitSignal(nav, NavigationSignalType.SET_SESSION, {
    mergeVisualElements: {
      url: 'https://example.com',
      elements: [
        { label: 'Filtros', kind: 'button', x: 822, y: 142 },
        { label: 'Mapa', kind: 'button', x: 100, y: 200 },
      ],
      updatedAt: Date.now(),
    },
  });

  assert.ok(updatedSession);
  const resolvedSession = updatedSession as {
    viewportState?: {
      elements: Array<{ label: string; source?: string; px?: number; py?: number }>;
    } | null;
  };
  assert.ok(resolvedSession.viewportState);
  assert.equal(resolvedSession.viewportState.elements.length, 2);
  assert.equal(resolvedSession.viewportState.elements[1].label, 'Mapa');
  assert.equal(resolvedSession.viewportState.elements[1].source, 'visual');
  assert.equal(resolvedSession.viewportState.elements[1].px, 100);
  assert.equal(resolvedSession.viewportState.elements[1].py, 100);
  interpreter.denervate();
  nav.denervate();
});
