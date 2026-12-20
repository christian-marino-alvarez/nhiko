import assert from 'node:assert/strict';
import test from 'node:test';
import { z } from 'zod';
import { LlmIntent, LlmRoutingPolicy, SignalType as LlmSignalType } from '@nhiko/uca-llm/constants';
import { SignalType as FrameWindowSignalType } from '@nhiko/capability-frame-window/constants';
import { SignalType as ThalamusSignalType } from '@nhiko/uca-thalamus/constants';
import { CINGULATE_ANALYST_SYSTEM_PROMPT } from '@nhiko/uca-cingulate/prompts';
import { SignalType as StorageSignalType } from '@nhiko/capability-storage/constants';
import { SignalType as ToolDispatcherSignalType } from '@nhiko/uca-tool-dispatcher/constants';
import { fillAtPayloadSchema } from '../../../capabilities/interaction-page/src/schema.mjs';
import { OffscreenAssistantUca } from '../../assistant/src/engine/offscreen.mjs';
import { userDataDeleteInputSchema } from '../../user-data/src/schema.mjs';
import {
  BRAIN_MAX_GOAL_ATTEMPTS,
  BRAIN_MAX_PAGE_KNOWLEDGE_SUMMARY_CHARS,
  BRAIN_MAX_PROGRESS_SUMMARY_CHARS,
  BRAIN_MAX_TRACE_SUMMARY_CHARS,
  BRAIN_MAX_VISUAL_LEARNED_MEMORIES_CHARS,
  BRAIN_VISUAL_EVENT_PURPOSE,
  MAX_BRAIN_RECENT_DIALOGS,
  SignalType as BrainSignalType,
} from '../src/constants.mjs';
import {
  BRAIN_PLAN_RULES,
  BRAIN_VISUAL_EVENT_RULES,
} from '../src/prompts.mjs';
import { OffscreenBrainUca } from '../src/engine/offscreen.mjs';
import {
  brainActiveGoalSchema,
  brainVisualEventResponseSchema,
} from '../src/schema.mjs';
import type {
  BrainActionProgressResult,
  BrainAimTraceEvent,
  BrainConfirmationRequired,
  BrainConfirmationResolved,
  BrainPageKnowledgeEvent,
} from '../src/types.mjs';

function emitSignal(
  uca: { target?: EventTarget; registry?: Map<string, { updateDisposition?: (p: Record<string, unknown>) => void }> },
  property: string,
  value: unknown,
  source = 'test',
): void {
  if (property === ToolDispatcherSignalType.TOOLS_UPDATED) {
    const toolsByName = (value as { toolsByName?: Record<string, unknown> } | undefined)?.toolsByName;
    const dispatcher = uca.registry?.get(source);
    if (dispatcher?.updateDisposition && toolsByName) {
      dispatcher.updateDisposition({ toolsByName });
    }
  }
  if (
    property === ToolDispatcherSignalType.SESSION_UPDATED ||
    property === ToolDispatcherSignalType.PAGE_CHANGED
  ) {
    const session = (value as { session?: unknown } | undefined)?.session;
    const dispatcher = uca.registry?.get(source);
    if (dispatcher?.updateDisposition && session) {
      dispatcher.updateDisposition({ navigationSession: session });
    }
  }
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

function settlePrePlanCapture(
  brain: OffscreenBrainUca,
  imageDataUrl = 'data:image/jpeg;base64,PREPLAN',
): string | null {
  const callId = brain.body?.activePrePlanCaptureCallId ?? null;
  if (callId) {
    emitSignal(
      brain,
      ToolDispatcherSignalType.VISUAL_CAPTURED,
      {
        callId,
        imageDataUrl,
        url: brain.body?.navigationSession?.currentUrl ?? '',
        title: brain.body?.navigationSession?.currentTitle ?? '',
        timestamp: Date.now(),
      },
      'offscreen-brain:offscreen-tool-dispatcher',
    );
  }
  return callId;
}

function emitPlanStream(
  brain: OffscreenBrainUca,
  actions: Array<{ tool: string; args?: Record<string, unknown>; aim?: string }>,
): void {
  const formatted = actions.map((item, index) => ({
    key: 'actions',
    index,
    item: {
      tool: item.tool,
      argsJson: JSON.stringify(item.args ?? {}),
      ...(item.aim ? { aim: item.aim } : {}),
    },
    timestamp: Date.now(),
  }));
  for (const chunk of formatted) {
    emitSignal(brain, LlmSignalType.ITEM, chunk, 'offscreen-brain:offscreen-llm');
  }
  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
      actions: formatted.map((chunk) => chunk.item),
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );
}

function seedGrantedSitePermissions(brain: OffscreenBrainUca, origins: string[]): void {
  const dispatcher = brain.registry?.get('offscreen-brain:offscreen-tool-dispatcher') as
    | { target?: EventTarget }
    | undefined;
  if (!dispatcher) {
    throw new Error('Expected cataloged offscreen-tool-dispatcher child on brain.');
  }
  const grantedAt = Date.now();
  const permissions: Record<string, Record<string, { granted: boolean; grantedAt: number }>> = {};
  for (const origin of origins) {
    permissions[origin] = {
      site_access: { granted: true, grantedAt },
      page_interaction: { granted: true, grantedAt },
      filters: { granted: true, grantedAt },
      form_fill: { granted: true, grantedAt },
    };
  }
  emitSignal(
    dispatcher,
    StorageSignalType.GOT,
    {
      key: 'nhiko:site-permissions',
      value: permissions,
      timestamp: grantedAt,
    },
    'offscreen-brain:offscreen-tool-dispatcher:offscreenstorage',
  );
}

test('OffscreenBrainUca validates one-shot actionHash and never leaks it into LLM prompt', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const capturedLlmPrompts: string[] = [];
  let serializedToolsText = '';
  listenSignal<{ prompt?: string; systemInstruction?: string }>(brain, LlmSignalType.INFER, (val) => {
    if (val?.prompt) {
      capturedLlmPrompts.push(val.prompt);
    }
    if (val?.systemInstruction) {
      serializedToolsText = val.systemInstruction;
    }
  });
  listenSignal<{ prompt?: string; systemInstruction?: string }>(brain, LlmSignalType.STREAM, (val) => {
    if (val?.prompt) {
      capturedLlmPrompts.push(val.prompt);
    }
    if (val?.systemInstruction) {
      serializedToolsText = val.systemInstruction;
    }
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
  assert.equal(serializedToolsText.includes('"name":"search"'), true);
  assert.equal(serializedToolsText.includes('"name":"none"'), true);
  brain.denervate();
});

test('OffscreenBrainUca drops tool calls when actionHash is expired or missing', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  let dispatchedOrEnqueued = 0;
  listenSignal(brain, ToolDispatcherSignalType.ENQUEUE_TOOL, () => {
    dispatchedOrEnqueued += 1;
  });
  listenSignal(brain, ToolDispatcherSignalType.DISPATCH_TASK, () => {
    dispatchedOrEnqueued += 1;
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
  emitSignal(brain, BrainSignalType.RESUME, {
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
  emitPlanStream(brain, [{ tool: 'search', args: { query: 'pisos' } }]);

  assert.equal(dispatchedOrEnqueued, 0);
  brain.denervate();
});

test('OffscreenBrainUca forwards streamed actions to ToolDispatcher which derives requiresConfirmation declaratively from tool descriptors', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const enqueuedTools: Array<{
    taskId: string;
    goal: string;
    tool: string;
    args?: Record<string, unknown>;
  }> = [];
  const confirmationRequired: BrainConfirmationRequired[] = [];
  listenSignal<(typeof enqueuedTools)[number]>(brain, ToolDispatcherSignalType.ENQUEUE_TOOL, (val) => {
    enqueuedTools.push(val);
  });
  listenSignal<BrainConfirmationRequired>(brain, BrainSignalType.CONFIRMATION_REQUIRED, (val) => {
    confirmationRequired.push(val);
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
  emitPlanStream(brain, [
    { tool: 'delete_user_data', args: { collection: 'requirements' } },
    { tool: 'page.fill_at', args: { x: 400, y: 200, value: 'Madrid', submit: true } },
    { tool: 'page.fill_at', args: { x: 400, y: 200, value: 'Madrid', submit: false } },
    { tool: 'search', args: { query: 'pisos madrid' } },
  ]);

  assert.equal(enqueuedTools.length, 4);
  assert.equal(enqueuedTools[0].tool, 'delete_user_data');
  assert.equal(enqueuedTools[1].tool, 'page.fill_at');
  assert.equal(enqueuedTools[2].tool, 'page.fill_at');
  assert.equal(enqueuedTools[3].tool, 'search');
  assert.equal(confirmationRequired.length, 1);
  assert.equal(confirmationRequired[0].title, 'Borra mis datos y envía');
  assert.equal(confirmationRequired[0].summary, 'Borra mis datos y envía el formulario');
  assert.equal(brain.body?.taskPhase, 'awaiting_confirmation');
  emitSignal(brain, BrainSignalType.CANCEL, { reason: 'test-cleanup' });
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
  listenSignal<{ prompt?: string; imageDataUrl?: string }>(brain, LlmSignalType.STREAM, (val) => llmInfers.push(val));
  listenSignal<{ purpose: string; summary: string; isReadAnalysis?: boolean; result: Record<string, unknown> }>(
    brain,
    BrainSignalType.COMPLETED,
    (val) => completed.push(val),
  );
  listenSignal(brain, FrameWindowSignalType.INGEST, (val) => ingested.push(val));

  emitSignal(brain, BrainSignalType.RESUME, {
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
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Blue Apply filters button inside the search form',
        visualContext: 'Filtered apartment list showing 14 results in Madrid.',
        elements: [{ tag: 'a', text: 'Penthouse 320k', color: 'dark', x: 520, y: 420 }],
      timestamp: Date.now(),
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

  const enqueues: Array<{ taskId: string; actionHash?: string; tool: string; args?: Record<string, unknown> }> = [];
  const dispatches: Array<{ taskId: string; actionHash?: string; actions: Array<{ tool: string; args?: Record<string, unknown> }> }> = [];
  const registerActions: Array<{ actionHash: string; actionKey?: string }> = [];
  const captures: Array<{ callId: string }> = [];
  const llmInfers: Array<{ prompt?: string; imageDataUrl?: string }> = [];
  const completed: Array<{ purpose: string; summary: string; result: Record<string, unknown> }> = [];

  listenSignal<(typeof enqueues)[number]>(brain, ToolDispatcherSignalType.ENQUEUE_TOOL, (v) => enqueues.push(v));
  listenSignal<(typeof dispatches)[number]>(brain, ToolDispatcherSignalType.DISPATCH_TASK, (v) => dispatches.push(v));
  listenSignal<(typeof registerActions)[number]>(brain, FrameWindowSignalType.REGISTER_ACTION, (v) =>
    registerActions.push(v),
  );
  listenSignal<(typeof captures)[number]>(brain, ToolDispatcherSignalType.CAPTURE_VISIBLE, (v) => captures.push(v));
  listenSignal<(typeof llmInfers)[number]>(brain, LlmSignalType.INFER, (v) => llmInfers.push(v));
  listenSignal<(typeof llmInfers)[number]>(brain, LlmSignalType.STREAM, (v) => llmInfers.push(v));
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

  // Attempt 1 plan stream -> enqueue-tool + seal-task
  emitPlanStream(brain, [{ tool: 'page.scroll', args: { direction: 'down', amount: 450 } }]);
  assert.equal(enqueues.length, 1);
  assert.equal(registerActions[0].actionHash, rootHash);

  // ToolDispatcher completes scroll without presentable text -> enters validating without premature brain.completed
  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_center_1',
      goal: 'Centra las imágenes del piso en pantalla',
      status: 'completed',
      isPureNonVisualData: false,
      primaryDomain: 'interaction-page',
      results: [{ stepId: 's1', action: 'page.scroll', ok: true, summary: 'Scrolled down', hasPresentableOutput: false }],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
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
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Viewport scrolled partway down',
        visualContext: 'Gallery images sit near the bottom edge of the viewport.',
        goalStatus: 'in_progress',
        nextActions: [{ tool: 'page.scroll', argsJson: JSON.stringify({ direction: 'down', amount: 220 }) }],
        elements: [{ tag: 'img', x: 500, y: 810 }],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  // TaskCompleted re-arms FrameWindow for validation; retry dispatches under derived actionHash without premature brain.completed
  assert.equal(dispatches.length, 1);
  assert.equal(registerActions[1].actionHash, rootHash);
  assert.equal(registerActions[2].actionHash, `${rootHash}:try_2`);
  assert.equal(dispatches[0].actionHash, `${rootHash}:try_2`);
  assert.equal(dispatches[0].actions[0].args?.amount, 220);
  assert.equal(completed.length, 0);

  // Attempt 2 executes & validates -> achieved
  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_center_1_try_2',
      goal: 'Centra las imágenes del piso en pantalla',
      status: 'completed',
      isPureNonVisualData: false,
      primaryDomain: 'interaction-page',
      results: [{ stepId: 's2', action: 'page.scroll', ok: true, summary: 'Scrolled 220px', hasPresentableOutput: false }],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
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
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Centered property gallery',
        visualContext: 'Las imágenes del piso están ahora perfectamente centradas en pantalla.',
        goalStatus: 'achieved',
        nextActions: [],
        elements: [{ tag: 'img', x: 500, y: 500 }],
      timestamp: Date.now(),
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
  emitPlanStream(brain, [{ tool: 'page.scroll', args: { direction: 'down' } }]);
  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_empty_1',
      goal: 'Baja hasta ver el precio',
      status: 'completed',
      isPureNonVisualData: false,
      primaryDomain: 'interaction-page',
      results: [{ stepId: 's1', action: 'page.scroll', ok: true, summary: 'Scrolled', hasPresentableOutput: false }],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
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
  listenSignal<{ prompt?: string }>(brain, LlmSignalType.STREAM, (v) => {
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
  emitPlanStream(brain, [{ tool: 'page.scroll', args: { direction: 'down' } }]);
  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_pause_1',
      goal: 'Centra la galería de fotos',
      status: 'completed',
      isPureNonVisualData: false,
      primaryDomain: 'interaction-page',
      results: [{ stepId: 's1', action: 'page.scroll', ok: true, summary: 'Scrolled', hasPresentableOutput: false }],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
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
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Listing gallery',
        visualContext: 'Se ve la galería ligeramente arriba tras el último scroll.',
        goalStatus: 'in_progress',
        nextActions: [{ tool: 'page.scroll', argsJson: JSON.stringify({ direction: 'up', amount: 150 }) }],
        elements: [{ tag: 'img', x: 500, y: 260 }],
      timestamp: Date.now(),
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
  listenSignal<{ prompt?: string }>(brain, LlmSignalType.STREAM, (v) => {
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

  emitPlanStream(brain, [{ tool: 'focus_tab', args: { tabId: 42 } }]);

  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_open_tabs_1',
      goal: 'Vuelve a la pestaña de resultados',
      status: 'completed',
      isPureNonVisualData: false,
      primaryDomain: 'navigation',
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
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  assert.equal(failedEvents.length, 1);
  assert.equal(frameCancels.length, 1);
  assert.equal(frameCancels[0].reason, 'all_steps_failed');

  brain.denervate();
});

test('OffscreenBrainUca fast-paths pure user-data plan in 0-LLM on tool-dispatcher.task-completed and drops stray assisted storage events', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const registerActions: Array<{ actionHash: string; origin: string }> = [];
  const frameCancels: Array<{ actionHash?: string; reason?: string }> = [];
  const frameIngests: unknown[] = [];
  const captures: Array<{ callId: string }> = [];
  const llmInfers: Array<{ prompt?: string; imageDataUrl?: string; systemInstruction?: string }> = [];
  const completed: Array<{
    purpose: string;
    summary: string;
    isReadAnalysis?: boolean;
    result: Record<string, unknown>;
  }> = [];

  listenSignal<(typeof registerActions)[number]>(brain, FrameWindowSignalType.REGISTER_ACTION, (v) =>
    registerActions.push(v),
  );
  listenSignal<(typeof frameCancels)[number]>(brain, FrameWindowSignalType.CANCEL, (v) =>
    frameCancels.push(v),
  );
  listenSignal(brain, FrameWindowSignalType.INGEST, (v) => frameIngests.push(v));
  listenSignal<(typeof captures)[number]>(brain, ToolDispatcherSignalType.CAPTURE_VISIBLE, (v) =>
    captures.push(v),
  );
  listenSignal<(typeof llmInfers)[number]>(brain, LlmSignalType.INFER, (v) => llmInfers.push(v));
  listenSignal<(typeof llmInfers)[number]>(brain, LlmSignalType.STREAM, (v) => llmInfers.push(v));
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

  emitPlanStream(brain, [
    {
      tool: 'save_user_data',
      args: { collection: 'requirements', dataJson: JSON.stringify({ zones: ['Madrid'], maxPrice: 400000 }) },
    },
  ]);

  assert.equal(registerActions.length, 1);
  assert.equal(registerActions[0].actionHash, hash);
  assert.equal(registerActions[0].origin, 'assisted');

  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_ud_1',
      goal: 'Guarda que busco piso en Madrid hasta 400k',
      status: 'completed',
      isPureNonVisualData: true,
      primaryDomain: 'user-data',
      lastStepResult: {
        tool: 'save_user_data',
        args: { collection: 'requirements' },
        result: { ok: true, collection: 'requirements' },
        summary: 'Saved to requirements.',
        isReadAnalysis: false,
        isNavigationAction: false,
      },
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
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  // Completed immediately in 0-LLM without waiting for FrameWindow or invoking a 2nd LLM inference
  assert.equal(completed.length, 1);
  assert.equal(captures.length, 0);
  assert.equal(llmInfers.length, 1);
  assert.equal(completed[0].result.ok, true);
  assert.equal(completed[0].result.domain, 'user-data');
  assert.equal(completed[0].result.deterministicFastPath, true);
  assert.equal(completed[0].result.goalStatus, 'achieved');
  assert.equal(completed[0].result.attempts, 1);
  assert.equal(completed[0].result.rootActionHash, hash);
  assert.equal(completed[0].isReadAnalysis, false);
  assert.equal(completed[0].summary, 'Saved to requirements.');
  assert.equal(
    frameCancels.some((c) => c.actionHash === hash && c.reason === 'deterministic_completed'),
    true,
  );
  assert.equal(brain.body?.activeGoal, null);
  assert.equal(brain.body?.taskPhase, 'idle');

  // Stray late assisted storage event after fast-path completion MUST NOT ingest into FrameWindow or spawn a 2nd LLM call
  const strayStorageEvt = {
    eventId: 'evt_ud_saved_stray',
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
    ToolDispatcherSignalType.PAGE_EVENT,
    strayStorageEvt,
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  assert.equal(frameIngests.length, 0);
  assert.equal(llmInfers.length, 1);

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
  listenSignal<{ prompt?: string; imageDataUrl?: string }>(brain, LlmSignalType.STREAM, (v) =>
    llmInfers.push(v),
  );
  listenSignal<(typeof completed)[number]>(brain, BrainSignalType.COMPLETED, (v) =>
    completed.push(v),
  );
  listenSignal(brain, FrameWindowSignalType.INGEST, (v) => ingested.push(v));

  emitSignal(brain, BrainSignalType.RESUME, {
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
    LlmSignalType.FIELDS,
    {
        targetDescription: 'External update to requirements collection',
        visualContext: 'El usuario actualizó los requisitos directamente.',
        goalStatus: 'none',
        nextActions: [],
        elements: [],
      timestamp: Date.now(),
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

  emitSignal(brain, BrainSignalType.RESUME, {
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
  settlePrePlanCapture(brain);
  emitPlanStream(brain, [{ tool: 'open_tab', args: { url: 'https://listings.example/assisted' } }]);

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
  listenSignal<{ prompt?: string; imageDataUrl?: string }>(brain, LlmSignalType.STREAM, (v) => llmInfers.push(v));
  listenSignal<{ taskId: string }>(brain, ToolDispatcherSignalType.DISPATCH_TASK, (v) => commits.push(v));
  listenSignal<{ taskId: string }>(brain, ToolDispatcherSignalType.ENQUEUE_TOOL, (v) => commits.push(v));
  listenSignal<(typeof completed)[number]>(brain, BrainSignalType.COMPLETED, (v) => completed.push(v));

  emitSignal(brain, BrainSignalType.RESUME, {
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
  assert.ok(llmInfers[0].prompt?.includes('"scrollY":900'));
  assert.ok(llmInfers[0].prompt?.includes('"maxScrollY":1800'));
  assert.ok(llmInfers[0].prompt?.includes('"atBottom":false'));

  // Even if LLM emits non-empty nextActions on origin === 'user', Brain must NEVER commit retries
  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Manual scroll midpoint on listing page',
        visualContext: 'Todavía no aparece el bloque de eficiencia energética; scroll al 50%.',
        goalStatus: 'in_progress',
        nextActions: [{ tool: 'page.scroll', argsJson: JSON.stringify({ direction: 'down' }) }],
        elements: [],
      timestamp: Date.now(),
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
  assert.equal(BRAIN_MAX_GOAL_ATTEMPTS, 10);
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

  listenSignal<{ taskId: string }>(brain, ToolDispatcherSignalType.DISPATCH_TASK, (v) => commits.push(v));
  listenSignal<{ taskId: string }>(brain, ToolDispatcherSignalType.ENQUEUE_TOOL, (v) => commits.push(v));
  listenSignal<{ actionHash: string; origin: string }>(brain, FrameWindowSignalType.REGISTER_ACTION, (v) =>
    registerActions.push(v),
  );
  listenSignal<{ callId: string }>(brain, ToolDispatcherSignalType.CAPTURE_VISIBLE, (v) => captures.push(v));
  listenSignal<{ prompt?: string; imageDataUrl?: string }>(brain, LlmSignalType.INFER, (v) => llmInfers.push(v));
  listenSignal<{ prompt?: string; imageDataUrl?: string }>(brain, LlmSignalType.STREAM, (v) => llmInfers.push(v));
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
  settlePrePlanCapture(brain);

  assert.equal(llmInfers.length, 1);
  assert.ok(llmInfers[0].prompt?.includes('"maxAttempts":2'));
  assert.ok(llmInfers[0].prompt?.includes('Localizar bloque de comentarios'));

  emitPlanStream(brain, [{ tool: 'page.scroll', args: { direction: 'down' } }]);
  assert.equal(commits.length, 1);

  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_limits_1',
      goal: 'Localizar bloque de comentarios',
      status: 'completed',
      isPureNonVisualData: false,
      primaryDomain: 'interaction-page',
      results: [{ stepId: 's1', action: 'page.scroll', ok: true, summary: 'Scrolled down', hasPresentableOutput: false }],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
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
      callId: captures[captures.length - 1].callId,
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
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Mid-page scroll',
        visualContext: 'A mitad de página, todavía sin comentarios.',
        goalStatus: 'in_progress',
        nextActions: [{ tool: 'page.scroll', argsJson: JSON.stringify({ direction: 'down' }) }],
        elements: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(commits.length, 2);
  assert.equal(registerActions[registerActions.length - 1].actionHash, `${hash}:try_2`);

  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_limits_1_retry_2',
      goal: 'Localizar bloque de comentarios',
      status: 'completed',
      isPureNonVisualData: false,
      primaryDomain: 'interaction-page',
      results: [{ stepId: 's2', action: 'page.scroll', ok: true, summary: 'Scrolled to bottom', hasPresentableOutput: false }],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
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
      callId: captures[captures.length - 1].callId,
      imageDataUrl: 'data:image/jpeg;base64,LIM2',
      url: 'https://listings.example/p/44',
      title: 'Listing 44',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  assert.equal(llmInfers.length, 3);
  assert.ok(llmInfers[2].prompt?.includes('"atBottom":true'));
  assert.ok(llmInfers[2].prompt?.includes('"scrollY":2000'));
  assert.ok(llmInfers[2].prompt?.includes('"maxScrollY":2000'));

  // Attempt 2 === maxAttempts (2): even if nextActions were returned, Brain MUST NOT commit attempt 3
  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Bottom of page reached',
        visualContext: 'Final de la página alcanzado sin bloque de comentarios.',
        goalStatus: 'blocked',
        nextActions: [{ tool: 'page.scroll', argsJson: JSON.stringify({ direction: 'down' }) }],
        elements: [],
      timestamp: Date.now(),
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
  assert.ok(brain.body?.toolsByName?.search);
  assert.equal(brain.body?.navigationSession?.currentTabId, 77);

  // Trigger thalamus.aim-updated on OffscreenAssistantUca (limits nested on activeTaskAim)
  const updatedAt = Date.now();
  emitSignal(
    assistant,
    ThalamusSignalType.AIM_UPDATED,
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
    'offscreen-assistant:offscreen-thalamus',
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
  assert.ok(brain.body?.toolsByName?.search);
  assert.equal(brain.body?.navigationSession?.currentTabId, 77);

  // Clear aim via thalamus.aim-updated { aim: null } and confirm clean reset + preservation
  emitSignal(
    assistant,
    ThalamusSignalType.AIM_UPDATED,
    {
      aim: null,
      timestamp: Date.now(),
    },
    'offscreen-assistant:offscreen-thalamus',
  );

  assert.equal(brain.body?.taskAim, null);
  assert.equal(brain.body?.taskLimits, null);
  assert.equal(brain.body?.ready, true);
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
  listenSignal<{ prompt?: string; imageDataUrl?: string }>(brain, LlmSignalType.STREAM, (v) => llmInfers.push(v));

  emitSignal(brain, BrainSignalType.RESUME, {
    reason: 'pip-opened',
  });

  // 1) Open assisted HTTP tab: FRAME_READY sets activeVisualFrame -> @onDispositionPresent emits capture-visible with pendingToolCommand === null
  emitSignal(
    brain,
    ToolDispatcherSignalType.PAGE_CHANGED,
    {
      tabId: 88,
      windowId: 1,
      url: 'https://listings.example/p/88',
      title: 'Listing 88',
      source: 'assisted',
      summary: 'Loaded Listing 88.',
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
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Clicked button',
        visualContext: 'Botón pulsado.',
        goalStatus: 'none',
        nextActions: [],
        elements: [],
      timestamp: Date.now(),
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

test('OffscreenBrainUca orders FrameWindow.REGISTER_ACTION before ToolDispatcher.ENQUEUE_TOOL via @onDispositionPresent(activeGoal) and skips re-arm when frame is in flight', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();
  seedGrantedSitePermissions(brain, ['https://listings.example']);

  const orderedSignals: string[] = [];
  const registerActions: Array<{ actionHash: string; tabId?: number }> = [];
  listenSignal<{ actionHash: string; tabId?: number }>(brain, FrameWindowSignalType.REGISTER_ACTION, (v) => {
    orderedSignals.push(FrameWindowSignalType.REGISTER_ACTION);
    registerActions.push(v);
  });
  listenSignal(brain, ToolDispatcherSignalType.ENQUEUE_TOOL, () => {
    orderedSignals.push(ToolDispatcherSignalType.ENQUEUE_TOOL);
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
  settlePrePlanCapture(brain);
  emitPlanStream(brain, [{ tool: 'page.click_at', args: { x: 200, y: 300 } }]);

  assert.deepEqual(orderedSignals, [
    FrameWindowSignalType.REGISTER_ACTION,
    ToolDispatcherSignalType.ENQUEUE_TOOL,
  ]);
  assert.equal(registerActions[0].actionHash, hashA);
  assert.equal(registerActions[0].tabId, undefined);
  assert.equal(brain.body?.pendingFrameWindowCommand, null);

  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_order_A',
      goal: 'Pulsa el botón',
      status: 'completed',
      isPureNonVisualData: false,
      primaryDomain: 'interaction-page',
      results: [{ stepId: 's1', action: 'page.click_at', ok: true, summary: 'Clicked', hasPresentableOutput: false }],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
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
  settlePrePlanCapture(brain);
  emitPlanStream(brain, [{ tool: 'page.click_at', args: { x: 210, y: 310 } }]);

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
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_order_B',
      goal: 'Pulsa el botón otra vez',
      status: 'completed',
      isPureNonVisualData: false,
      primaryDomain: 'interaction-page',
      results: [{ stepId: 's2', action: 'page.click_at', ok: true, summary: 'Clicked', hasPresentableOutput: false }],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  // Must NOT re-arm REGISTER_ACTION while activeVisualFrame is in flight
  assert.equal(registerActions.length, countBeforeB + 1);
  assert.equal(brain.body?.activeGoal?.awaitingValidation, true);

  brain.denervate();
});

test('OffscreenBrainUca clears all transient pending slots across sibling handlers to prevent isValueEqual suppression and command resurrection', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const sessionUpdated: unknown[] = [];
  const pageChanged: unknown[] = [];
  listenSignal(brain, BrainSignalType.SESSION_UPDATED, (v) => sessionUpdated.push(v));
  listenSignal(brain, BrainSignalType.PAGE_CHANGED, (v) => pageChanged.push(v));

  const sessionSnapshot = {
    currentWindowId: 1,
    currentTabId: 99,
    currentUrl: 'https://listings.example/p/99',
    currentTitle: 'Listing 99',
    isCurrentTabVisible: true,
    openTabs: [],
    history: [],
    updatedAt: 1700000000000,
  };

  // Identical payload ToolDispatcherSignalType.SESSION_UPDATED cleared by sibling handler must emit SESSION_UPDATED twice (not suppressed by isValueEqual)
  emitSignal(
    brain,
    ToolDispatcherSignalType.SESSION_UPDATED,
    { session: sessionSnapshot, timestamp: 1700000000000 },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  assert.equal(sessionUpdated.length, 1);

  emitSignal(brain, BrainSignalType.RESUME, {
    reason: 'pip-opened',
  });
  assert.equal(sessionUpdated.length, 1);
  assert.equal(pageChanged.length, 0);
  assert.equal(brain.body?.isSuspended, false);
  assert.equal(brain.body?.pendingSessionUpdatedResult, null);
  assert.equal(brain.body?.pendingPageChangedResult, null);

  emitSignal(
    brain,
    ToolDispatcherSignalType.SESSION_UPDATED,
    { session: sessionSnapshot, timestamp: 1700000000000 },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  assert.equal(sessionUpdated.length, 2);

  // Unrelated sibling handler (brain.memory-synced) must clear pending slots and never resurrect prior results
  emitSignal(brain, BrainSignalType.MEMORY_SYNCED, {
    tier2Formatted: 'User prefers central neighborhoods.',
    timestamp: Date.now(),
  });
  assert.equal(sessionUpdated.length, 2);
  assert.equal(pageChanged.length, 0);
  assert.equal(brain.body?.pendingSessionUpdatedResult, null);
  assert.equal(brain.body?.pendingPageChangedResult, null);

  brain.denervate();
});

test('OffscreenBrainUca silently drains stale pre-navigation frame without brain.failed when newer queuedVisualFrame matches activeGoal', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();
  seedGrantedSitePermissions(brain, ['https://listings.example']);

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
  settlePrePlanCapture(brain);
  captures.length = 0;
  emitPlanStream(brain, [{ tool: 'page.click_at', args: { x: 300, y: 400 } }]);
  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_nav_stale_1',
      goal: 'Abre el primer piso de la lista',
      status: 'completed',
      isPureNonVisualData: false,
      primaryDomain: 'interaction-page',
      results: [{ stepId: 's1', action: 'page.click_at', ok: true, summary: 'Clicked link', hasPresentableOutput: false }],
      timestamp: t1 + 100,
    },
    'offscreen-brain:offscreen-tool-dispatcher',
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
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Search result link',
        visualContext: 'Clic en el primer piso.',
        goalStatus: 'in_progress',
        nextActions: [],
        elements: [],
      timestamp: Date.now(),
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
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Listing 777 detail page loaded',
        visualContext: 'Ya se muestra la ficha completa del piso 777.',
        goalStatus: 'achieved',
        nextActions: [],
        elements: [],
      timestamp: Date.now(),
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

test('OffscreenBrainUca immediately triggers refresh_* capture on postUrl with zero brain.failed when pre-navigation frame is superseded on same tab without queuedVisualFrame', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();
  seedGrantedSitePermissions(brain, ['https://listings.example']);

  const captures: Array<{ callId: string }> = [];
  const registerActions: Array<{ actionHash: string }> = [];
  const failedEvents: Array<{ operation?: string; message?: string }> = [];
  const completed: Array<{ purpose: string; result: Record<string, unknown> }> = [];

  listenSignal<{ callId: string }>(brain, ToolDispatcherSignalType.CAPTURE_VISIBLE, (v) => captures.push(v));
  listenSignal<{ actionHash: string }>(brain, FrameWindowSignalType.REGISTER_ACTION, (v) =>
    registerActions.push(v),
  );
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
  const postUrl = 'https://listings.example/p/888';

  emitSignal(
    brain,
    ToolDispatcherSignalType.SESSION_UPDATED,
    {
      session: {
        currentWindowId: 1,
        currentTabId: 77,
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

  const hash = 'ah_same_tab_await_1';
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_same_tab_1',
    language: 'es',
    userMessage: 'Abre el primer piso de la lista',
    actionHash: hash,
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: t1,
  });
  settlePrePlanCapture(brain);
  captures.length = 0;
  emitPlanStream(brain, [{ tool: 'page.click_at', args: { x: 300, y: 400 } }]);
  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_same_tab_1',
      goal: 'Abre el primer piso de la lista',
      status: 'completed',
      isPureNonVisualData: false,
      primaryDomain: 'interaction-page',
      results: [{ stepId: 's1', action: 'page.click_at', ok: true, summary: 'Clicked link', hasPresentableOutput: false }],
      timestamp: t1 + 100,
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const registerCountBeforeFrame = registerActions.length;
  const preEvent = {
    eventId: 'evt_same_tab_pre',
    eventType: 'click',
    actionHash: hash,
    origin: 'assisted',
    tabId: 77,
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
      frameId: 'frame_same_tab_pre',
      actionHash: hash,
      origin: 'assisted',
      frameIndex: 1,
      maxFrames: 2,
      tabId: 77,
      url: preUrl,
      title: 'Search Results',
      viewport: preEvent.viewport,
      primaryEvent: preEvent,
      events: [preEvent],
      timestamp: t1 + 200,
    },
    'offscreen-brain:offscreen-frame-window',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    {
      callId: 'frame_same_tab_pre',
      imageDataUrl: 'data:image/jpeg;base64,PREWAIT',
      url: preUrl,
      title: 'Search Results',
      timestamp: t1 + 250,
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  // Navigation completes on same tab WITHOUT a queuedVisualFrame ready yet
  const tNav = t1 + 500;
  emitSignal(
    brain,
    ToolDispatcherSignalType.PAGE_CHANGED,
    {
      tabId: 77,
      windowId: 1,
      url: postUrl,
      title: 'Listing 888',
      source: 'assisted',
      summary: 'Loaded Listing 888.',
      session: {
        currentWindowId: 1,
        currentTabId: 77,
        currentUrl: postUrl,
        currentTitle: 'Listing 888',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: tNav,
      },
      timestamp: tNav,
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  assert.equal(brain.body?.queuedVisualFrame ?? null, null);

  // Pre-navigation LLM finishes after navigation: immediately triggers refresh_* capture on postUrl with ZERO brain.failed and NO redundant REGISTER_ACTION
  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Search result link',
        visualContext: 'Clic en el enlace del piso.',
        goalStatus: 'in_progress',
        nextActions: [],
        elements: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(failedEvents.length, 0);
  assert.equal(completed.length, 0);
  assert.equal(brain.body?.activeGoal?.actionHash, hash);
  assert.equal(brain.body?.taskPhase, 'validating');
  assert.ok(brain.body?.activeVisualFrame?.frameId.startsWith(`refresh_${hash}_`));
  assert.equal(brain.body?.activeVisualFrame?.url, postUrl);
  assert.equal(brain.body?.llmMode, 'idle');
  assert.equal(registerActions.length, registerCountBeforeFrame);
  assert.equal(captures.length, 2);
  assert.ok(captures[1].callId.startsWith(`refresh_${hash}_`));

  const tPost = tNav + 400;
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    {
      callId: captures[1].callId,
      imageDataUrl: 'data:image/jpeg;base64,POST888',
      url: postUrl,
      title: 'Listing 888',
      timestamp: tPost + 50,
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Listing 888 loaded',
        visualContext: 'Ficha del piso 888 cargada correctamente.',
        goalStatus: 'achieved',
        nextActions: [],
        elements: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(failedEvents.length, 0);
  assert.equal(completed.length, 1);
  assert.equal(completed[0].result.goalStatus, 'achieved');
  assert.equal(completed[0].result.url, postUrl);

  brain.denervate();
});

test('OffscreenBrainUca re-validates live tab without false brain.failed when tab changes while activeGoal is alive, and emits brain.failed when activeGoal is expired', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();
  seedGrantedSitePermissions(brain, ['https://listings.example']);

  const captures: Array<{ callId: string }> = [];
  const failedEvents: Array<{ operation?: string; message?: string }> = [];
  listenSignal<{ callId: string }>(brain, ToolDispatcherSignalType.CAPTURE_VISIBLE, (v) => captures.push(v));
  listenSignal<(typeof failedEvents)[number]>(brain, BrainSignalType.FAILED, (v) => failedEvents.push(v));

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

  const t1 = Date.now() - 1_000;
  emitSignal(
    brain,
    ToolDispatcherSignalType.SESSION_UPDATED,
    {
      session: {
        currentWindowId: 1,
        currentTabId: 101,
        currentUrl: 'https://listings.example/p/101',
        currentTitle: 'Tab 101',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: t1,
      },
      timestamp: t1,
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const hash = 'ah_diff_tab_fail_1';
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_diff_tab_1',
    language: 'es',
    userMessage: 'Pulsa el botón de contacto',
    actionHash: hash,
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: t1,
  });
  settlePrePlanCapture(brain);
  captures.length = 0;
  emitPlanStream(brain, [{ tool: 'page.click_at', args: { x: 100, y: 120 } }]);
  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_diff_tab_1',
      goal: 'Pulsa el botón de contacto',
      status: 'completed',
      isPureNonVisualData: false,
      primaryDomain: 'interaction-page',
      results: [{ stepId: 's1', action: 'page.click_at', ok: true, summary: 'Clicked', hasPresentableOutput: false }],
      timestamp: t1 + 50,
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const evt = {
    eventId: 'evt_diff_tab',
    eventType: 'click',
    actionHash: hash,
    origin: 'assisted',
    tabId: 101,
    url: 'https://listings.example/p/101',
    title: 'Tab 101',
    viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
    target: { eid: 'btn', tag: 'button', elementType: 'button', rect: { x: 100, y: 120, left: 80, top: 100, width: 80, height: 40 } },
    timestamp: t1 + 100,
  };
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_diff_tab',
      actionHash: hash,
      origin: 'assisted',
      frameIndex: 1,
      maxFrames: 2,
      tabId: 101,
      url: 'https://listings.example/p/101',
      title: 'Tab 101',
      viewport: evt.viewport,
      primaryEvent: evt,
      events: [evt],
      timestamp: t1 + 100,
    },
    'offscreen-brain:offscreen-frame-window',
  );

  // Switch to a DIFFERENT tab (202 !== 101) while activeGoal is alive
  emitSignal(
    brain,
    ToolDispatcherSignalType.SESSION_UPDATED,
    {
      session: {
        currentWindowId: 1,
        currentTabId: 202,
        currentUrl: 'https://other.example/home',
        currentTitle: 'Other Tab 202',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    {
      callId: captures[0].callId,
      imageDataUrl: 'data:image/jpeg;base64,STALETAB',
      url: 'https://listings.example/p/101',
      title: 'Tab 101',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  assert.equal(failedEvents.length, 0);
  assert.equal(captures.length, 2);
  assert.ok(captures[1].callId.startsWith(`refresh_${hash}_`));
  assert.equal(brain.body?.activeGoal?.actionHash, hash);
  assert.equal(brain.body?.activeVisualFrame?.tabId, 202);

  // Now switch again AFTER activeGoal expires -> emits brain.failed
  const realDateNow = Date.now;
  try {
    const expiredNow = realDateNow() + 60_000;
    Date.now = () => expiredNow;
    emitSignal(
      brain,
      ToolDispatcherSignalType.SESSION_UPDATED,
      {
        session: {
          currentWindowId: 1,
          currentTabId: 303,
          currentUrl: 'https://third.example/home',
          currentTitle: 'Other Tab 303',
          isCurrentTabVisible: true,
          openTabs: [],
          history: [],
          updatedAt: expiredNow,
        },
        timestamp: expiredNow,
      },
      'offscreen-brain:offscreen-tool-dispatcher',
    );
    emitSignal(
      brain,
      ToolDispatcherSignalType.VISUAL_CAPTURED,
      {
        callId: captures[1].callId,
        imageDataUrl: 'data:image/jpeg;base64,EXPIREDTAB',
        url: 'https://other.example/home',
        title: 'Other Tab 202',
        timestamp: expiredNow,
      },
      'offscreen-brain:offscreen-tool-dispatcher',
    );
  } finally {
    Date.now = realDateNow;
  }

  assert.equal(failedEvents.length, 1);
  assert.equal(failedEvents[0].operation, 'visual_capture_stale');
  assert.equal(brain.body?.activeGoal, null);

  brain.denervate();
});

test('OffscreenBrainUca accumulates visualFindings across retry attempts, injects previousFindings, and synthesizes final summary', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const captures: Array<{ callId: string }> = [];
  const llmInfers: Array<{ prompt?: string }> = [];
  const completed: Array<{ purpose: string; summary: string; result: Record<string, unknown> }> = [];

  listenSignal<{ callId: string }>(brain, ToolDispatcherSignalType.CAPTURE_VISIBLE, (v) => captures.push(v));
  listenSignal<{ prompt?: string }>(brain, LlmSignalType.INFER, (v) => llmInfers.push(v));
  listenSignal<{ prompt?: string }>(brain, LlmSignalType.STREAM, (v) => llmInfers.push(v));
  listenSignal<(typeof completed)[number]>(brain, BrainSignalType.COMPLETED, (v) => completed.push(v));

  emitSignal(
    brain,
    ToolDispatcherSignalType.TOOLS_UPDATED,
    {
      domainTools: {},
      toolsByName: {
        'page.scroll': {
          name: 'page.scroll',
          description: 'Scroll page viewport',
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
        currentTabId: 303,
        currentUrl: 'https://listings.example/p/303',
        currentTitle: 'Listing 303',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const hash = 'ah_findings_chain_1';
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_findings_1',
    language: 'es',
    userMessage: 'Lee precio y superficie del piso',
    aim: {
      description: 'Extraer precio y metros cuadrados del anuncio',
      updatedAt: Date.now(),
    },
    actionHash: hash,
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });
  settlePrePlanCapture(brain);
  captures.length = 0;
  emitPlanStream(brain, [{ tool: 'page.scroll', args: { direction: 'down' } }]);
  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_findings_1',
      goal: 'Extraer precio y metros cuadrados del anuncio',
      status: 'completed',
      isPureNonVisualData: false,
      primaryDomain: 'interaction-page',
      results: [{ stepId: 's1', action: 'page.scroll', ok: true, summary: 'Scrolled', hasPresentableOutput: false }],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const evt1 = {
    eventId: 'evt_find_1',
    eventType: 'scroll',
    actionHash: hash,
    origin: 'assisted',
    tabId: 303,
    url: 'https://listings.example/p/303',
    title: 'Listing 303',
    viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 400 },
    target: { eid: 'body', tag: 'body', elementType: 'scroll', rect: { x: 0, y: 0, left: 0, top: 0, width: 1280, height: 800 } },
    detail: { scrollY: 400, maxScrollY: 1600, atBottom: false },
    timestamp: Date.now(),
  };
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_find_1',
      actionHash: hash,
      origin: 'assisted',
      frameIndex: 1,
      maxFrames: 2,
      tabId: 303,
      url: 'https://listings.example/p/303',
      title: 'Listing 303',
      viewport: evt1.viewport,
      primaryEvent: evt1,
      events: [evt1],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    {
      callId: captures[0].callId,
      imageDataUrl: 'data:image/jpeg;base64,FIND1',
      url: 'https://listings.example/p/303',
      title: 'Listing 303',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  // Attempt 1 finds price but still needs area -> triggers :try_2
  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Price banner',
        visualContext: 'Precio visible: 350.000 euros.',
        goalStatus: 'in_progress',
        nextActions: [{ tool: 'page.scroll', argsJson: JSON.stringify({ direction: 'down' }) }],
        elements: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.deepEqual(brain.body?.activeGoal?.visualFindings, ['Precio visible: 350.000 euros.']);

  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_findings_1_try_2',
      goal: 'Extraer precio y metros cuadrados del anuncio',
      status: 'completed',
      isPureNonVisualData: false,
      primaryDomain: 'interaction-page',
      results: [{ stepId: 's2', action: 'page.scroll', ok: true, summary: 'Scrolled', hasPresentableOutput: false }],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const evt2 = {
    eventId: 'evt_find_2',
    eventType: 'scroll',
    actionHash: `${hash}:try_2`,
    origin: 'assisted',
    tabId: 303,
    url: 'https://listings.example/p/303',
    title: 'Listing 303',
    viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 900 },
    target: { eid: 'body', tag: 'body', elementType: 'scroll', rect: { x: 0, y: 0, left: 0, top: 0, width: 1280, height: 800 } },
    detail: { scrollY: 900, maxScrollY: 1600, atBottom: false },
    timestamp: Date.now(),
  };
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_find_2',
      actionHash: `${hash}:try_2`,
      origin: 'assisted',
      frameIndex: 1,
      maxFrames: 2,
      tabId: 303,
      url: 'https://listings.example/p/303',
      title: 'Listing 303',
      viewport: evt2.viewport,
      primaryEvent: evt2,
      events: [evt2],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    {
      callId: captures[1].callId,
      imageDataUrl: 'data:image/jpeg;base64,FIND2',
      url: 'https://listings.example/p/303',
      title: 'Listing 303',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  assert.ok(llmInfers[2].prompt?.includes('previousFindings'));
  assert.ok(llmInfers[2].prompt?.includes('Precio visible: 350.000 euros.'));

  // Attempt 2 completes with surface area without repeating price -> summary merges both
  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Details grid',
        visualContext: 'Superficie: 95 m² construidos.',
        goalStatus: 'achieved',
        nextActions: [],
        elements: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(completed.length, 1);
  assert.equal(
    completed[0].summary,
    'Superficie: 95 m² construidos. | Precio visible: 350.000 euros.',
  );
  assert.equal(completed[0].result.visualContext, completed[0].summary);

  brain.denervate();
});

test('OffscreenBrainUca discards same-URL queuedVisualFrame on achieved goal and drains queuedVisualFrame for a different URL', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const captures: Array<{ callId: string }> = [];
  const completed: Array<{ purpose: string; result: Record<string, unknown> }> = [];
  listenSignal<{ callId: string }>(brain, ToolDispatcherSignalType.CAPTURE_VISIBLE, (v) => captures.push(v));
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

  const sameUrl = 'https://listings.example/p/501';
  const differentUrl = 'https://listings.example/p/502';

  emitSignal(
    brain,
    ToolDispatcherSignalType.SESSION_UPDATED,
    {
      session: {
        currentWindowId: 1,
        currentTabId: 501,
        currentUrl: sameUrl,
        currentTitle: 'Listing 501',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  // Part A: Same URL queued passive scroll frame is discarded when assisted goal completes as 'achieved'
  const hashA = 'ah_drop_same_url_1';
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_drop_same_1',
    language: 'es',
    userMessage: 'Comprueba la foto principal',
    actionHash: hashA,
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });
  settlePrePlanCapture(brain);
  captures.length = 0;
  emitPlanStream(brain, [{ tool: 'page.scroll', args: { direction: 'down' } }]);
  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_drop_same_1',
      goal: 'Comprueba la foto principal',
      status: 'completed',
      isPureNonVisualData: false,
      primaryDomain: 'interaction-page',
      results: [{ stepId: 's1', action: 'page.scroll', ok: true, summary: 'Scrolled', hasPresentableOutput: false }],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const assistedEvt = {
    eventId: 'evt_drop_1',
    eventType: 'scroll',
    actionHash: hashA,
    origin: 'assisted',
    tabId: 501,
    url: sameUrl,
    title: 'Listing 501',
    viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 300 },
    target: { eid: 'body', tag: 'body', elementType: 'scroll', rect: { x: 0, y: 0, left: 0, top: 0, width: 1280, height: 800 } },
    timestamp: Date.now(),
  };
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_drop_assisted_1',
      actionHash: hashA,
      origin: 'assisted',
      frameIndex: 1,
      maxFrames: 2,
      tabId: 501,
      url: sameUrl,
      title: 'Listing 501',
      viewport: assistedEvt.viewport,
      primaryEvent: assistedEvt,
      events: [assistedEvt],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    {
      callId: captures[0].callId,
      imageDataUrl: 'data:image/jpeg;base64,ACH1',
      url: sameUrl,
      title: 'Listing 501',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  // Queue a passive scroll frame on the SAME URL while visual inference is in flight
  const sameUrlPassiveEvt = {
    ...assistedEvt,
    eventId: 'evt_drop_same_passive',
    actionHash: 'user_scroll_same',
    origin: 'user',
  };
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_drop_same_passive',
      actionHash: 'user_scroll_same',
      origin: 'user',
      frameIndex: 1,
      maxFrames: 1,
      tabId: 501,
      url: sameUrl,
      title: 'Listing 501',
      viewport: sameUrlPassiveEvt.viewport,
      primaryEvent: sameUrlPassiveEvt,
      events: [sameUrlPassiveEvt],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  assert.equal(brain.body?.queuedVisualFrame?.frameId, 'frame_drop_same_passive');

  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Hero photo visible',
        visualContext: 'Se ve la foto principal del anuncio.',
        goalStatus: 'achieved',
        nextActions: [],
        elements: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(completed.length, 1);
  assert.equal(completed[0].result.goalStatus, 'achieved');
  assert.equal(brain.body?.queuedVisualFrame, null);
  assert.equal(captures.length, 1);

  // Part B: Queued frame on a DIFFERENT URL is still drained normally after achieved
  const hashB = 'ah_keep_diff_url_2';
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_diff_url_2',
    language: 'es',
    userMessage: 'Comprueba la foto otra vez',
    actionHash: hashB,
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });
  emitPlanStream(brain, [{ tool: 'page.scroll', args: { direction: 'down' } }]);
  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_diff_url_2',
      goal: 'Comprueba la foto otra vez',
      status: 'completed',
      isPureNonVisualData: false,
      primaryDomain: 'interaction-page',
      results: [{ stepId: 's2', action: 'page.scroll', ok: true, summary: 'Scrolled', hasPresentableOutput: false }],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_assisted_2',
      actionHash: hashB,
      origin: 'assisted',
      frameIndex: 1,
      maxFrames: 2,
      tabId: 501,
      url: sameUrl,
      title: 'Listing 501',
      viewport: assistedEvt.viewport,
      primaryEvent: { ...assistedEvt, actionHash: hashB },
      events: [{ ...assistedEvt, actionHash: hashB }],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    {
      callId: captures[1].callId,
      imageDataUrl: 'data:image/jpeg;base64,ACH2',
      url: sameUrl,
      title: 'Listing 501',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const diffUrlEvt = {
    ...assistedEvt,
    eventId: 'evt_diff_url_queued',
    actionHash: 'user_diff_url',
    origin: 'user',
    url: differentUrl,
    title: 'Listing 502',
  };
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_diff_url_queued',
      actionHash: 'user_diff_url',
      origin: 'user',
      frameIndex: 1,
      maxFrames: 1,
      tabId: 501,
      url: differentUrl,
      title: 'Listing 502',
      viewport: diffUrlEvt.viewport,
      primaryEvent: diffUrlEvt,
      events: [diffUrlEvt],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );

  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Hero photo verified',
        visualContext: 'Foto confirmada.',
        goalStatus: 'achieved',
        nextActions: [],
        elements: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(brain.body?.activeVisualFrame?.frameId, 'frame_diff_url_queued');
  assert.equal(captures.length, 3);
  assert.equal(captures[2].callId, 'frame_diff_url_queued');

  brain.denervate();
});

test('OffscreenBrainUca dedupes passive user focus frames on the same URL within BRAIN_FOCUS_DEDUPE_MS', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const captures: Array<{ callId: string }> = [];
  const completed: unknown[] = [];
  listenSignal<{ callId: string }>(brain, ToolDispatcherSignalType.CAPTURE_VISIBLE, (v) => captures.push(v));
  listenSignal(brain, BrainSignalType.COMPLETED, (v) => completed.push(v));

  const targetUrl = 'https://listings.example/p/601';
  emitSignal(brain, BrainSignalType.RESUME, {
    reason: 'pip-opened',
  });
  emitSignal(
    brain,
    ToolDispatcherSignalType.PAGE_CHANGED,
    {
      tabId: 601,
      windowId: 1,
      url: targetUrl,
      title: 'Listing 601',
      source: 'assisted',
      summary: 'Loaded Listing 601.',
      session: {
        currentWindowId: 1,
        currentTabId: 601,
        currentUrl: targetUrl,
        currentTitle: 'Listing 601',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  // Seed fresh lastVisualContext on targetUrl via a real user click validation
  const firstClickEvt = {
    eventId: 'evt_focus_seed',
    eventType: 'click',
    actionHash: 'user_seed_1',
    origin: 'user',
    tabId: 601,
    url: targetUrl,
    title: 'Listing 601',
    viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
    target: { eid: 'btn', tag: 'button', elementType: 'button', rect: { x: 100, y: 100, left: 80, top: 80, width: 80, height: 32 } },
    timestamp: Date.now(),
  };
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_seed_1',
      actionHash: 'user_seed_1',
      origin: 'user',
      frameIndex: 1,
      maxFrames: 1,
      tabId: 601,
      url: targetUrl,
      title: 'Listing 601',
      viewport: firstClickEvt.viewport,
      primaryEvent: firstClickEvt,
      events: [firstClickEvt],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    {
      callId: captures[0].callId,
      imageDataUrl: 'data:image/jpeg;base64,SEED601',
      url: targetUrl,
      title: 'Listing 601',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Seed click',
        visualContext: 'Pantalla inicial analizada.',
        goalStatus: 'none',
        nextActions: [],
        elements: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );
  assert.equal(completed.length, 1);
  assert.equal(captures.length, 1);

  // Passive user focus frame on the exact same URL within 30s must be ignored cleanly
  const passiveFocusEvt = {
    ...firstClickEvt,
    eventId: 'evt_passive_focus_dup',
    eventType: 'focus',
    actionHash: 'user_focus_dup',
  };
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_passive_focus_dup',
      actionHash: 'user_focus_dup',
      origin: 'user',
      frameIndex: 1,
      maxFrames: 1,
      tabId: 601,
      url: targetUrl,
      title: 'Listing 601',
      viewport: passiveFocusEvt.viewport,
      primaryEvent: passiveFocusEvt,
      events: [passiveFocusEvt],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );

  assert.equal(captures.length, 1);
  assert.equal(completed.length, 1);
  assert.equal(brain.body?.activeVisualFrame, null);

  brain.denervate();
});

test('OffscreenBrainUca dispatches direct multimodal llm.infer + FrameWindow.CANCEL when TaskPlanner step already returned imageDataUrl', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const captures: Array<{ callId: string }> = [];
  const llmInfers: Array<{ prompt?: string; imageDataUrl?: string }> = [];
  const frameCancels: Array<{ reason?: string }> = [];
  const completed: Array<{ purpose: string; summary: string; result: Record<string, unknown> }> = [];

  listenSignal<{ callId: string }>(brain, ToolDispatcherSignalType.CAPTURE_VISIBLE, (v) => captures.push(v));
  listenSignal<{ prompt?: string; imageDataUrl?: string }>(brain, LlmSignalType.INFER, (v) => llmInfers.push(v));
  listenSignal<{ prompt?: string; imageDataUrl?: string }>(brain, LlmSignalType.STREAM, (v) => llmInfers.push(v));
  listenSignal<{ reason?: string }>(brain, FrameWindowSignalType.CANCEL, (v) => frameCancels.push(v));
  listenSignal<(typeof completed)[number]>(brain, BrainSignalType.COMPLETED, (v) => completed.push(v));

  emitSignal(
    brain,
    ToolDispatcherSignalType.TOOLS_UPDATED,
    {
      domainTools: {},
      toolsByName: {
        capture_visible: {
          name: 'capture_visible',
          description: 'Capture visible browser viewport',
          inputSchema: { type: 'object', properties: {} },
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
        currentTabId: 707,
        currentUrl: 'https://listings.example/p/707',
        currentTitle: 'Listing 707',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const hash = 'ah_precaptured_step_1';
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_precaptured_1',
    language: 'es',
    userMessage: '¿Qué aparece ahora en pantalla?',
    aim: { description: 'Inspeccionar qué aparece en la pantalla actual', updatedAt: Date.now() },
    actionHash: hash,
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });
  settlePrePlanCapture(brain);
  captures.length = 0;
  assert.equal(llmInfers.length, 1);

  emitPlanStream(brain, [{ tool: 'capture_visible', args: {} }]);

  const preCapturedDataUrl = 'data:image/png;base64,PRECAPTURED_PNG_DATA';
  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_precaptured_1',
      goal: 'Inspeccionar qué aparece en la pantalla actual',
      status: 'completed',
      isPureNonVisualData: false,
      primaryDomain: 'navigation',
      lastStepResult: {
        tool: 'capture_visible',
        args: {},
        result: { ok: true, imageDataUrl: preCapturedDataUrl },
        summary: 'Viewport captured.',
        isReadAnalysis: false,
        isNavigationAction: false,
      },
      results: [
        {
          stepId: 'turn_precaptured_1_step_1_capture_visible',
          action: 'capture_visible',
          ok: true,
          summary: 'Viewport captured.',
          data: { ok: true, imageDataUrl: preCapturedDataUrl },
          hasPresentableOutput: false,
        },
      ],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  assert.equal(captures.length, 0);
  assert.equal(llmInfers.length, 2);
  assert.equal(llmInfers[1].imageDataUrl, preCapturedDataUrl);
  assert.equal(frameCancels.length, 1);
  assert.equal(frameCancels[0].reason, 'pre_captured_visual_ready');

  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Viewport capture inspection',
        visualContext: 'Se muestran 3 pisos destacados en el listado.',
        goalStatus: 'achieved',
        nextActions: [],
        elements: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(completed.length, 1);
  assert.equal(completed[0].purpose, BRAIN_VISUAL_EVENT_PURPOSE);
  assert.equal(completed[0].result.goalStatus, 'achieved');
  assert.equal(completed[0].summary, 'Se muestran 3 pisos destacados en el listado.');

  brain.denervate();
});

test('OffscreenBrainUca forwards slot-waiting -> brain.action-waiting, holds Window 2, moves unresolved Window 2 -> pendingGoals + unlocks new turn, and resolves late event across tabs', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();
  seedGrantedSitePermissions(brain, [
    'https://listings.example',
    'https://other.example',
    'https://example.com',
  ]);

  const waitingEvents: Array<{ actionHash: string; aim: string; windowIndex: number }> = [];
  const pendingEvents: Array<{ actionHash: string; aim: string; reason?: string }> = [];
  const completed: Array<{ purpose: string; summary: string; result: Record<string, unknown> }> = [];
  const captures: Array<{ callId: string }> = [];
  const markPendingCmds: Array<{ actionHash: string; aim: string }> = [];
  const registeredActions: Array<{ actionHash: string; aim: string }> = [];
  const commits: Array<{ taskId: string }> = [];

  listenSignal<(typeof waitingEvents)[number]>(brain, BrainSignalType.ACTION_WAITING, (v) =>
    waitingEvents.push(v),
  );
  listenSignal<(typeof pendingEvents)[number]>(brain, BrainSignalType.ACTION_PENDING, (v) =>
    pendingEvents.push(v),
  );
  listenSignal<(typeof completed)[number]>(brain, BrainSignalType.COMPLETED, (v) => completed.push(v));
  listenSignal<(typeof captures)[number]>(brain, ToolDispatcherSignalType.CAPTURE_VISIBLE, (v) =>
    captures.push(v),
  );
  listenSignal<{ actionHash: string; aim: string }>(brain, FrameWindowSignalType.MARK_PENDING, (v) =>
    markPendingCmds.push(v),
  );
  listenSignal<{ actionHash: string; aim: string }>(brain, FrameWindowSignalType.REGISTER_ACTION, (v) =>
    registeredActions.push(v),
  );
  listenSignal<{ taskId: string }>(brain, ToolDispatcherSignalType.DISPATCH_TASK, (v) => commits.push(v));
  listenSignal<{ taskId: string }>(brain, ToolDispatcherSignalType.ENQUEUE_TOOL, (v) => commits.push(v));

  emitSignal(
    brain,
    ToolDispatcherSignalType.TOOLS_UPDATED,
    {
      domainTools: {},
      toolsByName: {
        'page.click_at': {
          name: 'page.click_at',
          description: 'Click element',
          inputSchema: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' } } },
          domain: 'interaction-page',
        },
        open_tab: {
          name: 'open_tab',
          description: 'Open new tab',
          inputSchema: { type: 'object', properties: { url: { type: 'string' } } },
          domain: 'navigation',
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
        currentUrl: 'https://listings.example/search',
        currentTitle: 'Listings',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const hash1 = 'ah_wait_pending_1';
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_wait_1',
    language: 'es',
    userMessage: 'Abre los detalles del primer piso',
    aim: { description: 'Abrir y mostrar detalles del primer piso' },
    actionHash: hash1,
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });
  settlePrePlanCapture(brain);
  captures.length = 0;
  emitPlanStream(brain, [{ tool: 'page.click_at', args: { x: 250, y: 300 } }]);
  assert.equal(registeredActions.length, 1);
  assert.equal(registeredActions[0].aim, 'Abrir y mostrar detalles del primer piso');

  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_wait_1',
      goal: 'Abrir y mostrar detalles del primer piso',
      status: 'completed',
      isPureNonVisualData: false,
      primaryDomain: 'interaction-page',
      results: [{ stepId: 's1', action: 'page.click_at', ok: true, summary: 'Clicked', hasPresentableOutput: false }],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  // Window 1 empty -> slot-waiting emits brain.action-waiting without clearing activeGoal
  emitSignal(
    brain,
    FrameWindowSignalType.SLOT_WAITING,
    {
      actionHash: hash1,
      origin: 'assisted',
      aim: 'Abrir y mostrar detalles del primer piso',
      windowIndex: 2,
      tabId: 77,
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  assert.equal(waitingEvents.length, 1);
  assert.equal(waitingEvents[0].actionHash, hash1);
  assert.equal(waitingEvents[0].windowIndex, 2);
  assert.equal(brain.body?.activeGoal?.actionHash, hash1);

  // Window 1 had a partial click (or Window 2 frame) -> in_progress with nextActions=[] on Window 1 stays awaiting Window 2
  const baseEvt = {
    eventId: 'evt_w1',
    eventType: 'click' as const,
    actionHash: hash1,
    origin: 'assisted' as const,
    tabId: 77,
    url: 'https://listings.example/search',
    title: 'Listings',
    viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
    target: { eid: 'e1', tag: 'a', elementType: 'link', rect: { x: 250, y: 300, left: 200, top: 280, width: 100, height: 24 } },
    timestamp: Date.now(),
  };

  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_w1',
      actionHash: hash1,
      origin: 'assisted',
      aim: 'Abrir y mostrar detalles del primer piso',
      frameIndex: 1,
      maxFrames: 2,
      tabId: 77,
      url: 'https://listings.example/search',
      title: 'Listings',
      viewport: baseEvt.viewport,
      primaryEvent: baseEvt,
      events: [baseEvt],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    {
      callId: 'frame_w1',
      imageDataUrl: 'data:image/jpeg;base64,W1',
      url: 'https://listings.example/search',
      title: 'Listings',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Clicked listing link',
        visualContext: 'Se pulsó el enlace del primer piso; aún cargando la vista.',
        goalStatus: 'in_progress',
        nextActions: [],
        elements: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  // Still awaiting Window 2: no premature completion, activeGoal kept with Window 1 findings
  assert.equal(completed.length, 0);
  assert.equal(pendingEvents.length, 0);
  assert.equal(brain.body?.activeGoal?.actionHash, hash1);
  assert.equal(brain.body?.taskPhase, 'validating');

  // Window 2 also still in_progress with nextActions=[] -> moves to pending & unlocks taskPhase='idle'
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_w2',
      actionHash: hash1,
      origin: 'assisted',
      aim: 'Abrir y mostrar detalles del primer piso',
      frameIndex: 2,
      maxFrames: 2,
      tabId: 77,
      url: 'https://listings.example/search',
      title: 'Listings',
      viewport: baseEvt.viewport,
      primaryEvent: { ...baseEvt, eventId: 'evt_w2' },
      events: [{ ...baseEvt, eventId: 'evt_w2' }],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    {
      callId: 'frame_w2',
      imageDataUrl: 'data:image/jpeg;base64,W2',
      url: 'https://listings.example/search',
      title: 'Listings',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Still loading listing details',
        visualContext: 'Sigue cargando la ficha del piso sin mostrar el detalle aún.',
        goalStatus: 'in_progress',
        nextActions: [],
        elements: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(pendingEvents.length, 1);
  assert.equal(pendingEvents[0].actionHash, hash1);
  assert.equal(markPendingCmds.length, 1);
  assert.equal(markPendingCmds[0].actionHash, hash1);
  assert.equal(brain.body?.activeGoal, null);
  assert.equal(brain.body?.taskPhase, 'idle');
  assert.equal(brain.body?.pendingGoals?.length, 1);

  // User switches to tab 99 and launches a second action while hash1 stays pending on tab 77
  emitSignal(
    brain,
    ToolDispatcherSignalType.SESSION_UPDATED,
    {
      session: {
        currentWindowId: 1,
        currentTabId: 99,
        currentUrl: 'https://other.example/map',
        currentTitle: 'Map',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  // Late load event resolves pending hash1 on background tab 77 without capturing foreground tab 99!
  const capturesBeforePendingResolution = captures.length;
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_late_77',
      actionHash: hash1,
      origin: 'assisted',
      aim: 'Abrir y mostrar detalles del primer piso',
      frameIndex: 1,
      maxFrames: 1,
      tabId: 77,
      url: 'https://listings.example/flat/999',
      title: 'Piso en Salamanca',
      viewport: baseEvt.viewport,
      primaryEvent: {
        ...baseEvt,
        eventId: 'evt_late_load',
        eventType: 'load',
        url: 'https://listings.example/flat/999',
        title: 'Piso en Salamanca',
      },
      events: [
        {
          ...baseEvt,
          eventId: 'evt_late_load',
          eventType: 'load',
          url: 'https://listings.example/flat/999',
          title: 'Piso en Salamanca',
        },
      ],
      isPendingResolution: true,
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );

  assert.equal(captures.length, capturesBeforePendingResolution);
  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Piso en Salamanca cargado en segundo plano',
        visualContext: 'La ficha del piso en Salamanca ya terminó de cargar con los detalles completos.',
        goalStatus: 'achieved',
        nextActions: [],
        elements: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(completed.length, 1);
  assert.equal(completed[0].result.isPendingResolution, true);
  assert.equal(completed[0].result.goalStatus, 'achieved');
  assert.equal(brain.body?.pendingGoals?.length, 0);

  // User can still commit a new action cleanly after pending resolution
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_after_pending',
    language: 'es',
    userMessage: 'Abre otra pestaña en el portal',
    aim: { description: 'Abrir otra pestaña en el portal' },
    actionHash: 'ah_next_2',
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });
  settlePrePlanCapture(brain);
  emitPlanStream(brain, [{ tool: 'open_tab', args: { url: 'https://example.com' } }]);
  assert.equal(commits.length, 2);
  assert.equal(commits[1].taskId, 'turn_after_pending');

  brain.denervate();
});

test('OffscreenBrainUca emits bounded brain.aim-trace lifecycle events with reset: true on attempt 1 without leaking actionHash into prompts', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const prompts: string[] = [];
  const traces: BrainAimTraceEvent[] = [];
  const completed: Array<{ result: Record<string, unknown> }> = [];
  const eventOrder: string[] = [];

  listenSignal<{ prompt?: string }>(brain, LlmSignalType.INFER, (val) => {
    if (val?.prompt) {
      prompts.push(val.prompt);
    }
  });
  listenSignal<{ prompt?: string }>(brain, LlmSignalType.STREAM, (val) => {
    if (val?.prompt) {
      prompts.push(val.prompt);
    }
  });
  listenSignal<BrainAimTraceEvent>(brain, BrainSignalType.AIM_TRACE, (val) => {
    traces.push(val);
    eventOrder.push(`aim-trace:${val.stage}`);
  });
  listenSignal(brain, ToolDispatcherSignalType.ENQUEUE_TOOL, () => {
    eventOrder.push('tool-dispatcher.enqueue-tool');
  });
  listenSignal(brain, ToolDispatcherSignalType.DISPATCH_TASK, () => {
    eventOrder.push('tool-dispatcher.dispatch-task');
  });
  listenSignal(brain, BrainSignalType.ACTION_WAITING, () => {
    eventOrder.push('brain.action-waiting');
  });
  listenSignal<{ result: Record<string, unknown> }>(brain, BrainSignalType.COMPLETED, (val) => {
    completed.push(val);
    eventOrder.push('brain.completed');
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
        currentTabId: 88,
        currentUrl: 'https://trace-portal.example/search?token=secret',
        currentTitle: 'Trace Portal',
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const rootHash = 'ah_trace_secret_98765';
  const longGoal = `Find the detailed listing price and terrace dimensions ${'x'.repeat(300)}`;
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_trace_1',
    language: 'es',
    userMessage: longGoal,
    aim: { description: longGoal },
    actionHash: rootHash,
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });

  // Attempt 1 commit -> stage: 'started', reset: true
  emitPlanStream(brain, [{ tool: 'page.scroll', args: { direction: 'down', amount: 400 } }]);

  assert.equal(traces.length, 1);
  assert.equal(traces[0].stage, 'started');
  assert.equal(traces[0].reset, true);
  assert.equal(traces[0].attempt, 1);
  assert.equal(traces[0].rootActionHash, rootHash);
  assert.equal(traces[0].actionHash, rootHash);
  assert.equal(traces[0].hostname, 'trace-portal.example');
  assert.ok(traces[0].aim.length <= BRAIN_MAX_TRACE_SUMMARY_CHARS);
  assert.ok((traces[0].actionsSummary?.length ?? 0) <= BRAIN_MAX_TRACE_SUMMARY_CHARS);
  assert.equal(traces[0].actionsSummary?.includes(rootHash), false);

  // ToolDispatcher completes step -> stage: 'step_result'
  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_trace_1',
      status: 'completed',
      isPureNonVisualData: false,
      primaryDomain: 'interaction-page',
      results: [
        {
          stepId: 's1',
          action: 'page.scroll',
          ok: true,
          summary: `Scrolled down cleanly ${'y'.repeat(280)}`,
          hasPresentableOutput: false,
        },
      ],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  assert.equal(traces.length, 2);
  assert.equal(traces[1].stage, 'step_result');
  assert.ok(traces[1].stepSummary?.startsWith('page.scroll (ok)'));
  assert.ok((traces[1].stepSummary?.length ?? 0) <= BRAIN_MAX_TRACE_SUMMARY_CHARS);

  // Window 1 empty waiting -> stage: 'waiting'
  emitSignal(
    brain,
    FrameWindowSignalType.SLOT_WAITING,
    {
      actionHash: rootHash,
      origin: 'assisted',
      windowIndex: 2,
      tabId: 88,
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );

  assert.equal(traces.length, 3);
  assert.equal(traces[2].stage, 'waiting');
  assert.equal(traces[2].actionHash, rootHash);

  // Window 2 frame arrives -> visual capture -> LLM triggers immediate retry (frame_evaluated + nextActionsSummary)
  const evt = {
    eventId: 'evt_trace_1',
    eventType: 'scroll' as const,
    actionHash: rootHash,
    origin: 'assisted' as const,
    tabId: 88,
    url: 'https://trace-portal.example/search?token=secret',
    title: 'Trace Portal',
    viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 400 },
    target: {
      eid: 'eid_body',
      tag: 'body',
      elementType: 'viewport',
      rect: { x: 500, y: 500, left: 0, top: 0, width: 1280, height: 800 },
    },
    timestamp: Date.now(),
  };

  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_trace_1',
      actionHash: rootHash,
      origin: 'assisted',
      frameIndex: 2,
      maxFrames: 2,
      tabId: 88,
      url: 'https://trace-portal.example/search?token=secret',
      title: 'Trace Portal',
      viewport: evt.viewport,
      primaryEvent: evt,
      events: [evt],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    {
      callId: 'frame_trace_1',
      imageDataUrl: 'data:image/jpeg;base64,TRACE1',
      url: 'https://trace-portal.example/search?token=secret',
      title: 'Trace Portal',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Listing cards below header',
        visualContext: `Price section still below fold ${'z'.repeat(280)}`,
        goalStatus: 'in_progress',
        nextActions: [{ tool: 'page.scroll', argsJson: JSON.stringify({ direction: 'down', amount: 500 }) }],
        elements: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(traces.length, 4);
  assert.equal(traces[3].stage, 'frame_evaluated');
  assert.equal(traces[3].goalStatus, 'in_progress');
  assert.ok((traces[3].visualSummary?.length ?? 0) <= BRAIN_MAX_TRACE_SUMMARY_CHARS);
  assert.ok(traces[3].nextActionsSummary?.includes('page.scroll'));
  assert.ok((traces[3].nextActionsSummary?.length ?? 0) <= BRAIN_MAX_TRACE_SUMMARY_CHARS);

  // Attempt 2 completes -> final frame_evaluated + brain.completed includes attempts/maxAttempts/rootActionHash
  const try2Hash = `${rootHash}:try_2`;
  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_trace_1_try_2',
      status: 'completed',
      isPureNonVisualData: false,
      primaryDomain: 'interaction-page',
      results: [{ stepId: 's2', action: 'page.scroll', ok: true, summary: 'Scrolled', hasPresentableOutput: false }],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_trace_2',
      actionHash: try2Hash,
      origin: 'assisted',
      frameIndex: 1,
      maxFrames: 2,
      tabId: 88,
      url: 'https://trace-portal.example/search?token=secret',
      title: 'Trace Portal',
      viewport: evt.viewport,
      primaryEvent: { ...evt, actionHash: try2Hash },
      events: [{ ...evt, actionHash: try2Hash }],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    {
      callId: 'frame_trace_2',
      imageDataUrl: 'data:image/jpeg;base64,TRACE2',
      url: 'https://trace-portal.example/search?token=secret',
      title: 'Trace Portal',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Price and terrace details visible',
        visualContext: 'Price is 340,000 EUR and terrace is 18 m2.',
        goalStatus: 'achieved',
        nextActions: [],
        elements: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(traces.length, 6);
  assert.equal(traces[4].stage, 'step_result');
  assert.equal(traces[4].attempt, 2);
  assert.equal(traces[5].stage, 'frame_evaluated');
  assert.equal(traces[5].goalStatus, 'achieved');
  assert.equal(completed.length, 1);
  assert.equal(completed[0].result.attempts, 2);
  assert.equal(completed[0].result.maxAttempts, BRAIN_MAX_GOAL_ATTEMPTS);
  assert.equal(completed[0].result.rootActionHash, rootHash);

  assert.ok(eventOrder.indexOf('aim-trace:started') < eventOrder.indexOf('tool-dispatcher.enqueue-tool'));
  assert.ok(eventOrder.indexOf('aim-trace:waiting') < eventOrder.indexOf('brain.action-waiting'));
  assert.ok(eventOrder.lastIndexOf('aim-trace:frame_evaluated') < eventOrder.indexOf('brain.completed'));

  for (const prompt of prompts) {
    assert.equal(prompt.includes(rootHash), false);
    assert.equal(prompt.includes(try2Hash), false);
    assert.equal(prompt.includes('actionHash'), false);
  }

  brain.denervate();
});

test('OffscreenBrainUca orders aim-trace before action-pending/failed and includes rootActionHash on retried pending and failed results', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const eventOrder: string[] = [];
  const pendingEvents: Array<{ rootActionHash?: string; actionHash: string; aim: string }> = [];
  const failedEvents: Array<{
    rootActionHash?: string;
    aim?: string;
    attempts?: number;
    maxAttempts?: number;
    operation: string;
  }> = [];

  listenSignal<BrainAimTraceEvent>(brain, BrainSignalType.AIM_TRACE, (val) => {
    eventOrder.push(`aim-trace:${val.stage}`);
  });
  listenSignal<(typeof pendingEvents)[number]>(brain, BrainSignalType.ACTION_PENDING, (val) => {
    pendingEvents.push(val);
    eventOrder.push('brain.action-pending');
  });
  listenSignal<(typeof failedEvents)[number]>(brain, BrainSignalType.FAILED, (val) => {
    failedEvents.push(val);
    eventOrder.push('brain.failed');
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
        currentTabId: 89,
        currentUrl: 'https://trace-order.example/listings',
        currentTitle: 'Listings',
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  // Flow 1: Attempt 1 -> immediate retry -> Attempt 2 moves to pending -> action-pending carries rootActionHash after aim-trace:pending
  const rootHash1 = 'ah_root_pending_1';
  const aim1 = 'Scroll and verify listings';
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_order_1',
    language: 'es',
    userMessage: aim1,
    aim: { description: aim1 },
    actionHash: rootHash1,
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });
  emitPlanStream(brain, [{ tool: 'page.scroll', args: { direction: 'down', amount: 300 } }]);
  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_order_1',
      status: 'completed',
      isPureNonVisualData: false,
      primaryDomain: 'interaction-page',
      results: [{ stepId: 's1', action: 'page.scroll', ok: true, summary: 'Scrolled', hasPresentableOutput: false }],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  const evt1 = {
    eventId: 'evt_order_1',
    eventType: 'scroll' as const,
    actionHash: rootHash1,
    origin: 'assisted' as const,
    tabId: 89,
    url: 'https://trace-order.example/listings',
    title: 'Listings',
    viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 300 },
    target: {
      eid: 'eid_body',
      tag: 'body',
      elementType: 'viewport',
      rect: { x: 500, y: 500, left: 0, top: 0, width: 1280, height: 800 },
    },
    timestamp: Date.now(),
  };
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_order_1',
      actionHash: rootHash1,
      origin: 'assisted',
      frameIndex: 2,
      maxFrames: 2,
      tabId: 89,
      url: evt1.url,
      title: evt1.title,
      viewport: evt1.viewport,
      primaryEvent: evt1,
      events: [evt1],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    {
      callId: 'frame_order_1',
      imageDataUrl: 'data:image/jpeg;base64,ORD1',
      url: evt1.url,
      title: evt1.title,
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Upper cards',
        visualContext: 'Need one more scroll down.',
        goalStatus: 'in_progress',
        nextActions: [{ tool: 'page.scroll', argsJson: JSON.stringify({ direction: 'down', amount: 400 }) }],
        elements: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  // Attempt 2 completes and its Window 2 remains in_progress -> moves to pending
  const try2Hash1 = `${rootHash1}:try_2`;
  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_order_1_try_2',
      status: 'completed',
      isPureNonVisualData: false,
      primaryDomain: 'interaction-page',
      results: [{ stepId: 's2', action: 'page.scroll', ok: true, summary: 'Scrolled', hasPresentableOutput: false }],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_order_2',
      actionHash: try2Hash1,
      origin: 'assisted',
      frameIndex: 2,
      maxFrames: 2,
      tabId: 89,
      url: evt1.url,
      title: evt1.title,
      viewport: evt1.viewport,
      primaryEvent: { ...evt1, actionHash: try2Hash1 },
      events: [{ ...evt1, actionHash: try2Hash1 }],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    {
      callId: 'frame_order_2',
      imageDataUrl: 'data:image/jpeg;base64,ORD2',
      url: evt1.url,
      title: evt1.title,
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Loading spinner',
        visualContext: 'Still loading results.',
        goalStatus: 'in_progress',
        nextActions: [],
        elements: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(pendingEvents.length, 1);
  assert.equal(pendingEvents[0].rootActionHash, rootHash1);
  assert.equal(pendingEvents[0].actionHash, try2Hash1);
  assert.ok(eventOrder.indexOf('aim-trace:pending') < eventOrder.indexOf('brain.action-pending'));

  // Flow 2: Invalid visual JSON -> aim-trace:frame_evaluated precedes brain.failed with rootActionHash/aim/attempts/maxAttempts
  const rootHash2 = 'ah_root_fail_2';
  const aim2 = 'Inspect terrace details';
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_order_2',
    language: 'es',
    userMessage: aim2,
    aim: { description: aim2 },
    limits: { maxAttempts: 4 },
    actionHash: rootHash2,
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });
  emitPlanStream(brain, [{ tool: 'page.scroll', args: { direction: 'down', amount: 250 } }]);
  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_order_2',
      status: 'completed',
      isPureNonVisualData: false,
      primaryDomain: 'interaction-page',
      results: [{ stepId: 's3', action: 'page.scroll', ok: true, summary: 'Scrolled', hasPresentableOutput: false }],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_order_3',
      actionHash: rootHash2,
      origin: 'assisted',
      frameIndex: 1,
      maxFrames: 2,
      tabId: 89,
      url: evt1.url,
      title: evt1.title,
      viewport: evt1.viewport,
      primaryEvent: { ...evt1, actionHash: rootHash2 },
      events: [{ ...evt1, actionHash: rootHash2 }],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    {
      callId: 'frame_order_3',
      imageDataUrl: 'data:image/jpeg;base64,ORD3',
      url: evt1.url,
      title: evt1.title,
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    { timestamp: Date.now() },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(failedEvents.length, 1);
  assert.equal(failedEvents[0].rootActionHash, rootHash2);
  assert.equal(failedEvents[0].aim, aim2);
  assert.equal(failedEvents[0].attempts, 1);
  assert.equal(failedEvents[0].maxAttempts, 4);
  assert.ok(eventOrder.lastIndexOf('aim-trace:frame_evaluated') < eventOrder.indexOf('brain.failed'));

  brain.denervate();
});

test('OffscreenBrainUca propagates nextActions[0].aim to stepAim, FrameWindow, aim-trace, action-progress, and [PAGE_EVENT_FRAME] strictly after aim-trace', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();
  seedGrantedSitePermissions(brain, ['https://portal.example']);

  const eventOrder: string[] = [];
  const registerActions: Array<{ actionHash: string; aim: string }> = [];
  const traces: BrainAimTraceEvent[] = [];
  const progressEvents: BrainActionProgressResult[] = [];
  const commits: Array<{ taskId: string; goal: string }> = [];
  const llmPrompts: string[] = [];
  const completed: Array<{ result: Record<string, unknown> }> = [];

  listenSignal<(typeof registerActions)[number]>(
    brain,
    FrameWindowSignalType.REGISTER_ACTION,
    (val) => registerActions.push(val),
  );
  listenSignal<BrainAimTraceEvent>(brain, BrainSignalType.AIM_TRACE, (val) => {
    traces.push(val);
    eventOrder.push(`aim-trace:${val.stage}:${val.attempt}`);
  });
  listenSignal<(typeof commits)[number]>(brain, ToolDispatcherSignalType.ENQUEUE_TOOL, (val) => {
    commits.push(val);
    eventOrder.push(`tool-dispatcher.enqueue-tool:${val.taskId}`);
  });
  listenSignal<(typeof commits)[number]>(brain, ToolDispatcherSignalType.DISPATCH_TASK, (val) => {
    commits.push(val);
    eventOrder.push(`tool-dispatcher.dispatch-task:${val.taskId}`);
  });
  listenSignal<BrainActionProgressResult>(brain, BrainSignalType.ACTION_PROGRESS, (val) => {
    progressEvents.push(val);
    eventOrder.push(`brain.action-progress:${val.attempt}`);
  });
  listenSignal<{ prompt?: string }>(brain, LlmSignalType.INFER, (val) => {
    if (val?.prompt) {
      llmPrompts.push(val.prompt);
    }
  });
  listenSignal<{ prompt?: string }>(brain, LlmSignalType.STREAM, (val) => {
    if (val?.prompt) {
      llmPrompts.push(val.prompt);
    }
  });
  listenSignal<(typeof completed)[number]>(brain, BrainSignalType.COMPLETED, (val) => {
    completed.push(val);
  });

  emitSignal(
    brain,
    ToolDispatcherSignalType.TOOLS_UPDATED,
    {
      domainTools: {},
      toolsByName: {
        'page.click_at': {
          name: 'page.click_at',
          description: 'Click element',
          inputSchema: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' } } },
          domain: 'interaction-page',
        },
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
        currentTabId: 91,
        currentUrl: 'https://portal.example/search',
        currentTitle: 'Search Portal',
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const rootHash = 'ah_step_aim_1';
  const parentAim = 'Aplica filtros de 3 habitaciones y terraza';
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_step_aim_1',
    language: 'es',
    userMessage: parentAim,
    aim: { description: parentAim },
    actionHash: rootHash,
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });

  // Attempt 1 commits initial scroll
  emitPlanStream(brain, [{ tool: 'page.scroll', args: { direction: 'down', amount: 300 } }]);
  assert.equal(registerActions[0].aim, parentAim);

  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_step_aim_1',
      status: 'completed',
      isPureNonVisualData: false,
      primaryDomain: 'interaction-page',
      results: [{ stepId: 's1', action: 'page.scroll', ok: true, summary: 'Scrolled', hasPresentableOutput: false }],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const baseEvent = {
    eventId: 'evt_step_aim_1',
    eventType: 'scroll' as const,
    actionHash: rootHash,
    origin: 'assisted' as const,
    tabId: 91,
    url: 'https://portal.example/search',
    title: 'Search Portal',
    viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 300 },
    target: {
      eid: 'eid_body',
      tag: 'body',
      elementType: 'viewport',
      rect: { x: 500, y: 500, left: 0, top: 0, width: 1280, height: 800 },
    },
    timestamp: Date.now(),
  };

  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_step_aim_1',
      actionHash: rootHash,
      origin: 'assisted',
      frameIndex: 2,
      maxFrames: 2,
      tabId: 91,
      url: baseEvent.url,
      title: baseEvent.title,
      viewport: baseEvent.viewport,
      primaryEvent: baseEvent,
      events: [baseEvent],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    {
      callId: 'frame_step_aim_1',
      imageDataUrl: 'data:image/jpeg;base64,STEP1',
      url: baseEvent.url,
      title: baseEvent.title,
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  // Attempt 1 visual response returns in_progress with concrete nextActions[0].aim -> propagates to attempt 2
  const stepAim2 = 'Pulsar el filtro de 3 habitaciones';
  const longVisualContext1 = `Se muestran los controles de filtros pero aún no está marcado ningún filtro. ${'a'.repeat(260)}`;
  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Filter panel',
        visualContext: longVisualContext1,
        goalStatus: 'in_progress',
        nextActions: [
          {
            tool: 'page.click_at',
            argsJson: JSON.stringify({ x: 240, y: 310 }),
            aim: stepAim2,
          },
        ],
        elements: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(brain.body?.activeGoal?.stepAim, stepAim2);
  assert.equal(commits.length, 2);
  // registerActions[0] = attempt 1 commit, registerActions[1] = attempt 1 rearm, registerActions[2] = attempt 2 commit
  assert.equal(registerActions[2].actionHash, `${rootHash}:try_2`);
  assert.equal(registerActions[2].aim, stepAim2);

  assert.equal(progressEvents.length, 1);
  assert.equal(progressEvents[0].turnId, 'turn_step_aim_1');
  assert.equal(progressEvents[0].rootActionHash, rootHash);
  assert.equal(progressEvents[0].actionHash, rootHash);
  assert.equal(progressEvents[0].aim, parentAim);
  assert.equal(progressEvents[0].stepAim, undefined);
  assert.equal(progressEvents[0].nextStepAim, stepAim2);
  assert.equal(progressEvents[0].attempt, 1);
  assert.ok(progressEvents[0].observedSummary.length <= BRAIN_MAX_PROGRESS_SUMMARY_CHARS);

  const traceIdx1 = eventOrder.indexOf('aim-trace:frame_evaluated:1');
  const commitIdx2 = eventOrder.indexOf('tool-dispatcher.dispatch-task:turn_step_aim_1_try_2');
  const progressIdx1 = eventOrder.indexOf('brain.action-progress:1');
  assert.ok(traceIdx1 >= 0);
  assert.ok(traceIdx1 < commitIdx2);
  assert.ok(traceIdx1 < progressIdx1);

  // Attempt 2 executes & triggers Window 1 -> verifies currentStepAim in prompt, aim-trace.stepAim, and Window 1 action-progress
  const try2Hash = `${rootHash}:try_2`;
  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_step_aim_1_try_2',
      status: 'completed',
      isPureNonVisualData: false,
      primaryDomain: 'interaction-page',
      results: [{ stepId: 's2', action: 'page.click_at', ok: true, summary: 'Clicked 3 rooms', hasPresentableOutput: false }],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const stepResultTrace2 = traces.find((t) => t.stage === 'step_result' && t.attempt === 2);
  assert.equal(stepResultTrace2?.stepAim, stepAim2);

  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_step_aim_2_w1',
      actionHash: try2Hash,
      origin: 'assisted',
      frameIndex: 1,
      maxFrames: 2,
      tabId: 91,
      url: baseEvent.url,
      title: baseEvent.title,
      viewport: baseEvent.viewport,
      primaryEvent: { ...baseEvent, actionHash: try2Hash, eventType: 'click' },
      events: [{ ...baseEvent, actionHash: try2Hash, eventType: 'click' }],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    {
      callId: 'frame_step_aim_2_w1',
      imageDataUrl: 'data:image/jpeg;base64,STEP2_W1',
      url: baseEvent.url,
      title: baseEvent.title,
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const promptTry2 = llmPrompts[llmPrompts.length - 1];
  assert.ok(promptTry2.includes(`"currentStepAim":"${stepAim2}"`));

  // Window 1 in_progress without nextActions -> awaits Window 2 and emits action-progress with stepAim
  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
        targetDescription: '3 rooms filter loading',
        visualContext: 'El filtro de 3 habitaciones está aplicándose; la página aún actualiza.',
        goalStatus: 'in_progress',
        nextActions: [],
        elements: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(progressEvents.length, 2);
  assert.equal(progressEvents[1].attempt, 2);
  assert.equal(progressEvents[1].stepAim, stepAim2);
  assert.equal(progressEvents[1].nextStepAim, undefined);
  assert.equal(
    progressEvents[1].observedSummary,
    'El filtro de 3 habitaciones está aplicándose; la página aún actualiza.',
  );

  const w1TraceIdx2 = eventOrder.indexOf('aim-trace:frame_evaluated:2');
  const w1ProgressIdx2 = eventOrder.indexOf('brain.action-progress:2');
  assert.ok(w1TraceIdx2 >= 0);
  assert.ok(w1TraceIdx2 < w1ProgressIdx2);

  // Window 2 returns in_progress with nextActions[0].aim for the remaining criterion (Terraza)
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_step_aim_2_w2',
      actionHash: try2Hash,
      origin: 'assisted',
      frameIndex: 2,
      maxFrames: 2,
      tabId: 91,
      url: baseEvent.url,
      title: baseEvent.title,
      viewport: baseEvent.viewport,
      primaryEvent: { ...baseEvent, actionHash: try2Hash, eventType: 'click' },
      events: [{ ...baseEvent, actionHash: try2Hash, eventType: 'click' }],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    {
      callId: 'frame_step_aim_2_w2',
      imageDataUrl: 'data:image/jpeg;base64,STEP2_W2',
      url: baseEvent.url,
      title: baseEvent.title,
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const stepAim3 = 'Marcar el filtro de Terraza';
  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
        targetDescription: '3 rooms active, Terrace unchecked',
        visualContext: 'Ya está activo 3 habitaciones, falta marcar el filtro de Terraza.',
        goalStatus: 'in_progress',
        nextActions: [
          {
            tool: 'page.click_at',
            argsJson: JSON.stringify({ x: 240, y: 390 }),
            aim: stepAim3,
          },
        ],
        elements: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(progressEvents.length, 3);
  assert.equal(progressEvents[2].stepAim, stepAim2);
  assert.equal(progressEvents[2].nextStepAim, stepAim3);
  assert.equal(
    progressEvents[2].observedSummary,
    'Ya está activo 3 habitaciones, falta marcar el filtro de Terraza.',
  );
  assert.equal(traces[traces.length - 1].stepAim, stepAim2);
  assert.equal(registerActions[registerActions.length - 1].aim, stepAim3);

  // Rules contract assertions
  assert.ok(BRAIN_VISUAL_EVENT_RULES.VALIDATION.includes('currentStepAim'));
  assert.ok(BRAIN_VISUAL_EVENT_RULES.VALIDATION.includes('nextActions[]'));

  const parsedWithAim = brainVisualEventResponseSchema.parse({
    targetDescription: 'Filter button',
    visualContext: 'Visible filter',
    goalStatus: 'in_progress',
    nextActions: [{ tool: 'page.click_at', argsJson: '{}', aim: 'Click Terrace' }],
    elements: [],
  });
  assert.equal(parsedWithAim.nextActions[0].aim, 'Click Terrace');

  brain.denervate();
});

test('OffscreenBrainUca accumulates multi-scroll pageMemoryByUrl, injects pageMemory and learnedMemories into prompts, and emits brain.page-knowledge on goal completion', () => {
  assert.ok(BRAIN_PLAN_RULES.INPUTS.includes('pageMemory'));
  assert.ok(BRAIN_PLAN_RULES.EXECUTION_MODEL.includes('verifiedAbsent'));
  assert.ok(BRAIN_VISUAL_EVENT_RULES.OBJECTIVE.includes('observedControls[]'));
  assert.ok(BRAIN_VISUAL_EVENT_RULES.VALIDATION.includes('pageMemory'));

  const brain = new OffscreenBrainUca();
  brain.innervate();

  const llmInfers: Array<{ prompt?: string; imageDataUrl?: string }> = [];
  const captures: Array<{ callId: string }> = [];
  const pageKnowledgeEvents: BrainPageKnowledgeEvent[] = [];
  const eventOrder: string[] = [];

  listenSignal<{ prompt?: string; imageDataUrl?: string }>(brain, LlmSignalType.INFER, (v) =>
    llmInfers.push(v),
  );
  listenSignal<{ prompt?: string; imageDataUrl?: string }>(brain, LlmSignalType.STREAM, (v) =>
    llmInfers.push(v),
  );
  listenSignal<{ callId: string }>(brain, ToolDispatcherSignalType.CAPTURE_VISIBLE, (v) =>
    captures.push(v),
  );
  listenSignal<BrainAimTraceEvent>(brain, BrainSignalType.AIM_TRACE, (v) =>
    eventOrder.push(`aim-trace:${v.stage}:${v.attempt}`),
  );
  listenSignal<BrainPageKnowledgeEvent>(brain, BrainSignalType.PAGE_KNOWLEDGE, (v) => {
    pageKnowledgeEvents.push(v);
    eventOrder.push('page-knowledge');
  });
  listenSignal(brain, BrainSignalType.COMPLETED, () => eventOrder.push('completed'));

  emitSignal(brain, BrainSignalType.RESUME, {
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

  const pageUrl = 'https://Catalog.Example.com/items/view/?sort=price#details';
  emitSignal(
    brain,
    ToolDispatcherSignalType.SESSION_UPDATED,
    {
      session: {
        currentWindowId: 1,
        currentTabId: 77,
        currentUrl: pageUrl,
        currentTitle: 'Item Catalog View',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const longLearnedMemories = `[TIER2_LEARNINGS] Filter panel usually sits near top y=0; ${'x'.repeat(700)}`;
  emitSignal(brain, BrainSignalType.MEMORY_SYNCED, {
    tier2Formatted: longLearnedMemories,
    timestamp: Date.now(),
  });

  const rootHash = 'ah_page_mem_1';
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_page_mem_1',
    language: 'en',
    userMessage: 'Check if warranty filter exists on this page',
    aim: { description: 'Verify warranty filter availability across the page' },
    actionHash: rootHash,
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });
  settlePrePlanCapture(brain);
  captures.length = 0;

  emitPlanStream(brain, [{ tool: 'page.scroll', args: { direction: 'down' } }]);

  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_page_mem_1',
      status: 'completed',
      isPureNonVisualData: false,
      primaryDomain: 'interaction-page',
      results: [{ stepId: 's1', action: 'page.scroll', ok: true, summary: 'Scrolled', hasPresentableOutput: false }],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  // Viewport band 1: scrollY = 0 (top)
  const eventBand1 = {
    eventId: 'evt_pm_1',
    eventType: 'scroll' as const,
    actionHash: rootHash,
    origin: 'assisted' as const,
    tabId: 77,
    url: pageUrl,
    title: 'Item Catalog View',
    viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 20 },
    target: {
      eid: 'body',
      tag: 'body',
      elementType: 'scroll',
      rect: { x: 0, y: 0, left: 0, top: 0, width: 1280, height: 800 },
    },
    detail: { scrollY: 20, maxScrollY: 1600, atBottom: false },
    timestamp: Date.now(),
  };

  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_pm_1',
      actionHash: rootHash,
      origin: 'assisted',
      frameIndex: 1,
      maxFrames: 2,
      tabId: 77,
      url: pageUrl,
      title: 'Item Catalog View',
      viewport: eventBand1.viewport,
      primaryEvent: eventBand1,
      events: [eventBand1],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    {
      callId: captures[0].callId,
      imageDataUrl: 'data:image/jpeg;base64,PM_BAND1',
      url: pageUrl,
      title: 'Item Catalog View',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  // Verify [PAGE_EVENT_FRAME] contains bounded learnedMemories
  const framePrompt1 = llmInfers[llmInfers.length - 1].prompt ?? '';
  assert.ok(framePrompt1.includes('[PAGE_EVENT_FRAME]'));
  assert.ok(framePrompt1.includes('learnedMemories'));
  const parsedPrompt1 = JSON.parse(framePrompt1.replace('[PAGE_EVENT_FRAME]\n', '')) as {
    learnedMemories?: string;
  };
  assert.ok(
    (parsedPrompt1.learnedMemories?.length ?? 0) <= BRAIN_MAX_VISUAL_LEARNED_MEMORIES_CHARS,
  );

  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Top filter sidebar',
        visualContext: 'Top filter panel displays Category and Price Range controls.',
        goalStatus: 'in_progress',
        observedControls: ['Category', 'Price Range'],
        verifiedAbsent: ['Brand filter'],
        nextActions: [
          {
            tool: 'page.scroll',
            argsJson: JSON.stringify({ direction: 'down' }),
            aim: 'Inspect lower section for warranty filter',
          },
        ],
        elements: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  const canonicalKey = 'https://catalog.example.com/items/view';
  const memoryKey = 'https://catalog.example.com/items/view?sort=price';
  const entryAfterBand1 = brain.body?.pageMemoryByUrl?.[memoryKey];
  assert.ok(entryAfterBand1);
  assert.equal(entryAfterBand1.reachedTop, true);
  assert.equal(entryAfterBand1.reachedBottom, false);
  assert.deepEqual(entryAfterBand1.observedControls, ['Category', 'Price Range']);
  assert.deepEqual(entryAfterBand1.verifiedAbsent, ['Brand filter']);
  assert.equal(entryAfterBand1.viewportObservations.length, 1);
  assert.equal(entryAfterBand1.viewportObservations[0].scrollY, 0);

  // Attempt 2: scrollY = 1250 -> band 1200, atBottom = true
  const try2Hash = `${rootHash}:try_2`;
  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_page_mem_1_try_2',
      status: 'completed',
      isPureNonVisualData: false,
      primaryDomain: 'interaction-page',
      results: [{ stepId: 's2', action: 'page.scroll', ok: true, summary: 'Scrolled down', hasPresentableOutput: false }],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const eventBand2 = {
    ...eventBand1,
    eventId: 'evt_pm_2',
    actionHash: try2Hash,
    viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 1250 },
    detail: { scrollY: 1250, maxScrollY: 1250, atBottom: true },
  };
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_pm_2',
      actionHash: try2Hash,
      origin: 'assisted',
      frameIndex: 1,
      maxFrames: 2,
      tabId: 77,
      url: pageUrl,
      title: 'Item Catalog View',
      viewport: eventBand2.viewport,
      primaryEvent: eventBand2,
      events: [eventBand2],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    {
      callId: captures[1].callId,
      imageDataUrl: 'data:image/jpeg;base64,PM_BAND2',
      url: pageUrl,
      title: 'Item Catalog View',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  // Verify [PAGE_EVENT_FRAME] on attempt 2 includes pageMemory from band 1
  const framePrompt2 = llmInfers[llmInfers.length - 1].prompt ?? '';
  assert.ok(framePrompt2.includes('"pageMemory"'));
  assert.ok(framePrompt2.includes('Top filter panel displays Category and Price Range controls.'));
  assert.ok(framePrompt2.includes('Brand filter'));

  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Bottom footer section',
        visualContext: 'Footer with Help and Contact links reached; no warranty filter exists.',
        goalStatus: 'achieved',
        observedControls: ['Help', 'category'],
        verifiedAbsent: ['Warranty filter'],
        nextActions: [],
        elements: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  // Both scrollY bands accumulated without overwriting band 1
  const entryAfterBand2 = brain.body?.pageMemoryByUrl?.[memoryKey];
  assert.ok(entryAfterBand2);
  assert.equal(entryAfterBand2.reachedTop, true);
  assert.equal(entryAfterBand2.reachedBottom, true);
  assert.equal(entryAfterBand2.viewportObservations.length, 2);
  assert.equal(entryAfterBand2.viewportObservations[0].scrollY, 0);
  assert.equal(entryAfterBand2.viewportObservations[1].scrollY, 1200);
  assert.deepEqual(entryAfterBand2.observedControls, ['Category', 'Price Range', 'Help']);
  assert.deepEqual(entryAfterBand2.verifiedAbsent, ['Brand filter', 'Warranty filter']);

  // Verify brain.page-knowledge emitted with compact summary, observedControls, verifiedAbsent, ordered after aim-trace
  assert.equal(pageKnowledgeEvents.length, 1);
  assert.equal(pageKnowledgeEvents[0].canonicalUrl, canonicalKey);
  assert.equal(pageKnowledgeEvents[0].hostname, 'catalog.example.com');
  assert.equal(pageKnowledgeEvents[0].reachedTop, true);
  assert.equal(pageKnowledgeEvents[0].reachedBottom, true);
  assert.deepEqual(pageKnowledgeEvents[0].observedControls, ['Category', 'Price Range', 'Help']);
  assert.deepEqual(pageKnowledgeEvents[0].verifiedAbsent, ['Brand filter', 'Warranty filter']);
  assert.ok(pageKnowledgeEvents[0].summary.length <= BRAIN_MAX_PAGE_KNOWLEDGE_SUMMARY_CHARS);
  assert.ok(pageKnowledgeEvents[0].summary.includes('catalog.example.com/items/view'));

  const evalTraceIdx = eventOrder.indexOf('aim-trace:frame_evaluated:2');
  const knowledgeIdx = eventOrder.indexOf('page-knowledge');
  const completedIdx = eventOrder.indexOf('completed');
  assert.ok(evalTraceIdx >= 0);
  assert.ok(evalTraceIdx < completedIdx);
  assert.ok(completedIdx < knowledgeIdx);

  // Subsequent [BRAIN_REQUEST] on same URL includes pageMemory
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_page_mem_2',
    language: 'en',
    userMessage: 'Filter by warranty now',
    actionHash: 'ah_page_mem_2',
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });

  const planPrompt2 = llmInfers[llmInfers.length - 1].prompt ?? '';
  assert.ok(planPrompt2.includes('[BRAIN_REQUEST]'));
  assert.ok(planPrompt2.includes('"pageMemory"'));
  assert.ok(planPrompt2.includes('"scrollY":1200'));
  assert.ok(planPrompt2.includes('Warranty filter'));
  assert.ok(planPrompt2.includes('Price Range'));

  brain.denervate();
});

test('OffscreenBrainUca terminates Window 1 in_progress cleanly as blocked when goal budget is exhausted', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();
  seedGrantedSitePermissions(brain, ['https://budget-exhausted.example']);

  const eventOrder: string[] = [];
  const commits: Array<{ taskId: string }> = [];
  const captures: Array<{ callId: string }> = [];
  const actionProgressEvents: BrainActionProgressResult[] = [];
  const actionPendingEvents: Array<{ actionHash: string; reason?: string }> = [];
  const frameWindowCancels: Array<{ actionHash: string; reason?: string }> = [];
  const aimTraces: BrainAimTraceEvent[] = [];
  const pageKnowledgeEvents: BrainPageKnowledgeEvent[] = [];
  const completed: Array<{ purpose: string; summary: string; result: Record<string, unknown> }> = [];

  listenSignal<{ taskId: string }>(brain, ToolDispatcherSignalType.DISPATCH_TASK, (v) => commits.push(v));
  listenSignal<{ taskId: string }>(brain, ToolDispatcherSignalType.ENQUEUE_TOOL, (v) => commits.push(v));
  listenSignal<{ callId: string }>(brain, ToolDispatcherSignalType.CAPTURE_VISIBLE, (v) => captures.push(v));
  listenSignal<BrainActionProgressResult>(brain, BrainSignalType.ACTION_PROGRESS, (v) =>
    actionProgressEvents.push(v),
  );
  listenSignal<(typeof actionPendingEvents)[number]>(brain, BrainSignalType.ACTION_PENDING, (v) =>
    actionPendingEvents.push(v),
  );
  listenSignal<(typeof frameWindowCancels)[number]>(brain, FrameWindowSignalType.CANCEL, (v) =>
    frameWindowCancels.push(v),
  );
  listenSignal<BrainAimTraceEvent>(brain, BrainSignalType.AIM_TRACE, (v) => {
    aimTraces.push(v);
    eventOrder.push(`aim-trace:${v.stage}:${v.attempt}:${v.goalStatus ?? ''}`);
  });
  listenSignal<BrainPageKnowledgeEvent>(brain, BrainSignalType.PAGE_KNOWLEDGE, (v) => {
    pageKnowledgeEvents.push(v);
  });
  listenSignal<(typeof completed)[number]>(brain, BrainSignalType.COMPLETED, (v) => {
    completed.push(v);
    eventOrder.push('brain.completed');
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
        'page.click_at': {
          name: 'page.click_at',
          description: 'Click element at viewport coordinates',
          inputSchema: {
            type: 'object',
            properties: { x: { type: 'number' }, y: { type: 'number' } },
          },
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

  const pageUrl = 'https://budget-exhausted.example/listings/99';
  emitSignal(
    brain,
    ToolDispatcherSignalType.SESSION_UPDATED,
    {
      session: {
        currentWindowId: 1,
        currentTabId: 99,
        currentUrl: pageUrl,
        currentTitle: 'Listings 99',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const rootHash = 'ah_budget_exhausted_1';
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_budget_1',
    language: 'en',
    userMessage: 'Find balcony photos and price details',
    aim: {
      description: 'Find balcony photos and price details',
      updatedAt: Date.now(),
    },
    limits: {
      maxAttempts: 2,
      ttlMs: 60_000,
    },
    actionHash: rootHash,
    actionHashExpiresAt: Date.now() + 60_000,
    timestamp: Date.now(),
  });
  settlePrePlanCapture(brain);
  captures.length = 0;

  // Attempt 1: scroll and observe partial findings, then retry with page.click_at
  emitPlanStream(brain, [{ tool: 'page.scroll', args: { direction: 'down' } }]);
  assert.equal(commits.length, 1);

  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_budget_1',
      goal: 'Find balcony photos and price details',
      status: 'completed',
      isPureNonVisualData: false,
      primaryDomain: 'interaction-page',
      results: [{ stepId: 's1', action: 'page.scroll', ok: true, summary: 'Scrolled', hasPresentableOutput: false }],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const evt1 = {
    eventId: 'evt_budget_1',
    eventType: 'scroll' as const,
    actionHash: rootHash,
    origin: 'assisted' as const,
    tabId: 99,
    url: pageUrl,
    title: 'Listings 99',
    viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 400 },
    target: {
      eid: 'body',
      tag: 'body',
      elementType: 'scroll',
      rect: { x: 0, y: 0, left: 0, top: 0, width: 1280, height: 800 },
    },
    detail: { scrollY: 400, maxScrollY: 1600, atBottom: false },
    timestamp: Date.now(),
  };

  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_budget_1',
      actionHash: rootHash,
      origin: 'assisted',
      frameIndex: 1,
      maxFrames: 2,
      tabId: 99,
      url: pageUrl,
      title: 'Listings 99',
      viewport: evt1.viewport,
      primaryEvent: evt1,
      events: [evt1],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );

  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    {
      callId: captures[0].callId,
      imageDataUrl: 'data:image/jpeg;base64,BUDGET1',
      url: pageUrl,
      title: 'Listings 99',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Price summary card',
        visualContext: 'Attempt 1 confirmed asking price is 295,000 EUR.',
        goalStatus: 'in_progress',
        observedControls: ['Gallery tab'],
        nextActions: [
          {
            tool: 'page.click_at',
            argsJson: JSON.stringify({ x: 320, y: 240 }),
            aim: 'Open gallery tab for balcony photos',
          },
        ],
        elements: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(commits.length, 2);
  assert.equal(actionProgressEvents.length, 1);
  // Reset progress tracking before attempt 2 evaluation to assert zero fake progress on budget exhaustion
  actionProgressEvents.length = 0;

  const try2Hash = `${rootHash}:try_2`;
  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_budget_1_try_2',
      goal: 'Find balcony photos and price details',
      status: 'completed',
      isPureNonVisualData: false,
      primaryDomain: 'interaction-page',
      results: [{ stepId: 's2', action: 'page.click_at', ok: true, summary: 'Clicked', hasPresentableOutput: false }],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  // Attempt 2 === maxAttempts (2), Window 1 (frameIndex: 1, maxFrames: 2), Gemini still returns in_progress + nextActions
  const evt2 = {
    ...evt1,
    eventId: 'evt_budget_2',
    eventType: 'click' as const,
    actionHash: try2Hash,
  };
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_budget_2',
      actionHash: try2Hash,
      origin: 'assisted',
      frameIndex: 1,
      maxFrames: 2,
      tabId: 99,
      url: pageUrl,
      title: 'Listings 99',
      viewport: evt2.viewport,
      primaryEvent: evt2,
      events: [evt2],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );

  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    {
      callId: captures[1].callId,
      imageDataUrl: 'data:image/jpeg;base64,BUDGET2',
      url: pageUrl,
      title: 'Listings 99',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Gallery modal',
        visualContext: 'Attempt 2 opened gallery modal, balcony image still not shown.',
        goalStatus: 'in_progress',
        observedControls: ['Next photo'],
        nextActions: [
          {
            tool: 'page.click_at',
            argsJson: JSON.stringify({ x: 960, y: 400 }),
            aim: 'Advance to next photo',
          },
        ],
        elements: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(commits.length, 2);
  assert.equal(actionProgressEvents.length, 0);
  assert.equal(actionPendingEvents.length, 0);
  assert.equal(
    frameWindowCancels.some((c) => c.actionHash === try2Hash && c.reason === 'goal_blocked'),
    true,
  );
  assert.equal(completed.length, 1);
  assert.equal(completed[0].purpose, BRAIN_VISUAL_EVENT_PURPOSE);
  assert.equal(completed[0].result.goalStatus, 'blocked');
  assert.equal(completed[0].result.attempts, 2);
  assert.equal(completed[0].result.maxAttempts, 2);
  assert.ok(completed[0].summary.includes('Attempt 1 confirmed asking price is 295,000 EUR.'));
  assert.ok(completed[0].summary.includes('Attempt 2 opened gallery modal, balcony image still not shown.'));
  assert.equal(pageKnowledgeEvents.length, 1);
  assert.ok(
    aimTraces.some((t) => t.stage === 'frame_evaluated' && t.attempt === 2 && t.goalStatus === 'blocked'),
  );
  const blockedTraceIdx = eventOrder.indexOf('aim-trace:frame_evaluated:2:blocked');
  const completedIdx = eventOrder.indexOf('brain.completed');
  assert.ok(blockedTraceIdx >= 0);
  assert.ok(blockedTraceIdx < completedIdx);

  brain.denervate();
});

test('OffscreenBrainUca reproduces pre-captured deadlock recovery: rebinds queued user frame after manual page-changed and runs subsequent turn cleanly', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const ingests: Array<{ event: { origin: string; actionHash: string; url: string } }> = [];
  const captures: Array<{ callId: string }> = [];
  const llmInfers: Array<{ prompt?: string }> = [];
  const failedEvents: Array<{ operation?: string; message?: string }> = [];
  const completed: Array<{ purpose: string; result: Record<string, unknown> }> = [];

  listenSignal<{ event: { origin: string; actionHash: string; url: string } }>(
    brain,
    FrameWindowSignalType.INGEST,
    (v) => ingests.push(v),
  );
  listenSignal<{ callId: string }>(brain, ToolDispatcherSignalType.CAPTURE_VISIBLE, (v) =>
    captures.push(v),
  );
  listenSignal<{ prompt?: string }>(brain, LlmSignalType.INFER, (v) => llmInfers.push(v));
  listenSignal<{ prompt?: string }>(brain, LlmSignalType.STREAM, (v) => llmInfers.push(v));
  listenSignal<(typeof failedEvents)[number]>(brain, BrainSignalType.FAILED, (v) =>
    failedEvents.push(v),
  );
  listenSignal<(typeof completed)[number]>(brain, BrainSignalType.COMPLETED, (v) =>
    completed.push(v),
  );

  emitSignal(brain, BrainSignalType.RESUME, {
    reason: 'pip-opened',
  });

  emitSignal(
    brain,
    ToolDispatcherSignalType.TOOLS_UPDATED,
    {
      domainTools: {},
      toolsByName: {
        capture_visible: {
          name: 'capture_visible',
          description: 'Capture visible tab',
          inputSchema: { type: 'object', properties: {} },
          domain: 'navigation',
          executor: 'navigation',
          resource: 'navigation',
          readOnly: true,
        },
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

  const t0 = Date.now() - 2_000;
  const searchUrl = 'https://portal.example/search';
  const resultsUrl = 'https://portal.example/results?city=madrid';

  emitSignal(
    brain,
    ToolDispatcherSignalType.SESSION_UPDATED,
    {
      session: {
        currentWindowId: 1,
        currentTabId: 88,
        currentUrl: searchUrl,
        currentTitle: 'Search Home',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: t0,
      },
      timestamp: t0,
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const hash = 'ah_deadlock_repro_1';
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_deadlock_1',
    language: 'es',
    userMessage: 'Comprueba los resultados cargados',
    aim: { description: 'Leer los resultados de búsqueda en Madrid' },
    actionHash: hash,
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: t0,
  });
  settlePrePlanCapture(brain);
  captures.length = 0;

  emitPlanStream(brain, [{ tool: 'capture_visible', args: {} }]);

  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_deadlock_1',
      goal: 'Leer los resultados de búsqueda en Madrid',
      status: 'completed',
      isPureNonVisualData: false,
      primaryDomain: 'navigation',
      results: [
        {
          stepId: 's1',
          action: 'capture_visible',
          ok: true,
          summary: 'Captured screen',
          hasPresentableOutput: true,
        },
      ],
      timestamp: t0 + 100,
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  // Trigger a second pre-captured turn scenario cleanly where results carry imageDataUrl at ToolDispatcher.TASK_COMPLETED
  const hash2 = 'ah_deadlock_repro_2';
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_deadlock_2',
    language: 'es',
    userMessage: 'Analiza la página de resultados',
    aim: { description: 'Leer listado de pisos en Madrid' },
    actionHash: hash2,
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: t0 + 120,
  });
  settlePrePlanCapture(brain);
  captures.length = 0;
  emitPlanStream(brain, [{ tool: 'capture_visible', args: {} }]);
  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_deadlock_2',
      goal: 'Leer listado de pisos en Madrid',
      status: 'completed',
      isPureNonVisualData: false,
      primaryDomain: 'navigation',
      lastStepResult: {
        tool: 'capture_visible',
        args: {},
        result: { imageDataUrl: 'data:image/jpeg;base64,PRECAP2' },
        summary: 'Captured screen',
        isReadAnalysis: true,
        isNavigationAction: false,
      },
      results: [
        {
          stepId: 's2',
          action: 'capture_visible',
          ok: true,
          summary: 'Captured screen',
          data: { imageDataUrl: 'data:image/jpeg;base64,PRECAP2' },
          hasPresentableOutput: true,
        },
      ],
      timestamp: t0 + 140,
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  assert.equal(brain.body?.llmMode, 'visual_event');

  // Navigation completes with source: 'manual' while activeGoal is active
  const tNav = Date.now();
  emitSignal(
    brain,
    ToolDispatcherSignalType.PAGE_CHANGED,
    {
      tabId: 88,
      windowId: 1,
      url: resultsUrl,
      title: 'Madrid Results',
      source: 'manual',
      summary: 'Loaded results',
      session: {
        currentWindowId: 1,
        currentTabId: 88,
        currentUrl: resultsUrl,
        currentTitle: 'Madrid Results',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: tNav,
      },
      timestamp: tNav,
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  // buildPageChangedLoadEvent binds origin: 'assisted' and activeGoal.actionHash even on source: 'manual'
  assert.equal(ingests.length, 1);
  assert.equal(ingests[0].event.origin, 'assisted');
  assert.equal(ingests[0].event.actionHash, hash2);

  // Queued passive user frame arrives for new resultsUrl while pre-captured visual_event is still in flight
  const userFrameEvent = {
    eventId: 'evt_user_queued',
    eventType: 'focus' as const,
    actionHash: 'nav_user_88',
    origin: 'user' as const,
    tabId: 88,
    url: resultsUrl,
    title: 'Madrid Results',
    viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
    target: {
      eid: 'body',
      tag: 'body',
      elementType: 'focus',
      rect: { x: 0, y: 0, left: 0, top: 0, width: 1280, height: 800 },
    },
    timestamp: tNav + 50,
  };
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_queued_user_1',
      actionHash: 'nav_user_88',
      origin: 'user',
      frameIndex: 1,
      maxFrames: 1,
      tabId: 88,
      url: resultsUrl,
      title: 'Madrid Results',
      viewport: userFrameEvent.viewport,
      primaryEvent: userFrameEvent,
      events: [userFrameEvent],
      timestamp: tNav + 50,
    },
    'offscreen-brain:offscreen-frame-window',
  );
  assert.equal(brain.body?.queuedVisualFrame?.frameId, 'frame_queued_user_1');

  // Pre-captured LLM response finishes late (stale vs resultsUrl) -> rebinds queued frame & captures live resultsUrl
  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Old search page',
        visualContext: 'Página inicial antes de navegar.',
        goalStatus: 'in_progress',
        nextActions: [],
        elements: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(failedEvents.length, 0);
  assert.equal(brain.body?.activeGoal?.actionHash, hash2);
  assert.equal(brain.body?.activeVisualFrame?.frameId, 'frame_queued_user_1');
  assert.equal(brain.body?.activeVisualFrame?.actionHash, hash2);
  assert.equal(brain.body?.activeVisualFrame?.origin, 'assisted');
  assert.equal(captures.length, 1);
  assert.equal(captures[0].callId, 'frame_queued_user_1');

  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    {
      callId: 'frame_queued_user_1',
      imageDataUrl: 'data:image/jpeg;base64,RESULTS_LIVE',
      url: resultsUrl,
      title: 'Madrid Results',
      timestamp: tNav + 100,
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Madrid property list',
        visualContext: 'Se muestran 24 pisos disponibles en Madrid.',
        goalStatus: 'achieved',
        nextActions: [],
        elements: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(failedEvents.length, 0);
  assert.equal(completed.length, 1);
  assert.equal(completed[0].result.goalStatus, 'achieved');
  assert.equal(brain.body?.taskPhase, 'idle');
  assert.equal(brain.body?.activeGoal, null);

  // Subsequent brain.turn runs cleanly without deadlock
  const inferCountBeforeNextTurn = llmInfers.length;
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_after_deadlock_recovery',
    language: 'es',
    userMessage: 'Haz scroll para ver más pisos',
    actionHash: 'ah_next_clean',
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });
  assert.equal(llmInfers.length, inferCountBeforeNextTurn + 1);
  assert.equal(brain.body?.activeTurn?.turnId, 'turn_after_deadlock_recovery');

  brain.denervate();
});

test('OffscreenBrainUca immediately preempts validating activeGoal on incoming brain.turn when llmMode is idle', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const llmInfers: Array<{ prompt?: string; intent?: string; imageDataUrl?: string }> = [];
  const frameWindowCancels: Array<{ reason?: string }> = [];
  const aimTraces: BrainAimTraceEvent[] = [];
  const cancelledEvents: Array<{
    reason?: string;
    preemptedGoal?: {
      aim: string;
      rootActionHash: string;
      attempts: number;
      maxAttempts: number;
      hostname?: string;
    };
  }> = [];
  const order: string[] = [];
  listenSignal<{ prompt?: string; intent?: string; imageDataUrl?: string }>(
    brain,
    LlmSignalType.INFER,
    (v) => llmInfers.push(v),
  );
  listenSignal<{ prompt?: string; intent?: string; imageDataUrl?: string }>(
    brain,
    LlmSignalType.STREAM,
    (v) => llmInfers.push(v),
  );
  listenSignal<{ reason?: string }>(brain, FrameWindowSignalType.CANCEL, (v) =>
    frameWindowCancels.push(v),
  );
  listenSignal<BrainAimTraceEvent>(brain, BrainSignalType.AIM_TRACE, (v) => {
    aimTraces.push(v);
    order.push(`aim-trace:${v.stage}`);
  });
  listenSignal<(typeof cancelledEvents)[number]>(brain, BrainSignalType.CANCELLED, (v) => {
    cancelledEvents.push(v);
    order.push(`cancelled:${v.reason ?? ''}`);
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
        currentTabId: 55,
        currentUrl: 'https://listings.example/search',
        currentTitle: 'Search',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_old_validating',
    language: 'es',
    userMessage: 'Baja un poco',
    actionHash: 'ah_old_validating',
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });
  settlePrePlanCapture(brain);
  emitPlanStream(brain, [{ tool: 'page.scroll', args: { direction: 'down' } }]);
  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_old_validating',
      goal: 'Baja un poco',
      status: 'completed',
      isPureNonVisualData: false,
      primaryDomain: 'interaction-page',
      results: [{ stepId: 's1', action: 'page.scroll', ok: true, summary: 'Scrolled', hasPresentableOutput: false }],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  assert.equal(brain.body?.taskPhase, 'validating');
  assert.equal(brain.body?.llmMode, 'idle');
  assert.equal(llmInfers.length, 1);

  // Incoming turn preempts validating activeGoal immediately and emits preempted aim-trace before brain.cancelled
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_new_preempt',
    language: 'es',
    userMessage: 'Mejor busca pisos en Valencia',
    actionHash: 'ah_new_preempt',
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });
  settlePrePlanCapture(brain);

  assert.equal(llmInfers.length, 2);
  assert.equal(brain.body?.taskPhase, 'planning');
  assert.equal(brain.body?.activeTurn?.turnId, 'turn_new_preempt');
  assert.equal(brain.body?.activeGoal, null);
  assert.equal(brain.body?.pendingTurnQueue?.length, 0);
  assert.equal(
    frameWindowCancels.some((c) => c.reason === 'superseded_by_turn'),
    true,
  );
  assert.equal(
    aimTraces.some(
      (t) =>
        t.stage === 'preempted' &&
        t.goalStatus === 'preempted' &&
        t.stepSummary === 'superseded_by_turn' &&
        t.rootActionHash === 'ah_old_validating',
    ),
    true,
  );
  assert.equal(cancelledEvents.length, 1);
  assert.equal(cancelledEvents[0].reason, 'superseded_by_turn');
  assert.equal(cancelledEvents[0].preemptedGoal?.rootActionHash, 'ah_old_validating');
  assert.equal(cancelledEvents[0].preemptedGoal?.aim, 'Baja un poco');
  assert.equal(cancelledEvents[0].preemptedGoal?.attempts, 1);
  assert.equal(cancelledEvents[0].preemptedGoal?.hostname, 'listings.example');
  const preemptTraceIdx = order.indexOf('aim-trace:preempted');
  const preemptCancelIdx = order.indexOf('cancelled:superseded_by_turn');
  assert.ok(preemptTraceIdx >= 0 && preemptCancelIdx > preemptTraceIdx);

  brain.denervate();
});

test('OffscreenBrainUca immediately preempts in-flight visual_event on incoming brain.turn with friction telemetry, while queueing during hasActivePersistentWrite', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const commits: Array<{ taskId: string }> = [];
  const captures: Array<{ callId: string }> = [];
  const llmInfers: Array<{ prompt?: string; intent?: string }> = [];
  const llmCancels: Array<{ reason?: string }> = [];
  const completed: Array<{ purpose: string }> = [];
  const aimTraces: BrainAimTraceEvent[] = [];
  const cancelledEvents: Array<{
    reason?: string;
    preemptedGoal?: {
      aim: string;
      rootActionHash: string;
      attempts: number;
      maxAttempts: number;
      hostname?: string;
    };
  }> = [];
  const frameWindowCancels: Array<{ actionHash?: string; reason?: string }> = [];
  const order: string[] = [];

  listenSignal<{ taskId: string }>(brain, ToolDispatcherSignalType.DISPATCH_TASK, (v) => commits.push(v));
  listenSignal<{ taskId: string }>(brain, ToolDispatcherSignalType.ENQUEUE_TOOL, (v) => commits.push(v));
  listenSignal<{ callId: string }>(brain, ToolDispatcherSignalType.CAPTURE_VISIBLE, (v) =>
    captures.push(v),
  );
  listenSignal<{ prompt?: string; intent?: string }>(brain, LlmSignalType.INFER, (v) =>
    llmInfers.push(v),
  );
  listenSignal<{ prompt?: string; intent?: string }>(brain, LlmSignalType.STREAM, (v) =>
    llmInfers.push(v),
  );
  listenSignal<{ reason?: string }>(brain, LlmSignalType.CANCEL, (v) => llmCancels.push(v));
  listenSignal<{ purpose: string }>(brain, BrainSignalType.COMPLETED, (v) => completed.push(v));
  listenSignal<BrainAimTraceEvent>(brain, BrainSignalType.AIM_TRACE, (v) => {
    aimTraces.push(v);
    order.push(`aim-trace:${v.stage}`);
  });
  listenSignal<(typeof cancelledEvents)[number]>(brain, BrainSignalType.CANCELLED, (v) => {
    cancelledEvents.push(v);
    order.push(`cancelled:${v.reason ?? ''}`);
  });
  listenSignal<{ actionHash?: string; reason?: string }>(brain, FrameWindowSignalType.CANCEL, (v) =>
    frameWindowCancels.push(v),
  );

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
        save_user_data: {
          name: 'save_user_data',
          description: 'Save user data',
          inputSchema: { type: 'object', properties: { collection: { type: 'string' } } },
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

  const pageUrl = 'https://listings.example/madrid';
  emitSignal(
    brain,
    ToolDispatcherSignalType.SESSION_UPDATED,
    {
      session: {
        currentWindowId: 1,
        currentTabId: 66,
        currentUrl: pageUrl,
        currentTitle: 'Madrid Listings',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const hash = 'ah_visual_flight_1';
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_visual_1',
    language: 'es',
    userMessage: 'Busca terraza en el anuncio',
    aim: { description: 'Comprobar si tiene terraza' },
    actionHash: hash,
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });
  settlePrePlanCapture(brain);
  captures.length = 0;

  emitPlanStream(brain, [{ tool: 'page.scroll', args: { direction: 'down' } }]);
  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_visual_1',
      goal: 'Comprobar si tiene terraza',
      status: 'completed',
      isPureNonVisualData: false,
      primaryDomain: 'interaction-page',
      results: [{ stepId: 's1', action: 'page.scroll', ok: true, summary: 'Scrolled', hasPresentableOutput: false }],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const evt = {
    eventId: 'evt_vf_1',
    eventType: 'scroll' as const,
    actionHash: hash,
    origin: 'assisted' as const,
    tabId: 66,
    url: pageUrl,
    title: 'Madrid Listings',
    viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 400 },
    target: {
      eid: 'body',
      tag: 'body',
      elementType: 'scroll',
      rect: { x: 0, y: 0, left: 0, top: 0, width: 1280, height: 800 },
    },
    timestamp: Date.now(),
  };
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_vf_1',
      actionHash: hash,
      origin: 'assisted',
      frameIndex: 1,
      maxFrames: 2,
      tabId: 66,
      url: pageUrl,
      title: 'Madrid Listings',
      viewport: evt.viewport,
      primaryEvent: evt,
      events: [evt],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    {
      callId: captures[0].callId,
      imageDataUrl: 'data:image/jpeg;base64,VF1',
      url: pageUrl,
      title: 'Madrid Listings',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  assert.equal(brain.body?.llmMode, 'visual_event');
  assert.equal(llmInfers.length, 2);

  // Part A: New turn arrives while llmMode === 'visual_event' -> PREEMPTS IMMEDIATELY (queue stays empty)
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_preempt_during_visual',
    language: 'es',
    userMessage: 'Cambia la búsqueda a Barcelona',
    actionHash: 'ah_preempt_during_visual',
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });
  assert.equal(brain.body?.pendingTurnQueue?.length, 0);
  assert.equal(brain.body?.activeTurn?.turnId, 'turn_preempt_during_visual');
  assert.equal(brain.body?.taskPhase, 'planning');
  assert.equal(brain.body?.activeGoal, null);
  assert.equal(brain.body?.activeVisualFrame, null);
  assert.equal(brain.body?.queuedVisualFrame, null);
  assert.equal(
    frameWindowCancels.some((c) => c.reason === 'superseded_by_turn'),
    true,
  );
  assert.equal(
    aimTraces.some(
      (t) =>
        t.stage === 'preempted' &&
        t.goalStatus === 'preempted' &&
        t.stepSummary === 'superseded_by_turn' &&
        t.rootActionHash === hash,
    ),
    true,
  );
  assert.equal(cancelledEvents.length, 1);
  assert.equal(cancelledEvents[0].preemptedGoal?.aim, 'Comprobar si tiene terraza');
  assert.equal(cancelledEvents[0].preemptedGoal?.rootActionHash, hash);
  assert.equal(cancelledEvents[0].preemptedGoal?.attempts, 1);
  assert.equal(cancelledEvents[0].preemptedGoal?.hostname, 'listings.example');
  assert.ok(order.indexOf('aim-trace:preempted') < order.indexOf('cancelled:superseded_by_turn'));
  assert.equal(llmCancels.length, 1);

  settlePrePlanCapture(brain);
  assert.equal(llmInfers.length, 3);
  assert.equal(brain.body?.llmMode, 'turn_plan');

  // Part B: Stream a persistent write (persistOnCancel: true) and verify an incoming turn QUEUES instead of preempting
  emitPlanStream(brain, [{ tool: 'save_user_data', args: { collection: 'requirements' } }]);
  assert.equal(brain.body?.activeTaskHasPersistentTool, true);

  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_queued_by_persist',
    language: 'es',
    userMessage: 'Ahora busca pisos en Sevilla',
    actionHash: 'ah_queued_persist',
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });
  assert.equal(brain.body?.activeTurn?.turnId, 'turn_preempt_during_visual');
  assert.equal(brain.body?.pendingTurnQueue?.length, 1);
  assert.equal(brain.body?.pendingTurnQueue?.[0].turnId, 'turn_queued_by_persist');
  assert.equal(commits.length, 2);
  assert.equal(completed.length, 0);

  brain.denervate();
});

test('OffscreenBrainUca separates pageMemoryByUrl across query filters while ignoring tracking params/hashes, and validates visualFindings up to BRAIN_MAX_GOAL_ATTEMPTS', () => {
  assert.equal(BRAIN_MAX_GOAL_ATTEMPTS, 10);
  const validGoal = brainActiveGoalSchema.safeParse({
    turnId: 'turn_schema_1',
    goal: 'Check all filters',
    language: 'en',
    rootActionHash: 'root_1',
    actionHash: 'root_1',
    expiresAt: Date.now() + 60_000,
    attempt: 10,
    maxAttempts: BRAIN_MAX_GOAL_ATTEMPTS,
    lastActionsSummary: 'page.scroll({})',
    awaitingValidation: false,
    visualFindings: Array.from({ length: BRAIN_MAX_GOAL_ATTEMPTS }, (_, idx) => `Finding ${idx + 1}`),
  });
  assert.equal(validGoal.success, true);

  const tooManyFindings = brainActiveGoalSchema.safeParse({
    turnId: 'turn_schema_2',
    goal: 'Check all filters',
    language: 'en',
    rootActionHash: 'root_2',
    actionHash: 'root_2',
    expiresAt: Date.now() + 60_000,
    attempt: 10,
    maxAttempts: BRAIN_MAX_GOAL_ATTEMPTS,
    lastActionsSummary: 'page.scroll({})',
    awaitingValidation: false,
    visualFindings: Array.from(
      { length: BRAIN_MAX_GOAL_ATTEMPTS + 1 },
      (_, idx) => `Finding ${idx + 1}`,
    ),
  });
  assert.equal(tooManyFindings.success, false);

  const brain = new OffscreenBrainUca();
  brain.innervate();

  const llmInfers: Array<{ prompt?: string }> = [];
  listenSignal<{ prompt?: string }>(brain, LlmSignalType.INFER, (v) => llmInfers.push(v));
  listenSignal<{ prompt?: string }>(brain, LlmSignalType.STREAM, (v) => llmInfers.push(v));

  emitSignal(brain, BrainSignalType.RESUME, {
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

  // Seed assisted hostname context for portal.example so passive frames on its query variants pass the Vision gate
  const urlRooms2 = 'https://portal.example/list?rooms=2&utm_source=ads#top';
  emitSignal(
    brain,
    ToolDispatcherSignalType.PAGE_CHANGED,
    {
      tabId: 0,
      windowId: 1,
      url: urlRooms2,
      title: 'Rooms 2',
      source: 'assisted',
      summary: 'Loaded Rooms 2.',
      session: {
        currentWindowId: 1,
        currentTabId: null,
        currentUrl: urlRooms2,
        currentTitle: 'Rooms 2',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_q_2',
      actionHash: 'nav_q_2',
      origin: 'user',
      frameIndex: 1,
      maxFrames: 1,
      tabId: 0,
      url: urlRooms2,
      title: 'Rooms 2',
      viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
      primaryEvent: {
        eventId: 'evt_q_2',
        eventType: 'focus',
        actionHash: 'nav_q_2',
        origin: 'user',
        tabId: 0,
        url: urlRooms2,
        title: 'Rooms 2',
        viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
        target: {
          eid: 'body',
          tag: 'body',
          elementType: 'focus',
          rect: { x: 0, y: 0, left: 0, top: 0, width: 1280, height: 800 },
        },
        timestamp: Date.now(),
      },
      events: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
        targetDescription: '2-room listings',
        visualContext: 'Showing 12 apartments with 2 bedrooms.',
        goalStatus: 'none',
        observedControls: ['2 bedrooms active'],
        nextActions: [],
        elements: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  // Passive frame on ?rooms=3#bottom -> separate key
  const urlRooms3 = 'https://portal.example/list?rooms=3&fbclid=xyz#bottom';
  emitSignal(
    brain,
    ToolDispatcherSignalType.SESSION_UPDATED,
    {
      session: {
        currentWindowId: 1,
        currentTabId: null,
        currentUrl: urlRooms3,
        currentTitle: 'Rooms 3',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_q_3',
      actionHash: 'nav_q_3',
      origin: 'user',
      frameIndex: 1,
      maxFrames: 1,
      tabId: 0,
      url: urlRooms3,
      title: 'Rooms 3',
      viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
      primaryEvent: {
        eventId: 'evt_q_3',
        eventType: 'focus',
        actionHash: 'nav_q_3',
        origin: 'user',
        tabId: 0,
        url: urlRooms3,
        title: 'Rooms 3',
        viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
        target: {
          eid: 'body',
          tag: 'body',
          elementType: 'focus',
          rect: { x: 0, y: 0, left: 0, top: 0, width: 1280, height: 800 },
        },
        timestamp: Date.now(),
      },
      events: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
        targetDescription: '3-room listings',
        visualContext: 'Showing 5 apartments with 3 bedrooms.',
        goalStatus: 'none',
        observedControls: ['3 bedrooms active'],
        nextActions: [],
        elements: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  const key2 = 'https://portal.example/list?rooms=2';
  const key3 = 'https://portal.example/list?rooms=3';
  assert.ok(brain.body?.pageMemoryByUrl?.[key2]);
  assert.ok(brain.body?.pageMemoryByUrl?.[key3]);
  assert.ok(
    brain.body?.pageMemoryByUrl?.[key2]?.viewportObservations[0].summary.includes('2 bedrooms'),
  );
  assert.ok(
    brain.body?.pageMemoryByUrl?.[key3]?.viewportObservations[0].summary.includes('3 bedrooms'),
  );

  // Hash-only difference on ?rooms=3 reuses pageMemory for ?rooms=3 and preserves lastVisualContext
  emitSignal(
    brain,
    ToolDispatcherSignalType.SESSION_UPDATED,
    {
      session: {
        currentWindowId: 1,
        currentTabId: null,
        currentUrl: 'https://portal.example/list?rooms=3#filters',
        currentTitle: 'Rooms 3',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_hash_check',
    language: 'en',
    userMessage: 'How many 3-bedroom apartments are shown?',
    actionHash: 'ah_hash_check',
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });
  const planPrompt = llmInfers[llmInfers.length - 1].prompt ?? '';
  assert.ok(planPrompt.includes('Showing 5 apartments with 3 bedrooms.'));
  assert.ok(planPrompt.includes('"visualContext"'));

  brain.denervate();
});

test('OffscreenBrainUca gates passive origin=user frames on unrelated tabs/hosts while allowing assisted tabs, hostnames, taskAim, and storage events', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const captures: Array<{ callId: string }> = [];
  const llmInfers: Array<{ prompt?: string; intent?: string }> = [];
  listenSignal<{ callId: string }>(brain, ToolDispatcherSignalType.CAPTURE_VISIBLE, (v) =>
    captures.push(v),
  );
  listenSignal<{ prompt?: string; intent?: string }>(brain, LlmSignalType.INFER, (v) =>
    llmInfers.push(v),
  );
  listenSignal<{ prompt?: string; intent?: string }>(brain, LlmSignalType.STREAM, (v) =>
    llmInfers.push(v),
  );

  emitSignal(brain, BrainSignalType.RESUME, {
    reason: 'pip-opened',
  });
  emitSignal(
    brain,
    ToolDispatcherSignalType.SESSION_UPDATED,
    {
      session: {
        currentWindowId: 1,
        currentTabId: 901,
        currentUrl: 'https://mail.unrelated.example/inbox',
        currentTitle: 'Inbox',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  // 1) Passive user click on unrelated tab/host with no activeGoal and no taskAim -> DROPPED
  const unrelatedEvt = {
    eventId: 'evt_unrelated_1',
    eventType: 'click' as const,
    actionHash: 'user_unrelated_1',
    origin: 'user' as const,
    tabId: 901,
    url: 'https://mail.unrelated.example/inbox',
    title: 'Inbox',
    viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
    target: {
      eid: 'btn_mail',
      tag: 'button',
      elementType: 'button',
      rect: { x: 100, y: 100, left: 80, top: 80, width: 60, height: 30 },
    },
    timestamp: Date.now(),
  };
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_unrelated_1',
      actionHash: 'user_unrelated_1',
      origin: 'user',
      frameIndex: 1,
      maxFrames: 1,
      tabId: 901,
      url: unrelatedEvt.url,
      title: 'Inbox',
      viewport: unrelatedEvt.viewport,
      primaryEvent: unrelatedEvt,
      events: [unrelatedEvt],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  assert.equal(captures.length, 0);
  assert.equal(llmInfers.length, 0);
  assert.equal(brain.body?.activeVisualFrame ?? null, null);

  // 2) Assisted navigation records tab 902 + hostname portal.assisted.example -> passive user frame on same host passes
  emitSignal(
    brain,
    ToolDispatcherSignalType.PAGE_CHANGED,
    {
      tabId: 902,
      windowId: 1,
      url: 'https://portal.assisted.example/list',
      title: 'Portal List',
      source: 'assisted',
      summary: 'Loaded Portal List.',
      session: {
        currentWindowId: 1,
        currentTabId: 902,
        currentUrl: 'https://portal.assisted.example/list',
        currentTitle: 'Portal List',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  assert.equal(brain.body?.assistedTabIds?.includes(902), true);
  assert.equal(brain.body?.assistedHostnames?.includes('portal.assisted.example'), true);

  const assistedHostEvt = {
    ...unrelatedEvt,
    eventId: 'evt_assisted_host_1',
    actionHash: 'user_assisted_host_1',
    tabId: 999,
    url: 'https://portal.assisted.example/detail/42',
    title: 'Detail 42',
  };
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_assisted_host_1',
      actionHash: 'user_assisted_host_1',
      origin: 'user',
      frameIndex: 1,
      maxFrames: 1,
      tabId: 999,
      url: assistedHostEvt.url,
      title: 'Detail 42',
      viewport: assistedHostEvt.viewport,
      primaryEvent: assistedHostEvt,
      events: [assistedHostEvt],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  assert.equal(captures.length, 1);
  assert.equal(captures[0].callId, 'frame_assisted_host_1');

  brain.denervate();
});

test('OffscreenBrainUca runs pre-plan CAPTURE_VISIBLE attaching imageDataUrl to [BRAIN_REQUEST], falls back to text-only on failure, and includes aim on tool=none', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const captures: Array<{ callId: string }> = [];
  const llmInfers: Array<{ prompt?: string; intent?: string; imageDataUrl?: string }> = [];
  const completed: Array<{ tool: string; result: Record<string, unknown> }> = [];

  listenSignal<{ callId: string }>(brain, ToolDispatcherSignalType.CAPTURE_VISIBLE, (v) =>
    captures.push(v),
  );
  listenSignal<{ prompt?: string; intent?: string; imageDataUrl?: string }>(
    brain,
    LlmSignalType.INFER,
    (v) => llmInfers.push(v),
  );
  listenSignal<{ prompt?: string; intent?: string; imageDataUrl?: string }>(
    brain,
    LlmSignalType.STREAM,
    (v) => llmInfers.push(v),
  );
  listenSignal<(typeof completed)[number]>(brain, BrainSignalType.COMPLETED, (v) =>
    completed.push(v),
  );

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
        currentTabId: 404,
        currentUrl: 'https://listings.example/p/404',
        currentTitle: 'Listing 404',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  // 1) Visible HTTP page with no fresh visual -> emits CAPTURE_VISIBLE before llm.infer
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_preplan_ok',
    language: 'es',
    userMessage: '¿Cuántas habitaciones tiene este piso?',
    aim: { description: 'Leer el número de habitaciones del anuncio actual' },
    actionHash: 'ah_preplan_ok',
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });
  assert.equal(captures.length, 1);
  assert.ok(captures[0].callId.startsWith('preplan_turn_preplan_ok_'));
  assert.equal(llmInfers.length, 0);
  assert.equal(brain.body?.taskPhase, 'planning');
  assert.equal(brain.body?.llmMode, 'idle');

  // Concurrent assisted FRAME_READY while activePrePlanCaptureCallId is active queues instead of colliding
  const concurrentEvt = {
    eventId: 'evt_concurrent_1',
    eventType: 'focus' as const,
    actionHash: 'ah_other',
    origin: 'assisted' as const,
    tabId: 404,
    url: 'https://listings.example/p/404',
    title: 'Listing 404',
    viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
    target: { eid: 'body', tag: 'body', elementType: 'focus', rect: { x: 0, y: 0, left: 0, top: 0, width: 1280, height: 800 } },
    timestamp: Date.now(),
  };
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_concurrent_1',
      actionHash: 'ah_other',
      origin: 'assisted',
      frameIndex: 1,
      maxFrames: 1,
      tabId: 404,
      url: concurrentEvt.url,
      title: 'Listing 404',
      viewport: concurrentEvt.viewport,
      primaryEvent: concurrentEvt,
      events: [concurrentEvt],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  assert.equal(captures.length, 1);
  assert.equal(brain.body?.queuedVisualFrame?.frameId, 'frame_concurrent_1');

  // Pre-plan VISUAL_CAPTURED attaches imageDataUrl onto [BRAIN_REQUEST] llm.infer
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    {
      callId: captures[0].callId,
      imageDataUrl: 'data:image/jpeg;base64,PREPLAN_MULTIMODAL',
      url: 'https://listings.example/p/404',
      title: 'Listing 404',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  assert.equal(llmInfers.length, 1);
  assert.equal(llmInfers[0].imageDataUrl, 'data:image/jpeg;base64,PREPLAN_MULTIMODAL');
  assert.equal(llmInfers[0].intent, LlmIntent.TOOLING);
  assert.equal(brain.body?.activePrePlanCaptureCallId, null);

  // Returning tool='none' with explicit aim surfaces aim inside result alongside skipped: true
  emitPlanStream(brain, [{ tool: 'none', args: {} }]);
  assert.equal(completed.length, 1);
  assert.equal(completed[0].tool, 'none');
  assert.equal(completed[0].result.skipped, true);
  assert.equal(completed[0].result.aim, 'Leer el número de habitaciones del anuncio actual');

  // Clear queued frame before testing fallback
  emitSignal(brain, BrainSignalType.CANCEL, { reason: 'reset' });

  // 2) VISUAL_CAPTURE_FAILED falls back cleanly to text-only [BRAIN_REQUEST] llm.infer
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_preplan_fail',
    language: 'es',
    userMessage: 'Baja un poco en el anuncio',
    actionHash: 'ah_preplan_fail',
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });
  const failCallId = brain.body?.activePrePlanCaptureCallId ?? '';
  assert.ok(failCallId.startsWith('preplan_turn_preplan_fail_'));
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURE_FAILED,
    {
      callId: failCallId,
      message: 'Capture timed out',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  assert.equal(llmInfers.length, 2);
  assert.equal('imageDataUrl' in llmInfers[1], false);
  assert.equal(brain.body?.activePrePlanCaptureCallId, null);
  assert.equal(brain.body?.llmMode, 'turn_plan');

  brain.denervate();
});

test('OffscreenBrainUca applies tiered Vision intent: FAST on Window 1 / Window 2 / attempt 2 / attempt 5+ / passive frames and REASONING on attempt 3..4, validate_, refresh_, and isPendingResolution', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const captures: Array<{ callId: string }> = [];
  const llmInfers: Array<{ prompt?: string; intent?: string }> = [];
  listenSignal<{ callId: string }>(brain, ToolDispatcherSignalType.CAPTURE_VISIBLE, (v) =>
    captures.push(v),
  );
  listenSignal<{ prompt?: string; intent?: string }>(brain, LlmSignalType.INFER, (v) =>
    llmInfers.push(v),
  );
  listenSignal<{ prompt?: string; intent?: string }>(brain, LlmSignalType.STREAM, (v) =>
    llmInfers.push(v),
  );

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
  const pageUrl = 'https://tiered.example/flat/1';
  emitSignal(
    brain,
    ToolDispatcherSignalType.PAGE_CHANGED,
    {
      tabId: 505,
      windowId: 1,
      url: pageUrl,
      title: 'Tiered Flat 1',
      source: 'assisted',
      summary: 'Loaded Tiered Flat 1.',
      session: {
        currentWindowId: 1,
        currentTabId: 505,
        currentUrl: pageUrl,
        currentTitle: 'Tiered Flat 1',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const hash = 'ah_tiered_1';
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_tiered_1',
    language: 'es',
    userMessage: 'Comprueba si tiene piscina',
    aim: { description: 'Verificar si tiene piscina' },
    actionHash: hash,
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });
  settlePrePlanCapture(brain);
  captures.length = 0;

  emitPlanStream(brain, [{ tool: 'page.scroll', args: { direction: 'down' } }]);
  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_tiered_1',
      goal: 'Verificar si tiene piscina',
      status: 'completed',
      results: [
        {
          callId: 's1',
          tool: 'page.scroll',
          ok: true,
          summary: 'Scrolled',
          readOnly: false,
          isNavigationAction: false,
        },
      ],
      isPureNonVisualData: false,
      allStepsFailed: false,
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const baseEvt = {
    eventId: 'evt_t1',
    eventType: 'scroll' as const,
    actionHash: hash,
    origin: 'assisted' as const,
    tabId: 505,
    url: pageUrl,
    title: 'Tiered Flat 1',
    viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 300 },
    target: { eid: 'body', tag: 'body', elementType: 'scroll', rect: { x: 0, y: 0, left: 0, top: 0, width: 1280, height: 800 } },
    timestamp: Date.now(),
  };

  // 1) Attempt 1, Window 1 (frameIndex: 1 < maxFrames: 2) -> LlmIntent.FAST
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_tiered_w1',
      actionHash: hash,
      origin: 'assisted',
      frameIndex: 1,
      maxFrames: 2,
      tabId: 505,
      url: pageUrl,
      title: 'Tiered Flat 1',
      viewport: baseEvt.viewport,
      primaryEvent: baseEvt,
      events: [baseEvt],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    { callId: 'frame_tiered_w1', imageDataUrl: 'data:image/jpeg;base64,T1', url: pageUrl, title: 'Tiered Flat 1', timestamp: Date.now() },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  assert.equal(llmInfers[llmInfers.length - 1].intent, LlmIntent.FAST);

  // Return in_progress without nextActions -> waits for Window 2
  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Upper section',
        visualContext: 'Cargando detalles.',
        goalStatus: 'in_progress',
        nextActions: [],
        elements: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  // 2) Window 2 (frameIndex: 2 >= maxFrames: 2, attempt 1) -> stays on LlmIntent.FAST
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_tiered_w2',
      actionHash: hash,
      origin: 'assisted',
      frameIndex: 2,
      maxFrames: 2,
      tabId: 505,
      url: pageUrl,
      title: 'Tiered Flat 1',
      viewport: baseEvt.viewport,
      primaryEvent: baseEvt,
      events: [baseEvt],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    { callId: 'frame_tiered_w2', imageDataUrl: 'data:image/jpeg;base64,T2', url: pageUrl, title: 'Tiered Flat 1', timestamp: Date.now() },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  assert.equal(llmInfers[llmInfers.length - 1].intent, LlmIntent.FAST);

  // Trigger retry -> Attempt 2
  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Mid section',
        visualContext: 'Aún no aparece la piscina.',
        goalStatus: 'in_progress',
        nextActions: [{ tool: 'page.scroll', argsJson: JSON.stringify({ direction: 'down' }), aim: 'Seguir bajando' }],
        elements: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_tiered_1_try_2',
      goal: 'Verificar si tiene piscina',
      status: 'completed',
      results: [
        {
          callId: 's2',
          tool: 'page.scroll',
          ok: true,
          summary: 'Scrolled',
          readOnly: false,
          isNavigationAction: false,
        },
      ],
      isPureNonVisualData: false,
      allStepsFailed: false,
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  // 3) Attempt 2, Window 1 -> stays on LlmIntent.FAST
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_tiered_try2_w1',
      actionHash: `${hash}:try_2`,
      origin: 'assisted',
      frameIndex: 1,
      maxFrames: 2,
      tabId: 505,
      url: pageUrl,
      title: 'Tiered Flat 1',
      viewport: baseEvt.viewport,
      primaryEvent: { ...baseEvt, actionHash: `${hash}:try_2` },
      events: [{ ...baseEvt, actionHash: `${hash}:try_2` }],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    { callId: 'frame_tiered_try2_w1', imageDataUrl: 'data:image/jpeg;base64,T3', url: pageUrl, title: 'Tiered Flat 1', timestamp: Date.now() },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  assert.equal(llmInfers[llmInfers.length - 1].intent, LlmIntent.FAST);

  // Trigger retry -> Attempt 3
  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Lower mid section',
        visualContext: 'Todavía no se ve la piscina.',
        goalStatus: 'in_progress',
        nextActions: [{ tool: 'page.scroll', argsJson: JSON.stringify({ direction: 'down' }), aim: 'Revisar zona inferior' }],
        elements: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_tiered_1_try_3',
      goal: 'Verificar si tiene piscina',
      status: 'completed',
      results: [
        {
          callId: 's3',
          tool: 'page.scroll',
          ok: true,
          summary: 'Scrolled',
          readOnly: false,
          isNavigationAction: false,
        },
      ],
      isPureNonVisualData: false,
      allStepsFailed: false,
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  // 4) Attempt 3, Window 1 -> escalates to LlmIntent.REASONING because attempt is within 3..4
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_tiered_try3_w1',
      actionHash: `${hash}:try_3`,
      origin: 'assisted',
      frameIndex: 1,
      maxFrames: 2,
      tabId: 505,
      url: pageUrl,
      title: 'Tiered Flat 1',
      viewport: baseEvt.viewport,
      primaryEvent: { ...baseEvt, actionHash: `${hash}:try_3` },
      events: [{ ...baseEvt, actionHash: `${hash}:try_3` }],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    { callId: 'frame_tiered_try3_w1', imageDataUrl: 'data:image/jpeg;base64,T3B', url: pageUrl, title: 'Tiered Flat 1', timestamp: Date.now() },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  assert.equal(llmInfers[llmInfers.length - 1].intent, LlmIntent.REASONING);

  // Trigger retry -> Attempt 4
  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
      targetDescription: 'Lower section',
      visualContext: 'Revisando galería de fotos.',
      goalStatus: 'in_progress',
      nextActions: [{ tool: 'page.scroll', argsJson: JSON.stringify({ direction: 'down' }), aim: 'Revisar galería' }],
      elements: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_tiered_1_try_4',
      goal: 'Verificar si tiene piscina',
      status: 'completed',
      results: [
        {
          callId: 's4',
          tool: 'page.scroll',
          ok: true,
          summary: 'Scrolled',
          readOnly: false,
          isNavigationAction: false,
        },
      ],
      isPureNonVisualData: false,
      allStepsFailed: false,
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  // 5) Attempt 4, Window 1 -> stays LlmIntent.REASONING (ceiling attempt 4)
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_tiered_try4_w1',
      actionHash: `${hash}:try_4`,
      origin: 'assisted',
      frameIndex: 1,
      maxFrames: 2,
      tabId: 505,
      url: pageUrl,
      title: 'Tiered Flat 1',
      viewport: baseEvt.viewport,
      primaryEvent: { ...baseEvt, actionHash: `${hash}:try_4` },
      events: [{ ...baseEvt, actionHash: `${hash}:try_4` }],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    { callId: 'frame_tiered_try4_w1', imageDataUrl: 'data:image/jpeg;base64,T4B', url: pageUrl, title: 'Tiered Flat 1', timestamp: Date.now() },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  assert.equal(llmInfers[llmInfers.length - 1].intent, LlmIntent.REASONING);

  // Trigger retry -> Attempt 5
  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
      targetDescription: 'Bottom section',
      visualContext: 'Revisando pie de ficha.',
      goalStatus: 'in_progress',
      nextActions: [{ tool: 'page.scroll', argsJson: JSON.stringify({ direction: 'down' }), aim: 'Revisar pie' }],
      elements: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_tiered_1_try_5',
      goal: 'Verificar si tiene piscina',
      status: 'completed',
      results: [
        {
          callId: 's5',
          tool: 'page.scroll',
          ok: true,
          summary: 'Scrolled',
          readOnly: false,
          isNavigationAction: false,
        },
      ],
      isPureNonVisualData: false,
      allStepsFailed: false,
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  // 6) Attempt 5, Window 1 -> drops back to LlmIntent.FAST past Flash ceiling
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_tiered_try5_w1',
      actionHash: `${hash}:try_5`,
      origin: 'assisted',
      frameIndex: 1,
      maxFrames: 2,
      tabId: 505,
      url: pageUrl,
      title: 'Tiered Flat 1',
      viewport: baseEvt.viewport,
      primaryEvent: { ...baseEvt, actionHash: `${hash}:try_5` },
      events: [{ ...baseEvt, actionHash: `${hash}:try_5` }],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    { callId: 'frame_tiered_try5_w1', imageDataUrl: 'data:image/jpeg;base64,T5B', url: pageUrl, title: 'Tiered Flat 1', timestamp: Date.now() },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  assert.equal(llmInfers[llmInfers.length - 1].intent, LlmIntent.FAST);

  // Settle goal as achieved
  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Amenities section',
        visualContext: 'Tiene piscina comunitaria.',
        goalStatus: 'achieved',
        nextActions: [],
        elements: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  // 4) Passive user frame on assisted tab -> LlmIntent.FAST
  const passiveEvt = { ...baseEvt, eventId: 'evt_passive_t4', actionHash: 'user_t4', origin: 'user' as const };
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_passive_t4',
      actionHash: 'user_t4',
      origin: 'user',
      frameIndex: 1,
      maxFrames: 1,
      tabId: 505,
      url: pageUrl,
      title: 'Tiered Flat 1',
      viewport: passiveEvt.viewport,
      primaryEvent: passiveEvt,
      events: [passiveEvt],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    { callId: 'frame_passive_t4', imageDataUrl: 'data:image/jpeg;base64,T4', url: pageUrl, title: 'Tiered Flat 1', timestamp: Date.now() },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  assert.equal(llmInfers[llmInfers.length - 1].intent, LlmIntent.FAST);

  brain.denervate();
});

test('OffscreenBrainUca orchestrates confirmation lifecycle: ToolDispatcher confirmation-required, FrameWindow pause+re-arm, barge-in & turn lock, and voice approval', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const toolDecisions: Array<{ taskId: string; confirmationId: string; approved: boolean }> = [];
  const requiredEvents: BrainConfirmationRequired[] = [];
  const resolvedEvents: BrainConfirmationResolved[] = [];
  const frameCancels: Array<{ actionHash?: string; reason?: string }> = [];
  const frameRegisters: Array<{ actionHash: string; aim: string; origin: string }> = [];
  const llmInfers: Array<{ prompt?: string }> = [];
  const eventOrder: string[] = [];

  listenSignal<{ taskId: string; confirmationId: string; approved: boolean }>(
    brain,
    ToolDispatcherSignalType.CONFIRMATION_DECISION,
    (v) => {
      toolDecisions.push(v);
      eventOrder.push('tool.confirmation-decision');
    },
  );
  listenSignal<BrainConfirmationRequired>(brain, BrainSignalType.CONFIRMATION_REQUIRED, (v) => {
    requiredEvents.push(v);
    eventOrder.push('brain.confirmation-required');
  });
  listenSignal<BrainConfirmationResolved>(brain, BrainSignalType.CONFIRMATION_RESOLVED, (v) => {
    resolvedEvents.push(v);
    eventOrder.push(`brain.confirmation-resolved:${v.status}`);
  });
  listenSignal<{ actionHash?: string; reason?: string }>(brain, FrameWindowSignalType.CANCEL, (v) => {
    frameCancels.push(v);
    eventOrder.push(`frame.cancel:${v.reason ?? ''}`);
  });
  listenSignal<{ actionHash: string; aim: string; origin: string }>(
    brain,
    FrameWindowSignalType.REGISTER_ACTION,
    (v) => {
      frameRegisters.push(v);
      eventOrder.push(`frame.register:${v.actionHash}`);
    },
  );
  listenSignal<{ prompt?: string }>(brain, LlmSignalType.INFER, (v) => llmInfers.push(v));
  listenSignal<{ prompt?: string }>(brain, LlmSignalType.STREAM, (v) => llmInfers.push(v));

  emitSignal(
    brain,
    ToolDispatcherSignalType.TOOLS_UPDATED,
    {
      domainTools: {},
      toolsByName: {
        delete_user_data: {
          name: 'delete_user_data',
          description: 'Delete saved data',
          inputSchema: { type: 'object', properties: { collection: { type: 'string' } } },
          domain: 'user-data',
          executor: 'dispatcher',
          resource: 'user-data',
          readOnly: false,
          requiresConfirmation: true,
        },
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const hash = 'ah_confirm_voice_1';
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_confirm_voice_1',
    language: 'es-ES',
    userMessage: 'Elimina el piso guardado en favoritos',
    aim: { description: 'Eliminar piso guardado' },
    actionHash: hash,
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });
  assert.equal(llmInfers.length, 1);

  emitPlanStream(brain, [{ tool: 'delete_user_data', args: { collection: 'properties' } }]);

  // ToolDispatcher automatically emits confirmation-required for requiresConfirmation step
  assert.equal(requiredEvents.length, 1);
  assert.equal(brain.body?.taskPhase, 'awaiting_confirmation');
  assert.equal(requiredEvents[0].title, 'Eliminar piso guardado');
  assert.equal(requiredEvents[0].voiceCommand, 'Confirmo Eliminar piso guardado');
  assert.equal(
    frameCancels.some((c) => c.actionHash === hash && c.reason === 'awaiting_confirmation'),
    true,
  );
  assert.ok(
    eventOrder.indexOf('frame.cancel:awaiting_confirmation') <
      eventOrder.indexOf('brain.confirmation-required'),
  );

  // TRAP 1: Late FrameWindow slot-waiting / action-closed ticks during awaiting_confirmation are ignored
  emitSignal(
    brain,
    FrameWindowSignalType.SLOT_WAITING,
    {
      actionHash: hash,
      origin: 'assisted',
      aim: 'Eliminar piso guardado',
      windowIndex: 2,
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  assert.equal(brain.body?.taskPhase, 'awaiting_confirmation');

  // TRAP 2: Barge-in (pauseFlow: true) is a strict no-op while awaiting_confirmation
  emitSignal(brain, BrainSignalType.CANCEL, {
    reason: 'barge-in',
    pauseFlow: true,
    preservePersistence: true,
  });
  assert.equal(brain.body?.taskPhase, 'awaiting_confirmation');
  assert.equal(brain.body?.activeConfirmation?.confirmationId, requiredEvents[0].confirmationId);
  assert.equal(brain.body?.activeGoal?.actionHash, hash);
  assert.equal(resolvedEvents.length, 0);

  // TRAP 2: Incoming brain.turn is hard-blocked (neither preempts nor queues) while awaiting_confirmation
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_blocked_while_confirming',
    language: 'es',
    userMessage: 'Busca pisos en Valencia',
    actionHash: 'ah_blocked_turn',
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });
  assert.equal(llmInfers.length, 1);
  assert.equal(brain.body?.taskPhase, 'awaiting_confirmation');
  assert.equal(brain.body?.activeTurn?.turnId, 'turn_confirm_voice_1');
  assert.equal(brain.body?.pendingTurnQueue?.length ?? 0, 0);

  // Mismatched confirmationId is safely ignored
  emitSignal(brain, BrainSignalType.CONFIRMATION_RESPONSE, {
    taskId: 'turn_confirm_voice_1',
    confirmationId: 'wrong_confirm_id',
    approved: true,
    source: 'voice',
  });
  assert.equal(brain.body?.taskPhase, 'awaiting_confirmation');
  assert.equal(toolDecisions.length, 0);

  // Voice approval forwards confirmation-decision, ToolDispatcher confirms, and Brain re-arms FrameWindow
  const registersBeforeApprove = frameRegisters.length;
  emitSignal(brain, BrainSignalType.CONFIRMATION_RESPONSE, {
    taskId: requiredEvents[0].taskId,
    confirmationId: requiredEvents[0].confirmationId,
    approved: true,
    source: 'voice',
    timestamp: Date.now(),
  });

  assert.equal(brain.body?.taskPhase, 'executing');
  assert.equal(brain.body?.activeConfirmation, null);
  assert.equal(toolDecisions.length, 1);
  assert.equal(toolDecisions[0].approved, true);
  assert.equal(toolDecisions[0].confirmationId, requiredEvents[0].confirmationId);
  assert.equal(resolvedEvents.length, 1);
  assert.equal(resolvedEvents[0].status, 'approved');
  assert.equal(frameRegisters.length, registersBeforeApprove + 1);
  assert.equal(frameRegisters[frameRegisters.length - 1].actionHash, hash);
  assert.equal(frameRegisters[frameRegisters.length - 1].aim, 'Eliminar piso guardado');
  assert.ok(
    eventOrder.indexOf('tool.confirmation-decision') <
      eventOrder.indexOf('brain.confirmation-resolved:approved'),
  );

  // Duplicate response after approval is ignored
  emitSignal(brain, BrainSignalType.CONFIRMATION_RESPONSE, {
    taskId: requiredEvents[0].taskId,
    confirmationId: requiredEvents[0].confirmationId,
    approved: true,
    source: 'voice',
  });
  assert.equal(toolDecisions.length, 1);
  assert.equal(resolvedEvents.length, 1);

  brain.denervate();
});

test('OffscreenBrainUca emits single brain.confirmation-resolved across reject, timeout, and hard-cancel without duplicates', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const requiredEvents: BrainConfirmationRequired[] = [];
  const resolvedEvents: BrainConfirmationResolved[] = [];
  const toolCancels: Array<{ reason: string; keepPersistent?: boolean }> = [];

  listenSignal<BrainConfirmationRequired>(brain, BrainSignalType.CONFIRMATION_REQUIRED, (v) =>
    requiredEvents.push(v),
  );
  listenSignal<BrainConfirmationResolved>(brain, BrainSignalType.CONFIRMATION_RESOLVED, (v) =>
    resolvedEvents.push(v),
  );
  listenSignal<{ reason: string; keepPersistent?: boolean }>(
    brain,
    ToolDispatcherSignalType.CANCEL,
    (v) => toolCancels.push(v),
  );

  emitSignal(
    brain,
    ToolDispatcherSignalType.TOOLS_UPDATED,
    {
      domainTools: {},
      toolsByName: {
        delete_user_data: {
          name: 'delete_user_data',
          description: 'Delete user data',
          inputSchema: { type: 'object', properties: { collection: { type: 'string' } } },
          domain: 'user-data',
          executor: 'dispatcher',
          resource: 'user-data',
          readOnly: false,
          requiresConfirmation: true,
        },
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const triggerConfirmation = (turnId: string, language: string, aimDesc: string, hash: string) => {
    emitSignal(brain, BrainSignalType.TURN, {
      turnId,
      language,
      userMessage: aimDesc,
      aim: { description: aimDesc },
      actionHash: hash,
      actionHashExpiresAt: Date.now() + 45_000,
      timestamp: Date.now(),
    });
    emitPlanStream(brain, [{ tool: 'delete_user_data', args: { collection: 'requirements' } }]);
  };

  // Case 1: Explicit PiP reject -> single 'rejected' from confirmation-resolved, then task-cancelled settles turn cleanly without duplicate
  triggerConfirmation('turn_reject_1', 'en-US', 'Delete saved search criteria', 'ah_rej_1');
  assert.equal(requiredEvents.length, 1);
  assert.equal(requiredEvents[0].voiceCommand, 'Confirm Delete saved search criteria');
  emitSignal(
    brain,
    ToolDispatcherSignalType.CONFIRMATION_RESOLVED,
    {
      taskId: requiredEvents[0].taskId,
      confirmationId: requiredEvents[0].confirmationId,
      status: 'rejected',
      reason: 'user_clicked_cancel',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  assert.equal(resolvedEvents.length, 1);
  assert.equal(resolvedEvents[0].status, 'rejected');
  assert.equal(brain.body?.activeConfirmation, null);
  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_CANCELLED,
    {
      taskId: requiredEvents[0].taskId,
      reason: 'user_clicked_cancel',
      retainedSteps: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  assert.equal(resolvedEvents.length, 1);
  assert.equal(brain.body?.activeGoal, null);
  assert.equal(brain.body?.taskPhase, 'idle');

  // Case 2: ToolDispatcher confirmation_timeout task-cancelled fallback -> single 'expired'
  triggerConfirmation('turn_timeout_2', 'ja-JP', '保存データを削除', 'ah_to_2');
  assert.equal(requiredEvents.length, 2);
  assert.equal(requiredEvents[1].voiceCommand, '確認します 保存データを削除');
  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_CANCELLED,
    {
      taskId: 'turn_timeout_2',
      reason: 'confirmation_timeout',
      retainedSteps: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  assert.equal(resolvedEvents.length, 2);
  assert.equal(resolvedEvents[1].status, 'expired');
  assert.equal(resolvedEvents[1].reason, 'confirmation_timeout');
  assert.equal(brain.body?.activeConfirmation, null);
  assert.equal(brain.body?.taskPhase, 'idle');

  // Case 3: Hard cancel (assistant-muted) -> forwards tool-dispatcher.cancel + single 'cancelled' (no duplicate from task-cancelled)
  triggerConfirmation('turn_hardcancel_3', 'es', 'Confirmo borrar datos', 'ah_hc_3');
  assert.equal(requiredEvents.length, 3);
  // Already-prefixed title does not duplicate "Confirmo"
  assert.equal(requiredEvents[2].voiceCommand, 'Confirmo borrar datos');
  emitSignal(brain, BrainSignalType.CANCEL, {
    reason: 'assistant-muted',
    pauseFlow: false,
    preservePersistence: false,
  });
  assert.equal(toolCancels.some((c) => c.reason === 'assistant-muted'), true);
  assert.equal(resolvedEvents.length, 3);
  assert.equal(resolvedEvents[2].status, 'cancelled');
  assert.equal(resolvedEvents[2].reason, 'assistant-muted');
  assert.equal(brain.body?.activeConfirmation, null);
  assert.equal(brain.body?.taskPhase, 'idle');

  brain.denervate();
});

test('OffscreenBrainUca injects GOAL_COMPLETENESS into [BRAIN_REQUEST] systemInstruction and validates composite user-data + operational plans while keeping pure user-data fast-path', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const llmInfers: Array<{ systemInstruction?: string; prompt?: string }> = [];
  const completed: Array<{ result: Record<string, unknown> }> = [];
  const frameCancels: Array<{ actionHash?: string; reason?: string }> = [];

  listenSignal<{ systemInstruction?: string; prompt?: string }>(brain, LlmSignalType.INFER, (v) =>
    llmInfers.push(v),
  );
  listenSignal<{ systemInstruction?: string; prompt?: string }>(brain, LlmSignalType.STREAM, (v) =>
    llmInfers.push(v),
  );
  listenSignal<{ result: Record<string, unknown> }>(brain, BrainSignalType.COMPLETED, (v) =>
    completed.push(v),
  );
  listenSignal<{ actionHash?: string; reason?: string }>(brain, FrameWindowSignalType.CANCEL, (v) =>
    frameCancels.push(v),
  );

  emitSignal(
    brain,
    ToolDispatcherSignalType.TOOLS_UPDATED,
    {
      domainTools: {},
      toolsByName: {
        save_user_data: {
          name: 'save_user_data',
          description: 'Persist user data',
          inputSchema: { type: 'object', properties: { collection: { type: 'string' } } },
          domain: 'user-data',
          executor: 'dispatcher',
          resource: 'user-data',
          readOnly: false,
          persistOnCancel: true,
        },
        'page.scroll': {
          name: 'page.scroll',
          description: 'Reposition viewport',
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
        currentTabId: 31,
        currentUrl: 'https://listings.example/promo/ibai',
        currentTitle: 'Promotion listings',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  // (a) Composite turn: [BRAIN_REQUEST] systemInstruction carries abstract GOAL_COMPLETENESS without brittle filter carve-out
  const compositeHash = 'ah_composite_goal_1';
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_composite_1',
    language: 'es',
    userMessage: 'Filtra viviendas con mínimo tres habitaciones en esta promoción',
    aim: { description: 'Guardar criterio de 3 habitaciones y filtrar viviendas visibles' },
    actionHash: compositeHash,
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });
  settlePrePlanCapture(brain);

  assert.equal(llmInfers.length, 1);
  assert.ok(llmInfers[0].systemInstruction?.includes('GOAL_COMPLETENESS'));
  assert.equal(
    llmInfers[0].systemInstruction?.includes('unless they are only asking to filter controls'),
    false,
  );
  assert.match(
    BRAIN_PLAN_RULES.LIMITS,
    /navigate and open_tab MUST ONLY receive exact URLs.*NEVER construct, guess, or mutate URL paths or query parameters/i,
  );
  assert.match(
    BRAIN_PLAN_RULES.EXECUTION_MODEL,
    /preferring corrected wording from activeAim over obvious phonetic speech-recognition slips/i,
  );
  assert.match(
    BRAIN_PLAN_RULES.LIMITS,
    /user-data profile collection, omitting id.*explicit self-identification/i,
  );
  assert.match(
    BRAIN_PLAN_RULES.LIMITS,
    /NEVER persist the assistant name.*vocative/i,
  );
  assert.match(
    llmInfers[0].systemInstruction ?? '',
    /explicit self-identification.*NEVER persist the assistant name.*vocative/i,
  );
  assert.match(
    BRAIN_VISUAL_EVENT_RULES.OBJECTIVE,
    /transcribe the actual concrete legible values.*NEVER substitute generic meta-descriptions.*without reporting their legible values/i,
  );
  assert.match(
    BRAIN_VISUAL_EVENT_RULES.VALIDATION,
    /return goalStatus="achieved" immediately once visible results and active state.*satisfy every criterion without redundant scrolling solely to inspect off-screen filter controls/i,
  );

  // (b) Composite plan (user-data + interaction-page) does NOT fast-path; enters validating with activeGoal preserved
  emitPlanStream(brain, [
    { tool: 'save_user_data', args: { collection: 'requirements' } },
    { tool: 'page.scroll', args: { direction: 'down' } },
  ]);
  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_composite_1',
      goal: 'Guardar criterio de 3 habitaciones y filtrar viviendas visibles',
      status: 'completed',
      results: [
        {
          callId: 's1',
          tool: 'save_user_data',
          ok: true,
          summary: 'Saved criteria',
          readOnly: false,
          isNavigationAction: false,
        },
        {
          callId: 's2',
          tool: 'page.scroll',
          ok: true,
          summary: 'Scrolled viewport',
          readOnly: false,
          isNavigationAction: false,
        },
      ],
      isPureNonVisualData: false,
      allStepsFailed: false,
      primaryDomain: 'interaction-page',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  assert.equal(completed.length, 0);
  assert.equal(brain.body?.taskPhase, 'validating');
  assert.equal(brain.body?.activeGoal?.actionHash, compositeHash);
  assert.equal(
    frameCancels.some((c) => c.reason === 'deterministic_completed'),
    false,
  );

  // Reset cleanly and confirm pure user-data plan still takes the 0-LLM fast-path
  emitSignal(brain, BrainSignalType.CANCEL, { reason: 'reset_for_pure_user_data' });

  const pureHash = 'ah_pure_user_data_2';
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_pure_ud_2',
    language: 'es',
    userMessage: 'Recuerda que me llamo Alex',
    aim: { description: 'Guardar el nombre del usuario en su perfil' },
    actionHash: pureHash,
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });
  settlePrePlanCapture(brain);

  emitPlanStream(brain, [{ tool: 'save_user_data', args: { collection: 'profile' } }]);
  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_pure_ud_2',
      goal: 'Guardar el nombre del usuario en su perfil',
      status: 'completed',
      results: [
        {
          callId: 's1',
          tool: 'save_user_data',
          ok: true,
          summary: 'Saved profile name',
          readOnly: false,
          isNavigationAction: false,
        },
      ],
      isPureNonVisualData: true,
      allStepsFailed: false,
      primaryDomain: 'user-data',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  assert.equal(completed.length, 1);
  assert.equal(completed[0].result.deterministicFastPath, true);
  assert.equal(completed[0].result.goalStatus, 'achieved');
  assert.equal(brain.body?.taskPhase, 'idle');
  assert.equal(brain.body?.activeGoal, null);
  assert.equal(
    frameCancels.some((c) => c.actionHash === pureHash && c.reason === 'deterministic_completed'),
    true,
  );

  brain.denervate();
});

test('OffscreenBrainUca skips CAPTURE_VISIBLE on frame-ready carrying viewportMap, emits text-only llm.infer with hasScreenshot:false, and persists viewportMap in pageMemoryByUrl', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const captures: Array<{ callId?: string }> = [];
  const llmInfers: Array<{ prompt?: string; imageDataUrl?: string }> = [];

  listenSignal<{ callId?: string }>(brain, ToolDispatcherSignalType.CAPTURE_VISIBLE, (v) =>
    captures.push(v),
  );
  listenSignal<{ prompt?: string; imageDataUrl?: string }>(brain, LlmSignalType.INFER, (v) =>
    llmInfers.push(v),
  );
  listenSignal<{ prompt?: string; imageDataUrl?: string }>(brain, LlmSignalType.STREAM, (v) =>
    llmInfers.push(v),
  );

  const pageUrl = 'https://portal.example/search/homes';
  emitSignal(brain, BrainSignalType.RESUME, {
    reason: 'pip-opened',
  });
  emitSignal(
    brain,
    ToolDispatcherSignalType.SESSION_UPDATED,
    {
      session: {
        currentWindowId: 1,
        currentTabId: 41,
        currentUrl: pageUrl,
        currentTitle: 'Search homes',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.PAGE_CHANGED,
    {
      source: 'assisted',
      tabId: 41,
      url: pageUrl,
      title: 'Search homes',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const liveViewportMap = {
    controls: [
      { tag: 'button', role: 'button', text: 'Filter 3+ rooms', state: 'unchecked', x: 240, y: 120 },
      { tag: 'select', text: 'Sort', value: 'Relevance', x: 820, y: 120 },
    ],
    textExcerpt: '24 results available from 280,000 EUR',
    hasMedia: true,
  };
  const loadEvent = {
    eventId: 'evt_vmap_load_1',
    eventType: 'load' as const,
    actionHash: 'ah_vmap_1',
    origin: 'user' as const,
    tabId: 41,
    url: pageUrl,
    title: 'Search homes',
    viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
    target: {
      eid: 'document',
      tag: 'document',
      elementType: 'load',
      rect: { x: 0, y: 0, left: 0, top: 0, width: 1280, height: 800 },
    },
    viewportMap: liveViewportMap,
    timestamp: Date.now(),
  };

  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_vmap_load_1',
      actionHash: 'ah_vmap_1',
      origin: 'user',
      frameIndex: 1,
      maxFrames: 1,
      tabId: 41,
      url: pageUrl,
      title: 'Search homes',
      viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
      primaryEvent: loadEvent,
      events: [loadEvent],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );

  assert.equal(captures.length, 1);
  assert.equal(captures[0].callId, 'frame_vmap_load_1');
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    {
      callId: 'frame_vmap_load_1',
      imageDataUrl: 'data:image/jpeg;base64,VMAP_IMG',
      url: pageUrl,
      title: 'Search homes',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  assert.equal(llmInfers.length, 1);
  assert.equal(llmInfers[0].imageDataUrl, 'data:image/jpeg;base64,VMAP_IMG');

  const parsedFrame = JSON.parse((llmInfers[0].prompt ?? '').replace('[PAGE_EVENT_FRAME]\n', ''));
  assert.equal(parsedFrame.hasScreenshot, true);
  assert.deepEqual(parsedFrame.pageMemory?.viewportMap, liveViewportMap);

  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Search page loaded',
        visualContext: '24 results available from 280,000 EUR with Filter 3+ rooms and Sort controls.',
        goalStatus: 'none',
        nextActions: [],
        elements: [],
        observedControls: ['Filter 3+ rooms', 'Sort'],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.deepEqual(brain.body?.pageMemoryByUrl?.[pageUrl]?.viewportMap, liveViewportMap);

  // Verify prompt rules include viewportMap guidance and non-URL search.query rule
  assert.match(BRAIN_PLAN_RULES.INPUTS, /viewportMap/i);
  assert.match(BRAIN_PLAN_RULES.LIMITS, /search query MUST contain natural-language search terms only and NEVER a raw http:\/\/ or https:\/\/ URL/i);
  assert.match(BRAIN_VISUAL_EVENT_RULES.ROLE, /hasScreenshot: true.*pageMemory\.viewportMap/i);
  assert.match(BRAIN_VISUAL_EVENT_RULES.VALIDATION, /hasScreenshot is false.*capture_visible/i);
  assert.match(BRAIN_VISUAL_EVENT_RULES.LIMITS, /neither screenshot nor pageMemory\.viewportMap is present/i);

  brain.denervate();
});

test('OffscreenBrainUca resets liveViewportMap on trailing mutating click or mapless scroll, triggers CAPTURE_VISIBLE, omits stale viewportMap, and clears pageMemoryByUrl.viewportMap', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const captures: Array<{ callId?: string }> = [];
  const llmInfers: Array<{ prompt?: string; imageDataUrl?: string }> = [];

  listenSignal<{ callId?: string }>(brain, ToolDispatcherSignalType.CAPTURE_VISIBLE, (v) =>
    captures.push(v),
  );
  listenSignal<{ prompt?: string; imageDataUrl?: string }>(brain, LlmSignalType.INFER, (v) =>
    llmInfers.push(v),
  );
  listenSignal<{ prompt?: string; imageDataUrl?: string }>(brain, LlmSignalType.STREAM, (v) =>
    llmInfers.push(v),
  );

  const pageUrl = 'https://portal.example/listings/1';
  emitSignal(brain, BrainSignalType.RESUME, {
    reason: 'pip-opened',
  });
  emitSignal(
    brain,
    ToolDispatcherSignalType.SESSION_UPDATED,
    {
      session: {
        currentWindowId: 1,
        currentTabId: 42,
        currentUrl: pageUrl,
        currentTitle: 'Listing 1',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.PAGE_CHANGED,
    {
      source: 'assisted',
      tabId: 42,
      url: pageUrl,
      title: 'Listing 1',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const initialMap = {
    controls: [{ tag: 'button', text: 'Apply', x: 500, y: 200 }],
    textExcerpt: 'Initial listing view with Apply button',
    hasMedia: false,
  };
  const baseTarget = {
    eid: 'el_1',
    tag: 'button',
    elementType: 'button',
    rect: { x: 500, y: 200, left: 450, top: 180, width: 100, height: 40 },
  };
  const viewport = { width: 1280, height: 800, scrollX: 0, scrollY: 0 };

  // Seed stored viewportMap via initial load
  const seedEvent = {
    eventId: 'evt_seed_1',
    eventType: 'load' as const,
    actionHash: 'ah_seed_1',
    origin: 'user' as const,
    tabId: 42,
    url: pageUrl,
    title: 'Listing 1',
    viewport,
    target: baseTarget,
    viewportMap: initialMap,
    timestamp: Date.now(),
  };
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_seed_1',
      actionHash: 'ah_seed_1',
      origin: 'user',
      frameIndex: 1,
      maxFrames: 1,
      tabId: 42,
      url: pageUrl,
      title: 'Listing 1',
      viewport,
      primaryEvent: seedEvent,
      events: [seedEvent],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    { callId: 'frame_seed_1', imageDataUrl: 'data:image/jpeg;base64,SEED1', timestamp: Date.now() },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Initial load',
        visualContext: 'Initial listing view.',
        goalStatus: 'none',
        nextActions: [],
        elements: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );
  assert.deepEqual(brain.body?.pageMemoryByUrl?.[pageUrl]?.viewportMap, initialMap);

  // Case 1: [focus(viewportMap), click] -> click resets liveViewportMap -> CAPTURE_VISIBLE + omit stale map + clear stored map
  const focusWithMap = {
    ...seedEvent,
    eventId: 'evt_focus_map',
    eventType: 'focus' as const,
    viewportMap: initialMap,
  };
  const clickWithoutMap = {
    ...seedEvent,
    eventId: 'evt_click_after',
    eventType: 'click' as const,
    viewportMap: undefined,
  };
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_focus_click_1',
      actionHash: 'ah_click_1',
      origin: 'user',
      frameIndex: 1,
      maxFrames: 1,
      tabId: 42,
      url: pageUrl,
      title: 'Listing 1',
      viewport,
      primaryEvent: clickWithoutMap,
      events: [focusWithMap, clickWithoutMap],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );

  assert.equal(captures.length, 2);
  assert.equal(captures[1].callId, 'frame_focus_click_1');

  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    { callId: 'frame_focus_click_1', imageDataUrl: 'data:image/jpeg;base64,CLICKIMG', timestamp: Date.now() },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  assert.equal(llmInfers.length, 2);
  assert.equal(llmInfers[1].imageDataUrl, 'data:image/jpeg;base64,CLICKIMG');
  const clickFramePayload = JSON.parse((llmInfers[1].prompt ?? '').replace('[PAGE_EVENT_FRAME]\n', ''));
  assert.equal(clickFramePayload.hasScreenshot, true);
  assert.equal(clickFramePayload.pageMemory?.viewportMap, undefined);

  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Clicked apply',
        visualContext: 'Filter applied via click.',
        goalStatus: 'none',
        nextActions: [],
        elements: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );
  assert.equal(brain.body?.pageMemoryByUrl?.[pageUrl]?.viewportMap, undefined);

  // Re-seed map then Case 2: [load(viewportMap), scroll(no viewportMap)] -> scroll resets liveViewportMap -> CAPTURE_VISIBLE + clear
  const loadAgain = { ...seedEvent, eventId: 'evt_seed_2', timestamp: Date.now() };
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_seed_2',
      actionHash: 'ah_seed_2',
      origin: 'user',
      frameIndex: 1,
      maxFrames: 1,
      tabId: 42,
      url: pageUrl,
      title: 'Listing 1',
      viewport,
      primaryEvent: loadAgain,
      events: [loadAgain],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    { callId: 'frame_seed_2', imageDataUrl: 'data:image/jpeg;base64,SEED2', timestamp: Date.now() },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Reloaded',
        visualContext: 'Reloaded map.',
        goalStatus: 'none',
        nextActions: [],
        elements: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );
  assert.deepEqual(brain.body?.pageMemoryByUrl?.[pageUrl]?.viewportMap, initialMap);

  const scrollWithoutMap = {
    ...seedEvent,
    eventId: 'evt_scroll_nomap',
    eventType: 'scroll' as const,
    viewportMap: undefined,
    detail: { scrollX: 0, scrollY: 600, maxScrollY: 1800, atBottom: false },
  };
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_load_scroll_1',
      actionHash: 'ah_scroll_1',
      origin: 'user',
      frameIndex: 1,
      maxFrames: 1,
      tabId: 42,
      url: pageUrl,
      title: 'Listing 1',
      viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 600 },
      primaryEvent: scrollWithoutMap,
      events: [loadAgain, scrollWithoutMap],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );

  assert.equal(captures.length, 4);
  assert.equal(captures[3].callId, 'frame_load_scroll_1');

  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    { callId: 'frame_load_scroll_1', imageDataUrl: 'data:image/jpeg;base64,SCROLLIMG', timestamp: Date.now() },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  const scrollFramePayload = JSON.parse((llmInfers[3].prompt ?? '').replace('[PAGE_EVENT_FRAME]\n', ''));
  assert.equal(scrollFramePayload.hasScreenshot, true);
  assert.equal(scrollFramePayload.pageMemory?.viewportMap, undefined);

  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Scrolled viewport',
        visualContext: 'Scrolled section visible.',
        goalStatus: 'none',
        nextActions: [],
        elements: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );
  assert.equal(brain.body?.pageMemoryByUrl?.[pageUrl]?.viewportMap, undefined);

  brain.denervate();
});

test('OffscreenBrainUca clears stale viewportMap on synthetic validate_* frames and preserves existing viewportMap on precaptured_* frames', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();
  seedGrantedSitePermissions(brain, ['https://portal.example']);

  const captures: Array<{ callId?: string }> = [];
  const llmInfers: Array<{ prompt?: string; imageDataUrl?: string }> = [];
  listenSignal<{ callId?: string }>(brain, ToolDispatcherSignalType.CAPTURE_VISIBLE, (v) =>
    captures.push(v),
  );
  listenSignal<{ prompt?: string; imageDataUrl?: string }>(brain, LlmSignalType.INFER, (v) =>
    llmInfers.push(v),
  );
  listenSignal<{ prompt?: string; imageDataUrl?: string }>(brain, LlmSignalType.STREAM, (v) =>
    llmInfers.push(v),
  );

  const pageUrl = 'https://portal.example/detail/99';
  emitSignal(
    brain,
    ToolDispatcherSignalType.TOOLS_UPDATED,
    {
      domainTools: {},
      toolsByName: {
        'page.click_at': {
          name: 'page.click_at',
          description: 'Click at coordinates',
          inputSchema: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' } } },
          domain: 'interaction-page',
          executor: 'interaction-page',
          resource: 'page',
          readOnly: false,
        },
        capture_visible: {
          name: 'capture_visible',
          description: 'Capture visible viewport',
          inputSchema: { type: 'object', properties: {} },
          domain: 'navigation',
          executor: 'navigation',
          resource: 'tab',
          readOnly: true,
        },
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  emitSignal(brain, BrainSignalType.RESUME, {
    reason: 'pip-opened',
  });
  emitSignal(
    brain,
    ToolDispatcherSignalType.SESSION_UPDATED,
    {
      session: {
        currentWindowId: 1,
        currentTabId: 43,
        currentUrl: pageUrl,
        currentTitle: 'Detail 99',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.PAGE_CHANGED,
    {
      source: 'assisted',
      tabId: 43,
      url: pageUrl,
      title: 'Detail 99',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const storedMap = {
    controls: [{ tag: 'button', text: 'Photos', x: 300, y: 180 }],
    textExcerpt: 'Detail 99 — 320,000 EUR, 3 rooms',
    hasMedia: true,
  };
  const seedLoad = {
    eventId: 'evt_val_seed',
    eventType: 'load' as const,
    actionHash: 'ah_val_seed',
    origin: 'user' as const,
    tabId: 43,
    url: pageUrl,
    title: 'Detail 99',
    viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
    target: {
      eid: 'document',
      tag: 'document',
      elementType: 'load',
      rect: { x: 0, y: 0, left: 0, top: 0, width: 1280, height: 800 },
    },
    viewportMap: storedMap,
    timestamp: Date.now(),
  };

  // Seed viewportMap
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_val_seed_1',
      actionHash: 'ah_val_seed',
      origin: 'user',
      frameIndex: 1,
      maxFrames: 1,
      tabId: 43,
      url: pageUrl,
      title: 'Detail 99',
      viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
      primaryEvent: seedLoad,
      events: [seedLoad],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    { callId: 'frame_val_seed_1', imageDataUrl: 'data:image/jpeg;base64,VALSEED1', timestamp: Date.now() },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Detail loaded',
        visualContext: 'Detail 99 loaded with Photos button.',
        goalStatus: 'none',
        nextActions: [],
        elements: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );
  assert.deepEqual(brain.body?.pageMemoryByUrl?.[pageUrl]?.viewportMap, storedMap);

  // Part A: synthetic validate_* clears stale viewportMap
  const valHash = 'ah_validate_clear_1';
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_val_clear_1',
    language: 'es',
    userMessage: 'Abre las fotos',
    aim: { description: 'Abrir galería de fotos' },
    actionHash: valHash,
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });
  settlePrePlanCapture(brain);
  emitPlanStream(brain, [{ tool: 'page.click_at', args: { x: 300, y: 180 } }]);
  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_val_clear_1',
      goal: 'Abrir galería de fotos',
      status: 'completed',
      results: [
        {
          callId: 's1',
          tool: 'page.click_at',
          ok: true,
          summary: 'Clicked',
          readOnly: false,
          isNavigationAction: false,
        },
      ],
      isPureNonVisualData: false,
      allStepsFailed: false,
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  emitSignal(
    brain,
    FrameWindowSignalType.ACTION_CLOSED,
    {
      actionHash: valHash,
      origin: 'assisted',
      aim: 'Abrir galería de fotos',
      framesEmitted: 0,
      reason: 'expired',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );

  const validateCallId = `validate_${valHash}`;
  assert.equal(captures.some((c) => c.callId === validateCallId), true);
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    { callId: validateCallId, imageDataUrl: 'data:image/jpeg;base64,VALIMG', timestamp: Date.now() },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  const valPrompt = JSON.parse(
    (llmInfers[llmInfers.length - 1].prompt ?? '').replace('[PAGE_EVENT_FRAME]\n', ''),
  );
  assert.equal(valPrompt.hasScreenshot, true);
  assert.equal(valPrompt.pageMemory?.viewportMap, undefined);
  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Gallery opened',
        visualContext: 'Gallery view open.',
        goalStatus: 'achieved',
        nextActions: [],
        elements: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );
  assert.equal(brain.body?.pageMemoryByUrl?.[pageUrl]?.viewportMap, undefined);

  // Part B: re-seed viewportMap, then precaptured_* preserves existing.viewportMap
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_val_seed_2',
      actionHash: 'ah_val_seed_2',
      origin: 'user',
      frameIndex: 1,
      maxFrames: 1,
      tabId: 43,
      url: pageUrl,
      title: 'Detail 99',
      viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
      primaryEvent: seedLoad,
      events: [seedLoad],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    { callId: 'frame_val_seed_2', imageDataUrl: 'data:image/jpeg;base64,VALSEED2', timestamp: Date.now() },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Reseeded',
        visualContext: 'Detail 99 reseeded.',
        goalStatus: 'none',
        nextActions: [],
        elements: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );
  assert.deepEqual(brain.body?.pageMemoryByUrl?.[pageUrl]?.viewportMap, storedMap);

  const preHash = 'ah_precap_preserve_1';
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_precap_preserve_1',
    language: 'es',
    userMessage: 'Mira cómo son las fotos',
    aim: { description: 'Inspeccionar visualmente las fotos de la vivienda' },
    actionHash: preHash,
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });
  settlePrePlanCapture(brain);
  emitPlanStream(brain, [{ tool: 'capture_visible', args: {} }]);
  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_precap_preserve_1',
      goal: 'Inspeccionar visualmente las fotos de la vivienda',
      status: 'completed',
      lastStepResult: {
        callId: 'turn_precap_preserve_1_step_1_capture_visible',
        tool: 'capture_visible',
        args: {},
        ok: true,
        data: { imageDataUrl: 'data:image/jpeg;base64,PRECAP_IMG' },
        summary: 'Viewport captured.',
        readOnly: true,
        isNavigationAction: false,
      },
      results: [
        {
          callId: 'turn_precap_preserve_1_step_1_capture_visible',
          tool: 'capture_visible',
          ok: true,
          summary: 'Viewport captured.',
          data: { imageDataUrl: 'data:image/jpeg;base64,PRECAP_IMG' },
          readOnly: true,
          isNavigationAction: false,
        },
      ],
      isPureNonVisualData: false,
      allStepsFailed: false,
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const precapInfer = llmInfers[llmInfers.length - 1];
  assert.equal(precapInfer.imageDataUrl, 'data:image/jpeg;base64,PRECAP_IMG');
  const precapPrompt = JSON.parse((precapInfer.prompt ?? '').replace('[PAGE_EVENT_FRAME]\n', ''));
  assert.equal(precapPrompt.hasScreenshot, true);
  assert.equal(precapPrompt.pageMemory?.viewportMap, undefined);

  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Photos inspected',
        visualContext: 'Bright living room with wooden flooring and terrace.',
        goalStatus: 'achieved',
        nextActions: [],
        elements: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.deepEqual(brain.body?.pageMemoryByUrl?.[pageUrl]?.viewportMap, storedMap);

  brain.denervate();
});

test('OffscreenBrainUca skips pre-plan CAPTURE_VISIBLE when pageMemoryByUrl[currentUrl] has viewportMap even with lastVisualContext null, and injects pageMemory.viewportMap into [BRAIN_REQUEST]', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const captures: Array<{ callId?: string }> = [];
  const llmInfers: Array<{ prompt?: string; imageDataUrl?: string }> = [];
  listenSignal<{ callId?: string }>(brain, ToolDispatcherSignalType.CAPTURE_VISIBLE, (v) =>
    captures.push(v),
  );
  listenSignal<{ prompt?: string; imageDataUrl?: string }>(brain, LlmSignalType.INFER, (v) =>
    llmInfers.push(v),
  );
  listenSignal<{ prompt?: string; imageDataUrl?: string }>(brain, LlmSignalType.STREAM, (v) =>
    llmInfers.push(v),
  );

  const pageUrl = 'https://portal.example/filter/view';
  emitSignal(
    brain,
    ToolDispatcherSignalType.TOOLS_UPDATED,
    {
      domainTools: {},
      toolsByName: {
        'page.click_at': {
          name: 'page.click_at',
          description: 'Click at coordinates',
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
  emitSignal(brain, BrainSignalType.RESUME, {
    reason: 'pip-opened',
  });
  emitSignal(
    brain,
    ToolDispatcherSignalType.SESSION_UPDATED,
    {
      session: {
        currentWindowId: 1,
        currentTabId: 44,
        currentUrl: pageUrl,
        currentTitle: 'Filter view',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.PAGE_CHANGED,
    {
      source: 'assisted',
      tabId: 44,
      url: pageUrl,
      title: 'Filter view',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const viewportMap = {
    controls: [{ tag: 'button', text: 'Lowest price', x: 760, y: 140 }],
    textExcerpt: 'Listings sorted by relevance',
    hasMedia: false,
  };
  const loadEvt = {
    eventId: 'evt_preplan_vmap',
    eventType: 'load' as const,
    actionHash: 'ah_preplan_vmap',
    origin: 'user' as const,
    tabId: 44,
    url: pageUrl,
    title: 'Filter view',
    viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
    target: {
      eid: 'document',
      tag: 'document',
      elementType: 'load',
      rect: { x: 0, y: 0, left: 0, top: 0, width: 1280, height: 800 },
    },
    viewportMap,
    timestamp: Date.now(),
  };

  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_preplan_vmap_1',
      actionHash: 'ah_preplan_vmap',
      origin: 'user',
      frameIndex: 1,
      maxFrames: 1,
      tabId: 44,
      url: pageUrl,
      title: 'Filter view',
      viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
      primaryEvent: loadEvt,
      events: [loadEvt],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    { callId: 'frame_preplan_vmap_1', imageDataUrl: 'data:image/jpeg;base64,PREPLAN_SEED', timestamp: Date.now() },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  // Empty visualContext leaves lastVisualContext === null while persisting viewportMap into pageMemoryByUrl
  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Loaded',
        visualContext: '',
        goalStatus: 'none',
        nextActions: [],
        elements: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(brain.body?.lastVisualContext ?? null, null);
  assert.deepEqual(brain.body?.pageMemoryByUrl?.[pageUrl]?.viewportMap, viewportMap);
  assert.equal(captures.length, 1);

  // Incoming brain.turn triggers pre-plan CAPTURE_VISIBLE and injects pageMemory.viewportMap into [BRAIN_REQUEST]
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_preplan_vmap_1',
    language: 'es',
    userMessage: 'Ordena por precio más bajo',
    aim: { description: 'Ordenar resultados por precio más bajo' },
    actionHash: 'ah_turn_preplan_vmap_1',
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });

  assert.equal(captures.length, 2);
  assert.ok(brain.body?.activePrePlanCaptureCallId);
  settlePrePlanCapture(brain, 'data:image/jpeg;base64,PREPLAN_TURN');
  assert.equal(brain.body?.activePrePlanCaptureCallId, null);
  assert.equal(llmInfers.length, 2);
  assert.equal(llmInfers[1].imageDataUrl, 'data:image/jpeg;base64,PREPLAN_TURN');

  const planRequest = JSON.parse((llmInfers[1].prompt ?? '').replace('[BRAIN_REQUEST]\n', ''));
  assert.deepEqual(planRequest.pageMemory?.viewportMap, viewportMap);

  brain.denervate();
});

test('OffscreenBrainUca escalates text-only viewportMap validation to capture_visible retry and routes result through pre_captured multimodal llm.infer with hasScreenshot:true', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const captures: Array<{ callId?: string }> = [];
  const llmInfers: Array<{ prompt?: string; imageDataUrl?: string }> = [];
  const dispatches: Array<{ taskId: string; actions: Array<{ tool: string; args: Record<string, unknown>; aim?: string }> }> = [];
  const completed: Array<{ result: Record<string, unknown> }> = [];

  listenSignal<{ callId?: string }>(brain, ToolDispatcherSignalType.CAPTURE_VISIBLE, (v) =>
    captures.push(v),
  );
  listenSignal<{ prompt?: string; imageDataUrl?: string }>(brain, LlmSignalType.INFER, (v) =>
    llmInfers.push(v),
  );
  listenSignal<{ prompt?: string; imageDataUrl?: string }>(brain, LlmSignalType.STREAM, (v) =>
    llmInfers.push(v),
  );
  listenSignal<(typeof dispatches)[number]>(
    brain,
    ToolDispatcherSignalType.DISPATCH_TASK,
    (v) => dispatches.push(v),
  );
  listenSignal<{ result: Record<string, unknown> }>(brain, BrainSignalType.COMPLETED, (v) =>
    completed.push(v),
  );

  const pageUrl = 'https://portal.example/gallery/7';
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
        capture_visible: {
          name: 'capture_visible',
          description: 'Capture visible viewport screenshot',
          inputSchema: { type: 'object', properties: {} },
          domain: 'navigation',
          executor: 'navigation',
          resource: 'tab',
          readOnly: true,
        },
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  emitSignal(brain, BrainSignalType.RESUME, {
    reason: 'pip-opened',
  });
  emitSignal(
    brain,
    ToolDispatcherSignalType.SESSION_UPDATED,
    {
      session: {
        currentWindowId: 1,
        currentTabId: 45,
        currentUrl: pageUrl,
        currentTitle: 'Gallery 7',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  // Start assisted turn -> scroll -> enters validating
  const rootHash = 'ah_escalate_vis_1';
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_escalate_1',
    language: 'es',
    userMessage: 'Baja y dime cómo es el estilo de las fotos de la cocina',
    aim: { description: 'Inspeccionar el estilo visual de las fotos de la cocina' },
    actionHash: rootHash,
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });
  settlePrePlanCapture(brain);

  emitPlanStream(brain, [{ tool: 'page.scroll', args: { direction: 'down' } }]);
  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_escalate_1',
      goal: 'Inspeccionar el estilo visual de las fotos de la cocina',
      status: 'completed',
      results: [
        {
          callId: 'turn_escalate_1_step_1_page.scroll',
          tool: 'page.scroll',
          ok: true,
          summary: 'Scrolled down.',
          readOnly: false,
          isNavigationAction: false,
        },
      ],
      isPureNonVisualData: false,
      allStepsFailed: false,
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const capturesBeforeFrame = captures.length;
  const scrollWithMap = {
    eventId: 'evt_escalate_scroll',
    eventType: 'scroll' as const,
    actionHash: rootHash,
    origin: 'assisted' as const,
    tabId: 45,
    url: pageUrl,
    title: 'Gallery 7',
    viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 500 },
    target: {
      eid: 'window',
      tag: 'window',
      elementType: 'scroll',
      rect: { x: 0, y: 0, left: 0, top: 0, width: 1280, height: 800 },
    },
    detail: { scrollX: 0, scrollY: 500, maxScrollY: 1600, atBottom: false },
    viewportMap: {
      controls: [{ tag: 'button', text: 'Next photo', x: 920, y: 400 }],
      textExcerpt: 'Kitchen gallery section',
      hasMedia: true,
    },
    timestamp: Date.now(),
  };

  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_escalate_1',
      actionHash: rootHash,
      origin: 'assisted',
      frameIndex: 1,
      maxFrames: 2,
      tabId: 45,
      url: pageUrl,
      title: 'Gallery 7',
      viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 500 },
      primaryEvent: scrollWithMap,
      events: [scrollWithMap],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );

  // Frame validation triggers CAPTURE_VISIBLE on attempt 1
  assert.equal(captures.length, capturesBeforeFrame + 1);
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    { callId: 'frame_escalate_1', imageDataUrl: 'data:image/jpeg;base64,FIRST_SHOT', timestamp: Date.now() },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  const firstInfer = llmInfers[llmInfers.length - 1];
  assert.equal(firstInfer.imageDataUrl, 'data:image/jpeg;base64,FIRST_SHOT');
  const firstFrame = JSON.parse((firstInfer.prompt ?? '').replace('[PAGE_EVENT_FRAME]\n', ''));
  assert.equal(firstFrame.hasScreenshot, true);

  // LLM escalates via capture_visible in nextActions
  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Kitchen media section',
        visualContext: 'Kitchen gallery detected with media; screenshot required to describe style.',
        goalStatus: 'in_progress',
        nextActions: [
          {
            tool: 'capture_visible',
            argsJson: '{}',
            aim: 'Capturar la pantalla para observar el estilo visual de la cocina',
          },
        ],
        elements: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(dispatches.length, 1);
  assert.equal(dispatches[0].actions[0].tool, 'capture_visible');
  assert.equal(
    dispatches[0].actions[0].aim,
    'Capturar la pantalla para observar el estilo visual de la cocina',
  );
  const retryTaskId = dispatches[0].taskId;
  const retryCallId = `${retryTaskId}_step_1_capture_visible`;

  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: retryTaskId,
      goal: 'Inspeccionar el estilo visual de las fotos de la cocina',
      status: 'completed',
      lastStepResult: {
        callId: retryCallId,
        tool: 'capture_visible',
        args: {},
        ok: true,
        data: { imageDataUrl: 'data:image/jpeg;base64,KITCHEN_STYLE_IMG' },
        summary: 'Viewport captured.',
        readOnly: true,
        isNavigationAction: false,
      },
      results: [
        {
          callId: retryCallId,
          tool: 'capture_visible',
          ok: true,
          summary: 'Viewport captured.',
          data: { imageDataUrl: 'data:image/jpeg;base64,KITCHEN_STYLE_IMG' },
          readOnly: true,
          isNavigationAction: false,
        },
      ],
      isPureNonVisualData: false,
      allStepsFailed: false,
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  // Pre-captured multimodal inference fires with imageDataUrl and hasScreenshot: true
  const multimodalInfer = llmInfers[llmInfers.length - 1];
  assert.equal(multimodalInfer.imageDataUrl, 'data:image/jpeg;base64,KITCHEN_STYLE_IMG');
  const multimodalFrame = JSON.parse(
    (multimodalInfer.prompt ?? '').replace('[PAGE_EVENT_FRAME]\n', ''),
  );
  assert.equal(multimodalFrame.hasScreenshot, true);
  assert.equal(multimodalFrame.pageMemory?.viewportMap, undefined);

  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Kitchen photograph',
        visualContext: 'Modern open kitchen with white matte cabinets and marble countertop.',
        goalStatus: 'achieved',
        nextActions: [],
        elements: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(completed.length, 1);
  assert.equal(completed[0].result.goalStatus, 'achieved');
  assert.match(String(completed[0].result.visualContext), /white matte cabinets/i);

  brain.denervate();
});

test('OffscreenBrainUca emits enriched brain.page-knowledge with memoryKey, visitContext, appliedFilters, and url-first summary on assisted filtered URLs', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();
  seedGrantedSitePermissions(brain, ['https://catalog.example.com']);

  const pageKnowledgeEvents: BrainPageKnowledgeEvent[] = [];
  listenSignal<BrainPageKnowledgeEvent>(brain, BrainSignalType.PAGE_KNOWLEDGE, (v) =>
    pageKnowledgeEvents.push(v),
  );

  const rawUrl =
    'https://catalog.example.com/search/homes?utm_source=ads&rooms=3&sort=price_asc&gclid=xyz#results';
  const expectedMemoryKey = 'https://catalog.example.com/search/homes?rooms=3&sort=price_asc';
  const expectedCanonicalUrl = 'https://catalog.example.com/search/homes';

  emitSignal(
    brain,
    ToolDispatcherSignalType.TOOLS_UPDATED,
    {
      domainTools: {},
      toolsByName: {
        'page.click_at': {
          name: 'page.click_at',
          description: 'Click at coordinates',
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
  emitSignal(brain, BrainSignalType.RESUME, {
    reason: 'pip-opened',
  });
  emitSignal(
    brain,
    ToolDispatcherSignalType.SESSION_UPDATED,
    {
      session: {
        currentWindowId: 1,
        currentTabId: 51,
        currentUrl: rawUrl,
        currentTitle: 'Filtered homes',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const goalText = 'Filtrar viviendas de 3 habitaciones ordenadas por precio ascendente';
  const hash = 'ah_enriched_pk_1';
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_enriched_pk_1',
    language: 'es',
    userMessage: 'Filtra por 3 habitaciones y ordena por precio',
    aim: { description: goalText },
    actionHash: hash,
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });
  settlePrePlanCapture(brain);

  emitPlanStream(brain, [{ tool: 'page.click_at', args: { x: 240, y: 120 } }]);
  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_enriched_pk_1',
      goal: goalText,
      status: 'completed',
      results: [
        {
          callId: 's1',
          tool: 'page.click_at',
          ok: true,
          summary: 'Clicked filter',
          readOnly: false,
          isNavigationAction: false,
        },
      ],
      isPureNonVisualData: false,
      allStepsFailed: false,
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const loadEvt = {
    eventId: 'evt_pk_load_1',
    eventType: 'load' as const,
    actionHash: hash,
    origin: 'assisted' as const,
    tabId: 51,
    url: rawUrl,
    title: 'Filtered homes',
    viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
    target: {
      eid: 'document',
      tag: 'document',
      elementType: 'load',
      rect: { x: 0, y: 0, left: 0, top: 0, width: 1280, height: 800 },
    },
    viewportMap: {
      controls: [{ tag: 'button', text: '3+ habitaciones', state: 'selected', x: 240, y: 120 }],
      textExcerpt: '14 listings matching 3+ rooms sorted by lowest price',
      hasMedia: false,
    },
    timestamp: Date.now(),
  };

  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_pk_enriched_1',
      actionHash: hash,
      origin: 'assisted',
      frameIndex: 1,
      maxFrames: 2,
      tabId: 51,
      url: rawUrl,
      title: 'Filtered homes',
      viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
      primaryEvent: loadEvt,
      events: [loadEvt],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    { callId: 'frame_pk_enriched_1', imageDataUrl: 'data:image/jpeg;base64,PK_IMG', timestamp: Date.now() },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Filtered listing results',
        visualContext: '14 viviendas mostradas con 3+ habitaciones desde 245.000 EUR.',
        goalStatus: 'achieved',
        nextActions: [],
        elements: [],
        observedControls: ['3+ habitaciones', 'Precio ascendente'],
        appliedFilters: ['3+ habitaciones', 'Precio ascendente'],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(pageKnowledgeEvents.length, 1);
  assert.equal(pageKnowledgeEvents[0].canonicalUrl, expectedCanonicalUrl);
  assert.equal(pageKnowledgeEvents[0].memoryKey, expectedMemoryKey);
  assert.equal(pageKnowledgeEvents[0].visitContext, goalText);
  assert.deepEqual(pageKnowledgeEvents[0].appliedFilters, ['3+ habitaciones', 'Precio ascendente']);
  assert.ok(pageKnowledgeEvents[0].summary.startsWith(`url: ${expectedMemoryKey}`));
  assert.ok(pageKnowledgeEvents[0].summary.includes('filters: 3+ habitaciones, Precio ascendente'));
  assert.ok(pageKnowledgeEvents[0].summary.includes(`visit: ${goalText}`));
  assert.ok(pageKnowledgeEvents[0].summary.length <= BRAIN_MAX_PAGE_KNOWLEDGE_SUMMARY_CHARS);
  assert.equal(pageKnowledgeEvents[0].summary.includes('utm_source'), false);
  assert.equal(pageKnowledgeEvents[0].summary.includes('gclid'), false);

  // Verify BRAIN_PLAN_RULES.LIMITS authorizes verbatim http(s):// URLs recalled in learnedMemories
  assert.match(
    BRAIN_PLAN_RULES.LIMITS,
    /recalled verbatim as an exact http\(s\):\/\/ URL inside learnedMemories/i,
  );
  assert.match(BRAIN_PLAN_RULES.EXECUTION_MODEL, /verbatim inside learnedMemories/i);
  assert.match(BRAIN_VISUAL_EVENT_RULES.OBJECTIVE, /appliedFilters\[\]/i);

  brain.denervate();
});

test('OffscreenBrainUca emits brain.page-knowledge on substantive passive user frames with lastKnowledgeFingerprint dedupe and skips non-HTTP storage frames', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const pageKnowledgeEvents: BrainPageKnowledgeEvent[] = [];
  const completed: Array<{ result: Record<string, unknown> }> = [];
  listenSignal<BrainPageKnowledgeEvent>(brain, BrainSignalType.PAGE_KNOWLEDGE, (v) =>
    pageKnowledgeEvents.push(v),
  );
  listenSignal<{ result: Record<string, unknown> }>(brain, BrainSignalType.COMPLETED, (v) =>
    completed.push(v),
  );

  const pageUrl = 'https://portal.example/results?zone=north';
  emitSignal(brain, BrainSignalType.RESUME, {
    reason: 'pip-opened',
  });
  emitSignal(
    brain,
    ToolDispatcherSignalType.SESSION_UPDATED,
    {
      session: {
        currentWindowId: 1,
        currentTabId: 52,
        currentUrl: pageUrl,
        currentTitle: 'North zone listings',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  // Register assisted context so passive origin:'user' frames on this tab pass the passive Vision gate
  emitSignal(
    brain,
    ToolDispatcherSignalType.PAGE_CHANGED,
    {
      source: 'assisted',
      tabId: 52,
      url: pageUrl,
      title: 'North zone listings',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const passiveMap = {
    controls: [{ tag: 'button', text: 'Garaje', x: 300, y: 140 }],
    textExcerpt: 'North zone listings — 18 homes',
    hasMedia: false,
  };
  const makePassiveLoad = (id: string) => ({
    eventId: id,
    eventType: 'load' as const,
    actionHash: `nav_${id}`,
    origin: 'user' as const,
    tabId: 52,
    url: pageUrl,
    title: 'North zone listings',
    viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
    target: {
      eid: 'document',
      tag: 'document',
      elementType: 'load',
      rect: { x: 0, y: 0, left: 0, top: 0, width: 1280, height: 800 },
    },
    viewportMap: passiveMap,
    timestamp: Date.now(),
  });

  // 1) First substantive passive origin:'user' frame emits brain.page-knowledge and stores lastKnowledgeFingerprint
  const evt1 = makePassiveLoad('evt_u1');
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_u1',
      actionHash: evt1.actionHash,
      origin: 'user',
      frameIndex: 1,
      maxFrames: 1,
      tabId: 52,
      url: pageUrl,
      title: 'North zone listings',
      viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
      primaryEvent: evt1,
      events: [evt1],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    { callId: 'frame_u1', imageDataUrl: 'data:image/jpeg;base64,U1', timestamp: Date.now() },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Listings loaded',
        visualContext: '18 viviendas en zona norte.',
        goalStatus: 'none',
        nextActions: [],
        elements: [],
        observedControls: ['Garaje'],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(pageKnowledgeEvents.length, 1);
  assert.equal(pageKnowledgeEvents[0].memoryKey, pageUrl);
  assert.ok(pageKnowledgeEvents[0].summary.startsWith(`url: ${pageUrl}`));
  assert.ok(brain.body?.pageMemoryByUrl?.[pageUrl]?.lastKnowledgeFingerprint);

  // 2) Duplicate identical passive frame does NOT emit a second brain.page-knowledge (lastKnowledgeFingerprint dedupe)
  const evt2 = makePassiveLoad('evt_u2');
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_u2',
      actionHash: evt2.actionHash,
      origin: 'user',
      frameIndex: 1,
      maxFrames: 1,
      tabId: 52,
      url: pageUrl,
      title: 'North zone listings',
      viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
      primaryEvent: evt2,
      events: [evt2],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    { callId: 'frame_u2', imageDataUrl: 'data:image/jpeg;base64,U2', timestamp: Date.now() },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Listings reloaded',
        visualContext: '18 viviendas en zona norte.',
        goalStatus: 'none',
        nextActions: [],
        elements: [],
        observedControls: ['Garaje'],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(pageKnowledgeEvents.length, 1);

  // 3) Subsequent passive frame adding a new appliedFilters item DOES re-emit brain.page-knowledge
  const evt3 = makePassiveLoad('evt_u3');
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_u3',
      actionHash: evt3.actionHash,
      origin: 'user',
      frameIndex: 1,
      maxFrames: 1,
      tabId: 52,
      url: pageUrl,
      title: 'North zone listings',
      viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
      primaryEvent: evt3,
      events: [evt3],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    { callId: 'frame_u3', imageDataUrl: 'data:image/jpeg;base64,U3', timestamp: Date.now() },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Garage filter active',
        visualContext: '9 viviendas en zona norte con garaje incluido.',
        goalStatus: 'none',
        nextActions: [],
        elements: [],
        observedControls: ['Garaje'],
        appliedFilters: ['Con garaje'],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(pageKnowledgeEvents.length, 2);
  assert.deepEqual(pageKnowledgeEvents[1].appliedFilters, ['Con garaje']);
  assert.ok(pageKnowledgeEvents[1].summary.includes('filters: Con garaje'));

  // 4) Non-HTTP storage frame completes without emitting brain.page-knowledge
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
  const completedBeforeStorage = completed.length;
  const storageEvt = {
    eventId: 'evt_storage_nonhttp',
    eventType: 'storage' as const,
    actionHash: 'ah_storage_nonhttp',
    origin: 'user' as const,
    tabId: 0,
    url: '',
    title: '',
    viewport: { width: 0, height: 0, scrollX: 0, scrollY: 0 },
    target: {
      eid: 'storage',
      tag: 'storage',
      elementType: 'storage',
      rect: { x: 0, y: 0, left: 0, top: 0, width: 0, height: 0 },
    },
    timestamp: Date.now(),
  };
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_storage_nonhttp',
      actionHash: 'ah_storage_nonhttp',
      origin: 'user',
      frameIndex: 1,
      maxFrames: 1,
      tabId: 0,
      url: '',
      title: '',
      viewport: { width: 0, height: 0, scrollX: 0, scrollY: 0 },
      primaryEvent: storageEvt,
      events: [storageEvt],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Storage updated',
        visualContext: 'User requirements updated in local storage.',
        goalStatus: 'none',
        nextActions: [],
        elements: [],
        observedControls: ['Requirements'],
        appliedFilters: ['Budget 300k'],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(completed.length, completedBeforeStorage + 1);
  assert.equal(pageKnowledgeEvents.length, 2);

  brain.denervate();
});

test('OffscreenBrainUca resolves newest enriched outline from non-load/post-click frame.events over older or empty primaryEvent, persists in pageMemoryByUrl, and exposes opaquely in [PAGE_EVENT_FRAME] and [BRAIN_REQUEST]', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const llmInfers: Array<{ prompt?: string; imageDataUrl?: string }> = [];
  listenSignal<{ prompt?: string; imageDataUrl?: string }>(brain, LlmSignalType.INFER, (v) =>
    llmInfers.push(v),
  );
  listenSignal<{ prompt?: string; imageDataUrl?: string }>(brain, LlmSignalType.STREAM, (v) =>
    llmInfers.push(v),
  );

  const pageUrl = 'https://portal.example/listing/spa-42';
  emitSignal(
    brain,
    ToolDispatcherSignalType.TOOLS_UPDATED,
    {
      domainTools: {},
      toolsByName: {
        'page.scroll': {
          name: 'page.scroll',
          description: 'Scroll page or jump to eid/targetY',
          inputSchema: {
            type: 'object',
            properties: {
              direction: { type: 'string' },
              eid: { type: 'string' },
              targetY: { type: 'number' },
            },
          },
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
  emitSignal(brain, BrainSignalType.RESUME, {
    reason: 'pip-opened',
  });
  emitSignal(
    brain,
    ToolDispatcherSignalType.SESSION_UPDATED,
    {
      session: {
        currentWindowId: 1,
        currentTabId: 61,
        currentUrl: pageUrl,
        currentTitle: 'SPA Listing 42',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.PAGE_CHANGED,
    {
      source: 'assisted',
      tabId: 61,
      url: pageUrl,
      title: 'SPA Listing 42',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const olderOutline = {
    scrollHeight: 2400,
    viewportHeight: 800,
    sections: [
      {
        eid: 'sec_old_summary',
        heading: 'Resumen inicial',
        docY: 180,
        yPct: 8,
        height: 220,
        scrollTargetY: 120,
        snippet: 'Contenido previo al clic en pestaña de características.',
      },
    ],
  };

  const newestOutline = {
    scrollHeight: 3600,
    viewportHeight: 800,
    sections: [
      {
        eid: 'sec_energy_cert',
        heading: 'Certificado energético',
        docY: 1420,
        yPct: 39,
        height: 310,
        scrollTargetY: 1175,
        snippet: 'Consumo energético B (48 kWh/m2 año) y emisiones B (9 kg CO2/m2 año).',
      },
      {
        eid: 'sec_amenities',
        heading: 'Equipamiento',
        docY: 1890,
        yPct: 53,
        height: 280,
        scrollTargetY: 1630,
        snippet: 'Aire acondicionado por conductos, aerotermia y plaza de garaje incluida.',
      },
    ],
  };

  const sharedViewportMap = {
    controls: [{ tag: 'button', text: 'Características', x: 320, y: 180 }],
    textExcerpt: 'Ficha actualizada tras abrir pestaña de detalles técnicos',
    hasMedia: false,
  };

  // Case A: primaryEvent is a click event without outline, while later focus event in frame.events carries newestOutline
  const clickPrimaryEvt = {
    eventId: 'evt_click_primary',
    eventType: 'click' as const,
    actionHash: 'ah_post_click_outline_1',
    origin: 'user' as const,
    tabId: 61,
    url: pageUrl,
    title: 'SPA Listing 42',
    viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
    target: {
      eid: 'tab_features',
      tag: 'button',
      elementType: 'button',
      rect: { x: 320, y: 180, left: 260, top: 164, width: 120, height: 32 },
    },
    timestamp: Date.now(),
  };

  const earlierOutlineEvt = {
    eventId: 'evt_older_focus',
    eventType: 'focus' as const,
    actionHash: 'ah_post_click_outline_1',
    origin: 'user' as const,
    tabId: 61,
    url: pageUrl,
    title: 'SPA Listing 42',
    viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
    target: {
      eid: 'document',
      tag: 'document',
      elementType: 'focus',
      rect: { x: 0, y: 0, left: 0, top: 0, width: 1280, height: 800 },
    },
    outline: olderOutline,
    viewportMap: sharedViewportMap,
    timestamp: Date.now() + 10,
  };

  const latestFocusEvt = {
    eventId: 'evt_latest_focus',
    eventType: 'focus' as const,
    actionHash: 'ah_post_click_outline_1',
    origin: 'user' as const,
    tabId: 61,
    url: pageUrl,
    title: 'SPA Listing 42',
    viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
    target: {
      eid: 'document',
      tag: 'document',
      elementType: 'focus',
      rect: { x: 0, y: 0, left: 0, top: 0, width: 1280, height: 800 },
    },
    outline: newestOutline,
    viewportMap: sharedViewportMap,
    timestamp: Date.now() + 260,
  };

  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_post_click_outline_1',
      actionHash: 'ah_post_click_outline_1',
      origin: 'user',
      frameIndex: 1,
      maxFrames: 1,
      tabId: 61,
      url: pageUrl,
      title: 'SPA Listing 42',
      viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
      primaryEvent: clickPrimaryEvt,
      events: [clickPrimaryEvt, earlierOutlineEvt, latestFocusEvt],
      timestamp: Date.now() + 260,
    },
    'offscreen-brain:offscreen-frame-window',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    { callId: 'frame_post_click_outline_1', imageDataUrl: 'data:image/jpeg;base64,OUTLINE1', timestamp: Date.now() + 260 },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  assert.equal(llmInfers.length, 1);
  const framePrompt1 = JSON.parse((llmInfers[0].prompt ?? '').replace('[PAGE_EVENT_FRAME]\n', ''));
  assert.deepEqual(framePrompt1.pageMemory?.outline, newestOutline);

  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Tab features opened',
        visualContext: 'Pestaña de características abierta en la ficha.',
        goalStatus: 'none',
        nextActions: [],
        elements: [],
        observedControls: ['Características'],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.deepEqual(brain.body?.pageMemoryByUrl?.[pageUrl]?.outline, newestOutline);

  // Case B: primaryEvent itself carries an older outline, while a later focus event in frame.events carries a newer outline
  const updatedOutline = {
    scrollHeight: 3900,
    viewportHeight: 800,
    sections: [
      {
        eid: 'sec_price_history',
        heading: 'Histórico de precios',
        docY: 2350,
        yPct: 60,
        height: 290,
        scrollTargetY: 2105,
        snippet: 'Bajó 15.000 EUR el 12 de noviembre.',
      },
    ],
  };

  const olderLoadPrimaryEvt = {
    eventId: 'evt_older_load_primary',
    eventType: 'load' as const,
    actionHash: 'ah_post_click_outline_2',
    origin: 'user' as const,
    tabId: 61,
    url: pageUrl,
    title: 'SPA Listing 42',
    viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
    target: {
      eid: 'document',
      tag: 'document',
      elementType: 'load',
      rect: { x: 0, y: 0, left: 0, top: 0, width: 1280, height: 800 },
    },
    outline: olderOutline,
    viewportMap: sharedViewportMap,
    timestamp: Date.now() + 400,
  };

  const supersededFocusEvt = {
    eventId: 'evt_superseded_focus',
    eventType: 'focus' as const,
    actionHash: 'ah_post_click_outline_2',
    origin: 'user' as const,
    tabId: 61,
    url: pageUrl,
    title: 'SPA Listing 42',
    viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
    target: {
      eid: 'document',
      tag: 'document',
      elementType: 'focus',
      rect: { x: 0, y: 0, left: 0, top: 0, width: 1280, height: 800 },
    },
    outline: updatedOutline,
    viewportMap: sharedViewportMap,
    timestamp: Date.now() + 500,
  };

  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_post_click_outline_2',
      actionHash: 'ah_post_click_outline_2',
      origin: 'user',
      frameIndex: 1,
      maxFrames: 1,
      tabId: 61,
      url: pageUrl,
      title: 'SPA Listing 42',
      viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
      primaryEvent: olderLoadPrimaryEvt,
      events: [olderLoadPrimaryEvt, supersededFocusEvt],
      timestamp: Date.now() + 500,
    },
    'offscreen-brain:offscreen-frame-window',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    { callId: 'frame_post_click_outline_2', imageDataUrl: 'data:image/jpeg;base64,OUTLINE2', timestamp: Date.now() + 500 },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  assert.equal(llmInfers.length, 2);
  const framePrompt2 = JSON.parse((llmInfers[1].prompt ?? '').replace('[PAGE_EVENT_FRAME]\n', ''));
  assert.deepEqual(framePrompt2.pageMemory?.outline, updatedOutline);

  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
        targetDescription: 'Price history loaded',
        visualContext: 'Histórico de precios visible tras la actualización SPA.',
        goalStatus: 'none',
        nextActions: [],
        elements: [],
        observedControls: ['Histórico de precios'],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.deepEqual(brain.body?.pageMemoryByUrl?.[pageUrl]?.outline, updatedOutline);

  // Incoming brain.turn exposes the persisted enriched outline opaquely in [BRAIN_REQUEST]
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_enriched_outline_1',
    language: 'es',
    userMessage: 'Muéstrame el histórico de precios',
    aim: { description: 'Desplazar a la sección de histórico de precios' },
    actionHash: 'ah_turn_enriched_outline_1',
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now() + 600,
  });

  assert.equal(llmInfers.length, 3);
  const planRequest = JSON.parse((llmInfers[2].prompt ?? '').replace('[BRAIN_REQUEST]\n', ''));
  assert.deepEqual(planRequest.pageMemory?.outline, updatedOutline);

  // Verify updated prompt guidance for enriched outline & direct centered scroll
  assert.match(BRAIN_PLAN_RULES.INPUTS, /eid\?, heading, docY, yPct, height\?, scrollTargetY\?, snippet\?/i);
  assert.match(BRAIN_PLAN_RULES.EXECUTION_MODEL, /scrollTargetY.*fallback docY/i);
  assert.match(BRAIN_VISUAL_EVENT_RULES.OBJECTIVE, /scrollTargetY.*snippet/i);
  assert.match(BRAIN_VISUAL_EVENT_RULES.VALIDATION, /direction: "to", passing eid when present and targetY: scrollTargetY/i);
  assert.match(BRAIN_VISUAL_EVENT_RULES.LIMITS, /docY, scrollTargetY, and eid.*strictly for scroll direction: "to"/i);

  brain.denervate();
});

test('BRAIN_PLAN_RULES and BRAIN_VISUAL_EVENT_RULES enforce explicit user confirmation MUST before entering SERP results', () => {
  assert.match(
    BRAIN_PLAN_RULES.LIMITS,
    /entering or clicking a SERP result MUST ONLY occur when userMessage and activeAim explicitly choose or confirm that destination — NEVER autonomously after a search; for general searches without a chosen site, invoke search ONLY and stop on results so the user can choose/i,
  );
  assert.match(
    BRAIN_VISUAL_EVENT_RULES.LIMITS,
    /when \[PAGE_EVENT_FRAME\] displays a SERP without explicit user confirmation in activeAim\/userMessage choosing a site\/result, Brain MUST list visible options in visualContext and return goalStatus="achieved" with nextActions=\[\] — NEVER autonomously clicking a result or invoking navigate\/open_tab/i,
  );
});

test('OffscreenBrainUca fast-paths side-panel UI actions like open_workspace in 0-LLM with domain side-panel and goalStatus achieved', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const frameCancels: Array<{ actionHash?: string; reason?: string }> = [];
  const captures: Array<{ callId: string }> = [];
  const llmInfers: Array<{ prompt?: string }> = [];
  const completed: Array<{
    purpose: string;
    tool: string;
    summary: string;
    result: Record<string, unknown>;
  }> = [];

  listenSignal<(typeof frameCancels)[number]>(brain, FrameWindowSignalType.CANCEL, (v) =>
    frameCancels.push(v),
  );
  listenSignal<(typeof captures)[number]>(brain, ToolDispatcherSignalType.CAPTURE_VISIBLE, (v) =>
    captures.push(v),
  );
  listenSignal<(typeof llmInfers)[number]>(brain, LlmSignalType.INFER, (v) => llmInfers.push(v));
  listenSignal<(typeof llmInfers)[number]>(brain, LlmSignalType.STREAM, (v) => llmInfers.push(v));
  listenSignal<(typeof completed)[number]>(brain, BrainSignalType.COMPLETED, (v) =>
    completed.push(v),
  );

  emitSignal(
    brain,
    ToolDispatcherSignalType.TOOLS_UPDATED,
    {
      domainTools: {},
      toolsByName: {
        open_workspace: {
          name: 'open_workspace',
          description: 'Open full-tab Workspace app on a specific tab',
          inputSchema: { type: 'object', properties: { tab: { type: 'string' } } },
          domain: 'side-panel',
          executor: 'dispatcher',
          resource: 'side-panel',
          readOnly: false,
          persistOnCancel: false,
        },
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const hash = 'ah_workspace_1';
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_ws_1',
    language: 'es',
    userMessage: 'Abre los datos sensibles de la app',
    aim: { description: 'Abrir la sección sensitive-data del Workspace' },
    actionHash: hash,
    actionHashExpiresAt: Date.now() + 30_000,
    timestamp: Date.now(),
  });

  emitPlanStream(brain, [{ tool: 'open_workspace', args: { tab: 'sensitive-data' } }]);
  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_ws_1',
      goal: 'Abrir la sección sensitive-data del Workspace',
      status: 'completed',
      lastStepResult: {
        callId: 'turn_ws_1_step_1_open_workspace',
        tool: 'open_workspace',
        args: { tab: 'sensitive-data' },
        ok: true,
        readOnly: false,
        isNavigationAction: false,
        summary: 'Opened workspace on sensitive-data.',
        data: { ok: true, tab: 'sensitive-data' },
      },
      results: [
        {
          callId: 'turn_ws_1_step_1_open_workspace',
          tool: 'open_workspace',
          ok: true,
          summary: 'Opened workspace on sensitive-data.',
          data: { ok: true, tab: 'sensitive-data' },
          readOnly: false,
          isNavigationAction: false,
        },
      ],
      isPureNonVisualData: true,
      allStepsFailed: false,
      primaryDomain: 'side-panel',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  assert.equal(completed.length, 1);
  assert.equal(captures.length, 0);
  assert.equal(llmInfers.length, 1);
  assert.equal(completed[0].tool, 'open_workspace');
  assert.equal(completed[0].result.ok, true);
  assert.equal(completed[0].result.domain, 'side-panel');
  assert.equal(completed[0].result.deterministicFastPath, true);
  assert.equal(completed[0].result.goalStatus, 'achieved');
  assert.equal(
    frameCancels.some((c) => c.actionHash === hash && c.reason === 'deterministic_completed'),
    true,
  );
  assert.equal(brain.body?.activeGoal, null);
  assert.equal(brain.body?.taskPhase, 'idle');

  brain.denervate();
});

test('OffscreenBrainUca routes turn_plan and visual_event on llm.stream with emitFields/emitItemKeys/useFreshClone, parses resilient llm.fields item-by-item, and fails empty fields cleanly', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const inferPayloads: Array<{ intent?: string; tools?: unknown[] }> = [];
  const streamPayloads: Array<{
    intent?: string;
    systemInstruction?: string;
    imageDataUrl?: string;
    emitFields?: boolean;
    emitItemKeys?: string[];
    useFreshClone?: boolean;
    omitResponseConstraintInput?: boolean;
    responseConstraint?: Record<string, unknown>;
  }> = [];
  const completed: Array<{ purpose: string; result: Record<string, unknown> }> = [];
  const failed: Array<{ operation: string; message: string }> = [];

  listenSignal<(typeof inferPayloads)[number]>(brain, LlmSignalType.INFER, (v) =>
    inferPayloads.push(v),
  );
  listenSignal<(typeof streamPayloads)[number]>(brain, LlmSignalType.STREAM, (v) =>
    streamPayloads.push(v),
  );
  listenSignal<(typeof completed)[number]>(brain, BrainSignalType.COMPLETED, (v) =>
    completed.push(v),
  );
  listenSignal<(typeof failed)[number]>(brain, BrainSignalType.FAILED, (v) => failed.push(v));

  emitSignal(brain, BrainSignalType.RESUME, { reason: 'pip-opened' });
  emitSignal(
    brain,
    ToolDispatcherSignalType.TOOLS_UPDATED,
    {
      domainTools: {},
      toolsByName: {
        'page.scroll': {
          name: 'page.scroll',
          description: 'Scroll page',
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
        currentTabId: 71,
        currentUrl: 'https://example.test/list',
        currentTitle: 'Catalog',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  // Part A: both turn_plan and visual_event use llm.stream; turn_plan serializes AuthorizedTOOLS and sets emitItemKeys:['actions']
  const hashA = 'ah_resilient_a';
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_resilient_a',
    language: 'en',
    userMessage: 'Check listings',
    aim: { description: 'Read visible listings' },
    actionHash: hashA,
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });
  settlePrePlanCapture(brain);

  assert.equal(inferPayloads.length, 0);
  assert.equal(streamPayloads.length, 1);
  assert.equal(streamPayloads[0].intent, LlmIntent.TOOLING);
  assert.equal(streamPayloads[0].emitFields, true);
  assert.deepEqual(streamPayloads[0].emitItemKeys, ['actions']);
  assert.equal(streamPayloads[0].useFreshClone, true);
  assert.equal(streamPayloads[0].omitResponseConstraintInput, true);
  assert.equal(
    (streamPayloads[0].systemInstruction ?? '').includes('AuthorizedTOOLS:'),
    true,
  );
  const planProps = (streamPayloads[0].responseConstraint as { properties?: Record<string, unknown> } | undefined)?.properties;
  assert.equal(Boolean(planProps && 'actions' in planProps), true);

  emitPlanStream(brain, [{ tool: 'page.scroll', args: { direction: 'down' } }]);
  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_resilient_a',
      goal: 'Read visible listings',
      status: 'completed',
      results: [
        {
          callId: 'step_1',
          tool: 'page.scroll',
          ok: true,
          summary: 'Scrolled',
          readOnly: false,
          isNavigationAction: false,
        },
      ],
      isPureNonVisualData: false,
      allStepsFailed: false,
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_resilient_a',
      actionHash: hashA,
      origin: 'assisted',
      tabId: 71,
      url: 'https://example.test/list',
      title: 'Catalog',
      viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 300 },
      frameIndex: 1,
      maxFrames: 2,
      primaryEvent: {
        eventId: 'evt_res_a',
        eventType: 'scroll',
        origin: 'assisted',
        actionHash: hashA,
        tabId: 71,
        url: 'https://example.test/list',
        title: 'Catalog',
        viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 300 },
        target: { eid: 'doc', tag: 'document', elementType: 'scroll', rect: { x: 0, y: 0, left: 0, top: 0, width: 1280, height: 800 } },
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
      callId: 'frame_resilient_a',
      imageDataUrl: 'data:image/jpeg;base64,RESILIENT',
      url: 'https://example.test/list',
      title: 'Catalog',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  assert.equal(inferPayloads.length, 0);
  assert.equal(streamPayloads.length, 2);
  assert.equal(streamPayloads[1].imageDataUrl, 'data:image/jpeg;base64,RESILIENT');
  assert.equal(streamPayloads[1].emitFields, true);
  assert.equal(streamPayloads[1].useFreshClone, true);
  assert.equal(streamPayloads[1].omitResponseConstraintInput, true);
  const visualProps = (streamPayloads[1].responseConstraint as { properties?: Record<string, unknown> } | undefined)?.properties;
  assert.equal(Boolean(visualProps && 'visualContext' in visualProps), true);

  const manyElements = [
    { tag: 'div', text: 'Invalid out-of-range', x: 1500, y: 100 },
    ...Array.from({ length: 25 }, (_, i) => ({
      tag: 'article',
      text: `Listing ${i + 1}`,
      x: 100 + i,
      y: 200,
    })),
  ];

  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
      targetDescription: 'Results grid',
      visualContext: 'Listing 1: 340,000 EUR, 3 rooms.',
      goalStatus: 'achieved',
      elements: manyElements,
      observedControls: ['Sort', '', 'Price filter'],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(completed.length, 1);
  assert.equal(failed.length, 0);
  assert.equal(completed[0].result.elementsCount, 24);
  assert.equal(brain.body?.lastVisualContext?.elements.length, 24);

  // Part B: empty {} fields ({ timestamp }) from StreamTransformer MUST emit brain.failed cleanly
  const hashB = 'ah_resilient_b';
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_resilient_b',
    language: 'en',
    userMessage: 'Check details',
    aim: { description: 'Read details' },
    actionHash: hashB,
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });
  settlePrePlanCapture(brain);

  emitPlanStream(brain, [{ tool: 'page.scroll', args: { direction: 'down' } }]);
  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_resilient_b',
      goal: 'Read details',
      status: 'completed',
      results: [
        {
          callId: 'step_2',
          tool: 'page.scroll',
          ok: true,
          summary: 'Scrolled',
          readOnly: false,
          isNavigationAction: false,
        },
      ],
      isPureNonVisualData: false,
      allStepsFailed: false,
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_resilient_b',
      actionHash: hashB,
      origin: 'assisted',
      tabId: 71,
      url: 'https://example.test/list',
      title: 'Catalog',
      viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 600 },
      frameIndex: 1,
      maxFrames: 2,
      primaryEvent: {
        eventId: 'evt_res_b',
        eventType: 'scroll',
        origin: 'assisted',
        actionHash: hashB,
        tabId: 71,
        url: 'https://example.test/list',
        title: 'Catalog',
        viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 600 },
        target: { eid: 'doc', tag: 'document', elementType: 'scroll', rect: { x: 0, y: 0, left: 0, top: 0, width: 1280, height: 800 } },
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
      callId: 'frame_resilient_b',
      imageDataUrl: 'data:image/jpeg;base64,RESILIENT_B',
      url: 'https://example.test/list',
      title: 'Catalog',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    { timestamp: Date.now() },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(completed.length, 1);
  assert.equal(failed.length, 1);
  assert.equal(failed[0].operation, 'visual_event_validation');

  brain.denervate();
});

test('OffscreenBrainUca drops orphaned queuedVisualFrame sharing actionHash across URL change when activeGoal finishes achieved', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();
  seedGrantedSitePermissions(brain, ['https://example.test']);

  const llmStreams: Array<{ prompt?: string }> = [];
  const captures: Array<{ callId: string }> = [];
  const completed: Array<{ purpose: string; result: Record<string, unknown> }> = [];
  listenSignal<{ prompt?: string }>(brain, LlmSignalType.STREAM, (v) => llmStreams.push(v));
  listenSignal<{ callId: string }>(brain, ToolDispatcherSignalType.CAPTURE_VISIBLE, (v) => captures.push(v));
  listenSignal<(typeof completed)[number]>(brain, BrainSignalType.COMPLETED, (v) => completed.push(v));

  emitSignal(brain, BrainSignalType.RESUME, { reason: 'pip-opened' });
  emitSignal(
    brain,
    ToolDispatcherSignalType.TOOLS_UPDATED,
    {
      domainTools: {},
      toolsByName: {
        'page.click_at': {
          name: 'page.click_at',
          description: 'Click element',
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
        currentTabId: 77,
        currentUrl: 'https://example.test/url-a',
        currentTitle: 'Page A',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const hash = 'ah_orphan_drop';
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_orphan_drop',
    language: 'en',
    userMessage: 'Open details tab',
    aim: { description: 'Open details tab and confirm heading' },
    actionHash: hash,
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });
  settlePrePlanCapture(brain);

  emitPlanStream(brain, [{ tool: 'page.click_at', args: { x: 120, y: 240 } }]);
  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_orphan_drop',
      goal: 'Open details tab and confirm heading',
      status: 'completed',
      results: [
        {
          callId: 'step_click',
          tool: 'page.click_at',
          ok: true,
          summary: 'Clicked',
          readOnly: false,
          isNavigationAction: false,
        },
      ],
      isPureNonVisualData: false,
      allStepsFailed: false,
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_url_a',
      actionHash: hash,
      origin: 'assisted',
      tabId: 77,
      url: 'https://example.test/url-a',
      title: 'Page A',
      viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
      frameIndex: 1,
      maxFrames: 2,
      primaryEvent: {
        eventId: 'evt_a',
        eventType: 'click',
        origin: 'assisted',
        actionHash: hash,
        tabId: 77,
        url: 'https://example.test/url-a',
        title: 'Page A',
        viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
        target: { eid: 'btn', tag: 'button', elementType: 'button', rect: { x: 120, y: 240, left: 100, top: 220, width: 40, height: 40 } },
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
      callId: 'frame_url_a',
      imageDataUrl: 'data:image/jpeg;base64,URL_A',
      url: 'https://example.test/url-a',
      title: 'Page A',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_url_b',
      actionHash: hash,
      origin: 'assisted',
      tabId: 77,
      url: 'https://example.test/url-b',
      title: 'Page B',
      viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
      frameIndex: 2,
      maxFrames: 2,
      primaryEvent: {
        eventId: 'evt_b',
        eventType: 'load',
        origin: 'assisted',
        actionHash: hash,
        tabId: 77,
        url: 'https://example.test/url-b',
        title: 'Page B',
        viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
        target: { eid: 'doc', tag: 'document', elementType: 'load', rect: { x: 0, y: 0, left: 0, top: 0, width: 1280, height: 800 } },
        timestamp: Date.now(),
      },
      events: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  assert.equal(brain.body?.queuedVisualFrame?.frameId, 'frame_url_b');

  const streamCountBeforeCompletion = llmStreams.length;
  const captureCountBeforeCompletion = captures.length;

  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
      targetDescription: 'Details button',
      visualContext: 'Details tab is open and heading confirmed.',
      goalStatus: 'achieved',
      elements: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(completed.length, 1);
  assert.equal(brain.body?.queuedVisualFrame, null);
  assert.equal(brain.body?.activeVisualFrame, null);
  assert.equal(brain.body?.activeGoal, null);
  assert.equal(llmStreams.length, streamCountBeforeCompletion);
  assert.equal(captures.length, captureCountBeforeCompletion);

  brain.denervate();
});

test('OffscreenBrainUca streams turn_plan (llm.item -> enqueue-tool, llm.fields -> seal-task), consumes actionHash once on tool 0, reuses it on tool 1, and registers FrameWindow once', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const enqueuedTools: Array<{
    taskId: string;
    goal: string;
    stepAim?: string;
    actionHash?: string;
    tool: string;
    args: Record<string, unknown>;
  }> = [];
  const sealedTasks: Array<{ taskId: string }> = [];
  const frameRegisters: Array<{ actionHash: string; aim: string }> = [];
  const aimTraces: Array<{ stage: string; reset?: boolean }> = [];

  listenSignal<(typeof enqueuedTools)[number]>(
    brain,
    ToolDispatcherSignalType.ENQUEUE_TOOL,
    (v) => enqueuedTools.push(v),
  );
  listenSignal<(typeof sealedTasks)[number]>(
    brain,
    ToolDispatcherSignalType.SEAL_TASK,
    (v) => sealedTasks.push(v),
  );
  listenSignal<(typeof frameRegisters)[number]>(
    brain,
    FrameWindowSignalType.REGISTER_ACTION,
    (v) => frameRegisters.push(v),
  );
  listenSignal<(typeof aimTraces)[number]>(
    brain,
    BrainSignalType.AIM_TRACE,
    (v) => aimTraces.push(v),
  );

  emitSignal(
    brain,
    ToolDispatcherSignalType.TOOLS_UPDATED,
    {
      domainTools: {},
      toolsByName: {
        'page.click_at': {
          name: 'page.click_at',
          description: 'Click element',
          inputSchema: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' } } },
          domain: 'interaction-page',
          executor: 'interaction-page',
          resource: 'page',
          readOnly: false,
        },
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

  const hash = 'ah_stream_oneshot_1';
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_stream_1',
    language: 'en',
    userMessage: 'Click button and scroll down',
    aim: { description: 'Open panel and inspect results' },
    actionHash: hash,
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });
  settlePrePlanCapture(brain);

  // Tool 0 arrives via llm.item -> one-shot actionHash consumed, FrameWindow registered once, enqueued
  emitSignal(
    brain,
    LlmSignalType.ITEM,
    {
      key: 'actions',
      index: 0,
      item: {
        tool: 'page.click_at',
        argsJson: JSON.stringify({ x: 100, y: 200 }),
        aim: 'Open filter drawer',
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(enqueuedTools.length, 1);
  assert.equal(enqueuedTools[0].taskId, 'turn_stream_1');
  assert.equal(enqueuedTools[0].tool, 'page.click_at');
  assert.equal(enqueuedTools[0].stepAim, 'Open filter drawer');
  assert.equal(enqueuedTools[0].actionHash, hash);
  assert.equal(brain.body?.activeActionHash, null);
  assert.equal(brain.body?.activeActionHashExpiresAt, null);
  assert.equal(brain.body?.streamedToolCount, 1);
  assert.equal(brain.body?.taskPhase, 'executing');
  assert.equal(frameRegisters.length, 1);
  assert.equal(aimTraces.some((t) => t.stage === 'started' && t.reset === true), true);

  // Tool 1 arrives via llm.item -> reuses activeGoal.actionHash without re-registering FrameWindow
  emitSignal(
    brain,
    LlmSignalType.ITEM,
    {
      key: 'actions',
      index: 1,
      item: {
        tool: 'page.scroll',
        argsJson: JSON.stringify({ direction: 'down' }),
        aim: 'Inspect results below',
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(enqueuedTools.length, 2);
  assert.equal(enqueuedTools[1].taskId, 'turn_stream_1');
  assert.equal(enqueuedTools[1].tool, 'page.scroll');
  assert.equal(enqueuedTools[1].actionHash, hash);
  assert.equal(brain.body?.streamedToolCount, 2);
  assert.equal(frameRegisters.length, 1);
  assert.equal(sealedTasks.length, 0);

  // Stream completes with llm.fields -> seals task and resets llmMode to idle
  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
      actions: [
        { tool: 'page.click_at', argsJson: JSON.stringify({ x: 100, y: 200 }), aim: 'Open filter drawer' },
        { tool: 'page.scroll', argsJson: JSON.stringify({ direction: 'down' }), aim: 'Inspect results below' },
      ],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(sealedTasks.length, 1);
  assert.equal(sealedTasks[0].taskId, 'turn_stream_1');
  assert.equal(brain.body?.llmMode, 'idle');

  emitSignal(brain, BrainSignalType.CANCEL, { reason: 'test_cleanup' });
  brain.denervate();
});

test('OffscreenBrainUca preserves awaiting_confirmation taskPhase when tool 1 arrives via llm.item after tool 0 requested confirmation', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const enqueuedTools: Array<{ tool: string; taskId: string }> = [];
  const sealedTasks: Array<{ taskId: string }> = [];

  listenSignal<(typeof enqueuedTools)[number]>(
    brain,
    ToolDispatcherSignalType.ENQUEUE_TOOL,
    (v) => enqueuedTools.push(v),
  );
  listenSignal<(typeof sealedTasks)[number]>(
    brain,
    ToolDispatcherSignalType.SEAL_TASK,
    (v) => sealedTasks.push(v),
  );

  emitSignal(
    brain,
    ToolDispatcherSignalType.TOOLS_UPDATED,
    {
      domainTools: {},
      toolsByName: {
        delete_user_data: {
          name: 'delete_user_data',
          description: 'Delete saved item',
          inputSchema: { type: 'object', properties: { collection: { type: 'string' } } },
          domain: 'user-data',
          executor: 'dispatcher',
          resource: 'user-data',
          readOnly: false,
          requiresConfirmation: true,
        },
        'page.scroll': {
          name: 'page.scroll',
          description: 'Scroll page',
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

  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_confirm_clobber_1',
    language: 'en',
    userMessage: 'Delete favorite and scroll',
    aim: { description: 'Delete saved item and scroll' },
    actionHash: 'ah_confirm_clobber_1',
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });
  settlePrePlanCapture(brain);

  // Tool 0 streams while TaskPlanner holds D3 open-stream until seal; simulate ToolDispatcher raising confirmation-required mid-stream -> taskPhase = 'awaiting_confirmation'
  emitSignal(
    brain,
    LlmSignalType.ITEM,
    {
      key: 'actions',
      index: 0,
      item: {
        tool: 'delete_user_data',
        argsJson: JSON.stringify({ collection: 'properties' }),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.CONFIRMATION_REQUIRED,
    {
      taskId: 'turn_confirm_clobber_1',
      confirmationId: 'conf_clobber_1',
      title: 'Delete saved item',
      summary: 'Delete saved item',
      voiceCommand: 'Confirm delete saved item',
      expiresAt: Date.now() + 60_000,
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  assert.equal(brain.body?.taskPhase, 'awaiting_confirmation');

  // Tool 1 arrives while waiting for confirmation -> enqueued without overwriting taskPhase back to executing
  emitSignal(
    brain,
    LlmSignalType.ITEM,
    {
      key: 'actions',
      index: 1,
      item: {
        tool: 'page.scroll',
        argsJson: JSON.stringify({ direction: 'down' }),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );
  assert.equal(enqueuedTools.length, 2);
  assert.equal(brain.body?.taskPhase, 'awaiting_confirmation');

  // Sealing stream keeps awaiting_confirmation intact
  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    { actions: [], timestamp: Date.now() },
    'offscreen-brain:offscreen-llm',
  );
  assert.equal(sealedTasks.length, 1);
  assert.equal(brain.body?.taskPhase, 'awaiting_confirmation');
  assert.equal(brain.body?.llmMode, 'idle');

  emitSignal(brain, BrainSignalType.CANCEL, { reason: 'test-cleanup' });
  brain.denervate();
});

test('OffscreenBrainUca cancels in-flight Llm stream when ToolDispatcher completes with allStepsFailed mid-stream', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const llmCancels: Array<{ reason?: string }> = [];
  const failed: Array<{ operation: string }> = [];

  listenSignal<{ reason?: string }>(brain, LlmSignalType.CANCEL, (v) => llmCancels.push(v));
  listenSignal<{ operation: string }>(brain, BrainSignalType.FAILED, (v) => failed.push(v));

  emitSignal(
    brain,
    ToolDispatcherSignalType.TOOLS_UPDATED,
    {
      domainTools: {},
      toolsByName: {
        'page.scroll': {
          name: 'page.scroll',
          description: 'Scroll page',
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

  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_shortcircuit_1',
    language: 'en',
    userMessage: 'Scroll down',
    aim: { description: 'Scroll down on page' },
    actionHash: 'ah_shortcircuit_1',
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });
  settlePrePlanCapture(brain);

  emitSignal(
    brain,
    LlmSignalType.ITEM,
    {
      key: 'actions',
      index: 0,
      item: { tool: 'page.scroll', argsJson: JSON.stringify({ direction: 'down' }) },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );
  assert.equal(brain.body?.llmMode, 'turn_plan');

  // ToolDispatcher short-circuits before llm.fields arrives
  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_shortcircuit_1',
      goal: 'Scroll down on page',
      status: 'failed',
      results: [
        {
          callId: 'c1',
          tool: 'page.scroll',
          ok: false,
          error: 'DOM detached',
          summary: 'Failed to scroll',
          readOnly: false,
          isNavigationAction: false,
        },
      ],
      isPureNonVisualData: false,
      allStepsFailed: true,
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  assert.equal(llmCancels.some((c) => c.reason === 'task_short_circuited'), true);
  assert.equal(brain.body?.llmMode, 'idle');
  assert.equal(brain.body?.taskPhase, 'idle');
  assert.equal(failed.length, 1);

  brain.denervate();
});

test('OffscreenBrainUca cancels ToolDispatcher and FrameWindow on mid-stream llm.error after items were already enqueued', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const toolCancels: Array<{ reason: string; keepPersistent?: boolean }> = [];
  const frameCancels: Array<{ reason?: string }> = [];
  const failed: Array<{ operation: string; message: string }> = [];

  listenSignal<(typeof toolCancels)[number]>(
    brain,
    ToolDispatcherSignalType.CANCEL,
    (v) => toolCancels.push(v),
  );
  listenSignal<(typeof frameCancels)[number]>(
    brain,
    FrameWindowSignalType.CANCEL,
    (v) => frameCancels.push(v),
  );
  listenSignal<(typeof failed)[number]>(
    brain,
    BrainSignalType.FAILED,
    (v) => failed.push(v),
  );

  emitSignal(
    brain,
    ToolDispatcherSignalType.TOOLS_UPDATED,
    {
      domainTools: {},
      toolsByName: {
        'page.scroll': {
          name: 'page.scroll',
          description: 'Scroll page',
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

  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_stream_err_1',
    language: 'en',
    userMessage: 'Scroll down',
    aim: { description: 'Scroll page' },
    actionHash: 'ah_stream_err_1',
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });
  settlePrePlanCapture(brain);

  emitSignal(
    brain,
    LlmSignalType.ITEM,
    {
      key: 'actions',
      index: 0,
      item: { tool: 'page.scroll', argsJson: JSON.stringify({ direction: 'down' }) },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  emitSignal(
    brain,
    LlmSignalType.ERROR,
    { error: 'stream aborted unexpectedly', timestamp: Date.now() },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(
    toolCancels.some((c) => c.reason === 'llm_stream_error' && c.keepPersistent === true),
    true,
  );
  assert.equal(frameCancels.some((c) => c.reason === 'llm_stream_error'), true);
  assert.equal(brain.body?.llmMode, 'idle');
  assert.equal(brain.body?.taskPhase, 'idle');
  assert.equal(failed.length, 1);

  brain.denervate();
});

test('OffscreenBrainUca dispatches visual_event retry via tool-dispatcher.dispatch-task preserving optional aim', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const dispatches: Array<{
    taskId: string;
    goal: string;
    stepAim?: string;
    language: string;
    actionHash?: string;
    actions: Array<{ tool: string; args: Record<string, unknown>; aim?: string }>;
  }> = [];

  listenSignal<(typeof dispatches)[number]>(
    brain,
    ToolDispatcherSignalType.DISPATCH_TASK,
    (v) => dispatches.push(v),
  );

  emitSignal(
    brain,
    ToolDispatcherSignalType.TOOLS_UPDATED,
    {
      domainTools: {},
      toolsByName: {
        'page.scroll': {
          name: 'page.scroll',
          description: 'Scroll page',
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

  emitSignal(brain, BrainSignalType.RESUME, { reason: 'pip-opened' });
  emitSignal(
    brain,
    ToolDispatcherSignalType.SESSION_UPDATED,
    {
      session: {
        currentWindowId: 1,
        currentTabId: 88,
        currentUrl: 'https://example.test/retry',
        currentTitle: 'Retry page',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const hash = 'ah_visual_dispatch_1';
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_visual_dispatch_1',
    language: 'es',
    userMessage: 'Mira la terraza',
    aim: { description: 'Confirmar si hay terraza' },
    actionHash: hash,
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });
  settlePrePlanCapture(brain);

  emitPlanStream(brain, [{ tool: 'page.scroll', args: { direction: 'down' } }]);
  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_visual_dispatch_1',
      goal: 'Confirmar si hay terraza',
      status: 'completed',
      results: [
        {
          callId: 'c1',
          tool: 'page.scroll',
          ok: true,
          summary: 'Scrolled',
          readOnly: false,
          isNavigationAction: false,
        },
      ],
      isPureNonVisualData: false,
      allStepsFailed: false,
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_vd_1',
      actionHash: hash,
      origin: 'assisted',
      frameIndex: 1,
      maxFrames: 2,
      tabId: 88,
      url: 'https://example.test/retry',
      title: 'Retry page',
      viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 200 },
      primaryEvent: {
        eventId: 'evt_vd_1',
        eventType: 'scroll',
        origin: 'assisted',
        actionHash: hash,
        tabId: 88,
        url: 'https://example.test/retry',
        title: 'Retry page',
        viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 200 },
        target: { eid: 'doc', tag: 'document', elementType: 'scroll', rect: { x: 0, y: 0, left: 0, top: 0, width: 1280, height: 800 } },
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
      callId: 'frame_vd_1',
      imageDataUrl: 'data:image/jpeg;base64,VD_1',
      url: 'https://example.test/retry',
      title: 'Retry page',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
      targetDescription: 'Gallery',
      visualContext: 'Not yet visible.',
      goalStatus: 'in_progress',
      nextActions: [
        { tool: 'page.scroll', argsJson: JSON.stringify({ direction: 'down' }), aim: 'Seguir bajando hasta la sección terraza' },
      ],
      elements: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(dispatches.length, 1);
  assert.equal(dispatches[0].taskId, 'turn_visual_dispatch_1_try_2');
  assert.equal(dispatches[0].goal, 'Confirmar si hay terraza');
  assert.equal(dispatches[0].language, 'es');
  assert.equal(dispatches[0].actionHash, `${hash}:try_2`);
  assert.equal(dispatches[0].actions.length, 1);
  assert.equal(dispatches[0].actions[0].tool, 'page.scroll');
  assert.deepEqual(dispatches[0].actions[0].args, { direction: 'down' });
  assert.equal(dispatches[0].actions[0].aim, 'Seguir bajando hasta la sección terraza');

  brain.denervate();
});

test('OffscreenBrainUca settles idle cleanly without validating when ToolDispatcher emits task-completed with status empty', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const completed: Array<{ tool: string; result: Record<string, unknown> }> = [];
  const frameCancels: Array<{ actionHash?: string; reason?: string }> = [];

  listenSignal<(typeof completed)[number]>(brain, BrainSignalType.COMPLETED, (v) =>
    completed.push(v),
  );
  listenSignal<(typeof frameCancels)[number]>(brain, FrameWindowSignalType.CANCEL, (v) =>
    frameCancels.push(v),
  );

  emitSignal(
    brain,
    ToolDispatcherSignalType.TOOLS_UPDATED,
    {
      domainTools: {},
      toolsByName: {
        'page.scroll': {
          name: 'page.scroll',
          description: 'Scroll page',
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

  const hash = 'ah_empty_task_1';
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_empty_task_1',
    language: 'en',
    userMessage: 'Scroll',
    aim: { description: 'Scroll down' },
    actionHash: hash,
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });
  settlePrePlanCapture(brain);

  emitPlanStream(brain, [{ tool: 'page.scroll', args: { direction: 'down' } }]);
  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_empty_task_1',
      goal: 'Scroll down',
      status: 'empty',
      results: [],
      isPureNonVisualData: false,
      allStepsFailed: false,
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  assert.equal(brain.body?.taskPhase, 'idle');
  assert.equal(brain.body?.activeGoal, null);
  assert.equal(completed.length, 1);
  assert.equal(completed[0].tool, 'none');
  assert.equal(completed[0].result.skipped, true);
  assert.equal(
    frameCancels.some((c) => c.actionHash === hash && c.reason === 'empty_task'),
    true,
  );

  brain.denervate();
});

test('OffscreenBrainUca drains early frame-window.ready queued during llmMode=turn_plan into visual validation on task-completed without deadlock', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();
  seedGrantedSitePermissions(brain, ['https://example.test']);

  const captures: Array<{ callId: string }> = [];
  const registers: Array<{ actionHash: string }> = [];
  const llmStreams: Array<{ prompt?: string; imageDataUrl?: string }> = [];
  const completed: Array<{ purpose: string; result: Record<string, unknown> }> = [];

  listenSignal<(typeof captures)[number]>(brain, ToolDispatcherSignalType.CAPTURE_VISIBLE, (v) =>
    captures.push(v),
  );
  listenSignal<(typeof registers)[number]>(brain, FrameWindowSignalType.REGISTER_ACTION, (v) =>
    registers.push(v),
  );
  listenSignal<(typeof llmStreams)[number]>(brain, LlmSignalType.STREAM, (v) =>
    llmStreams.push(v),
  );
  listenSignal<(typeof completed)[number]>(brain, BrainSignalType.COMPLETED, (v) =>
    completed.push(v),
  );

  emitSignal(
    brain,
    ToolDispatcherSignalType.TOOLS_UPDATED,
    {
      domainTools: {},
      toolsByName: {
        'page.click_at': {
          name: 'page.click_at',
          description: 'Click element',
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

  emitSignal(brain, BrainSignalType.RESUME, { reason: 'pip-opened' });
  emitSignal(
    brain,
    ToolDispatcherSignalType.SESSION_UPDATED,
    {
      session: {
        currentWindowId: 1,
        currentTabId: 33,
        currentUrl: 'https://example.test/early-frame',
        currentTitle: 'Early Frame',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const hash = 'ah_early_frame_1';
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_early_frame_1',
    language: 'en',
    userMessage: 'Click open filters',
    aim: { description: 'Open filters drawer' },
    actionHash: hash,
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });
  settlePrePlanCapture(brain);
  captures.length = 0;

  // Tool 0 streams while llmMode remains turn_plan
  emitSignal(
    brain,
    LlmSignalType.ITEM,
    {
      key: 'actions',
      index: 0,
      item: { tool: 'page.click_at', argsJson: JSON.stringify({ x: 150, y: 220 }) },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );
  assert.equal(brain.body?.llmMode, 'turn_plan');
  assert.equal(registers.length, 1);

  // Early DOM frame arrives BEFORE llm.fields seals the plan -> queued while llmMode === 'turn_plan'
  const earlyEvt = {
    eventId: 'evt_early_1',
    eventType: 'click' as const,
    actionHash: hash,
    origin: 'assisted' as const,
    tabId: 33,
    url: 'https://example.test/early-frame',
    title: 'Early Frame',
    viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
    target: {
      eid: 'btn_filter',
      tag: 'button',
      elementType: 'button',
      rect: { x: 150, y: 220, left: 120, top: 200, width: 80, height: 32 },
    },
    timestamp: Date.now(),
  };
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_early_1',
      actionHash: hash,
      origin: 'assisted',
      frameIndex: 1,
      maxFrames: 2,
      tabId: 33,
      url: 'https://example.test/early-frame',
      title: 'Early Frame',
      viewport: earlyEvt.viewport,
      primaryEvent: earlyEvt,
      events: [earlyEvt],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  assert.equal(brain.body?.queuedVisualFrame?.frameId, 'frame_early_1');
  assert.equal(captures.length, 0);

  // llm.fields seals task -> llmMode returns to idle while queuedVisualFrame stays queued
  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    { actions: [], timestamp: Date.now() },
    'offscreen-brain:offscreen-llm',
  );
  assert.equal(brain.body?.llmMode, 'idle');
  assert.equal(brain.body?.queuedVisualFrame?.frameId, 'frame_early_1');

  // ToolDispatcher completes -> Brain transitions to validating AND immediately drains queuedVisualFrame without deadlock
  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_early_frame_1',
      goal: 'Open filters drawer',
      status: 'completed',
      results: [
        {
          callId: 'c1',
          tool: 'page.click_at',
          ok: true,
          summary: 'Clicked',
          readOnly: false,
          isNavigationAction: false,
        },
      ],
      isPureNonVisualData: false,
      allStepsFailed: false,
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  assert.equal(brain.body?.taskPhase, 'validating');
  assert.equal(brain.body?.queuedVisualFrame, null);
  assert.equal(brain.body?.activeVisualFrame?.frameId, 'frame_early_1');
  assert.equal(registers.length, 1);
  assert.equal(captures.length, 1);
  assert.equal(captures[0].callId, 'frame_early_1');

  // Completing visual capture & validation finishes the goal cleanly
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    {
      callId: 'frame_early_1',
      imageDataUrl: 'data:image/jpeg;base64,EARLY_FRAME_IMG',
      url: 'https://example.test/early-frame',
      title: 'Early Frame',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  assert.equal(llmStreams.length, 2);
  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
      targetDescription: 'Filters drawer button',
      visualContext: 'Filters drawer is now open.',
      goalStatus: 'achieved',
      elements: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(completed.length, 1);
  assert.equal(brain.body?.taskPhase, 'idle');
  assert.equal(brain.body?.activeGoal, null);

  brain.denervate();
});

test('OffscreenBrainUca clears activeGoal and drops stale queued assisted frame on mid-stream llm.error without launching visual_event', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const captures: Array<{ callId: string }> = [];
  const toolCancels: Array<{ reason: string; keepPersistent?: boolean }> = [];
  const frameCancels: Array<{ reason?: string }> = [];
  const failed: Array<{ operation: string }> = [];

  listenSignal<(typeof captures)[number]>(brain, ToolDispatcherSignalType.CAPTURE_VISIBLE, (v) =>
    captures.push(v),
  );
  listenSignal<(typeof toolCancels)[number]>(brain, ToolDispatcherSignalType.CANCEL, (v) =>
    toolCancels.push(v),
  );
  listenSignal<(typeof frameCancels)[number]>(brain, FrameWindowSignalType.CANCEL, (v) =>
    frameCancels.push(v),
  );
  listenSignal<(typeof failed)[number]>(brain, BrainSignalType.FAILED, (v) => failed.push(v));

  emitSignal(
    brain,
    ToolDispatcherSignalType.TOOLS_UPDATED,
    {
      domainTools: {},
      toolsByName: {
        'page.click_at': {
          name: 'page.click_at',
          description: 'Click element',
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

  emitSignal(brain, BrainSignalType.RESUME, { reason: 'pip-opened' });
  emitSignal(
    brain,
    ToolDispatcherSignalType.SESSION_UPDATED,
    {
      session: {
        currentWindowId: 1,
        currentTabId: 34,
        currentUrl: 'https://example.test/err-queued',
        currentTitle: 'Err Queued',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const hash = 'ah_err_queued_1';
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_err_queued_1',
    language: 'en',
    userMessage: 'Click submit',
    aim: { description: 'Submit search' },
    actionHash: hash,
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });
  settlePrePlanCapture(brain);
  captures.length = 0;

  emitSignal(
    brain,
    LlmSignalType.ITEM,
    {
      key: 'actions',
      index: 0,
      item: { tool: 'page.click_at', argsJson: JSON.stringify({ x: 80, y: 120 }) },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  const evt = {
    eventId: 'evt_err_q1',
    eventType: 'click' as const,
    actionHash: hash,
    origin: 'assisted' as const,
    tabId: 34,
    url: 'https://example.test/err-queued',
    title: 'Err Queued',
    viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
    target: {
      eid: 'btn_sub',
      tag: 'button',
      elementType: 'button',
      rect: { x: 80, y: 120, left: 60, top: 100, width: 80, height: 32 },
    },
    timestamp: Date.now(),
  };
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_err_q1',
      actionHash: hash,
      origin: 'assisted',
      frameIndex: 1,
      maxFrames: 2,
      tabId: 34,
      url: 'https://example.test/err-queued',
      title: 'Err Queued',
      viewport: evt.viewport,
      primaryEvent: evt,
      events: [evt],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  assert.equal(brain.body?.queuedVisualFrame?.frameId, 'frame_err_q1');

  emitSignal(
    brain,
    LlmSignalType.ERROR,
    { error: 'network reset', timestamp: Date.now() },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(brain.body?.activeGoal, null);
  assert.equal(brain.body?.queuedVisualFrame, null);
  assert.equal(brain.body?.activeVisualFrame, null);
  assert.equal(brain.body?.llmMode, 'idle');
  assert.equal(brain.body?.taskPhase, 'idle');
  assert.equal(captures.length, 0);
  assert.equal(
    toolCancels.some((c) => c.reason === 'llm_stream_error' && c.keepPersistent === true),
    true,
  );
  assert.equal(frameCancels.some((c) => c.reason === 'llm_stream_error'), true);
  assert.equal(failed.length, 1);

  brain.denervate();
});

test('OffscreenBrainUca preserves dequeued pendingTurnQueue turn llmMode and LlmSignalType.STREAM across failed short-circuit and empty completion', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const llmStreams: Array<{ prompt?: string }> = [];
  const llmCancels: Array<{ reason?: string }> = [];

  listenSignal<(typeof llmStreams)[number]>(brain, LlmSignalType.STREAM, (v) =>
    llmStreams.push(v),
  );
  listenSignal<(typeof llmCancels)[number]>(brain, LlmSignalType.CANCEL, (v) =>
    llmCancels.push(v),
  );

  emitSignal(
    brain,
    ToolDispatcherSignalType.TOOLS_UPDATED,
    {
      domainTools: {},
      toolsByName: {
        save_user_data: {
          name: 'save_user_data',
          description: 'Save user data',
          inputSchema: { type: 'object', properties: { collection: { type: 'string' } } },
          domain: 'user-data',
          executor: 'communication',
          resource: 'user-data',
          readOnly: false,
          persistOnCancel: true,
        },
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  // Case 1: Mid-stream allStepsFailed short-circuit while a queued turn is waiting
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_sc_first',
    language: 'en',
    userMessage: 'Save preference',
    aim: { description: 'Save preference' },
    actionHash: 'ah_sc_first',
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });
  emitSignal(
    brain,
    LlmSignalType.ITEM,
    {
      key: 'actions',
      index: 0,
      item: { tool: 'save_user_data', argsJson: JSON.stringify({ collection: 'requirements' }) },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );
  assert.equal(brain.body?.activeTaskHasPersistentTool, true);

  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_sc_queued',
    language: 'en',
    userMessage: 'Save second preference',
    aim: { description: 'Save second preference' },
    actionHash: 'ah_sc_queued',
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });
  assert.equal(brain.body?.pendingTurnQueue?.length, 1);

  const streamsBeforeShortCircuit = llmStreams.length;
  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_sc_first',
      goal: 'Save preference',
      status: 'failed',
      results: [
        {
          callId: 'c1',
          tool: 'save_user_data',
          ok: false,
          error: 'storage failed',
          summary: 'Storage write failed',
          readOnly: false,
          isNavigationAction: false,
        },
      ],
      isPureNonVisualData: false,
      allStepsFailed: true,
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  assert.equal(brain.body?.activeTurn?.turnId, 'turn_sc_queued');
  assert.equal(brain.body?.llmMode, 'turn_plan');
  assert.equal(brain.body?.taskPhase, 'planning');
  assert.equal(brain.body?.pendingTurnQueue?.length, 0);
  assert.equal(llmStreams.length, streamsBeforeShortCircuit + 1);
  assert.equal(llmCancels.some((c) => c.reason === 'task_short_circuited'), false);

  // Case 2: status === 'empty' completion while another queued turn is waiting
  emitSignal(
    brain,
    LlmSignalType.ITEM,
    {
      key: 'actions',
      index: 0,
      item: { tool: 'save_user_data', argsJson: JSON.stringify({ collection: 'requirements' }) },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_empty_queued',
    language: 'en',
    userMessage: 'Save third preference',
    aim: { description: 'Save third preference' },
    actionHash: 'ah_empty_queued',
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });
  assert.equal(brain.body?.pendingTurnQueue?.length, 1);

  const streamsBeforeEmpty = llmStreams.length;
  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_sc_queued',
      goal: 'Save second preference',
      status: 'empty',
      results: [],
      isPureNonVisualData: false,
      allStepsFailed: false,
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  assert.equal(brain.body?.activeTurn?.turnId, 'turn_empty_queued');
  assert.equal(brain.body?.llmMode, 'turn_plan');
  assert.equal(brain.body?.taskPhase, 'planning');
  assert.equal(brain.body?.pendingTurnQueue?.length, 0);
  assert.equal(llmStreams.length, streamsBeforeEmpty + 1);
  assert.equal(BRAIN_PLAN_RULES.LIMITS.startsWith('Authorized TOOLS only;'), true);

  brain.denervate();
});

test('Track 3 contracts: local-only favorites, (x, y) viewport centering, recentDialogs window (16 max / 12 plan / 10 visual), Cingulate episodic discards, and zero inline examples', () => {
  assert.equal(MAX_BRAIN_RECENT_DIALOGS, 16);
  assert.equal(BRAIN_PLAN_RULES.LIMITS.includes('NEVER click third-party website'), true);
  assert.equal(BRAIN_PLAN_RULES.EXECUTION_MODEL.includes('(x, y)'), true);
  assert.equal(BRAIN_VISUAL_EVENT_RULES.LIMITS.includes('normalized x, y'), true);
  assert.equal(BRAIN_VISUAL_EVENT_RULES.OBJECTIVE.includes('recentDialogs'), true);
  assert.equal(CINGULATE_ANALYST_SYSTEM_PROMPT.includes('episodic'), true);
  assert.equal(CINGULATE_ANALYST_SYSTEM_PROMPT.includes('hostname'), true);

  const inlineExamplePattern = /\b(?:such as|e\.g\.|for example|i\.e\.)\b/i;
  for (const text of [
    ...Object.values(BRAIN_PLAN_RULES),
    ...Object.values(BRAIN_VISUAL_EVENT_RULES),
    CINGULATE_ANALYST_SYSTEM_PROMPT,
  ]) {
    assert.equal(inlineExamplePattern.test(text), false);
  }

  const brain = new OffscreenBrainUca();
  brain.innervate();

  const streamPayloads: Array<{ prompt?: string }> = [];
  listenSignal<(typeof streamPayloads)[number]>(brain, LlmSignalType.STREAM, (v) =>
    streamPayloads.push(v),
  );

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
          executor: 'communication',
          resource: 'page',
          readOnly: false,
        },
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  emitSignal(brain, BrainSignalType.RESUME, { reason: 'pip-opened' });
  emitSignal(
    brain,
    ToolDispatcherSignalType.SESSION_UPDATED,
    {
      session: {
        currentWindowId: 1,
        currentTabId: 44,
        currentUrl: 'https://example.test/listings',
        currentTitle: 'Listings',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const recentDialogs = Array.from({ length: 16 }, (_, idx) => ({
    role: idx % 2 === 1 ? ('user' as const) : ('assistant' as const),
    text: `Dialog turn ${idx + 1}`,
  }));

  const hash = 'ah_track3_dialogs';
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_track3_1',
    language: 'en',
    userMessage: 'Dialog turn 16',
    aim: { description: 'Review visible listings against history' },
    recentDialogs,
    actionHash: hash,
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });
  settlePrePlanCapture(brain);

  assert.equal(streamPayloads.length, 1);
  const planPrompt = streamPayloads[0].prompt ?? '';
  assert.ok(planPrompt.startsWith('[BRAIN_REQUEST]\n'));
  const planObj = JSON.parse(planPrompt.slice('[BRAIN_REQUEST]\n'.length)) as {
    recentDialogs?: Array<{ role: string; text: string }>;
  };
  assert.equal(planObj.recentDialogs?.length, 12);
  assert.equal(planObj.recentDialogs?.[0]?.text, 'Dialog turn 5');
  assert.equal(planObj.recentDialogs?.[11]?.text, 'Dialog turn 16');

  emitPlanStream(brain, [{ tool: 'page.scroll', args: { direction: 'down' } }]);
  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_track3_1',
      goal: 'Review visible listings against history',
      status: 'completed',
      results: [
        {
          callId: 'c1',
          tool: 'page.scroll',
          ok: true,
          summary: 'Scrolled',
          readOnly: false,
          isNavigationAction: false,
        },
      ],
      isPureNonVisualData: false,
      allStepsFailed: false,
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const evt = {
    eventId: 'evt_track3_1',
    eventType: 'scroll' as const,
    actionHash: hash,
    origin: 'assisted' as const,
    tabId: 44,
    url: 'https://example.test/listings',
    title: 'Listings',
    viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 300 },
    target: {
      eid: 'body',
      tag: 'body',
      elementType: 'scroll',
      rect: { x: 0, y: 0, left: 0, top: 0, width: 1280, height: 800 },
    },
    timestamp: Date.now(),
  };
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_track3_1',
      actionHash: hash,
      origin: 'assisted',
      frameIndex: 1,
      maxFrames: 2,
      tabId: 44,
      url: 'https://example.test/listings',
      title: 'Listings',
      viewport: evt.viewport,
      primaryEvent: evt,
      events: [evt],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    {
      callId: 'frame_track3_1',
      imageDataUrl: 'data:image/jpeg;base64,TRACK3',
      url: 'https://example.test/listings',
      title: 'Listings',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  assert.equal(streamPayloads.length, 2);
  const visualPrompt = streamPayloads[1].prompt ?? '';
  assert.ok(visualPrompt.startsWith('[PAGE_EVENT_FRAME]\n'));
  const visualObj = JSON.parse(visualPrompt.slice('[PAGE_EVENT_FRAME]\n'.length)) as {
    recentDialogs?: Array<{ role: string; text: string }>;
  };
  assert.equal(visualObj.recentDialogs?.length, 10);
  assert.equal(visualObj.recentDialogs?.[0]?.text, 'Dialog turn 7');
  assert.equal(visualObj.recentDialogs?.[9]?.text, 'Dialog turn 16');

  brain.denervate();
});

test('Track 2B: Brain stores pageControls opaquely across scroll frames, clears on mutating click, excludes from brain.page-knowledge, and skips redundant pre-plan capture_visible', () => {
  const inlineExamplePattern = /\b(?:such as|e\.g\.|for example|i\.e\.)\b/i;
  for (const text of [
    ...Object.values(BRAIN_PLAN_RULES),
    ...Object.values(BRAIN_VISUAL_EVENT_RULES),
  ]) {
    assert.equal(inlineExamplePattern.test(text), false);
  }
  assert.equal(BRAIN_PLAN_RULES.EXECUTION_MODEL.includes('pageMemory.pageControls'), true);
  assert.equal(BRAIN_VISUAL_EVENT_RULES.VALIDATION.includes('pageMemory.pageControls'), true);

  const brain = new OffscreenBrainUca();
  brain.innervate();
  seedGrantedSitePermissions(brain, ['https://portal.example']);

  const captures: Array<{ callId: string }> = [];
  const streamPayloads: Array<{ prompt?: string; imageDataUrl?: string }> = [];
  const pageKnowledgeEvents: Array<Record<string, unknown>> = [];

  listenSignal<{ callId: string }>(brain, ToolDispatcherSignalType.CAPTURE_VISIBLE, (v) =>
    captures.push(v),
  );
  listenSignal<(typeof streamPayloads)[number]>(brain, LlmSignalType.STREAM, (v) =>
    streamPayloads.push(v),
  );
  listenSignal<(typeof pageKnowledgeEvents)[number]>(
    brain,
    BrainSignalType.PAGE_KNOWLEDGE,
    (v) => pageKnowledgeEvents.push(v),
  );

  emitSignal(
    brain,
    ToolDispatcherSignalType.TOOLS_UPDATED,
    {
      domainTools: {},
      toolsByName: {
        'page.click_at': {
          name: 'page.click_at',
          description: 'Click element',
          inputSchema: { type: 'object', properties: { eid: { type: 'string' } } },
          domain: 'interaction-page',
          executor: 'communication',
          resource: 'page',
          readOnly: false,
        },
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const pageUrl = 'https://portal.example/homes/search';
  emitSignal(brain, BrainSignalType.RESUME, { reason: 'pip-opened' });
  emitSignal(
    brain,
    ToolDispatcherSignalType.SESSION_UPDATED,
    {
      session: {
        currentWindowId: 1,
        currentTabId: 52,
        currentUrl: pageUrl,
        currentTitle: 'Search Results',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.PAGE_CHANGED,
    {
      source: 'assisted',
      tabId: 52,
      url: pageUrl,
      title: 'Search Results',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const samplePageControls = {
    controls: [
      {
        eid: 'ctrl_terrace_1',
        kind: 'checkbox',
        label: 'Terrace',
        group: 'Features',
        state: 'unchecked',
        docY: 1620,
        inViewport: false,
        actionCategory: 'filter' as const,
      },
    ],
  };

  // 1) load event carrying pageControls (no viewportMap) stores pageControls in pageMemoryByUrl
  const loadEvt = {
    eventId: 'evt_pc_load_1',
    eventType: 'load' as const,
    actionHash: 'ah_pc_user_1',
    origin: 'user' as const,
    tabId: 52,
    url: pageUrl,
    title: 'Search Results',
    viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
    target: {
      eid: 'document',
      tag: 'document',
      elementType: 'load',
      rect: { x: 0, y: 0, left: 0, top: 0, width: 1280, height: 800 },
    },
    pageControls: samplePageControls,
    timestamp: Date.now(),
  };
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_pc_load_1',
      actionHash: 'ah_pc_user_1',
      origin: 'user',
      frameIndex: 1,
      maxFrames: 1,
      tabId: 52,
      url: pageUrl,
      title: 'Search Results',
      viewport: loadEvt.viewport,
      primaryEvent: loadEvt,
      events: [loadEvt],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    {
      callId: 'frame_pc_load_1',
      imageDataUrl: 'data:image/jpeg;base64,PC_LOAD',
      url: pageUrl,
      title: 'Search Results',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
      targetDescription: 'Search results',
      visualContext: 'Listing results loaded.',
      goalStatus: 'none',
      observedControls: ['Terrace'],
      elements: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.deepEqual(brain.body?.pageMemoryByUrl?.[pageUrl]?.pageControls, samplePageControls);
  assert.equal(pageKnowledgeEvents.length, 1);
  assert.equal('pageControls' in pageKnowledgeEvents[0], false);

  // 2) scroll frame without pageControls preserves existing.pageControls
  const scrollEvt = {
    ...loadEvt,
    eventId: 'evt_pc_scroll_2',
    eventType: 'scroll' as const,
    pageControls: undefined,
    viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 450 },
    timestamp: Date.now() + 100,
  };
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_pc_scroll_2',
      actionHash: 'ah_pc_user_1',
      origin: 'user',
      frameIndex: 1,
      maxFrames: 1,
      tabId: 52,
      url: pageUrl,
      title: 'Search Results',
      viewport: scrollEvt.viewport,
      primaryEvent: scrollEvt,
      events: [scrollEvt],
      timestamp: Date.now() + 100,
    },
    'offscreen-brain:offscreen-frame-window',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    {
      callId: 'frame_pc_scroll_2',
      imageDataUrl: 'data:image/jpeg;base64,PC_SCROLL',
      url: pageUrl,
      title: 'Search Results',
      timestamp: Date.now() + 100,
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  const scrollFramePrompt = JSON.parse(
    (streamPayloads[streamPayloads.length - 1].prompt ?? '').replace('[PAGE_EVENT_FRAME]\n', ''),
  ) as { pageMemory?: { pageControls?: unknown } };
  assert.deepEqual(scrollFramePrompt.pageMemory?.pageControls, samplePageControls);

  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
      targetDescription: 'Mid listings',
      visualContext: 'Scrolled listings.',
      goalStatus: 'none',
      observedControls: ['Terrace'],
      elements: [],
      timestamp: Date.now() + 100,
    },
    'offscreen-brain:offscreen-llm',
  );
  assert.deepEqual(brain.body?.pageMemoryByUrl?.[pageUrl]?.pageControls, samplePageControls);

  // 3) Pre-plan TURN triggers CAPTURE_VISIBLE when lastVisualContext is null and injects pageMemory.pageControls
  (brain as unknown as { updateDisposition: (p: Record<string, unknown>) => void }).updateDisposition({
    lastVisualContext: null,
  });
  const capturesBeforeTurn = captures.length;
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_pc_skip_precap',
    language: 'en',
    userMessage: 'Apply terrace filter',
    aim: { description: 'Apply the Terrace filter' },
    actionHash: 'ah_pc_turn_1',
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now() + 200,
  });

  assert.equal(captures.length, capturesBeforeTurn + 1);
  assert.ok(brain.body?.activePrePlanCaptureCallId);
  settlePrePlanCapture(brain, 'data:image/jpeg;base64,PC_PREPLAN');
  assert.equal(brain.body?.activePrePlanCaptureCallId, null);
  assert.equal(brain.body?.llmMode, 'turn_plan');
  const planReq = JSON.parse(
    (streamPayloads[streamPayloads.length - 1].prompt ?? '').replace('[BRAIN_REQUEST]\n', ''),
  ) as { pageMemory?: { pageControls?: unknown } };
  assert.deepEqual(planReq.pageMemory?.pageControls, samplePageControls);

  // 4) Mutating click frame lacking pageControls clears stored pageControls
  emitPlanStream(brain, [{ tool: 'page.click_at', args: { eid: 'ctrl_terrace_1' } }]);
  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_pc_skip_precap',
      goal: 'Apply the Terrace filter',
      status: 'completed',
      results: [
        {
          callId: 'c1',
          tool: 'page.click_at',
          ok: true,
          summary: 'Clicked filter',
          readOnly: false,
          isNavigationAction: false,
        },
      ],
      isPureNonVisualData: false,
      allStepsFailed: false,
      timestamp: Date.now() + 250,
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const clickEvt = {
    eventId: 'evt_pc_click_3',
    eventType: 'click' as const,
    actionHash: 'ah_pc_turn_1',
    origin: 'assisted' as const,
    tabId: 52,
    url: pageUrl,
    title: 'Search Results',
    viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 450 },
    target: {
      eid: 'ctrl_terrace_1',
      tag: 'input',
      elementType: 'checkbox',
      rect: { x: 100, y: 200, left: 80, top: 180, width: 40, height: 24 },
    },
    timestamp: Date.now() + 300,
  };
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_pc_click_3',
      actionHash: 'ah_pc_turn_1',
      origin: 'assisted',
      frameIndex: 1,
      maxFrames: 2,
      tabId: 52,
      url: pageUrl,
      title: 'Search Results',
      viewport: clickEvt.viewport,
      primaryEvent: clickEvt,
      events: [clickEvt],
      timestamp: Date.now() + 300,
    },
    'offscreen-brain:offscreen-frame-window',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    {
      callId: 'frame_pc_click_3',
      imageDataUrl: 'data:image/jpeg;base64,PC_CLICK',
      url: pageUrl,
      title: 'Search Results',
      timestamp: Date.now() + 300,
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
      targetDescription: 'Terrace filter',
      visualContext: 'Terrace filter enabled and results updated.',
      goalStatus: 'achieved',
      observedControls: ['Terrace'],
      appliedFilters: ['Terrace'],
      elements: [],
      timestamp: Date.now() + 300,
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(brain.body?.pageMemoryByUrl?.[pageUrl]?.pageControls, undefined);
  assert.equal('pageControls' in pageKnowledgeEvents[pageKnowledgeEvents.length - 1], false);

  brain.denervate();
});

test('Track 2B: Brain forwards grouped confirmation metadata (summaries/category/origin/rememberable/rememberVoiceCommand) and rememberForSite decision across ToolDispatcher boundary', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const brainRequired: BrainConfirmationRequired[] = [];
  const toolDecisions: Array<{
    taskId: string;
    confirmationId: string;
    approved: boolean;
    rememberForSite?: boolean;
  }> = [];

  listenSignal<BrainConfirmationRequired>(brain, BrainSignalType.CONFIRMATION_REQUIRED, (v) =>
    brainRequired.push(v),
  );
  listenSignal<(typeof toolDecisions)[number]>(
    brain,
    ToolDispatcherSignalType.CONFIRMATION_DECISION,
    (v) => toolDecisions.push(v),
  );

  emitSignal(
    brain,
    ToolDispatcherSignalType.TOOLS_UPDATED,
    {
      domainTools: {},
      toolsByName: {
        'page.click_at': {
          name: 'page.click_at',
          description: 'Click element',
          inputSchema: { type: 'object', properties: { eid: { type: 'string' } } },
          domain: 'interaction-page',
          executor: 'communication',
          resource: 'page',
          readOnly: false,
        },
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_conf_meta_1',
    language: 'es',
    userMessage: 'Filtra por 3 habitaciones y terraza',
    aim: { description: 'Aplicar filtros de 3 habitaciones y terraza' },
    actionHash: 'ah_conf_meta_1',
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });

  emitSignal(
    brain,
    ToolDispatcherSignalType.CONFIRMATION_REQUIRED,
    {
      taskId: 'turn_conf_meta_1',
      confirmationId: 'conf_meta_1',
      title: 'Aplicar filtros en portal',
      summary: '3 habitaciones, Terraza',
      summaries: ['Pulsar 3 habitaciones', 'Pulsar Terraza'],
      category: 'filters',
      origin: 'https://portal.example',
      rememberable: true,
      voiceCommand: 'Confirmo aplicar filtros en portal',
      rememberVoiceCommand: 'Confirmo siempre en este sitio',
      expiresAt: Date.now() + 60_000,
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  assert.equal(brainRequired.length, 1);
  assert.deepEqual(brainRequired[0].summaries, ['Pulsar 3 habitaciones', 'Pulsar Terraza']);
  assert.equal(brainRequired[0].category, 'filters');
  assert.equal(brainRequired[0].origin, 'https://portal.example');
  assert.equal(brainRequired[0].rememberable, true);
  assert.equal(brainRequired[0].rememberVoiceCommand, 'Confirmo siempre en este sitio');

  emitSignal(brain, BrainSignalType.CONFIRMATION_RESPONSE, {
    taskId: 'turn_conf_meta_1',
    confirmationId: 'conf_meta_1',
    approved: true,
    rememberForSite: true,
    source: 'voice',
    timestamp: Date.now(),
  });

  assert.equal(toolDecisions.length, 1);
  assert.equal(toolDecisions[0].approved, true);
  assert.equal(toolDecisions[0].rememberForSite, true);

  brain.denervate();
});

test('Track 2B: brainVisualEventResponseSchema and parseVisualEventResponse preserve > 3 batched nextActions up to BRAIN_MAX_FLOW_STEPS (12)', () => {
  const fiveActions = Array.from({ length: 5 }, (_, idx) => ({
    tool: 'page.click_at',
    argsJson: JSON.stringify({ eid: `ctrl_filter_${idx + 1}` }),
    aim: `Apply filter ${idx + 1}`,
  }));
  const parsedFive = brainVisualEventResponseSchema.safeParse({
    targetDescription: 'Filter panel',
    visualContext: 'Applying five filters together.',
    goalStatus: 'in_progress',
    nextActions: fiveActions,
    elements: [],
  });
  assert.equal(parsedFive.success, true);

  const thirteenActions = Array.from({ length: 13 }, (_, idx) => ({
    tool: 'page.click_at',
    argsJson: JSON.stringify({ eid: `ctrl_filter_${idx + 1}` }),
    aim: `Apply filter ${idx + 1}`,
  }));
  const parsedThirteen = brainVisualEventResponseSchema.safeParse({
    targetDescription: 'Filter panel',
    visualContext: 'Too many actions.',
    goalStatus: 'in_progress',
    nextActions: thirteenActions,
    elements: [],
  });
  assert.equal(parsedThirteen.success, false);

  const brain = new OffscreenBrainUca();
  brain.innervate();

  const dispatches: Array<{ taskId: string; actions: Array<{ tool: string; args: Record<string, unknown>; aim?: string }> }> = [];
  listenSignal<(typeof dispatches)[number]>(
    brain,
    ToolDispatcherSignalType.DISPATCH_TASK,
    (v) => dispatches.push(v),
  );

  emitSignal(
    brain,
    ToolDispatcherSignalType.TOOLS_UPDATED,
    {
      domainTools: {},
      toolsByName: {
        'page.click_at': {
          name: 'page.click_at',
          description: 'Click element',
          inputSchema: { type: 'object', properties: { eid: { type: 'string' } } },
          domain: 'interaction-page',
          executor: 'communication',
          resource: 'page',
          readOnly: false,
        },
        'page.scroll': {
          name: 'page.scroll',
          description: 'Scroll viewport',
          inputSchema: { type: 'object', properties: { direction: { type: 'string' } } },
          domain: 'interaction-page',
          executor: 'communication',
          resource: 'page',
          readOnly: false,
        },
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  emitSignal(brain, BrainSignalType.RESUME, { reason: 'pip-opened' });
  emitSignal(
    brain,
    ToolDispatcherSignalType.SESSION_UPDATED,
    {
      session: {
        currentWindowId: 1,
        currentTabId: 61,
        currentUrl: 'https://portal.example/batch-filters',
        currentTitle: 'Batch Filters',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const hash = 'ah_batch_next_1';
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_batch_next_1',
    language: 'en',
    userMessage: 'Apply all 5 filters',
    aim: { description: 'Apply 5 filters in one batch' },
    actionHash: hash,
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });
  settlePrePlanCapture(brain);

  emitPlanStream(brain, [{ tool: 'page.scroll', args: { direction: 'top' } }]);
  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_batch_next_1',
      goal: 'Apply 5 filters in one batch',
      status: 'completed',
      results: [
        {
          callId: 'c1',
          tool: 'page.scroll',
          ok: true,
          summary: 'Scrolled top',
          readOnly: false,
          isNavigationAction: false,
        },
      ],
      isPureNonVisualData: false,
      allStepsFailed: false,
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const evt = {
    eventId: 'evt_batch_5',
    eventType: 'scroll' as const,
    actionHash: hash,
    origin: 'assisted' as const,
    tabId: 61,
    url: 'https://portal.example/batch-filters',
    title: 'Batch Filters',
    viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
    target: {
      eid: 'body',
      tag: 'body',
      elementType: 'scroll',
      rect: { x: 0, y: 0, left: 0, top: 0, width: 1280, height: 800 },
    },
    timestamp: Date.now(),
  };
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_batch_5',
      actionHash: hash,
      origin: 'assisted',
      frameIndex: 1,
      maxFrames: 2,
      tabId: 61,
      url: 'https://portal.example/batch-filters',
      title: 'Batch Filters',
      viewport: evt.viewport,
      primaryEvent: evt,
      events: [evt],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    {
      callId: 'frame_batch_5',
      imageDataUrl: 'data:image/jpeg;base64,BATCH5',
      url: 'https://portal.example/batch-filters',
      title: 'Batch Filters',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
      targetDescription: 'Filter controls',
      visualContext: 'All 5 requested filters found in pageControls.',
      goalStatus: 'in_progress',
      nextActions: fiveActions,
      elements: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(dispatches.length, 1);
  assert.equal(dispatches[0].actions.length, 5);
  assert.deepEqual(dispatches[0].actions[4].args, { eid: 'ctrl_filter_5' });
  assert.equal(dispatches[0].actions[4].aim, 'Apply filter 5');

  emitSignal(brain, BrainSignalType.CANCEL, { reason: 'test_cleanup' });
  brain.denervate();
});

test('BRAIN_PLAN_RULES and BRAIN_VISUAL_EVENT_RULES include abstract operational-tactic clauses with zero inline examples', () => {
  assert.equal(
    BRAIN_PLAN_RULES.EXECUTION_MODEL.includes('reusable operational tactics from learnedMemories'),
    true,
  );
  assert.equal(
    BRAIN_PLAN_RULES.EXECUTION_MODEL.includes('explicit user-provided step sequences'),
    true,
  );
  assert.equal(
    BRAIN_VISUAL_EVENT_RULES.VALIDATION.includes('site or task operational tactics in learnedMemories'),
    true,
  );
  assert.equal(
    BRAIN_VISUAL_EVENT_RULES.VALIDATION.includes('explicit procedural guidance in activeAim'),
    true,
  );

  const inlineExamplePattern = /\b(?:such as|e\.g\.|for example|i\.e\.)\b/i;
  for (const text of [
    ...Object.values(BRAIN_PLAN_RULES),
    ...Object.values(BRAIN_VISUAL_EVENT_RULES),
  ]) {
    assert.equal(inlineExamplePattern.test(text), false);
  }
});

test('BRAIN_PLAN_RULES and BRAIN_VISUAL_EVENT_RULES enforce post-reload filter verification and filter-before-scroll with zero inline examples', () => {
  assert.equal(
    BRAIN_PLAN_RULES.EXECUTION_MODEL.includes('reloads the listing URL, inspect pageMemory.pageControls first'),
    true,
  );
  assert.equal(
    BRAIN_PLAN_RULES.EXECUTION_MODEL.includes('rather than scrolling repeatedly through unfiltered results'),
    true,
  );
  assert.equal(
    BRAIN_VISUAL_EVENT_RULES.VALIDATION.includes('remain applied in appliedFilters or pageMemory.pageControls'),
    true,
  );
  assert.equal(
    BRAIN_VISUAL_EVENT_RULES.VALIDATION.includes('re-apply the missing filter(s) before declaring goalStatus="achieved"'),
    true,
  );

  const inlineExamplePattern = /\b(?:such as|e\.g\.|for example|i\.e\.)\b/i;
  for (const text of [
    ...Object.values(BRAIN_PLAN_RULES),
    ...Object.values(BRAIN_VISUAL_EVENT_RULES),
  ]) {
    assert.equal(inlineExamplePattern.test(text), false);
  }
});

test('OffscreenBrainUca emits brain.completed strictly before brain.page-knowledge when both dispatch in the same completion patch', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();
  seedGrantedSitePermissions(brain, ['https://portal.example']);

  const emissionOrder: string[] = [];
  listenSignal(brain, BrainSignalType.AIM_TRACE, () => emissionOrder.push('aim-trace'));
  listenSignal(brain, BrainSignalType.COMPLETED, () => emissionOrder.push('completed'));
  listenSignal(brain, BrainSignalType.PAGE_KNOWLEDGE, () => emissionOrder.push('page-knowledge'));

  emitSignal(
    brain,
    ToolDispatcherSignalType.TOOLS_UPDATED,
    {
      domainTools: {},
      toolsByName: {
        'page.click_at': {
          name: 'page.click_at',
          description: 'Click element',
          inputSchema: { type: 'object', properties: { eid: { type: 'string' } } },
          domain: 'interaction-page',
          executor: 'communication',
          resource: 'page',
          readOnly: false,
        },
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  emitSignal(brain, BrainSignalType.RESUME, { reason: 'pip-opened' });
  const url = 'https://portal.example/ordenado';
  emitSignal(
    brain,
    ToolDispatcherSignalType.SESSION_UPDATED,
    {
      session: {
        currentWindowId: 1,
        currentTabId: 88,
        currentUrl: url,
        currentTitle: 'Ordered Listings',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const hash = 'ah_order_completed_before_knowledge';
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_order_1',
    language: 'es',
    userMessage: 'Ordena por más baratos',
    aim: { description: 'Ordenar por más baratos' },
    actionHash: hash,
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });
  settlePrePlanCapture(brain);
  emitPlanStream(brain, [{ tool: 'page.click_at', args: { eid: 'ctrl_sort_cheap' } }]);

  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_order_1',
      goal: 'Ordenar por más baratos',
      status: 'completed',
      results: [
        {
          callId: 'c_sort_1',
          tool: 'page.click_at',
          ok: true,
          summary: 'Sorted cheapest first',
          readOnly: false,
          isNavigationAction: false,
        },
      ],
      isPureNonVisualData: false,
      allStepsFailed: false,
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const clickEvt = {
    eventId: 'evt_order_1',
    eventType: 'click' as const,
    actionHash: hash,
    origin: 'assisted' as const,
    tabId: 88,
    url,
    title: 'Ordered Listings',
    viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
    target: {
      eid: 'ctrl_sort_cheap',
      tag: 'button',
      elementType: 'button',
      text: 'Más baratos',
      rect: { x: 200, y: 120, left: 160, top: 100, width: 80, height: 40 },
    },
    timestamp: Date.now(),
  };

  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_order_1',
      actionHash: hash,
      origin: 'assisted',
      frameIndex: 1,
      maxFrames: 2,
      tabId: 88,
      url,
      title: 'Ordered Listings',
      viewport: clickEvt.viewport,
      primaryEvent: clickEvt,
      events: [clickEvt],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );

  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    {
      callId: 'frame_order_1',
      imageDataUrl: 'data:image/jpeg;base64,ORDER1',
      url,
      title: 'Ordered Listings',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  emissionOrder.length = 0;
  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
      targetDescription: 'Sorted cheapest listings',
      visualContext: 'Listado ordenado por más baratos con 20 resultados.',
      goalStatus: 'achieved',
      observedControls: ['Orden: Más baratos'],
      appliedFilters: ['Más baratos'],
      elements: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  const traceIdx = emissionOrder.indexOf('aim-trace');
  const completedIdx = emissionOrder.indexOf('completed');
  const knowledgeIdx = emissionOrder.indexOf('page-knowledge');
  assert.ok(traceIdx >= 0);
  assert.ok(completedIdx >= 0);
  assert.ok(knowledgeIdx >= 0);
  assert.ok(traceIdx < completedIdx);
  assert.ok(completedIdx < knowledgeIdx);

  brain.denervate();
});

test('OffscreenBrainUca forwards userProfile alongside requirements into [BRAIN_REQUEST] and BRAIN_PLAN_RULES enforce data object, requirements target, and userProfile.name non-redundancy', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const llmStreams: Array<{ systemInstruction?: string; prompt?: string }> = [];
  listenSignal<{ systemInstruction?: string; prompt?: string }>(brain, LlmSignalType.STREAM, (v) =>
    llmStreams.push(v),
  );

  emitSignal(
    brain,
    ToolDispatcherSignalType.TOOLS_UPDATED,
    {
      domainTools: {},
      toolsByName: {
        save_user_data: {
          name: 'save_user_data',
          description: 'Persist user data',
          inputSchema: { type: 'object', properties: { collection: { type: 'string' } } },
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

  emitSignal(brain, BrainSignalType.RESUME, { reason: 'pip-opened' });

  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_profile_ctx_1',
    language: 'es',
    userMessage: 'Busca pisos de 3 habitaciones en Portugalete',
    requirements: { operation: 'buy', zones: ['Bilbao'] },
    userProfile: { name: 'Christian' },
    aim: { description: 'Guardar criterio de 3 habitaciones en Portugalete y buscar' },
    actionHash: 'ah_profile_ctx_1',
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });

  assert.equal(llmStreams.length, 1);
  const prompt = llmStreams[0].prompt ?? '';
  assert.ok(prompt.startsWith('[BRAIN_REQUEST]\n'));
  const parsedRequest = JSON.parse(prompt.slice('[BRAIN_REQUEST]\n'.length)) as {
    requirements?: Record<string, unknown>;
    userProfile?: Record<string, unknown>;
  };
  assert.deepEqual(parsedRequest.requirements, { operation: 'buy', zones: ['Bilbao'] });
  assert.deepEqual(parsedRequest.userProfile, { name: 'Christian' });

  assert.match(BRAIN_PLAN_RULES.INPUTS, /\brequirements, userProfile\b/);
  assert.match(
    BRAIN_PLAN_RULES.LIMITS,
    /save_user_data.*data object of argsJson.*single JSON encoding without nested dataJson escaping/i,
  );
  assert.match(
    BRAIN_PLAN_RULES.LIMITS,
    /userProfile\.name does not already match/i,
  );
  assert.match(
    BRAIN_PLAN_RULES.LIMITS,
    /real-estate search criteria and preferences MUST ALWAYS target collection "requirements" \(NEVER collection "profile"\)/i,
  );

  const inlineExamplePattern = /\b(?:such as|e\.g\.|for example|i\.e\.)\b/i;
  for (const text of Object.values(BRAIN_PLAN_RULES)) {
    assert.equal(inlineExamplePattern.test(text), false);
  }

  brain.denervate();
});

test('BRAIN_PLAN_RULES.LIMITS prefers navigate to verbatim history or live pageControls after failed go_back with zero inline examples', () => {
  assert.match(
    BRAIN_PLAN_RULES.LIMITS,
    /go_back failed on the current URL.*prefer navigate to the verbatim previous URL from navigationSession\.history\[\] or interact with live pageControls.*NEVER repeat a failed go_back on the same URL/i,
  );
  const inlineExamplePattern = /\b(?:such as|e\.g\.|for example|i\.e\.)\b/i;
  assert.equal(inlineExamplePattern.test(BRAIN_PLAN_RULES.LIMITS), false);
});

test('BRAIN_VISUAL_EVENT_RULES.VALIDATION requires activating open modal/drawer apply/confirm/view-results control before goalStatus="achieved" with zero inline examples', () => {
  assert.match(
    BRAIN_VISUAL_EVENT_RULES.VALIDATION,
    /open modal, drawer, or panel exposing an apply, confirm, or view-results control, do NOT return goalStatus="achieved" until activated and reflected on page.*return goalStatus="in_progress" with that apply\/confirm control in nextActions\[\]/i,
  );
  const inlineExamplePattern = /\b(?:such as|e\.g\.|for example|i\.e\.)\b/i;
  assert.equal(inlineExamplePattern.test(BRAIN_VISUAL_EVENT_RULES.VALIDATION), false);
});

test('OffscreenBrainUca serializes minified JSON prompts, bounds navigationSession (12 tabs/history), and omits visualContext.elements when pageControls or viewportMap exists', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const llmStreams: Array<{ systemInstruction?: string; prompt?: string }> = [];
  listenSignal<{ systemInstruction?: string; prompt?: string }>(brain, LlmSignalType.STREAM, (v) =>
    llmStreams.push(v),
  );

  emitSignal(
    brain,
    ToolDispatcherSignalType.TOOLS_UPDATED,
    {
      domainTools: {},
      toolsByName: {
        'page.scroll': {
          name: 'page.scroll',
          description: 'Scroll page',
          inputSchema: { type: 'object', properties: { direction: { type: 'string' } } },
          domain: 'interaction-page',
          executor: 'communication',
          resource: 'page',
          readOnly: false,
        },
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  emitSignal(brain, BrainSignalType.RESUME, { reason: 'pip-opened' });

  const urlWithControls = 'https://portal.example/listing/controls';
  const urlWithoutControls = 'https://portal.example/listing/plain';

  const openTabs = Array.from({ length: 18 }, (_, i) => ({
    tabId: 100 + i,
    windowId: 1,
    url: `https://portal.example/tab/${i}`,
    title: `Tab ${i}`,
    active: i === 0,
  }));
  const history = Array.from({ length: 20 }, (_, i) => ({
    url: `https://portal.example/hist/${i}`,
    title: `Hist ${i}`,
    tabId: 100,
    visitedAt: 1000 + i,
    source: 'assisted' as const,
  }));

  emitSignal(
    brain,
    ToolDispatcherSignalType.PAGE_CHANGED,
    {
      tabId: 100,
      windowId: 1,
      url: urlWithoutControls,
      title: 'Plain Listing',
      source: 'assisted',
      summary: 'Loaded Plain Listing',
      session: {
        currentWindowId: 1,
        currentTabId: 100,
        currentUrl: urlWithoutControls,
        currentTitle: 'Plain Listing',
        isCurrentTabVisible: true,
        openTabs,
        history,
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  // Passive frame on urlWithoutControls -> populates lastVisualContext with elements (no pageControls/viewportMap)
  const plainEvt = {
    eventId: 'evt_plain_1',
    eventType: 'load' as const,
    actionHash: 'user_plain_1',
    origin: 'user' as const,
    tabId: 100,
    url: urlWithoutControls,
    title: 'Plain Listing',
    viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
    target: { eid: 'body', tag: 'body', elementType: 'load', rect: { x: 0, y: 0, left: 0, top: 0, width: 1280, height: 800 } },
    timestamp: Date.now(),
  };
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_plain_1',
      actionHash: 'user_plain_1',
      origin: 'user',
      frameIndex: 1,
      maxFrames: 1,
      tabId: 100,
      url: urlWithoutControls,
      title: 'Plain Listing',
      viewport: plainEvt.viewport,
      primaryEvent: plainEvt,
      events: [plainEvt],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    { callId: 'frame_plain_1', imageDataUrl: 'data:image/jpeg;base64,PLAIN', url: urlWithoutControls, title: 'Plain Listing', timestamp: Date.now() },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const visualStream = llmStreams[llmStreams.length - 1];
  assert.ok((visualStream.systemInstruction ?? '').includes(JSON.stringify(BRAIN_VISUAL_EVENT_RULES)));
  assert.equal((visualStream.systemInstruction ?? '').includes('\n  '), false);
  const visualPrompt = visualStream.prompt ?? '';
  assert.ok(visualPrompt.startsWith('[PAGE_EVENT_FRAME]\n'));
  assert.equal(visualPrompt.slice('[PAGE_EVENT_FRAME]\n'.length).includes('\n  '), false);

  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
      targetDescription: 'Plain listing page',
      visualContext: 'Ficha sin controles estructurados.',
      goalStatus: 'achieved',
      nextActions: [],
      elements: [{ tag: 'button', text: 'Contactar', x: 300, y: 400 }],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  // Turn 1 on urlWithoutControls -> preserves visualContext.elements and caps navigationSession
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_compact_1',
    language: 'es',
    userMessage: 'Resume esta página',
    aim: { description: 'Resumir ficha actual' },
    actionHash: 'ah_compact_1',
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });
  settlePrePlanCapture(brain);

  const planStream1 = llmStreams[llmStreams.length - 1];
  assert.ok((planStream1.systemInstruction ?? '').includes(JSON.stringify(BRAIN_PLAN_RULES)));
  assert.equal((planStream1.systemInstruction ?? '').includes('\n  '), false);
  const planPrompt1 = planStream1.prompt ?? '';
  assert.ok(planPrompt1.startsWith('[BRAIN_REQUEST]\n'));
  assert.equal(planPrompt1.slice('[BRAIN_REQUEST]\n'.length).includes('\n  '), false);

  const parsedPlan1 = JSON.parse(planPrompt1.slice('[BRAIN_REQUEST]\n'.length)) as {
    navigationSession?: { openTabs?: Array<{ tabId: number }>; history?: Array<{ url: string }> };
    visualContext?: { url: string; elements?: unknown[] };
  };
  assert.equal(parsedPlan1.navigationSession?.openTabs?.length, 12);
  assert.equal(parsedPlan1.navigationSession?.openTabs?.[0].tabId, 100);
  assert.equal(parsedPlan1.navigationSession?.history?.length, 12);
  assert.equal(parsedPlan1.navigationSession?.history?.[0].url, 'https://portal.example/hist/8');
  assert.equal(parsedPlan1.navigationSession?.history?.[11].url, 'https://portal.example/hist/19');
  assert.equal(parsedPlan1.visualContext?.elements?.length, 1);

  // Cancel Turn 1 cleanly
  emitPlanStream(brain, []);

  // Switch to urlWithControls and populate pageMemory with pageControls + lastVisualContext with elements
  emitSignal(
    brain,
    ToolDispatcherSignalType.PAGE_CHANGED,
    {
      tabId: 101,
      windowId: 1,
      url: urlWithControls,
      title: 'Controls Listing',
      source: 'assisted',
      summary: 'Loaded Controls Listing',
      session: {
        currentWindowId: 1,
        currentTabId: 101,
        currentUrl: urlWithControls,
        currentTitle: 'Controls Listing',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const controlsEvt = {
    eventId: 'evt_ctrl_1',
    eventType: 'load' as const,
    actionHash: 'user_ctrl_1',
    origin: 'user' as const,
    tabId: 101,
    url: urlWithControls,
    title: 'Controls Listing',
    viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
    target: { eid: 'body', tag: 'body', elementType: 'load', rect: { x: 0, y: 0, left: 0, top: 0, width: 1280, height: 800 } },
    pageControls: {
      url: urlWithControls,
      totalControls: 1,
      controls: [{ eid: 'ctrl_1', tag: 'button', label: 'Filtrar', actionCategory: 'filter' as const }],
    },
    timestamp: Date.now(),
  };
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_ctrl_1',
      actionHash: 'user_ctrl_1',
      origin: 'user',
      frameIndex: 1,
      maxFrames: 1,
      tabId: 101,
      url: urlWithControls,
      title: 'Controls Listing',
      viewport: controlsEvt.viewport,
      primaryEvent: controlsEvt,
      events: [controlsEvt],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    { callId: 'frame_ctrl_1', imageDataUrl: 'data:image/jpeg;base64,CTRL', url: urlWithControls, title: 'Controls Listing', timestamp: Date.now() },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
      targetDescription: 'Controls listing page',
      visualContext: 'Listado con barra de filtros estructurada.',
      goalStatus: 'achieved',
      nextActions: [],
      elements: [{ tag: 'button', text: 'Filtrar', x: 120, y: 90 }],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  // Turn 2 on urlWithControls -> omits visualContext.elements because pageMemory.pageControls is present
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_compact_2',
    language: 'es',
    userMessage: 'Aplica filtro',
    aim: { description: 'Aplicar filtro en la página' },
    actionHash: 'ah_compact_2',
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });
  settlePrePlanCapture(brain);

  const planPrompt2 = llmStreams[llmStreams.length - 1].prompt ?? '';
  const parsedPlan2 = JSON.parse(planPrompt2.slice('[BRAIN_REQUEST]\n'.length)) as {
    visualContext?: { url: string; visualContext?: string; elements?: unknown[] };
    pageMemory?: { pageControls?: unknown };
  };
  assert.ok(parsedPlan2.pageMemory?.pageControls);
  assert.equal(parsedPlan2.visualContext?.url, urlWithControls);
  assert.equal(parsedPlan2.visualContext?.visualContext, 'Listado con barra de filtros estructurada.');
  assert.equal('elements' in (parsedPlan2.visualContext ?? {}), false);

  brain.denervate();
});

test('BRAIN_PLAN_RULES (<= 6800 raw / <= 7000 JSON) and BRAIN_VISUAL_EVENT_RULES (<= 5800 raw / <= 6000 JSON) exported from ./prompts contain zero inline examples or brand names', () => {
  const planRawSize = Object.values(BRAIN_PLAN_RULES).join('').length;
  const visualRawSize = Object.values(BRAIN_VISUAL_EVENT_RULES).join('').length;
  const planSize = JSON.stringify(BRAIN_PLAN_RULES).length;
  const visualSize = JSON.stringify(BRAIN_VISUAL_EVENT_RULES).length;
  assert.ok(planRawSize <= 6800, `Expected BRAIN_PLAN_RULES raw <= 6800 chars, got ${planRawSize}`);
  assert.ok(visualRawSize <= 5800, `Expected BRAIN_VISUAL_EVENT_RULES raw <= 5800 chars, got ${visualRawSize}`);
  assert.ok(planSize <= 7000, `Expected BRAIN_PLAN_RULES JSON <= 7000 chars, got ${planSize}`);
  assert.ok(visualSize <= 6000, `Expected BRAIN_VISUAL_EVENT_RULES JSON <= 6000 chars, got ${visualSize}`);

  const inlineExamplePattern = /\b(?:such as|e\.g\.|for example|i\.e\.)\b/i;
  const brandPattern = /\b(?:idealista|fotocasa|pisos\.com|habitaclia|zillow|redfin|google)\b/i;
  for (const text of [
    ...Object.values(BRAIN_PLAN_RULES),
    ...Object.values(BRAIN_VISUAL_EVENT_RULES),
  ]) {
    assert.equal(inlineExamplePattern.test(text), false);
    assert.equal(brandPattern.test(text), false);
  }
  assert.match(
    BRAIN_VISUAL_EVENT_RULES.OBJECTIVE,
    /Whenever structured DOM maps \(pageMemory\.viewportMap or pageMemory\.pageControls\) are present \(even when hasScreenshot === true\), omit elements\[\] and observedControls\[\]/i,
  );
  assert.match(
    BRAIN_VISUAL_EVENT_RULES.VALIDATION,
    /When activeAim requires activating, opening, or downloading a control or link, merely scrolling to or seeing it on screen NEVER satisfies activeAim: return goalStatus="in_progress" with the activation action in nextActions\[\] while origin="assisted" and attempt < maxAttempts/i,
  );
  assert.match(
    BRAIN_PLAN_RULES.EXECUTION_MODEL,
    /When activeAim asks to leave a detail view or return to a previous listing\/results page on the active tab, prefer go_back \(when not previously failed on the current URL\) or navigate to the exact verbatim previous URL in navigationSession\.history\[\] before clicking an in-page link\/button/i,
  );
});

test('OffscreenBrainUca uses BRAIN_DOM_EVENT_JSON_SCHEMA when hasScreenshot === false with viewportMap/pageControls and BRAIN_VISUAL_EVENT_JSON_SCHEMA otherwise', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const llmStreams: Array<{
    imageDataUrl?: string;
    responseConstraint?: { properties?: Record<string, unknown> };
  }> = [];
  listenSignal<(typeof llmStreams)[number]>(brain, LlmSignalType.STREAM, (v) =>
    llmStreams.push(v),
  );

  const urlDom = 'https://portal.example/dom-mapped';
  const urlNoDom = 'https://portal.example/unmapped';
  emitSignal(brain, BrainSignalType.RESUME, { reason: 'pip-opened' });
  emitSignal(
    brain,
    ToolDispatcherSignalType.SESSION_UPDATED,
    {
      session: {
        currentWindowId: 1,
        currentTabId: 77,
        currentUrl: urlDom,
        currentTitle: 'DOM Mapped',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.PAGE_CHANGED,
    {
      source: 'assisted',
      tabId: 77,
      url: urlDom,
      title: 'DOM Mapped',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  // 1) capturable frame with viewportMap -> triggers CAPTURE_VISIBLE, still omits elements and observedControls in responseConstraint
  const vmapLoadEvt = {
    eventId: 'evt_schema_vmap_1',
    eventType: 'load' as const,
    actionHash: 'ah_schema_1',
    origin: 'user' as const,
    tabId: 77,
    url: urlDom,
    title: 'DOM Mapped',
    viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
    target: { eid: 'body', tag: 'body', elementType: 'load', rect: { x: 0, y: 0, left: 0, top: 0, width: 1280, height: 800 } },
    viewportMap: {
      controls: [{ tag: 'button', text: 'Aplicar', x: 100, y: 200 }],
      textExcerpt: '12 listings',
      hasMedia: false,
    },
    timestamp: Date.now(),
  };
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_schema_vmap_1',
      actionHash: 'ah_schema_1',
      origin: 'user',
      frameIndex: 1,
      maxFrames: 1,
      tabId: 77,
      url: urlDom,
      title: 'DOM Mapped',
      viewport: vmapLoadEvt.viewport,
      primaryEvent: vmapLoadEvt,
      events: [vmapLoadEvt],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    { callId: 'frame_schema_vmap_1', imageDataUrl: 'data:image/jpeg;base64,SCHEMA1', timestamp: Date.now() },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const streamVmap = llmStreams[llmStreams.length - 1];
  assert.equal(streamVmap.imageDataUrl, 'data:image/jpeg;base64,SCHEMA1');
  const propsVmap = streamVmap.responseConstraint?.properties ?? {};
  assert.equal('elements' in propsVmap, false);
  assert.equal('observedControls' in propsVmap, false);
  assert.ok('visualContext' in propsVmap);

  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
      targetDescription: 'DOM Mapped',
      visualContext: '12 anuncios disponibles.',
      goalStatus: 'none',
      nextActions: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  // 2) hasScreenshot === false with pageControls (non-capturable / no viewportMap) -> omits elements and observedControls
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
  const pcOnlyEvt = {
    eventId: 'evt_schema_pc_1',
    eventType: 'load' as const,
    actionHash: 'ah_schema_pc_1',
    origin: 'user' as const,
    tabId: 0,
    url: urlDom,
    title: 'DOM Mapped',
    viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
    target: { eid: 'body', tag: 'body', elementType: 'load', rect: { x: 0, y: 0, left: 0, top: 0, width: 1280, height: 800 } },
    pageControls: {
      url: urlDom,
      totalControls: 1,
      controls: [{ eid: 'ctrl_a', tag: 'button', label: 'Aplicar', actionCategory: 'filter' as const }],
    },
    timestamp: Date.now(),
  };
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_schema_pc_1',
      actionHash: 'ah_schema_pc_1',
      origin: 'user',
      frameIndex: 1,
      maxFrames: 1,
      tabId: 0,
      url: urlDom,
      title: 'DOM Mapped',
      viewport: pcOnlyEvt.viewport,
      primaryEvent: pcOnlyEvt,
      events: [pcOnlyEvt],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );

  const streamPc = llmStreams[llmStreams.length - 1];
  assert.equal(streamPc.imageDataUrl, undefined);
  const propsPc = streamPc.responseConstraint?.properties ?? {};
  assert.equal('elements' in propsPc, false);
  assert.equal('observedControls' in propsPc, false);

  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
      targetDescription: 'DOM Mapped',
      visualContext: 'Filtro aplicar disponible.',
      goalStatus: 'none',
      nextActions: [],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  // 3) hasScreenshot === true with pageControls present -> uses compact BRAIN_DOM_EVENT_JSON_SCHEMA (no elements/observedControls)
  emitSignal(
    brain,
    ToolDispatcherSignalType.SESSION_UPDATED,
    {
      session: {
        currentWindowId: 1,
        currentTabId: 77,
        currentUrl: urlDom,
        currentTitle: 'DOM Mapped',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  const screenshotWithPcEvt = {
    ...pcOnlyEvt,
    eventId: 'evt_schema_shot_pc',
    eventType: 'scroll' as const,
    tabId: 77,
    timestamp: Date.now() + 100,
  };
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_schema_shot_pc',
      actionHash: 'ah_schema_shot_pc',
      origin: 'user',
      frameIndex: 1,
      maxFrames: 1,
      tabId: 77,
      url: urlDom,
      title: 'DOM Mapped',
      viewport: screenshotWithPcEvt.viewport,
      primaryEvent: screenshotWithPcEvt,
      events: [screenshotWithPcEvt],
      timestamp: Date.now() + 100,
    },
    'offscreen-brain:offscreen-frame-window',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    {
      callId: 'frame_schema_shot_pc',
      imageDataUrl: 'data:image/jpeg;base64,SHOTPC',
      url: urlDom,
      title: 'DOM Mapped',
      timestamp: Date.now() + 100,
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const streamShotPc = llmStreams[llmStreams.length - 1];
  assert.ok(streamShotPc.imageDataUrl);
  const propsShotPc = streamShotPc.responseConstraint?.properties ?? {};
  assert.equal('elements' in propsShotPc, false);
  assert.equal('observedControls' in propsShotPc, false);
  assert.ok('visualContext' in propsShotPc);

  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
      targetDescription: 'DOM Mapped',
      visualContext: 'Captura completa.',
      goalStatus: 'none',
      nextActions: [],
      elements: [],
      timestamp: Date.now() + 100,
    },
    'offscreen-brain:offscreen-llm',
  );

  // 4) hasScreenshot === false with neither viewportMap nor pageControls -> uses full BRAIN_VISUAL_EVENT_JSON_SCHEMA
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
  emitSignal(
    brain,
    ToolDispatcherSignalType.PAGE_CHANGED,
    {
      source: 'assisted',
      tabId: 78,
      url: urlNoDom,
      title: 'Unmapped',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  const unmappedEvt = {
    eventId: 'evt_schema_unmapped',
    eventType: 'load' as const,
    actionHash: 'ah_schema_unmapped',
    origin: 'user' as const,
    tabId: 0,
    url: urlNoDom,
    title: 'Unmapped',
    viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
    target: { eid: 'body', tag: 'body', elementType: 'load', rect: { x: 0, y: 0, left: 0, top: 0, width: 1280, height: 800 } },
    timestamp: Date.now(),
  };
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_schema_unmapped',
      actionHash: 'ah_schema_unmapped',
      origin: 'user',
      frameIndex: 1,
      maxFrames: 1,
      tabId: 0,
      url: urlNoDom,
      title: 'Unmapped',
      viewport: unmappedEvt.viewport,
      primaryEvent: unmappedEvt,
      events: [unmappedEvt],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );

  const streamUnmapped = llmStreams[llmStreams.length - 1];
  assert.equal(streamUnmapped.imageDataUrl, undefined);
  const propsUnmapped = streamUnmapped.responseConstraint?.properties ?? {};
  assert.ok('elements' in propsUnmapped);
  assert.ok('observedControls' in propsUnmapped);

  brain.denervate();
});

test('OffscreenBrainUca skips CAPTURE_VISIBLE on attempt 1 with liveViewportMap (DOM-only + BRAIN_DOM_EVENT_JSON_SCHEMA) and captures screenshot + viewportMap + BRAIN_DOM_EVENT_JSON_SCHEMA on attempt 2', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const captures: Array<{ callId: string }> = [];
  const dispatches: Array<{ taskId: string }> = [];
  const llmStreams: Array<{
    prompt?: string;
    imageDataUrl?: string;
    responseConstraint?: { properties?: Record<string, unknown> };
  }> = [];

  listenSignal<{ callId: string }>(brain, ToolDispatcherSignalType.CAPTURE_VISIBLE, (v) =>
    captures.push(v),
  );
  listenSignal<{ taskId: string }>(brain, ToolDispatcherSignalType.DISPATCH_TASK, (v) =>
    dispatches.push(v),
  );
  listenSignal<(typeof llmStreams)[number]>(brain, LlmSignalType.STREAM, (v) =>
    llmStreams.push(v),
  );

  emitSignal(
    brain,
    ToolDispatcherSignalType.TOOLS_UPDATED,
    {
      domainTools: {},
      toolsByName: {
        'page.scroll': {
          name: 'page.scroll',
          description: 'Scroll page',
          inputSchema: { type: 'object', properties: { direction: { type: 'string' } } },
          domain: 'interaction-page',
          executor: 'communication',
          resource: 'page',
          readOnly: false,
        },
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const pageUrl = 'https://portal.example/hybrid-retry';
  emitSignal(brain, BrainSignalType.RESUME, { reason: 'pip-opened' });
  emitSignal(
    brain,
    ToolDispatcherSignalType.SESSION_UPDATED,
    {
      session: {
        currentWindowId: 1,
        currentTabId: 81,
        currentUrl: pageUrl,
        currentTitle: 'Hybrid Retry',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const rootHash = 'ah_hybrid_retry_1';
  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_hybrid_1',
    language: 'es',
    userMessage: 'Abre los detalles',
    aim: { description: 'Abrir los detalles del anuncio' },
    actionHash: rootHash,
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });
  settlePrePlanCapture(brain);
  emitPlanStream(brain, [{ tool: 'page.scroll', args: { direction: 'down' } }]);
  captures.length = 0;

  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: 'turn_hybrid_1',
      goal: 'Abrir los detalles del anuncio',
      status: 'completed',
      results: [
        {
          callId: 'c_hyb_1',
          tool: 'page.scroll',
          ok: true,
          summary: 'Scrolled',
          readOnly: false,
          isNavigationAction: false,
        },
      ],
      isPureNonVisualData: false,
      allStepsFailed: false,
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const liveViewportMap1 = {
    controls: [{ tag: 'button', text: 'Siguiente', x: 500, y: 600 }],
    textExcerpt: 'Resumen inicial sin detalle',
    hasMedia: false,
  };
  const evtAttempt1 = {
    eventId: 'evt_hyb_1',
    eventType: 'scroll' as const,
    actionHash: rootHash,
    origin: 'assisted' as const,
    tabId: 81,
    url: pageUrl,
    title: 'Hybrid Retry',
    viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 400 },
    target: { eid: 'body', tag: 'body', elementType: 'scroll', rect: { x: 0, y: 0, left: 0, top: 0, width: 1280, height: 800 } },
    viewportMap: liveViewportMap1,
    timestamp: Date.now(),
  };
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_hyb_1',
      actionHash: rootHash,
      origin: 'assisted',
      frameIndex: 1,
      maxFrames: 2,
      tabId: 81,
      url: pageUrl,
      title: 'Hybrid Retry',
      viewport: evtAttempt1.viewport,
      primaryEvent: evtAttempt1,
      events: [evtAttempt1],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-frame-window',
  );

  // Attempt 1 with liveViewportMap -> triggers CAPTURE_VISIBLE + screenshot + viewportMap + BRAIN_DOM_EVENT_JSON_SCHEMA
  assert.equal(captures.length, 1);
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    { callId: 'frame_hyb_1', imageDataUrl: 'data:image/jpeg;base64,HYB1', timestamp: Date.now() },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  const stream1 = llmStreams[llmStreams.length - 1];
  assert.equal(stream1.imageDataUrl, 'data:image/jpeg;base64,HYB1');
  const frame1 = JSON.parse((stream1.prompt ?? '').replace('[PAGE_EVENT_FRAME]\n', '')) as {
    hasScreenshot?: boolean;
    pageMemory?: { viewportMap?: unknown };
  };
  assert.equal(frame1.hasScreenshot, true);
  assert.deepEqual(frame1.pageMemory?.viewportMap, liveViewportMap1);
  assert.equal('elements' in (stream1.responseConstraint?.properties ?? {}), false);
  assert.equal('observedControls' in (stream1.responseConstraint?.properties ?? {}), false);

  // Retry -> advances activeGoal.attempt to 2
  emitSignal(
    brain,
    LlmSignalType.FIELDS,
    {
      targetDescription: 'Resumen inicial',
      visualContext: 'Falta localizar el botón de detalles.',
      goalStatus: 'in_progress',
      nextActions: [
        {
          tool: 'page.scroll',
          argsJson: JSON.stringify({ direction: 'down' }),
          aim: 'Seguir bajando hacia detalles',
        },
      ],
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-llm',
  );

  assert.equal(dispatches.length, 1);
  const try2Hash = `${rootHash}:try_2`;
  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_COMPLETED,
    {
      taskId: dispatches[0].taskId,
      goal: 'Abrir los detalles del anuncio',
      status: 'completed',
      results: [
        {
          callId: 'c_hyb_2',
          tool: 'page.scroll',
          ok: true,
          summary: 'Scrolled again',
          readOnly: false,
          isNavigationAction: false,
        },
      ],
      isPureNonVisualData: false,
      allStepsFailed: false,
      timestamp: Date.now() + 100,
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const liveViewportMap2 = {
    controls: [{ tag: 'button', text: 'Abrir detalles', x: 420, y: 520 }],
    textExcerpt: 'Botón de detalles visible',
    hasMedia: true,
  };
  const evtAttempt2 = {
    ...evtAttempt1,
    eventId: 'evt_hyb_2',
    actionHash: try2Hash,
    viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 800 },
    viewportMap: liveViewportMap2,
    timestamp: Date.now() + 100,
  };
  emitSignal(
    brain,
    FrameWindowSignalType.FRAME_READY,
    {
      frameId: 'frame_hyb_2',
      actionHash: try2Hash,
      origin: 'assisted',
      frameIndex: 1,
      maxFrames: 2,
      tabId: 81,
      url: pageUrl,
      title: 'Hybrid Retry',
      viewport: evtAttempt2.viewport,
      primaryEvent: evtAttempt2,
      events: [evtAttempt2],
      timestamp: Date.now() + 100,
    },
    'offscreen-brain:offscreen-frame-window',
  );

  // Attempt 2 with liveViewportMap -> triggers CAPTURE_VISIBLE!
  assert.equal(captures.length, 2);
  emitSignal(
    brain,
    ToolDispatcherSignalType.VISUAL_CAPTURED,
    {
      callId: captures[1].callId,
      imageDataUrl: 'data:image/jpeg;base64,HYBRID_RETRY_2',
      url: pageUrl,
      title: 'Hybrid Retry',
      timestamp: Date.now() + 120,
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const stream2 = llmStreams[llmStreams.length - 1];
  assert.equal(stream2.imageDataUrl, 'data:image/jpeg;base64,HYBRID_RETRY_2');
  const frame2 = JSON.parse((stream2.prompt ?? '').replace('[PAGE_EVENT_FRAME]\n', '')) as {
    hasScreenshot?: boolean;
    pageMemory?: { viewportMap?: unknown };
  };
  assert.equal(frame2.hasScreenshot, true);
  assert.deepEqual(frame2.pageMemory?.viewportMap, liveViewportMap2);
  assert.equal('elements' in (stream2.responseConstraint?.properties ?? {}), false);
  assert.equal('observedControls' in (stream2.responseConstraint?.properties ?? {}), false);

  brain.denervate();
});

test('OffscreenBrainUca requires confirmation with category page_interaction and rememberable=true for ungranted non-SERP page.click_at', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const confirmations: BrainConfirmationRequired[] = [];
  listenSignal<BrainConfirmationRequired>(brain, BrainSignalType.CONFIRMATION_REQUIRED, (v) =>
    confirmations.push(v),
  );

  emitSignal(
    brain,
    ToolDispatcherSignalType.TOOLS_UPDATED,
    {
      domainTools: {},
      toolsByName: {
        'page.click_at': {
          name: 'page.click_at',
          description: 'Click element',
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

  emitSignal(brain, BrainSignalType.RESUME, { reason: 'pip-opened' });
  emitSignal(
    brain,
    ToolDispatcherSignalType.SESSION_UPDATED,
    {
      session: {
        currentWindowId: 1,
        currentTabId: 90,
        currentUrl: 'https://portal.example/listing/123',
        currentTitle: 'Listing 123',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_page_interaction_confirm_1',
    language: 'es',
    userMessage: 'Abre la galería de fotos',
    aim: { description: 'Abrir la galería de fotos' },
    actionHash: 'ah_page_interaction_confirm_1',
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });
  settlePrePlanCapture(brain);

  emitPlanStream(brain, [
    { tool: 'page.click_at', args: { x: 400, y: 260 }, aim: 'Pulsar en la galería' },
  ]);

  assert.equal(confirmations.length, 1);
  assert.equal(confirmations[0].category, 'page_interaction');
  assert.equal(confirmations[0].rememberable, true);
  assert.equal(confirmations[0].origin, 'https://portal.example');
  assert.equal(brain.body?.taskPhase, 'awaiting_confirmation');

  emitSignal(brain, BrainSignalType.CANCEL, { reason: 'test_cleanup' });
  brain.denervate();
});

test('OffscreenBrainUca attaches preemptedGoal and emits aim-trace stage preempted when tool-dispatcher cancels active goal', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const aimTraces: Array<{ stage: string; goalStatus?: string; stepSummary?: string }> = [];
  const cancelledEvents: Array<{
    reason: string;
    preemptedGoal?: {
      aim: string;
      rootActionHash: string;
      attempts: number;
      maxAttempts: number;
      hostname?: string;
    };
  }> = [];

  listenSignal<(typeof aimTraces)[number]>(brain, BrainSignalType.AIM_TRACE, (v) =>
    aimTraces.push(v),
  );
  listenSignal<(typeof cancelledEvents)[number]>(brain, BrainSignalType.CANCELLED, (v) =>
    cancelledEvents.push(v),
  );

  emitSignal(
    brain,
    ToolDispatcherSignalType.TOOLS_UPDATED,
    {
      domainTools: {},
      toolsByName: {
        'page.click_at': {
          name: 'page.click_at',
          description: 'Click element',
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

  emitSignal(brain, BrainSignalType.RESUME, { reason: 'pip-opened' });
  emitSignal(
    brain,
    ToolDispatcherSignalType.SESSION_UPDATED,
    {
      session: {
        currentWindowId: 1,
        currentTabId: 91,
        currentUrl: 'https://portal.example/listing/456',
        currentTitle: 'Listing 456',
        isCurrentTabVisible: true,
        openTabs: [],
        history: [],
        updatedAt: Date.now(),
      },
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  emitSignal(brain, BrainSignalType.TURN, {
    turnId: 'turn_cancel_preempt_1',
    language: 'es',
    userMessage: 'Abre la galería de fotos',
    aim: { description: 'Abrir la galería de fotos' },
    actionHash: 'ah_cancel_preempt_1',
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });
  settlePrePlanCapture(brain);

  emitPlanStream(brain, [
    { tool: 'page.click_at', args: { x: 400, y: 260 }, aim: 'Pulsar en la galería' },
  ]);

  assert.equal(brain.body?.taskPhase, 'awaiting_confirmation');
  assert.equal(brain.body?.activeGoal?.attempt, 1);

  emitSignal(
    brain,
    ToolDispatcherSignalType.CONFIRMATION_RESOLVED,
    {
      taskId: 'turn_cancel_preempt_1',
      confirmationId: brain.body?.activeConfirmation?.confirmationId ?? 'conf_1',
      status: 'rejected',
      reason: 'confirmation_rejected',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );
  emitSignal(
    brain,
    ToolDispatcherSignalType.TASK_CANCELLED,
    {
      taskId: 'turn_cancel_preempt_1',
      reason: 'confirmation_rejected',
      timestamp: Date.now(),
    },
    'offscreen-brain:offscreen-tool-dispatcher',
  );

  const preemptTrace = aimTraces.find((t) => t.stage === 'preempted');
  assert.ok(preemptTrace);
  assert.equal(preemptTrace.goalStatus, 'preempted');
  assert.equal(preemptTrace.stepSummary, 'confirmation_rejected');
  assert.equal(cancelledEvents.length, 1);
  assert.equal(cancelledEvents[0].reason, 'confirmation_rejected');
  assert.deepEqual(cancelledEvents[0].preemptedGoal, {
    aim: 'Abrir la galería de fotos',
    rootActionHash: 'ah_cancel_preempt_1',
    attempts: 1,
    maxAttempts: 10,
    hostname: 'portal.example',
  });

  emitSignal(brain, BrainSignalType.CANCEL, { reason: 'test_cleanup' });
  brain.denervate();
});

test('OffscreenBrainUca configures OffscreenLlmUca with LlmRoutingPolicy.REMOTE_FIRST on ready', () => {
  const brain = new OffscreenBrainUca();
  brain.innervate();

  const llmChild = brain.registry?.get('offscreen-brain:offscreen-llm') as
    | { body?: { policy?: string } }
    | undefined;
  assert.equal(llmChild?.body?.policy, LlmRoutingPolicy.REMOTE_FIRST);

  const configurePayloads: Array<{ policy?: string; intent?: string; language?: string }> = [];
  listenSignal<{ policy?: string; intent?: string; language?: string }>(
    brain,
    LlmSignalType.CONFIGURE,
    (payload) => {
      configurePayloads.push(payload);
    },
  );

  brain.updateDisposition({ ready: false });
  brain.updateDisposition({ ready: true });

  assert.equal(configurePayloads.length, 1);
  assert.equal(configurePayloads[0].policy, LlmRoutingPolicy.REMOTE_FIRST);
  assert.equal(configurePayloads[0].intent, LlmIntent.TOOLING);

  brain.denervate();
});
