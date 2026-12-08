import assert from 'node:assert/strict';
import test from 'node:test';
import { dispatchDispositionChanges } from '@christian-marino-alvarez/uca-core';
import { SignalType as CommunicationSignalType } from '@nhiko/capability-communication/engine/offscreen';
import { SignalType as NavigationSignalType } from '@nhiko/uca-navigation/constants';
import { SignalType as ToolDispatcherSignalType, TOOL_DISPATCHER_STORAGE_EVENTS } from '../src/constants.mjs';
import { OffscreenToolDispatcherUca } from '../src/engine/offscreen.mjs';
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
