import {
  Capability,
  type Disposition,
  type Signal,
  onDispositionPresent,
} from '@christian-marino-alvarez/uca-core';
import {
  DEFAULT_TASK_PLANNER_BODY,
  DataType,
  OFFSCREEN_TASK_PLANNER_CAPABILITY_ID,
  SignalType,
  TASK_PLANNER_CONFIRMATION_TIMEOUT_MS,
} from '../constants.mjs';
import {
  taskPlannerCancelPayloadSchema,
  taskPlannerCommitPayloadSchema,
  taskPlannerConfirmPayloadSchema,
  taskPlannerRecordResultPayloadSchema,
  taskPlannerRejectPayloadSchema,
} from '../schema.mjs';
import type {
  TaskPlannerBody,
  TaskPlannerCancelPayload,
  TaskPlannerCancelled,
  TaskPlannerCommitPayload,
  TaskPlannerCompleted,
  TaskPlannerConfirmPayload,
  TaskPlannerConfirmationRequired,
  TaskPlannerNextBatch,
  TaskPlannerRecordResultPayload,
  TaskPlannerRejectPayload,
  TaskStep,
  TaskStepResult,
} from '../types.mjs';

const pendingBatchTimers = new WeakMap<
  OffscreenTaskPlanner,
  { timerId: ReturnType<typeof setTimeout> | null }
>();

const pendingConfirmationTimers = new WeakMap<
  OffscreenTaskPlanner,
  { timerId: ReturnType<typeof setTimeout> | null }
>();

function clearPendingBatchTimer(instance: OffscreenTaskPlanner): void {
  const entry = pendingBatchTimers.get(instance);
  if (entry?.timerId !== null && entry?.timerId !== undefined) {
    clearTimeout(entry.timerId);
  }
  pendingBatchTimers.set(instance, { timerId: null });
}

function clearPendingConfirmationTimer(instance: OffscreenTaskPlanner): void {
  const entry = pendingConfirmationTimers.get(instance);
  if (entry?.timerId !== null && entry?.timerId !== undefined) {
    clearTimeout(entry.timerId);
  }
  pendingConfirmationTimers.set(instance, { timerId: null });
}

function scheduleDelayedNextBatch(
  instance: OffscreenTaskPlanner,
  taskId: string,
  delayMs: number,
  onReady: (readyTaskId: string) => void,
): void {
  clearPendingBatchTimer(instance);
  const timerId = setTimeout(() => {
    clearPendingBatchTimer(instance);
    onReady(taskId);
  }, delayMs);
  pendingBatchTimers.set(instance, { timerId });
}

function scheduleConfirmationExpiry(
  instance: OffscreenTaskPlanner,
  taskId: string,
  confirmationId: string,
  timeoutMs: number,
  onExpired: (expiredTaskId: string, expiredConfirmationId: string) => void,
): void {
  clearPendingConfirmationTimer(instance);
  const timerId = setTimeout(() => {
    clearPendingConfirmationTimer(instance);
    onExpired(taskId, confirmationId);
  }, timeoutMs);
  pendingConfirmationTimers.set(instance, { timerId });
}

export class OffscreenTaskPlanner extends Capability<TaskPlannerBody> {
  public static readonly __ID__: string = OFFSCREEN_TASK_PLANNER_CAPABILITY_ID;

