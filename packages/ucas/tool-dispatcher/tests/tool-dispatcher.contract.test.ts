import assert from 'node:assert/strict';
import test from 'node:test';
import { dispatchDispositionChanges } from '@christian-marino-alvarez/uca-core';
import { SignalType as CommunicationSignalType } from '@nhiko/capability-communication/engine/offscreen';
import { pageEventSchema } from '@nhiko/capability-interaction-page/schema';
import { TASK_PLANNER_MAX_STEP_DELAY_MS, SignalType as TaskPlannerSignalType } from '@nhiko/capability-task-planner/constants';
import { OffscreenTaskPlanner } from '@nhiko/capability-task-planner/engine/offscreen';
import type { TaskPlannerBody } from '@nhiko/capability-task-planner/types';
import { SignalType as NavigationSignalType } from '@nhiko/uca-navigation/constants';
import {
  SignalType as ToolDispatcherSignalType,
  TOOL_DISPATCHER_MAX_FLOW_STEPS,
  TOOL_DISPATCHER_STORAGE_EVENTS,
} from '../src/constants.mjs';
import { OffscreenToolDispatcherUca } from '../src/engine/offscreen.mjs';
import { toolDispatcherBodySchema } from '../src/schema.mjs';
import type {
  PublishedToolDescriptor,
  ToolDispatcherBody,
  ToolDispatcherConfirmationRequired,
  ToolDispatcherConfirmationResolved,
  ToolDispatcherTaskCancelled,
  ToolDispatcherTaskCompleted,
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
    createIntegratedHarness();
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
    createIntegratedHarness();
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
  const { uca, planner, emitted, flush, invokeUcaInput, getBody } = createIntegratedHarness();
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
    createIntegratedHarness();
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

  // 4) streaming enqueue-tool on SERP also requires confirmation for page.click_at / external navigate / external open_tab
  emitted.length = 0;
  invokeUcaInput(ToolDispatcherSignalType.ENQUEUE_TOOL, {
    taskId: 'task_serp_stream_1',
    goal: 'Enter external listing via stream',
    stepAim: 'Open Portal B',
    tool: 'navigate',
    args: { url: 'https://portal-b.example/homes' },
  });
  flush();

  const streamConf = emitted.find(
    (e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_REQUIRED,
  )?.value as ToolDispatcherConfirmationRequired | undefined;
  assert.ok(streamConf);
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
  invokeUcaInput(ToolDispatcherSignalType.SEAL_TASK, { taskId: 'task_serp_stream_1' });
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

  // Normal real-estate portal page (/es/comprar/viviendas/portugalete) does NOT trigger confirmation on page.click_at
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
  assert.equal(
    portalHarness.emitted.filter(
      (e) => e.signal === ToolDispatcherSignalType.CONFIRMATION_REQUIRED,
    ).length,
    0,
  );
  assert.equal(
    portalHarness.emitted
      .filter((e) => e.signal === CommunicationSignalType.SET)
      .map((e) => e.value as { event: string })
      .filter((p) => p.event === TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_CALL).length,
    1,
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
