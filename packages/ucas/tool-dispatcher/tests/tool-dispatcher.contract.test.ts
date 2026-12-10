import assert from 'node:assert/strict';
import test from 'node:test';
import { dispatchDispositionChanges } from '@christian-marino-alvarez/uca-core';
import { SignalType as CommunicationSignalType } from '@nhiko/capability-communication/engine/offscreen';
import { SignalType as NavigationSignalType } from '@nhiko/uca-navigation/constants';
import { pageEventSchema } from '@nhiko/capability-interaction-page/schema';
import { SignalType as ToolDispatcherSignalType, TOOL_DISPATCHER_STORAGE_EVENTS } from '../src/constants.mjs';
import { OffscreenToolDispatcherUca } from '../src/engine/offscreen.mjs';
import { toolDispatcherBodySchema } from '../src/schema.mjs';
import type { ToolDispatcherBody } from '../src/types.mjs';

function createAsyncHarness(initial: Partial<ToolDispatcherBody> = {}) {
  const uca = new OffscreenToolDispatcherUca();
  let committedBody: ToolDispatcherBody = {
    ready: true,
    domainTools: {},
    toolsByName: {
      'page.click_at': {
        name: 'page.click_at',
        description: 'Click',
        inputSchema: {},
        domain: 'interaction-page',
        executor: 'dispatcher',
        resource: 'page',
        readOnly: false,
      },
    },
    navigationSession: {
      currentWindowId: 1,
      currentTabId: 42,
      currentUrl: 'https://example.com',
      currentTitle: 'Example',
      history: [],
      updatedAt: 1,
    },
    activeTaskId: null,
    activeNavigationStep: null,
    activeVisualCaptureCallId: null,
    activeStorageCall: null,
    pendingStorageQueue: [],
    cancelledCallIds: [],
    pendingToolsFetch: null,
    pendingStorageDispatch: null,
    pendingNavigationExecute: null,
    pendingNavigationCancel: null,
    pendingNavigationGetSession: null,
    pendingNavigationSetSession: null,
    pendingToolsUpdated: null,
    pendingStepCompleted: null,
    pendingVisualCaptured: null,
    pendingVisualCaptureFailed: null,
    pendingPageChanged: null,
    pendingPageEvent: null,
    pendingSessionUpdated: null,
    pendingConfirmationResponse: null,
    pendingFailed: null,
    ...initial,
  };

  const pendingCommits: ToolDispatcherBody[] = [];
  const emitted: Array<{ signal: string; value: unknown }> = [];

  Object.defineProperty(uca, 'body', {
    get: () => committedBody,
    configurable: true,
  });

  (uca as unknown as { updateDisposition: (p: Partial<ToolDispatcherBody>) => void }).updateDisposition = (
    partial,
  ) => {
    // Reproduces uca-core async snapshot semantics: partial merges onto current body snapshot
    // and commits asynchronously after the synchronous tick finishes.
    pendingCommits.push({ ...committedBody, ...partial });
  };

  (uca as unknown as { pulse: (signal: string, value: unknown) => void }).pulse = (signal, value) => {
    emitted.push({ signal, value });
  };

  const flush = () => {
    while (pendingCommits.length > 0) {
      const next = pendingCommits.shift()!;
      const prev = committedBody;
      committedBody = next;
      dispatchDispositionChanges(
        uca,
        prev as unknown as Record<string, unknown>,
        committedBody as unknown as Record<string, unknown>,
      );
    }
  };

  return { uca, emitted, flush, getBody: () => committedBody };
}

test('OffscreenToolDispatcher never replays settled page.click_at when observe-page and capture-visible race in same tick', () => {
  const { uca, emitted, flush, getBody } = createAsyncHarness();
  const privateUca = uca as unknown as {
    handleExecuteBatch: (sig: { value: unknown }) => void;
    onInteractionPageResult: (sig: { value: unknown }) => void;
    handleCaptureVisible: (sig: { value: unknown }) => void;
  };

  // 1. Execute a real page.click_at batch and let it settle
  privateUca.handleExecuteBatch({
    value: {
      taskId: 'turn_1',
      steps: [
        {
          callId: 'call_click_1',
          stepId: 'step_1',
          tool: 'page.click_at',
          args: { x: 250, y: 300 },
        },
      ],
    },
  });
  flush();

  privateUca.onInteractionPageResult({
    value: {
      event: TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_RESULT,
      value: {
        callId: 'call_click_1',
        action: 'page.click_at',
        ok: true,
        summary: 'Clicked target',
        data: { clicked: true },
      },
    },
  });
  flush();

  assert.equal(getBody().pendingStorageDispatch, null);

  emitted.length = 0;

  // 2. Subsequent capture-visible never replays settled page.click_at
  privateUca.handleCaptureVisible({ value: { callId: 'cap_1' } });
  flush();

  const dispatchedTools = emitted
    .filter((item) => item.signal === CommunicationSignalType.SET)
    .map((item) => item.value as { event?: string; value?: { tool?: string } })
    .filter((env) => env.event === TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_CALL)
    .map((env) => env.value?.tool);

  assert.deepEqual(dispatchedTools, []);

  const navExecutes = emitted.filter((item) => item.signal === NavigationSignalType.EXECUTE);
  assert.equal(navExecutes.length, 1);
});

