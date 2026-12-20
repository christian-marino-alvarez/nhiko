import assert from 'node:assert/strict';
import test from 'node:test';
import { dispatchDispositionChanges } from '@christian-marino-alvarez/uca-core';
import { SignalType as CommunicationSignalType } from '@nhiko/capability-communication/engine/offscreen';
import { pageEventSchema } from '@nhiko/capability-interaction-page/schema';
import { SignalType as StorageSignalType } from '@nhiko/capability-storage/constants';
import { TASK_PLANNER_MAX_STEP_DELAY_MS, SignalType as TaskPlannerSignalType } from '@nhiko/capability-task-planner/constants';
import { OffscreenTaskPlanner } from '@nhiko/capability-task-planner/engine/offscreen';
import type { TaskPlannerBody } from '@nhiko/capability-task-planner/types';
import { SignalType as NavigationSignalType } from '@nhiko/uca-navigation/constants';
import {
  SignalType as ToolDispatcherSignalType,
  TOOL_DISPATCHER_MAX_FLOW_STEPS,
  TOOL_DISPATCHER_SITE_PERMISSIONS_STORAGE_KEY,
  TOOL_DISPATCHER_STORAGE_EVENTS,
} from '../src/constants.mjs';
import { OffscreenToolDispatcherUca } from '../src/engine/offscreen.mjs';
import {
  areSitePermissionsEqual,
  buildConfirmationTitle,
  stripDisallowedNullArgs,
  trimTrailingTruncatedConnector,
  truncateToMaxWordsAndChars,
} from '../src/helpers.mjs';
import { toolDispatcherBodySchema } from '../src/schema.mjs';
import type {
  PublishedToolDescriptor,
  ToolDispatcherBody,
  ToolDispatcherConfirmationRequired,
  ToolDispatcherConfirmationResolved,
  ToolDispatcherTaskCancelled,
  ToolDispatcherTaskCompleted,
  ToolDispatcherVisualCaptured,
} from '../src/types.mjs';

const DEFAULT_TEST_TOOLS: Record<string, PublishedToolDescriptor> = {
  'page.click_at': {
    name: 'page.click_at',
    description: 'Click at coordinates',
    inputSchema: {},
    domain: 'interaction-page',
    executor: 'dispatcher',
    resource: 'page',
    readOnly: false,
  },
  'page.drag_drop': {
    name: 'page.drag_drop',
    description: 'Drag and drop element',
    inputSchema: {},
    domain: 'interaction-page',
    executor: 'dispatcher',
    resource: 'page',
    readOnly: false,
  },
  'page.press_key': {
    name: 'page.press_key',
    description: 'Press keyboard key',
    inputSchema: {},
    domain: 'interaction-page',
    executor: 'dispatcher',
    resource: 'page',
    readOnly: false,
  },
  'page.fill_at': {
    name: 'page.fill_at',
    description: 'Fill input at coordinates',
    inputSchema: {},
    domain: 'interaction-page',
    executor: 'dispatcher',
    resource: 'page',
    readOnly: false,
    requiresConfirmationArg: 'submit',
  },
  'page.scroll': {
    name: 'page.scroll',
    description: 'Scroll viewport',
    inputSchema: {},
    domain: 'interaction-page',
    executor: 'dispatcher',
    resource: 'page',
    readOnly: true,
  },
  save_user_data: {
    name: 'save_user_data',
    description: 'Save user data',
    inputSchema: {},
    domain: 'user-data',
    executor: 'communication',
    resource: 'user-data',
    readOnly: false,
    persistOnCancel: true,
    dedupeInPlan: true,
  },
  delete_user_data: {
    name: 'delete_user_data',
    description: 'Delete user data',
    inputSchema: {},
    domain: 'user-data',
    executor: 'communication',
    resource: 'user-data',
    readOnly: false,
    requiresConfirmation: true,
  },
  open_side_panel: {
    name: 'open_side_panel',
    description: 'Open side panel',
    inputSchema: {},
    domain: 'side-panel',
    executor: 'communication',
    resource: 'side-panel',
    readOnly: true,
  },
  navigate: {
    name: 'navigate',
    description: 'Navigate to URL',
    inputSchema: {},
    domain: 'navigation',
    executor: 'navigation',
    resource: 'page',
    readOnly: false,
    dedupeInPlan: true,
  },
  open_tab: {
    name: 'open_tab',
    description: 'Open URL in a new tab',
    inputSchema: {},
    domain: 'navigation',
    executor: 'navigation',
    resource: 'page',
    readOnly: false,
  },
  search: {
    name: 'search',
    description: 'Search default browser search engine',
    inputSchema: {},
    domain: 'navigation',
    executor: 'navigation',
    resource: 'page',
    readOnly: true,
    dedupeInPlan: true,
  },
  go_back: {
    name: 'go_back',
    description: 'Navigate back in tab history',
    inputSchema: {},
    domain: 'navigation',
    executor: 'navigation',
    resource: 'page',
    readOnly: true,
  },
  focus_tab: {
    name: 'focus_tab',
    description: 'Focus browser tab by ID',
    inputSchema: {},
    domain: 'navigation',
    executor: 'navigation',
    resource: 'page',
    readOnly: true,
  },
  capture_visible: {
    name: 'capture_visible',
    description: 'Capture visible viewport',
    inputSchema: {},
    domain: 'navigation',
    executor: 'navigation',
    resource: 'page',
    readOnly: true,
  },
};

function createIntegratedHarness(initial: Partial<ToolDispatcherBody> = {}) {
  const uca = new OffscreenToolDispatcherUca();
  const planner = new OffscreenTaskPlanner();

  let committedUcaBody: ToolDispatcherBody = {
    ...toolDispatcherBodySchema.parse({}),
    ready: true,
    toolsByName: DEFAULT_TEST_TOOLS,
    navigationSession: {
      currentWindowId: 1,
      currentTabId: 42,
      currentUrl: 'https://example.com',
      currentTitle: 'Example',
      history: [],
      updatedAt: 1,
    },
    ...initial,
  };

  let committedPlannerBody: TaskPlannerBody = structuredClone(
    OffscreenTaskPlanner.disposition.aim.body,
  );

  const ucaCommits: ToolDispatcherBody[] = [];
  const plannerCommits: TaskPlannerBody[] = [];
  const emitted: Array<{ signal: string; value: unknown }> = [];
  const plannerCommands: Array<{ signal: string; value: unknown }> = [];

  Object.defineProperty(uca, 'body', {
    get: () => committedUcaBody,
    configurable: true,
  });

  Object.defineProperty(planner, 'body', {
    get: () => committedPlannerBody,
    configurable: true,
  });

  const ucaInputs = OffscreenToolDispatcherUca.disposition.inputs ?? [];
  const plannerInputs = OffscreenTaskPlanner.disposition.inputs ?? [];

  const invokeUcaInput = (signalName: string, value: unknown) => {
    const entry = ucaInputs.find((item) => item.signal === signalName);
    if (entry) {
      entry.handler.call(uca, { type: entry.type, value } as never);
    }
  };

  const invokePlannerInput = (signalName: string, value: unknown) => {
    const entry = plannerInputs.find((item) => item.signal === signalName);
    if (entry) {
      entry.handler.call(planner, { type: entry.type, value } as never);
    }
  };

  (uca as unknown as { updateDisposition: (p: Partial<ToolDispatcherBody>) => void }).updateDisposition = (
    partial,
  ) => {
    ucaCommits.push({ ...committedUcaBody, ...partial });
  };

  (planner as unknown as { updateDisposition: (p: Partial<TaskPlannerBody>) => void }).updateDisposition = (
    partial,
  ) => {
    plannerCommits.push({ ...committedPlannerBody, ...partial });
  };

  (uca as unknown as { pulse: (signal: string, value: unknown) => void }).pulse = (signal, value) => {
    emitted.push({ signal, value });
    if (signal.startsWith('task-planner.')) {
      plannerCommands.push({ signal, value });
      invokePlannerInput(signal, value);
    }
  };

  (planner as unknown as { pulse: (signal: string, value: unknown) => void }).pulse = (
    signal,
    value,
  ) => {
    invokeUcaInput(signal, value);
  };

  const flush = () => {
    while (ucaCommits.length > 0 || plannerCommits.length > 0) {
      if (ucaCommits.length > 0) {
        const next = ucaCommits.shift()!;
        const prev = committedUcaBody;
        committedUcaBody = next;
        dispatchDispositionChanges(
          uca,
          prev as unknown as Record<string, unknown>,
          committedUcaBody as unknown as Record<string, unknown>,
        );
      }
      if (plannerCommits.length > 0) {
        const next = plannerCommits.shift()!;
        const prev = committedPlannerBody;
        committedPlannerBody = next;
        dispatchDispositionChanges(
          planner,
          prev as unknown as Record<string, unknown>,
          committedPlannerBody as unknown as Record<string, unknown>,
        );
      }
    }
  };

  return {
    uca,
    planner,
    emitted,
    plannerCommands,
    flush,
    invokeUcaInput,
    getBody: () => committedUcaBody,
    getPlannerBody: () => committedPlannerBody,
  };
}

test('dispatch-task maps Action->TaskStep, deduplicates dedupeInPlan, caps delayMs, stamps actionHash, and completes via TaskPlanner', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.after(() => t.mock.timers.reset());

  const { uca, planner, emitted, plannerCommands, flush, invokeUcaInput, getBody } =
    createIntegratedHarness({
      sitePermissions: {
        'https://example.com': { page_interaction: { granted: true, grantedAt: 1 } },
      },
    });
  t.after(() => planner.denervate());

  const privateUca = uca as unknown as {
    onUserDataResult: (sig: { value: unknown }) => void;
    onInteractionPageResult: (sig: { value: unknown }) => void;
  };

  // Duplicate save_user_data (dedupeInPlan: true), unknown_tool (filtered), navigate, page.click_at (delayMs capped + actionHash injected)
  invokeUcaInput(ToolDispatcherSignalType.DISPATCH_TASK, {
    taskId: 'task_flow_1',
    goal: 'Save criteria, navigate, and click CTA',
    stepAim: 'Click CTA after navigating',
    language: 'es',
    actionHash: 'hash_turn_1',
    actions: [
      { tool: 'save_user_data', args: { collection: 'requirements', data: { maxPrice: 300000 } } },
      { tool: 'save_user_data', args: { collection: 'requirements', data: { maxPrice: 300000 } } },
      { tool: 'unauthorized_tool', args: {} },
      { tool: 'navigate', args: { url: 'https://example.com/search' } },
      { tool: 'page.click_at', args: { x: 100, y: 200, delayMs: 25_000 } },
    ],
  });
  flush();

  assert.equal(plannerCommands.length, 1);
  assert.equal(plannerCommands[0].signal, TaskPlannerSignalType.COMMIT);
  const commitPayload = plannerCommands[0].value as {
    taskId: string;
    goal: string;
    steps: Array<{
      id: string;
      action: string;
      args: Record<string, unknown>;
      mutex: string;
      resource: string;
      mutates: boolean;
      persistOnCancel: boolean;
      delayMs?: number;
    }>;
  };
  assert.equal(commitPayload.steps.length, 3);
  assert.equal(commitPayload.steps[0].id, 'task_flow_1_step_1_save_user_data');
  assert.equal(commitPayload.steps[0].persistOnCancel, true);
  assert.equal(commitPayload.steps[0].args.actionHash, undefined);

  assert.equal(commitPayload.steps[1].id, 'task_flow_1_step_2_navigate');
  assert.equal(commitPayload.steps[1].mutex, 'navigation');

  assert.equal(commitPayload.steps[2].id, 'task_flow_1_step_3_page.click_at');
  assert.equal(commitPayload.steps[2].delayMs, TASK_PLANNER_MAX_STEP_DELAY_MS);
  assert.equal(commitPayload.steps[2].args.delayMs, undefined);
  assert.equal(commitPayload.steps[2].args.actionHash, 'hash_turn_1');

  // Batch 1 executes save_user_data (user-data) + navigate (navigation) in parallel, while page.click_at waits for resource:'page' lock
  const storageSet = emitted.filter((e) => e.signal === CommunicationSignalType.SET);
  assert.equal(storageSet.length, 1);
  const navExec = emitted.filter((e) => e.signal === NavigationSignalType.EXECUTE);
  assert.equal(navExec.length, 1);

  // Settle save_user_data
  privateUca.onUserDataResult({
    value: {
      event: TOOL_DISPATCHER_STORAGE_EVENTS.USER_DATA_RESULT,
      value: {
        callId: 'task_flow_1_step_1_save_user_data',
        ok: true,
        summary: 'Saved requirements',
        data: { saved: true },
      },
    },
  });
  flush();

  // Settle navigate -> unlocks page resource -> TaskPlanner schedules delayed page.click_at
  invokeUcaInput(NavigationSignalType.COMPLETED, {
    requestId: 'task_flow_1_step_2_navigate',
    tool: 'navigate',
    summary: 'Navigated to search',
    data: { url: 'https://example.com/search' },
  });
  flush();

  assert.equal(getBody().lastStepResult?.tool, 'navigate');
  assert.equal(getBody().lastStepResult?.isNavigationAction, true);

  // Advance capped delayMs -> page.click_at dispatches with tabId & actionHash
  t.mock.timers.tick(TASK_PLANNER_MAX_STEP_DELAY_MS);
  flush();

  const clickCalls = emitted
    .filter((e) => e.signal === CommunicationSignalType.SET)
    .map((e) => e.value as { event: string; value: { tool?: string; args?: Record<string, unknown> } })
    .filter((p) => p.event === TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_CALL);
  assert.equal(clickCalls.length, 1);
  assert.equal(clickCalls[0].value.args?.tabId, 42);
  assert.equal(clickCalls[0].value.args?.actionHash, 'hash_turn_1');

  // Settle page.click_at -> TaskPlanner emits completed -> ToolDispatcher emits TASK_COMPLETED
  privateUca.onInteractionPageResult({
    value: {
      event: TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_RESULT,
      value: {
        callId: 'task_flow_1_step_3_page.click_at',
        ok: true,
        summary: 'Clicked CTA',
        data: { clicked: true },
      },
    },
  });
  flush();

  const completedList = emitted.filter((e) => e.signal === ToolDispatcherSignalType.TASK_COMPLETED);
  assert.equal(completedList.length, 1);
  const completedPayload = completedList[0].value as ToolDispatcherTaskCompleted;
  assert.equal(completedPayload.status, 'completed');
  assert.equal(completedPayload.isPureNonVisualData, false);
  assert.equal(completedPayload.primaryDomain, 'interaction-page');
  assert.equal(completedPayload.results.length, 3);
  assert.equal(getBody().activeTaskId, null);

  // Empty actions array still commits and completes cleanly with status: 'empty'
  const emptyHarness = createIntegratedHarness();
  t.after(() => emptyHarness.planner.denervate());
  emptyHarness.invokeUcaInput(ToolDispatcherSignalType.DISPATCH_TASK, {
    taskId: 'task_empty_1',
    goal: 'Nothing authorized',
    actions: [{ tool: 'non_existent', args: {} }],
  });
  emptyHarness.flush();

  const emptyCompleted = emptyHarness.emitted.filter(
    (e) => e.signal === ToolDispatcherSignalType.TASK_COMPLETED,
  );
  assert.equal(emptyCompleted.length, 1);
  const emptyPayload = emptyCompleted[0].value as ToolDispatcherTaskCompleted;
  assert.equal(emptyPayload.taskId, 'task_empty_1');
  assert.equal(emptyPayload.status, 'empty');
  assert.equal(emptyPayload.isPureNonVisualData, false);
  assert.equal(emptyHarness.getBody().activeTaskId, null);
});

test('dispatch-task computes isPureNonVisualData=true for all-ok user-data/side-panel tasks and false on failures', (t) => {
  const { uca, planner, emitted, flush, invokeUcaInput, getBody } = createIntegratedHarness();
  t.after(() => planner.denervate());

  const privateUca = uca as unknown as {
    onUserDataResult: (sig: { value: unknown }) => void;
    onSidePanelResult: (sig: { value: unknown }) => void;
  };

  invokeUcaInput(ToolDispatcherSignalType.DISPATCH_TASK, {
    taskId: 'task_pure_1',
    goal: 'Save property and open side panel',
    actions: [
      { tool: 'save_user_data', args: { collection: 'properties' } },
      { tool: 'open_side_panel', args: {} },
    ],
  });
  flush();

  privateUca.onUserDataResult({
    value: {
      event: TOOL_DISPATCHER_STORAGE_EVENTS.USER_DATA_RESULT,
      value: {
        callId: 'task_pure_1_step_1_save_user_data',
        ok: true,
        summary: 'Saved property',
        data: { id: 'p1' },
      },
    },
  });
  flush();

  privateUca.onSidePanelResult({
    value: {
      event: TOOL_DISPATCHER_STORAGE_EVENTS.SIDE_PANEL_RESULT,
      value: {
        callId: 'task_pure_1_step_2_open_side_panel',
        ok: true,
        summary: 'Opened side panel',
        data: { opened: true },
      },
    },
  });
  flush();

  const completed = emitted.filter((e) => e.signal === ToolDispatcherSignalType.TASK_COMPLETED);
  assert.equal(completed.length, 1);
  const payload = completed[0].value as ToolDispatcherTaskCompleted;
  assert.equal(payload.status, 'completed');
  assert.equal(payload.isPureNonVisualData, true);
  assert.equal(payload.primaryDomain, 'side-panel');
  assert.equal(payload.lastStepResult?.tool, 'open_side_panel');
  assert.equal(payload.lastStepResult?.isReadAnalysis, true);
  assert.equal(getBody().activeTaskId, null);
  assert.equal(getBody().lastStepResult, null);
});

test('enqueue-tool + seal-task open-stream lifecycle inherits actionHash, deduplicates, and handles empty seal', (t) => {
  const { uca, planner, emitted, plannerCommands, flush, invokeUcaInput, getBody } =
    createIntegratedHarness({
      sitePermissions: {
        'https://example.com': { page_interaction: { granted: true, grantedAt: 1 } },
      },
    });
  t.after(() => planner.denervate());

  const privateUca = uca as unknown as {
    onUserDataResult: (sig: { value: unknown }) => void;
    onInteractionPageResult: (sig: { value: unknown }) => void;
  };

  invokeUcaInput(ToolDispatcherSignalType.ENQUEUE_TOOL, {
    taskId: 'stream_1',
    goal: 'Save and click',
    stepAim: 'Click listing',
    language: 'en',
    actionHash: 'hash_stream_1',
    tool: 'save_user_data',
    args: { collection: 'properties', id: 'p1' },
  });
  flush();

  // Duplicate dedupeInPlan step in same stream is skipped
  invokeUcaInput(ToolDispatcherSignalType.ENQUEUE_TOOL, {
    taskId: 'stream_1',
    goal: 'Save and click',
    tool: 'save_user_data',
    args: { collection: 'properties', id: 'p1' },
  });
  flush();

  // 2nd valid step omits actionHash -> inherits activeActionHash 'hash_stream_1'
  invokeUcaInput(ToolDispatcherSignalType.ENQUEUE_TOOL, {
    taskId: 'stream_1',
    goal: 'Save and click',
    tool: 'page.click_at',
    args: { x: 400, y: 300 },
  });
  flush();

  const enqueues = plannerCommands.filter((c) => c.signal === TaskPlannerSignalType.ENQUEUE);
  assert.equal(enqueues.length, 2);
  const secondStep = (enqueues[1].value as { step: { args: Record<string, unknown> } }).step;
  assert.equal(secondStep.args.actionHash, 'hash_stream_1');
  assert.equal(getBody().activeStepCounter, 2);

  // Settle both parallel steps (different mutex/resource: user-data vs interaction-page)
  privateUca.onUserDataResult({
    value: {
      event: TOOL_DISPATCHER_STORAGE_EVENTS.USER_DATA_RESULT,
      value: {
        callId: 'stream_1_step_1_save_user_data',
        ok: true,
        summary: 'Saved',
        data: {},
      },
    },
  });
  flush();

  privateUca.onInteractionPageResult({
    value: {
      event: TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_RESULT,
      value: {
        callId: 'stream_1_step_2_page.click_at',
        ok: true,
        summary: 'Clicked',
        data: { clicked: true },
      },
    },
  });
  flush();

  // Not completed until seal-task
  assert.equal(emitted.filter((e) => e.signal === ToolDispatcherSignalType.TASK_COMPLETED).length, 0);

  invokeUcaInput(ToolDispatcherSignalType.SEAL_TASK, { taskId: 'stream_1' });
  flush();

  const completed = emitted.filter((e) => e.signal === ToolDispatcherSignalType.TASK_COMPLETED);
  assert.equal(completed.length, 1);
  assert.equal((completed[0].value as ToolDispatcherTaskCompleted).status, 'completed');
  assert.equal(getBody().activeTaskId, null);

  // Empty open-stream seal completes directly with status: 'empty'
  const emptyStream = createIntegratedHarness();
  t.after(() => emptyStream.planner.denervate());
  emptyStream.invokeUcaInput(ToolDispatcherSignalType.ENQUEUE_TOOL, {
    taskId: 'stream_empty',
    goal: 'Invalid tool',
    tool: 'not_allowed_tool',
    args: {},
  });
  emptyStream.flush();
  assert.equal(emptyStream.getBody().activeStepCounter, 0);

  emptyStream.invokeUcaInput(ToolDispatcherSignalType.SEAL_TASK, { taskId: 'stream_empty' });
  emptyStream.flush();
  const emptyCompleted = emptyStream.emitted.filter(
    (e) => e.signal === ToolDispatcherSignalType.TASK_COMPLETED,
  );
  assert.equal(emptyCompleted.length, 1);
  assert.equal((emptyCompleted[0].value as ToolDispatcherTaskCompleted).status, 'empty');
});

