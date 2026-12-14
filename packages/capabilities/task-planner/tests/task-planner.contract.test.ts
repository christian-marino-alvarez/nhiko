import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_TASK_PLANNER_BODY,
  SignalType,
  TASK_PLANNER_CONFIRMATION_TIMEOUT_MS,
} from '../src/constants.mjs';
import { OffscreenTaskPlanner } from '../src/engine/offscreen.mjs';
import type { TaskPlannerBody } from '../src/types.mjs';

function createTestPlanner(): {
  planner: OffscreenTaskPlanner;
  getBody: () => TaskPlannerBody;
} {
  const planner = new OffscreenTaskPlanner();
  let state: TaskPlannerBody = {
    ...DEFAULT_TASK_PLANNER_BODY,
    streamOpen: false,
    approvedConfirmationGroups: [],
    activeConfirmation: null,
    inFlightSteps: [],
    pendingSteps: [],
    collectedResults: [],
  };
  Object.defineProperty(planner, 'body', {
    get: () => state,
    configurable: true,
  });
  (planner as unknown as { updateDisposition: (patch: Partial<TaskPlannerBody>) => void }).updateDisposition = (
    patch,
  ) => {
    state = { ...state, ...patch };
  };
  (planner as unknown as { pulse: () => void }).pulse = () => {};
  return { planner, getBody: () => state };
}

test('OffscreenTaskPlanner uses 60_000 ms confirmation timeout and emits confirmationTitle with fallback', () => {
  assert.equal(TASK_PLANNER_CONFIRMATION_TIMEOUT_MS, 60_000);

  const { planner, getBody } = createTestPlanner();

  (planner as unknown as { handleCommit: (sig: { value: unknown }) => void }).handleCommit({
    value: {
      taskId: 'task-confirm-1',
      goal: 'Delete requirements',
      steps: [
        {
          id: 'step-1',
          action: 'delete_user_data',
          args: { collection: 'requirements' },
          requiresConfirmation: true,
          confirmationTitle: 'Delete saved requirements',
          confirmationSummary: 'delete_user_data (requirements)',
        },
      ],
    },
  });

  const bodyAfterCommit = getBody();
  assert.equal(bodyAfterCommit.phase, 'awaiting_confirmation');
  assert.ok(bodyAfterCommit.pendingConfirmation?.confirmationId);
  assert.equal(bodyAfterCommit.pendingConfirmation?.title, 'Delete saved requirements');
  assert.equal(bodyAfterCommit.pendingConfirmation?.summary, 'delete_user_data (requirements)');
  assert.equal(
    bodyAfterCommit.pendingConfirmation.expiresAt - bodyAfterCommit.pendingConfirmation.timestamp,
    60_000,
  );
  assert.equal(bodyAfterCommit.pendingNextBatch, null);

  (planner as unknown as { handleConfirm: (sig: { value: unknown }) => void }).handleConfirm({
    value: {
      taskId: 'task-confirm-1',
      confirmationId: bodyAfterCommit.pendingConfirmation.confirmationId,
    },
  });

  const bodyAfterConfirm = getBody();
  assert.equal(bodyAfterConfirm.phase, 'executing');
  assert.equal(bodyAfterConfirm.pendingConfirmation, null);
  assert.equal(bodyAfterConfirm.pendingNextBatch?.steps[0]?.args.confirmed, true);
  assert.equal(bodyAfterConfirm.pendingNextBatch?.steps[0]?.requiresConfirmation, false);

  planner.denervate();
});

test('OffscreenTaskPlanner falls back confirmation title to confirmationSummary and action', () => {
  const { planner, getBody } = createTestPlanner();

  (planner as unknown as { handleCommit: (sig: { value: unknown }) => void }).handleCommit({
    value: {
      taskId: 'task-fallback-summary',
      goal: 'Submit form',
      steps: [
        {
          id: 'step-1',
          action: 'page.fill_at',
          args: { x: 400, y: 220, value: 'Ana', submit: true },
          requiresConfirmation: true,
          confirmationSummary: 'Submit contact form',
        },
      ],
    },
  });

  assert.equal(getBody().pendingConfirmation?.title, 'Submit contact form');

  (planner as unknown as { handleCommit: (sig: { value: unknown }) => void }).handleCommit({
    value: {
      taskId: 'task-fallback-action',
      goal: 'Delete item',
      steps: [
        {
          id: 'step-1',
          action: 'delete_user_data',
          args: { collection: 'properties' },
          requiresConfirmation: true,
        },
      ],
    },
  });

  assert.equal(getBody().pendingConfirmation?.title, 'delete_user_data');
  assert.equal(getBody().pendingConfirmation?.summary, 'delete_user_data');

  planner.denervate();
});

test('OffscreenTaskPlanner cancels cleanly on reject without dispatching batch', () => {
  const { planner, getBody } = createTestPlanner();

  (planner as unknown as { handleCommit: (sig: { value: unknown }) => void }).handleCommit({
    value: {
      taskId: 'task-reject-1',
      goal: 'Submit form',
      steps: [
        {
          id: 'step-1',
          action: 'page.fill_at',
          args: { x: 400, y: 220, value: 'Ana', submit: true },
          requiresConfirmation: true,
          confirmationSummary: 'page.fill_at (submit)',
        },
      ],
    },
  });

  const pendingConf = getBody().pendingConfirmation;
  assert.ok(pendingConf?.confirmationId);
  assert.equal(pendingConf.title, 'page.fill_at (submit)');

  (planner as unknown as { handleReject: (sig: { value: unknown }) => void }).handleReject({
    value: {
      taskId: 'task-reject-1',
      confirmationId: pendingConf.confirmationId,
      reason: 'rejected_by_user',
    },
  });

  const bodyAfterReject = getBody();
  assert.equal(bodyAfterReject.phase, 'idle');
  assert.equal(bodyAfterReject.pendingConfirmation, null);
  assert.equal(bodyAfterReject.pendingNextBatch, null);
  assert.equal(bodyAfterReject.pendingCancelled?.taskId, 'task-reject-1');
  assert.equal(bodyAfterReject.pendingCancelled?.reason, 'rejected_by_user');
  assert.equal(SignalType.CONFIRMATION_REQUIRED, 'task-planner.confirmation-required');

  planner.denervate();
});