test('OffscreenToolDispatcher forwards interaction.page.event via tool-dispatcher.page-event without replaying settled dispatches', () => {
  const { uca, emitted, flush } = createAsyncHarness();
  const privateUca = uca as unknown as {
    onInteractionPageEvent: (sig: { value: unknown }) => void;
  };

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
        timestamp: Date.now(),
      },
    },
  });
  flush();

  const events = emitted.filter((item) => item.signal === ToolDispatcherSignalType.PAGE_EVENT);
  assert.equal(events.length, 1);
  const dispatches = emitted.filter((item) => item.signal === CommunicationSignalType.SET);
  assert.equal(dispatches.length, 0);
});

test('OffscreenToolDispatcher preserves activeTaskId on keepPersistent cancel and recovers visual capture on navigation.cancelled', () => {
  const { uca, emitted, flush, getBody } = createAsyncHarness({
    activeTaskId: 'turn_save_1',
    activeStorageCall: {
      callId: 'call_save_1',
      stepId: 'step_save_1',
      domain: 'user-data',
      event: TOOL_DISPATCHER_STORAGE_EVENTS.USER_DATA_CALL,
      tool: 'save_user_data',
      args: { collection: 'properties' },
      timestamp: 1,
    },
    toolsByName: {
      save_user_data: {
        name: 'save_user_data',
        description: 'Save user data',
        inputSchema: {},
        domain: 'user-data',
        executor: 'communication',
        resource: 'user-data',
        readOnly: false,
        persistOnCancel: true,
      },
    },
  });
  const privateUca = uca as unknown as {
    handleCancel: (sig: { value: unknown }) => void;
    onUserDataResult: (sig: { value: unknown }) => void;
    handleCaptureVisible: (sig: { value: unknown }) => void;
    handleNavigationCancelled: (sig: { value: unknown }) => void;
  };

  privateUca.handleCancel({ value: { reason: 'barge-in', keepPersistent: true } });
  flush();
  assert.equal(getBody().activeTaskId, 'turn_save_1');
  assert.ok(getBody().activeStorageCall);

  // Missing callId must NOT settle activeStorageCall
  privateUca.onUserDataResult({
    value: {
      event: TOOL_DISPATCHER_STORAGE_EVENTS.USER_DATA_RESULT,
      value: { ok: true, summary: 'No callId' },
    },
  });
  flush();
  assert.ok(getBody().activeStorageCall);

  // Matching callId settles with preserved taskId
  privateUca.onUserDataResult({
    value: {
      event: TOOL_DISPATCHER_STORAGE_EVENTS.USER_DATA_RESULT,
      value: { callId: 'call_save_1', ok: true, summary: 'Saved' },
    },
  });
  flush();
  const stepCompleted = emitted.find(
    (item) => item.signal === ToolDispatcherSignalType.STEP_COMPLETED,
  );
  assert.ok(stepCompleted);
  assert.equal((stepCompleted.value as { taskId: string }).taskId, 'turn_save_1');

  // Visual capture recovery on navigation.cancelled
  emitted.length = 0;
  privateUca.handleCaptureVisible({ value: { callId: 'cap_cancel_1' } });
  flush();
  privateUca.handleNavigationCancelled({ value: { reason: 'tab closed' } });
  flush();
  const capFailed = emitted.find(
    (item) => item.signal === ToolDispatcherSignalType.VISUAL_CAPTURE_FAILED,
  );
  assert.ok(capFailed);
  assert.equal((capFailed.value as { callId: string }).callId, 'cap_cancel_1');
  assert.equal(getBody().activeVisualCaptureCallId, null);
});

