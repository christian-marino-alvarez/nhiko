import assert from 'node:assert/strict';
import test from 'node:test';
import { z } from 'zod';
import { SignalType as LlmSignalType } from '@nhiko/uca-llm/constants';
import { SignalType as FrameWindowSignalType } from '@nhiko/capability-frame-window/constants';
import { SignalType as TaskPlannerSignalType } from '@nhiko/capability-task-planner/constants';
import { SignalType as ToolDispatcherSignalType } from '@nhiko/uca-tool-dispatcher/constants';
import { fillAtPayloadSchema } from '../../../capabilities/interaction-page/src/schema.mjs';
import { userDataDeleteInputSchema } from '../../user-data/src/schema.mjs';
import { BRAIN_VISUAL_EVENT_PURPOSE, SignalType as BrainSignalType } from '../src/constants.mjs';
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

  // Retry commit occurs automatically under derived actionHash, still no premature brain.completed
  assert.equal(commits.length, 2);
  assert.equal(registerActions[1].actionHash, `${rootHash}:try_2`);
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