test('OffscreenTaskPlanner.denervate() clears pending confirmation timer cleanly', () => {
  const originalSetTimeout = globalThis.setTimeout;
  const originalClearTimeout = globalThis.clearTimeout;
  const activeTimers = new Set<ReturnType<typeof setTimeout>>();

  globalThis.setTimeout = ((...args: Parameters<typeof setTimeout>) => {
    const id = originalSetTimeout(...args);
    activeTimers.add(id);
    return id;
  }) as typeof setTimeout;

  globalThis.clearTimeout = ((id?: ReturnType<typeof setTimeout>) => {
    if (id !== undefined) {
      activeTimers.delete(id);
    }
    return originalClearTimeout(id);
  }) as typeof clearTimeout;

  const bus = new EventTarget();
  const planner = new OffscreenTaskPlanner();

  try {
    planner.innervate(bus);
    bus.dispatchEvent(
      new CustomEvent(SignalType.COMMIT, {
        detail: {
          property: SignalType.COMMIT,
          source: 'test-harness',
          value: {
            taskId: 'task-denervate-1',
            goal: 'Confirm action before teardown',
            steps: [
              {
                id: 'step-1',
                action: 'delete_user_data',
                args: { collection: 'requirements' },
                requiresConfirmation: true,
                confirmationTitle: 'Delete criteria',
                confirmationSummary: 'Delete all saved criteria',
              },
            ],
          },
          timestamp: Date.now(),
        },
        bubbles: true,
      }),
    );

    assert.equal(activeTimers.size, 1);

    planner.denervate();

    assert.equal(activeTimers.size, 0);
  } finally {
    for (const timer of activeTimers) {
      originalClearTimeout(timer);
    }
    globalThis.setTimeout = originalSetTimeout;
    globalThis.clearTimeout = originalClearTimeout;
  }
});

function emitPlannerSignal(bus: EventTarget, signal: string, value: unknown): void {
  bus.dispatchEvent(
    new CustomEvent(signal, {
      detail: {
        property: signal,
        source: 'test-harness',
        value,
        timestamp: Date.now(),
      },
      bubbles: true,
    }),
  );
}

function collectPlannerEvents(bus: EventTarget): {
  nextBatches: Array<{ taskId: string; goal: string; steps: Array<{ id: string; args: Record<string, unknown> }> }>;
  confirmations: Array<{
    taskId: string;
    confirmationId: string;
    title: string;
    summary: string;
    summaries?: string[];
    confirmationGroup?: string;
  }>;
  completions: Array<{ taskId: string; status: string; results: Array<{ stepId: string; ok: boolean }> }>;
  cancellations: Array<{ taskId: string; reason?: string }>;
} {
  const nextBatches: Array<{ taskId: string; goal: string; steps: Array<{ id: string; args: Record<string, unknown> }> }> = [];
  const confirmations: Array<{
    taskId: string;
    confirmationId: string;
    title: string;
    summary: string;
    summaries?: string[];
    confirmationGroup?: string;
  }> = [];
  const completions: Array<{ taskId: string; status: string; results: Array<{ stepId: string; ok: boolean }> }> = [];
  const cancellations: Array<{ taskId: string; reason?: string }> = [];

  bus.addEventListener(SignalType.NEXT_BATCH, (event) => {
    const detail = (event as CustomEvent<{ value: (typeof nextBatches)[number] }>).detail;
    nextBatches.push(detail.value);
  });
  bus.addEventListener(SignalType.CONFIRMATION_REQUIRED, (event) => {
    const detail = (event as CustomEvent<{ value: (typeof confirmations)[number] }>).detail;
    confirmations.push(detail.value);
  });
  bus.addEventListener(SignalType.COMPLETED, (event) => {
    const detail = (event as CustomEvent<{ value: (typeof completions)[number] }>).detail;
    completions.push(detail.value);
  });
  bus.addEventListener(SignalType.CANCELLED, (event) => {
    const detail = (event as CustomEvent<{ value: (typeof cancellations)[number] }>).detail;
    cancellations.push(detail.value);
  });

  return { nextBatches, confirmations, completions, cancellations };
}

test('OffscreenTaskPlanner dispatches parallel non-conflicting enqueued steps and continues idle open streams', () => {
  const bus = new EventTarget();
  const planner = new OffscreenTaskPlanner();
  const events = collectPlannerEvents(bus);
  planner.innervate(bus);

  emitPlannerSignal(bus, SignalType.ENQUEUE, {
    taskId: 'stream-parallel-1',
    goal: 'Inspect tabs',
    step: { id: 's1', action: 'page.read', args: {}, resource: 'tab:1', mutates: false },
  });
  emitPlannerSignal(bus, SignalType.ENQUEUE, {
    taskId: 'stream-parallel-1',
    goal: 'Inspect tabs',
    step: { id: 's2', action: 'page.read', args: {}, resource: 'tab:1', mutates: false },
  });
  emitPlannerSignal(bus, SignalType.ENQUEUE, {
    taskId: 'stream-parallel-1',
    goal: 'Inspect tabs',
    step: { id: 's3', action: 'page.click', args: {}, resource: 'tab:2', mutates: true },
  });

  assert.equal(events.nextBatches.length, 3);
  assert.deepEqual(
    events.nextBatches.map((b) => b.steps.map((s) => s.id)),
    [['s1'], ['s2'], ['s3']],
  );
  assert.equal(planner.body?.streamOpen, true);
  assert.equal(planner.body?.inFlightSteps.length, 3);
  assert.equal(planner.body?.pendingSteps.length, 0);

  emitPlannerSignal(bus, SignalType.RECORD_RESULT, {
    taskId: 'stream-parallel-1',
    stepId: 's1',
    action: 'page.read',
    ok: true,
    summary: 'read 1',
  });
  emitPlannerSignal(bus, SignalType.RECORD_RESULT, {
    taskId: 'stream-parallel-1',
    stepId: 's2',
    action: 'page.read',
    ok: true,
    summary: 'read 2',
  });
  emitPlannerSignal(bus, SignalType.RECORD_RESULT, {
    taskId: 'stream-parallel-1',
    stepId: 's3',
    action: 'page.click',
    ok: true,
    summary: 'clicked 3',
  });

  assert.equal(events.completions.length, 0);
  assert.equal(planner.body?.phase, 'executing');
  assert.equal(planner.body?.streamOpen, true);
  assert.equal(planner.body?.collectedResults.length, 3);

  emitPlannerSignal(bus, SignalType.ENQUEUE, {
    taskId: 'stream-parallel-1',
    goal: 'Inspect tabs',
    step: { id: 's4', action: 'page.scroll', args: {}, resource: 'tab:2', mutates: true },
  });

  assert.equal(events.nextBatches.length, 4);
  assert.equal(events.nextBatches[3]?.steps[0]?.id, 's4');
  assert.equal(planner.body?.collectedResults.length, 3);

  emitPlannerSignal(bus, SignalType.RECORD_RESULT, {
    taskId: 'stream-parallel-1',
    stepId: 's4',
    action: 'page.scroll',
    ok: true,
    summary: 'scrolled 4',
  });
  assert.equal(events.completions.length, 0);

  emitPlannerSignal(bus, SignalType.SEAL, { taskId: 'stream-parallel-1' });
  assert.equal(events.completions.length, 1);
  assert.equal(events.completions[0]?.status, 'completed');
  assert.equal(events.completions[0]?.results.length, 4);
  assert.equal(planner.body?.streamOpen, false);

  planner.denervate();
});

