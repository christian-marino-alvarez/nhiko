export const TASK_PLANNER_CAPABILITY_ID = 'task-planner';
export const OFFSCREEN_TASK_PLANNER_CAPABILITY_ID = 'offscreen-task-planner';
export const TASK_PLANNER_MAX_STEP_DELAY_MS = 15000;

export const SignalType = {
  COMMIT: 'task-planner.commit',
  RECORD_RESULT: 'task-planner.record-result',
  CANCEL: 'task-planner.cancel',

  NEXT_BATCH: 'task-planner.next-batch',
  COMPLETED: 'task-planner.completed',
  CANCELLED: 'task-planner.cancelled',
} as const;

export const DataType = {
  COMMIT_PAYLOAD: 'task-planner.commit.payload',
  RECORD_RESULT_PAYLOAD: 'task-planner.record-result.payload',
  CANCEL_PAYLOAD: 'task-planner.cancel.payload',
  NEXT_BATCH_PAYLOAD: 'task-planner.next-batch.payload',
  COMPLETED_PAYLOAD: 'task-planner.completed.payload',
  CANCELLED_PAYLOAD: 'task-planner.cancelled.payload',
} as const;

export const DEFAULT_TASK_PLANNER_BODY = {
  taskId: null as string | null,
  goal: null as string | null,
  phase: 'idle' as 'idle' | 'executing' | 'completed',
  inFlightSteps: [] as Array<{
    id: string;
    action: string;
    args: Record<string, unknown>;
    mutex?: string;
    resource?: string;
    mutates?: boolean;
    persistOnCancel?: boolean;
    delayMs?: number;
  }>,
  pendingSteps: [] as Array<{
    id: string;
    action: string;
    args: Record<string, unknown>;
    mutex?: string;
    resource?: string;
    mutates?: boolean;
    persistOnCancel?: boolean;
    delayMs?: number;
  }>,
  collectedResults: [] as Array<{
    stepId: string;
    action: string;
    ok: boolean;
    summary: string;
    data?: Record<string, unknown>;
    mediaDataUrl?: string;
    hasPresentableOutput?: boolean;
    shortCircuit?: boolean;
  }>,
  pendingNextBatch: null as {
    taskId: string;
    goal: string;
    steps: Array<{
      id: string;
      action: string;
      args: Record<string, unknown>;
      mutex?: string;
      resource?: string;
      mutates?: boolean;
      persistOnCancel?: boolean;
      delayMs?: number;
    }>;
    timestamp: number;
  } | null,
  nextBatchEventId: 0,
  pendingCompleted: null as {
    taskId: string;
    goal: string;
    status: 'completed' | 'short_circuited' | 'failed' | 'empty';
    results: Array<{
      stepId: string;
      action: string;
      ok: boolean;
      summary: string;
      data?: Record<string, unknown>;
      mediaDataUrl?: string;
      hasPresentableOutput?: boolean;
      shortCircuit?: boolean;
    }>;
    timestamp: number;
  } | null,
  completedEventId: 0,
  pendingCancelled: null as {
    taskId: string;
    reason?: string;
    retainedSteps: Array<{
      id: string;
      action: string;
      args: Record<string, unknown>;
      mutex?: string;
      resource?: string;
      mutates?: boolean;
      persistOnCancel?: boolean;
      delayMs?: number;
    }>;
    timestamp: number;
  } | null,
  cancelledEventId: 0,
} as const;
