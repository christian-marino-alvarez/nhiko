import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_TASK_PLANNER_BODY, SignalType } from '../src/constants.mjs';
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

test('OffscreenTaskPlanner pauses on requiresConfirmation and injects confirmed:true after approval', () => {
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
          confirmationSummary: 'delete_user_data (requirements)',
        },
      ],
    },
  });

  const bodyAfterCommit = getBody();
  assert.equal(bodyAfterCommit.phase, 'awaiting_confirmation');
  assert.ok(bodyAfterCommit.pendingConfirmation?.confirmationId);
  assert.equal(bodyAfterCommit.pendingConfirmation?.summary, 'delete_user_data (requirements)');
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

  (planner as unknown as { onDenervated: () => void }).onDenervated();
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

  (planner as unknown as { onDenervated: () => void }).onDenervated();
});