test('OffscreenTaskPlanner queues conflicting enqueued steps in FIFO order until in-flight clears', () => {
  const bus = new EventTarget();
  const planner = new OffscreenTaskPlanner();
  const events = collectPlannerEvents(bus);
  planner.innervate(bus);

  emitPlannerSignal(bus, SignalType.ENQUEUE, {
    taskId: 'stream-conflict-1',
    goal: 'Sequential DOM edits',
    step: { id: 's1', action: 'page.fill', args: {}, resource: 'tab:1', mutates: true, mutex: 'dom' },
  });
  emitPlannerSignal(bus, SignalType.ENQUEUE, {
    taskId: 'stream-conflict-1',
    goal: 'Sequential DOM edits',
    step: { id: 's2', action: 'page.read', args: {}, resource: 'tab:1', mutates: false },
  });
  emitPlannerSignal(bus, SignalType.ENQUEUE, {
    taskId: 'stream-conflict-1',
    goal: 'Sequential DOM edits',
    step: { id: 's3', action: 'user-data.save', args: {}, resource: 'storage', mutates: true },
  });

  assert.equal(events.nextBatches.length, 1);
  assert.deepEqual(
    planner.body?.inFlightSteps.map((s) => s.id),
    ['s1'],
  );
  assert.deepEqual(
    planner.body?.pendingSteps.map((s) => s.id),
    ['s2', 's3'],
  );

  emitPlannerSignal(bus, SignalType.RECORD_RESULT, {
    taskId: 'stream-conflict-1',
    stepId: 's1',
    action: 'page.fill',
    ok: true,
    summary: 'filled',
  });

  assert.equal(events.nextBatches.length, 2);
  assert.deepEqual(
    events.nextBatches[1]?.steps.map((s) => s.id),
    ['s2', 's3'],
  );
  assert.equal(planner.body?.pendingSteps.length, 0);

  emitPlannerSignal(bus, SignalType.SEAL, { taskId: 'stream-conflict-1' });
  assert.equal(events.completions.length, 0);
  assert.equal(planner.body?.streamOpen, false);

  emitPlannerSignal(bus, SignalType.RECORD_RESULT, {
    taskId: 'stream-conflict-1',
    stepId: 's2',
    action: 'page.read',
    ok: true,
    summary: 'read',
  });
  emitPlannerSignal(bus, SignalType.RECORD_RESULT, {
    taskId: 'stream-conflict-1',
    stepId: 's3',
    action: 'user-data.save',
    ok: true,
    summary: 'saved',
  });

  assert.equal(events.completions.length, 1);
  assert.equal(events.completions[0]?.status, 'completed');
  assert.equal(events.completions[0]?.results.length, 3);

  planner.denervate();
});

test('OffscreenTaskPlanner preserves activeConfirmation across enqueue and seal and honors confirm/reject', () => {
  const bus = new EventTarget();
  const planner = new OffscreenTaskPlanner();
  const events = collectPlannerEvents(bus);
  planner.innervate(bus);

  emitPlannerSignal(bus, SignalType.ENQUEUE, {
    taskId: 'stream-confirm-1',
    goal: 'Submit and log',
    step: { id: 's0', action: 'page.read', args: {}, mutex: 'dom' },
  });
  emitPlannerSignal(bus, SignalType.ENQUEUE, {
    taskId: 'stream-confirm-1',
    goal: 'Submit and log',
    step: {
      id: 's1',
      action: 'page.fill_at',
      args: { value: 'Ana', submit: true },
      mutex: 'dom',
      requiresConfirmation: true,
      confirmationTitle: 'Submit contact form',
      confirmationSummary: 'Submit contact form',
    },
  });
  assert.equal(events.confirmations.length, 0);

  emitPlannerSignal(bus, SignalType.RECORD_RESULT, {
    taskId: 'stream-confirm-1',
    stepId: 's0',
    action: 'page.read',
    ok: true,
    summary: 'read',
  });

  assert.equal(events.confirmations.length, 1);
  const confirmationId = events.confirmations[0].confirmationId;
  assert.equal(planner.body?.phase, 'awaiting_confirmation');
  assert.equal(planner.body?.activeConfirmation?.confirmationId, confirmationId);
  assert.equal(planner.body?.pendingConfirmation?.confirmationId, confirmationId);

  emitPlannerSignal(bus, SignalType.ENQUEUE, {
    taskId: 'stream-confirm-1',
    goal: 'Submit and log',
    step: { id: 's2', action: 'page.read', args: {} },
  });

  assert.equal(events.confirmations.length, 1);
  assert.equal(planner.body?.phase, 'awaiting_confirmation');
  assert.equal(planner.body?.activeConfirmation?.confirmationId, confirmationId);
  assert.equal(planner.body?.pendingConfirmation, null);
  assert.deepEqual(
    planner.body?.pendingSteps.map((s) => s.id),
    ['s2'],
  );

  emitPlannerSignal(bus, SignalType.SEAL, { taskId: 'stream-confirm-1' });

  assert.equal(events.confirmations.length, 1);
  assert.equal(events.completions.length, 0);
  assert.equal(planner.body?.streamOpen, false);
  assert.equal(planner.body?.phase, 'awaiting_confirmation');
  assert.equal(planner.body?.activeConfirmation?.confirmationId, confirmationId);
  assert.equal(planner.body?.pendingConfirmation, null);

  emitPlannerSignal(bus, SignalType.CONFIRM, {
    taskId: 'stream-confirm-1',
    confirmationId,
  });

  assert.equal(planner.body?.phase, 'executing');
  assert.equal(planner.body?.activeConfirmation, null);
  assert.equal(events.nextBatches.length, 2);
  assert.equal(events.nextBatches[1]?.steps[0]?.args.confirmed, true);

  emitPlannerSignal(bus, SignalType.RECORD_RESULT, {
    taskId: 'stream-confirm-1',
    stepId: 's1',
    action: 'page.fill_at',
    ok: true,
    summary: 'submitted',
  });
  assert.equal(events.nextBatches.length, 3);
  assert.equal(events.nextBatches[2]?.steps[0]?.id, 's2');

  emitPlannerSignal(bus, SignalType.RECORD_RESULT, {
    taskId: 'stream-confirm-1',
    stepId: 's2',
    action: 'page.read',
    ok: true,
    summary: 'read after submit',
  });
  assert.equal(events.completions.length, 1);
  assert.equal(events.completions[0]?.status, 'completed');
  assert.equal(events.completions[0]?.results.length, 3);

  emitPlannerSignal(bus, SignalType.ENQUEUE, {
    taskId: 'stream-reject-2',
    goal: 'Delete item',
    step: { id: 'r0', action: 'page.read', args: {}, mutex: 'dom' },
  });
  emitPlannerSignal(bus, SignalType.ENQUEUE, {
    taskId: 'stream-reject-2',
    goal: 'Delete item',
    step: {
      id: 'r1',
      action: 'delete_user_data',
      args: { collection: 'properties' },
      mutex: 'dom',
      requiresConfirmation: true,
      confirmationTitle: 'Delete property',
    },
  });
  emitPlannerSignal(bus, SignalType.RECORD_RESULT, {
    taskId: 'stream-reject-2',
    stepId: 'r0',
    action: 'page.read',
    ok: true,
    summary: 'read',
  });
  const rejectConfirmationId = events.confirmations[1].confirmationId;

  emitPlannerSignal(bus, SignalType.ENQUEUE, {
    taskId: 'stream-reject-2',
    goal: 'Delete item',
    step: { id: 'r2', action: 'page.read', args: {} },
  });
  emitPlannerSignal(bus, SignalType.SEAL, { taskId: 'stream-reject-2' });

  assert.equal(planner.body?.activeConfirmation?.confirmationId, rejectConfirmationId);
  assert.equal(planner.body?.pendingConfirmation, null);

  emitPlannerSignal(bus, SignalType.REJECT, {
    taskId: 'stream-reject-2',
    confirmationId: rejectConfirmationId,
    reason: 'rejected_by_user',
  });

  assert.equal(events.cancellations.length, 1);
  assert.equal(events.cancellations[0]?.taskId, 'stream-reject-2');
  assert.equal(events.cancellations[0]?.reason, 'rejected_by_user');
  assert.equal(planner.body?.phase, 'idle');
  assert.equal(planner.body?.activeConfirmation, null);
  assert.equal(planner.body?.pendingConfirmation, null);
  assert.equal(planner.body?.streamOpen, false);

  planner.denervate();
});

