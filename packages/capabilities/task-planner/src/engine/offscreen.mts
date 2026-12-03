import {
  Capability,
  type Disposition,
  type Signal,
  onDispositionChanged,
} from '@christian-marino-alvarez/uca-core';
import {
  DEFAULT_TASK_PLANNER_BODY,
  DataType,
  OFFSCREEN_TASK_PLANNER_CAPABILITY_ID,
  SignalType,
} from '../constants.mjs';
import { selectNextExecutableBatch } from '../helpers.mjs';
import {
  taskPlannerCancelPayloadSchema,
  taskPlannerCommitPayloadSchema,
  taskPlannerRecordResultPayloadSchema,
} from '../schema.mjs';
import type {
  TaskPlannerBody,
  TaskPlannerCancelPayload,
  TaskPlannerCommitPayload,
  TaskPlannerRecordResultPayload,
  TaskStep,
  TaskStepResult,
} from '../types.mjs';

const pendingBatchTimers = new WeakMap<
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
    reactTo: [SignalType.COMMIT, SignalType.RECORD_RESULT, SignalType.CANCEL],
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
    ],
    outputs: [
      {
        signal: SignalType.NEXT_BATCH,
        type: DataType.NEXT_BATCH_PAYLOAD,
        description: 'Dispatch next non-conflicting batch of steps',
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
      pendingCompleted: {
        taskId: payload.taskId,
        goal: payload.goal,
        status: 'empty',
        results: [],
        timestamp: now,
      },
      completedEventId: (this.body?.completedEventId ?? 0) + 1,
    };
  }

  private buildStartBatchPatch(
    payload: TaskPlannerCommitPayload,
    now: number,
  ): Partial<TaskPlannerBody> {
    const { batch, remaining } = selectNextExecutableBatch(payload.steps);
    return {
      taskId: payload.taskId,
      goal: payload.goal,
      phase: 'executing',
      inFlightSteps: batch,
      pendingSteps: remaining,
      collectedResults: [],
      pendingNextBatch: {
        taskId: payload.taskId,
        goal: payload.goal,
        steps: batch,
        timestamp: now,
      },
      nextBatchEventId: (this.body?.nextBatchEventId ?? 0) + 1,
    };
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
    };
  }

  private buildNextBatchPatch(
    taskId: string,
    effectivePending: TaskStep[],
    nextCollected: TaskStepResult[],
  ): Partial<TaskPlannerBody> {
    const { batch, remaining } = selectNextExecutableBatch(effectivePending);
    const delayMs = Math.max(0, ...batch.map((step) => step.delayMs ?? 0));
    const currentEventId = this.body?.nextBatchEventId ?? 0;

    if (delayMs > 0) {
      scheduleDelayedNextBatch(this, taskId, delayMs, (readyTaskId) => {
        this.triggerDelayedNextBatch(readyTaskId);
      });
    }

    return {
      inFlightSteps: batch,
      pendingSteps: remaining,
      collectedResults: nextCollected,
      pendingNextBatch: {
        taskId,
        goal: this.body?.goal ?? '',
        steps: batch,
        timestamp: Date.now(),
      },
      ...(delayMs === 0 ? { nextBatchEventId: currentEventId + 1 } : {}),
    };
  }

  private triggerDelayedNextBatch(taskId: string): void {
    const isPendingReady = Boolean(
      this.body?.phase === 'executing' &&
        this.body.taskId === taskId &&
        this.body.pendingNextBatch?.taskId === taskId,
    );
    if (isPendingReady) {
      this.updateDisposition({
        nextBatchEventId: (this.body?.nextBatchEventId ?? 0) + 1,
      });
    }
  }

  private buildCompletedTaskPatch(
    taskId: string,
    nextCollected: TaskStepResult[],
  ): Partial<TaskPlannerBody> {
    const hasFailure = nextCollected.some((item) => !item.ok);
    const hasShortCircuit = nextCollected.some((item) => item.shortCircuit === true);
    const status: 'completed' | 'short_circuited' | 'failed' = hasFailure
      ? 'failed'
      : hasShortCircuit
        ? 'short_circuited'
        : 'completed';

    return {
      phase: 'completed',
      inFlightSteps: [],
      pendingSteps: [],
      collectedResults: nextCollected,
      pendingCompleted: {
        taskId,
        goal: this.body?.goal ?? '',
        status,
        results: nextCollected,
        timestamp: Date.now(),
      },
      completedEventId: (this.body?.completedEventId ?? 0) + 1,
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
      ...(payload.mediaDataUrl ? { mediaDataUrl: payload.mediaDataUrl } : {}),
      ...(payload.hasPresentableOutput !== undefined
        ? { hasPresentableOutput: payload.hasPresentableOutput }
        : {}),
      ...(payload.shortCircuit !== undefined ? { shortCircuit: payload.shortCircuit } : {}),
    };
    const remainingInFlight = (this.body?.inFlightSteps ?? []).filter(
      (step) => step.id !== result.stepId,
    );
    const nextCollected = [...(this.body?.collectedResults ?? []), result];
    const shouldShortCircuit = Boolean(result.shortCircuit) || !result.ok;
    const effectivePending = shouldShortCircuit ? [] : [...(this.body?.pendingSteps ?? [])];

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

    return {
      phase: 'idle',
      inFlightSteps: [],
      pendingSteps: [],
      pendingCancelled: {
        taskId: targetTaskId,
        ...(payload.reason ? { reason: payload.reason } : {}),
        retainedSteps,
        timestamp: Date.now(),
      },
      cancelledEventId: (this.body?.cancelledEventId ?? 0) + 1,
    };
  }

  private handleCommit(signal: Signal): void {
    const parsed = taskPlannerCommitPayloadSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      clearPendingBatchTimer(this);
      this.updateDisposition(this.resolveCommitPatch(parsed.data));
    }
  }

  private handleRecordResult(signal: Signal): void {
    const parsed = taskPlannerRecordResultPayloadSchema.safeParse(signal?.value ?? {});
    if (parsed.success && this.body?.phase === 'executing' && this.body.taskId === parsed.data.taskId) {
      this.updateDisposition(this.resolveRecordResultPatch(parsed.data));
    }
  }

  private handleCancel(signal: Signal): void {
    const parsed = taskPlannerCancelPayloadSchema.safeParse(signal?.value ?? {});
    if (parsed.success && (!parsed.data.taskId || parsed.data.taskId === this.body?.taskId)) {
      clearPendingBatchTimer(this);
      this.updateDisposition(this.buildCancelPatch(parsed.data));
    }
  }

  protected override onDenervated(): void {
    clearPendingBatchTimer(this);
  }

  @onDispositionChanged<number>('nextBatchEventId')
  private onNextBatchEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.pendingNextBatch) {
      this.pulse(SignalType.NEXT_BATCH, this.body.pendingNextBatch);
    }
  }

  @onDispositionChanged<number>('completedEventId')
  private onCompletedEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.pendingCompleted) {
      this.pulse(SignalType.COMPLETED, this.body.pendingCompleted);
    }
  }

  @onDispositionChanged<number>('cancelledEventId')
  private onCancelledEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.pendingCancelled) {
      this.pulse(SignalType.CANCELLED, this.body.pendingCancelled);
    }
  }
}

export default OffscreenTaskPlanner;