  public static override disposition: Disposition<TaskPlannerBody> = {
    aim: {
      description:
        'Deterministic, domain-agnostic resource-aware task queue governor preventing loops and running independent steps in parallel',
      body: {
        ...DEFAULT_TASK_PLANNER_BODY,
        inFlightSteps: [],
        pendingSteps: [],
        collectedResults: [],
      },
    },
    reactTo: [
      SignalType.COMMIT,
      SignalType.RECORD_RESULT,
      SignalType.CANCEL,
      SignalType.CONFIRM,
      SignalType.REJECT,
    ],
    inputs: [
      {
        signal: SignalType.COMMIT,
        type: DataType.COMMIT_PAYLOAD,
        description: 'Commit a finite planned step sequence and start executing eligible batches',
        handler: OffscreenTaskPlanner.prototype.handleCommit,
      },
      {
        signal: SignalType.RECORD_RESULT,
        type: DataType.RECORD_RESULT_PAYLOAD,
        description: 'Record outcome of an in-flight step and advance next batch or complete task',
        handler: OffscreenTaskPlanner.prototype.handleRecordResult,
      },
      {
        signal: SignalType.CANCEL,
        type: DataType.CANCEL_PAYLOAD,
        description: 'Cancel active task execution, optionally retaining persistent steps',
        handler: OffscreenTaskPlanner.prototype.handleCancel,
      },
      {
        signal: SignalType.CONFIRM,
        type: DataType.CONFIRM_PAYLOAD,
        description: 'Approve a batch awaiting user confirmation and dispatch it for execution',
        handler: OffscreenTaskPlanner.prototype.handleConfirm,
      },
      {
        signal: SignalType.REJECT,
        type: DataType.REJECT_PAYLOAD,
        description: 'Reject or expire a batch awaiting user confirmation and cancel the task',
        handler: OffscreenTaskPlanner.prototype.handleReject,
      },
    ],
    outputs: [
      {
        signal: SignalType.NEXT_BATCH,
        type: DataType.NEXT_BATCH_PAYLOAD,
        description: 'Dispatch next non-conflicting batch of steps',
      },
      {
        signal: SignalType.CONFIRMATION_REQUIRED,
        type: DataType.CONFIRMATION_REQUIRED_PAYLOAD,
        description: 'Request explicit user confirmation before executing a sensitive step batch',
      },
      {
        signal: SignalType.COMPLETED,
        type: DataType.COMPLETED_PAYLOAD,
        description: 'Emit aggregated task results once execution finishes or short-circuits',
      },
      {
        signal: SignalType.CANCELLED,
        type: DataType.CANCELLED_PAYLOAD,
        description: 'Emit cancellation acknowledgement with any retained persistent steps',
      },
    ],
  };

  public constructor(id: string = OffscreenTaskPlanner.__ID__) {
    super(id);
  }

  public override denervate(): void {
    clearPendingBatchTimer(this);
    clearPendingConfirmationTimer(this);
    super.denervate();
  }