test('OffscreenTaskPlanner short-circuits on failure and drops late enqueue and seal', () => {
  const bus = new EventTarget();
  const planner = new OffscreenTaskPlanner();
  const events = collectPlannerEvents(bus);
  planner.innervate(bus);

  emitPlannerSignal(bus, SignalType.ENQUEUE, {
    taskId: 'stream-fail-1',
    goal: 'Run parallel and fail fast',
    step: { id: 'f1', action: 'page.read', args: {}, resource: 'tab:1', mutates: true },
  });
  emitPlannerSignal(bus, SignalType.ENQUEUE, {
    taskId: 'stream-fail-1',
    goal: 'Run parallel and fail fast',
    step: { id: 'f2', action: 'page.read', args: {}, resource: 'tab:2', mutates: true },
  });
  emitPlannerSignal(bus, SignalType.ENQUEUE, {
    taskId: 'stream-fail-1',
    goal: 'Run parallel and fail fast',
    step: { id: 'f3', action: 'page.click', args: {}, resource: 'tab:1', mutates: true },
  });

  assert.equal(events.nextBatches.length, 2);
  assert.equal(planner.body?.pendingSteps.length, 1);

  emitPlannerSignal(bus, SignalType.RECORD_RESULT, {
    taskId: 'stream-fail-1',
    stepId: 'f1',
    action: 'page.read',
    ok: false,
    summary: 'failed tab 1',
  });

  assert.equal(planner.body?.streamOpen, false);
  assert.equal(planner.body?.pendingSteps.length, 0);
  assert.equal(planner.body?.inFlightSteps.length, 1);
  assert.equal(events.completions.length, 0);

  emitPlannerSignal(bus, SignalType.ENQUEUE, {
    taskId: 'stream-fail-1',
    goal: 'Run parallel and fail fast',
    step: { id: 'f4', action: 'page.read', args: {}, resource: 'tab:3', mutates: true },
  });
  emitPlannerSignal(bus, SignalType.SEAL, { taskId: 'stream-fail-1' });

  assert.equal(events.nextBatches.length, 2);
  assert.equal(planner.body?.inFlightSteps.length, 1);
  assert.equal(planner.body?.pendingSteps.length, 0);

  emitPlannerSignal(bus, SignalType.RECORD_RESULT, {
    taskId: 'stream-fail-1',
    stepId: 'f2',
    action: 'page.read',
    ok: true,
    summary: 'ok tab 2',
  });

  assert.equal(events.completions.length, 1);
  assert.equal(events.completions[0]?.status, 'failed');
  assert.equal(events.completions[0]?.results.length, 2);
  assert.equal(planner.body?.streamOpen, false);

  emitPlannerSignal(bus, SignalType.ENQUEUE, {
    taskId: 'stream-fail-1',
    goal: 'Run parallel and fail fast',
    step: { id: 'f5', action: 'page.read', args: {}, resource: 'tab:4', mutates: true },
  });
  assert.equal(planner.body?.phase, 'completed');
  assert.equal(events.nextBatches.length, 2);

  planner.denervate();
});

test('OffscreenTaskPlanner seal emits empty when drained with zero results and completed otherwise', () => {
  const { planner, getBody } = createTestPlanner();

  (planner as unknown as { updateDisposition: (patch: Partial<TaskPlannerBody>) => void }).updateDisposition({
    taskId: 'stream-empty-1',
    goal: 'No-op stream',
    phase: 'executing',
    streamOpen: true,
    inFlightSteps: [],
    pendingSteps: [],
    collectedResults: [],
    stagedDelayedBatch: null,
  });

  (planner as unknown as { handleSeal: (sig: { value: unknown }) => void }).handleSeal({
    value: { taskId: 'stream-empty-1' },
  });

  const emptyBody = getBody();
  assert.equal(emptyBody.phase, 'completed');
  assert.equal(emptyBody.streamOpen, false);
  assert.equal(emptyBody.activeConfirmation, null);
  assert.equal(emptyBody.pendingCompleted?.status, 'empty');
  assert.equal(emptyBody.pendingCompleted?.results.length, 0);

  const bus = new EventTarget();
  const busPlanner = new OffscreenTaskPlanner();
  const events = collectPlannerEvents(bus);
  busPlanner.innervate(bus);

  emitPlannerSignal(bus, SignalType.ENQUEUE, {
    taskId: 'stream-seal-completed-1',
    goal: 'Single step stream',
    step: { id: 'c1', action: 'page.read', args: {} },
  });
  emitPlannerSignal(bus, SignalType.RECORD_RESULT, {
    taskId: 'stream-seal-completed-1',
    stepId: 'c1',
    action: 'page.read',
    ok: true,
    summary: 'done',
  });
  assert.equal(events.completions.length, 0);

  emitPlannerSignal(bus, SignalType.SEAL, { taskId: 'stream-seal-completed-1' });
  assert.equal(events.completions.length, 1);
  assert.equal(events.completions[0]?.status, 'completed');
  assert.equal(events.completions[0]?.results.length, 1);

  emitPlannerSignal(bus, SignalType.SEAL, { taskId: 'stream-seal-completed-1' });
  emitPlannerSignal(bus, SignalType.ENQUEUE, {
    taskId: 'stream-seal-completed-1',
    goal: 'Single step stream',
    step: { id: 'c2', action: 'page.read', args: {} },
  });
  assert.equal(events.completions.length, 1);
  assert.equal(events.nextBatches.length, 1);

  busPlanner.denervate();
  planner.denervate();
});

