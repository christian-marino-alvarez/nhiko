import assert from 'node:assert/strict';
import test from 'node:test';
import { z } from 'zod';
import { SignalType as LlmSignalType } from '@nhiko/uca-llm/constants';
import { SignalType as FrameWindowSignalType } from '@nhiko/capability-frame-window/constants';
import { SignalType as PrefrontalSignalType } from '@nhiko/uca-prefrontal/constants';
import { SignalType as TaskPlannerSignalType } from '@nhiko/capability-task-planner/constants';
import { SignalType as ToolDispatcherSignalType } from '@nhiko/uca-tool-dispatcher/constants';
import { fillAtPayloadSchema } from '../../../capabilities/interaction-page/src/schema.mjs';
import { OffscreenAssistantUca } from '../../assistant/src/engine/offscreen.mjs';
import { userDataDeleteInputSchema } from '../../user-data/src/schema.mjs';
import {
  BRAIN_MAX_GOAL_ATTEMPTS,
  BRAIN_VISUAL_EVENT_PURPOSE,
  BRAIN_VISUAL_EVENT_RULES,
  SignalType as BrainSignalType,
} from '../src/constants.mjs';
import { OffscreenBrainUca } from '../src/engine/offscreen.mjs';
import { brainVisualEventResponseSchema } from '../src/schema.mjs';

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