  private handleCommit(signal: Signal): void {
    const parsed = taskPlannerCommitPayloadSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      clearPendingBatchTimer(this);
      clearPendingConfirmationTimer(this);
      const patch = this.resolveCommitPatch(parsed.data);
      this.updateDisposition(patch);
    }
  }

  private handleRecordResult(signal: Signal): void {
    const parsed = taskPlannerRecordResultPayloadSchema.safeParse(signal?.value ?? {});
    if (parsed.success && this.body?.phase === 'executing' && this.body.taskId === parsed.data.taskId) {
      const patch = this.resolveRecordResultPatch(parsed.data);
      this.updateDisposition(patch);
    }
  }

  private handleCancel(signal: Signal): void {
    const parsed = taskPlannerCancelPayloadSchema.safeParse(signal?.value ?? {});
    if (parsed.success && (!parsed.data.taskId || parsed.data.taskId === this.body?.taskId)) {
      clearPendingBatchTimer(this);
      clearPendingConfirmationTimer(this);
      const patch = this.buildCancelPatch(parsed.data);
      this.updateDisposition(patch);
    }
  }

  private handleConfirm(signal: Signal): void {
    const parsed = taskPlannerConfirmPayloadSchema.safeParse(signal?.value ?? {});
    const isMatch = Boolean(
      parsed.success &&
        this.body?.phase === 'awaiting_confirmation' &&
        this.body.pendingConfirmation?.taskId === parsed.data.taskId &&
        this.body.pendingConfirmation?.confirmationId === parsed.data.confirmationId,
    );
    if (parsed.success && isMatch) {
      clearPendingConfirmationTimer(this);
      const patch = this.buildConfirmApprovedPatch(parsed.data);
      this.updateDisposition(patch);
    }
  }

  private handleReject(signal: Signal): void {
    const parsed = taskPlannerRejectPayloadSchema.safeParse(signal?.value ?? {});
    const isMatch = Boolean(
      parsed.success &&
        this.body?.phase === 'awaiting_confirmation' &&
        this.body.pendingConfirmation?.taskId === parsed.data.taskId &&
        this.body.pendingConfirmation?.confirmationId === parsed.data.confirmationId,
    );
    if (parsed.success && isMatch) {
      clearPendingConfirmationTimer(this);
      const rejectPayload: TaskPlannerRejectPayload = parsed.data;
      const patch = this.buildCancelPatch({
        taskId: rejectPayload.taskId,
        reason: rejectPayload.reason ?? 'rejected_by_user',
      });
      this.updateDisposition(patch);
    }
  }

  private buildEmptyCompletedPatch(
    payload: TaskPlannerCommitPayload,
    now: number,
  ): Partial<TaskPlannerBody> {
    return {
      taskId: payload.taskId,
      goal: payload.goal,
      phase: 'completed',
      inFlightSteps: [],
      pendingSteps: [],
      collectedResults: [],
      pendingNextBatch: null,
      pendingConfirmation: null,
      pendingCancelled: null,
      pendingCompleted: {
        taskId: payload.taskId,
        goal: payload.goal,
        status: 'empty',
        results: [],
        timestamp: now,
      },
      stagedDelayedBatch: null,
    };
  }

  private buildConfirmationRequiredPatch(
    taskId: string,
    goal: string,
    batch: TaskStep[],
    remaining: TaskStep[],
    collectedResults: TaskStepResult[],
    now: number,
  ): Partial<TaskPlannerBody> {
    const confirmationId = `confirm_${taskId}_${now}`;
    const confirmationSteps = batch.filter((step) => step.requiresConfirmation === true);
    const primaryStep = confirmationSteps[0];
    const title =
      primaryStep?.confirmationTitle?.trim() ||
      primaryStep?.confirmationSummary?.trim() ||
      primaryStep?.action ||
      'action';
    const summaryParts = confirmationSteps.map(
      (step) => step.confirmationSummary?.trim() || step.action,
    );
    const summary = summaryParts.join(', ');
    const expiresAt = now + TASK_PLANNER_CONFIRMATION_TIMEOUT_MS;
    scheduleConfirmationExpiry(
      this,
      taskId,
      confirmationId,
      TASK_PLANNER_CONFIRMATION_TIMEOUT_MS,
      (expiredTaskId, expiredConfirmationId) => {
        this.triggerConfirmationExpired(expiredTaskId, expiredConfirmationId);
      },
    );
    return {
      taskId,
      goal,
      phase: 'awaiting_confirmation',
      inFlightSteps: batch,
      pendingSteps: remaining,
      collectedResults,
      pendingNextBatch: null,
      pendingCompleted: null,
      pendingCancelled: null,
      stagedDelayedBatch: null,
      pendingConfirmation: {
        taskId,
        confirmationId,
        goal,
        steps: batch,
        title,
        summary,
        expiresAt,
        timestamp: now,
      },
    };
  }

  private selectNextExecutableBatch<TStep extends TaskStep>(
    steps: TStep[],
  ): { batch: TStep[]; remaining: TStep[] } {
    const batch: TStep[] = [];
    const claimedMutexes = new Set<string>();
    const claimedResources = new Set<string>();
    const mutatedResources = new Set<string>();

    for (let i = 0; i < steps.length; i += 1) {
      const step = steps[i];
      const mutexKey = step.mutex?.trim() || '';
      const resourceKey = step.resource?.trim() || '__default__';
      const mutates = step.mutates !== false;
      const mutexConflict = Boolean(mutexKey && claimedMutexes.has(mutexKey));
      const resourceConflict = mutates
        ? claimedResources.has(resourceKey)
        : mutatedResources.has(resourceKey);

      if (batch.length > 0 && (mutexConflict || resourceConflict)) {
        break;
      }

      batch.push(step);
      if (mutexKey) {
        claimedMutexes.add(mutexKey);
      }
      claimedResources.add(resourceKey);
      if (mutates) {
        mutatedResources.add(resourceKey);
      }
    }

    return {
      batch,
      remaining: steps.slice(batch.length),
    };
  }

  private buildScheduledBatchFields(
    taskId: string,
    goal: string,
    steps: TaskStep[],
    now: number,
  ): Pick<TaskPlannerBody, 'pendingNextBatch' | 'stagedDelayedBatch'> {
    const delayMs = Math.max(0, ...steps.map((step) => step.delayMs ?? 0));
    const batchPayload: TaskPlannerNextBatch = {
      taskId,
      goal,
      steps,
      timestamp: now,
    };
    if (delayMs > 0) {
      scheduleDelayedNextBatch(this, taskId, delayMs, (readyTaskId) => {
        this.triggerDelayedNextBatch(readyTaskId);
      });
    }
    return {
      pendingNextBatch: delayMs === 0 ? batchPayload : null,
      stagedDelayedBatch: delayMs > 0 ? batchPayload : null,
    };
  }

  private buildStartBatchPatch(
    payload: TaskPlannerCommitPayload,
    now: number,
  ): Partial<TaskPlannerBody> {
    const { batch, remaining } = this.selectNextExecutableBatch(payload.steps);
    const needsConfirmation = batch.some((step) => step.requiresConfirmation === true);
    let patch: Partial<TaskPlannerBody>;
    if (needsConfirmation) {
      patch = this.buildConfirmationRequiredPatch(
        payload.taskId,
        payload.goal,
        batch,
        remaining,
        [],
        now,
      );
    } else {
      const scheduled = this.buildScheduledBatchFields(payload.taskId, payload.goal, batch, now);
      patch = {
        taskId: payload.taskId,
        goal: payload.goal,
        phase: 'executing',
        inFlightSteps: batch,
        pendingSteps: remaining,
        collectedResults: [],
        pendingConfirmation: null,
        pendingCompleted: null,
        pendingCancelled: null,
        ...scheduled,
      };
    }
    return patch;
  }

  private resolveCommitPatch(payload: TaskPlannerCommitPayload): Partial<TaskPlannerBody> {
    const now = Date.now();
    return payload.steps.length === 0
      ? this.buildEmptyCompletedPatch(payload, now)
      : this.buildStartBatchPatch(payload, now);
  }

  private buildWaitInFlightPatch(
    remainingInFlight: TaskStep[],
    effectivePending: TaskStep[],
    nextCollected: TaskStepResult[],
  ): Partial<TaskPlannerBody> {
    return {
      inFlightSteps: remainingInFlight,
      pendingSteps: effectivePending,
      collectedResults: nextCollected,
      pendingNextBatch: null,
      pendingConfirmation: null,
      pendingCompleted: null,
      pendingCancelled: null,
    };
  }

  private buildExecutableNextBatchPatch(
    taskId: string,
    batch: TaskStep[],
    remaining: TaskStep[],
    nextCollected: TaskStepResult[],
  ): Partial<TaskPlannerBody> {
    const scheduled = this.buildScheduledBatchFields(
      taskId,
      this.body?.goal ?? '',
      batch,
      Date.now(),
    );
    return {
      inFlightSteps: batch,
      pendingSteps: remaining,
      collectedResults: nextCollected,
      pendingConfirmation: null,
      pendingCompleted: null,
      pendingCancelled: null,
      ...scheduled,
    };
  }

  private buildNextBatchPatch(
    taskId: string,
    effectivePending: TaskStep[],
    nextCollected: TaskStepResult[],
  ): Partial<TaskPlannerBody> {
    const { batch, remaining } = this.selectNextExecutableBatch(effectivePending);
    const needsConfirmation = batch.some((step) => step.requiresConfirmation === true);
    let patch: Partial<TaskPlannerBody>;
    if (needsConfirmation) {
      patch = this.buildConfirmationRequiredPatch(
        taskId,
        this.body?.goal ?? '',
        batch,
        remaining,
        nextCollected,
        Date.now(),
      );
    } else {
      patch = this.buildExecutableNextBatchPatch(taskId, batch, remaining, nextCollected);
    }
    return patch;
  }

  private triggerConfirmationExpired(taskId: string, confirmationId: string): void {
    const isStillAwaiting = Boolean(
      this.body?.phase === 'awaiting_confirmation' &&
        this.body.pendingConfirmation?.taskId === taskId &&
        this.body.pendingConfirmation?.confirmationId === confirmationId,
    );
    if (isStillAwaiting) {
      const patch = this.buildCancelPatch({ taskId, reason: 'confirmation_timeout' });
      this.updateDisposition(patch);
    }
  }

  private triggerDelayedNextBatch(taskId: string): void {
    const staged = this.body?.stagedDelayedBatch;
    const isPendingReady = Boolean(
      this.body?.phase === 'executing' &&
        this.body.taskId === taskId &&
        staged?.taskId === taskId,
    );
    if (isPendingReady && staged) {
      this.updateDisposition({
        pendingNextBatch: { ...staged, timestamp: Date.now() },
        pendingConfirmation: null,
        pendingCompleted: null,
        pendingCancelled: null,
        stagedDelayedBatch: null,
      });
    }
  }

  private buildCompletedTaskPatch(
    taskId: string,
    nextCollected: TaskStepResult[],
  ): Partial<TaskPlannerBody> {
    const hasFailure = nextCollected.some((item) => !item.ok);
    const status: 'completed' | 'failed' = hasFailure ? 'failed' : 'completed';

    return {
      phase: 'completed',
      inFlightSteps: [],
      pendingSteps: [],
      collectedResults: nextCollected,
      pendingNextBatch: null,
      pendingConfirmation: null,
      pendingCancelled: null,
      pendingCompleted: {
        taskId,
        goal: this.body?.goal ?? '',
        status,
        results: nextCollected,
        timestamp: Date.now(),
      },
      stagedDelayedBatch: null,
    };
  }

  private resolveRecordResultPatch(
    payload: TaskPlannerRecordResultPayload,
  ): Partial<TaskPlannerBody> {
    const result: TaskStepResult = {
      stepId: payload.stepId,
      action: payload.action,
      ok: payload.ok,
      summary: payload.summary,
      ...(payload.data ? { data: payload.data } : {}),
      ...(payload.hasPresentableOutput !== undefined
        ? { hasPresentableOutput: payload.hasPresentableOutput }
        : {}),
    };
    const remainingInFlight = (this.body?.inFlightSteps ?? []).filter(
      (step) => step.id !== result.stepId,
    );
    const nextCollected = [...(this.body?.collectedResults ?? []), result];
    const effectivePending = !result.ok ? [] : [...(this.body?.pendingSteps ?? [])];

    return remainingInFlight.length > 0
      ? this.buildWaitInFlightPatch(remainingInFlight, effectivePending, nextCollected)
      : effectivePending.length > 0
        ? this.buildNextBatchPatch(payload.taskId, effectivePending, nextCollected)
        : this.buildCompletedTaskPatch(payload.taskId, nextCollected);
  }

  private buildCancelPatch(payload: TaskPlannerCancelPayload): Partial<TaskPlannerBody> {
    const targetTaskId = payload.taskId ?? this.body?.taskId ?? '';
    const retainedSteps = payload.keepPersistent
      ? (this.body?.pendingSteps ?? []).filter((step) => step.persistOnCancel === true)
      : [];
    const hasRetained = Boolean(payload.keepPersistent && retainedSteps.length > 0);

    return {
      phase: hasRetained ? 'executing' : 'idle',
      inFlightSteps: [],
      pendingSteps: hasRetained ? retainedSteps : [],
      pendingNextBatch: null,
      pendingConfirmation: null,
      pendingCompleted: null,
      stagedDelayedBatch: null,
      pendingCancelled: {
        taskId: targetTaskId,
        ...(payload.reason ? { reason: payload.reason } : {}),
        retainedSteps,
        timestamp: Date.now(),
      },
    };
  }

  private buildConfirmApprovedPatch(payload: TaskPlannerConfirmPayload): Partial<TaskPlannerBody> {
    const confirmedSteps = (this.body?.inFlightSteps ?? []).map((step) =>
      step.requiresConfirmation === true
        ? {
            ...step,
            requiresConfirmation: false,
            args: { ...step.args, confirmed: true },
          }
        : step,
    );
    const scheduled = this.buildScheduledBatchFields(
      payload.taskId,
      this.body?.goal ?? '',
      confirmedSteps,
      Date.now(),
    );
    return {
      phase: 'executing',
      inFlightSteps: confirmedSteps,
      pendingConfirmation: null,
      pendingCompleted: null,
      pendingCancelled: null,
      ...scheduled,
    };
  }

  @onDispositionPresent<TaskPlannerNextBatch>('pendingNextBatch')
  private onPendingNextBatchPresent(batch: TaskPlannerNextBatch): void {
    this.pulse(SignalType.NEXT_BATCH, batch);
  }

  @onDispositionPresent<TaskPlannerConfirmationRequired>('pendingConfirmation')
  private onPendingConfirmationPresent(confirmation: TaskPlannerConfirmationRequired): void {
    this.pulse(SignalType.CONFIRMATION_REQUIRED, confirmation);
  }

  @onDispositionPresent<TaskPlannerCompleted>('pendingCompleted')
  private onPendingCompletedPresent(completed: TaskPlannerCompleted): void {
    this.pulse(SignalType.COMPLETED, completed);
  }

  @onDispositionPresent<TaskPlannerCancelled>('pendingCancelled')
  private onPendingCancelledPresent(cancelled: TaskPlannerCancelled): void {
    this.pulse(SignalType.CANCELLED, cancelled);
  }
}

export default OffscreenTaskPlanner;