test('OffscreenToolDispatcher isolates capture_visible by requestId between capture-visible and execute-batch', () => {
  const { uca, emitted, flush, getBody } = createAsyncHarness({
    toolsByName: {
      capture_visible: {
        name: 'capture_visible',
        description: 'Capture',
        inputSchema: {},
        domain: 'navigation',
        executor: 'navigation',
        readOnly: true,
      },
    },
  });
  const privateUca = uca as unknown as {
    handleExecuteBatch: (sig: { value: unknown }) => void;
    handleCaptureVisible: (sig: { value: unknown }) => void;
    handleNavigationCompleted: (sig: { value: unknown }) => void;
  };

  privateUca.handleExecuteBatch({
    value: {
      taskId: 'turn_cap',
      steps: [{ callId: 'c_cap', stepId: 'step_cap', tool: 'capture_visible', args: {} }],
    },
  });
  flush();
  privateUca.handleCaptureVisible({ value: { callId: 'vis_cap' } });
  flush();

  // Missing requestId is ignored
  privateUca.handleNavigationCompleted({
    value: { tool: 'capture_visible', summary: 'Ignored', data: { imageDataUrl: 'data:image/jpeg;base64,abc' } },
  });
  flush();
  assert.equal(emitted.filter((e) => e.signal === ToolDispatcherSignalType.VISUAL_CAPTURED).length, 0);
  assert.equal(emitted.filter((e) => e.signal === ToolDispatcherSignalType.STEP_COMPLETED).length, 0);

  // Batch step completes as STEP_COMPLETED even though tool === 'capture_visible'
  privateUca.handleNavigationCompleted({
    value: {
      requestId: 'step_cap',
      tool: 'capture_visible',
      summary: 'Batch capture ok',
      data: { imageDataUrl: 'data:image/jpeg;base64,abc' },
    },
  });
  flush();
  assert.equal(emitted.filter((e) => e.signal === ToolDispatcherSignalType.STEP_COMPLETED).length, 1);
  assert.equal(getBody().activeVisualCaptureCallId, 'vis_cap');

  // Visual capture completes as VISUAL_CAPTURED
  privateUca.handleNavigationCompleted({
    value: {
      requestId: 'vis_cap',
      tool: 'capture_visible',
      summary: 'Visual capture ok',
      data: { imageDataUrl: 'data:image/jpeg;base64,xyz' },
    },
  });
  flush();
  assert.equal(emitted.filter((e) => e.signal === ToolDispatcherSignalType.VISUAL_CAPTURED).length, 1);
  assert.equal(getBody().activeVisualCaptureCallId, null);
});