test('OffscreenTaskPlanner handles immediate failure, new-task enqueue, and seal during staged delay', async () => {
  const bus = new EventTarget();
  const planner = new OffscreenTaskPlanner();
  const events = collectPlannerEvents(bus);
  planner.innervate(bus);

  emitPlannerSignal(bus, SignalType.ENQUEUE, {
    taskId: 'stream-single-fail',
    goal: 'Single fail',
    step: { id: 'sf1', action: 'page.click', args: {} },
  });
  emitPlannerSignal(bus, SignalType.RECORD_RESULT, {
    taskId: 'stream-single-fail',
    stepId: 'sf1',
    action: 'page.click',
    ok: false,
    summary: 'boom',
  });

  assert.equal(events.completions.length, 1);
  assert.equal(events.completions[0]?.status, 'failed');
  assert.equal(planner.body?.streamOpen, false);

  emitPlannerSignal(bus, SignalType.ENQUEUE, {
    taskId: 'stream-delayed-1',
    goal: 'Delayed step then seal',
    step: { id: 'd1', action: 'page.scroll', args: {}, delayMs: 25 },
  });
  assert.equal(events.nextBatches.length, 1);
  assert.ok(planner.body?.stagedDelayedBatch);
  assert.equal(planner.body?.streamOpen, true);

  emitPlannerSignal(bus, SignalType.SEAL, { taskId: 'stream-delayed-1' });
  assert.equal(planner.body?.streamOpen, false);
  assert.equal(events.completions.length, 1);
  assert.ok(planner.body?.stagedDelayedBatch);

  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.equal(events.nextBatches.length, 2);
  assert.equal(events.nextBatches[1]?.steps[0]?.id, 'd1');

  emitPlannerSignal(bus, SignalType.RECORD_RESULT, {
    taskId: 'stream-delayed-1',
    stepId: 'd1',
    action: 'page.scroll',
    ok: true,
    summary: 'scrolled',
  });
  assert.equal(events.completions.length, 2);
  assert.equal(events.completions[1]?.status, 'completed');

  planner.denervate();
});

test('OffscreenTaskPlanner enforces confirmation expiry via activeConfirmation after enqueue and seal, and resets streamOpen on commit/cancel', () => {
  const { planner, getBody } = createTestPlanner();

  (planner as unknown as { handleEnqueue: (sig: { value: unknown }) => void }).handleEnqueue({
    value: {
      taskId: 'stream-exp-1',
      goal: 'Confirm then expire',
      step: { id: 'e0', action: 'page.read', args: {}, mutex: 'dom' },
    },
  });
  (planner as unknown as { handleEnqueue: (sig: { value: unknown }) => void }).handleEnqueue({
    value: {
      taskId: 'stream-exp-1',
      goal: 'Confirm then expire',
      step: {
        id: 'e1',
        action: 'delete_user_data',
        args: { collection: 'requirements' },
        mutex: 'dom',
        requiresConfirmation: true,
        confirmationTitle: 'Delete requirements',
      },
    },
  });
  (planner as unknown as { handleRecordResult: (sig: { value: unknown }) => void }).handleRecordResult({
    value: {
      taskId: 'stream-exp-1',
      stepId: 'e0',
      action: 'page.read',
      ok: true,
      summary: 'read',
    },
  });

  const confirmationId = getBody().activeConfirmation?.confirmationId ?? '';
  assert.ok(confirmationId);

  (planner as unknown as { handleEnqueue: (sig: { value: unknown }) => void }).handleEnqueue({
    value: {
      taskId: 'stream-exp-1',
      goal: 'Confirm then expire',
      step: { id: 'e2', action: 'page.read', args: {} },
    },
  });
  (planner as unknown as { handleSeal: (sig: { value: unknown }) => void }).handleSeal({
    value: { taskId: 'stream-exp-1' },
  });

  assert.equal(getBody().pendingConfirmation, null);
  assert.equal(getBody().activeConfirmation?.confirmationId, confirmationId);
  assert.equal(getBody().streamOpen, false);

  (planner as unknown as { triggerConfirmationExpired: (t: string, c: string) => void }).triggerConfirmationExpired(
    'stream-exp-1',
    confirmationId,
  );

  assert.equal(getBody().phase, 'idle');
  assert.equal(getBody().activeConfirmation, null);
  assert.equal(getBody().pendingConfirmation, null);
  assert.equal(getBody().pendingCancelled?.reason, 'confirmation_timeout');

  (planner as unknown as { handleEnqueue: (sig: { value: unknown }) => void }).handleEnqueue({
    value: {
      taskId: 'stream-override-1',
      goal: 'Open stream overridden by commit',
      step: {
        id: 'o1',
        action: 'page.fill_at',
        args: { submit: true },
        requiresConfirmation: true,
      },
    },
  });
  (planner as unknown as { handleSeal: (sig: { value: unknown }) => void }).handleSeal({
    value: { taskId: 'stream-override-1' },
  });
  assert.ok(getBody().activeConfirmation);

  (planner as unknown as { handleCommit: (sig: { value: unknown }) => void }).handleCommit({
    value: {
      taskId: 'finite-commit-2',
      goal: 'Finite task',
      steps: [{ id: 'fc1', action: 'page.read', args: {}, persistOnCancel: true }],
    },
  });

  assert.equal(getBody().taskId, 'finite-commit-2');
  assert.equal(getBody().streamOpen, false);
  assert.equal(getBody().activeConfirmation, null);
  assert.deepEqual(getBody().approvedConfirmationGroups, []);

  (planner as unknown as { handleEnqueue: (sig: { value: unknown }) => void }).handleEnqueue({
    value: {
      taskId: 'stream-persist-cancel',
      goal: 'Persistent cancel',
      step: { id: 'p1', action: 'page.read', args: {} },
    },
  });
  (planner as unknown as { handleEnqueue: (sig: { value: unknown }) => void }).handleEnqueue({
    value: {
      taskId: 'stream-persist-cancel',
      goal: 'Persistent cancel',
      step: { id: 'p2', action: 'page.read', args: {}, persistOnCancel: true },
    },
  });
  (planner as unknown as { handleCancel: (sig: { value: unknown }) => void }).handleCancel({
    value: { taskId: 'stream-persist-cancel', keepPersistent: true, reason: 'barge_in' },
  });

  assert.equal(getBody().phase, 'executing');
  assert.equal(getBody().streamOpen, false);
  assert.equal(getBody().activeConfirmation, null);
  assert.deepEqual(
    getBody().pendingSteps.map((s) => s.id),
    ['p2'],
  );

  (planner as unknown as { handleEnqueue: (sig: { value: unknown }) => void }).handleEnqueue({
    value: {
      taskId: 'stream-persist-cancel',
      goal: 'Persistent cancel',
      step: { id: 'p3', action: 'page.read', args: {} },
    },
  });
  assert.deepEqual(
    getBody().pendingSteps.map((s) => s.id),
    ['p2'],
  );

  planner.denervate();
});

