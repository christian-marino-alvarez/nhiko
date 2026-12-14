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
  taskPlannerEnqueuePayloadSchema,
  taskPlannerRecordResultPayloadSchema,
  taskPlannerRejectPayloadSchema,
  taskPlannerSealPayloadSchema,
} from '../schema.mjs';
import type {
  TaskPlannerBody,
  TaskPlannerCancelPayload,
  TaskPlannerCancelled,
  TaskPlannerCommitPayload,
  TaskPlannerCompleted,
  TaskPlannerConfirmPayload,
  TaskPlannerConfirmationRequired,
  TaskPlannerEnqueuePayload,
  TaskPlannerNextBatch,
  TaskPlannerRecordResultPayload,
  TaskPlannerRejectPayload,
  TaskPlannerSealPayload,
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
        approvedConfirmationGroups: [],
        inFlightSteps: [],
        pendingSteps: [],
        collectedResults: [],
      },
    },
    reactTo: [
      SignalType.COMMIT,
      SignalType.ENQUEUE,
      SignalType.SEAL,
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
        signal: SignalType.ENQUEUE,
        type: DataType.ENQUEUE_PAYLOAD,
        description: 'Enqueue an incremental step into an open streaming task or start one if idle',
        handler: OffscreenTaskPlanner.prototype.handleEnqueue,
      },
      {
        signal: SignalType.SEAL,
        type: DataType.SEAL_PAYLOAD,
        description: 'Seal an open streaming task so no new steps can join and completion emits once drained',
        handler: OffscreenTaskPlanner.prototype.handleSeal,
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

  private handleEnqueue(signal: Signal): void {
    const parsed = taskPlannerEnqueuePayloadSchema.safeParse(signal?.value ?? {});
    const isSameTask = parsed.success && parsed.data.taskId === this.body?.taskId;
    const shouldProcess = Boolean(parsed.success && (!isSameTask || this.body?.streamOpen === true));
    if (shouldProcess && !isSameTask) {
      clearPendingBatchTimer(this);
      clearPendingConfirmationTimer(this);
    }
    if (shouldProcess && parsed.success) {
      const patch = this.resolveEnqueuePatch(parsed.data, isSameTask);
      this.updateDisposition(patch);
    }
  }

  private handleSeal(signal: Signal): void {
    const parsed = taskPlannerSealPayloadSchema.safeParse(signal?.value ?? {});
    const isActiveOpenStream = Boolean(
      parsed.success &&
        parsed.data.taskId === this.body?.taskId &&
        this.body?.streamOpen === true,
    );
    if (parsed.success && isActiveOpenStream) {
      const patch = this.resolveSealPatch(parsed.data);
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
    const active = this.body?.activeConfirmation;
    const isMatch = Boolean(
      parsed.success &&
        this.body?.phase === 'awaiting_confirmation' &&
        active?.taskId === parsed.data.taskId &&
        active?.confirmationId === parsed.data.confirmationId,
    );
    if (parsed.success && isMatch) {
      clearPendingConfirmationTimer(this);
      const patch = this.buildConfirmApprovedPatch(parsed.data);
      this.updateDisposition(patch);
    }
  }

  private handleReject(signal: Signal): void {
    const parsed = taskPlannerRejectPayloadSchema.safeParse(signal?.value ?? {});
    const active = this.body?.activeConfirmation;
    const isMatch = Boolean(
      parsed.success &&
        this.body?.phase === 'awaiting_confirmation' &&
        active?.taskId === parsed.data.taskId &&
        active?.confirmationId === parsed.data.confirmationId,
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
    taskId: string,
    goal: string,
    now: number,
  ): Partial<TaskPlannerBody> {
    return {
      taskId,
      goal,
      phase: 'completed',
      streamOpen: false,
      activeConfirmation: null,
      approvedConfirmationGroups: [],
      inFlightSteps: [],
      pendingSteps: [],
      collectedResults: [],
      pendingNextBatch: null,
      pendingConfirmation: null,
      pendingCancelled: null,
      pendingCompleted: {
        taskId,
        goal,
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
    streamOpen: boolean,
    approvedConfirmationGroups: string[],
  ): Partial<TaskPlannerBody> {
    const confirmationId = `confirm_${taskId}_${now}`;
    const confirmationSteps = batch.filter((step) => step.requiresConfirmation === true);
    const primaryStep = confirmationSteps[0];
    const confirmationGroup = primaryStep?.confirmationGroup;
    const title =
      primaryStep?.confirmationTitle?.trim() ||
      primaryStep?.confirmationSummary?.trim() ||
      primaryStep?.action ||
      'action';
    const groupedSteps = confirmationGroup
      ? [...batch, ...remaining].filter(
          (step) =>
            step.requiresConfirmation === true && step.confirmationGroup === confirmationGroup,
        )
      : confirmationSteps;
    const rawSummaries = groupedSteps.map(
      (step) => step.confirmationSummary?.trim() || step.action,
    );
    const uniqueSummaries = new Set(rawSummaries);
    const summaries = Array.from(uniqueSummaries);
    const summary = confirmationGroup ? summaries.join(', ') : rawSummaries.join(', ');
    const expiresAt = now + TASK_PLANNER_CONFIRMATION_TIMEOUT_MS;
    const confirmationRecord: TaskPlannerConfirmationRequired = {
      taskId,
      confirmationId,
      goal,
      steps: batch,
      title,
      summary,
      ...(confirmationGroup ? { confirmationGroup, summaries } : {}),
      expiresAt,
      timestamp: now,
    };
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
      streamOpen,
      activeConfirmation: confirmationRecord,
      approvedConfirmationGroups,
      inFlightSteps: batch,
      pendingSteps: remaining,
      collectedResults,
      pendingNextBatch: null,
      pendingCompleted: null,
      pendingCancelled: null,
      stagedDelayedBatch: null,
      pendingConfirmation: confirmationRecord,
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

  private conflictsWithInFlight(step: TaskStep, inFlightSteps: TaskStep[]): boolean {
    const stepMutex = step.mutex?.trim() || '';
    const stepResource = step.resource?.trim() || '__default__';
    const stepMutates = step.mutates !== false;
    let conflict = false;

    for (let i = 0; i < inFlightSteps.length; i += 1) {
      const active = inFlightSteps[i];
      const activeMutex = active.mutex?.trim() || '';
      const activeResource = active.resource?.trim() || '__default__';
      const activeMutates = active.mutates !== false;
      const mutexConflict = Boolean(stepMutex && activeMutex === stepMutex);
      const resourceConflict = stepResource === activeResource && (stepMutates || activeMutates);
      if (mutexConflict || resourceConflict) {
        conflict = true;
        break;
      }
    }

    return conflict;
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

  private normalizeEnqueuedStep(step: TaskStep, approvedGroups: string[]): TaskStep {
    const isGroupApproved = Boolean(
      step.requiresConfirmation === true &&
        step.confirmationGroup &&
        approvedGroups.includes(step.confirmationGroup),
    );
    const normalized = isGroupApproved
      ? {
          ...step,
          requiresConfirmation: false,
          args: { ...step.args, confirmed: true },
        }
      : step;
    return normalized;
  }

  private buildStartBatchPatch(
    taskId: string,
    goal: string,
    steps: TaskStep[],
    collectedResults: TaskStepResult[],
    streamOpen: boolean,
    now: number,
    approvedConfirmationGroups: string[],
  ): Partial<TaskPlannerBody> {
    const { batch, remaining } = this.selectNextExecutableBatch(steps);
    const needsConfirmation = batch.some((step) => step.requiresConfirmation === true);
    let patch: Partial<TaskPlannerBody>;
    if (needsConfirmation) {
      patch = this.buildConfirmationRequiredPatch(
        taskId,
        goal,
        batch,
        remaining,
        collectedResults,
        now,
        streamOpen,
        approvedConfirmationGroups,
      );
    } else {
      const scheduled = this.buildScheduledBatchFields(taskId, goal, batch, now);
      patch = {
        taskId,
        goal,
        phase: 'executing',
        streamOpen,
        activeConfirmation: null,
        approvedConfirmationGroups,
        inFlightSteps: batch,
        pendingSteps: remaining,
        collectedResults,
        pendingConfirmation: null,
        pendingCompleted: null,
        pendingCancelled: null,
        ...scheduled,
      };
    }
    return patch;
  }

  private buildParallelEnqueuePatch(
    taskId: string,
    goalInput: string,
    step: TaskStep,
    inFlightSteps: TaskStep[],
    now: number,
  ): Partial<TaskPlannerBody> {
    const goal = this.body?.goal ?? goalInput;
    return {
      streamOpen: true,
      inFlightSteps: [...inFlightSteps, step],
      pendingNextBatch: {
        taskId,
        goal,
        steps: [step],
        timestamp: now,
      },
      pendingConfirmation: null,
      pendingCompleted: null,
      pendingCancelled: null,
    };
  }

  private resolveStartOrHoldEnqueuePatch(
    payload: TaskPlannerEnqueuePayload,
    step: TaskStep,
    isSameTask: boolean,
    existingApproved: string[],
    now: number,
  ): Partial<TaskPlannerBody> {
    const goal = isSameTask ? (this.body?.goal ?? payload.goal) : payload.goal;
    const collectedResults = isSameTask ? (this.body?.collectedResults ?? []) : [];
    let patch: Partial<TaskPlannerBody>;
    if (step.requiresConfirmation === true) {
      patch = {
        taskId: payload.taskId,
        goal,
        phase: 'executing',
        streamOpen: true,
        activeConfirmation: null,
        approvedConfirmationGroups: existingApproved,
        inFlightSteps: [],
        pendingSteps: [step],
        collectedResults,
        pendingNextBatch: null,
        pendingConfirmation: null,
        pendingCompleted: null,
        pendingCancelled: null,
        stagedDelayedBatch: null,
      };
    } else {
      patch = this.buildStartBatchPatch(
        payload.taskId,
        goal,
        [step],
        collectedResults,
        true,
        now,
        existingApproved,
      );
    }
    return patch;
  }

  private resolveCommitPatch(payload: TaskPlannerCommitPayload): Partial<TaskPlannerBody> {
    const now = Date.now();
    let patch: Partial<TaskPlannerBody>;
    if (payload.steps.length === 0) {
      patch = this.buildEmptyCompletedPatch(payload.taskId, payload.goal, now);
    } else {
      patch = this.buildStartBatchPatch(
        payload.taskId,
        payload.goal,
        payload.steps,
        [],
        false,
        now,
        [],
      );
    }
    return patch;
  }

  private resolveEnqueuePatch(
    payload: TaskPlannerEnqueuePayload,
    isSameTask: boolean,
  ): Partial<TaskPlannerBody> {
    const now = Date.now();
    const existingApproved = isSameTask ? (this.body?.approvedConfirmationGroups ?? []) : [];
    const step = this.normalizeEnqueuedStep(payload.step, existingApproved);
    const inFlightSteps = this.body?.inFlightSteps ?? [];
    const pendingSteps = this.body?.pendingSteps ?? [];
    const isExecuting = this.body?.phase === 'executing';
    const isIdleStream =
      isExecuting &&
      inFlightSteps.length === 0 &&
      pendingSteps.length === 0 &&
      this.body?.stagedDelayedBatch === null;
    const shouldStartOrHold = !isSameTask || (isIdleStream && step.requiresConfirmation !== true);
    const hasConflict = this.conflictsWithInFlight(step, inFlightSteps);
    const canParallelize =
      isSameTask &&
      isExecuting &&
      inFlightSteps.length > 0 &&
      pendingSteps.length === 0 &&
      this.body?.stagedDelayedBatch === null &&
      step.requiresConfirmation !== true &&
      (step.delayMs ?? 0) === 0 &&
      !hasConflict;

    let patch: Partial<TaskPlannerBody>;
    if (shouldStartOrHold) {
      patch = this.resolveStartOrHoldEnqueuePatch(
        payload,
        step,
        isSameTask,
        existingApproved,
        now,
      );
    } else if (canParallelize) {
      patch = this.buildParallelEnqueuePatch(
        payload.taskId,
        payload.goal,
        step,
        inFlightSteps,
        now,
      );
    } else {
      patch = {
        streamOpen: true,
        pendingSteps: [...pendingSteps, step],
        pendingNextBatch: null,
        pendingConfirmation: null,
        pendingCompleted: null,
        pendingCancelled: null,
      };
    }
    return patch;
  }

  private resolveSealPatch(payload: TaskPlannerSealPayload): Partial<TaskPlannerBody> {
    const now = Date.now();
    const inFlightSteps = this.body?.inFlightSteps ?? [];
    const pendingSteps = this.body?.pendingSteps ?? [];
    const collectedResults = this.body?.collectedResults ?? [];
    const isIdleExecuting =
      this.body?.phase === 'executing' &&
      inFlightSteps.length === 0 &&
      this.body?.stagedDelayedBatch === null;
    const isDrained = isIdleExecuting && pendingSteps.length === 0;
    const canFlushPending =
      inFlightSteps.length === 0 &&
      pendingSteps.length > 0 &&
      !this.body?.activeConfirmation &&
      this.body?.stagedDelayedBatch === null;

    let patch: Partial<TaskPlannerBody>;
    if (isDrained) {
      patch =
        collectedResults.length === 0
          ? this.buildEmptyCompletedPatch(payload.taskId, this.body?.goal ?? '', now)
          : this.buildCompletedTaskPatch(payload.taskId, collectedResults);
    } else if (canFlushPending) {
      patch = this.buildNextBatchPatch(payload.taskId, pendingSteps, collectedResults, false);
    } else {
      patch = {
        streamOpen: false,
        pendingNextBatch: null,
        pendingConfirmation: null,
        pendingCompleted: null,
        pendingCancelled: null,
      };
    }
    return patch;
  }

  private buildWaitInFlightPatch(
    remainingInFlight: TaskStep[],
    effectivePending: TaskStep[],
    nextCollected: TaskStepResult[],
    streamOpen: boolean,
  ): Partial<TaskPlannerBody> {
    return {
      streamOpen,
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
    streamOpen: boolean,
    now: number,
  ): Partial<TaskPlannerBody> {
    const scheduled = this.buildScheduledBatchFields(
      taskId,
      this.body?.goal ?? '',
      batch,
      now,
    );
    return {
      streamOpen,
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
    streamOpen: boolean,
  ): Partial<TaskPlannerBody> {
    const { batch, remaining } = this.selectNextExecutableBatch(effectivePending);
    const needsConfirmation = batch.some((step) => step.requiresConfirmation === true);
    const hasGroupedConfirmation = batch.some(
      (step) => step.requiresConfirmation === true && Boolean(step.confirmationGroup),
    );
    const now = Date.now();
    const approvedConfirmationGroups = this.body?.approvedConfirmationGroups ?? [];
    let patch: Partial<TaskPlannerBody>;
    if (streamOpen && hasGroupedConfirmation) {
      patch = {
        phase: 'executing',
        streamOpen: true,
        inFlightSteps: [],
        pendingSteps: effectivePending,
        collectedResults: nextCollected,
        pendingNextBatch: null,
        pendingConfirmation: null,
        pendingCompleted: null,
        pendingCancelled: null,
        stagedDelayedBatch: null,
      };
    } else if (needsConfirmation) {
      patch = this.buildConfirmationRequiredPatch(
        taskId,
        this.body?.goal ?? '',
        batch,
        remaining,
        nextCollected,
        now,
        streamOpen,
        approvedConfirmationGroups,
      );
    } else {
      patch = this.buildExecutableNextBatchPatch(
        taskId,
        batch,
        remaining,
        nextCollected,
        streamOpen,
        now,
      );
    }
    return patch;
  }

  private triggerConfirmationExpired(taskId: string, confirmationId: string): void {
    const active = this.body?.activeConfirmation;
    const isStillAwaiting = Boolean(
      this.body?.phase === 'awaiting_confirmation' &&
        active?.taskId === taskId &&
        active?.confirmationId === confirmationId,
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
      const patch: Partial<TaskPlannerBody> = {
        pendingNextBatch: { ...staged, timestamp: Date.now() },
        pendingConfirmation: null,
        pendingCompleted: null,
        pendingCancelled: null,
        stagedDelayedBatch: null,
      };
      this.updateDisposition(patch);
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
      streamOpen: false,
      activeConfirmation: null,
      approvedConfirmationGroups: [],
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

  private buildDrainedResultPatch(
    taskId: string,
    nextCollected: TaskStepResult[],
    streamOpen: boolean,
  ): Partial<TaskPlannerBody> {
    const patch = streamOpen
      ? {
          phase: 'executing' as const,
          streamOpen: true,
          inFlightSteps: [],
          pendingSteps: [],
          collectedResults: nextCollected,
          pendingNextBatch: null,
          pendingConfirmation: null,
          pendingCompleted: null,
          pendingCancelled: null,
          stagedDelayedBatch: null,
        }
      : this.buildCompletedTaskPatch(taskId, nextCollected);
    return patch;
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
    const nextStreamOpen = result.ok && this.body?.streamOpen === true;

    let patch: Partial<TaskPlannerBody>;
    if (remainingInFlight.length > 0) {
      patch = this.buildWaitInFlightPatch(
        remainingInFlight,
        effectivePending,
        nextCollected,
        nextStreamOpen,
      );
    } else if (effectivePending.length > 0) {
      patch = this.buildNextBatchPatch(
        payload.taskId,
        effectivePending,
        nextCollected,
        nextStreamOpen,
      );
    } else {
      patch = this.buildDrainedResultPatch(payload.taskId, nextCollected, nextStreamOpen);
    }
    return patch;
  }

  private buildCancelPatch(payload: TaskPlannerCancelPayload): Partial<TaskPlannerBody> {
    const targetTaskId = payload.taskId ?? this.body?.taskId ?? '';
    const retainedSteps = payload.keepPersistent
      ? (this.body?.pendingSteps ?? []).filter((step) => step.persistOnCancel === true)
      : [];
    const hasRetained = Boolean(payload.keepPersistent && retainedSteps.length > 0);
    const approvedConfirmationGroups = hasRetained
      ? (this.body?.approvedConfirmationGroups ?? [])
      : [];

    return {
      phase: hasRetained ? 'executing' : 'idle',
      streamOpen: false,
      activeConfirmation: null,
      approvedConfirmationGroups,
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
    const activeGroup = this.body?.activeConfirmation?.confirmationGroup;
    const existingGroups = this.body?.approvedConfirmationGroups ?? [];
    const nextApprovedGroups =
      activeGroup && !existingGroups.includes(activeGroup)
        ? [...existingGroups, activeGroup]
        : existingGroups;
    const confirmedSteps = (this.body?.inFlightSteps ?? []).map((step) =>
      step.requiresConfirmation === true
        ? {
            ...step,
            requiresConfirmation: false,
            args: { ...step.args, confirmed: true },
          }
        : step,
    );
    const nextPendingSteps = activeGroup
      ? (this.body?.pendingSteps ?? []).map((step) =>
          step.confirmationGroup === activeGroup
            ? {
                ...step,
                requiresConfirmation: false,
                args: { ...step.args, confirmed: true },
              }
            : step,
        )
      : [...(this.body?.pendingSteps ?? [])];
    const now = Date.now();
    const scheduled = this.buildScheduledBatchFields(
      payload.taskId,
      this.body?.goal ?? '',
      confirmedSteps,
      now,
    );
    return {
      phase: 'executing',
      activeConfirmation: null,
      approvedConfirmationGroups: nextApprovedGroups,
      inFlightSteps: confirmedSteps,
      pendingSteps: nextPendingSteps,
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