test('OffscreenToolDispatcher translates assisted and user user-data.event envelopes into canonical PageEvent signals', () => {
  const assistedHarness = createAsyncHarness({
    activeTaskId: 'turn_ud_1',
    navigationSession: {
      currentWindowId: 1,
      currentTabId: 42,
      currentUrl: 'https://example.com/listing',
      currentTitle: 'Listing',
      history: [],
      updatedAt: 1,
    },
  });
  const assistedUca = assistedHarness.uca as unknown as {
    onUserDataEvent: (sig: { value: unknown }) => void;
  };
  const now = Date.now();
  assistedUca.onUserDataEvent({
    value: {
      event: TOOL_DISPATCHER_STORAGE_EVENTS.USER_DATA_EVENT,
      value: {
        eventId: 'ud_evt_1',
        collection: 'properties',
        action: 'saved',
        origin: 'assisted',
        summary: 'Saved property prop_1',
        timestamp: now,
      },
    },
  });
  assistedHarness.flush();

  const assistedEvents = assistedHarness.emitted.filter(
    (item) => item.signal === ToolDispatcherSignalType.PAGE_EVENT,
  );
  assert.equal(assistedEvents.length, 1);
  const parsedAssisted = pageEventSchema.parse(assistedEvents[0].value);
  assert.equal(parsedAssisted.eventId, 'ud_evt_1');
  assert.equal(parsedAssisted.eventType, 'storage');
  assert.equal(parsedAssisted.actionHash, 'turn_ud_1');
  assert.equal(parsedAssisted.origin, 'assisted');
  assert.equal(parsedAssisted.tabId, 42);
  assert.equal(parsedAssisted.url, 'https://example.com/listing');
  assert.equal(parsedAssisted.title, 'Listing');
  assert.equal(parsedAssisted.target.eid, 'properties');
  assert.equal(parsedAssisted.target.tag, 'storage');
  assert.equal(parsedAssisted.target.elementType, 'user-data');
  assert.equal(parsedAssisted.target.name, 'properties');
  assert.equal(parsedAssisted.target.text, 'Saved property prop_1');
  assert.deepEqual(parsedAssisted.detail, { collection: 'properties', action: 'saved' });

  // External user mutation ignores concurrent activeTaskId and falls back to eventId & tabId=0 when no tab is open
  const userHarness = createAsyncHarness({
    activeTaskId: 'turn_unrelated',
    navigationSession: null,
  });
  const userUca = userHarness.uca as unknown as {
    onUserDataEvent: (sig: { value: unknown }) => void;
  };
  userUca.onUserDataEvent({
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
    (item) => item.signal === ToolDispatcherSignalType.PAGE_EVENT,
  );
  assert.equal(userEvents.length, 1);
  const parsedUser = pageEventSchema.parse(userEvents[0].value);
  assert.equal(parsedUser.eventId, 'ud_evt_2');
  assert.equal(parsedUser.eventType, 'storage');
  assert.equal(parsedUser.actionHash, 'ud_evt_2');
  assert.equal(parsedUser.origin, 'user');
  assert.equal(parsedUser.tabId, 0);
  assert.equal(parsedUser.url, '');
  assert.equal(parsedUser.title, '');
  assert.deepEqual(parsedUser.detail, { collection: 'requirements', action: 'changed' });
});

test('OffscreenToolDispatcher forwards publish-confirmation with title and voiceCommand and clears confirmation over Communication', () => {
  assert.ok(
    OffscreenToolDispatcherUca.disposition.reactTo?.includes(
      ToolDispatcherSignalType.CLEAR_CONFIRMATION,
    ),
  );
  const clearInput = OffscreenToolDispatcherUca.disposition.inputs?.find(
    (entry) => entry.signal === ToolDispatcherSignalType.CLEAR_CONFIRMATION,
  );
  assert.ok(clearInput);

  const { uca, emitted, flush, getBody } = createAsyncHarness();
  const privateUca = uca as unknown as {
    handlePublishConfirmation: (sig: { value: unknown }) => void;
    handleClearConfirmation: (sig: { value: unknown }) => void;
    handleCaptureVisible: (sig: { value: unknown }) => void;
  };

  // Missing required title / voiceCommand is rejected
  privateUca.handlePublishConfirmation({
    value: {
      taskId: 'task_1',
      confirmationId: 'conf_invalid',
      summary: 'Delete saved item',
      expiresAt: 20_000,
      timestamp: 10_000,
    },
  });
  flush();
  assert.equal(emitted.length, 0);

  // Valid publish-confirmation forwards title and voiceCommand over brain.confirmation-required
  privateUca.handlePublishConfirmation({
    value: {
      taskId: 'task_1',
      confirmationId: 'conf_1',
      title: 'Confirm deletion',
      summary: 'Remove saved property from list',
      voiceCommand: 'confirm delete',
      expiresAt: 20_000,
      timestamp: 10_000,
    },
  });
  flush();

  const activeBodyParse = toolDispatcherBodySchema.safeParse(getBody());
  assert.equal(activeBodyParse.success, true);

  const publishEvents = emitted.filter((item) => item.signal === CommunicationSignalType.SET);
  assert.equal(publishEvents.length, 1);
  assert.deepEqual(publishEvents[0].value, {
    event: TOOL_DISPATCHER_STORAGE_EVENTS.CONFIRMATION_REQUIRED,
    value: {
      taskId: 'task_1',
      confirmationId: 'conf_1',
      title: 'Confirm deletion',
      summary: 'Remove saved property from list',
      voiceCommand: 'confirm delete',
      expiresAt: 20_000,
      timestamp: 10_000,
    },
  });

  // Immediate clear-confirmation with confirmationId overwrites brain.confirmation-required
  emitted.length = 0;
  privateUca.handleClearConfirmation({
    value: {
      confirmationId: 'conf_1',
      timestamp: 11_000,
    },
  });
  flush();

  const clearedBodyParse = toolDispatcherBodySchema.safeParse(getBody());
  assert.equal(clearedBodyParse.success, true);

  const clearWithIdEvents = emitted.filter((item) => item.signal === CommunicationSignalType.SET);
  assert.equal(clearWithIdEvents.length, 1);
  assert.deepEqual(clearWithIdEvents[0].value, {
    event: TOOL_DISPATCHER_STORAGE_EVENTS.CONFIRMATION_REQUIRED,
    value: {
      cleared: true,
      confirmationId: 'conf_1',
      timestamp: 11_000,
    },
  });

  // Clear-confirmation without confirmationId omits optional confirmationId key
  emitted.length = 0;
  privateUca.handleClearConfirmation({
    value: {
      timestamp: 12_000,
    },
  });
  flush();

  const clearWithoutIdEvents = emitted.filter((item) => item.signal === CommunicationSignalType.SET);
  assert.equal(clearWithoutIdEvents.length, 1);
  assert.deepEqual(clearWithoutIdEvents[0].value, {
    event: TOOL_DISPATCHER_STORAGE_EVENTS.CONFIRMATION_REQUIRED,
    value: {
      cleared: true,
      timestamp: 12_000,
    },
  });
  assert.equal(
    'confirmationId' in
      ((clearWithoutIdEvents[0].value as { value: Record<string, unknown> }).value ?? {}),
    false,
  );

  // Subsequent unrelated handler clears pendingStorageDispatch and does not replay confirmation clear
  emitted.length = 0;
  privateUca.handleCaptureVisible({ value: { callId: 'cap_after_clear' } });
  flush();
  assert.equal(getBody().pendingStorageDispatch, null);
  assert.equal(emitted.filter((item) => item.signal === CommunicationSignalType.SET).length, 0);
});