test('OffscreenTaskPlanner queues delayed enqueues when busy and handles confirmation on idle open stream', async () => {
  const bus = new EventTarget();
  const planner = new OffscreenTaskPlanner();
  const events = collectPlannerEvents(bus);
  planner.innervate(bus);

  emitPlannerSignal(bus, SignalType.ENQUEUE, {
    taskId: 'stream-idle-confirm',
    goal: 'Multi-phase stream',
    step: { id: 'i1', action: 'page.read', args: {}, resource: 'tab:1', mutates: false },
  });
  emitPlannerSignal(bus, SignalType.ENQUEUE, {
    taskId: 'stream-idle-confirm',
    goal: 'Multi-phase stream',
    step: { id: 'i2', action: 'page.read', args: {}, resource: 'tab:2', mutates: false, delayMs: 20 },
  });

  assert.equal(events.nextBatches.length, 1);
  assert.deepEqual(
    planner.body?.pendingSteps.map((s) => s.id),
    ['i2'],
  );

  emitPlannerSignal(bus, SignalType.RECORD_RESULT, {
    taskId: 'stream-idle-confirm',
    stepId: 'i1',
    action: 'page.read',
    ok: true,
    summary: 'read 1',
  });
  assert.ok(planner.body?.stagedDelayedBatch);
  await new Promise((resolve) => setTimeout(resolve, 45));
  assert.equal(events.nextBatches.length, 2);

  emitPlannerSignal(bus, SignalType.RECORD_RESULT, {
    taskId: 'stream-idle-confirm',
    stepId: 'i2',
    action: 'page.read',
    ok: true,
    summary: 'read 2',
  });
  assert.equal(planner.body?.inFlightSteps.length, 0);
  assert.equal(planner.body?.collectedResults.length, 2);
  assert.equal(planner.body?.streamOpen, true);

  emitPlannerSignal(bus, SignalType.ENQUEUE, {
    taskId: 'stream-idle-confirm',
    goal: 'Multi-phase stream',
    step: {
      id: 'i3',
      action: 'delete_user_data',
      args: { collection: 'properties' },
      requiresConfirmation: true,
      confirmationTitle: 'Clear list',
    },
  });

  assert.equal(planner.body?.phase, 'executing');
  assert.equal(planner.body?.streamOpen, true);
  assert.equal(planner.body?.collectedResults.length, 2);
  assert.equal(events.confirmations.length, 0);
  assert.deepEqual(
    planner.body?.pendingSteps.map((s) => s.id),
    ['i3'],
  );

  emitPlannerSignal(bus, SignalType.SEAL, { taskId: 'stream-idle-confirm' });

  assert.equal(planner.body?.phase, 'awaiting_confirmation');
  assert.equal(planner.body?.streamOpen, false);
  assert.equal(events.confirmations.length, 1);

  const confId = events.confirmations[0].confirmationId;
  emitPlannerSignal(bus, SignalType.CONFIRM, { taskId: 'stream-idle-confirm', confirmationId: confId });
  emitPlannerSignal(bus, SignalType.RECORD_RESULT, {
    taskId: 'stream-idle-confirm',
    stepId: 'i3',
    action: 'delete_user_data',
    ok: true,
    summary: 'deleted',
  });

  assert.equal(events.completions.length, 1);
  assert.equal(events.completions[0]?.status, 'completed');
  assert.equal(events.completions[0]?.results.length, 3);

  planner.denervate();
});