test('dispatch-task enforces TOOL_DISPATCHER_MAX_FLOW_STEPS cap cleanly', (t) => {
  const { planner, plannerCommands, flush, invokeUcaInput } = createIntegratedHarness();
  t.after(() => planner.denervate());

  const actions = Array.from({ length: 16 }, (_, index) => ({
    tool: 'page.click_at',
    args: { x: index * 10, y: 100 },
  }));

  invokeUcaInput(ToolDispatcherSignalType.DISPATCH_TASK, {
    taskId: 'task_cap_1',
    goal: 'Many clicks',
    actions,
  });
  flush();

  const commit = plannerCommands.find((c) => c.signal === TaskPlannerSignalType.COMMIT);
  assert.ok(commit);
  assert.equal(
    (commit.value as { steps: unknown[] }).steps.length,
    TOOL_DISPATCHER_MAX_FLOW_STEPS,
  );
});

test('confirmation flow supports voice approval and PiP rejection with zero duplicate CONFIRMATION_RESOLVED or CLEAR', (t) => {
  // 1. Voice approval flow (es)
  const voiceHarness = createIntegratedHarness();
  t.after(() => voiceHarness.planner.denervate());
  const voicePrivate = voiceHarness.uca as unknown as {
    onUserDataResult: (sig: { value: unknown }) => void;
  };

  voiceHarness.invokeUcaInput(ToolDispatcherSignalType.DISPATCH_TASK, {
    taskId: 'task_conf_voice',
    goal: 'Eliminar la vivienda guardada en favoritos',
    stepAim: 'Eliminar propiedad guardada',
    language: 'es',
    actions: [{ tool: 'delete_user_data', args: { collection: 'properties', id: 'prop_1' } }],
  });
  voiceHarness.flush();

  const confReqEvents = voiceHarness.emitted.filter(
    (e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_REQUIRED,
  );
  assert.equal(confReqEvents.length, 1);
  const confReq = confReqEvents[0].value as ToolDispatcherConfirmationRequired;
  assert.equal(confReq.taskId, 'task_conf_voice');
  assert.equal(confReq.voiceCommand, 'Confirmo Eliminar propiedad guardada');
  assert.ok(voiceHarness.getBody().activeConfirmation);

  // Communication SET happened before CONFIRMATION_REQUIRED
  const setIndex = voiceHarness.emitted.findIndex((e) => e.signal === CommunicationSignalType.SET);
  const reqIndex = voiceHarness.emitted.findIndex(
    (e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_REQUIRED,
  );
  assert.ok(setIndex >= 0 && reqIndex > setIndex);

  voiceHarness.emitted.length = 0;
  voiceHarness.invokeUcaInput(ToolDispatcherSignalType.CONFIRMATION_DECISION, {
    taskId: 'task_conf_voice',
    confirmationId: confReq.confirmationId,
    approved: true,
    source: 'voice',
  });
  voiceHarness.flush();

  const resolvedEvents = voiceHarness.emitted.filter(
    (e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_RESOLVED,
  );
  assert.equal(resolvedEvents.length, 1);
  assert.equal((resolvedEvents[0].value as ToolDispatcherConfirmationResolved).status, 'approved');
  assert.equal(voiceHarness.getBody().activeConfirmation, null);

  // Exactly 1 CLEAR and 1 user-data.call dispatched after approval
  const setPayloads = voiceHarness.emitted
    .filter((e) => e.signal === CommunicationSignalType.SET)
    .map((e) => e.value as { event: string; value: Record<string, unknown> });
  const clears = setPayloads.filter(
    (p) => p.event === TOOL_DISPATCHER_STORAGE_EVENTS.CONFIRMATION_REQUIRED && p.value.cleared === true,
  );
  const calls = setPayloads.filter((p) => p.event === TOOL_DISPATCHER_STORAGE_EVENTS.USER_DATA_CALL);
  assert.equal(clears.length, 1);
  assert.equal(calls.length, 1);
  assert.equal((calls[0].value.args as { confirmed?: boolean }).confirmed, true);

  voicePrivate.onUserDataResult({
    value: {
      event: TOOL_DISPATCHER_STORAGE_EVENTS.USER_DATA_RESULT,
      value: {
        callId: 'task_conf_voice_step_1_delete_user_data',
        ok: true,
        summary: 'Deleted',
        data: { deleted: true },
      },
    },
  });
  voiceHarness.flush();
  assert.equal(
    voiceHarness.emitted.filter((e) => e.signal === ToolDispatcherSignalType.TASK_COMPLETED).length,
    1,
  );

  // 2. PiP rejection flow (en, deduplicated voice prefix)
  const pipHarness = createIntegratedHarness();
  t.after(() => pipHarness.planner.denervate());
  const pipPrivate = pipHarness.uca as unknown as {
    onConfirmationResponse: (sig: { value: unknown }) => void;
  };

  pipHarness.invokeUcaInput(ToolDispatcherSignalType.DISPATCH_TASK, {
    taskId: 'task_conf_pip',
    goal: 'Submit contact form',
    stepAim: 'Confirm form submission',
    language: 'en',
    actions: [
      {
        tool: 'page.fill_at',
        args: { x: 120, y: 240, value: 'hello', submit: true },
      },
    ],
  });
  pipHarness.flush();

  const pipReq = pipHarness.emitted.find(
    (e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_REQUIRED,
  )?.value as ToolDispatcherConfirmationRequired;
  assert.ok(pipReq);
  assert.equal(pipReq.voiceCommand, 'Confirm form submission');

  pipHarness.emitted.length = 0;
  pipPrivate.onConfirmationResponse({
    value: {
      event: TOOL_DISPATCHER_STORAGE_EVENTS.CONFIRMATION_RESPONSE,
      value: {
        taskId: 'task_conf_pip',
        confirmationId: pipReq.confirmationId,
        approved: false,
        reason: 'user_rejected',
      },
    },
  });
  pipHarness.flush();

  // Zero duplicate CONFIRMATION_RESOLVED or CLEAR when TaskPlanner.CANCELLED follows REJECT
  const pipResolved = pipHarness.emitted.filter(
    (e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_RESOLVED,
  );
  assert.equal(pipResolved.length, 1);
  assert.equal((pipResolved[0].value as ToolDispatcherConfirmationResolved).status, 'rejected');

  const pipClears = pipHarness.emitted
    .filter((e) => e.signal === CommunicationSignalType.SET)
    .map((e) => e.value as { event: string; value: Record<string, unknown> })
    .filter(
      (p) => p.event === TOOL_DISPATCHER_STORAGE_EVENTS.CONFIRMATION_REQUIRED && p.value.cleared === true,
    );
  assert.equal(pipClears.length, 1);

  const pipCancelled = pipHarness.emitted.filter(
    (e) => e.signal === ToolDispatcherSignalType.TASK_CANCELLED,
  );
  assert.equal(pipCancelled.length, 1);
  assert.equal(pipHarness.getBody().activeTaskId, null);
  assert.equal(pipHarness.getBody().activeConfirmation, null);
});

test('confirmation timeout (60 s) and cancel during confirmation emit single CONFIRMATION_RESOLVED and CLEAR', (t) => {
  // 1. 60 s timeout via TaskPlanner real timer
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.after(() => t.mock.timers.reset());

  const timeoutHarness = createIntegratedHarness();
  t.after(() => timeoutHarness.planner.denervate());

  timeoutHarness.invokeUcaInput(ToolDispatcherSignalType.DISPATCH_TASK, {
    taskId: 'task_timeout_1',
    goal: 'Delete item',
    language: 'fr',
    actions: [{ tool: 'delete_user_data', args: { collection: 'properties', id: 'p2' } }],
  });
  timeoutHarness.flush();

  const req = timeoutHarness.emitted.find(
    (e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_REQUIRED,
  )?.value as ToolDispatcherConfirmationRequired;
  assert.ok(req);
  assert.ok(req.voiceCommand.startsWith('Je confirme '));

  timeoutHarness.emitted.length = 0;
  t.mock.timers.tick(60_000);
  timeoutHarness.flush();

  const expiredEvents = timeoutHarness.emitted.filter(
    (e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_RESOLVED,
  );
  assert.equal(expiredEvents.length, 1);
  assert.equal((expiredEvents[0].value as ToolDispatcherConfirmationResolved).status, 'expired');
  assert.equal((expiredEvents[0].value as ToolDispatcherConfirmationResolved).reason, 'confirmation_timeout');

  const timeoutClears = timeoutHarness.emitted
    .filter((e) => e.signal === CommunicationSignalType.SET)
    .map((e) => e.value as { event: string; value: Record<string, unknown> })
    .filter(
      (p) => p.event === TOOL_DISPATCHER_STORAGE_EVENTS.CONFIRMATION_REQUIRED && p.value.cleared === true,
    );
  assert.equal(timeoutClears.length, 1);
  assert.equal(
    timeoutHarness.emitted.filter((e) => e.signal === ToolDispatcherSignalType.TASK_CANCELLED).length,
    1,
  );
  assert.equal(timeoutHarness.getBody().activeTaskId, null);
  assert.equal(timeoutHarness.getBody().activeConfirmation, null);

  // 2. Cancel during confirmation
  const cancelHarness = createIntegratedHarness();
  t.after(() => cancelHarness.planner.denervate());

  cancelHarness.invokeUcaInput(ToolDispatcherSignalType.DISPATCH_TASK, {
    taskId: 'task_cancel_conf',
    goal: 'Delete item',
    actions: [{ tool: 'delete_user_data', args: { collection: 'properties', id: 'p3' } }],
  });
  cancelHarness.flush();
  assert.ok(cancelHarness.getBody().activeConfirmation);

  // Mismatched confirmationId or taskId is ignored without resolving activeConfirmation
  cancelHarness.emitted.length = 0;
  cancelHarness.invokeUcaInput(ToolDispatcherSignalType.CONFIRMATION_DECISION, {
    taskId: 'wrong_task',
    confirmationId: 'wrong_conf',
    approved: true,
    source: 'voice',
  });
  cancelHarness.flush();
  assert.ok(cancelHarness.getBody().activeConfirmation);
  assert.equal(cancelHarness.emitted.length, 0);

  cancelHarness.emitted.length = 0;
  cancelHarness.invokeUcaInput(ToolDispatcherSignalType.CANCEL, {
    reason: 'mute',
    keepPersistent: false,
  });
  cancelHarness.flush();

  const cancelResolved = cancelHarness.emitted.filter(
    (e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_RESOLVED,
  );
  assert.equal(cancelResolved.length, 1);
  assert.equal((cancelResolved[0].value as ToolDispatcherConfirmationResolved).status, 'cancelled');

  const cancelClears = cancelHarness.emitted
    .filter((e) => e.signal === CommunicationSignalType.SET)
    .map((e) => e.value as { event: string; value: Record<string, unknown> })
    .filter(
      (p) => p.event === TOOL_DISPATCHER_STORAGE_EVENTS.CONFIRMATION_REQUIRED && p.value.cleared === true,
    );
  assert.equal(cancelClears.length, 1);

  const cancelTasks = cancelHarness.emitted.filter(
    (e) => e.signal === ToolDispatcherSignalType.TASK_CANCELLED,
  );
  assert.equal(cancelTasks.length, 1);
  assert.equal((cancelTasks[0].value as ToolDispatcherTaskCancelled).retainedStepsCount, 0);
  assert.equal(cancelHarness.getBody().activeTaskId, null);
  assert.equal(cancelHarness.getBody().activeConfirmation, null);
});

test('keepPersistent cancel preserves activeStorageCall (and activeTaskId when steps retained), and navigation.cancelled recovers capture-visible', (t) => {
  const { uca, planner, emitted, flush, invokeUcaInput, getBody } = createIntegratedHarness();
  t.after(() => planner.denervate());
  const privateUca = uca as unknown as {
    onUserDataResult: (sig: { value: unknown }) => void;
  };

  // Two queued persistOnCancel steps (same user-data mutex): step 1 is in-flight, step 2 is retained in TaskPlanner
  invokeUcaInput(ToolDispatcherSignalType.DISPATCH_TASK, {
    taskId: 'turn_save_1',
    goal: 'Save two properties',
    actions: [
      { tool: 'save_user_data', args: { collection: 'properties', id: 'p1' } },
      { tool: 'save_user_data', args: { collection: 'properties', id: 'p2' } },
    ],
  });
  flush();

  emitted.length = 0;
  invokeUcaInput(ToolDispatcherSignalType.CANCEL, { reason: 'barge-in', keepPersistent: true });
  flush();

  assert.equal(getBody().activeTaskId, 'turn_save_1');
  assert.ok(getBody().activeStorageCall);
  const cancelledEvent = emitted.find(
    (e) => e.signal === ToolDispatcherSignalType.TASK_CANCELLED,
  )?.value as ToolDispatcherTaskCancelled | undefined;
  assert.ok(cancelledEvent);
  assert.equal(cancelledEvent.retainedStepsCount, 1);

  // Missing callId must NOT settle activeStorageCall
  privateUca.onUserDataResult({
    value: {
      event: TOOL_DISPATCHER_STORAGE_EVENTS.USER_DATA_RESULT,
      value: { ok: true, summary: 'No callId' },
    },
  });
  flush();
  assert.ok(getBody().activeStorageCall);

  // Settle step 1 -> TaskPlanner dispatches retained step 2
  privateUca.onUserDataResult({
    value: {
      event: TOOL_DISPATCHER_STORAGE_EVENTS.USER_DATA_RESULT,
      value: { callId: 'turn_save_1_step_1_save_user_data', ok: true, summary: 'Saved 1' },
    },
  });
  flush();
  assert.equal(getBody().activeStorageCall?.stepId, 'turn_save_1_step_2_save_user_data');

  // Settle step 2 -> TASK_COMPLETED emitted with preserved taskId
  privateUca.onUserDataResult({
    value: {
      event: TOOL_DISPATCHER_STORAGE_EVENTS.USER_DATA_RESULT,
      value: { callId: 'turn_save_1_step_2_save_user_data', ok: true, summary: 'Saved 2' },
    },
  });
  flush();
  const completed = emitted.find((e) => e.signal === ToolDispatcherSignalType.TASK_COMPLETED);
  assert.ok(completed);
  assert.equal((completed.value as ToolDispatcherTaskCompleted).taskId, 'turn_save_1');
  assert.equal((completed.value as ToolDispatcherTaskCompleted).isPureNonVisualData, true);

  // Visual capture recovery on navigation.cancelled
  emitted.length = 0;
  invokeUcaInput(ToolDispatcherSignalType.CAPTURE_VISIBLE, { callId: 'cap_cancel_1' });
  flush();
  invokeUcaInput(NavigationSignalType.CANCELLED, { reason: 'tab closed' });
  flush();
  const capFailed = emitted.find(
    (e) => e.signal === ToolDispatcherSignalType.VISUAL_CAPTURE_FAILED,
  );
  assert.ok(capFailed);
  assert.equal((capFailed.value as { callId: string }).callId, 'cap_cancel_1');
  assert.equal(getBody().activeVisualCaptureCallId, null);
});

test('capture_visible isolates requestId between capture-visible and task step, and never replays settled page.click_at', (t) => {
  const { uca, planner, emitted, flush, invokeUcaInput, getBody } = createIntegratedHarness({
    sitePermissions: {
      'https://example.com': { page_interaction: { granted: true, grantedAt: 1 } },
    },
  });
  t.after(() => planner.denervate());
  const privateUca = uca as unknown as {
    onInteractionPageResult: (sig: { value: unknown }) => void;
  };

  // 1. Isolation between dispatch-task capture_visible and explicit capture-visible
  invokeUcaInput(ToolDispatcherSignalType.DISPATCH_TASK, {
    taskId: 'turn_cap',
    goal: 'Capture viewport',
    actions: [{ tool: 'capture_visible', args: {} }],
  });
  flush();

  invokeUcaInput(ToolDispatcherSignalType.CAPTURE_VISIBLE, { callId: 'vis_cap' });
  flush();

  // Missing requestId is ignored
  invokeUcaInput(NavigationSignalType.COMPLETED, {
    tool: 'capture_visible',
    summary: 'Ignored',
    data: { imageDataUrl: 'data:image/jpeg;base64,abc' },
  });
  flush();
  assert.equal(emitted.filter((e) => e.signal === ToolDispatcherSignalType.VISUAL_CAPTURED).length, 0);
  assert.equal(emitted.filter((e) => e.signal === ToolDispatcherSignalType.TASK_COMPLETED).length, 0);

  // Task step completes without clearing activeVisualCaptureCallId
  invokeUcaInput(NavigationSignalType.COMPLETED, {
    requestId: 'turn_cap_step_1_capture_visible',
    tool: 'capture_visible',
    summary: 'Task capture ok',
    data: { imageDataUrl: 'data:image/jpeg;base64,abc' },
  });
  flush();
  assert.equal(emitted.filter((e) => e.signal === ToolDispatcherSignalType.TASK_COMPLETED).length, 1);
  assert.equal(getBody().activeVisualCaptureCallId, 'vis_cap');

  // Visual capture completes as VISUAL_CAPTURED
  invokeUcaInput(NavigationSignalType.COMPLETED, {
    requestId: 'vis_cap',
    tool: 'capture_visible',
    summary: 'Visual capture ok',
    data: { imageDataUrl: 'data:image/jpeg;base64,xyz' },
  });
  flush();
  assert.equal(emitted.filter((e) => e.signal === ToolDispatcherSignalType.VISUAL_CAPTURED).length, 1);
  assert.equal(getBody().activeVisualCaptureCallId, null);

  // 2. Race regression: settled page.click_at never replays on subsequent capture-visible
  emitted.length = 0;
  invokeUcaInput(ToolDispatcherSignalType.DISPATCH_TASK, {
    taskId: 'turn_click_1',
    goal: 'Click button',
    actions: [{ tool: 'page.click_at', args: { x: 250, y: 300 } }],
  });
  flush();

  privateUca.onInteractionPageResult({
    value: {
      event: TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_RESULT,
      value: {
        callId: 'turn_click_1_step_1_page.click_at',
        action: 'page.click_at',
        ok: true,
        summary: 'Clicked target',
        data: { clicked: true },
      },
    },
  });
  flush();

  assert.equal(getBody().pendingStorageDispatch, null);
  assert.equal(emitted.filter((e) => e.signal === ToolDispatcherSignalType.TASK_COMPLETED).length, 1);

  emitted.length = 0;
  invokeUcaInput(ToolDispatcherSignalType.CAPTURE_VISIBLE, { callId: 'cap_race_1' });
  flush();

  const replayedPageCalls = emitted
    .filter((item) => item.signal === CommunicationSignalType.SET)
    .map((item) => item.value as { event?: string })
    .filter((env) => env.event === TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_CALL);
  assert.equal(replayedPageCalls.length, 0);
  assert.equal(emitted.filter((item) => item.signal === NavigationSignalType.EXECUTE).length, 1);
});

test('forwards interaction.page.event and user-data.event using activeActionHash || activeTaskId || eventId', (t) => {
  const { uca, planner, emitted, flush } = createIntegratedHarness({
    activeTaskId: 'turn_ud_1',
    activeActionHash: 'hash_ud_override',
  });
  t.after(() => planner.denervate());
  const privateUca = uca as unknown as {
    onInteractionPageEvent: (sig: { value: unknown }) => void;
    onUserDataEvent: (sig: { value: unknown }) => void;
  };
  const now = Date.now();

  privateUca.onInteractionPageEvent({
    value: {
      event: TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_EVENT,
      value: {
        eventId: 'evt_1',
        eventType: 'click',
        actionHash: 'usr_123',
        origin: 'user',
        tabId: 42,
        url: 'https://example.com',
        title: 'Example',
        viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
        target: {
          eid: 'eid_1',
          tag: 'button',
          elementType: 'button',
          rect: { x: 400, y: 250, left: 450, top: 180, width: 100, height: 36 },
        },
        timestamp: now,
      },
    },
  });
  flush();
  assert.equal(emitted.filter((e) => e.signal === ToolDispatcherSignalType.PAGE_EVENT).length, 1);
  assert.equal(emitted.filter((e) => e.signal === CommunicationSignalType.SET).length, 0);

  emitted.length = 0;
  privateUca.onUserDataEvent({
    value: {
      event: TOOL_DISPATCHER_STORAGE_EVENTS.USER_DATA_EVENT,
      value: {
        eventId: 'ud_evt_1',
        collection: 'properties',
        action: 'saved',
        origin: 'assisted',
        summary: 'Saved property prop_1',
        timestamp: now + 1,
      },
    },
  });
  flush();

  const assistedEvents = emitted.filter((e) => e.signal === ToolDispatcherSignalType.PAGE_EVENT);
  assert.equal(assistedEvents.length, 1);
  const parsedAssisted = pageEventSchema.parse(assistedEvents[0].value);
  assert.equal(parsedAssisted.actionHash, 'hash_ud_override');
  assert.equal(parsedAssisted.eventType, 'storage');

  // External user mutation ignores concurrent activeActionHash/activeTaskId and uses eventId & tabId=0
  const userHarness = createIntegratedHarness({
    activeTaskId: 'turn_unrelated',
    activeActionHash: 'hash_unrelated',
    navigationSession: null,
  });
  t.after(() => userHarness.planner.denervate());
  const userPrivate = userHarness.uca as unknown as {
    onUserDataEvent: (sig: { value: unknown }) => void;
  };
  userPrivate.onUserDataEvent({
    value: {
      event: TOOL_DISPATCHER_STORAGE_EVENTS.USER_DATA_EVENT,
      value: {
        eventId: 'ud_evt_2',
        collection: 'requirements',
        action: 'changed',
        origin: 'user',
        summary: 'Requirements updated externally',
        timestamp: now + 10,
      },
    },
  });
  userHarness.flush();

  const userEvents = userHarness.emitted.filter(
    (e) => e.signal === ToolDispatcherSignalType.PAGE_EVENT,
  );
  assert.equal(userEvents.length, 1);
  const parsedUser = pageEventSchema.parse(userEvents[0].value);
  assert.equal(parsedUser.actionHash, 'ud_evt_2');
  assert.equal(parsedUser.tabId, 0);
});

test('parallel storage batch preserves activeNavigationStep and validates body schema', (t) => {
  const { planner, emitted, flush, invokeUcaInput, getBody } = createIntegratedHarness();
  t.after(() => planner.denervate());

  invokeUcaInput(ToolDispatcherSignalType.ENQUEUE_TOOL, {
    taskId: 'stream_parallel',
    goal: 'Navigate while saving',
    tool: 'navigate',
    args: { url: 'https://example.com/list' },
  });
  flush();
  assert.equal(getBody().activeNavigationStep?.tool, 'navigate');

  // Stream a non-conflicting user-data step while navigation is in-flight
  invokeUcaInput(ToolDispatcherSignalType.ENQUEUE_TOOL, {
    taskId: 'stream_parallel',
    goal: 'Navigate while saving',
    tool: 'save_user_data',
    args: { collection: 'properties' },
  });
  flush();

  // activeNavigationStep preserved while save_user_data dispatched over Communication
  assert.equal(getBody().activeNavigationStep?.tool, 'navigate');
  assert.equal(getBody().activeStorageCall?.tool, 'save_user_data');
  assert.equal(emitted.filter((e) => e.signal === CommunicationSignalType.SET).length, 1);
  assert.equal(toolDispatcherBodySchema.safeParse(getBody()).success, true);
});

test('failed storage step sets lastStepResult.isReadAnalysis=true, isPureNonVisualData=false, and status=failed', (t) => {
  const { uca, planner, emitted, flush, invokeUcaInput, getBody } = createIntegratedHarness();
  t.after(() => planner.denervate());
  const privateUca = uca as unknown as {
    onUserDataError: (sig: { value: unknown }) => void;
  };

  invokeUcaInput(ToolDispatcherSignalType.DISPATCH_TASK, {
    taskId: 'task_fail_1',
    goal: 'Save user data',
    actions: [{ tool: 'save_user_data', args: { collection: 'properties' } }],
  });
  flush();

  privateUca.onUserDataError({
    value: {
      event: TOOL_DISPATCHER_STORAGE_EVENTS.USER_DATA_ERROR,
      value: {
        callId: 'task_fail_1_step_1_save_user_data',
        error: 'Storage quota exceeded',
      },
    },
  });
  flush();

  const completed = emitted.find(
    (e) => e.signal === ToolDispatcherSignalType.TASK_COMPLETED,
  )?.value as ToolDispatcherTaskCompleted | undefined;
  assert.ok(completed);
  assert.equal(completed.status, 'failed');
  assert.equal(completed.isPureNonVisualData, false);
  assert.equal(completed.primaryDomain, 'user-data');
  assert.equal(completed.lastStepResult?.isReadAnalysis, true);
  assert.equal(completed.lastStepResult?.summary, 'Storage quota exceeded');
  assert.equal(getBody().activeTaskId, null);
});

test('handleCommunicationChanged routes communication.changed events automatically via @onStorageChanged + dispatchStorageChanged', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.after(() => t.mock.timers.reset());

  const { planner, emitted, flush, invokeUcaInput, getBody } = createIntegratedHarness();
  t.after(() => planner.denervate());

  // 1) *.tools (user-data.tools) routed through handleCommunicationChanged -> onUserDataToolsChanged
  invokeUcaInput(CommunicationSignalType.CHANGED, {
    event: TOOL_DISPATCHER_STORAGE_EVENTS.USER_DATA_TOOLS,
    key: `signal::${TOOL_DISPATCHER_STORAGE_EVENTS.USER_DATA_TOOLS}`,
    value: {
      domain: 'user-data',
      executor: 'communication',
      resource: 'user-data',
      tools: [
        DEFAULT_TEST_TOOLS.save_user_data,
        DEFAULT_TEST_TOOLS.delete_user_data,
        {
          name: 'custom_user_data_tool',
          description: 'Custom dynamically discovered user-data tool',
          inputSchema: {},
          readOnly: false,
        },
      ],
    },
  });
  flush();

  const toolsUpdated = emitted.find(
    (e) => e.signal === ToolDispatcherSignalType.TOOLS_UPDATED,
  );
  assert.ok(toolsUpdated);
  assert.ok(getBody().toolsByName.custom_user_data_tool);

  // 2) *.result (user-data.result) routed through handleCommunicationChanged -> onUserDataResult
  emitted.length = 0;
  invokeUcaInput(ToolDispatcherSignalType.DISPATCH_TASK, {
    taskId: 'task_auto_route_1',
    goal: 'Save user data via auto-dispatch',
    actions: [{ tool: 'save_user_data', args: { collection: 'requirements' } }],
  });
  flush();

  invokeUcaInput(CommunicationSignalType.CHANGED, {
    event: TOOL_DISPATCHER_STORAGE_EVENTS.USER_DATA_RESULT,
    key: `signal::${TOOL_DISPATCHER_STORAGE_EVENTS.USER_DATA_RESULT}`,
    value: {
      callId: 'task_auto_route_1_step_1_save_user_data',
      ok: true,
      summary: 'Saved via auto-dispatch',
      data: { saved: true },
    },
  });
  flush();

  const completed = emitted.find(
    (e) => e.signal === ToolDispatcherSignalType.TASK_COMPLETED,
  )?.value as ToolDispatcherTaskCompleted | undefined;
  assert.ok(completed);
  assert.equal(completed.status, 'completed');
  assert.equal(completed.lastStepResult?.summary, 'Saved via auto-dispatch');

  // 3) interaction.page.event routed through handleCommunicationChanged -> onInteractionPageEvent
  emitted.length = 0;
  invokeUcaInput(CommunicationSignalType.CHANGED, {
    event: TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_EVENT,
    key: `signal::${TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_EVENT}`,
    value: {
      eventId: 'evt_auto_1',
      eventType: 'click',
      actionHash: 'usr_auto_1',
      origin: 'user',
      tabId: 42,
      url: 'https://example.com',
      title: 'Example',
      viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
      target: {
        eid: 'eid_auto_1',
        tag: 'button',
        elementType: 'button',
        rect: { x: 200, y: 120, left: 150, top: 100, width: 100, height: 40 },
      },
      timestamp: Date.now(),
    },
  });
  flush();

  assert.equal(
    emitted.filter((e) => e.signal === ToolDispatcherSignalType.PAGE_EVENT).length,
    1,
  );

  // 4) brain.confirmation-response routed through handleCommunicationChanged -> onConfirmationResponse
  emitted.length = 0;
  invokeUcaInput(ToolDispatcherSignalType.DISPATCH_TASK, {
    taskId: 'task_auto_confirm_1',
    goal: 'Delete user data with PiP confirmation',
    actions: [{ tool: 'delete_user_data', args: { collection: 'properties', id: 'p1' } }],
  });
  flush();

  const confirmationReq = emitted.find(
    (e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_REQUIRED,
  )?.value as ToolDispatcherConfirmationRequired | undefined;
  assert.ok(confirmationReq);

  emitted.length = 0;
  invokeUcaInput(CommunicationSignalType.CHANGED, {
    event: TOOL_DISPATCHER_STORAGE_EVENTS.CONFIRMATION_RESPONSE,
    key: `signal::${TOOL_DISPATCHER_STORAGE_EVENTS.CONFIRMATION_RESPONSE}`,
    value: {
      taskId: 'task_auto_confirm_1',
      confirmationId: confirmationReq.confirmationId,
      approved: true,
    },
  });
  flush();

  const resolved = emitted.find(
    (e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_RESOLVED,
  )?.value as ToolDispatcherConfirmationResolved | undefined;
  assert.ok(resolved);
  assert.equal(resolved.status, 'approved');
  assert.equal(resolved.confirmationId, confirmationReq.confirmationId);
});

test('keepPersistent cancel with retainedSteps=[] prevents cross-task RECORD_RESULT and lastStepResult corruption when task_2 starts before task_1 settles', (t) => {
  const { uca, planner, emitted, plannerCommands, flush, invokeUcaInput, getBody } =
    createIntegratedHarness({
      sitePermissions: {
        'https://example.com': { page_interaction: { granted: true, grantedAt: 1 } },
      },
    });
  t.after(() => planner.denervate());
  const privateUca = uca as unknown as {
    onUserDataResult: (sig: { value: unknown }) => void;
    onInteractionPageResult: (sig: { value: unknown }) => void;
  };

  // 1) Start task_1 with single persistOnCancel write (in-flight, pendingSteps = [])
  invokeUcaInput(ToolDispatcherSignalType.DISPATCH_TASK, {
    taskId: 'task_1',
    goal: 'Persist property from task 1',
    actions: [{ tool: 'save_user_data', args: { collection: 'properties', id: 'prop_1' } }],
  });
  flush();
  assert.equal(getBody().activeStorageCall?.taskId, 'task_1');
  assert.equal(getBody().activeStorageCall?.callId, 'task_1_step_1_save_user_data');

  // 2) Cancel with keepPersistent=true -> TaskPlanner has retainedSteps=[] so activeTaskId resets to null, while activeStorageCall stays preserved
  invokeUcaInput(ToolDispatcherSignalType.CANCEL, { reason: 'barge-in', keepPersistent: true });
  flush();
  assert.equal(getBody().activeTaskId, null);
  assert.equal(getBody().activeStorageCall?.taskId, 'task_1');

  // 3) Start task_2 before task_1's persistent write settles -> task_2 call queues onto pendingStorageQueue behind task_1's activeStorageCall
  emitted.length = 0;
  plannerCommands.length = 0;
  invokeUcaInput(ToolDispatcherSignalType.DISPATCH_TASK, {
    taskId: 'task_2',
    goal: 'Click target in task 2',
    actions: [{ tool: 'page.click_at', args: { x: 180, y: 260 } }],
  });
  flush();

  assert.equal(getBody().activeTaskId, 'task_2');
  assert.equal(getBody().activeStorageCall?.taskId, 'task_1');
  assert.equal(getBody().pendingStorageQueue.length, 1);
  assert.equal(getBody().pendingStorageQueue[0].taskId, 'task_2');
  assert.equal(getBody().pendingStorageQueue[0].callId, 'task_2_step_1_page.click_at');

  // 4) task_1 persistent write settles: MUST NOT emit RECORD_RESULT for task_2 or touch task_2's lastStepResult, and MUST promote task_2's nextCall
  plannerCommands.length = 0;
  emitted.length = 0;
  privateUca.onUserDataResult({
    value: {
      event: TOOL_DISPATCHER_STORAGE_EVENTS.USER_DATA_RESULT,
      value: {
        callId: 'task_1_step_1_save_user_data',
        ok: true,
        summary: 'Task 1 saved late',
        data: { saved: true },
      },
    },
  });
  flush();

  assert.equal(
    plannerCommands.filter((c) => c.signal === TaskPlannerSignalType.RECORD_RESULT).length,
    0,
  );
  assert.equal(getBody().lastStepResult, null);
  assert.equal(getBody().activeTaskId, 'task_2');
  assert.equal(getBody().activeStorageCall?.taskId, 'task_2');
  assert.equal(getBody().activeStorageCall?.callId, 'task_2_step_1_page.click_at');
  assert.equal(getBody().pendingStorageQueue.length, 0);

  const promotedPageCalls = emitted
    .filter((e) => e.signal === CommunicationSignalType.SET)
    .map((e) => e.value as { event: string; value: { callId?: string; tool?: string } })
    .filter((p) => p.event === TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_CALL);
  assert.equal(promotedPageCalls.length, 1);
  assert.equal(promotedPageCalls[0].value.callId, 'task_2_step_1_page.click_at');

  // 5) task_2 step settles normally and emits RECORD_RESULT + TASK_COMPLETED for task_2
  privateUca.onInteractionPageResult({
    value: {
      event: TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_RESULT,
      value: {
        callId: 'task_2_step_1_page.click_at',
        ok: true,
        summary: 'Task 2 clicked',
        data: { clicked: true },
      },
    },
  });
  flush();

  const recordCommands = plannerCommands.filter(
    (c) => c.signal === TaskPlannerSignalType.RECORD_RESULT,
  );
  assert.equal(recordCommands.length, 1);
  assert.equal((recordCommands[0].value as { taskId: string }).taskId, 'task_2');

  const completed = emitted.find(
    (e) => e.signal === ToolDispatcherSignalType.TASK_COMPLETED,
  )?.value as ToolDispatcherTaskCompleted | undefined;
  assert.ok(completed);
  assert.equal(completed.taskId, 'task_2');
  assert.equal(completed.status, 'completed');
  assert.equal(completed.lastStepResult?.tool, 'page.click_at');
  assert.equal(getBody().activeTaskId, null);
  assert.equal(getBody().activeStorageCall, null);
  assert.equal(toolDispatcherBodySchema.safeParse(getBody()).success, true);
});

test('SERP site-access confirmation gate captures brand-agnostic search origin and gates dispatch-task & enqueue-tool site access', (t) => {
  const { uca, planner, emitted, flush, invokeUcaInput, getBody } = createIntegratedHarness();
  t.after(() => planner.denervate());
  const privateUca = uca as unknown as {
    onInteractionPageResult: (sig: { value: unknown }) => void;
  };

  // 1) Execute a search step -> awaits capture -> captures search origin on page-changed
  invokeUcaInput(ToolDispatcherSignalType.DISPATCH_TASK, {
    taskId: 'task_serp_search',
    goal: 'Search homes in Portugalete',
    actions: [{ tool: 'search', args: { query: 'pisos en portugalete' } }],
  });
  flush();
  assert.equal(getBody().awaitingSearchOriginCapture, true);

  // Stale pre-search navigation.completed (same previous URL) MUST NOT capture example.com
  invokeUcaInput(NavigationSignalType.COMPLETED, {
    requestId: 'task_serp_search_step_1_search',
    tool: 'search',
    summary: 'Search started',
    data: { query: 'pisos en portugalete' },
    session: {
      currentWindowId: 1,
      currentTabId: 42,
      currentUrl: 'https://example.com',
      currentTitle: 'Example',
      history: [],
      updatedAt: 2,
    },
  });
  flush();
  assert.equal(getBody().awaitingSearchOriginCapture, true);
  assert.equal(getBody().knownSearchEngineOrigins, undefined);

  // New SERP URL arrives via navigation.page-changed -> captures https://search.example
  const serpUrl = 'https://search.example/results?q=portugalete';
  const serpSession = {
    currentWindowId: 1,
    currentTabId: 42,
    currentUrl: serpUrl,
    currentTitle: 'Results for portugalete',
    history: [serpUrl],
    updatedAt: 3,
  };
  invokeUcaInput(NavigationSignalType.PAGE_CHANGED, {
    url: serpUrl,
    title: 'Results for portugalete',
    source: 'assisted',
    session: serpSession,
  });
  flush();
  assert.equal(getBody().awaitingSearchOriginCapture, false);
  assert.deepEqual(getBody().knownSearchEngineOrigins, ['https://search.example']);
  assert.equal(getBody().navigationSession?.currentUrl, serpUrl);

  // 2) dispatch-task page.click_at on SERP requires confirmation, approval executes it
  emitted.length = 0;
  invokeUcaInput(ToolDispatcherSignalType.DISPATCH_TASK, {
    taskId: 'task_serp_click',
    goal: 'Open first search result',
    stepAim: 'Open Portal A listing',
    language: 'es',
    actions: [{ tool: 'page.click_at', args: { x: 240, y: 310 } }],
  });
  flush();

  const clickConf = emitted.find(
    (e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_REQUIRED,
  )?.value as ToolDispatcherConfirmationRequired | undefined;
  assert.ok(clickConf);
  assert.equal(clickConf.taskId, 'task_serp_click');
  assert.equal(
    emitted
      .filter((e) => e.signal === CommunicationSignalType.SET)
      .map((e) => e.value as { event: string })
      .filter((p) => p.event === TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_CALL).length,
    0,
  );
  assert.equal(
    emitted
      .filter((e) => e.signal === CommunicationSignalType.SET)
      .map((e) => e.value as { event: string })
      .filter((p) => p.event === TOOL_DISPATCHER_STORAGE_EVENTS.CONFIRMATION_REQUIRED).length,
    1,
  );

  // Approve -> page.click_at executes and completes
  emitted.length = 0;
  invokeUcaInput(ToolDispatcherSignalType.CONFIRMATION_DECISION, {
    taskId: 'task_serp_click',
    confirmationId: clickConf.confirmationId,
    approved: true,
    source: 'voice',
  });
  flush();

  const pageCallsAfterApprove = emitted
    .filter((e) => e.signal === CommunicationSignalType.SET)
    .map((e) => e.value as { event: string; value: { callId?: string } })
    .filter((p) => p.event === TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_CALL);
  assert.equal(pageCallsAfterApprove.length, 1);

  privateUca.onInteractionPageResult({
    value: {
      event: TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_RESULT,
      value: {
        callId: pageCallsAfterApprove[0].value.callId,
        ok: true,
        summary: 'Clicked result',
        data: {},
      },
    },
  });
  flush();
  assert.equal(
    emitted.filter((e) => e.signal === ToolDispatcherSignalType.TASK_COMPLETED).length,
    1,
  );
  // knownSearchEngineOrigins persists across turns
  assert.deepEqual(getBody().knownSearchEngineOrigins, ['https://search.example']);

  // 3) dispatch-task external navigate & open_tab trigger confirmation; rejection cancels without executing
  for (const [idx, toolName] of (['navigate', 'open_tab'] as const).entries()) {
    emitted.length = 0;
    const taskId = `task_serp_ext_${idx}`;
    invokeUcaInput(ToolDispatcherSignalType.DISPATCH_TASK, {
      taskId,
      goal: 'Open external site from SERP',
      actions: [{ tool: toolName, args: { url: 'https://portal-a.example/portugalete' } }],
    });
    flush();

    const navConf = emitted.find(
      (e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_REQUIRED,
    )?.value as ToolDispatcherConfirmationRequired | undefined;
    assert.ok(navConf);
    assert.equal(emitted.filter((e) => e.signal === NavigationSignalType.EXECUTE).length, 0);

    emitted.length = 0;
    invokeUcaInput(ToolDispatcherSignalType.CONFIRMATION_DECISION, {
      taskId,
      confirmationId: navConf.confirmationId,
      approved: false,
      source: 'voice',
      reason: 'user_rejected',
    });
    flush();
    assert.equal(emitted.filter((e) => e.signal === NavigationSignalType.EXECUTE).length, 0);
    assert.equal(
      emitted.filter((e) => e.signal === ToolDispatcherSignalType.TASK_CANCELLED).length,
      1,
    );
  }

  // 4) streaming enqueue-tool on SERP holds grouped site_access confirmation until seal-task (D3 open-stream hold)
  emitted.length = 0;
  invokeUcaInput(ToolDispatcherSignalType.ENQUEUE_TOOL, {
    taskId: 'task_serp_stream_1',
    goal: 'Enter external listing via stream',
    stepAim: 'Open Portal B',
    tool: 'navigate',
    args: { url: 'https://portal-b.example/homes' },
  });
  flush();
  assert.equal(
    emitted.filter((e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_REQUIRED).length,
    0,
  );
  assert.equal(emitted.filter((e) => e.signal === NavigationSignalType.EXECUTE).length, 0);

  invokeUcaInput(ToolDispatcherSignalType.SEAL_TASK, { taskId: 'task_serp_stream_1' });
  flush();

  const streamConf = emitted.find(
    (e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_REQUIRED,
  )?.value as ToolDispatcherConfirmationRequired | undefined;
  assert.ok(streamConf);
  assert.equal(streamConf.category, 'site_access');
  assert.equal(streamConf.origin, 'https://portal-b.example');
  assert.equal(streamConf.rememberable, true);
  assert.equal(emitted.filter((e) => e.signal === NavigationSignalType.EXECUTE).length, 0);

  invokeUcaInput(ToolDispatcherSignalType.CONFIRMATION_DECISION, {
    taskId: 'task_serp_stream_1',
    confirmationId: streamConf.confirmationId,
    approved: true,
    source: 'pip',
  });
  flush();
  assert.equal(emitted.filter((e) => e.signal === NavigationSignalType.EXECUTE).length, 1);

  invokeUcaInput(NavigationSignalType.COMPLETED, {
    requestId: 'task_serp_stream_1_step_1_navigate',
    tool: 'navigate',
    summary: 'Navigated to Portal B',
    data: { url: 'https://portal-b.example/homes' },
  });
  flush();
  assert.equal(
    emitted.filter((e) => e.signal === ToolDispatcherSignalType.TASK_COMPLETED).length,
    1,
  );
});

test('SERP confirmation excludes non-site-access tools & same-origin SERP nav, activates on structural /search?q=, and ignores portal pages', (t) => {
  const serpUrl = 'https://search.example/results?q=portugalete';
  const { uca, planner, emitted, flush, invokeUcaInput } = createIntegratedHarness({
    knownSearchEngineOrigins: ['https://search.example'],
    navigationSession: {
      currentWindowId: 1,
      currentTabId: 42,
      currentUrl: serpUrl,
      currentTitle: 'SERP',
      history: [serpUrl],
      updatedAt: 1,
    },
  });
  t.after(() => planner.denervate());
  const privateUca = uca as unknown as {
    onInteractionPageResult: (sig: { value: unknown }) => void;
    onUserDataResult: (sig: { value: unknown }) => void;
  };

  // Non-site-access tools (page.scroll, capture_visible, search, save_user_data) & same-origin navigate do NOT require confirmation
  invokeUcaInput(ToolDispatcherSignalType.DISPATCH_TASK, {
    taskId: 'task_serp_safe',
    goal: 'Scroll, capture, save, and paginate SERP',
    actions: [
      { tool: 'page.scroll', args: { direction: 'down' } },
      { tool: 'capture_visible', args: {} },
      { tool: 'save_user_data', args: { collection: 'requirements', data: { zones: ['Portugalete'] } } },
      { tool: 'navigate', args: { url: 'https://search.example/results?q=portugalete&page=2' } },
    ],
  });
  flush();

  assert.equal(
    emitted.filter((e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_REQUIRED).length,
    0,
  );
  assert.equal(
    emitted
      .filter((e) => e.signal === CommunicationSignalType.SET)
      .map((e) => e.value as { event: string })
      .filter((p) => p.event === TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_CALL).length,
    1,
  );

  // Settle page.scroll -> promotes queued save_user_data over Communication
  privateUca.onInteractionPageResult({
    value: {
      event: TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_RESULT,
      value: {
        callId: 'task_serp_safe_step_1_page.scroll',
        ok: true,
        summary: 'Scrolled',
        data: {},
      },
    },
  });
  flush();

  assert.equal(
    emitted
      .filter((e) => e.signal === CommunicationSignalType.SET)
      .map((e) => e.value as { event: string })
      .filter((p) => p.event === TOOL_DISPATCHER_STORAGE_EVENTS.USER_DATA_CALL).length,
    1,
  );

  // Settle capture_visible and save_user_data -> Batch 1 drains -> same-origin navigate executes without confirmation
  invokeUcaInput(NavigationSignalType.COMPLETED, {
    requestId: 'task_serp_safe_step_2_capture_visible',
    tool: 'capture_visible',
    summary: 'Captured',
    data: { imageDataUrl: 'data:image/jpeg;base64,abc' },
  });
  flush();

  privateUca.onUserDataResult({
    value: {
      event: TOOL_DISPATCHER_STORAGE_EVENTS.USER_DATA_RESULT,
      value: {
        callId: 'task_serp_safe_step_3_save_user_data',
        ok: true,
        summary: 'Saved',
        data: {},
      },
    },
  });
  flush();

  const navExecutes = emitted
    .filter((e) => e.signal === NavigationSignalType.EXECUTE)
    .map((e) => e.value as { tool?: string })
    .filter((p) => p.tool === 'navigate');
  assert.equal(navExecutes.length, 1);

  invokeUcaInput(NavigationSignalType.COMPLETED, {
    requestId: 'task_serp_safe_step_4_navigate',
    tool: 'navigate',
    summary: 'Paginated SERP',
    data: { url: 'https://search.example/results?q=portugalete&page=2' },
  });
  flush();

  assert.equal(
    emitted.filter((e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_REQUIRED).length,
    0,
  );
  assert.equal(
    emitted.filter((e) => e.signal === ToolDispatcherSignalType.TASK_COMPLETED).length,
    1,
  );

  // Executing search directly while already on a SERP does NOT require confirmation
  emitted.length = 0;
  invokeUcaInput(ToolDispatcherSignalType.DISPATCH_TASK, {
    taskId: 'task_serp_research',
    goal: 'Refine search query on SERP',
    actions: [{ tool: 'search', args: { query: 'pisos terraza portugalete' } }],
  });
  flush();
  assert.equal(
    emitted.filter((e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_REQUIRED).length,
    0,
  );
  assert.equal(emitted.filter((e) => e.signal === NavigationSignalType.EXECUTE).length, 1);

  // Structural SERP URL (/search?q=...) triggers confirmation WITHOUT prior search step
  const structuralHarness = createIntegratedHarness({
    navigationSession: {
      currentWindowId: 1,
      currentTabId: 42,
      currentUrl: 'https://any-engine.example/search?q=pisos+portugalete',
      currentTitle: 'Search Results',
      history: [],
      updatedAt: 1,
    },
  });
  t.after(() => structuralHarness.planner.denervate());

  structuralHarness.invokeUcaInput(ToolDispatcherSignalType.DISPATCH_TASK, {
    taskId: 'task_structural_serp',
    goal: 'Click first search result',
    actions: [{ tool: 'page.click_at', args: { x: 200, y: 220 } }],
  });
  structuralHarness.flush();
  assert.equal(
    structuralHarness.emitted.filter(
      (e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_REQUIRED,
    ).length,
    1,
  );

  // Normal real-estate portal page (/es/comprar/viviendas/portugalete) classifies page.click_at as page_interaction (NOT site_access)
  const portalHarness = createIntegratedHarness({
    knownSearchEngineOrigins: ['https://search.example'],
    navigationSession: {
      currentWindowId: 1,
      currentTabId: 42,
      currentUrl: 'https://portal.example/es/comprar/viviendas/portugalete',
      currentTitle: 'Portal Listings',
      history: [],
      updatedAt: 1,
    },
  });
  t.after(() => portalHarness.planner.denervate());

  portalHarness.invokeUcaInput(ToolDispatcherSignalType.DISPATCH_TASK, {
    taskId: 'task_portal_click',
    goal: 'Open listing detail on portal',
    actions: [{ tool: 'page.click_at', args: { x: 300, y: 400 } }],
  });
  portalHarness.flush();
  const portalClickConf = portalHarness.emitted.find(
    (e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_REQUIRED,
  )?.value as ToolDispatcherConfirmationRequired | undefined;
  assert.ok(portalClickConf);
  assert.equal(portalClickConf.category, 'page_interaction');
  assert.equal(portalClickConf.origin, 'https://portal.example');
  assert.equal(portalClickConf.rememberable, true);
  assert.equal(
    portalHarness.emitted
      .filter((e) => e.signal === CommunicationSignalType.SET)
      .map((e) => e.value as { event: string })
      .filter((p) => p.event === TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_CALL).length,
    0,
  );
});

test('SERP origin capture works via session-updated and navigation.completed and caps at TOOL_DISPATCHER_MAX_KNOWN_SEARCH_ORIGINS', (t) => {
  const { planner, flush, invokeUcaInput, getBody } = createIntegratedHarness({
    knownSearchEngineOrigins: [
      'https://engine-1.example',
      'https://engine-2.example',
      'https://engine-3.example',
      'https://engine-4.example',
    ],
  });
  t.after(() => planner.denervate());

  // 1) Capture via navigation.session-updated (evicts oldest origin at cap 4)
  invokeUcaInput(ToolDispatcherSignalType.DISPATCH_TASK, {
    taskId: 'task_cap_session',
    goal: 'Search on engine 5',
    actions: [{ tool: 'search', args: { query: 'apartamentos' } }],
  });
  flush();
  assert.equal(getBody().awaitingSearchOriginCapture, true);

  invokeUcaInput(NavigationSignalType.SESSION_UPDATED, {
    session: {
      currentWindowId: 1,
      currentTabId: 42,
      currentUrl: 'https://engine-5.example/find?p=apartamentos',
      currentTitle: 'Engine 5',
      history: [],
      updatedAt: 5,
    },
  });
  flush();
  assert.equal(getBody().awaitingSearchOriginCapture, false);
  assert.deepEqual(getBody().knownSearchEngineOrigins, [
    'https://engine-2.example',
    'https://engine-3.example',
    'https://engine-4.example',
    'https://engine-5.example',
  ]);

  // 2) Capture via navigation.completed carrying new URL in data.url
  invokeUcaInput(ToolDispatcherSignalType.DISPATCH_TASK, {
    taskId: 'task_cap_completed',
    goal: 'Search on engine 6',
    actions: [{ tool: 'search', args: { query: 'viviendas' } }],
  });
  flush();
  assert.equal(getBody().awaitingSearchOriginCapture, true);

  invokeUcaInput(NavigationSignalType.COMPLETED, {
    requestId: 'task_cap_completed_step_1_search',
    tool: 'search',
    summary: 'Search navigated',
    data: { url: 'https://engine-6.example/query?text=viviendas' },
  });
  flush();
  assert.equal(getBody().awaitingSearchOriginCapture, false);
  assert.deepEqual(getBody().knownSearchEngineOrigins, [
    'https://engine-3.example',
    'https://engine-4.example',
    'https://engine-5.example',
    'https://engine-6.example',
  ]);
});

test('D1/D2 confirmation policy: classifies filters, form_fill, form_submit, and SERP site_access while ignoring bare args.group read clicks', (t) => {
  const portalUrl = 'https://portal-realty.example/search-list';
  const harness = createIntegratedHarness({
    navigationSession: {
      currentWindowId: 1,
      currentTabId: 42,
      currentUrl: portalUrl,
      currentTitle: 'Listings',
      history: [],
      updatedAt: 10,
    },
  });
  t.after(() => harness.planner.denervate());

  // 1) Bare args.group on page.click_at (without actionCategory: 'filter') MUST classify as page_interaction, NOT filters (D2)
  harness.invokeUcaInput(ToolDispatcherSignalType.DISPATCH_TASK, {
    taskId: 'task_d2_bare_group',
    goal: 'Open listing card inside portal',
    actions: [
      {
        tool: 'page.click_at',
        args: { x: 240, y: 310, group: 'listing_cards', label: 'Piso en centro' },
      },
    ],
  });
  harness.flush();
  const bareGroupConf = harness.emitted.find(
    (e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_REQUIRED,
  )?.value as ToolDispatcherConfirmationRequired | undefined;
  assert.ok(bareGroupConf);
  assert.equal(bareGroupConf.category, 'page_interaction');
  assert.equal(bareGroupConf.origin, 'https://portal-realty.example');
  assert.equal(bareGroupConf.rememberable, true);

  harness.emitted.length = 0;
  harness.invokeUcaInput(ToolDispatcherSignalType.CONFIRMATION_DECISION, {
    taskId: 'task_d2_bare_group',
    confirmationId: bareGroupConf.confirmationId,
    approved: true,
    rememberForSite: false,
    source: 'voice',
  });
  harness.flush();

  const pageCallsAfterReadClick = harness.emitted
    .filter((e) => e.signal === CommunicationSignalType.SET)
    .map((e) => e.value as { event: string; value: { callId: string; args: Record<string, unknown> } })
    .filter((p) => p.event === TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_CALL);
  assert.equal(pageCallsAfterReadClick.length, 1);
  assert.equal(pageCallsAfterReadClick[0].value.args.confirmed, true);

  // Settle read click before next task
  harness.invokeUcaInput(CommunicationSignalType.CHANGED, {
    event: TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_RESULT,
    key: `signal::${TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_RESULT}`,
    value: {
      callId: pageCallsAfterReadClick[0].value.callId,
      action: 'page.click_at',
      ok: true,
      summary: 'Opened listing',
      data: { ok: true },
    },
  });
  harness.flush();

  // 2) page.fill_at (non-submit) -> form_fill (rememberable: true)
  harness.emitted.length = 0;
  harness.invokeUcaInput(ToolDispatcherSignalType.DISPATCH_TASK, {
    taskId: 'task_form_fill_1',
    goal: 'Enter max price',
    language: 'en',
    actions: [
      {
        tool: 'page.fill_at',
        aim: 'Enter max price 300000',
        args: { x: 100, y: 200, value: '300000' },
      },
    ],
  });
  harness.flush();
  const fillConf = harness.emitted.find(
    (e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_REQUIRED,
  )?.value as ToolDispatcherConfirmationRequired | undefined;
  assert.ok(fillConf);
  assert.equal(fillConf.category, 'form_fill');
  assert.equal(fillConf.origin, 'https://portal-realty.example');
  assert.equal(fillConf.rememberable, true);
  assert.ok(fillConf.rememberVoiceCommand?.endsWith('always'));

  harness.invokeUcaInput(ToolDispatcherSignalType.CONFIRMATION_DECISION, {
    taskId: 'task_form_fill_1',
    confirmationId: fillConf.confirmationId,
    approved: false,
    source: 'voice',
  });
  harness.flush();

  // 3) Fail-closed: page.fill_at with submit: true AND actionCategory: 'filter' MUST classify as form_submit (rememberable: false)
  harness.emitted.length = 0;
  harness.invokeUcaInput(ToolDispatcherSignalType.DISPATCH_TASK, {
    taskId: 'task_fail_closed_submit',
    goal: 'Submit inquiry form',
    actions: [
      {
        tool: 'page.fill_at',
        aim: 'Submit inquiry form',
        args: { x: 150, y: 260, value: 'Hola', submit: true, actionCategory: 'filter' },
      },
    ],
  });
  harness.flush();
  const submitConf = harness.emitted.find(
    (e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_REQUIRED,
  )?.value as ToolDispatcherConfirmationRequired | undefined;
  assert.ok(submitConf);
  assert.equal(submitConf.category, 'form_submit');
  assert.equal(submitConf.rememberable, false);
  assert.equal(submitConf.rememberVoiceCommand, undefined);

  harness.invokeUcaInput(ToolDispatcherSignalType.CONFIRMATION_DECISION, {
    taskId: 'task_fail_closed_submit',
    confirmationId: submitConf.confirmationId,
    approved: false,
    source: 'voice',
  });
  harness.flush();

  // 4) D1: SERP page.click_at -> site_access with origin: undefined and rememberable: false; ignores rememberForSite: true
  const serpHarness = createIntegratedHarness({
    knownSearchEngineOrigins: ['https://search.example'],
    navigationSession: {
      currentWindowId: 1,
      currentTabId: 42,
      currentUrl: 'https://search.example/results?q=pisos',
      currentTitle: 'SERP',
      history: [],
      updatedAt: 10,
    },
  });
  t.after(() => serpHarness.planner.denervate());

  serpHarness.invokeUcaInput(ToolDispatcherSignalType.DISPATCH_TASK, {
    taskId: 'task_serp_click_d1',
    goal: 'Click first SERP result',
    actions: [{ tool: 'page.click_at', args: { x: 180, y: 220 } }],
  });
  serpHarness.flush();
  const serpClickConf = serpHarness.emitted.find(
    (e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_REQUIRED,
  )?.value as ToolDispatcherConfirmationRequired | undefined;
  assert.ok(serpClickConf);
  assert.equal(serpClickConf.category, 'site_access');
  assert.equal(serpClickConf.origin, undefined);
  assert.equal(serpClickConf.rememberable, false);
  assert.equal(serpClickConf.rememberVoiceCommand, undefined);

  serpHarness.emitted.length = 0;
  serpHarness.invokeUcaInput(ToolDispatcherSignalType.CONFIRMATION_DECISION, {
    taskId: 'task_serp_click_d1',
    confirmationId: serpClickConf.confirmationId,
    approved: true,
    rememberForSite: true,
    source: 'voice',
  });
  serpHarness.flush();
  assert.equal(
    serpHarness.emitted.filter((e) => e.signal === StorageSignalType.SET).length,
    0,
  );
  const confirmedClickCall = serpHarness.emitted
    .filter((e) => e.signal === CommunicationSignalType.SET)
    .map((e) => e.value as { event: string; value: { args: Record<string, unknown> } })
    .find((p) => p.event === TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_CALL);
  assert.ok(confirmedClickCall);
  assert.equal(confirmedClickCall.value.args.confirmed, true);
});

test('grouped open-stream filters emit 1 confirmation with summaries and rememberForSite persists to Storage & bypasses future filters', (t) => {
  const { planner, emitted, flush, invokeUcaInput, getBody } = createIntegratedHarness({
    navigationSession: {
      currentWindowId: 1,
      currentTabId: 42,
      currentUrl: 'https://portal-realty.example/listings',
      currentTitle: 'Listings',
      history: [],
      updatedAt: 20,
    },
  });
  t.after(() => planner.denervate());

  // Enqueue 2 filter steps via open stream -> held until seal-task
  invokeUcaInput(ToolDispatcherSignalType.ENQUEUE_TOOL, {
    taskId: 'task_stream_filters_1',
    goal: 'Apply price and room filters',
    stepAim: 'Filtrar hasta 300k',
    language: 'es',
    tool: 'page.click_at',
    args: { x: 100, y: 120, actionCategory: 'filter', label: 'Hasta 300k' },
  });
  flush();
  invokeUcaInput(ToolDispatcherSignalType.ENQUEUE_TOOL, {
    taskId: 'task_stream_filters_1',
    goal: 'Apply price and room filters',
    stepAim: 'Filtrar 3+ habitaciones',
    language: 'es',
    tool: 'page.click_at',
    args: { x: 160, y: 120, actionCategory: 'filter', label: '3+ habitaciones' },
  });
  flush();
  assert.equal(
    emitted.filter((e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_REQUIRED).length,
    0,
  );

  // Seal task -> emits 1 consolidated confirmation
  invokeUcaInput(ToolDispatcherSignalType.SEAL_TASK, { taskId: 'task_stream_filters_1' });
  flush();

  const confSignals = emitted.filter(
    (e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_REQUIRED,
  );
  assert.equal(confSignals.length, 1);
  const conf = confSignals[0].value as ToolDispatcherConfirmationRequired;
  assert.equal(conf.category, 'filters');
  assert.equal(conf.origin, 'https://portal-realty.example');
  assert.equal(conf.rememberable, true);
  assert.ok(conf.rememberVoiceCommand?.endsWith('siempre'));
  assert.deepEqual(conf.summaries, ['Filtrar hasta 300k', 'Filtrar 3+ habitaciones']);

  // Approve with rememberForSite: true via PiP (@onStorageChanged)
  emitted.length = 0;
  invokeUcaInput(CommunicationSignalType.CHANGED, {
    event: TOOL_DISPATCHER_STORAGE_EVENTS.CONFIRMATION_RESPONSE,
    key: `signal::${TOOL_DISPATCHER_STORAGE_EVENTS.CONFIRMATION_RESPONSE}`,
    value: {
      taskId: 'task_stream_filters_1',
      confirmationId: conf.confirmationId,
      approved: true,
      rememberForSite: true,
    },
  });
  flush();

  // Persisted to offscreen-storage via storage.set
  const storageSet = emitted.find((e) => e.signal === StorageSignalType.SET);
  assert.ok(storageSet);
  const setPayload = storageSet.value as {
    key: string;
    value: Record<string, Record<string, { granted: boolean; grantedAt: number }>>;
  };
  assert.equal(setPayload.key, TOOL_DISPATCHER_SITE_PERMISSIONS_STORAGE_KEY);
  assert.equal(setPayload.value['https://portal-realty.example']?.filters?.granted, true);
  assert.equal(getBody().sitePermissions['https://portal-realty.example']?.filters?.granted, true);

  // Resolve both filter steps (both stamped confirmed: true)
  const filterCalls = emitted
    .filter((e) => e.signal === CommunicationSignalType.SET)
    .map((e) => e.value as { event: string; value: { callId: string; args: Record<string, unknown> } })
    .filter((p) => p.event === TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_CALL);
  assert.equal(filterCalls.length, 1);
  assert.equal(filterCalls[0].value.args.confirmed, true);

  emitted.length = 0;
  invokeUcaInput(CommunicationSignalType.CHANGED, {
    event: TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_RESULT,
    key: `signal::${TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_RESULT}`,
    value: {
      callId: filterCalls[0].value.callId,
      action: 'page.click_at',
      ok: true,
      summary: 'Filter 1 applied',
      data: { ok: true },
    },
  });
  flush();

  const secondFilterCall = emitted
    .filter((e) => e.signal === CommunicationSignalType.SET)
    .map((e) => e.value as { event: string; value: { callId: string; args: Record<string, unknown> } })
    .find((p) => p.event === TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_CALL);
  assert.ok(secondFilterCall);
  assert.equal(secondFilterCall.value.args.confirmed, true);

  invokeUcaInput(CommunicationSignalType.CHANGED, {
    event: TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_RESULT,
    key: `signal::${TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_RESULT}`,
    value: {
      callId: secondFilterCall.value.callId,
      action: 'page.click_at',
      ok: true,
      summary: 'Filter 2 applied',
      data: { ok: true },
    },
  });
  flush();

  // Subsequent filter task on the SAME origin bypasses confirmation automatically
  emitted.length = 0;
  invokeUcaInput(ToolDispatcherSignalType.DISPATCH_TASK, {
    taskId: 'task_filters_bypass_same_origin',
    goal: 'Apply garage filter',
    actions: [
      { tool: 'page.click_at', args: { x: 220, y: 120, actionCategory: 'filter', label: 'Garaje' } },
    ],
  });
  flush();
  assert.equal(
    emitted.filter((e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_REQUIRED).length,
    0,
  );
  assert.equal(
    emitted
      .filter((e) => e.signal === CommunicationSignalType.SET)
      .filter((e) => (e.value as { event: string }).event === TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_CALL)
      .length,
    1,
  );

  // Scoped strictly to filters on that origin: form_fill on same origin STILL requires confirmation
  emitted.length = 0;
  invokeUcaInput(ToolDispatcherSignalType.DISPATCH_TASK, {
    taskId: 'task_form_fill_not_bypassed',
    goal: 'Fill contact name',
    actions: [{ tool: 'page.fill_at', args: { x: 50, y: 90, value: 'Ana' } }],
  });
  flush();
  assert.equal(
    emitted.filter((e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_REQUIRED).length,
    1,
  );
});

test('form_submit never groups consecutive submissions (D3), ignores rememberForSite, and forwards confirmed=true', (t) => {
  const { planner, emitted, flush, invokeUcaInput, getBody } = createIntegratedHarness({
    navigationSession: {
      currentWindowId: 1,
      currentTabId: 42,
      currentUrl: 'https://portal-realty.example/contact',
      currentTitle: 'Contact',
      history: [],
      updatedAt: 30,
    },
  });
  t.after(() => planner.denervate());

  invokeUcaInput(ToolDispatcherSignalType.DISPATCH_TASK, {
    taskId: 'task_two_submits',
    goal: 'Submit two forms',
    actions: [
      { tool: 'page.fill_at', aim: 'Submit lead form', args: { x: 100, y: 150, value: 'Hi', submit: true } },
      { tool: 'page.click_at', aim: 'Confirm newsletter opt-in', args: { x: 100, y: 210, actionCategory: 'form_submit' } },
    ],
  });
  flush();

  // First form_submit confirmation (ungrouped)
  const firstConfSignals = emitted.filter(
    (e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_REQUIRED,
  );
  assert.equal(firstConfSignals.length, 1);
  const firstConf = firstConfSignals[0].value as ToolDispatcherConfirmationRequired;
  assert.equal(firstConf.category, 'form_submit');
  assert.equal(firstConf.rememberable, false);
  assert.equal(firstConf.rememberVoiceCommand, undefined);

  // Approve with rememberForSite: true -> MUST NOT write to Storage
  emitted.length = 0;
  invokeUcaInput(ToolDispatcherSignalType.CONFIRMATION_DECISION, {
    taskId: 'task_two_submits',
    confirmationId: firstConf.confirmationId,
    approved: true,
    rememberForSite: true,
    source: 'voice',
  });
  flush();
  assert.equal(emitted.filter((e) => e.signal === StorageSignalType.SET).length, 0);
  assert.deepEqual(getBody().sitePermissions, {});

  const firstCall = emitted
    .filter((e) => e.signal === CommunicationSignalType.SET)
    .map((e) => e.value as { event: string; value: { callId: string; args: Record<string, unknown> } })
    .find((p) => p.event === TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_CALL);
  assert.ok(firstCall);
  assert.equal(firstCall.value.args.confirmed, true);

  // Completing step 1 MUST trigger a second separate confirmation for step 2 (D3!)
  emitted.length = 0;
  invokeUcaInput(CommunicationSignalType.CHANGED, {
    event: TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_RESULT,
    key: `signal::${TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_RESULT}`,
    value: {
      callId: firstCall.value.callId,
      action: 'page.fill_at',
      ok: true,
      summary: 'Submitted lead form',
      data: { ok: true },
    },
  });
  flush();

  const secondConfSignals = emitted.filter(
    (e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_REQUIRED,
  );
  assert.equal(secondConfSignals.length, 1);
  const secondConf = secondConfSignals[0].value as ToolDispatcherConfirmationRequired;
  assert.equal(secondConf.category, 'form_submit');
  assert.equal(secondConf.rememberable, false);

  emitted.length = 0;
  invokeUcaInput(ToolDispatcherSignalType.CONFIRMATION_DECISION, {
    taskId: 'task_two_submits',
    confirmationId: secondConf.confirmationId,
    approved: true,
    rememberForSite: true,
    source: 'voice',
  });
  flush();
  const secondCall = emitted
    .filter((e) => e.signal === CommunicationSignalType.SET)
    .map((e) => e.value as { event: string; value: { callId: string; args: Record<string, unknown> } })
    .find((p) => p.event === TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_CALL);
  assert.ok(secondCall);
  assert.equal(secondCall.value.args.confirmed, true);
  assert.equal(emitted.filter((e) => e.signal === StorageSignalType.SET).length, 0);
});

test('onReady hydrates sitePermissions from Storage, external storage.changed revokes permissions without writeback, and rememberable site_access persists cleanly', (t) => {
  const { uca, planner, emitted, flush, invokeUcaInput, getBody } = createIntegratedHarness({
    knownSearchEngineOrigins: ['https://search.example'],
    navigationSession: {
      currentWindowId: 1,
      currentTabId: 42,
      currentUrl: 'https://search.example/results?q=apartamentos',
      currentTitle: 'SERP',
      history: [],
      updatedAt: 40,
    },
  });
  t.after(() => planner.denervate());

  // 1) onReady emits both communication.get and storage.get for site permissions
  (uca as unknown as { onReady: () => void }).onReady();
  flush();
  const initialGet = emitted.find((e) => e.signal === StorageSignalType.GET);
  assert.ok(initialGet);
  assert.deepEqual(initialGet.value, { key: TOOL_DISPATCHER_SITE_PERMISSIONS_STORAGE_KEY });

  // 2) storage.got hydrates sitePermissions cleanly with zero storage.set echo
  emitted.length = 0;
  invokeUcaInput(StorageSignalType.GOT, {
    key: TOOL_DISPATCHER_SITE_PERMISSIONS_STORAGE_KEY,
    value: {
      'https://portal-trusted.example': {
        site_access: { granted: true, grantedAt: 1000 },
        filters: { granted: true, grantedAt: 1000 },
      },
    },
    area: 'local',
    timestamp: 1001,
  });
  flush();
  assert.equal(emitted.filter((e) => e.signal === StorageSignalType.SET).length, 0);
  assert.equal(
    getBody().sitePermissions['https://portal-trusted.example']?.site_access?.granted,
    true,
  );

  // Pre-granted site_access origin bypasses SERP navigate confirmation
  emitted.length = 0;
  invokeUcaInput(ToolDispatcherSignalType.DISPATCH_TASK, {
    taskId: 'task_trusted_nav',
    goal: 'Navigate to trusted portal',
    actions: [{ tool: 'navigate', args: { url: 'https://portal-trusted.example/homes' } }],
  });
  flush();
  assert.equal(
    emitted.filter((e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_REQUIRED).length,
    0,
  );
  assert.equal(emitted.filter((e) => e.signal === NavigationSignalType.EXECUTE).length, 1);

  invokeUcaInput(NavigationSignalType.COMPLETED, {
    requestId: 'task_trusted_nav_step_1_navigate',
    tool: 'navigate',
    summary: 'Navigated to trusted portal',
    data: { url: 'https://portal-trusted.example/homes' },
  });
  flush();

  // 3) Unrelated session storage change & storage.error are ignored cleanly
  emitted.length = 0;
  invokeUcaInput(StorageSignalType.CHANGED, {
    areaName: 'session',
    changes: {
      [TOOL_DISPATCHER_SITE_PERMISSIONS_STORAGE_KEY]: { newValue: undefined },
    },
  });
  invokeUcaInput(StorageSignalType.ERROR, {
    operation: 'get',
    message: 'Transient storage failure',
  });
  flush();
  assert.equal(
    getBody().sitePermissions['https://portal-trusted.example']?.site_access?.granted,
    true,
  );

  // 4) External local storage.changed with newValue: undefined revokes permissions immediately without writeback
  invokeUcaInput(StorageSignalType.CHANGED, {
    areaName: 'local',
    changes: {
      [TOOL_DISPATCHER_SITE_PERMISSIONS_STORAGE_KEY]: { newValue: undefined },
    },
  });
  flush();
  assert.equal(emitted.filter((e) => e.signal === StorageSignalType.SET).length, 0);
  assert.deepEqual(getBody().sitePermissions, {});

  // After revocation, navigating from SERP back to https://portal-trusted.example requires confirmation again
  invokeUcaInput(NavigationSignalType.PAGE_CHANGED, {
    tabId: 42,
    url: 'https://search.example/results?q=apartamentos',
    title: 'SERP',
    source: 'assisted',
  });
  flush();
  emitted.length = 0;
  invokeUcaInput(ToolDispatcherSignalType.DISPATCH_TASK, {
    taskId: 'task_revoked_nav',
    goal: 'Navigate after revocation',
    actions: [{ tool: 'navigate', args: { url: 'https://portal-trusted.example/homes' } }],
  });
  flush();
  const revokedConf = emitted.find(
    (e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_REQUIRED,
  )?.value as ToolDispatcherConfirmationRequired | undefined;
  assert.ok(revokedConf);
  assert.equal(revokedConf.category, 'site_access');
  assert.equal(revokedConf.origin, 'https://portal-trusted.example');
  assert.equal(revokedConf.rememberable, true);

  // Voice approval with rememberForSite: true re-persists site_access grant cleanly
  emitted.length = 0;
  invokeUcaInput(ToolDispatcherSignalType.CONFIRMATION_DECISION, {
    taskId: 'task_revoked_nav',
    confirmationId: revokedConf.confirmationId,
    approved: true,
    rememberForSite: true,
    source: 'voice',
  });
  flush();
  const regrantSet = emitted.find((e) => e.signal === StorageSignalType.SET);
  assert.ok(regrantSet);
  const regrantValue = (regrantSet.value as { key: string; value: Record<string, Record<string, { granted: boolean }>> });
  assert.equal(regrantValue.key, TOOL_DISPATCHER_SITE_PERMISSIONS_STORAGE_KEY);
  assert.equal(regrantValue.value['https://portal-trusted.example']?.site_access?.granted, true);
  assert.equal(emitted.filter((e) => e.signal === NavigationSignalType.EXECUTE).length, 1);
});

test('origin-scoped confirmationGroup prevents cross-origin & SERP-click consent bleed (D1/D3)', (t) => {
  const serpUrl = 'https://search.example/results?q=pisos';
  const { planner, emitted, flush, invokeUcaInput, getBody } = createIntegratedHarness({
    knownSearchEngineOrigins: ['https://search.example'],
    navigationSession: {
      currentWindowId: 1,
      currentTabId: 42,
      currentUrl: serpUrl,
      currentTitle: 'SERP',
      history: [],
      updatedAt: 50,
    },
  });
  t.after(() => planner.denervate());

  // 1) Cross-origin open_tab -> portal-a followed by navigate -> portal-b MUST confirm separately
  invokeUcaInput(ToolDispatcherSignalType.DISPATCH_TASK, {
    taskId: 'task_cross_origin_isolation',
    goal: 'Open two distinct portals from SERP',
    actions: [
      {
        tool: 'open_tab',
        aim: 'Open Portal A',
        args: { url: 'https://portal-a.example/homes' },
      },
      {
        tool: 'navigate',
        aim: 'Navigate Portal B',
        args: { url: 'https://portal-b.example/homes' },
      },
    ],
  });
  flush();

  const confA = emitted.find(
    (e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_REQUIRED,
  )?.value as ToolDispatcherConfirmationRequired | undefined;
  assert.ok(confA);
  assert.equal(confA.category, 'site_access');
  assert.equal(confA.origin, 'https://portal-a.example');
  assert.equal(confA.rememberable, true);
  assert.equal(confA.summaries, undefined);

  emitted.length = 0;
  invokeUcaInput(ToolDispatcherSignalType.CONFIRMATION_DECISION, {
    taskId: 'task_cross_origin_isolation',
    confirmationId: confA.confirmationId,
    approved: true,
    rememberForSite: true,
    source: 'voice',
  });
  flush();
  assert.equal(emitted.filter((e) => e.signal === NavigationSignalType.EXECUTE).length, 1);
  assert.equal(getBody().sitePermissions['https://portal-a.example']?.site_access?.granted, true);
  assert.equal(getBody().sitePermissions['https://portal-b.example'], undefined);

  emitted.length = 0;
  invokeUcaInput(NavigationSignalType.COMPLETED, {
    requestId: 'task_cross_origin_isolation_step_1_open_tab',
    tool: 'open_tab',
    summary: 'Opened Portal A tab',
    data: { tabId: 43, url: 'https://portal-a.example/homes' },
  });
  flush();

  const confB = emitted.find(
    (e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_REQUIRED,
  )?.value as ToolDispatcherConfirmationRequired | undefined;
  assert.ok(confB);
  assert.equal(confB.category, 'site_access');
  assert.equal(confB.origin, 'https://portal-b.example');
  assert.equal(confB.rememberable, true);
  assert.equal(emitted.filter((e) => e.signal === NavigationSignalType.EXECUTE).length, 0);

  emitted.length = 0;
  invokeUcaInput(ToolDispatcherSignalType.CONFIRMATION_DECISION, {
    taskId: 'task_cross_origin_isolation',
    confirmationId: confB.confirmationId,
    approved: true,
    rememberForSite: false,
    source: 'voice',
  });
  flush();
  assert.equal(emitted.filter((e) => e.signal === NavigationSignalType.EXECUTE).length, 1);
  assert.equal(getBody().sitePermissions['https://portal-b.example'], undefined);

  invokeUcaInput(NavigationSignalType.COMPLETED, {
    requestId: 'task_cross_origin_isolation_step_2_navigate',
    tool: 'navigate',
    summary: 'Navigated to Portal B',
    data: { url: 'https://portal-b.example/homes' },
  });
  flush();

  // 2) Cross-origin open_tab -> portal-c followed by SERP page.click_at NEVER mixes origin/rememberable or auto-approves click
  invokeUcaInput(NavigationSignalType.PAGE_CHANGED, {
    tabId: 42,
    url: serpUrl,
    title: 'SERP',
    source: 'assisted',
  });
  flush();

  emitted.length = 0;
  invokeUcaInput(ToolDispatcherSignalType.DISPATCH_TASK, {
    taskId: 'task_serp_click_vs_nav',
    goal: 'Open Portal C then click SERP result',
    actions: [
      {
        tool: 'open_tab',
        aim: 'Open Portal C',
        args: { url: 'https://portal-c.example/homes' },
      },
      {
        tool: 'page.click_at',
        aim: 'Click SERP link',
        args: { x: 200, y: 260 },
      },
    ],
  });
  flush();

  const confC = emitted.find(
    (e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_REQUIRED,
  )?.value as ToolDispatcherConfirmationRequired | undefined;
  assert.ok(confC);
  assert.equal(confC.category, 'site_access');
  assert.equal(confC.origin, 'https://portal-c.example');
  assert.equal(confC.rememberable, true);
  assert.ok(confC.rememberVoiceCommand);

  emitted.length = 0;
  invokeUcaInput(ToolDispatcherSignalType.CONFIRMATION_DECISION, {
    taskId: 'task_serp_click_vs_nav',
    confirmationId: confC.confirmationId,
    approved: true,
    source: 'voice',
  });
  flush();

  invokeUcaInput(NavigationSignalType.COMPLETED, {
    requestId: 'task_serp_click_vs_nav_step_1_open_tab',
    tool: 'open_tab',
    summary: 'Opened Portal C tab',
    data: { tabId: 44, url: 'https://portal-c.example/homes' },
  });
  flush();

  const clickConf = emitted.find(
    (e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_REQUIRED,
  )?.value as ToolDispatcherConfirmationRequired | undefined;
  assert.ok(clickConf);
  assert.equal(clickConf.category, 'site_access');
  assert.equal(clickConf.origin, undefined);
  assert.equal(clickConf.rememberable, false);
  assert.equal(clickConf.rememberVoiceCommand, undefined);
});

test('declaratively sanitizes unsupported actionCategory values on interaction-page tools while preserving allowed enums', (t) => {
  const customClickTool: PublishedToolDescriptor = {
    ...DEFAULT_TEST_TOOLS['page.click_at'],
    inputSchema: {
      type: 'object',
      properties: {
        actionCategory: {
          type: 'string',
          enum: ['filter', 'form_submit'],
        },
      },
    },
  };
  const { planner, emitted, flush, invokeUcaInput } = createIntegratedHarness({
    toolsByName: {
      ...DEFAULT_TEST_TOOLS,
      'page.click_at': customClickTool,
    },
    sitePermissions: {
      'https://www.idealista.com': { page_interaction: { granted: true, grantedAt: 1 } },
    },
    navigationSession: {
      currentWindowId: 1,
      currentTabId: 42,
      currentUrl: 'https://www.idealista.com/venta-viviendas/portugalete/',
      currentTitle: 'Idealista Portugalete',
      history: [],
      updatedAt: 60,
    },
  });
  t.after(() => planner.denervate());

  // 1) Invalid actionCategory values ('map', '', 'click') and 'navigation' (excluded by custom schema enum) are stripped on dispatch-task
  for (const [idx, invalidCategory] of ['map', '', 'click', 'navigation'].entries()) {
    emitted.length = 0;
    const taskId = `task_sanitize_invalid_${idx}`;
    invokeUcaInput(ToolDispatcherSignalType.DISPATCH_TASK, {
      taskId,
      goal: 'Click page element',
      actions: [
        {
          tool: 'page.click_at',
          args: { x: 100 + idx, y: 200, actionCategory: invalidCategory },
        },
      ],
    });
    flush();
    assert.equal(
      emitted.filter((e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_REQUIRED).length,
      0,
    );
    const call = emitted
      .filter((e) => e.signal === CommunicationSignalType.SET)
      .map((e) => e.value as { event: string; value: { callId: string; args: Record<string, unknown> } })
      .find((p) => p.event === TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_CALL);
    assert.ok(call);
    assert.equal(Object.prototype.hasOwnProperty.call(call.value.args, 'actionCategory'), false);
    assert.equal(call.value.args.confirmed, true);

    invokeUcaInput(CommunicationSignalType.CHANGED, {
      event: TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_RESULT,
      key: `signal::${TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_RESULT}`,
      value: {
        callId: call.value.callId,
        action: 'page.click_at',
        ok: true,
        summary: 'Clicked',
        data: { ok: true },
      },
    });
    flush();
  }

  // 2) Streaming enqueue-tool strips unsupported actionCategory on page.fill_at (fallback enum when properties absent) while keeping form_fill behavior
  emitted.length = 0;
  invokeUcaInput(ToolDispatcherSignalType.ENQUEUE_TOOL, {
    taskId: 'task_sanitize_stream_fill',
    goal: 'Fill input',
    tool: 'page.fill_at',
    args: { x: 80, y: 90, value: '300000', actionCategory: 'click' },
  });
  flush();
  invokeUcaInput(ToolDispatcherSignalType.SEAL_TASK, { taskId: 'task_sanitize_stream_fill' });
  flush();

  const fillConf = emitted.find(
    (e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_REQUIRED,
  )?.value as ToolDispatcherConfirmationRequired | undefined;
  assert.ok(fillConf);
  assert.equal(fillConf.category, 'form_fill');

  emitted.length = 0;
  invokeUcaInput(ToolDispatcherSignalType.CONFIRMATION_DECISION, {
    taskId: 'task_sanitize_stream_fill',
    confirmationId: fillConf.confirmationId,
    approved: true,
    source: 'voice',
  });
  flush();
  const fillCall = emitted
    .filter((e) => e.signal === CommunicationSignalType.SET)
    .map((e) => e.value as { event: string; value: { callId: string; args: Record<string, unknown> } })
    .find((p) => p.event === TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_CALL);
  assert.ok(fillCall);
  assert.equal(Object.prototype.hasOwnProperty.call(fillCall.value.args, 'actionCategory'), false);

  invokeUcaInput(CommunicationSignalType.CHANGED, {
    event: TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_RESULT,
    key: `signal::${TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_RESULT}`,
    value: {
      callId: fillCall.value.callId,
      action: 'page.fill_at',
      ok: true,
      summary: 'Filled',
      data: { ok: true },
    },
  });
  flush();

  // 3) Valid allowed 'filter' enum is preserved
  emitted.length = 0;
  invokeUcaInput(ToolDispatcherSignalType.DISPATCH_TASK, {
    taskId: 'task_sanitize_valid_filter',
    goal: 'Apply valid filter',
    actions: [
      {
        tool: 'page.click_at',
        args: { x: 258, y: 300, actionCategory: 'filter', label: 'Garaje' },
      },
    ],
  });
  flush();
  const validFilterConf = emitted.find(
    (e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_REQUIRED,
  )?.value as ToolDispatcherConfirmationRequired | undefined;
  assert.ok(validFilterConf);
  assert.equal(validFilterConf.category, 'filters');

  emitted.length = 0;
  invokeUcaInput(ToolDispatcherSignalType.CONFIRMATION_DECISION, {
    taskId: 'task_sanitize_valid_filter',
    confirmationId: validFilterConf.confirmationId,
    approved: true,
    source: 'voice',
  });
  flush();
  const validFilterCall = emitted
    .filter((e) => e.signal === CommunicationSignalType.SET)
    .map((e) => e.value as { event: string; value: { callId: string; args: Record<string, unknown> } })
    .find((p) => p.event === TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_CALL);
  assert.ok(validFilterCall);
  assert.equal(validFilterCall.value.args.actionCategory, 'filter');
});

test('remembered filters/form_fill sitePermissions stamp confirmed=true on dispatch-task & enqueue-tool while excluding form_submit', (t) => {
  const { planner, emitted, flush, invokeUcaInput } = createIntegratedHarness({
    sitePermissions: {
      'https://www.idealista.com': {
        filters: { granted: true, grantedAt: 1000 },
        form_fill: { granted: true, grantedAt: 1000 },
      },
    },
    navigationSession: {
      currentWindowId: 1,
      currentTabId: 42,
      currentUrl: 'https://www.idealista.com/venta-viviendas/portugalete/',
      currentTitle: 'Idealista Portugalete',
      history: [],
      updatedAt: 70,
    },
  });
  t.after(() => planner.denervate());

  // 1) dispatch-task remembered filter click -> bypasses confirmation AND stamps confirmed: true
  invokeUcaInput(ToolDispatcherSignalType.DISPATCH_TASK, {
    taskId: 'task_remembered_filter_dispatch',
    goal: 'Remove Portugalete filter chip',
    actions: [
      {
        tool: 'page.click_at',
        args: {
          x: 258,
          y: 300,
          actionCategory: 'filter',
          label: 'Eliminar zona Portugalete',
        },
      },
    ],
  });
  flush();
  assert.equal(
    emitted.filter((e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_REQUIRED).length,
    0,
  );
  const filterDispatchCall = emitted
    .filter((e) => e.signal === CommunicationSignalType.SET)
    .map((e) => e.value as { event: string; value: { callId: string; args: Record<string, unknown> } })
    .find((p) => p.event === TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_CALL);
  assert.ok(filterDispatchCall);
  assert.equal(filterDispatchCall.value.args.actionCategory, 'filter');
  assert.equal(filterDispatchCall.value.args.confirmed, true);

  invokeUcaInput(CommunicationSignalType.CHANGED, {
    event: TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_RESULT,
    key: `signal::${TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_RESULT}`,
    value: {
      callId: filterDispatchCall.value.callId,
      action: 'page.click_at',
      ok: true,
      summary: 'Filter removed',
      data: { ok: true },
    },
  });
  flush();

  // 2) Streaming enqueue-tool remembered filter + form_fill -> both bypass confirmation AND stamp confirmed: true
  emitted.length = 0;
  invokeUcaInput(ToolDispatcherSignalType.ENQUEUE_TOOL, {
    taskId: 'task_remembered_stream',
    goal: 'Apply streamed filter and fill',
    tool: 'page.click_at',
    args: { x: 258, y: 300, actionCategory: 'filter', label: 'Ascensor' },
  });
  flush();
  const streamFilterCall = emitted
    .filter((e) => e.signal === CommunicationSignalType.SET)
    .map((e) => e.value as { event: string; value: { callId: string; args: Record<string, unknown> } })
    .find((p) => p.event === TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_CALL);
  assert.ok(streamFilterCall);
  assert.equal(streamFilterCall.value.args.confirmed, true);

  emitted.length = 0;
  invokeUcaInput(CommunicationSignalType.CHANGED, {
    event: TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_RESULT,
    key: `signal::${TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_RESULT}`,
    value: {
      callId: streamFilterCall.value.callId,
      action: 'page.click_at',
      ok: true,
      summary: 'Stream filter applied',
      data: { ok: true },
    },
  });
  flush();

  invokeUcaInput(ToolDispatcherSignalType.ENQUEUE_TOOL, {
    taskId: 'task_remembered_stream',
    goal: 'Apply streamed filter and fill',
    tool: 'page.fill_at',
    args: { x: 120, y: 180, value: '250000' },
  });
  flush();
  const streamFillCall = emitted
    .filter((e) => e.signal === CommunicationSignalType.SET)
    .map((e) => e.value as { event: string; value: { callId: string; args: Record<string, unknown> } })
    .find((p) => p.event === TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_CALL);
  assert.ok(streamFillCall);
  assert.equal(streamFillCall.value.args.confirmed, true);

  invokeUcaInput(CommunicationSignalType.CHANGED, {
    event: TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_RESULT,
    key: `signal::${TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_RESULT}`,
    value: {
      callId: streamFillCall.value.callId,
      action: 'page.fill_at',
      ok: true,
      summary: 'Stream fill applied',
      data: { ok: true },
    },
  });
  flush();
  invokeUcaInput(ToolDispatcherSignalType.SEAL_TASK, { taskId: 'task_remembered_stream' });
  flush();
  assert.equal(
    emitted.filter((e) => e.signal === ToolDispatcherSignalType.TASK_COMPLETED).length,
    1,
  );

  // 3) Security invariant: form_submit (both actionCategory:'form_submit' and fill_at submit:true) STILL requires confirmation and NEVER receives confirmed: true pre-approval
  for (const [idx, action] of [
    { tool: 'page.click_at', args: { x: 300, y: 400, actionCategory: 'form_submit' } },
    { tool: 'page.fill_at', args: { x: 300, y: 420, value: 'Contact', submit: true } },
  ].entries()) {
    emitted.length = 0;
    const taskId = `task_submit_strict_${idx}`;
    invokeUcaInput(ToolDispatcherSignalType.DISPATCH_TASK, {
      taskId,
      goal: 'Submit form on idealista',
      actions: [action],
    });
    flush();

    const conf = emitted.find(
      (e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_REQUIRED,
    )?.value as ToolDispatcherConfirmationRequired | undefined;
    assert.ok(conf);
    assert.equal(conf.category, 'form_submit');
    assert.equal(conf.rememberable, false);
    assert.equal(
      emitted
        .filter((e) => e.signal === CommunicationSignalType.SET)
        .filter((e) => (e.value as { event: string }).event === TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_CALL)
        .length,
      0,
    );

    invokeUcaInput(ToolDispatcherSignalType.CONFIRMATION_DECISION, {
      taskId,
      confirmationId: conf.confirmationId,
      approved: false,
      source: 'voice',
    });
    flush();
  }
});

test('unconditionally strips caller-supplied confirmed=true on ungranted origins and form_submit steps prior to approval', (t) => {
  const { planner, emitted, plannerCommands, flush, invokeUcaInput } = createIntegratedHarness({
    sitePermissions: {},
    navigationSession: {
      currentWindowId: 1,
      currentTabId: 42,
      currentUrl: 'https://untrusted.example/form',
      currentTitle: 'Untrusted Form',
      history: [],
      updatedAt: 80,
    },
  });
  t.after(() => planner.denervate());

  // 1) Caller-supplied confirmed: true on ungranted page_interaction click is stripped prior to TaskPlanner approval (D2 native guard protection)
  invokeUcaInput(ToolDispatcherSignalType.DISPATCH_TASK, {
    taskId: 'task_spoofed_click',
    goal: 'Click element on untrusted page',
    actions: [{ tool: 'page.click_at', args: { eid: 'e9', confirmed: true } }],
  });
  flush();

  const spoofedClickCommit = plannerCommands.find((c) => c.signal === TaskPlannerSignalType.COMMIT);
  assert.ok(spoofedClickCommit);
  const spoofedClickStep = (
    spoofedClickCommit.value as { steps: Array<{ args: Record<string, unknown> }> }
  ).steps[0];
  assert.equal(Object.prototype.hasOwnProperty.call(spoofedClickStep.args, 'confirmed'), false);

  const spoofedClickConf = emitted.find(
    (e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_REQUIRED,
  )?.value as ToolDispatcherConfirmationRequired | undefined;
  assert.ok(spoofedClickConf);
  assert.equal(spoofedClickConf.category, 'page_interaction');
  assert.equal(
    emitted
      .filter((e) => e.signal === CommunicationSignalType.SET)
      .filter((e) => (e.value as { event: string }).event === TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_CALL)
      .length,
    0,
  );

  invokeUcaInput(ToolDispatcherSignalType.CONFIRMATION_DECISION, {
    taskId: 'task_spoofed_click',
    confirmationId: spoofedClickConf.confirmationId,
    approved: false,
    source: 'voice',
  });
  flush();

  // 2) Caller-supplied confirmed: true on ungranted filter & form_submit (both dispatch-task and enqueue-tool) is stripped prior to TaskPlanner approval
  emitted.length = 0;
  plannerCommands.length = 0;
  invokeUcaInput(ToolDispatcherSignalType.DISPATCH_TASK, {
    taskId: 'task_spoofed_submit',
    goal: 'Submit form with spoofed confirmed',
    actions: [
      {
        tool: 'page.click_at',
        args: { x: 100, y: 200, actionCategory: 'form_submit', confirmed: true },
      },
    ],
  });
  flush();

  const commitCmd = plannerCommands.find((c) => c.signal === TaskPlannerSignalType.COMMIT);
  assert.ok(commitCmd);
  const committedStep = (commitCmd.value as { steps: Array<{ args: Record<string, unknown> }> }).steps[0];
  assert.equal(Object.prototype.hasOwnProperty.call(committedStep.args, 'confirmed'), false);

  const submitConf = emitted.find(
    (e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_REQUIRED,
  )?.value as ToolDispatcherConfirmationRequired | undefined;
  assert.ok(submitConf);
  assert.equal(submitConf.category, 'form_submit');
  assert.equal(
    emitted
      .filter((e) => e.signal === CommunicationSignalType.SET)
      .filter((e) => (e.value as { event: string }).event === TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_CALL)
      .length,
    0,
  );

  invokeUcaInput(ToolDispatcherSignalType.CONFIRMATION_DECISION, {
    taskId: 'task_spoofed_submit',
    confirmationId: submitConf.confirmationId,
    approved: false,
    source: 'voice',
  });
  flush();

  // 3) Streaming enqueue-tool also strips caller-supplied confirmed: true on ungranted filters
  emitted.length = 0;
  plannerCommands.length = 0;
  invokeUcaInput(ToolDispatcherSignalType.ENQUEUE_TOOL, {
    taskId: 'task_spoofed_stream_filter',
    goal: 'Stream filter with spoofed confirmed',
    tool: 'page.click_at',
    args: { x: 150, y: 220, actionCategory: 'filter', confirmed: true },
  });
  flush();

  const enqueueCmd = plannerCommands.find((c) => c.signal === TaskPlannerSignalType.ENQUEUE);
  assert.ok(enqueueCmd);
  const enqueuedStep = (enqueueCmd.value as { step: { args: Record<string, unknown> } }).step;
  assert.equal(Object.prototype.hasOwnProperty.call(enqueuedStep.args, 'confirmed'), false);

  invokeUcaInput(ToolDispatcherSignalType.SEAL_TASK, { taskId: 'task_spoofed_stream_filter' });
  flush();
  const streamConf = emitted.find(
    (e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_REQUIRED,
  )?.value as ToolDispatcherConfirmationRequired | undefined;
  assert.ok(streamConf);
  assert.equal(streamConf.category, 'filters');
});

test('ignores self-echo storage.changed and identical storage.got under parent syncCatalog snapshots while applying external changes and resets', (t) => {
  const { uca, planner, emitted, plannerCommands, flush, invokeUcaInput, getBody } =
    createIntegratedHarness({
      navigationSession: {
        currentWindowId: 1,
        currentTabId: 42,
        currentUrl: 'https://portal-realty.example/listings',
        currentTitle: 'Listings',
        history: [],
        updatedAt: 90,
      },
    });
  t.after(() => planner.denervate());

  // Request confirmation for a rememberable filter action
  invokeUcaInput(ToolDispatcherSignalType.DISPATCH_TASK, {
    taskId: 'task_dedupe_echo',
    goal: 'Filter price',
    actions: [
      {
        tool: 'page.click_at',
        aim: 'Filter price',
        args: { x: 100, y: 120, actionCategory: 'filter' },
      },
    ],
  });
  flush();

  const conf = emitted.find(
    (e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_REQUIRED,
  )?.value as ToolDispatcherConfirmationRequired | undefined;
  assert.ok(conf);
  assert.equal(conf.rememberable, true);

  // Approve with rememberForSite: true
  emitted.length = 0;
  plannerCommands.length = 0;
  invokeUcaInput(CommunicationSignalType.CHANGED, {
    event: TOOL_DISPATCHER_STORAGE_EVENTS.CONFIRMATION_RESPONSE,
    key: `signal::${TOOL_DISPATCHER_STORAGE_EVENTS.CONFIRMATION_RESPONSE}`,
    value: {
      taskId: 'task_dedupe_echo',
      confirmationId: conf.confirmationId,
      approved: true,
      rememberForSite: true,
    },
  });
  flush();

  // Baseline after approval + next-batch: 1 storage.set, 1 communication.set (clear) + 1 communication.set (page.click_at), 1 task-planner.confirm, 1 confirmation-resolved
  assert.equal(emitted.filter((e) => e.signal === StorageSignalType.SET).length, 1);
  assert.equal(
    emitted.filter(
      (e) =>
        e.signal === CommunicationSignalType.SET &&
        (e.value as { event: string }).event === TOOL_DISPATCHER_STORAGE_EVENTS.CONFIRMATION_REQUIRED,
    ).length,
    1,
  );
  assert.equal(
    emitted.filter(
      (e) =>
        e.signal === CommunicationSignalType.SET &&
        (e.value as { event: string }).event === TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_CALL,
    ).length,
    1,
  );
  assert.equal(
    plannerCommands.filter((c) => c.signal === TaskPlannerSignalType.CONFIRM).length,
    1,
  );
  assert.equal(
    emitted.filter((e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_RESOLVED).length,
    1,
  );

  // Capture parent syncCatalog snapshot ({ ...td.body }), then self-echo identical storage.changed & identical storage.got
  const committedSnapshot = structuredClone(getBody());
  const persistedPermissions = structuredClone(committedSnapshot.sitePermissions);
  assert.equal(
    persistedPermissions['https://portal-realty.example']?.filters?.granted,
    true,
  );

  invokeUcaInput(StorageSignalType.CHANGED, {
    areaName: 'local',
    changes: {
      [TOOL_DISPATCHER_SITE_PERMISSIONS_STORAGE_KEY]: { newValue: persistedPermissions },
    },
  });
  invokeUcaInput(StorageSignalType.GOT, {
    key: TOOL_DISPATCHER_SITE_PERMISSIONS_STORAGE_KEY,
    value: persistedPermissions,
    area: 'local',
    timestamp: Date.now(),
  });
  flush();

  // Simulate parent syncCatalog() merging ({ ...td.body }) after self-echo storage.changed (no cleared slots -> no transitions -> 0 replays)
  const prevBeforeSync = getBody();
  assert.equal(
    areSitePermissionsEqual(prevBeforeSync.sitePermissions, persistedPermissions),
    true,
  );
  dispatchDispositionChanges(
    uca,
    prevBeforeSync as unknown as Record<string, unknown>,
    { ...prevBeforeSync, ...committedSnapshot } as unknown as Record<string, unknown>,
  );

  assert.equal(emitted.filter((e) => e.signal === StorageSignalType.SET).length, 1);
  assert.equal(emitted.filter((e) => e.signal === CommunicationSignalType.SET).length, 2);
  assert.equal(
    plannerCommands.filter((c) => c.signal === TaskPlannerSignalType.CONFIRM).length,
    1,
  );
  assert.equal(
    emitted.filter((e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_RESOLVED).length,
    1,
  );

  // External/different storage.changed update DOES apply
  const externalPermissions = {
    ...persistedPermissions,
    'https://other-portal.example': {
      form_fill: { granted: true, grantedAt: 9999 },
    },
  };
  invokeUcaInput(StorageSignalType.CHANGED, {
    areaName: 'local',
    changes: {
      [TOOL_DISPATCHER_SITE_PERMISSIONS_STORAGE_KEY]: { newValue: externalPermissions },
    },
  });
  flush();
  assert.equal(
    getBody().sitePermissions['https://other-portal.example']?.form_fill?.granted,
    true,
  );

  // External removal (newValue: undefined) DOES reset permissions to {}
  invokeUcaInput(StorageSignalType.CHANGED, {
    areaName: 'local',
    changes: {
      [TOOL_DISPATCHER_SITE_PERMISSIONS_STORAGE_KEY]: { newValue: undefined },
    },
  });
  flush();
  assert.deepEqual(getBody().sitePermissions, {});
});

test('areSitePermissionsEqual compares origins and grant metadata structurally', () => {
  assert.equal(areSitePermissionsEqual({}, {}), true);
  assert.equal(
    areSitePermissionsEqual(
      {
        'https://a.example': {
          filters: { granted: true, grantedAt: 10 },
          form_fill: { granted: true, grantedAt: 20 },
        },
      },
      {
        'https://a.example': {
          form_fill: { granted: true, grantedAt: 20 },
          filters: { granted: true, grantedAt: 10 },
        },
      },
    ),
    true,
  );
  assert.equal(
    areSitePermissionsEqual(
      { 'https://a.example': { filters: { granted: true, grantedAt: 10 } } },
      { 'https://a.example': { filters: { granted: true, grantedAt: 11 } } },
    ),
    false,
  );
  assert.equal(
    areSitePermissionsEqual(
      { 'https://a.example': { filters: { granted: true, grantedAt: 10 } } },
      {},
    ),
    false,
  );
});

test('truncateToMaxWordsAndChars, trimTrailingTruncatedConnector, and buildConfirmationTitle trim connectors only on truncation and keep numbers/short titles intact', () => {
  // Language-agnostic connector trimming on truncation
  assert.equal(
    truncateToMaxWordsAndChars('Buscar el barrio de Azeta en Portugalete', 5, 36),
    'Buscar el barrio de Azeta',
  );
  assert.equal(
    buildConfirmationTitle('Buscar el barrio de Azeta en Portugalete', undefined, 'page.click_at'),
    'Buscar el barrio de Azeta',
  );
  assert.equal(
    truncateToMaxWordsAndChars('Open search results for Bilbao', 4, 36),
    'Open search results',
  );
  assert.equal(
    truncateToMaxWordsAndChars('Open search results for Bilbao', 5, 24),
    'Open search results',
  );
  assert.equal(
    buildConfirmationTitle('Open search results for the city of Bilbao', undefined, 'navigate'),
    'Open search results',
  );
  // Multi-word trailing connectors (e.g. "en el") trimmed iteratively while preserving >= 2 words
  assert.equal(
    truncateToMaxWordsAndChars('Abrir propiedades en el mapa', 4, 36),
    'Abrir propiedades',
  );

  // Numeric trailing tokens are preserved (never matched by /^[\p{L}]{1,3}$/u)
  assert.equal(
    truncateToMaxWordsAndChars('Filtrar por 2 habitaciones', 3, 36),
    'Filtrar por 2',
  );
  assert.equal(
    truncateToMaxWordsAndChars('Filtrar por 2 habitaciones', 5, 20),
    'Filtrar por 2',
  );

  // Non-truncated strings ending in short 1-3 letter tokens remain intact
  assert.equal(truncateToMaxWordsAndChars('Ir a la', 5, 36), 'Ir a la');
  assert.equal(truncateToMaxWordsAndChars('Buscar en', 5, 36), 'Buscar en');
  assert.equal(truncateToMaxWordsAndChars('Abrir PDF', 5, 36), 'Abrir PDF');
  assert.equal(buildConfirmationTitle('Ir a la', undefined, 'navigate'), 'Ir a la');

  // Truncated titles always preserve at least 2 words
  assert.equal(truncateToMaxWordsAndChars('Ver en detalle completo', 2, 36), 'Ver en');
  assert.equal(trimTrailingTruncatedConnector('Ver en'), 'Ver en');
});

test('declaratively strips disallowed null args via stripDisallowedNullArgs while preserving explicitly nullable schema fields across dispatch-task and enqueue-tool', (t) => {
  const clickSchema: PublishedToolDescriptor = {
    ...DEFAULT_TEST_TOOLS['page.click_at'],
    inputSchema: {
      type: 'object',
      properties: {
        x: { type: 'number' },
        y: { type: 'number' },
        eid: { type: 'string' },
        group: { type: 'string' },
      },
    },
  };
  const nullableRatingTool: PublishedToolDescriptor = {
    name: 'rate_saved_property',
    description: 'Rate saved property (nullable rating)',
    inputSchema: {
      type: 'object',
      properties: {
        propertyId: { type: 'string' },
        rating: { anyOf: [{ type: 'number' }, { type: 'null' }] },
        note: { type: ['string', 'null'] },
        tag: { oneOf: [{ type: 'string' }, { type: 'null' }] },
        marker: { type: 'null' },
        optionalLabel: { type: 'string' },
      },
    },
    domain: 'side-panel',
    executor: 'communication',
    resource: 'side-panel',
    readOnly: false,
  };
  const saveUserDataWithSchema: PublishedToolDescriptor = {
    ...DEFAULT_TEST_TOOLS.save_user_data,
    inputSchema: {
      type: 'object',
      properties: {
        collection: { type: 'string' },
        data: { type: 'object' },
        merge: { type: 'boolean' },
      },
    },
  };

  // Direct helper checks including nested object preservation
  assert.deepEqual(
    stripDisallowedNullArgs(
      {
        collection: 'properties',
        data: { id: 'prop_1', notes: null },
        merge: null,
      },
      saveUserDataWithSchema.inputSchema,
    ),
    {
      collection: 'properties',
      data: { id: 'prop_1', notes: null },
    },
  );

  const { planner, emitted, plannerCommands, flush, invokeUcaInput } = createIntegratedHarness({
    toolsByName: {
      ...DEFAULT_TEST_TOOLS,
      'page.click_at': clickSchema,
      rate_saved_property: nullableRatingTool,
      save_user_data: saveUserDataWithSchema,
    },
    sitePermissions: {
      'https://example.com': { page_interaction: { granted: true, grantedAt: 1 } },
    },
  });
  t.after(() => planner.denervate());

  // 1) dispatch-task: page.click_at strips disallowed null args (eid: null, group: null)
  invokeUcaInput(ToolDispatcherSignalType.DISPATCH_TASK, {
    taskId: 'task_strip_null_click',
    goal: 'Click target coordinates',
    actions: [
      {
        tool: 'page.click_at',
        args: { x: 400, y: 300, eid: null, group: null },
      },
    ],
  });
  flush();

  const commitCmd = plannerCommands.find((c) => c.signal === TaskPlannerSignalType.COMMIT);
  assert.ok(commitCmd);
  const committedSteps = (
    commitCmd.value as { steps: Array<{ args: Record<string, unknown> }> }
  ).steps;
  assert.equal(committedSteps.length, 1);
  assert.deepEqual(committedSteps[0].args, { x: 400, y: 300, confirmed: true });
  assert.equal(Object.prototype.hasOwnProperty.call(committedSteps[0].args, 'eid'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(committedSteps[0].args, 'group'), false);

  const pageCall = emitted
    .filter((e) => e.signal === CommunicationSignalType.SET)
    .map((e) => e.value as { event: string; value: { callId: string; args: Record<string, unknown> } })
    .find((p) => p.event === TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_CALL);
  assert.ok(pageCall);
  assert.equal(Object.prototype.hasOwnProperty.call(pageCall.value.args, 'eid'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(pageCall.value.args, 'group'), false);
  assert.equal(pageCall.value.args.x, 400);
  assert.equal(pageCall.value.args.y, 300);

  invokeUcaInput(CommunicationSignalType.CHANGED, {
    event: TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_RESULT,
    key: `signal::${TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_RESULT}`,
    value: {
      callId: pageCall.value.callId,
      action: 'page.click_at',
      ok: true,
      summary: 'Clicked',
      data: { ok: true },
    },
  });
  flush();

  // 2) enqueue-tool: preserves explicitly nullable schema args (rating/note/tag/marker: null) and strips disallowed nulls
  emitted.length = 0;
  plannerCommands.length = 0;
  invokeUcaInput(ToolDispatcherSignalType.ENQUEUE_TOOL, {
    taskId: 'task_preserve_nullable_rating',
    goal: 'Clear rating on saved property',
    tool: 'rate_saved_property',
    args: {
      propertyId: 'prop_99',
      rating: null,
      note: null,
      tag: null,
      marker: null,
      optionalLabel: null,
    },
  });
  flush();

  const enqueueCmd = plannerCommands.find((c) => c.signal === TaskPlannerSignalType.ENQUEUE);
  assert.ok(enqueueCmd);
  const enqueuedStep = (
    enqueueCmd.value as { step: { args: Record<string, unknown> } }
  ).step;
  assert.deepEqual(enqueuedStep.args, {
    propertyId: 'prop_99',
    rating: null,
    note: null,
    tag: null,
    marker: null,
  });
  assert.equal(Object.prototype.hasOwnProperty.call(enqueuedStep.args, 'optionalLabel'), false);

  const sidePanelCall = emitted
    .filter((e) => e.signal === CommunicationSignalType.SET)
    .map((e) => e.value as { event: string; value: { callId: string; args: Record<string, unknown> } })
    .find((p) => p.event === TOOL_DISPATCHER_STORAGE_EVENTS.SIDE_PANEL_CALL);
  assert.ok(sidePanelCall);
  assert.equal(sidePanelCall.value.args.rating, null);
  assert.equal(
    Object.prototype.hasOwnProperty.call(sidePanelCall.value.args, 'optionalLabel'),
    false,
  );
});

test('page_interaction groups page.click_at, page.drag_drop, and page.press_key on same origin, persists rememberForSite, and bypasses with confirmed=true', (t) => {
  const { planner, emitted, flush, invokeUcaInput, getBody } = createIntegratedHarness({
    navigationSession: {
      currentWindowId: 1,
      currentTabId: 42,
      currentUrl: 'https://portal-realty.example/listings',
      currentTitle: 'Listings',
      history: [],
      updatedAt: 100,
    },
  });
  t.after(() => planner.denervate());

  // 1) Open stream with click + drag_drop + press_key on same origin -> 1 grouped page_interaction confirmation
  invokeUcaInput(ToolDispatcherSignalType.ENQUEUE_TOOL, {
    taskId: 'task_page_int_group',
    goal: 'Interact with map and search input',
    stepAim: 'Click listing card',
    language: 'es',
    tool: 'page.click_at',
    args: { x: 120, y: 180 },
  });
  flush();
  invokeUcaInput(ToolDispatcherSignalType.ENQUEUE_TOOL, {
    taskId: 'task_page_int_group',
    goal: 'Interact with map and search input',
    stepAim: 'Pan map area',
    language: 'es',
    tool: 'page.drag_drop',
    args: { fromX: 200, fromY: 200, toX: 350, toY: 240 },
  });
  flush();
  invokeUcaInput(ToolDispatcherSignalType.ENQUEUE_TOOL, {
    taskId: 'task_page_int_group',
    goal: 'Interact with map and search input',
    stepAim: 'Press Enter key',
    language: 'es',
    tool: 'page.press_key',
    args: { key: 'Enter' },
  });
  flush();
  assert.equal(
    emitted.filter((e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_REQUIRED).length,
    0,
  );

  invokeUcaInput(ToolDispatcherSignalType.SEAL_TASK, { taskId: 'task_page_int_group' });
  flush();

  const confSignals = emitted.filter(
    (e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_REQUIRED,
  );
  assert.equal(confSignals.length, 1);
  const conf = confSignals[0].value as ToolDispatcherConfirmationRequired;
  assert.equal(conf.category, 'page_interaction');
  assert.equal(conf.origin, 'https://portal-realty.example');
  assert.equal(conf.rememberable, true);
  assert.ok(conf.rememberVoiceCommand?.endsWith('siempre'));
  assert.deepEqual(conf.summaries, [
    'Click listing card',
    'Pan map area',
    'Press Enter key',
  ]);

  // 2) Approve with rememberForSite: true -> persists page_interaction grant to nhiko:site-permissions
  emitted.length = 0;
  invokeUcaInput(ToolDispatcherSignalType.CONFIRMATION_DECISION, {
    taskId: 'task_page_int_group',
    confirmationId: conf.confirmationId,
    approved: true,
    rememberForSite: true,
    source: 'pip',
  });
  flush();

  const storageSet = emitted.find((e) => e.signal === StorageSignalType.SET);
  assert.ok(storageSet);
  const setPayload = storageSet.value as {
    key: string;
    value: Record<string, Record<string, { granted: boolean; grantedAt: number }>>;
  };
  assert.equal(setPayload.key, TOOL_DISPATCHER_SITE_PERMISSIONS_STORAGE_KEY);
  assert.equal(setPayload.value['https://portal-realty.example']?.page_interaction?.granted, true);
  assert.equal(
    getBody().sitePermissions['https://portal-realty.example']?.page_interaction?.granted,
    true,
  );

  // Settle all 3 steps
  for (const toolName of ['page.click_at', 'page.drag_drop', 'page.press_key'] as const) {
    const call = emitted
      .filter((e) => e.signal === CommunicationSignalType.SET)
      .map((e) => e.value as { event: string; value: { callId: string; args: Record<string, unknown> } })
      .find((p) => p.event === TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_CALL);
    assert.ok(call, `Expected INTERACTION_PAGE_CALL for ${toolName}`);
    assert.equal(call.value.args.confirmed, true);

    emitted.length = 0;
    invokeUcaInput(CommunicationSignalType.CHANGED, {
      event: TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_RESULT,
      key: `signal::${TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_RESULT}`,
      value: {
        callId: call.value.callId,
        action: toolName,
        ok: true,
        summary: `${toolName} ok`,
        data: { ok: true },
      },
    });
    flush();
  }
  assert.equal(
    emitted.filter((e) => e.signal === ToolDispatcherSignalType.TASK_COMPLETED).length,
    1,
  );

  // 3) Subsequent page.click_at, page.drag_drop, page.press_key on same origin bypass confirmation and stamp confirmed: true
  for (const [idx, action] of [
    { tool: 'page.click_at', args: { x: 140, y: 200 } },
    { tool: 'page.drag_drop', args: { fromX: 100, fromY: 100, toX: 200, toY: 200 } },
    { tool: 'page.press_key', args: { key: 'Escape' } },
  ].entries()) {
    emitted.length = 0;
    invokeUcaInput(ToolDispatcherSignalType.DISPATCH_TASK, {
      taskId: `task_page_int_bypass_${idx}`,
      goal: `Bypass ${action.tool}`,
      actions: [action],
    });
    flush();

    assert.equal(
      emitted.filter((e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_REQUIRED).length,
      0,
    );
    const call = emitted
      .filter((e) => e.signal === CommunicationSignalType.SET)
      .map((e) => e.value as { event: string; value: { callId: string; args: Record<string, unknown> } })
      .find((p) => p.event === TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_CALL);
    assert.ok(call);
    assert.equal(call.value.args.confirmed, true);

    invokeUcaInput(CommunicationSignalType.CHANGED, {
      event: TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_RESULT,
      key: `signal::${TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_RESULT}`,
      value: {
        callId: call.value.callId,
        action: action.tool,
        ok: true,
        summary: 'Bypassed ok',
        data: { ok: true },
      },
    });
    flush();
  }
});

test('cross-origin navigate and open_tab require site_access from non-SERP portal and with no active tab, while same-origin stays unblocked', (t) => {
  // 1) Non-SERP portal navigating/opening cross-origin requires site_access:<destOrigin> (rememberable: true)
  const portalHarness = createIntegratedHarness({
    navigationSession: {
      currentWindowId: 1,
      currentTabId: 42,
      currentUrl: 'https://portal-a.example/homes',
      currentTitle: 'Portal A',
      history: [],
      updatedAt: 110,
    },
  });
  t.after(() => portalHarness.planner.denervate());

  portalHarness.invokeUcaInput(ToolDispatcherSignalType.DISPATCH_TASK, {
    taskId: 'task_non_serp_cross_nav',
    goal: 'Navigate to Portal B',
    actions: [{ tool: 'navigate', args: { url: 'https://portal-b.example/listings' } }],
  });
  portalHarness.flush();

  const navConf = portalHarness.emitted.find(
    (e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_REQUIRED,
  )?.value as ToolDispatcherConfirmationRequired | undefined;
  assert.ok(navConf);
  assert.equal(navConf.category, 'site_access');
  assert.equal(navConf.origin, 'https://portal-b.example');
  assert.equal(navConf.rememberable, true);
  assert.equal(
    portalHarness.emitted.filter((e) => e.signal === NavigationSignalType.EXECUTE).length,
    0,
  );

  // Approve with rememberForSite: true -> executes & persists grant
  portalHarness.emitted.length = 0;
  portalHarness.invokeUcaInput(ToolDispatcherSignalType.CONFIRMATION_DECISION, {
    taskId: 'task_non_serp_cross_nav',
    confirmationId: navConf.confirmationId,
    approved: true,
    rememberForSite: true,
    source: 'voice',
  });
  portalHarness.flush();
  assert.equal(
    portalHarness.emitted.filter((e) => e.signal === NavigationSignalType.EXECUTE).length,
    1,
  );
  assert.equal(
    portalHarness.getBody().sitePermissions['https://portal-b.example']?.site_access?.granted,
    true,
  );

  portalHarness.invokeUcaInput(NavigationSignalType.COMPLETED, {
    requestId: 'task_non_serp_cross_nav_step_1_navigate',
    tool: 'navigate',
    summary: 'Navigated to Portal B',
    data: { url: 'https://portal-b.example/listings' },
  });
  portalHarness.flush();

  // Same-origin navigate & open_tab from https://portal-a.example stay unblocked even without sitePermissions
  portalHarness.emitted.length = 0;
  portalHarness.invokeUcaInput(ToolDispatcherSignalType.DISPATCH_TASK, {
    taskId: 'task_same_origin_nav',
    goal: 'Open detail in same portal',
    actions: [
      { tool: 'navigate', args: { url: 'https://portal-a.example/homes/123' } },
      { tool: 'open_tab', args: { url: 'https://portal-a.example/map' } },
    ],
  });
  portalHarness.flush();
  assert.equal(
    portalHarness.emitted.filter((e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_REQUIRED)
      .length,
    0,
  );
  assert.equal(
    portalHarness.emitted.filter((e) => e.signal === NavigationSignalType.EXECUTE).length,
    1,
  );

  // 2) No active HTTP tab (navigationSession: null) -> cross-origin open_tab still requires site_access:<destOrigin>
  const noTabHarness = createIntegratedHarness({
    navigationSession: null,
  });
  t.after(() => noTabHarness.planner.denervate());

  noTabHarness.invokeUcaInput(ToolDispatcherSignalType.DISPATCH_TASK, {
    taskId: 'task_no_tab_open',
    goal: 'Open portal from blank state',
    actions: [{ tool: 'open_tab', args: { url: 'https://portal-c.example/' } }],
  });
  noTabHarness.flush();

  const noTabConf = noTabHarness.emitted.find(
    (e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_REQUIRED,
  )?.value as ToolDispatcherConfirmationRequired | undefined;
  assert.ok(noTabConf);
  assert.equal(noTabConf.category, 'site_access');
  assert.equal(noTabConf.origin, 'https://portal-c.example');
  assert.equal(noTabConf.rememberable, true);
  assert.equal(
    noTabHarness.emitted.filter((e) => e.signal === NavigationSignalType.EXECUTE).length,
    0,
  );
});

test('passive actions (page.scroll, go_back, search, focus_tab, save_user_data) require no confirmation on ungranted origin', (t) => {
  const { planner, emitted, flush, invokeUcaInput } = createIntegratedHarness({
    sitePermissions: {},
    navigationSession: {
      currentWindowId: 1,
      currentTabId: 42,
      currentUrl: 'https://untrusted-portal.example/listings',
      currentTitle: 'Listings',
      history: ['https://untrusted-portal.example/'],
      updatedAt: 120,
    },
  });
  t.after(() => planner.denervate());

  for (const [idx, action] of [
    { tool: 'page.scroll', args: { direction: 'down' } },
    { tool: 'go_back', args: {} },
    { tool: 'search', args: { query: 'pisos bilbao' } },
    { tool: 'focus_tab', args: { tabId: 42 } },
    { tool: 'save_user_data', args: { collection: 'requirements', data: { minRooms: 2 } } },
  ].entries()) {
    emitted.length = 0;
    const taskId = `task_passive_${idx}`;
    invokeUcaInput(ToolDispatcherSignalType.DISPATCH_TASK, {
      taskId,
      goal: `Passive ${action.tool}`,
      actions: [action],
    });
    flush();

    assert.equal(
      emitted.filter((e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_REQUIRED).length,
      0,
      `Expected no confirmation for passive tool ${action.tool}`,
    );

    if (action.tool === 'page.scroll') {
      const call = emitted
        .filter((e) => e.signal === CommunicationSignalType.SET)
        .map((e) => e.value as { event: string; value: { callId: string } })
        .find((p) => p.event === TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_CALL);
      assert.ok(call);
      invokeUcaInput(CommunicationSignalType.CHANGED, {
        event: TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_RESULT,
        key: `signal::${TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_RESULT}`,
        value: { callId: call.value.callId, action: 'page.scroll', ok: true, summary: 'Scrolled', data: {} },
      });
    } else if (action.tool === 'save_user_data') {
      const call = emitted
        .filter((e) => e.signal === CommunicationSignalType.SET)
        .map((e) => e.value as { event: string; value: { callId: string } })
        .find((p) => p.event === TOOL_DISPATCHER_STORAGE_EVENTS.USER_DATA_CALL);
      assert.ok(call);
      invokeUcaInput(CommunicationSignalType.CHANGED, {
        event: TOOL_DISPATCHER_STORAGE_EVENTS.USER_DATA_RESULT,
        key: `signal::${TOOL_DISPATCHER_STORAGE_EVENTS.USER_DATA_RESULT}`,
        value: { callId: call.value.callId, action: 'save_user_data', ok: true, summary: 'Saved', data: {} },
      });
    } else {
      assert.equal(emitted.filter((e) => e.signal === NavigationSignalType.EXECUTE).length, 1);
      invokeUcaInput(NavigationSignalType.COMPLETED, {
        requestId: `${taskId}_step_1_${action.tool}`,
        tool: action.tool,
        summary: 'Completed',
        data: {},
      });
    }
    flush();
  }
});

test('form_submit and delete_user_data always require confirmation and ignore rememberForSite even when all rememberable categories are granted', (t) => {
  const { planner, emitted, flush, invokeUcaInput, getBody } = createIntegratedHarness({
    sitePermissions: {
      'https://trusted-all.example': {
        site_access: { granted: true, grantedAt: 1000 },
        page_interaction: { granted: true, grantedAt: 1000 },
        filters: { granted: true, grantedAt: 1000 },
        form_fill: { granted: true, grantedAt: 1000 },
      },
    },
    navigationSession: {
      currentWindowId: 1,
      currentTabId: 42,
      currentUrl: 'https://trusted-all.example/contact',
      currentTitle: 'Contact',
      history: [],
      updatedAt: 130,
    },
  });
  t.after(() => planner.denervate());

  for (const [idx, action] of [
    { tool: 'page.click_at', args: { x: 200, y: 300, actionCategory: 'form_submit' } },
    { tool: 'page.fill_at', args: { x: 200, y: 340, value: 'Contacto', submit: true } },
    { tool: 'delete_user_data', args: { collection: 'properties', id: 'prop_del_1' } },
  ].entries()) {
    emitted.length = 0;
    const taskId = `task_strict_non_rememberable_${idx}`;
    invokeUcaInput(ToolDispatcherSignalType.DISPATCH_TASK, {
      taskId,
      goal: `Strict confirmation ${action.tool}`,
      actions: [action],
    });
    flush();

    const conf = emitted.find(
      (e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_REQUIRED,
    )?.value as ToolDispatcherConfirmationRequired | undefined;
    assert.ok(conf);
    assert.equal(conf.category, 'form_submit');
    assert.equal(conf.rememberable, false);
    assert.equal(conf.rememberVoiceCommand, undefined);

    emitted.length = 0;
    invokeUcaInput(ToolDispatcherSignalType.CONFIRMATION_DECISION, {
      taskId,
      confirmationId: conf.confirmationId,
      approved: true,
      rememberForSite: true,
      source: 'voice',
    });
    flush();

    assert.equal(emitted.filter((e) => e.signal === StorageSignalType.SET).length, 0);
    assert.equal(getBody().sitePermissions['https://trusted-all.example']?.form_submit, undefined);

    const call = emitted
      .filter((e) => e.signal === CommunicationSignalType.SET)
      .map((e) => e.value as { event: string; value: { callId: string; args: Record<string, unknown> } })
      .find(
        (p) =>
          p.event === TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_CALL ||
          p.event === TOOL_DISPATCHER_STORAGE_EVENTS.USER_DATA_CALL,
      );
    assert.ok(call);
    assert.equal(call.value.args.confirmed, true);

    const resultEvent =
      action.tool === 'delete_user_data'
        ? TOOL_DISPATCHER_STORAGE_EVENTS.USER_DATA_RESULT
        : TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_RESULT;
    invokeUcaInput(CommunicationSignalType.CHANGED, {
      event: resultEvent,
      key: `signal::${resultEvent}`,
      value: {
        callId: call.value.callId,
        action: action.tool,
        ok: true,
        summary: 'Settled',
        data: { ok: true },
      },
    });
    flush();
  }
});

test('capture_visible triggers interaction.page.inspect-viewport on HTTP tab with interaction-page catalog and enriches visual-captured (plus ok:false fallback)', (t) => {
  const { planner, emitted, flush, invokeUcaInput, getBody } = createIntegratedHarness({
    domainTools: {
      'interaction-page': [DEFAULT_TEST_TOOLS['page.click_at']],
    },
    navigationSession: {
      currentWindowId: 1,
      currentTabId: 42,
      currentUrl: 'https://portal-realty.example/listings',
      currentTitle: 'Listings',
      history: [],
      updatedAt: 200,
    },
  });
  t.after(() => planner.denervate());

  // 1) Enriched path: capture_visible -> pendingInspectViewport -> viewport-inspected (ok: true)
  invokeUcaInput(ToolDispatcherSignalType.CAPTURE_VISIBLE, { callId: 'cap_inspect_1' });
  flush();

  emitted.length = 0;
  invokeUcaInput(NavigationSignalType.COMPLETED, {
    requestId: 'cap_inspect_1',
    tool: 'capture_visible',
    summary: 'Captured viewport',
    data: {
      imageDataUrl: 'data:image/jpeg;base64,img_enriched',
      url: 'https://portal-realty.example/listings?page=2',
      title: 'Listings Page 2',
      tabId: 42,
    },
  });
  flush();

  assert.equal(
    emitted.filter((e) => e.signal === ToolDispatcherSignalType.VISUAL_CAPTURED).length,
    0,
  );
  assert.equal(getBody().activeVisualCaptureCallId, null);
  assert.equal(getBody().pendingCapturedVisual?.callId, 'cap_inspect_1');

  const inspectCmd = emitted
    .filter((e) => e.signal === CommunicationSignalType.SET)
    .map((e) => e.value as { event: string; value: { requestId: string; tabId?: number } })
    .find((p) => p.event === TOOL_DISPATCHER_STORAGE_EVENTS.INSPECT_VIEWPORT);
  assert.ok(inspectCmd);
  assert.equal(inspectCmd.value.requestId, 'cap_inspect_1');
  assert.equal(inspectCmd.value.tabId, 42);

  // Unrelated update while inspect-viewport is in flight clears pendingInspectViewport but preserves pendingCapturedVisual
  invokeUcaInput(NavigationSignalType.SESSION_UPDATED, {
    session: {
      currentWindowId: 1,
      currentTabId: 42,
      currentUrl: 'https://portal-realty.example/listings?page=2',
      currentTitle: 'Listings Page 2',
      history: [],
      updatedAt: 205,
    },
  });
  flush();
  assert.equal(getBody().pendingInspectViewport, null);
  assert.equal(getBody().pendingCapturedVisual?.callId, 'cap_inspect_1');

  // Mismatched requestId is ignored
  emitted.length = 0;
  invokeUcaInput(CommunicationSignalType.CHANGED, {
    event: TOOL_DISPATCHER_STORAGE_EVENTS.VIEWPORT_INSPECTED,
    key: `signal::${TOOL_DISPATCHER_STORAGE_EVENTS.VIEWPORT_INSPECTED}`,
    value: {
      requestId: 'wrong_request_id',
      ok: true,
      viewportMap: { controls: [], textExcerpt: 'ignored', hasMedia: false },
      timestamp: Date.now(),
    },
  });
  flush();
  assert.equal(
    emitted.filter((e) => e.signal === ToolDispatcherSignalType.VISUAL_CAPTURED).length,
    0,
  );

  // Matching viewport-inspected enriches tool-dispatcher.visual-captured and clears pendingCapturedVisual
  const mockViewportMap = {
    controls: [{ tag: 'button', text: 'Next', x: 500, y: 800 }],
    textExcerpt: 'Apartments in Bilbao',
    hasMedia: true,
  };
  const mockPageControls = {
    controls: [
      {
        eid: 'e1',
        kind: 'button',
        label: 'Apply',
        docY: 420,
        inViewport: true,
        actionCategory: 'filter',
      },
    ],
  };
  const mockOutline = {
    scrollHeight: 2400,
    viewportHeight: 800,
    sections: [{ heading: 'Results', docY: 120, yPct: 5 }],
  };

  invokeUcaInput(CommunicationSignalType.CHANGED, {
    event: TOOL_DISPATCHER_STORAGE_EVENTS.VIEWPORT_INSPECTED,
    key: `signal::${TOOL_DISPATCHER_STORAGE_EVENTS.VIEWPORT_INSPECTED}`,
    value: {
      requestId: 'cap_inspect_1',
      ok: true,
      url: 'https://portal-realty.example/listings?page=2',
      title: 'Listings Page 2',
      tabId: 42,
      viewportMap: mockViewportMap,
      pageControls: mockPageControls,
      outline: mockOutline,
      timestamp: Date.now(),
    },
  });
  flush();

  const enrichedCaptured = emitted.filter(
    (e) => e.signal === ToolDispatcherSignalType.VISUAL_CAPTURED,
  );
  assert.equal(enrichedCaptured.length, 1);
  const capturedPayload = enrichedCaptured[0].value as ToolDispatcherVisualCaptured;
  assert.equal(capturedPayload.callId, 'cap_inspect_1');
  assert.equal(capturedPayload.imageDataUrl, 'data:image/jpeg;base64,img_enriched');
  assert.deepEqual(capturedPayload.viewportMap, mockViewportMap);
  assert.deepEqual(capturedPayload.pageControls, mockPageControls);
  assert.deepEqual(capturedPayload.outline, mockOutline);
  assert.equal(getBody().pendingCapturedVisual, null);

  // 2) Fallback path: viewport-inspected { ok: false } emits visual-captured with imageDataUrl alone
  emitted.length = 0;
  invokeUcaInput(ToolDispatcherSignalType.CAPTURE_VISIBLE, { callId: 'cap_inspect_fail' });
  flush();
  invokeUcaInput(NavigationSignalType.COMPLETED, {
    requestId: 'cap_inspect_fail',
    tool: 'capture_visible',
    summary: 'Captured viewport',
    data: {
      imageDataUrl: 'data:image/jpeg;base64,img_fallback',
    },
  });
  flush();

  emitted.length = 0;
  invokeUcaInput(CommunicationSignalType.CHANGED, {
    event: TOOL_DISPATCHER_STORAGE_EVENTS.VIEWPORT_INSPECTED,
    key: `signal::${TOOL_DISPATCHER_STORAGE_EVENTS.VIEWPORT_INSPECTED}`,
    value: {
      requestId: 'cap_inspect_fail',
      ok: false,
      viewportMap: { controls: [], textExcerpt: 'ignored', hasMedia: false },
      timestamp: Date.now(),
    },
  });
  flush();

  const fallbackCaptured = emitted.filter(
    (e) => e.signal === ToolDispatcherSignalType.VISUAL_CAPTURED,
  );
  assert.equal(fallbackCaptured.length, 1);
  const fallbackPayload = fallbackCaptured[0].value as ToolDispatcherVisualCaptured;
  assert.equal(fallbackPayload.callId, 'cap_inspect_fail');
  assert.equal(fallbackPayload.imageDataUrl, 'data:image/jpeg;base64,img_fallback');
  assert.equal(fallbackPayload.viewportMap, undefined);
  assert.equal(fallbackPayload.pageControls, undefined);
  assert.equal(fallbackPayload.outline, undefined);
  assert.equal(getBody().pendingCapturedVisual, null);
});

test('page.fill_at with sensitive: true enforces non-rememberable form_submit confirmation even when form_fill is granted', (t) => {
  const { planner, emitted, flush, invokeUcaInput, getBody } = createIntegratedHarness({
    sitePermissions: {
      'https://trusted-form.example': {
        form_fill: { granted: true, grantedAt: 1000 },
        filters: { granted: true, grantedAt: 1000 },
        page_interaction: { granted: true, grantedAt: 1000 },
      },
    },
    navigationSession: {
      currentWindowId: 1,
      currentTabId: 42,
      currentUrl: 'https://trusted-form.example/checkout',
      currentTitle: 'Checkout',
      history: [],
      updatedAt: 210,
    },
  });
  t.after(() => planner.denervate());

  invokeUcaInput(ToolDispatcherSignalType.DISPATCH_TASK, {
    taskId: 'task_sensitive_fill',
    goal: 'Fill contact email field',
    stepAim: 'Enter contact email',
    language: 'es',
    actions: [
      {
        tool: 'page.fill_at',
        args: {
          eid: 'email_1',
          value: 'user@example.com',
          actionCategory: 'form_fill',
          sensitive: true,
        },
      },
    ],
  });
  flush();

  const conf = emitted.find(
    (e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_REQUIRED,
  )?.value as ToolDispatcherConfirmationRequired | undefined;
  assert.ok(conf);
  assert.equal(conf.category, 'form_submit');
  assert.equal(conf.rememberable, false);
  assert.equal(conf.rememberVoiceCommand, undefined);
  assert.equal(
    emitted
      .filter((e) => e.signal === CommunicationSignalType.SET)
      .filter(
        (e) =>
          (e.value as { event?: string }).event ===
          TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_CALL,
      ).length,
    0,
  );

  emitted.length = 0;
  invokeUcaInput(ToolDispatcherSignalType.CONFIRMATION_DECISION, {
    taskId: 'task_sensitive_fill',
    confirmationId: conf.confirmationId,
    approved: true,
    rememberForSite: true,
    source: 'pip',
  });
  flush();

  // Never persists form_submit into sitePermissions even when rememberForSite: true
  assert.equal(emitted.filter((e) => e.signal === StorageSignalType.SET).length, 0);
  assert.equal(getBody().sitePermissions['https://trusted-form.example']?.form_submit, undefined);

  const pageCall = emitted
    .filter((e) => e.signal === CommunicationSignalType.SET)
    .map((e) => e.value as { event: string; value: { callId: string; args: Record<string, unknown> } })
    .find((p) => p.event === TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_CALL);
  assert.ok(pageCall);
  assert.equal(pageCall.value.args.confirmed, true);
  assert.equal(pageCall.value.args.sensitive, true);
});
