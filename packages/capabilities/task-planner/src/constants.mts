export const TASK_PLANNER_CAPABILITY_ID = 'task-planner';
export const OFFSCREEN_TASK_PLANNER_CAPABILITY_ID = 'offscreen-task-planner';
export const TASK_PLANNER_MAX_STEP_DELAY_MS = 15000;
export const TASK_PLANNER_CONFIRMATION_TIMEOUT_MS = 60_000;

export const SignalType = {
  COMMIT: 'task-planner.commit',
  ENQUEUE: 'task-planner.enqueue',
  SEAL: 'task-planner.seal',
  RECORD_RESULT: 'task-planner.record-result',
  CANCEL: 'task-planner.cancel',
  CONFIRM: 'task-planner.confirm',
  REJECT: 'task-planner.reject',

  NEXT_BATCH: 'task-planner.next-batch',
  CONFIRMATION_REQUIRED: 'task-planner.confirmation-required',
  COMPLETED: 'task-planner.completed',
  CANCELLED: 'task-planner.cancelled',
} as const;

export const DataType = {
  COMMIT_PAYLOAD: 'task-planner.commit.payload',
  ENQUEUE_PAYLOAD: 'task-planner.enqueue.payload',
  SEAL_PAYLOAD: 'task-planner.seal.payload',
  RECORD_RESULT_PAYLOAD: 'task-planner.record-result.payload',
  CANCEL_PAYLOAD: 'task-planner.cancel.payload',
  CONFIRM_PAYLOAD: 'task-planner.confirm.payload',
  REJECT_PAYLOAD: 'task-planner.reject.payload',
  NEXT_BATCH_PAYLOAD: 'task-planner.next-batch.payload',
  CONFIRMATION_REQUIRED_PAYLOAD: 'task-planner.confirmation-required.payload',
  COMPLETED_PAYLOAD: 'task-planner.completed.payload',
  CANCELLED_PAYLOAD: 'task-planner.cancelled.payload',
} as const;

export const DEFAULT_TASK_PLANNER_BODY = {
  taskId: null as string | null,
  goal: null as string | null,
  phase: 'idle' as 'idle' | 'executing' | 'awaiting_confirmation' | 'completed',
  streamOpen: false as boolean,
  approvedConfirmationGroups: [] as string[],
  activeConfirmation: null as {
    taskId: string;
    confirmationId: string;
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
      requiresConfirmation?: boolean;
      confirmationGroup?: string;
      confirmationTitle?: string;
      confirmationSummary?: string;
    }>;
    title: string;
    summary: string;
    summaries?: string[];
    confirmationGroup?: string;
    expiresAt: number;
    timestamp: number;
  } | null,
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
    hasPresentableOutput?: boolean;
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
  stagedDelayedBatch: null as {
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
      requiresConfirmation?: boolean;
      confirmationGroup?: string;
      confirmationTitle?: string;
      confirmationSummary?: string;
    }>;
    timestamp: number;
  } | null,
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
      hasPresentableOutput?: boolean;
    }>;
    timestamp: number;
  } | null,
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
  pendingConfirmation: null as {
    taskId: string;
    confirmationId: string;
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
      requiresConfirmation?: boolean;
      confirmationGroup?: string;
      confirmationTitle?: string;
      confirmationSummary?: string;
    }>;
    title: string;
    summary: string;
    summaries?: string[];
    confirmationGroup?: string;
    expiresAt: number;
    timestamp: number;
  } | null,
} as const;