test('OffscreenTaskPlanner batches confirmationGroup steps until seal, prevents all-confirming deadlock, and auto-approves same-group steps', () => {
  const bus = new EventTarget();
  const planner = new OffscreenTaskPlanner();
  const events = collectPlannerEvents(bus);
  planner.innervate(bus);

  emitPlannerSignal(bus, SignalType.ENQUEUE, {
    taskId: 'stream-group-all-confirm',
    goal: 'Submit contact form',
    step: {
      id: 'g1',
      action: 'page.fill_at',
      args: { field: 'name' },
      mutex: 'dom',
      requiresConfirmation: true,
      confirmationGroup: 'form_submit',
      confirmationTitle: 'Submit form',
      confirmationSummary: 'Fill name',
    },
  });
  emitPlannerSignal(bus, SignalType.ENQUEUE, {
    taskId: 'stream-group-all-confirm',
    goal: 'Submit contact form',
    step: {
      id: 'g2',
      action: 'page.fill_at',
      args: { field: 'email' },
      mutex: 'dom',
      requiresConfirmation: true,
      confirmationGroup: 'form_submit',
      confirmationSummary: 'Fill name',
    },
  });
  emitPlannerSignal(bus, SignalType.ENQUEUE, {
    taskId: 'stream-group-all-confirm',
    goal: 'Submit contact form',
    step: {
      id: 'g3',
      action: 'page.click_at',
      args: { button: 'send' },
      mutex: 'dom',
      requiresConfirmation: true,
      confirmationGroup: 'form_submit',
      confirmationSummary: 'Send form',
    },
  });

  assert.equal(events.confirmations.length, 0);
  assert.equal(events.nextBatches.length, 0);
  assert.equal(planner.body?.phase, 'executing');
  assert.equal(planner.body?.streamOpen, true);
  assert.equal(planner.body?.inFlightSteps.length, 0);
  assert.deepEqual(
    planner.body?.pendingSteps.map((s) => s.id),
    ['g1', 'g2', 'g3'],
  );

  emitPlannerSignal(bus, SignalType.SEAL, { taskId: 'stream-group-all-confirm' });

  assert.equal(planner.body?.streamOpen, false);
  assert.equal(planner.body?.phase, 'awaiting_confirmation');
  assert.equal(events.confirmations.length, 1);
  assert.equal(events.confirmations[0]?.confirmationGroup, 'form_submit');
  assert.deepEqual(events.confirmations[0]?.summaries, ['Fill name', 'Send form']);
  assert.equal(events.confirmations[0]?.summary, 'Fill name, Send form');
  assert.equal(events.confirmations[0]?.title, 'Submit form');

  const groupConfId = events.confirmations[0].confirmationId;
  emitPlannerSignal(bus, SignalType.CONFIRM, {
    taskId: 'stream-group-all-confirm',
    confirmationId: groupConfId,
  });

  assert.deepEqual(planner.body?.approvedConfirmationGroups, ['form_submit']);
  assert.equal(events.nextBatches.length, 1);
  assert.equal(events.nextBatches[0]?.steps[0]?.id, 'g1');
  assert.equal(events.nextBatches[0]?.steps[0]?.args.confirmed, true);
  assert.deepEqual(
    planner.body?.pendingSteps.map((s) => ({
      id: s.id,
      confirmed: s.args.confirmed,
      req: s.requiresConfirmation,
    })),
    [
      { id: 'g2', confirmed: true, req: false },
      { id: 'g3', confirmed: true, req: false },
    ],
  );

  emitPlannerSignal(bus, SignalType.RECORD_RESULT, {
    taskId: 'stream-group-all-confirm',
    stepId: 'g1',
    action: 'page.fill_at',
    ok: true,
    summary: 'filled 1',
  });
  assert.equal(events.confirmations.length, 1);
  assert.equal(events.nextBatches.length, 2);
  assert.equal(events.nextBatches[1]?.steps[0]?.id, 'g2');
  assert.equal(events.nextBatches[1]?.steps[0]?.args.confirmed, true);

  emitPlannerSignal(bus, SignalType.RECORD_RESULT, {
    taskId: 'stream-group-all-confirm',
    stepId: 'g2',
    action: 'page.fill_at',
    ok: true,
    summary: 'filled 2',
  });
  assert.equal(events.confirmations.length, 1);
  assert.equal(events.nextBatches.length, 3);
  assert.equal(events.nextBatches[2]?.steps[0]?.id, 'g3');
  assert.equal(events.nextBatches[2]?.steps[0]?.args.confirmed, true);

  emitPlannerSignal(bus, SignalType.RECORD_RESULT, {
    taskId: 'stream-group-all-confirm',
    stepId: 'g3',
    action: 'page.click_at',
    ok: true,
    summary: 'sent',
  });
  assert.equal(events.completions.length, 1);
  assert.equal(events.completions[0]?.status, 'completed');
  assert.deepEqual(planner.body?.approvedConfirmationGroups, []);

  planner.denervate();

  const { planner: latePlanner, getBody: getLateBody } = createTestPlanner();
  (latePlanner as unknown as { handleEnqueue: (sig: { value: unknown }) => void }).handleEnqueue({
    value: {
      taskId: 'stream-late-group-auto',
      goal: 'Auto-approve late steps in same group after initial approval',
      step: {
        id: 'l1',
        action: 'page.fill_at',
        args: { field: 'phone' },
        resource: 'tab:1',
        mutates: true,
        requiresConfirmation: true,
        confirmationGroup: 'form_submit',
        confirmationSummary: 'Fill phone',
      },
    },
  });
  (latePlanner as unknown as { handleSeal: (sig: { value: unknown }) => void }).handleSeal({
    value: { taskId: 'stream-late-group-auto' },
  });
  const initialConfId = getLateBody().activeConfirmation?.confirmationId ?? '';
  assert.ok(initialConfId);
  (latePlanner as unknown as { handleConfirm: (sig: { value: unknown }) => void }).handleConfirm({
    value: { taskId: 'stream-late-group-auto', confirmationId: initialConfId },
  });
  assert.deepEqual(getLateBody().approvedConfirmationGroups, ['form_submit']);

  (latePlanner as unknown as { updateDisposition: (patch: Partial<TaskPlannerBody>) => void }).updateDisposition({
    streamOpen: true,
  });

  (latePlanner as unknown as { handleEnqueue: (sig: { value: unknown }) => void }).handleEnqueue({
    value: {
      taskId: 'stream-late-group-auto',
      goal: 'Auto-approve late steps in same group after initial approval',
      step: {
        id: 'l2',
        action: 'page.click_at',
        args: { button: 'confirm' },
        resource: 'tab:2',
        mutates: true,
        requiresConfirmation: true,
        confirmationGroup: 'form_submit',
        confirmationSummary: 'Click confirm',
      },
    },
  });
  assert.equal(getLateBody().phase, 'executing');
  assert.equal(getLateBody().pendingConfirmation, null);
  assert.equal(getLateBody().pendingNextBatch?.steps[0]?.id, 'l2');
  assert.equal(getLateBody().pendingNextBatch?.steps[0]?.args.confirmed, true);
  assert.equal(getLateBody().pendingNextBatch?.steps[0]?.requiresConfirmation, false);

  (latePlanner as unknown as { handleRecordResult: (sig: { value: unknown }) => void }).handleRecordResult({
    value: {
      taskId: 'stream-late-group-auto',
      stepId: 'l1',
      action: 'page.fill_at',
      ok: true,
      summary: 'filled phone',
    },
  });
  (latePlanner as unknown as { handleRecordResult: (sig: { value: unknown }) => void }).handleRecordResult({
    value: {
      taskId: 'stream-late-group-auto',
      stepId: 'l2',
      action: 'page.click_at',
      ok: true,
      summary: 'clicked',
    },
  });
  assert.equal(getLateBody().inFlightSteps.length, 0);
  assert.equal(getLateBody().streamOpen, true);

  (latePlanner as unknown as { handleEnqueue: (sig: { value: unknown }) => void }).handleEnqueue({
    value: {
      taskId: 'stream-late-group-auto',
      goal: 'Auto-approve late steps in same group after initial approval',
      step: {
        id: 'l3',
        action: 'page.click_at',
        args: { button: 'done' },
        requiresConfirmation: true,
        confirmationGroup: 'form_submit',
        confirmationSummary: 'Click done',
      },
    },
  });
  assert.equal(getLateBody().phase, 'executing');
  assert.equal(getLateBody().pendingConfirmation, null);
  assert.equal(getLateBody().pendingNextBatch?.steps[0]?.id, 'l3');
  assert.equal(getLateBody().pendingNextBatch?.steps[0]?.args.confirmed, true);

  (latePlanner as unknown as { handleRecordResult: (sig: { value: unknown }) => void }).handleRecordResult({
    value: {
      taskId: 'stream-late-group-auto',
      stepId: 'l3',
      action: 'page.click_at',
      ok: true,
      summary: 'done',
    },
  });

  (latePlanner as unknown as { handleEnqueue: (sig: { value: unknown }) => void }).handleEnqueue({
    value: {
      taskId: 'stream-late-group-auto',
      goal: 'Auto-approve late steps in same group after initial approval',
      step: {
        id: 'l4',
        action: 'delete_user_data',
        args: { collection: 'properties' },
        requiresConfirmation: true,
        confirmationGroup: 'other_group',
        confirmationSummary: 'Delete other',
      },
    },
  });
  assert.equal(getLateBody().pendingConfirmation, null);
  assert.equal(getLateBody().pendingSteps[0]?.id, 'l4');

  (latePlanner as unknown as { handleSeal: (sig: { value: unknown }) => void }).handleSeal({
    value: { taskId: 'stream-late-group-auto' },
  });
  assert.equal(getLateBody().phase, 'awaiting_confirmation');
  assert.equal(getLateBody().activeConfirmation?.confirmationGroup, 'other_group');

  latePlanner.denervate();
});

