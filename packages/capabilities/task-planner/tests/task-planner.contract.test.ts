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