test('OffscreenBrainUca visual event pipeline captures screenshot, never leaks actionHash, and emits visual_event_analysis to Prefrontal', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const captures: Array<{ callId: string }> = [];
  const llmInfers: Array<{ prompt?: string; imageDataUrl?: string }> = [];
  const completed: Array<{ purpose: string; summary: string; isReadAnalysis?: boolean; result: Record<string, unknown> }> = [];
  const ingested: unknown[] = [];

  listenSignal<{ callId: string }>(brain, ToolDispatcherSignalType.CAPTURE_VISIBLE, (val) => captures.push(val));
  listenSignal<{ prompt?: string; imageDataUrl?: string }>(brain, LlmSignalType.INFER, (val) => llmInfers.push(val));
  listenSignal<{ purpose: string; summary: string; isReadAnalysis?: boolean; result: Record<string, unknown> }>(
    brain,
    BrainSignalType.COMPLETED,
    (val) => completed.push(val),
  );
  listenSignal(brain, FrameWindowSignalType.INGEST, (val) => ingested.push(val));

  emitSignal(brain, BrainSignalType.SET_SYNC, {
    pendingAssistantInference: false,
    reason: 'pip-opened',
  });

  emitSignal(
    brain,
    ToolDispatcherSignalType.SESSION_UPDATED,
    {
      session: {
        currentWindowId: 1,
        currentTabId: 42,
        currentUrl: 'https://example.com/list',
        currentTitle: 'Listings',
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const secretHash = 'ah_secret_frame_token_777';
  const sampleEvent = {
    eventId: 'evt_1',
    eventType: 'click',
    actionHash: secretHash,
    origin: 'assisted',
    tabId: 42,
    url: 'https://example.com/list',
    title: 'Listings',
    viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
    target: {
      eid: 'eid_5',
      tag: 'button',
      elementType: 'button',
      text: 'Apply filters',
      rect: { x: 400, y: 200, left: 450, top: 180, width: 120, height: 36 },
      group: { kind: 'form', eid: 'eid_form_1', tag: 'form', itemIndex: 2, itemCount: 5 },
    },
    timestamp: Date.now(),
  };

  emitSignal(brain, ToolDispatcherSignalType.PAGE_EVENT, sampleEvent, 'offscreen-brain:offscreen-tool-dispatcher');
  assert.equal(ingested.length, 1);

  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_1',
      actionHash: secretHash,
      origin: 'assisted',
      frameIndex: 1,
      maxFrames: 2,
      tabId: 42,
      url: 'https://example.com/list',
      title: 'Listings',
      viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
      primaryEvent: sampleEvent,
      events: [sampleEvent],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );

  assert.equal(captures.length, 1);
  assert.equal(captures[0].callId, 'frame_1');

  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    {
      callId: 'frame_1',
      imageDataUrl: 'data:image/jpeg;base64,AAAA',
      url: 'https://example.com/list',
      title: 'Listings',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  assert.equal(llmInfers.length, 1);
  assert.equal(llmInfers[0].imageDataUrl, 'data:image/jpeg;base64,AAAA');
  assert.equal(llmInfers[0].prompt?.includes(secretHash), false);
  assert.equal(llmInfers[0].prompt?.includes('actionHash'), false);
  assert.equal(llmInfers[0].prompt?.includes('eid_5'), true);

  emitSignal(
    brain,
    LlmSignalType.RESPONSE,
    {
      text: JSON.stringify({
        targetDescription: 'Blue Apply filters button inside the search form',
        visualContext: 'Filtered apartment list showing 14 results in Madrid.',
        elements: [{ tag: 'a', text: 'Penthouse 320k', color: 'dark', x: 520, y: 420 }],
      }),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(completed.length, 1);
  assert.equal(completed[0].purpose, BRAIN_VISUAL_EVENT_PURPOSE);
  assert.equal(completed[0].isReadAnalysis, true);
  assert.equal(completed[0].summary, 'Filtered apartment list showing 14 results in Madrid.');
  assert.equal(completed[0].result.actionHash, secretHash);

  brain.denervate();
});

test('OffscreenBrainUca validates activeGoal visually and chains corrective retries under derived actionHash', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const commits: Array<{ taskId: string; steps: Array<{ action: string; args: Record<string, unknown> }> }> = [];
  const registerActions: Array<{ actionHash: string; actionKey?: string }> = [];
  const captures: Array<{ callId: string }> = [];
  const llmInfers: Array<{ prompt?: string; imageDataUrl?: string }> = [];
  const completed: Array<{ purpose: string; summary: string; result: Record<string, unknown> }> = [];

  listenSignal<(typeof commits)[number]>(brain, TaskPlannerSignalType.COMMIT, (v) => commits.push(v));
  listenSignal<(typeof registerActions)[number]>(brain, FrameWindowSignalType.REGISTER_ACTION, (v) =>
    registerActions.push(v),
  );
  listenSignal<(typeof captures)[number]>(brain, ToolDispatcherSignalType.CAPTURE_VISIBLE, (v) => captures.push(v));
  listenSignal<(typeof llmInfers)[number]>(brain, LlmSignalType.INFER, (v) => llmInfers.push(v));
  listenSignal<(typeof completed)[number]>(brain, BrainSignalType.COMPLETED, (v) => completed.push(v));

  emitSignal(
    brain,
    ToolDispatcherSignalType.TOOLS_UPDATED,
    {
      domainTools: {},
      toolsByName: {
        'page.scroll': {
          name: 'page.scroll',
          description: 'Scroll page',
          inputSchema: { type: 'object', properties: { direction: { type: 'string' }, amount: { type: 'number' } } },
          domain: 'interaction-page',
        },
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  emitSignal(
    brain,
    ToolDispatcherSignalType.SESSION_UPDATED,
    {
      session: {
        currentWindowId: 1,
        currentTabId: 77,
        currentUrl: 'https://listings.example/flat/1',
        currentTitle: 'Flat 1',
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const rootHash = 'ah_center_goal_1';
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_center_1',
    language: 'es',
    userMessage: 'Centra las imágenes del piso en pantalla',
    actionHash: rootHash,
    actionHashExpiresAt: Date.now() + 30_000,
    timestamp: Date.now(),
  });

  // Attempt 1 plan commit
  emitSignal(
    brain,
    LlmSignalType.RESPONSE,
    { text: JSON.stringify({ actions: [{ tool: 'page.scroll', args: { direction: 'down', amount: 450 } }] }) },
    'offscreen-brain:offscreen-llm',
  );
  assert.equal(commits.length, 1);
  assert.equal(registerActions[0].actionHash, rootHash);

  // TaskPlanner completes scroll without presentable text -> enters validating without premature brain.completed
  emitSignal(
    brain,
    TaskPlannerSignalType.COMPLETED,
    {
      taskId: 'turn_center_1',
      goal: 'Centra las imágenes del piso en pantalla',
      status: 'completed',
      results: [{ stepId: 's1', action: 'page.scroll', ok: true, summary: 'Scrolled down', hasPresentableOutput: false }],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-task-planner',
  );
  assert.equal(completed.length, 0);

  const scrollEvt = {
    eventId: 'evt_scroll_1',
    eventType: 'scroll',
    actionHash: rootHash,
    origin: 'assisted',
    tabId: 77,
    url: 'https://listings.example/flat/1',
    title: 'Flat 1',
    viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 450 },
    target: { eid: 'body', tag: 'body', elementType: 'scroll', rect: { x: 500, y: 500, left: 0, top: 0, width: 1280, height: 800 } },
    timestamp: Date.now(),
  };

  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_try_1',
      actionHash: rootHash,
      origin: 'assisted',
      frameIndex: 1,
      maxFrames: 2,
      tabId: 77,
      url: 'https://listings.example/flat/1',
      title: 'Flat 1',
      viewport: scrollEvt.viewport,
      primaryEvent: scrollEvt,
      events: [scrollEvt],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  assert.equal(captures.length, 1);

  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    {
      callId: 'frame_try_1',
      imageDataUrl: 'data:image/jpeg;base64,TRY1',
      url: 'https://listings.example/flat/1',
      title: 'Flat 1',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  // Multimodal prompt receives activeGoal context WITHOUT leaking rootHash
  const validationInfer = llmInfers[1];
  assert.ok(validationInfer.prompt?.includes('Centra las imágenes del piso en pantalla'));
  assert.equal(validationInfer.prompt?.includes(rootHash), false);

  // LLM reports goal is still in_progress and proposes corrective micro-scroll
  emitSignal(
    brain,
    LlmSignalType.RESPONSE,
    {
      text: JSON.stringify({
        targetDescription: 'Viewport scrolled partway down',
        visualContext: 'Gallery images sit near the bottom edge of the viewport.',
        goalStatus: 'in_progress',
        nextActions: [{ tool: 'page.scroll', argsJson: JSON.stringify({ direction: 'down', amount: 220 }) }],
        elements: [{ tag: 'img', x: 500, y: 810 }],
      }),
    },
    'offscreen-brain:offscreen-llm',
  );

  // TaskPlanner.COMPLETED re-arms FrameWindow for validation; retry commit occurs under derived actionHash without premature brain.completed
  assert.equal(commits.length, 2);
  assert.equal(registerActions[1].actionHash, rootHash);
  assert.equal(registerActions[2].actionHash, `${rootHash}:try_2`);
  assert.equal(commits[1].steps[0].args.amount, 220);
  assert.equal(commits[1].steps[0].args.actionHash, `${rootHash}:try_2`);
  assert.equal(completed.length, 0);

  // Attempt 2 executes & validates -> achieved
  emitSignal(
    brain,
    TaskPlannerSignalType.COMPLETED,
    {
      taskId: 'turn_center_1_try_2',
      goal: 'Centra las imágenes del piso en pantalla',
      status: 'completed',
      results: [{ stepId: 's2', action: 'page.scroll', ok: true, summary: 'Scrolled 220px', hasPresentableOutput: false }],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-task-planner',
  );

  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_try_2',
      actionHash: `${rootHash}:try_2`,
      origin: 'assisted',
      frameIndex: 1,
      maxFrames: 2,
      tabId: 77,
      url: 'https://listings.example/flat/1',
      title: 'Flat 1',
      viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 670 },
      primaryEvent: { ...scrollEvt, actionHash: `${rootHash}:try_2` },
      events: [{ ...scrollEvt, actionHash: `${rootHash}:try_2` }],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );

  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    {
      callId: 'frame_try_2',
      imageDataUrl: 'data:image/jpeg;base64,TRY2',
      url: 'https://listings.example/flat/1',
      title: 'Flat 1',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  emitSignal(
    brain,
    LlmSignalType.RESPONSE,
    {
      text: JSON.stringify({
        targetDescription: 'Centered property gallery',
        visualContext: 'Las imágenes del piso están ahora perfectamente centradas en pantalla.',
        goalStatus: 'achieved',
        nextActions: [],
        elements: [{ tag: 'img', x: 500, y: 500 }],
      }),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(completed.length, 1);
  assert.equal(completed[0].purpose, BRAIN_VISUAL_EVENT_PURPOSE);
  assert.equal(completed[0].result.goalStatus, 'achieved');
  assert.equal(completed[0].result.attempt, 2);

  brain.denervate();
});

test('OffscreenBrainUca triggers fallback capture validation when activeGoal closes with framesEmitted=0', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const captures: Array<{ callId: string }> = [];
  listenSignal<(typeof captures)[number]>(brain, ToolDispatcherSignalType.CAPTURE_VISIBLE, (v) => captures.push(v));

  emitSignal(
    brain,
    ToolDispatcherSignalType.TOOLS_UPDATED,
    {
      domainTools: {},
      toolsByName: {
        'page.scroll': {
          name: 'page.scroll',
          description: 'Scroll page',
          inputSchema: { type: 'object', properties: {} },
          domain: 'interaction-page',
        },
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  emitSignal(
    brain,
    ToolDispatcherSignalType.SESSION_UPDATED,
    {
      session: {
        currentWindowId: 1,
        currentTabId: 42,
        currentUrl: 'https://listings.example/flat/1',
        currentTitle: 'Flat 1',
        openTabs: [],
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const hash = 'ah_empty_events_1';
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_empty_1',
    language: 'es',
    userMessage: 'Baja hasta ver el precio',
    actionHash: hash,
    actionHashExpiresAt: Date.now() + 30_000,
    timestamp: Date.now(),
  });
  emitSignal(
    brain,
    LlmSignalType.RESPONSE,
    { text: JSON.stringify({ actions: [{ tool: 'page.scroll', args: { direction: 'down' } }] }) },
    'offscreen-brain:offscreen-llm',
  );
  emitSignal(
    brain,
    TaskPlannerSignalType.COMPLETED,
    {
      taskId: 'turn_empty_1',
      goal: 'Baja hasta ver el precio',
      status: 'completed',
      results: [{ stepId: 's1', action: 'page.scroll', ok: true, summary: 'Scrolled', hasPresentableOutput: false }],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-task-planner',
  );

  emitSignal(
    brain,
    FrameWindowSignalType.ACTION_CLOSED,
    {
      actionHash: hash,
      origin: 'assisted',
      framesEmitted: 0,
      reason: 'expired',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );

  assert.equal(captures.length, 1);
  assert.equal(captures[0].callId, `validate_${hash}`);
  brain.denervate();
});

test('OffscreenBrainUca pauses flow on barge-in without aborting in-flight visual capture', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  let llmCancels = 0;
  let frameCancels = 0;
  const cancelledEvents: Array<{ reason: string; pausedGoal?: string }> = [];
  const completed: unknown[] = [];
  const llmPrompts: string[] = [];

  listenSignal(brain, LlmSignalType.CANCEL, () => {
    llmCancels += 1;
  });
  listenSignal(brain, FrameWindowSignalType.CANCEL, () => {
    frameCancels += 1;
  });
  listenSignal<(typeof cancelledEvents)[number]>(brain, BrainSignalType.CANCELLED, (v) =>
    cancelledEvents.push(v),
  );
  listenSignal(brain, BrainSignalType.COMPLETED, (v) => completed.push(v));
  listenSignal<{ prompt?: string }>(brain, LlmSignalType.INFER, (v) => {
    if (v?.prompt) {
      llmPrompts.push(v.prompt);
    }
  });

  emitSignal(
    brain,
    ToolDispatcherSignalType.TOOLS_UPDATED,
    {
      domainTools: {},
      toolsByName: {
        'page.scroll': {
          name: 'page.scroll',
          description: 'Scroll page',
          inputSchema: { type: 'object', properties: {} },
          domain: 'interaction-page',
        },
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  emitSignal(
    brain,
    ToolDispatcherSignalType.SESSION_UPDATED,
    {
      session: {
        currentWindowId: 1,
        currentTabId: 10,
        currentUrl: 'https://listings.example/p/1',
        currentTitle: 'Listing 1',
        openTabs: [],
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const hash = 'ah_barge_pause_1';
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_pause_1',
    language: 'es',
    userMessage: 'Centra la galería de fotos',
    actionHash: hash,
    actionHashExpiresAt: Date.now() + 30_000,
    timestamp: Date.now(),
  });
  emitSignal(
    brain,
    LlmSignalType.RESPONSE,
    { text: JSON.stringify({ actions: [{ tool: 'page.scroll', args: { direction: 'down' } }] }) },
    'offscreen-brain:offscreen-llm',
  );
  emitSignal(
    brain,
    TaskPlannerSignalType.COMPLETED,
    {
      taskId: 'turn_pause_1',
      goal: 'Centra la galería de fotos',
      status: 'completed',
      results: [{ stepId: 's1', action: 'page.scroll', ok: true, summary: 'Scrolled', hasPresentableOutput: false }],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-task-planner',
  );
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_pause_1',
      actionHash: hash,
      origin: 'assisted',
      frameIndex: 1,
      maxFrames: 2,
      tabId: 10,
      url: 'https://listings.example/p/1',
      title: 'Listing 1',
      viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 300 },
      primaryEvent: {
        eventId: 'e1',
        eventType: 'scroll',
        actionHash: hash,
        origin: 'assisted',
        tabId: 10,
        url: 'https://listings.example/p/1',
        title: 'Listing 1',
        viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 300 },
        target: { eid: 'body', tag: 'body', elementType: 'scroll', rect: { x: 500, y: 500, left: 0, top: 0, width: 1280, height: 800 } },
        timestamp: Date.now(),
      },
      events: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    {
      callId: 'frame_pause_1',
      imageDataUrl: 'data:image/jpeg;base64,PAUSE',
      url: 'https://listings.example/p/1',
      title: 'Listing 1',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  // User interrupts during in-flight multimodal visual perception
  emitSignal(brain, BrainSignalType.CANCEL, {
    reason: 'barge-in',
    pauseFlow: true,
    preservePersistence: true,
  });

  assert.equal(cancelledEvents.length, 1);
  assert.equal(cancelledEvents[0].pausedGoal, 'Centra la galería de fotos');
  assert.equal(llmCancels, 0);
  assert.equal(frameCancels, 0);

  // In-flight visual response completes silently (caches lastVisualContext without emitting brain.completed)
  emitSignal(
    brain,
    LlmSignalType.RESPONSE,
    {
      text: JSON.stringify({
        targetDescription: 'Listing gallery',
        visualContext: 'Se ve la galería ligeramente arriba tras el último scroll.',
        goalStatus: 'in_progress',
        nextActions: [{ tool: 'page.scroll', argsJson: JSON.stringify({ direction: 'up', amount: 150 }) }],
        elements: [{ tag: 'img', x: 500, y: 260 }],
      }),
    },
    'offscreen-brain:offscreen-llm',
  );
  assert.equal(completed.length, 0);

  // Next user turn sees both the cached fresh visualContext AND pausedGoal
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_after_pause',
    language: 'es',
    userMessage: 'Vale, sigue centrando la imagen',
    actionHash: 'ah_next_2',
    actionHashExpiresAt: Date.now() + 30_000,
    timestamp: Date.now(),
  });
  const latestPrompt = llmPrompts[llmPrompts.length - 1];
  assert.ok(latestPrompt.includes('Centra la galería de fotos'));
  assert.ok(latestPrompt.includes('Se ve la galería ligeramente arriba'));

  brain.denervate();
});

test('OffscreenBrainUca forwards openTabs in prompt and cancels FrameWindow when allStepsFailed', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const llmPrompts: string[] = [];
  const frameCancels: Array<{ reason?: string }> = [];
  const failedEvents: Array<{ message?: string }> = [];
  listenSignal<{ prompt?: string }>(brain, LlmSignalType.INFER, (v) => {
    if (v?.prompt) {
      llmPrompts.push(v.prompt);
    }
  });
  listenSignal<{ reason?: string }>(brain, FrameWindowSignalType.CANCEL, (v) => frameCancels.push(v));
  listenSignal<{ message?: string }>(brain, BrainSignalType.FAILED, (v) => failedEvents.push(v));

  emitSignal(
    brain,
    ToolDispatcherSignalType.TOOLS_UPDATED,
    {
      domainTools: {},
      toolsByName: {
        focus_tab: {
          name: 'focus_tab',
          description: 'Focus an open tab',
          inputSchema: { type: 'object', properties: { tabId: { type: 'number' } } },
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

  emitSignal(
    brain,
    ToolDispatcherSignalType.SESSION_UPDATED,
    {
      session: {
        currentWindowId: 1,
        currentTabId: null,
        currentUrl: null,
        currentTitle: null,
        openTabs: [
          {
            tabId: 42,
            windowId: 1,
            url: 'https://listings.example/search',
            title: 'Listings Search',
            active: false,
          },
        ],
        history: [{ url: 'https://listings.example/search', tabId: 42, windowId: 1, visitedAt: Date.now() }],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_open_tabs_1',
    language: 'es',
    userMessage: 'Vuelve a la pestaña de resultados',
    actionHash: 'ah_open_tabs_1',
    actionHashExpiresAt: Date.now() + 30_000,
    timestamp: Date.now(),
  });

  assert.equal(llmPrompts.length, 1);
  assert.ok(llmPrompts[0].includes('dateNow'));
  assert.ok(llmPrompts[0].includes('currentDateTime'));
  assert.ok(llmPrompts[0].includes('openTabs'));
  assert.ok(llmPrompts[0].includes('https://listings.example/search'));

  const visualJsonSchema = z.toJSONSchema(brainVisualEventResponseSchema);
  const serializedVisualSchema = JSON.stringify(visualJsonSchema);
  assert.equal(serializedVisualSchema.includes('propertyNames'), false);
  assert.equal(serializedVisualSchema.includes('"additionalProperties":{}'), false);

  emitSignal(
    brain,
    LlmSignalType.RESPONSE,
    { text: JSON.stringify({ actions: [{ tool: 'focus_tab', args: { tabId: 42 } }] }) },
    'offscreen-brain:offscreen-llm',
  );

  emitSignal(
    brain,
    TaskPlannerSignalType.COMPLETED,
    {
      taskId: 'turn_open_tabs_1',
      goal: 'Vuelve a la pestaña de resultados',
      status: 'completed',
      results: [
        {
          stepId: 'turn_open_tabs_1_step_1_focus_tab',
          action: 'focus_tab',
          ok: false,
          summary: 'No active tab',
          hasPresentableOutput: true,
        },
      ],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-task-planner',
  );

  assert.equal(failedEvents.length, 1);
  assert.equal(frameCancels.length, 1);
  assert.equal(frameCancels[0].reason, 'all_steps_failed');

  brain.denervate();
});

test('OffscreenBrainUca runs uniform FrameWindow activeGoal validation on pure user-data plan without open http tab', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const registerActions: Array<{ actionHash: string; origin: string }> = [];
  const captures: Array<{ callId: string }> = [];
  const llmInfers: Array<{ prompt?: string; imageDataUrl?: string; systemInstruction?: string }> = [];
  const completed: Array<{ purpose: string; summary: string; result: Record<string, unknown> }> = [];

  listenSignal<(typeof registerActions)[number]>(brain, FrameWindowSignalType.REGISTER_ACTION, (v) =>
    registerActions.push(v),
  );
  listenSignal<(typeof captures)[number]>(brain, ToolDispatcherSignalType.CAPTURE_VISIBLE, (v) =>
    captures.push(v),
  );
  listenSignal<(typeof llmInfers)[number]>(brain, LlmSignalType.INFER, (v) => llmInfers.push(v));
  listenSignal<(typeof completed)[number]>(brain, BrainSignalType.COMPLETED, (v) =>
    completed.push(v),
  );

  emitSignal(
    brain,
    ToolDispatcherSignalType.TOOLS_UPDATED,
    {
      domainTools: {},
      toolsByName: {
        save_user_data: {
          name: 'save_user_data',
          description: 'Save user data collection',
          inputSchema: { type: 'object', properties: { collection: { type: 'string' }, dataJson: { type: 'string' } } },
          domain: 'user-data',
          executor: 'dispatcher',
          resource: 'user-data',
          readOnly: false,
          persistOnCancel: true,
        },
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const hash = 'ah_user_data_1';
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_ud_1',
    language: 'es',
    userMessage: 'Guarda que busco piso en Madrid hasta 400k',
    actionHash: hash,
    actionHashExpiresAt: Date.now() + 30_000,
    timestamp: Date.now(),
  });

  emitSignal(
    brain,
    LlmSignalType.RESPONSE,
    {
      text: JSON.stringify({
        actions: [
          {
            tool: 'save_user_data',
            args: { collection: 'requirements', dataJson: JSON.stringify({ zones: ['Madrid'], maxPrice: 400000 }) },
          },
        ],
      }),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(registerActions.length, 1);
  assert.equal(registerActions[0].actionHash, hash);
  assert.equal(registerActions[0].origin, 'assisted');

  emitSignal(
    brain,
    ToolDispatcherSignalType.STEP_COMPLETED,
    {
      taskId: 'turn_ud_1',
      stepId: 'turn_ud_1_step_1_save_user_data',
      callId: 'turn_ud_1_step_1_save_user_data',
      tool: 'save_user_data',
      args: { collection: 'requirements' },
      ok: true,
      readOnly: false,
      isNavigationAction: false,
      summary: 'Saved to requirements.',
      data: { ok: true, collection: 'requirements', actionHash: hash },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  emitSignal(
    brain,
    TaskPlannerSignalType.COMPLETED,
    {
      taskId: 'turn_ud_1',
      goal: 'Guarda que busco piso en Madrid hasta 400k',
      status: 'completed',
      results: [
        {
          stepId: 'turn_ud_1_step_1_save_user_data',
          action: 'save_user_data',
          ok: true,
          summary: 'Saved to requirements.',
          hasPresentableOutput: false,
        },
      ],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-task-planner',
  );

  assert.equal(completed.length, 0);

  const storageEvt = {
    eventId: 'evt_ud_saved_1',
    eventType: 'storage',
    actionHash: hash,
    origin: 'assisted',
    tabId: 0,
    url: '',
    title: 'requirements',
    viewport: { width: 0, height: 0, scrollX: 0, scrollY: 0 },
    target: {
      eid: 'user-data:requirements',
      tag: 'storage',
      elementType: 'user-data',
      text: 'Saved to requirements.',
      rect: { x: 0, y: 0, left: 0, top: 0, width: 0, height: 0 },
    },
    timestamp: Date.now(),
  };

  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_ud_1',
      actionHash: hash,
      origin: 'assisted',
      frameIndex: 1,
      maxFrames: 2,
      tabId: 0,
      url: '',
      title: 'requirements',
      viewport: storageEvt.viewport,
      primaryEvent: storageEvt,
      events: [storageEvt],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );

  assert.equal(captures.length, 0);
  assert.equal(llmInfers.length, 2);
  assert.equal('imageDataUrl' in llmInfers[1], false);
  assert.ok(llmInfers[1].prompt?.includes('lastStepResult'));
  assert.ok(llmInfers[1].prompt?.includes('save_user_data'));
  assert.equal(llmInfers[1].prompt?.includes(hash), false);
  assert.ok(llmInfers[1].systemInstruction?.includes('save_user_data'));

  emitSignal(
    brain,
    LlmSignalType.RESPONSE,
    {
      text: JSON.stringify({
        targetDescription: 'Requirements saved for Madrid up to 400k',
        visualContext: 'Guardados los requisitos de búsqueda en Madrid hasta 400.000 euros.',
        goalStatus: 'achieved',
        nextActions: [],
        elements: [],
      }),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(completed.length, 1);
  assert.equal(completed[0].purpose, BRAIN_VISUAL_EVENT_PURPOSE);
  assert.equal(completed[0].result.goalStatus, 'achieved');
  assert.equal(completed[0].result.eventType, 'storage');

  brain.denervate();
});

test('OffscreenBrainUca processes external user storage event through FrameWindow without open http tab', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const captures: Array<{ callId: string }> = [];
  const llmInfers: Array<{ prompt?: string; imageDataUrl?: string }> = [];
  const completed: Array<{ purpose: string; summary: string; result: Record<string, unknown> }> = [];
  const ingested: unknown[] = [];

  listenSignal<{ callId: string }>(brain, ToolDispatcherSignalType.CAPTURE_VISIBLE, (v) =>
    captures.push(v),
  );
  listenSignal<{ prompt?: string; imageDataUrl?: string }>(brain, LlmSignalType.INFER, (v) =>
    llmInfers.push(v),
  );
  listenSignal<(typeof completed)[number]>(brain, BrainSignalType.COMPLETED, (v) =>
    completed.push(v),
  );
  listenSignal(brain, FrameWindowSignalType.INGEST, (v) => ingested.push(v));

  emitSignal(brain, BrainSignalType.SET_SYNC, {
    pendingAssistantInference: false,
    reason: 'pip-opened',
  });

  const userStorageEvt = {
    eventId: 'evt_ud_user_1',
    eventType: 'storage',
    actionHash: 'user_ud_1',
    origin: 'user',
    tabId: 0,
    url: '',
    title: 'requirements',
    viewport: { width: 0, height: 0, scrollX: 0, scrollY: 0 },
    target: {
      eid: 'user-data:requirements',
      tag: 'storage',
      elementType: 'user-data',
      text: 'User updated requirements data',
      rect: { x: 0, y: 0, left: 0, top: 0, width: 0, height: 0 },
    },
    timestamp: Date.now(),
  };

  emitSignal(
    brain,
    ToolDispatcherSignalType.PAGE_EVENT,
    userStorageEvt,
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  assert.equal(ingested.length, 1);

  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_ud_user_1',
      actionHash: 'user_ud_1',
      origin: 'user',
      frameIndex: 1,
      maxFrames: 1,
      tabId: 0,
      url: '',
      title: 'requirements',
      viewport: userStorageEvt.viewport,
      primaryEvent: userStorageEvt,
      events: [userStorageEvt],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );

  assert.equal(captures.length, 0);
  assert.equal(llmInfers.length, 1);
  assert.equal('imageDataUrl' in llmInfers[0], false);
  assert.ok(llmInfers[0].prompt?.includes('user-data:requirements'));

  emitSignal(
    brain,
    LlmSignalType.RESPONSE,
    {
      text: JSON.stringify({
        targetDescription: 'External update to requirements collection',
        visualContext: 'El usuario actualizó los requisitos directamente.',
        goalStatus: 'none',
        nextActions: [],
        elements: [],
      }),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(completed.length, 1);
  assert.equal(completed[0].purpose, BRAIN_VISUAL_EVENT_PURPOSE);
  assert.equal(completed[0].result.origin, 'user');
  assert.equal(completed[0].result.eventType, 'storage');

  brain.denervate();
});

test('OffscreenBrainUca ingests FrameWindow load PageEvent on tool-dispatcher.page-changed for assisted and manual navigations', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const ingested: Array<{ event: { eventType: string; origin: string; actionHash: string; url: string; tabId: number } }> = [];
  listenSignal<(typeof ingested)[number]>(brain, FrameWindowSignalType.INGEST, (v) =>
    ingested.push(v),
  );

  emitSignal(
    brain,
    ToolDispatcherSignalType.TOOLS_UPDATED,
    {
      domainTools: {},
      toolsByName: {
        open_tab: {
          name: 'open_tab',
          description: 'Open tab',
          inputSchema: { type: 'object', properties: { url: { type: 'string' } } },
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

  emitSignal(brain, BrainSignalType.SET_SYNC, {
    pendingAssistantInference: false,
    reason: 'pip-opened',
  });

  // Manual navigation without activeGoal -> origin: 'user', actionHash: 'nav_<timestamp>'
  const manualTs = Date.now();
  emitSignal(
    brain,
    ToolDispatcherSignalType.PAGE_CHANGED,
    {
      tabId: 12,
      windowId: 1,
      url: 'https://listings.example/manual',
      title: 'Manual Tab',
      source: 'manual',
      summary: 'Loaded Manual Tab.',
      session: {
        currentWindowId: 1,
        currentTabId: 12,
        currentUrl: 'https://listings.example/manual',
        currentTitle: 'Manual Tab',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: manualTs,
      },
      timestamp: manualTs,
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  assert.equal(ingested.length, 1);
  assert.equal(ingested[0].event.eventType, 'load');
  assert.equal(ingested[0].event.origin, 'user');
  assert.equal(ingested[0].event.actionHash, `nav_${manualTs}`);
  assert.equal(ingested[0].event.url, 'https://listings.example/manual');
  assert.equal(ingested[0].event.tabId, 12);

  // Assisted navigation with activeGoal -> origin: 'assisted', actionHash: activeGoal.actionHash
  const goalHash = 'ah_nav_assisted_1';
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_nav_1',
    language: 'es',
    userMessage: 'Abre el portal inmobiliario',
    actionHash: goalHash,
    actionHashExpiresAt: Date.now() + 30_000,
    timestamp: Date.now(),
  });
  emitSignal(
    brain,
    LlmSignalType.RESPONSE,
    { text: JSON.stringify({ actions: [{ tool: 'open_tab', args: { url: 'https://listings.example/assisted' } }] }) },
    'offscreen-brain:offscreen-llm',
  );

  const assistedTs = Date.now();
  emitSignal(
    brain,
    ToolDispatcherSignalType.PAGE_CHANGED,
    {
      tabId: 15,
      windowId: 1,
      url: 'https://listings.example/assisted',
      title: 'Assisted Tab',
      source: 'assisted',
      summary: 'Loaded Assisted Tab.',
      session: {
        currentWindowId: 1,
        currentTabId: 15,
        currentUrl: 'https://listings.example/assisted',
        currentTitle: 'Assisted Tab',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: assistedTs,
      },
      timestamp: assistedTs,
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  assert.equal(ingested.length, 2);
  assert.equal(ingested[1].event.eventType, 'load');
  assert.equal(ingested[1].event.origin, 'assisted');
  assert.equal(ingested[1].event.actionHash, goalHash);
  assert.equal(ingested[1].event.url, 'https://listings.example/assisted');
  assert.equal(ingested[1].event.tabId, 15);

  brain.denervate();
});

test('OffscreenBrainUca evaluates projected taskAim on origin user frames with scrollProgress and never commits retries', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const captures: Array<{ callId: string }> = [];
  const llmInfers: Array<{ prompt?: string; imageDataUrl?: string }> = [];
  const commits: Array<{ taskId: string }> = [];
  const completed: Array<{ purpose: string; summary: string; result: Record<string, unknown> }> = [];

  listenSignal<{ callId: string }>(brain, ToolDispatcherSignalType.CAPTURE_VISIBLE, (v) => captures.push(v));
  listenSignal<{ prompt?: string; imageDataUrl?: string }>(brain, LlmSignalType.INFER, (v) => llmInfers.push(v));
  listenSignal<{ taskId: string }>(brain, TaskPlannerSignalType.COMMIT, (v) => commits.push(v));
  listenSignal<(typeof completed)[number]>(brain, BrainSignalType.COMPLETED, (v) => completed.push(v));

  emitSignal(brain, BrainSignalType.SET_SYNC, {
    pendingAssistantInference: false,
    reason: 'pip-opened',
  });

  emitSignal(
    brain,
    ToolDispatcherSignalType.TOOLS_UPDATED,
    {
      domainTools: {},
      toolsByName: {
        'page.scroll': {
          name: 'page.scroll',
          description: 'Scroll viewport',
          inputSchema: { type: 'object', properties: { direction: { type: 'string' } } },
          domain: 'interaction-page',
          executor: 'interaction-page',
          resource: 'page',
          readOnly: false,
        },
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  emitSignal(
    brain,
    ToolDispatcherSignalType.SESSION_UPDATED,
    {
      session: {
        currentWindowId: 1,
        currentTabId: 33,
        currentUrl: 'https://listings.example/p/33',
        currentTitle: 'Listing 33',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  // Simulate Assistant.syncCatalog() projecting taskAim & taskLimits via Disposition update
  brain.updateDisposition({
    taskAim: {
      description: 'Encontrar bloque de eficiencia energética',
      context: 'Usuario haciendo scroll manual en la ficha',
      updatedAt: Date.now(),
    },
    taskLimits: {
      maxAttempts: 4,
      ttlMs: 30_000,
    },
  });

  const userScrollEvent = {
    eventId: 'evt_user_scroll_1',
    eventType: 'scroll',
    actionHash: 'user_scroll_1',
    origin: 'user',
    tabId: 33,
    url: 'https://listings.example/p/33',
    title: 'Listing 33',
    viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 900 },
    target: {
      eid: 'body',
      tag: 'body',
      elementType: 'scroll',
      rect: { x: 0, y: 0, left: 0, top: 0, width: 1280, height: 800 },
    },
    detail: { scrollY: 900, maxScrollY: 1800, atBottom: false },
    timestamp: Date.now(),
  };

  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_user_scroll_1',
      actionHash: 'user_scroll_1',
      origin: 'user',
      frameIndex: 1,
      maxFrames: 1,
      tabId: 33,
      url: 'https://listings.example/p/33',
      title: 'Listing 33',
      viewport: userScrollEvent.viewport,
      primaryEvent: userScrollEvent,
      events: [userScrollEvent],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );

  assert.equal(captures.length, 1);
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    {
      callId: captures[0].callId,
      imageDataUrl: 'data:image/jpeg;base64,USERSCROLL',
      url: 'https://listings.example/p/33',
      title: 'Listing 33',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  assert.equal(llmInfers.length, 1);
  assert.ok(llmInfers[0].prompt?.includes('activeAim'));
  assert.ok(llmInfers[0].prompt?.includes('Encontrar bloque de eficiencia energética'));
  assert.ok(llmInfers[0].prompt?.includes('scrollProgress'));
  assert.ok(llmInfers[0].prompt?.includes('"scrollY": 900'));
  assert.ok(llmInfers[0].prompt?.includes('"maxScrollY": 1800'));
  assert.ok(llmInfers[0].prompt?.includes('"atBottom": false'));

  // Even if LLM emits non-empty nextActions on origin === 'user', Brain must NEVER commit retries
  emitSignal(
    brain,
    LlmSignalType.RESPONSE,
    {
      text: JSON.stringify({
        targetDescription: 'Manual scroll midpoint on listing page',
        visualContext: 'Todavía no aparece el bloque de eficiencia energética; scroll al 50%.',
        goalStatus: 'in_progress',
        nextActions: [{ tool: 'page.scroll', argsJson: JSON.stringify({ direction: 'down' }) }],
        elements: [],
      }),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(commits.length, 0);
  assert.equal(completed.length, 1);
  assert.equal(completed[0].purpose, BRAIN_VISUAL_EVENT_PURPOSE);
  assert.equal(completed[0].result.origin, 'user');
  assert.equal(completed[0].result.goal, 'Encontrar bloque de eficiencia energética');
  assert.equal(completed[0].result.goalStatus, 'in_progress');

  brain.denervate();
});

test('OffscreenBrainUca honors turn.limits.maxAttempts override and injects scrollProgress.atBottom guard', () => {
  assert.equal(BRAIN_MAX_GOAL_ATTEMPTS, 6);
  const serializedVisualRules = JSON.stringify(BRAIN_VISUAL_EVENT_RULES);
  assert.ok(serializedVisualRules.includes('scrollProgress.atBottom === true'));
  assert.ok(serializedVisualRules.includes('blocked'));
  assert.ok(serializedVisualRules.includes('nextActions=[]'));

  const brain = new OffscreenBrainUca();
  brain.innervate();

  const commits: Array<{ taskId: string }> = [];
  const registerActions: Array<{ actionHash: string; origin: string }> = [];
  const captures: Array<{ callId: string }> = [];
  const llmInfers: Array<{ prompt?: string; imageDataUrl?: string }> = [];
  const completed: Array<{ purpose: string; result: Record<string, unknown> }> = [];

  listenSignal<{ taskId: string }>(brain, TaskPlannerSignalType.COMMIT, (v) => commits.push(v));
  listenSignal<{ actionHash: string; origin: string }>(brain, FrameWindowSignalType.REGISTER_ACTION, (v) =>
    registerActions.push(v),
  );
  listenSignal<{ callId: string }>(brain, ToolDispatcherSignalType.CAPTURE_VISIBLE, (v) => captures.push(v));
  listenSignal<{ prompt?: string; imageDataUrl?: string }>(brain, LlmSignalType.INFER, (v) => llmInfers.push(v));
  listenSignal<(typeof completed)[number]>(brain, BrainSignalType.COMPLETED, (v) => completed.push(v));

  emitSignal(
    brain,
    ToolDispatcherSignalType.TOOLS_UPDATED,
    {
      domainTools: {},
      toolsByName: {
        'page.scroll': {
          name: 'page.scroll',
          description: 'Scroll viewport',
          inputSchema: { type: 'object', properties: { direction: { type: 'string' } } },
          domain: 'interaction-page',
          executor: 'interaction-page',
          resource: 'page',
          readOnly: false,
        },
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  emitSignal(
    brain,
    ToolDispatcherSignalType.SESSION_UPDATED,
    {
      session: {
        currentWindowId: 1,
        currentTabId: 44,
        currentUrl: 'https://listings.example/p/44',
        currentTitle: 'Listing 44',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const hash = 'ah_limits_override_1';
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_limits_1',
    language: 'es',
    userMessage: 'Baja hasta el bloque de comentarios',
    aim: {
      description: 'Localizar bloque de comentarios',
      context: 'Ficha larga del anuncio',
      updatedAt: Date.now(),
    },
    limits: {
      maxAttempts: 2,
      ttlMs: 30_000,
    },
    actionHash: hash,
    actionHashExpiresAt: Date.now() + 30_000,
    timestamp: Date.now(),
  });

  assert.equal(llmInfers.length, 1);
  assert.ok(llmInfers[0].prompt?.includes('"maxAttempts": 2'));
  assert.ok(llmInfers[0].prompt?.includes('Localizar bloque de comentarios'));

  emitSignal(
    brain,
    LlmSignalType.RESPONSE,
    { text: JSON.stringify({ actions: [{ tool: 'page.scroll', args: { direction: 'down' } }] }) },
    'offscreen-brain:offscreen-llm',
  );
  assert.equal(commits.length, 1);

  emitSignal(
    brain,
    TaskPlannerSignalType.COMPLETED,
    {
      taskId: 'turn_limits_1',
      goal: 'Localizar bloque de comentarios',
      status: 'completed',
      results: [{ stepId: 's1', action: 'page.scroll', ok: true, summary: 'Scrolled down', hasPresentableOutput: false }],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-task-planner',
  );

  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_lim_1',
      actionHash: hash,
      origin: 'assisted',
      frameIndex: 1,
      maxFrames: 2,
      tabId: 44,
      url: 'https://listings.example/p/44',
      title: 'Listing 44',
      viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 1000 },
      primaryEvent: {
        eventId: 'evt_lim_1',
        eventType: 'scroll',
        actionHash: hash,
        origin: 'assisted',
        tabId: 44,
        url: 'https://listings.example/p/44',
        title: 'Listing 44',
        viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 1000 },
        target: { eid: 'body', tag: 'body', elementType: 'scroll', rect: { x: 0, y: 0, left: 0, top: 0, width: 1280, height: 800 } },
        detail: { scrollY: 1000, maxScrollY: 2000, atBottom: false },
        timestamp: Date.now(),
      },
      events: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );

  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    {
      callId: captures[0].callId,
      imageDataUrl: 'data:image/jpeg;base64,LIM1',
      url: 'https://listings.example/p/44',
      title: 'Listing 44',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  // Attempt 1 < maxAttempts (2): retry commits under :try_2
  emitSignal(
    brain,
    LlmSignalType.RESPONSE,
    {
      text: JSON.stringify({
        targetDescription: 'Mid-page scroll',
        visualContext: 'A mitad de página, todavía sin comentarios.',
        goalStatus: 'in_progress',
        nextActions: [{ tool: 'page.scroll', argsJson: JSON.stringify({ direction: 'down' }) }],
        elements: [],
      }),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(commits.length, 2);
  assert.equal(registerActions[registerActions.length - 1].actionHash, `${hash}:try_2`);

  emitSignal(
    brain,
    TaskPlannerSignalType.COMPLETED,
    {
      taskId: 'turn_limits_1_retry_2',
      goal: 'Localizar bloque de comentarios',
      status: 'completed',
      results: [{ stepId: 's2', action: 'page.scroll', ok: true, summary: 'Scrolled to bottom', hasPresentableOutput: false }],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-task-planner',
  );

  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_lim_2',
      actionHash: `${hash}:try_2`,
      origin: 'assisted',
      frameIndex: 1,
      maxFrames: 2,
      tabId: 44,
      url: 'https://listings.example/p/44',
      title: 'Listing 44',
      viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 2000 },
      primaryEvent: {
        eventId: 'evt_lim_2',
        eventType: 'scroll',
        actionHash: `${hash}:try_2`,
        origin: 'assisted',
        tabId: 44,
        url: 'https://listings.example/p/44',
        title: 'Listing 44',
        viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 2000 },
        target: { eid: 'body', tag: 'body', elementType: 'scroll', rect: { x: 0, y: 0, left: 0, top: 0, width: 1280, height: 800 } },
        detail: { scrollY: 2000, maxScrollY: 2000, atBottom: true },
        timestamp: Date.now(),
      },
      events: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );

  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    {
      callId: captures[1].callId,
      imageDataUrl: 'data:image/jpeg;base64,LIM2',
      url: 'https://listings.example/p/44',
      title: 'Listing 44',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  assert.equal(llmInfers.length, 3);
  assert.ok(llmInfers[2].prompt?.includes('"atBottom": true'));
  assert.ok(llmInfers[2].prompt?.includes('"scrollY": 2000'));
  assert.ok(llmInfers[2].prompt?.includes('"maxScrollY": 2000'));

  // Attempt 2 === maxAttempts (2): even if nextActions were returned, Brain MUST NOT commit attempt 3
  emitSignal(
    brain,
    LlmSignalType.RESPONSE,
    {
      text: JSON.stringify({
        targetDescription: 'Bottom of page reached',
        visualContext: 'Final de la página alcanzado sin bloque de comentarios.',
        goalStatus: 'blocked',
        nextActions: [{ tool: 'page.scroll', argsJson: JSON.stringify({ direction: 'down' }) }],
        elements: [],
      }),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(commits.length, 2);
  assert.equal(completed.length, 1);
  assert.equal(completed[0].purpose, BRAIN_VISUAL_EVENT_PURPOSE);
  assert.equal(completed[0].result.goalStatus, 'blocked');

  brain.denervate();
});

test('OffscreenAssistantUca syncCatalog projects taskAim, taskLimits, and context into OffscreenBrainUca and preserves BrainBody state on updates and clears', () => {
  const assistant = new OffscreenAssistantUca();
  assistant.innervate();

  const brain = assistant.registry.get('offscreen-assistant:offscreen-brain') as OffscreenBrainUca | undefined;
  assert.ok(brain, 'OffscreenBrainUca should be registered in OffscreenAssistantUca catalog');

  // Populate BrainBody runtime fields that must survive parent syncCatalog() updates
  emitSignal(
    brain,
    ToolDispatcherSignalType.TOOLS_UPDATED,
    {
      domainTools: { navigation: [{ name: 'search' }] },
      toolsByName: {
        search: {
          name: 'search',
          description: 'Search web',
          inputSchema: { type: 'object', properties: { query: { type: 'string' } } },
          domain: 'navigation',
        },
      },
      timestamp: Date.now(),
    },
    'offscreen-assistant:offscreen-brain:offscreen-tool-dispatcher',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.SESSION_UPDATED,
    {
      session: {
        currentWindowId: 7,
        currentTabId: 77,
        currentUrl: 'https://listings.example/preserve',
        currentTitle: 'Preserve Me',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-assistant:offscreen-brain:offscreen-tool-dispatcher',
  );
  emitSignal(
    brain,
    LlmSignalType.STATUS,
    { status: 'ready' },
    'offscreen-assistant:offscreen-brain:offscreen-llm',
  );
  (brain as unknown as { updateDisposition: (patch: Record<string, unknown>) => void }).updateDisposition({
    ready: true,
  });

  assert.equal(brain.body?.ready, true);
  assert.equal(brain.body?.llmSessionReady, true);
  assert.ok(brain.body?.toolsByName?.search);
  assert.equal(brain.body?.navigationSession?.currentTabId, 77);

  // Trigger prefrontal.aim-updated on OffscreenAssistantUca (limits nested on activeTaskAim)
  const updatedAt = Date.now();
  emitSignal(
    assistant,
    PrefrontalSignalType.AIM_UPDATED,
    {
      aim: {
        description: 'Encontrar planos de la vivienda',
        context: 'El usuario está viendo el carrusel de fotos',
        limits: {
          maxAttempts: 5,
          ttlMs: 40_000,
        },
        updatedAt,
      },
      timestamp: updatedAt,
    },
    'offscreen-assistant:offscreen-prefrontal',
  );

  assert.equal(brain.body?.taskAim?.description, 'Encontrar planos de la vivienda');
  assert.equal(brain.body?.taskAim?.context, 'El usuario está viendo el carrusel de fotos');
  assert.equal(brain.body?.taskAim?.updatedAt, updatedAt);
  assert.deepEqual(brain.body?.taskLimits, {
    maxAttempts: 5,
    ttlMs: 40_000,
  });
  assert.ok(typeof brain.body?.context === 'string' && brain.body.context.length > 0);
  // Existing BrainBody fields must be preserved across syncCatalog()
  assert.equal(brain.body?.ready, true);
  assert.equal(brain.body?.llmSessionReady, true);
  assert.ok(brain.body?.toolsByName?.search);
  assert.equal(brain.body?.navigationSession?.currentTabId, 77);

  // Clear aim via prefrontal.aim-updated { aim: null } and confirm clean reset + preservation
  emitSignal(
    assistant,
    PrefrontalSignalType.AIM_UPDATED,
    {
      aim: null,
      timestamp: Date.now(),
    },
    'offscreen-assistant:offscreen-prefrontal',
  );

  assert.equal(brain.body?.taskAim, null);
  assert.equal(brain.body?.taskLimits, null);
  assert.equal(brain.body?.ready, true);
  assert.equal(brain.body?.llmSessionReady, true);
  assert.ok(brain.body?.toolsByName?.search);
  assert.equal(brain.body?.navigationSession?.currentTabId, 77);

  assistant.denervate();
});

test('OffscreenBrainUca drives capture-visible via @onDispositionPresent(activeVisualFrame) without pendingToolCommand or duplicate capture, and skips capture on non-HTTP', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const captures: Array<{ callId: string }> = [];
  const llmInfers: Array<{ prompt?: string; imageDataUrl?: string }> = [];
  listenSignal<{ callId: string }>(brain, ToolDispatcherSignalType.CAPTURE_VISIBLE, (v) => captures.push(v));
  listenSignal<{ prompt?: string; imageDataUrl?: string }>(brain, LlmSignalType.INFER, (v) => llmInfers.push(v));

  emitSignal(brain, BrainSignalType.SET_SYNC, {
    pendingAssistantInference: false,
    reason: 'pip-opened',
  });

  // 1) Open HTTP tab: FRAME_READY sets activeVisualFrame -> @onDispositionPresent emits capture-visible with pendingToolCommand === null
  emitSignal(
    brain,
    ToolDispatcherSignalType.SESSION_UPDATED,
    {
      session: {
        currentWindowId: 1,
        currentTabId: 88,
        currentUrl: 'https://listings.example/p/88',
        currentTitle: 'Listing 88',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const httpEvent = {
    eventId: 'evt_avf_http_1',
    eventType: 'click',
    actionHash: 'user_avf_http_1',
    origin: 'user',
    tabId: 88,
    url: 'https://listings.example/p/88',
    title: 'Listing 88',
    viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
    target: {
      eid: 'btn_1',
      tag: 'button',
      elementType: 'button',
      rect: { x: 100, y: 100, left: 50, top: 80, width: 100, height: 40 },
    },
    timestamp: Date.now(),
  };

  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_avf_http_1',
      actionHash: 'user_avf_http_1',
      origin: 'user',
      frameIndex: 1,
      maxFrames: 1,
      tabId: 88,
      url: 'https://listings.example/p/88',
      title: 'Listing 88',
      viewport: httpEvent.viewport,
      primaryEvent: httpEvent,
      events: [httpEvent],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );

  assert.equal(captures.length, 1);
  assert.equal(captures[0].callId, 'frame_avf_http_1');
  assert.equal(brain.body?.pendingToolCommand, null);

  // Receiving VISUAL_CAPTURED transitions llmMode -> 'visual_event' and MUST NOT emit a second capture-visible
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    {
      callId: 'frame_avf_http_1',
      imageDataUrl: 'data:image/jpeg;base64,AVF1',
      url: 'https://listings.example/p/88',
      title: 'Listing 88',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  assert.equal(captures.length, 1);
  assert.equal(llmInfers.length, 1);
  assert.equal(llmInfers[0].imageDataUrl, 'data:image/jpeg;base64,AVF1');

  // Complete the visual inference so Brain returns to idle
  emitSignal(
    brain,
    LlmSignalType.RESPONSE,
    {
      text: JSON.stringify({
        targetDescription: 'Clicked button',
        visualContext: 'Botón pulsado.',
        goalStatus: 'none',
        nextActions: [],
        elements: [],
      }),
    },
    'offscreen-brain:offscreen-llm',
  );

  // 2) Non-HTTP page (!hasOpenHttpPage()): FRAME_READY triggers direct llm.infer with ZERO capture-visible
  emitSignal(
    brain,
    ToolDispatcherSignalType.SESSION_UPDATED,
    {
      session: {
        currentWindowId: null,
        currentTabId: null,
        currentUrl: null,
        currentTitle: null,
        isCurrentTabVisible: false,
        openTabs: [],
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const nonHttpEvent = {
    eventId: 'evt_avf_nonhttp_1',
    eventType: 'storage',
    actionHash: 'user_avf_nonhttp_1',
    origin: 'user',
    tabId: 0,
    url: '',
    title: 'requirements',
    viewport: { width: 0, height: 0, scrollX: 0, scrollY: 0 },
    target: {
      eid: 'user-data:requirements',
      tag: 'storage',
      elementType: 'user-data',
      rect: { x: 0, y: 0, left: 0, top: 0, width: 0, height: 0 },
    },
    timestamp: Date.now(),
  };

  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_avf_nonhttp_1',
      actionHash: 'user_avf_nonhttp_1',
      origin: 'user',
      frameIndex: 1,
      maxFrames: 1,
      tabId: 0,
      url: '',
      title: 'requirements',
      viewport: nonHttpEvent.viewport,
      primaryEvent: nonHttpEvent,
      events: [nonHttpEvent],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );

  assert.equal(captures.length, 1);
  assert.equal(llmInfers.length, 2);
  assert.equal('imageDataUrl' in llmInfers[1], false);

  brain.denervate();
});

test('OffscreenBrainUca orders FrameWindow.REGISTER_ACTION before TaskPlanner.COMMIT via @onDispositionPresent(activeGoal) and skips re-arm when frame is in flight', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const orderedSignals: string[] = [];
  const registerActions: Array<{ actionHash: string; tabId?: number }> = [];
  listenSignal<{ actionHash: string; tabId?: number }>(brain, FrameWindowSignalType.REGISTER_ACTION, (v) => {
    orderedSignals.push(FrameWindowSignalType.REGISTER_ACTION);
    registerActions.push(v);
  });
  listenSignal(brain, TaskPlannerSignalType.COMMIT, () => {
    orderedSignals.push(TaskPlannerSignalType.COMMIT);
  });

  emitSignal(
    brain,
    ToolDispatcherSignalType.TOOLS_UPDATED,
    {
      domainTools: {},
      toolsByName: {
        'page.click_at': {
          name: 'page.click_at',
          description: 'Click coordinate',
          inputSchema: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' } } },
          domain: 'interaction-page',
          executor: 'interaction-page',
          resource: 'page',
          readOnly: false,
        },
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  emitSignal(
    brain,
    ToolDispatcherSignalType.SESSION_UPDATED,
    {
      session: {
        currentWindowId: 1,
        currentTabId: 55,
        currentUrl: 'https://listings.example/p/55',
        currentTitle: 'Listing 55',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  // Case A: Commit + TaskPlanner.COMPLETED with NO frame in flight -> REGISTER_ACTION before COMMIT, then re-arm on COMPLETED
  const hashA = 'ah_goal_order_A';
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_order_A',
    language: 'es',
    userMessage: 'Pulsa el botón',
    actionHash: hashA,
    actionHashExpiresAt: Date.now() + 30_000,
    timestamp: Date.now(),
  });
  emitSignal(
    brain,
    LlmSignalType.RESPONSE,
    { text: JSON.stringify({ actions: [{ tool: 'page.click_at', args: { x: 200, y: 300 } }] }) },
    'offscreen-brain:offscreen-llm',
  );

  assert.deepEqual(orderedSignals, [FrameWindowSignalType.REGISTER_ACTION, TaskPlannerSignalType.COMMIT]);
  assert.equal(registerActions[0].actionHash, hashA);
  assert.equal(registerActions[0].tabId, 55);
  assert.equal(brain.body?.pendingFrameWindowCommand, null);

  emitSignal(
    brain,
    TaskPlannerSignalType.COMPLETED,
    {
      taskId: 'turn_order_A',
      goal: 'Pulsa el botón',
      status: 'completed',
      results: [{ stepId: 's1', action: 'page.click_at', ok: true, summary: 'Clicked', hasPresentableOutput: false }],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-task-planner',
  );

  assert.equal(registerActions.length, 2);
  assert.equal(registerActions[1].actionHash, hashA);
  assert.equal(brain.body?.activeGoal?.awaitingValidation, true);

  // Reset to idle cleanly
  emitSignal(brain, BrainSignalType.CANCEL, { reason: 'reset_for_case_b' });

  // Case B: Commit + FRAME_READY in flight BEFORE TaskPlanner.COMPLETED -> skips re-arm on COMPLETED
  const countBeforeB = registerActions.length;
  const hashB = 'ah_goal_order_B';
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_order_B',
    language: 'es',
    userMessage: 'Pulsa el botón otra vez',
    actionHash: hashB,
    actionHashExpiresAt: Date.now() + 30_000,
    timestamp: Date.now(),
  });
  emitSignal(
    brain,
    LlmSignalType.RESPONSE,
    { text: JSON.stringify({ actions: [{ tool: 'page.click_at', args: { x: 210, y: 310 } }] }) },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(registerActions.length, countBeforeB + 1);

  const inFlightEvt = {
    eventId: 'evt_inflight_b',
    eventType: 'click',
    actionHash: hashB,
    origin: 'assisted',
    tabId: 55,
    url: 'https://listings.example/p/55',
    title: 'Listing 55',
    viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
    target: {
      eid: 'btn_b',
      tag: 'button',
      elementType: 'button',
      rect: { x: 210, y: 310, left: 190, top: 295, width: 80, height: 32 },
    },
    timestamp: Date.now(),
  };

  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_inflight_b',
      actionHash: hashB,
      origin: 'assisted',
      frameIndex: 1,
      maxFrames: 2,
      tabId: 55,
      url: 'https://listings.example/p/55',
      title: 'Listing 55',
      viewport: inFlightEvt.viewport,
      primaryEvent: inFlightEvt,
      events: [inFlightEvt],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  assert.ok(brain.body?.activeVisualFrame);

  emitSignal(
    brain,
    TaskPlannerSignalType.COMPLETED,
    {
      taskId: 'turn_order_B',
      goal: 'Pulsa el botón otra vez',
      status: 'completed',
      results: [{ stepId: 's2', action: 'page.click_at', ok: true, summary: 'Clicked', hasPresentableOutput: false }],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-task-planner',
  );

  // Must NOT re-arm REGISTER_ACTION while activeVisualFrame is in flight
  assert.equal(registerActions.length, countBeforeB + 1);
  assert.equal(brain.body?.activeGoal?.awaitingValidation, true);

  brain.denervate();
});

test('OffscreenBrainUca clears all transient pending slots across sibling handlers to prevent isValueEqual suppression and command resurrection', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const getSessions: Array<{ requestId?: string }> = [];
  const syncUpdated: unknown[] = [];
  const sessionUpdated: unknown[] = [];
  listenSignal<{ requestId?: string }>(brain, ToolDispatcherSignalType.GET_SESSION, (v) => getSessions.push(v));
  listenSignal(brain, BrainSignalType.SYNC_UPDATED, (v) => syncUpdated.push(v));
  listenSignal(brain, BrainSignalType.SESSION_UPDATED, (v) => sessionUpdated.push(v));

  // Identical payload brain.get-session -> session-updated -> brain.get-session must emit GET_SESSION twice
  emitSignal(brain, BrainSignalType.GET_SESSION, { requestId: 'req_same' });
  assert.equal(getSessions.length, 1);
  assert.equal(brain.body?.pendingToolCommand, null);

  emitSignal(
    brain,
    ToolDispatcherSignalType.SESSION_UPDATED,
    {
      session: {
        currentWindowId: 1,
        currentTabId: 99,
        currentUrl: 'https://listings.example/p/99',
        currentTitle: 'Listing 99',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  assert.ok(sessionUpdated.length >= 1);
  assert.equal(brain.body?.pendingToolCommand, null);

  emitSignal(brain, BrainSignalType.GET_SESSION, { requestId: 'req_same' });
  assert.equal(getSessions.length, 2);

  // Unrelated sibling handlers (brain.set-sync, brain.memory-synced) must clear pending slots and never resurrect prior commands/results
  const sessionCountBeforeSync = sessionUpdated.length;
  emitSignal(brain, BrainSignalType.SET_SYNC, {
    pendingAssistantInference: false,
    reason: 'pip-opened',
  });
  assert.equal(syncUpdated.length, 1);
  assert.equal(getSessions.length, 2);
  assert.equal(sessionUpdated.length, sessionCountBeforeSync);
  assert.equal(brain.body?.pendingToolCommand, null);
  assert.equal(brain.body?.pendingSessionUpdatedResult, null);

  emitSignal(brain, BrainSignalType.MEMORY_SYNCED, {
    tier2Formatted: 'User prefers central neighborhoods.',
    timestamp: Date.now(),
  });
  assert.equal(syncUpdated.length, 1);
  assert.equal(getSessions.length, 2);
  assert.equal(sessionUpdated.length, sessionCountBeforeSync);
  assert.equal(brain.body?.pendingSyncUpdatedResult, null);

  brain.denervate();
});

test('OffscreenBrainUca silently drains stale pre-navigation frame without brain.failed when newer queuedVisualFrame matches activeGoal', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const captures: Array<{ callId: string }> = [];
  const failedEvents: Array<{ operation?: string; message?: string }> = [];
  const completed: Array<{ purpose: string; result: Record<string, unknown> }> = [];

  listenSignal<{ callId: string }>(brain, ToolDispatcherSignalType.CAPTURE_VISIBLE, (v) => captures.push(v));
  listenSignal<(typeof failedEvents)[number]>(brain, BrainSignalType.FAILED, (v) => failedEvents.push(v));
  listenSignal<(typeof completed)[number]>(brain, BrainSignalType.COMPLETED, (v) => completed.push(v));

  emitSignal(
    brain,
    ToolDispatcherSignalType.TOOLS_UPDATED,
    {
      domainTools: {},
      toolsByName: {
        'page.click_at': {
          name: 'page.click_at',
          description: 'Click element on page',
          inputSchema: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' } } },
          domain: 'interaction-page',
          executor: 'interaction-page',
          resource: 'page',
          readOnly: false,
        },
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const t1 = Date.now() - 2_000;
  const preUrl = 'https://listings.example/search';
  const postUrl = 'https://listings.example/p/777';

  emitSignal(
    brain,
    ToolDispatcherSignalType.SESSION_UPDATED,
    {
      session: {
        currentWindowId: 1,
        currentTabId: 66,
        currentUrl: preUrl,
        currentTitle: 'Search Results',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: t1,
      },
      timestamp: t1,
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const hash = 'ah_nav_stale_race_1';
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_nav_stale_1',
    language: 'es',
    userMessage: 'Abre el primer piso de la lista',
    actionHash: hash,
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: t1,
  });
  emitSignal(
    brain,
    LlmSignalType.RESPONSE,
    { text: JSON.stringify({ actions: [{ tool: 'page.click_at', args: { x: 300, y: 400 } }] }) },
    'offscreen-brain:offscreen-llm',
  );
  emitSignal(
    brain,
    TaskPlannerSignalType.COMPLETED,
    {
      taskId: 'turn_nav_stale_1',
      goal: 'Abre el primer piso de la lista',
      status: 'completed',
      results: [{ stepId: 's1', action: 'page.click_at', ok: true, summary: 'Clicked link', hasPresentableOutput: false }],
      timestamp: t1 + 100,
    },
    'offscreen-brain:offscreen-task-planner',
  );

  // Pre-navigation frame arrives and enters visual_event LLM inference
  const preEvent = {
    eventId: 'evt_pre_nav_1',
    eventType: 'click',
    actionHash: hash,
    origin: 'assisted',
    tabId: 66,
    url: preUrl,
    title: 'Search Results',
    viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
    target: {
      eid: 'link_1',
      tag: 'a',
      elementType: 'link',
      rect: { x: 300, y: 400, left: 200, top: 380, width: 200, height: 40 },
    },
    timestamp: t1 + 200,
  };
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_pre_nav_1',
      actionHash: hash,
      origin: 'assisted',
      frameIndex: 1,
      maxFrames: 2,
      tabId: 66,
      url: preUrl,
      title: 'Search Results',
      viewport: preEvent.viewport,
      primaryEvent: preEvent,
      events: [preEvent],
      timestamp: t1 + 200,
    },
    'offscreen-brain:offscreen-frame-window',
  );
  assert.equal(captures.length, 1);
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    {
      callId: 'frame_pre_nav_1',
      imageDataUrl: 'data:image/jpeg;base64,PRENAV',
      url: preUrl,
      title: 'Search Results',
      timestamp: t1 + 250,
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  // Navigation completes while pre-navigation LLM analysis is in flight, and newer frame queues for same activeGoal
  const tNav = t1 + 500;
  emitSignal(
    brain,
    ToolDispatcherSignalType.PAGE_CHANGED,
    {
      tabId: 66,
      windowId: 1,
      url: postUrl,
      title: 'Listing 777',
      source: 'assisted',
      summary: 'Loaded Listing 777.',
      session: {
        currentWindowId: 1,
        currentTabId: 66,
        currentUrl: postUrl,
        currentTitle: 'Listing 777',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: tNav,
      },
      timestamp: tNav,
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const tPost = tNav + 200;
  const postEvent = {
    eventId: 'evt_post_nav_1',
    eventType: 'load',
    actionHash: hash,
    origin: 'assisted',
    tabId: 66,
    url: postUrl,
    title: 'Listing 777',
    viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
    target: {
      eid: 'document',
      tag: 'document',
      elementType: 'load',
      rect: { x: 0, y: 0, left: 0, top: 0, width: 1280, height: 800 },
    },
    timestamp: tPost,
  };
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_post_nav_1',
      actionHash: hash,
      origin: 'assisted',
      frameIndex: 1,
      maxFrames: 1,
      tabId: 66,
      url: postUrl,
      title: 'Listing 777',
      viewport: postEvent.viewport,
      primaryEvent: postEvent,
      events: [postEvent],
      timestamp: tPost,
    },
    'offscreen-brain:offscreen-frame-window',
  );
  assert.equal(brain.body?.queuedVisualFrame?.frameId, 'frame_post_nav_1');

  // Pre-navigation LLM finishes after navigation: stale frame drains into post-nav frame with ZERO brain.failed
  emitSignal(
    brain,
    LlmSignalType.RESPONSE,
    {
      text: JSON.stringify({
        targetDescription: 'Search result link',
        visualContext: 'Clic en el primer piso.',
        goalStatus: 'in_progress',
        nextActions: [],
        elements: [],
      }),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(failedEvents.length, 0);
  assert.equal(completed.length, 0);
  assert.equal(brain.body?.activeGoal?.actionHash, hash);
  assert.equal(brain.body?.taskPhase, 'validating');
  assert.equal(brain.body?.activeVisualFrame?.frameId, 'frame_post_nav_1');
  assert.equal(captures.length, 2);
  assert.equal(captures[1].callId, 'frame_post_nav_1');

  // Capture + validation of post-navigation frame completes to goalStatus: 'achieved'
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    {
      callId: 'frame_post_nav_1',
      imageDataUrl: 'data:image/jpeg;base64,POSTNAV',
      url: postUrl,
      title: 'Listing 777',
      timestamp: tPost + 50,
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  emitSignal(
    brain,
    LlmSignalType.RESPONSE,
    {
      text: JSON.stringify({
        targetDescription: 'Listing 777 detail page loaded',
        visualContext: 'Ya se muestra la ficha completa del piso 777.',
        goalStatus: 'achieved',
        nextActions: [],
        elements: [],
      }),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(failedEvents.length, 0);
  assert.equal(completed.length, 1);
  assert.equal(completed[0].purpose, BRAIN_VISUAL_EVENT_PURPOSE);
  assert.equal(completed[0].result.goalStatus, 'achieved');
  assert.equal(completed[0].result.url, postUrl);

  brain.denervate();
});