test('OffscreenTaskPlanner holds grouped confirmation in buildNextBatchPatch when fast non-confirming step finishes before seal', () => {
  const bus = new EventTarget();
  const planner = new OffscreenTaskPlanner();
  const events = collectPlannerEvents(bus);
  planner.innervate(bus);

  emitPlannerSignal(bus, SignalType.ENQUEUE, {
    taskId: 'stream-fast-step-before-seal',
    goal: 'Save criteria then apply two filters',
    step: {
      id: 'save-1',
      action: 'save_user_data',
      args: { collection: 'requirements' },
      resource: 'storage',
      mutates: true,
    },
  });
  assert.equal(events.nextBatches.length, 1);

  emitPlannerSignal(bus, SignalType.ENQUEUE, {
    taskId: 'stream-fast-step-before-seal',
    goal: 'Save criteria then apply two filters',
    step: {
      id: 'filter-1',
      action: 'page.fill_at',
      args: { field: 'price' },
      mutex: 'dom',
      requiresConfirmation: true,
      confirmationGroup: 'form_submit',
      confirmationTitle: 'Apply search filters',
      confirmationSummary: 'Set price filter',
    },
  });
  assert.equal(events.confirmations.length, 0);

  emitPlannerSignal(bus, SignalType.RECORD_RESULT, {
    taskId: 'stream-fast-step-before-seal',
    stepId: 'save-1',
    action: 'save_user_data',
    ok: true,
    summary: 'saved requirements',
  });

  assert.equal(events.confirmations.length, 0);
  assert.equal(planner.body?.phase, 'executing');
  assert.equal(planner.body?.streamOpen, true);
  assert.equal(planner.body?.inFlightSteps.length, 0);
  assert.deepEqual(
    planner.body?.pendingSteps.map((s) => s.id),
    ['filter-1'],
  );
  assert.equal(planner.body?.collectedResults.length, 1);

  emitPlannerSignal(bus, SignalType.ENQUEUE, {
    taskId: 'stream-fast-step-before-seal',
    goal: 'Save criteria then apply two filters',
    step: {
      id: 'filter-2',
      action: 'page.click_at',
      args: { button: 'apply' },
      mutex: 'dom',
      requiresConfirmation: true,
      confirmationGroup: 'form_submit',
      confirmationSummary: 'Click apply filters',
    },
  });
  assert.equal(events.confirmations.length, 0);
  assert.deepEqual(
    planner.body?.pendingSteps.map((s) => s.id),
    ['filter-1', 'filter-2'],
  );

  emitPlannerSignal(bus, SignalType.SEAL, { taskId: 'stream-fast-step-before-seal' });

  assert.equal(events.confirmations.length, 1);
  assert.equal(events.confirmations[0]?.confirmationGroup, 'form_submit');
  assert.deepEqual(events.confirmations[0]?.summaries, ['Set price filter', 'Click apply filters']);
  assert.equal(events.confirmations[0]?.summary, 'Set price filter, Click apply filters');
  assert.equal(events.confirmations[0]?.title, 'Apply search filters');

  emitPlannerSignal(bus, SignalType.CONFIRM, {
    taskId: 'stream-fast-step-before-seal',
    confirmationId: events.confirmations[0].confirmationId,
  });
  emitPlannerSignal(bus, SignalType.RECORD_RESULT, {
    taskId: 'stream-fast-step-before-seal',
    stepId: 'filter-1',
    action: 'page.fill_at',
    ok: true,
    summary: 'set price',
  });
  emitPlannerSignal(bus, SignalType.RECORD_RESULT, {
    taskId: 'stream-fast-step-before-seal',
    stepId: 'filter-2',
    action: 'page.click_at',
    ok: true,
    summary: 'applied filters',
  });

  assert.equal(events.confirmations.length, 1);
  assert.equal(events.completions.length, 1);
  assert.equal(events.completions[0]?.status, 'completed');
  assert.equal(events.completions[0]?.results.length, 3);
  assert.deepEqual(planner.body?.approvedConfirmationGroups, []);

  planner.denervate();
});

test('OffscreenTaskPlanner keeps ungrouped confirmation steps confirming individually and resets approvedConfirmationGroups across boundaries', () => {
  const bus = new EventTarget();
  const planner = new OffscreenTaskPlanner();
  const events = collectPlannerEvents(bus);
  planner.innervate(bus);

  emitPlannerSignal(bus, SignalType.ENQUEUE, {
    taskId: 'stream-ungrouped-1',
    goal: 'Two ungrouped steps',
    step: {
      id: 'u1',
      action: 'delete_user_data',
      args: { collection: 'properties' },
      mutex: 'storage',
      requiresConfirmation: true,
      confirmationSummary: 'Delete properties',
    },
  });
  emitPlannerSignal(bus, SignalType.ENQUEUE, {
    taskId: 'stream-ungrouped-1',
    goal: 'Two ungrouped steps',
    step: {
      id: 'u2',
      action: 'delete_user_data',
      args: { collection: 'requirements' },
      mutex: 'storage',
      requiresConfirmation: true,
      confirmationSummary: 'Delete requirements',
    },
  });
  emitPlannerSignal(bus, SignalType.SEAL, { taskId: 'stream-ungrouped-1' });

  assert.equal(events.confirmations.length, 1);
  assert.equal(events.confirmations[0]?.confirmationGroup, undefined);
  assert.equal(events.confirmations[0]?.summaries, undefined);
  assert.equal(events.confirmations[0]?.summary, 'Delete properties');

  emitPlannerSignal(bus, SignalType.CONFIRM, {
    taskId: 'stream-ungrouped-1',
    confirmationId: events.confirmations[0].confirmationId,
  });
  assert.deepEqual(planner.body?.approvedConfirmationGroups, []);
  assert.equal(planner.body?.pendingSteps[0]?.requiresConfirmation, true);
  assert.equal(planner.body?.pendingSteps[0]?.args.confirmed, undefined);

  emitPlannerSignal(bus, SignalType.RECORD_RESULT, {
    taskId: 'stream-ungrouped-1',
    stepId: 'u1',
    action: 'delete_user_data',
    ok: true,
    summary: 'deleted 1',
  });

  assert.equal(events.confirmations.length, 2);
  assert.equal(events.confirmations[1]?.summary, 'Delete requirements');
  assert.equal(events.confirmations[1]?.confirmationGroup, undefined);

  emitPlannerSignal(bus, SignalType.CONFIRM, {
    taskId: 'stream-ungrouped-1',
    confirmationId: events.confirmations[1].confirmationId,
  });
  emitPlannerSignal(bus, SignalType.RECORD_RESULT, {
    taskId: 'stream-ungrouped-1',
    stepId: 'u2',
    action: 'delete_user_data',
    ok: true,
    summary: 'deleted 2',
  });
  assert.equal(events.completions.length, 1);

  emitPlannerSignal(bus, SignalType.COMMIT, {
    taskId: 'commit-group-reset',
    goal: 'Group reset checks',
    steps: [
      {
        id: 'cg1',
        action: 'page.fill_at',
        args: {},
        mutex: 'dom',
        requiresConfirmation: true,
        confirmationGroup: 'form_a',
        confirmationSummary: 'A1',
      },
      {
        id: 'cg2',
        action: 'page.click_at',
        args: {},
        mutex: 'dom',
        requiresConfirmation: true,
        confirmationSummary: 'Ungrouped tail',
      },
    ],
  });
  emitPlannerSignal(bus, SignalType.CONFIRM, {
    taskId: 'commit-group-reset',
    confirmationId: events.confirmations[2].confirmationId,
  });
  assert.deepEqual(planner.body?.approvedConfirmationGroups, ['form_a']);

  emitPlannerSignal(bus, SignalType.ENQUEUE, {
    taskId: 'new-stream-resets-groups',
    goal: 'Fresh stream clears groups',
    step: {
      id: 'ns1',
      action: 'page.fill_at',
      args: {},
      requiresConfirmation: true,
      confirmationGroup: 'form_a',
      confirmationSummary: 'Must confirm again on new task',
    },
  });
  assert.deepEqual(planner.body?.approvedConfirmationGroups, []);
  emitPlannerSignal(bus, SignalType.SEAL, { taskId: 'new-stream-resets-groups' });
  assert.equal(events.confirmations.length, 4);

  emitPlannerSignal(bus, SignalType.CANCEL, { taskId: 'new-stream-resets-groups' });
  assert.deepEqual(planner.body?.approvedConfirmationGroups, []);

  emitPlannerSignal(bus, SignalType.COMMIT, {
    taskId: 'empty-reset-check',
    goal: 'Empty',
    steps: [],
  });
  assert.equal(events.completions.length, 2);
  assert.equal(events.completions[1]?.status, 'empty');
  assert.deepEqual(planner.body?.approvedConfirmationGroups, []);

  planner.denervate();
});
