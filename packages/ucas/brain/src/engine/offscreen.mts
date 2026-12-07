import {
  type Cooky,
  type Disposition,
  type Signal,
  Uca,
  onDispositionEqual,
  onDispositionPresent,
} from '@christian-marino-alvarez/uca-core';
import {
  DataType as TaskContextDataType,
  SignalType as TaskContextSignalType,
} from '@nhiko/capability-task-context/constants';
import { OffscreenTaskContext } from '@nhiko/capability-task-context/engine/offscreen';
import type { TaskContextReady, TaskContextRefreshNeeded } from '@nhiko/capability-task-context/types';
import {
  DataType as TaskInterpreterDataType,
  SignalType as TaskInterpreterSignalType,
} from '@nhiko/capability-task-interpreter/constants';
import { OffscreenTaskInterpreter } from '@nhiko/capability-task-interpreter/engine/offscreen';
import type {
  TaskInterpreterInterpreted,
  TaskInterpreterNoop,
  TaskInterpreterReady,
} from '@nhiko/capability-task-interpreter/types';
import {
  DataType as TaskPlannerDataType,
  SignalType as TaskPlannerSignalType,
  TASK_PLANNER_MAX_STEP_DELAY_MS,
} from '@nhiko/capability-task-planner/constants';
import { OffscreenTaskPlanner } from '@nhiko/capability-task-planner/engine/offscreen';
import type {
  TaskPlannerCancelled,
  TaskPlannerCompleted,
  TaskPlannerConfirmationRequired,
  TaskPlannerNextBatch,
  TaskStep,
  TaskStepResult,
} from '@nhiko/capability-task-planner/types';
import {
  DataType as LlmDataType,
  LlmIntent,
  LlmRoutingPolicy,
  SignalType as LlmSignalType,
} from '@nhiko/uca-llm/constants';
import { OffscreenLlmUca } from '@nhiko/uca-llm/engine/offscreen';
import type {
  NavigationPageChangedResult,
  NavigationSessionUpdatedResult,
} from '@nhiko/uca-navigation/types';
import {
  DataType as PageObserverDataType,
  SignalType as PageObserverSignalType,
} from '@nhiko/uca-page-observer/constants';
import { OffscreenPageObserverUca } from '@nhiko/uca-page-observer/engine/offscreen';
import type {
  PageObserverCaptureNeeded,
  PageObserverContext,
  PageObserverIdle,
  PageObserverInferCancel,
  PageObserverInferNeeded,
  PageObserverObserveNeeded,
  PageObserverPagesRecalled,
  PageObserverReadTextNeeded,
  PageObserverSettled,
  PageObserverSyncPayload,
} from '@nhiko/uca-page-observer/types';
import {
  DataType as ToolDispatcherDataType,
  SignalType as ToolDispatcherSignalType,
} from '@nhiko/uca-tool-dispatcher/constants';
import { OffscreenToolDispatcherUca } from '@nhiko/uca-tool-dispatcher/engine/offscreen';
import type {
  ToolDispatcherConfirmationResponse,
  ToolDispatcherFailed,
  ToolDispatcherPageTextRead,
  ToolDispatcherStepCompleted,
  ToolDispatcherToolsUpdated,
  ToolDispatcherVisualCaptureFailed,
  ToolDispatcherVisualCaptured,
} from '@nhiko/uca-tool-dispatcher/types';
import { z } from 'zod';
import {
  BRAIN_AUTO_FILTER_DIRECTIVE,
  BRAIN_AUTO_FILTER_TURN_PREFIX,
  BRAIN_DEFAULT_LANGUAGE,
  BRAIN_EVALUATE_TURN_PURPOSE,
  BRAIN_MAX_FILTER_CONTINUATION_ROUNDS,
  BRAIN_MAX_FLOW_STEPS,
  BRAIN_MAX_PLAN_ROUNDS,
  BRAIN_NOOP_TOOL_DESC,
  BRAIN_NOOP_TOOL_NAME,
  BRAIN_PAGE_LOAD_SUMMARY_PURPOSE,
  BRAIN_PLAN_RULES,
  BRAIN_REASONING_PURPOSE,
  BRAIN_SEQUENTIAL_VISUAL_STEP_DELAY_MS,
  BRAIN_SYNTHESIS_RULES,
  BRAIN_UCA_ID,
  DataType,
  MAX_BRAIN_RECENT_DIALOGS,
  MAX_BRAIN_TURN_QUEUE,
  SignalType,
} from '../constants.mjs';
import {
  brainAnalysisResponseSchema,
  brainCancelPayloadSchema,
  brainGetSessionPayloadSchema,
  brainMemorySyncedPayloadSchema,
  brainPlannedActionsResponseSchema,
  brainSetSyncPayloadSchema,
  brainTurnPayloadSchema,
} from '../schema.mjs';
import type {
  BrainAction,
  BrainAssistedFilterContinuation,
  BrainBody,
  BrainCompletedResult,
  BrainDialogEntry,
  BrainFailedResult,
  BrainMemorySyncedPayload,
  BrainSignalCommand,
  BrainStepResultSummary,
  BrainSyncUpdatedResult,
  BrainTurnPayload,
} from '../types.mjs';

const BRAIN_ANALYSIS_RESPONSE_JSON_SCHEMA = z.toJSONSchema(
  brainAnalysisResponseSchema,
) as Record<string, unknown>;

export class OffscreenBrainUca extends Uca<BrainBody> {
  static readonly __ID__ = BRAIN_UCA_ID;
  static readonly AIM =
    'Pure Sistema 2 cognitive reasoner attending user turns, planning ordered tool sequences from discovered tool descriptors, validating execution outcomes, and synthesizing spoken/factual responses.';

  static override disposition: Disposition<BrainBody> = {
    aim: {
      description: OffscreenBrainUca.AIM,
      body: {} as BrainBody,
    },
    reactTo: [
      SignalType.TURN,
      SignalType.CANCEL,
      SignalType.SET_SYNC,
      SignalType.MEMORY_SYNCED,
      SignalType.GET_SESSION,
      LlmSignalType.STATUS,
      LlmSignalType.SESSION_CREATED,
      LlmSignalType.RESPONSE,
      LlmSignalType.ERROR,
      TaskContextSignalType.REFRESH_NEEDED,
      TaskContextSignalType.READY,
      TaskPlannerSignalType.NEXT_BATCH,
      TaskPlannerSignalType.CONFIRMATION_REQUIRED,
      TaskPlannerSignalType.COMPLETED,
      TaskPlannerSignalType.CANCELLED,
      TaskInterpreterSignalType.NOOP,
      TaskInterpreterSignalType.READY,
      TaskInterpreterSignalType.INTERPRETED,
      ToolDispatcherSignalType.TOOLS_UPDATED,
      ToolDispatcherSignalType.STEP_COMPLETED,
      ToolDispatcherSignalType.VISUAL_CAPTURED,
      ToolDispatcherSignalType.VISUAL_CAPTURE_FAILED,
      ToolDispatcherSignalType.PAGE_TEXT_READ,
      ToolDispatcherSignalType.PAGE_CHANGED,
      ToolDispatcherSignalType.SESSION_UPDATED,
      ToolDispatcherSignalType.PAGE_EVENT,
      ToolDispatcherSignalType.CONFIRMATION_RESPONSE,
      ToolDispatcherSignalType.FAILED,
      PageObserverSignalType.OBSERVE_NEEDED,
      PageObserverSignalType.CAPTURE_NEEDED,
      PageObserverSignalType.READ_TEXT_NEEDED,
      PageObserverSignalType.INFER_NEEDED,
      PageObserverSignalType.INFER_CANCEL,
      PageObserverSignalType.SETTLED,
      PageObserverSignalType.IDLE,
      PageObserverSignalType.PAGES_RECALLED,
    ],
    inputs: [
      {
        signal: SignalType.TURN,
        type: DataType.TURN_PAYLOAD,
        schema: brainTurnPayloadSchema,
        description: 'Evaluate a user turn and execute ordered tool sequences',
        handler: OffscreenBrainUca.prototype.handleTurn,
      },
      {
        signal: SignalType.CANCEL,
        type: DataType.CANCEL_PAYLOAD,
        schema: brainCancelPayloadSchema,
        description: 'Cancel active turn planning or non-persistent tool execution on barge-in',
        handler: OffscreenBrainUca.prototype.handleCancel,
      },
      {
        signal: SignalType.SET_SYNC,
        type: DataType.SET_SYNC_PAYLOAD,
        schema: brainSetSyncPayloadSchema,
        description: 'Synchronize Brain turn state with Assistant session status',
        handler: OffscreenBrainUca.prototype.handleSetSync,
      },
      {
        signal: SignalType.MEMORY_SYNCED,
        type: DataType.MEMORY_SYNCED_PAYLOAD,
        schema: brainMemorySyncedPayloadSchema,
        description: 'Hydrate recalled Tier-2/Tier-3 cognitive learnings and context from Hippocampus',
        handler: OffscreenBrainUca.prototype.handleMemorySynced,
      },
      {
        signal: SignalType.GET_SESSION,
        type: DataType.GET_SESSION_PAYLOAD,
        schema: brainGetSessionPayloadSchema,
        description: 'Request current NavigationSession snapshot from ToolDispatcher',
        handler: OffscreenBrainUca.prototype.handleGetSession,
      },
      {
        signal: LlmSignalType.STATUS,
        type: LlmDataType.STATUS_RESULT,
        description: 'Track cloud LLM readiness',
        handler: OffscreenBrainUca.prototype.handleLlmStatus,
      },
      {
        signal: LlmSignalType.SESSION_CREATED,
        type: LlmDataType.SESSION_CREATED_RESULT,
        description: 'Mark cloud LLM session as ready',
        handler: OffscreenBrainUca.prototype.handleLlmSessionCreated,
      },
      {
        signal: LlmSignalType.RESPONSE,
        type: LlmDataType.RESPONSE_RESULT,
        description: 'Consume planned actions or synthesized analysis from cloud LLM',
        handler: OffscreenBrainUca.prototype.handleLlmResponse,
      },
      {
        signal: LlmSignalType.ERROR,
        type: LlmDataType.ERROR_RESULT,
        description: 'Handle cloud LLM inference errors safely',
        handler: OffscreenBrainUca.prototype.handleLlmError,
      },
      {
        signal: TaskContextSignalType.REFRESH_NEEDED,
        type: TaskContextDataType.REFRESH_NEEDED_PAYLOAD,
        description: 'Hydrate missing context slots before planning',
        handler: OffscreenBrainUca.prototype.handleTaskContextRefreshNeeded,
      },
      {
        signal: TaskContextSignalType.READY,
        type: TaskContextDataType.READY_PAYLOAD,
        description: 'Start LLM tool planning once TaskContext slots are ready',
        handler: OffscreenBrainUca.prototype.handleTaskContextReady,
      },
      {
        signal: TaskPlannerSignalType.NEXT_BATCH,
        type: TaskPlannerDataType.NEXT_BATCH_PAYLOAD,
        description: 'Dispatch next dependency-safe batch of tool calls',
        handler: OffscreenBrainUca.prototype.handleTaskPlannerNextBatch,
      },
      {
        signal: TaskPlannerSignalType.CONFIRMATION_REQUIRED,
        type: TaskPlannerDataType.CONFIRMATION_REQUIRED_PAYLOAD,
        description: 'Publish confirmation request to PiP UI via ToolDispatcher',
        handler: OffscreenBrainUca.prototype.handleTaskPlannerConfirmationRequired,
      },
      {
        signal: TaskPlannerSignalType.COMPLETED,
        type: TaskPlannerDataType.COMPLETED_PAYLOAD,
        description: 'Evaluate collected tool step results via TaskInterpreter',
        handler: OffscreenBrainUca.prototype.handleTaskPlannerCompleted,
      },
      {
        signal: TaskPlannerSignalType.CANCELLED,
        type: TaskPlannerDataType.CANCELLED_PAYLOAD,
        description: 'Emit cancellation notice after TaskPlanner aborts',
        handler: OffscreenBrainUca.prototype.handleTaskPlannerCancelled,
      },
      {
        signal: TaskInterpreterSignalType.NOOP,
        type: TaskInterpreterDataType.NOOP_PAYLOAD,
        description: 'Emit direct completion or trigger post-action visual capture',
        handler: OffscreenBrainUca.prototype.handleTaskInterpreterNoop,
      },
      {
        signal: TaskInterpreterSignalType.READY,
        type: TaskInterpreterDataType.READY_PAYLOAD,
        description: 'Invoke cloud LLM to synthesize readable factual summary',
        handler: OffscreenBrainUca.prototype.handleTaskInterpreterReady,
      },
      {
        signal: TaskInterpreterSignalType.INTERPRETED,
        type: TaskInterpreterDataType.INTERPRETED_PAYLOAD,
        description: 'Consume parsed structured interpretation from TaskInterpreter',
        handler: OffscreenBrainUca.prototype.handleTaskInterpreterInterpreted,
      },
      {
        signal: ToolDispatcherSignalType.TOOLS_UPDATED,
        type: ToolDispatcherDataType.TOOLS_UPDATED_RESULT,
        description: 'Update discovered toolsByName registry from ToolDispatcher',
        handler: OffscreenBrainUca.prototype.handleToolToolsUpdated,
      },
      {
        signal: ToolDispatcherSignalType.STEP_COMPLETED,
        type: ToolDispatcherDataType.STEP_COMPLETED_RESULT,
        description: 'Record completed tool step result in TaskPlanner',
        handler: OffscreenBrainUca.prototype.handleToolStepCompleted,
      },
      {
        signal: ToolDispatcherSignalType.VISUAL_CAPTURED,
        type: ToolDispatcherDataType.VISUAL_CAPTURED_RESULT,
        description: 'Forward captured screenshot to PageObserver',
        handler: OffscreenBrainUca.prototype.handleToolVisualCaptured,
      },
      {
        signal: ToolDispatcherSignalType.VISUAL_CAPTURE_FAILED,
        type: ToolDispatcherDataType.VISUAL_CAPTURE_FAILED_RESULT,
        description: 'Forward visual capture failure to PageObserver',
        handler: OffscreenBrainUca.prototype.handleToolVisualCaptureFailed,
      },
      {
        signal: ToolDispatcherSignalType.PAGE_TEXT_READ,
        type: ToolDispatcherDataType.PAGE_TEXT_READ_RESULT,
        description: 'Forward full-page text read result to PageObserver',
        handler: OffscreenBrainUca.prototype.handleToolPageTextRead,
      },
      {
        signal: ToolDispatcherSignalType.PAGE_CHANGED,
        type: ToolDispatcherDataType.PAGE_CHANGED_RESULT,
        description: 'Forward page-changed event to Assistant and PageObserver',
        handler: OffscreenBrainUca.prototype.handleToolPageChanged,
      },
      {
        signal: ToolDispatcherSignalType.SESSION_UPDATED,
        type: ToolDispatcherDataType.SESSION_UPDATED_RESULT,
        description: 'Update cached NavigationSession and sync PageObserver',
        handler: OffscreenBrainUca.prototype.handleToolSessionUpdated,
      },
      {
        signal: ToolDispatcherSignalType.PAGE_EVENT,
        type: ToolDispatcherDataType.PAGE_EVENT_RESULT,
        description: 'Forward page DOM event to PageObserver',
        handler: OffscreenBrainUca.prototype.handleToolPageEvent,
      },
      {
        signal: ToolDispatcherSignalType.CONFIRMATION_RESPONSE,
        type: ToolDispatcherDataType.CONFIRMATION_RESPONSE_RESULT,
        description: 'Forward user confirmation decision to TaskPlanner',
        handler: OffscreenBrainUca.prototype.handleToolConfirmationResponse,
      },
      {
        signal: ToolDispatcherSignalType.FAILED,
        type: ToolDispatcherDataType.FAILED_RESULT,
        description: 'Emit unattached tool execution failure',
        handler: OffscreenBrainUca.prototype.handleToolFailed,
      },
      {
        signal: PageObserverSignalType.OBSERVE_NEEDED,
        type: PageObserverDataType.OBSERVE_NEEDED_RESULT,
        description: 'Forward page.observe request to ToolDispatcher',
        handler: OffscreenBrainUca.prototype.handlePageObserverObserveNeeded,
      },
      {
        signal: PageObserverSignalType.CAPTURE_NEEDED,
        type: PageObserverDataType.CAPTURE_NEEDED_RESULT,
        description: 'Forward capture_visible request to ToolDispatcher',
        handler: OffscreenBrainUca.prototype.handlePageObserverCaptureNeeded,
      },
      {
        signal: PageObserverSignalType.READ_TEXT_NEEDED,
        type: PageObserverDataType.READ_TEXT_NEEDED_RESULT,
        description: 'Forward page.read_text request to ToolDispatcher',
        handler: OffscreenBrainUca.prototype.handlePageObserverReadTextNeeded,
      },
      {
        signal: PageObserverSignalType.INFER_NEEDED,
        type: PageObserverDataType.INFER_NEEDED_RESULT,
        description: 'Execute 0-tool visual/text LLM synthesis requested by PageObserver',
        handler: OffscreenBrainUca.prototype.handlePageObserverInferNeeded,
      },
      {
        signal: PageObserverSignalType.INFER_CANCEL,
        type: PageObserverDataType.INFER_CANCEL_RESULT,
        description: 'Abort stale page_summary LLM inference requested by PageObserver',
        handler: OffscreenBrainUca.prototype.handlePageObserverInferCancel,
      },
      {
        signal: PageObserverSignalType.SETTLED,
        type: PageObserverDataType.SETTLED_RESULT,
        description: 'Finalize page summary, trigger auto-filter or drain queued turns',
        handler: OffscreenBrainUca.prototype.handlePageObserverSettled,
      },
      {
        signal: PageObserverSignalType.IDLE,
        type: PageObserverDataType.IDLE_RESULT,
        description: 'Drain queued turns when PageObserver pipeline returns to idle',
        handler: OffscreenBrainUca.prototype.handlePageObserverIdle,
      },
      {
        signal: PageObserverSignalType.PAGES_RECALLED,
        type: PageObserverDataType.PAGES_RECALLED_RESULT,
        description: 'Hydrate matchedVisitedPages and start TaskContext validation',
        handler: OffscreenBrainUca.prototype.handlePageObserverPagesRecalled,
      },
    ],
    outputs: [
      { signal: SignalType.COMPLETED, type: DataType.COMPLETED_RESULT, description: 'Emit completed turn or page summary result' },
      { signal: SignalType.PAGE_CHANGED, type: DataType.PAGE_CHANGED_RESULT, description: 'Forward navigation page change updates' },
      { signal: SignalType.SESSION_UPDATED, type: DataType.SESSION_UPDATED_RESULT, description: 'Forward navigation session updates' },
      { signal: SignalType.SYNC_UPDATED, type: DataType.SYNC_UPDATED_RESULT, description: 'Confirm sync updates' },
      { signal: SignalType.CANCELLED, type: DataType.CANCELLED_RESULT, description: 'Emit cancelled execution notice' },
      { signal: SignalType.FAILED, type: DataType.FAILED_RESULT, description: 'Emit planning or execution error notice' },
      { signal: LlmSignalType.CONFIGURE, type: LlmDataType.CONFIGURE_PAYLOAD, description: 'Configure cloud OffscreenLlmUca' },
      { signal: LlmSignalType.INFER, type: LlmDataType.INFER_PAYLOAD, description: 'Invoke cloud LLM' },
      { signal: LlmSignalType.CANCEL, type: LlmDataType.CANCEL_PAYLOAD, description: 'Cancel active cloud LLM inference' },
      { signal: TaskContextSignalType.ANALYZE, type: TaskContextDataType.ANALYZE_PAYLOAD, description: 'Validate context slots' },
      { signal: TaskContextSignalType.PROVIDE, type: TaskContextDataType.PROVIDE_PAYLOAD, description: 'Provide context slots' },
      { signal: TaskContextSignalType.RESET, type: TaskContextSignalType.RESET, description: 'Reset TaskContext state' },
      { signal: TaskPlannerSignalType.COMMIT, type: TaskPlannerDataType.COMMIT_PAYLOAD, description: 'Commit TaskStep sequence' },
      { signal: TaskPlannerSignalType.RECORD_RESULT, type: TaskPlannerDataType.RECORD_RESULT_PAYLOAD, description: 'Record tool step result' },
      { signal: TaskPlannerSignalType.CANCEL, type: TaskPlannerDataType.CANCEL_PAYLOAD, description: 'Cancel TaskPlanner execution' },
      { signal: TaskPlannerSignalType.CONFIRM, type: TaskPlannerDataType.CONFIRM_PAYLOAD, description: 'Approve awaiting step' },
      { signal: TaskPlannerSignalType.REJECT, type: TaskPlannerDataType.REJECT_PAYLOAD, description: 'Reject awaiting step' },
      { signal: TaskInterpreterSignalType.EVALUATE, type: TaskInterpreterDataType.EVALUATE_PAYLOAD, description: 'Evaluate step results' },
      { signal: TaskInterpreterSignalType.PARSE, type: TaskInterpreterDataType.PARSE_PAYLOAD, description: 'Parse structured LLM JSON' },
      { signal: ToolDispatcherSignalType.EXECUTE_BATCH, type: ToolDispatcherDataType.EXECUTE_BATCH_PAYLOAD, description: 'Execute tool batch' },
      { signal: ToolDispatcherSignalType.CANCEL, type: ToolDispatcherDataType.CANCEL_PAYLOAD, description: 'Cancel active tool calls' },
      { signal: ToolDispatcherSignalType.REFRESH_TOOLS, type: ToolDispatcherDataType.REFRESH_TOOLS_PAYLOAD, description: 'Refresh tool catalogs' },
      { signal: ToolDispatcherSignalType.OBSERVE_PAGE, type: ToolDispatcherDataType.OBSERVE_PAGE_PAYLOAD, description: 'Inject page.observe' },
      { signal: ToolDispatcherSignalType.CAPTURE_VISIBLE, type: ToolDispatcherDataType.CAPTURE_VISIBLE_PAYLOAD, description: 'Capture tab screenshot' },
      { signal: ToolDispatcherSignalType.READ_PAGE_TEXT, type: ToolDispatcherDataType.READ_PAGE_TEXT_PAYLOAD, description: 'Read page text' },
      { signal: ToolDispatcherSignalType.GET_SESSION, type: ToolDispatcherDataType.GET_SESSION_PAYLOAD, description: 'Fetch NavigationSession' },
      { signal: ToolDispatcherSignalType.SET_SESSION, type: ToolDispatcherDataType.SET_SESSION_PAYLOAD, description: 'Update NavigationSession' },
      { signal: ToolDispatcherSignalType.PUBLISH_CONFIRMATION, type: ToolDispatcherDataType.PUBLISH_CONFIRMATION_PAYLOAD, description: 'Publish confirmation prompt' },
      { signal: PageObserverSignalType.SYNC, type: PageObserverDataType.SYNC_PAYLOAD, description: 'Sync PageObserver state' },
      { signal: PageObserverSignalType.CANCEL, type: PageObserverDataType.CANCEL_PAYLOAD, description: 'Cancel PageObserver activity' },
      { signal: PageObserverSignalType.PAGE_CHANGED, type: PageObserverDataType.PAGE_CHANGED_PAYLOAD, description: 'Forward page-changed to PageObserver' },
      { signal: PageObserverSignalType.PAGE_EVENT, type: PageObserverDataType.PAGE_EVENT_PAYLOAD, description: 'Forward page event to PageObserver' },
      { signal: PageObserverSignalType.CAPTURE_AFTER_ACTION, type: PageObserverDataType.CAPTURE_AFTER_ACTION_PAYLOAD, description: 'Trigger post-action capture' },
      { signal: PageObserverSignalType.VISUAL_CAPTURED, type: PageObserverDataType.VISUAL_CAPTURED_PAYLOAD, description: 'Deliver captured screenshot' },
      { signal: PageObserverSignalType.VISUAL_CAPTURE_FAILED, type: PageObserverDataType.VISUAL_CAPTURE_FAILED_PAYLOAD, description: 'Deliver capture failure' },
      { signal: PageObserverSignalType.PAGE_TEXT_READ, type: PageObserverDataType.PAGE_TEXT_READ_PAYLOAD, description: 'Deliver page text result' },
      { signal: PageObserverSignalType.ANALYSIS_PARSED, type: PageObserverDataType.ANALYSIS_PARSED_PAYLOAD, description: 'Deliver parsed analysis' },
      { signal: PageObserverSignalType.INFER_FAILED, type: PageObserverDataType.INFER_FAILED_PAYLOAD, description: 'Deliver synthesis failure' },
      { signal: PageObserverSignalType.RECALL_PAGES, type: PageObserverDataType.RECALL_PAGES_PAYLOAD, description: 'Recall visited pages' },
    ],
  };

  public constructor(id: string = OffscreenBrainUca.__ID__) {
    super(id);
  }

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(OffscreenTaskContext, {
        source: `${this.id}:${OffscreenTaskContext.__ID__}`,
      }),
      this.addToCatalog(OffscreenTaskPlanner, {
        source: `${this.id}:${OffscreenTaskPlanner.__ID__}`,
      }),
      this.addToCatalog(OffscreenTaskInterpreter, {
        source: `${this.id}:${OffscreenTaskInterpreter.__ID__}`,
      }),
      this.addToCatalog(OffscreenLlmUca, { source: `${this.id}:${OffscreenLlmUca.__ID__}` }),
      this.addToCatalog(OffscreenToolDispatcherUca, {
        source: `${this.id}:${OffscreenToolDispatcherUca.__ID__}`,
      }),
      this.addToCatalog(OffscreenPageObserverUca, {
        source: `${this.id}:${OffscreenPageObserverUca.__ID__}`,
      }),
    ];
  }

  protected override onReady(): void {
    this.updateDisposition({ ready: true });
  }

  private handleTurn(signal: Signal): void {
    const parsed = brainTurnPayloadSchema.safeParse(signal?.value);
    const isSuspended = Boolean(this.body?.isSuspended);
    const canResume = parsed.success
      ? this.hasValidActionHash(parsed.data.actionHash, parsed.data.actionHashExpiresAt)
      : false;
    if (parsed.success && (!isSuspended || canResume)) {
      const turnPatch = this.buildIncomingTurnPatch(parsed.data, isSuspended);
      this.updateDisposition(turnPatch);
    }
  }

  private handleCancel(signal: Signal): void {
    const parsed = brainCancelPayloadSchema.safeParse(signal?.value);
    const reason = parsed.success ? (parsed.data?.reason ?? 'cancelled') : 'cancelled';
    const shouldSuspend = reason === 'pip-closed' || reason === 'assistant-muted';
    const keepPersistent = Boolean(parsed.success && parsed.data?.preservePersistence);
    const hasActivePersistentWrite = Boolean(
      keepPersistent &&
        this.body?.taskPhase === 'executing' &&
        (this.body?.activePersistentStepIds?.length ?? 0) > 0,
    );
    const now = Date.now();
    const activeTurn = this.body?.activeTurn;
    const patch: Partial<BrainBody> = {
      ...(shouldSuspend ? { isSuspended: true } : {}),
      llmMode: 'idle',
      activePageObserverInferCallId: null,
      activeActionHash: null,
      activeActionHashExpiresAt: null,
      pendingLlmCommand: { signal: LlmSignalType.CANCEL, payload: { reason, timestamp: now } },
      pendingTaskPlannerCommand: {
        signal: TaskPlannerSignalType.CANCEL,
        payload: {
          ...(activeTurn ? { taskId: activeTurn.turnId } : {}),
          reason,
          keepPersistent: hasActivePersistentWrite,
        },
      },
      pendingToolCommand: {
        signal: ToolDispatcherSignalType.CANCEL,
        payload: { reason, keepPersistent: hasActivePersistentWrite },
      },
      pendingPageObserverCommand: {
        signal: PageObserverSignalType.CANCEL,
        payload: { reason, ...(shouldSuspend ? { isSuspended: true } : {}) },
      },
      ...(hasActivePersistentWrite
        ? { pendingTurnQueue: [] }
        : {
            taskPhase: 'idle',
            planRound: 0,
            priorStepResults: [],
            activeTurn: null,
            pendingTurnQueue: [],
            activePersistentStepIds: [],
            pendingAssistedFilterContinuation: null,
            lastStepResult: null,
            pendingTaskContextCommand: {
              signal: TaskContextSignalType.RESET,
              payload: { timestamp: now },
            },
          }),
    };
    this.updateDisposition(patch);
  }

  private handleSetSync(signal: Signal): void {
    const parsed = brainSetSyncPayloadSchema.safeParse(signal?.value);
    if (parsed.success) {
      const shouldResume =
        parsed.data.reason === 'pip-opened' || parsed.data.reason === 'assistant-unmuted';
      const now = Date.now();
      const patch: Partial<BrainBody> = {
        ...(shouldResume ? { isSuspended: false } : {}),
        ...(shouldResume
          ? {
              pendingPageObserverSync: {
                isSuspended: false,
                awaitingSearchPageLoad: false,
                observeOpenTab: parsed.data.reason === 'pip-opened',
                navigationSession: this.body?.navigationSession ?? null,
                timestamp: now,
              },
            }
          : {}),
        pendingSyncUpdatedResult: {
          sync: {
            pendingAssistantInference: parsed.data.pendingAssistantInference,
            ...(parsed.data.reason ? { reason: parsed.data.reason } : {}),
            updatedAt: now,
          },
          timestamp: now,
        },
      };
      this.updateDisposition(patch);
    }
  }

  private handleMemorySynced(signal: Signal): void {
    const parsed = brainMemorySyncedPayloadSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      const patch = this.buildMemorySyncedPatch(parsed.data);
      this.updateDisposition(patch);
    }
  }

  private handleGetSession(signal: Signal): void {
    const parsed = brainGetSessionPayloadSchema.safeParse(signal?.value);
    const requestId = parsed.success ? parsed.data?.requestId : undefined;
    this.updateDisposition({
      pendingToolCommand: {
        signal: ToolDispatcherSignalType.GET_SESSION,
        payload: { ...(requestId ? { requestId } : {}), timestamp: Date.now() },
      },
    });
  }

  private handleLlmStatus(signal: Signal): void {
    const payload = signal?.value as { status?: string } | undefined;
    if (payload?.status === 'ready' && !this.body?.llmSessionReady) {
      this.updateDisposition({ llmSessionReady: true });
    }
  }

  private handleLlmSessionCreated(_signal: Signal): void {
    this.updateDisposition({ llmSessionReady: true });
  }

  private handleLlmResponse(signal: Signal): void {
    const payload = signal?.value as { text?: string; rawText?: string } | undefined;
    const text = (payload?.text ?? payload?.rawText ?? '').trim();
    const activeTurn = this.body?.activeTurn;
    const mode = this.body?.llmMode ?? 'idle';
    const patch = this.resolveLlmResponsePatch(mode, activeTurn, text);
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private handleLlmError(signal: Signal): void {
    const payload = signal?.value as { message?: string } | undefined;
    const activeTurn = this.body?.activeTurn;
    const activeObserverCallId = this.body?.activePageObserverInferCallId ?? null;
    const message = payload?.message ?? 'Brain LLM inference failed';
    let patch: Partial<BrainBody>;
    if (activeObserverCallId) {
      patch = {
        llmMode: 'idle',
        activePageObserverInferCallId: null,
        pendingPageObserverCommand: {
          signal: PageObserverSignalType.INFER_FAILED,
          payload: { callId: activeObserverCallId },
        },
      };
    } else if (activeTurn) {
      const nextPatch = this.buildIdleOrNextTurnPatch();
      patch = {
        ...nextPatch,
        pendingFailedResult: {
          requestId: activeTurn.turnId,
          purpose: BRAIN_EVALUATE_TURN_PURPOSE,
          operation: 'llm.infer',
          message,
          timestamp: Date.now(),
        },
      };
    } else {
      const queuedPatch = this.buildDrainQueuedTurnPatch();
      patch = { llmMode: 'idle', ...queuedPatch };
    }
    this.updateDisposition(patch);
  }

  private handleTaskContextRefreshNeeded(signal: Signal): void {
    const payload = signal?.value as TaskContextRefreshNeeded | undefined;
    const activeTurn = this.body?.activeTurn;
    if (payload && activeTurn && activeTurn.turnId === payload.taskId) {
      const now = Date.now();
      this.updateDisposition({
        pendingToolCommand: {
          signal: ToolDispatcherSignalType.REFRESH_TOOLS,
          payload: { timestamp: now },
        },
        pendingTaskContextCommand: {
          signal: TaskContextSignalType.PROVIDE,
          payload: {
            taskId: payload.taskId,
            slots: [
              { key: 'toolsByName', value: this.body?.toolsByName ?? {}, updatedAt: now, required: false },
              {
                key: 'navigationSession',
                value: this.body?.navigationSession ?? null,
                updatedAt: now,
                required: false,
              },
            ],
          },
        },
      });
    }
  }

  private handleTaskContextReady(signal: Signal): void {
    const payload = signal?.value as TaskContextReady | undefined;
    const activeTurn = this.body?.activeTurn;
    if (payload && activeTurn && activeTurn.turnId === payload.taskId) {
      const patch = this.buildStartPlanPatch(activeTurn);
      this.updateDisposition(patch);
    }
  }

  private handleTaskPlannerNextBatch(signal: Signal): void {
    const payload = signal?.value as TaskPlannerNextBatch | undefined;
    const activeTurn = this.body?.activeTurn;
    if (payload && activeTurn && activeTurn.turnId === payload.taskId && payload.steps.length > 0) {
      const persistentIds = payload.steps
        .filter((step) => step.persistOnCancel === true)
        .map((step) => step.id);
      const nextPersistentIds = [...(this.body?.activePersistentStepIds ?? []), ...persistentIds];
      const stepsPayload = payload.steps.map((step) => ({
        callId: step.id,
        stepId: step.id,
        tool: step.action,
        args: step.args,
      }));
      this.updateDisposition({
        activePersistentStepIds: nextPersistentIds,
        pendingToolCommand: {
          signal: ToolDispatcherSignalType.EXECUTE_BATCH,
          payload: { taskId: activeTurn.turnId, steps: stepsPayload },
        },
      });
    }
  }

  private handleTaskPlannerConfirmationRequired(signal: Signal): void {
    const payload = signal?.value as TaskPlannerConfirmationRequired | undefined;
    const activeTurn = this.body?.activeTurn;
    if (payload && activeTurn && activeTurn.turnId === payload.taskId) {
      this.updateDisposition({
        pendingToolCommand: {
          signal: ToolDispatcherSignalType.PUBLISH_CONFIRMATION,
          payload: {
            taskId: payload.taskId,
            confirmationId: payload.confirmationId,
            summary: payload.summary,
            expiresAt: payload.expiresAt,
            timestamp: payload.timestamp,
          },
        },
      });
    }
  }

  private handleTaskPlannerCompleted(signal: Signal): void {
    const payload = signal?.value as TaskPlannerCompleted | undefined;
    const activeTurn = this.body?.activeTurn;
    const isExecuting = this.body?.taskPhase === 'executing';
    if (payload && activeTurn && activeTurn.turnId === payload.taskId && isExecuting) {
      const patch = this.buildPlannerCompletedPatch(activeTurn, payload);
      this.updateDisposition(patch);
    }
  }

  private handleTaskPlannerCancelled(signal: Signal): void {
    const payload = signal?.value as TaskPlannerCancelled | undefined;
    const activeTurn = this.body?.activeTurn;
    if (payload && activeTurn && activeTurn.turnId === payload.taskId) {
      const nextPatch = this.buildIdleOrNextTurnPatch();
      const session = this.body?.navigationSession ?? {
        currentWindowId: null,
        currentTabId: null,
        currentUrl: null,
        currentTitle: null,
        viewportState: null,
        history: [],
        updatedAt: Date.now(),
      };
      this.updateDisposition({
        ...nextPatch,
        pendingCancelledResult: {
          reason: payload.reason ?? 'cancelled',
          session,
          timestamp: Date.now(),
        },
      });
    }
  }

  private handleTaskInterpreterNoop(signal: Signal): void {
    const payload = signal?.value as TaskInterpreterNoop | undefined;
    const activeTurn = this.body?.activeTurn;
    if (payload && activeTurn && activeTurn.turnId === payload.taskId) {
      const patch = this.buildTaskInterpreterNoopPatch(activeTurn, payload);
      this.updateDisposition(patch);
    }
  }

  private handleTaskInterpreterReady(signal: Signal): void {
    const payload = signal?.value as TaskInterpreterReady | undefined;
    const activeTurn = this.body?.activeTurn;
    if (payload && activeTurn && activeTurn.turnId === payload.taskId) {
      const patch = this.buildTaskInterpreterReadyPatch(activeTurn, payload);
      this.updateDisposition(patch);
    }
  }

  private handleTaskInterpreterInterpreted(signal: Signal): void {
    const payload = signal?.value as TaskInterpreterInterpreted | undefined;
    const observerCallId = this.body?.activePageObserverInferCallId ?? null;
    const activeTurn = this.body?.activeTurn;
    let patch: Partial<BrainBody> | null = null;
    if (payload && observerCallId && payload.taskId === observerCallId) {
      const elements = payload.elements ?? [];
      const hasQueuedTurn = (this.body?.pendingTurnQueue?.length ?? 0) > 0;
      const willTriggerAutoFilter = this.canTriggerAutoFilter(elements.length);
      patch = {
        activePageObserverInferCallId: null,
        pendingPageObserverCommand: {
          signal: PageObserverSignalType.ANALYSIS_PARSED,
          payload: {
            callId: observerCallId,
            facts: payload.facts,
            elements,
            needsFullText: Boolean(payload.needsFullText),
            hasQueuedTurn,
            willTriggerAutoFilter,
          },
        },
      };
    } else if (payload && activeTurn && payload.taskId === activeTurn.turnId) {
      const last = this.body?.lastStepResult;
      const nextPatch = this.buildIdleOrNextTurnPatch();
      patch = {
        ...nextPatch,
        pendingCompletedResult: {
          requestId: activeTurn.turnId,
          purpose: activeTurn.reasoning ? BRAIN_REASONING_PURPOSE : BRAIN_EVALUATE_TURN_PURPOSE,
          tool: last?.tool ?? 'task_interpreter',
          args: last?.args ?? {},
          result: { ...(last?.result ?? {}), facts: payload.facts },
          summary: payload.facts,
          ...(last
            ? { isReadAnalysis: last.isReadAnalysis, isNavigationAction: last.isNavigationAction }
            : {}),
          timestamp: Date.now(),
        },
      };
    }
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private handleToolToolsUpdated(signal: Signal): void {
    const payload = signal?.value as ToolDispatcherToolsUpdated | undefined;
    if (payload?.toolsByName) {
      this.updateDisposition({ toolsByName: payload.toolsByName });
    }
  }

  private handleToolStepCompleted(signal: Signal): void {
    const payload = signal?.value as ToolDispatcherStepCompleted | undefined;
    if (payload) {
      const remainingPersistent = (this.body?.activePersistentStepIds ?? []).filter(
        (id) => id !== payload.stepId,
      );
      const activeTurn = this.body?.activeTurn;
      const matchesTurn = Boolean(activeTurn && payload.taskId === activeTurn.turnId);
      const hasPresentableOutput = payload.readOnly || !payload.ok;
      const summaryData: BrainStepResultSummary = {
        tool: payload.tool,
        args: payload.args,
        result: payload.data,
        summary: payload.summary,
        isReadAnalysis: hasPresentableOutput,
        isNavigationAction: payload.isNavigationAction,
        triggersVisualCapture: payload.triggersVisualCapture,
      };
      this.updateDisposition({
        activePersistentStepIds: remainingPersistent,
        ...(payload.session ? { navigationSession: payload.session } : {}),
        ...(payload.triggersAssistedPageLoad
          ? { pendingPageObserverSync: { awaitingSearchPageLoad: true } }
          : {}),
        ...(matchesTurn && activeTurn
          ? {
              lastStepResult: summaryData,
              pendingTaskPlannerCommand: {
                signal: TaskPlannerSignalType.RECORD_RESULT,
                payload: {
                  taskId: activeTurn.turnId,
                  stepId: payload.stepId,
                  action: payload.tool,
                  ok: payload.ok,
                  summary: payload.summary,
                  data: payload.data,
                  hasPresentableOutput,
                },
              },
            }
          : {}),
      });
    }
  }

  private handleToolVisualCaptured(signal: Signal): void {
    const payload = signal?.value as ToolDispatcherVisualCaptured | undefined;
    if (payload) {
      this.updateDisposition({
        pendingPageObserverCommand: {
          signal: PageObserverSignalType.VISUAL_CAPTURED,
          payload: payload as unknown as Record<string, unknown>,
        },
      });
    }
  }

  private handleToolVisualCaptureFailed(signal: Signal): void {
    const payload = signal?.value as ToolDispatcherVisualCaptureFailed | undefined;
    if (payload) {
      this.updateDisposition({
        pendingPageObserverCommand: {
          signal: PageObserverSignalType.VISUAL_CAPTURE_FAILED,
          payload: payload as unknown as Record<string, unknown>,
        },
      });
    }
  }

  private handleToolPageTextRead(signal: Signal): void {
    const payload = signal?.value as ToolDispatcherPageTextRead | undefined;
    if (payload) {
      this.updateDisposition({
        pendingPageObserverCommand: {
          signal: PageObserverSignalType.PAGE_TEXT_READ,
          payload: payload as unknown as Record<string, unknown>,
        },
      });
    }
  }

  private handleToolPageChanged(signal: Signal): void {
    const event = signal?.value as NavigationPageChangedResult | undefined;
    if (event) {
      const isSuspended = Boolean(this.body?.isSuspended);
      this.updateDisposition({
        ...(event.session ? { navigationSession: event.session } : {}),
        ...(isSuspended ? {} : { pendingPageChangedResult: event }),
        pendingPageObserverCommand: {
          signal: PageObserverSignalType.PAGE_CHANGED,
          payload: { event, isTurnBusy: this.isBusy() },
        },
      });
    }
  }

  private handleToolSessionUpdated(signal: Signal): void {
    const updated = signal?.value as NavigationSessionUpdatedResult | undefined;
    if (updated?.session) {
      this.updateDisposition({
        navigationSession: updated.session,
        pendingSessionUpdatedResult: updated,
        pendingPageObserverSync: { navigationSession: updated.session },
      });
    }
  }

  private handleToolPageEvent(signal: Signal): void {
    const event = signal?.value as Record<string, unknown> | undefined;
    if (event) {
      this.updateDisposition({
        pendingPageObserverCommand: {
          signal: PageObserverSignalType.PAGE_EVENT,
          payload: { event, isTurnBusy: this.isBusy() },
        },
      });
    }
  }

  private handleToolConfirmationResponse(signal: Signal): void {
    const payload = signal?.value as ToolDispatcherConfirmationResponse | undefined;
    if (payload) {
      const cmd: BrainSignalCommand = payload.approved
        ? {
            signal: TaskPlannerSignalType.CONFIRM,
            payload: { taskId: payload.taskId, confirmationId: payload.confirmationId },
          }
        : {
            signal: TaskPlannerSignalType.REJECT,
            payload: {
              taskId: payload.taskId,
              confirmationId: payload.confirmationId,
              reason: payload.reason ?? 'rejected_by_user',
            },
          };
      this.updateDisposition({ pendingTaskPlannerCommand: cmd });
    }
  }

  private handleToolFailed(signal: Signal): void {
    const failed = signal?.value as ToolDispatcherFailed | undefined;
    if (failed) {
      this.updateDisposition({
        pendingFailedResult: {
          requestId: failed.requestId,
          tool: failed.tool,
          operation: failed.operation,
          message: failed.message,
          timestamp: failed.timestamp,
        },
      });
    }
  }

  private handlePageObserverObserveNeeded(signal: Signal): void {
    const payload = signal?.value as PageObserverObserveNeeded | undefined;
    if (payload) {
      this.updateDisposition({
        pendingToolCommand: {
          signal: ToolDispatcherSignalType.OBSERVE_PAGE,
          payload: {
            ...(payload.tabId !== undefined ? { tabId: payload.tabId } : {}),
            timestamp: payload.timestamp,
          },
        },
      });
    }
  }

  private handlePageObserverCaptureNeeded(signal: Signal): void {
    const payload = signal?.value as PageObserverCaptureNeeded | undefined;
    if (payload) {
      this.updateDisposition({
        pendingToolCommand: {
          signal: ToolDispatcherSignalType.CAPTURE_VISIBLE,
          payload: { callId: payload.callId },
        },
      });
    }
  }

  private handlePageObserverReadTextNeeded(signal: Signal): void {
    const payload = signal?.value as PageObserverReadTextNeeded | undefined;
    if (payload) {
      this.updateDisposition({
        pendingToolCommand: {
          signal: ToolDispatcherSignalType.READ_PAGE_TEXT,
          payload: {
            callId: payload.callId,
            ...(payload.tabId !== undefined ? { tabId: payload.tabId } : {}),
          },
        },
      });
    }
  }

  private handlePageObserverInferNeeded(signal: Signal): void {
    const payload = signal?.value as PageObserverInferNeeded | undefined;
    if (payload) {
      this.updateDisposition({
        llmMode: 'page_summary',
        activePageObserverInferCallId: payload.callId,
        pendingLlmCommand: {
          signal: LlmSignalType.INFER,
          payload: {
            prompt: payload.prompt,
            intent: LlmIntent.CONVERSATIONAL,
            systemInstruction: payload.systemInstruction,
            language: payload.language,
            responseConstraint: BRAIN_ANALYSIS_RESPONSE_JSON_SCHEMA,
            ...(payload.imageDataUrl ? { imageDataUrl: payload.imageDataUrl } : {}),
            useFreshClone: true,
            omitResponseConstraintInput: true,
          },
        },
      });
    }
  }

  private handlePageObserverInferCancel(signal: Signal): void {
    const payload = signal?.value as PageObserverInferCancel | undefined;
    if (payload && this.body?.llmMode === 'page_summary') {
      this.updateDisposition({
        llmMode: 'idle',
        activePageObserverInferCallId: null,
        pendingLlmCommand: {
          signal: LlmSignalType.CANCEL,
          payload: { reason: payload.reason, timestamp: payload.timestamp },
        },
      });
    }
  }

  private handlePageObserverSettled(signal: Signal): void {
    const payload = signal?.value as PageObserverSettled | undefined;
    if (payload) {
      const autoFilterPatch = this.buildAutoFilterTriggerPatch(
        payload.url,
        payload.visualSource,
        payload.elements.length,
        payload.timestamp,
      );
      const startsAutoFilter = Boolean(autoFilterPatch.activeTurn);
      const queuedPatch = !startsAutoFilter ? this.buildDrainQueuedTurnPatch() : {};
      const shouldUpdateSession = payload.elements.length > 0;
      const resultArgs =
        payload.visualSource === 'user_scroll'
          ? { url: payload.url, source: 'user' }
          : { url: payload.url };
      this.updateDisposition({
        lastPageContext: payload.pageContext,
        ...(shouldUpdateSession
          ? {
              pendingToolCommand: {
                signal: ToolDispatcherSignalType.SET_SESSION,
                payload: {
                  mergeVisualElements: {
                    url: payload.url,
                    elements: payload.elements,
                    updatedAt: payload.timestamp,
                  },
                },
              },
            }
          : {}),
        pendingCompletedResult: {
          requestId: payload.callId,
          purpose: BRAIN_PAGE_LOAD_SUMMARY_PURPOSE,
          tool: payload.tool,
          args: resultArgs,
          result: { title: payload.title, url: payload.url, elements: payload.elements },
          summary: payload.facts,
          isReadAnalysis: true,
          visualSource: payload.visualSource,
          isNavigationAction: false,
          timestamp: payload.timestamp,
        },
        ...autoFilterPatch,
        ...queuedPatch,
      });
    }
  }

  private handlePageObserverIdle(_signal: Signal): void {
    const queuedPatch = this.buildDrainQueuedTurnPatch();
    if (Object.keys(queuedPatch).length > 0) {
      this.updateDisposition(queuedPatch);
    }
  }

  private handlePageObserverPagesRecalled(signal: Signal): void {
    const payload = signal?.value as PageObserverPagesRecalled | undefined;
    const activeTurn = this.body?.activeTurn;
    const matchesTurn = Boolean(
      payload &&
        activeTurn &&
        this.body?.taskPhase === 'hydrating_context' &&
        payload.requestId === activeTurn.turnId,
    );
    if (matchesTurn && activeTurn && payload) {
      const analyzePayload = this.buildTaskContextAnalyzePayload(activeTurn);
      this.updateDisposition({
        matchedVisitedPages: payload.hits,
        pendingTaskContextCommand: {
          signal: TaskContextSignalType.ANALYZE,
          payload: analyzePayload,
        },
      });
    }
  }

  private hasValidActionHash(hash?: string | null, expiresAt?: number | null): boolean {
    const now = Date.now();
    const hasToken = typeof hash === 'string' && hash.trim().length > 0;
    const notExpired =
      typeof expiresAt === 'number' && Number.isFinite(expiresAt) && expiresAt > now;
    return hasToken && notExpired;
  }

  private buildMemorySyncedPatch(payload: BrainMemorySyncedPayload): Partial<BrainBody> {
    const sections = [
      payload.tier2Formatted ? `[TIER2_LEARNINGS]\n${payload.tier2Formatted}` : '',
      payload.tier3Formatted ? `[TIER3_CONTEXT]\n${payload.tier3Formatted}` : '',
    ].filter((section) => section.length > 0);
    return {
      learnedMemories: sections.join('\n').slice(0, 1200),
      recalledMemoryIds: payload.recalledIds ?? [],
    };
  }

  private buildIncomingTurnPatch(
    turn: BrainTurnPayload,
    wasSuspended: boolean,
  ): Partial<BrainBody> {
    const lang = turn.language?.trim() || this.body?.language || BRAIN_DEFAULT_LANGUAGE;
    const updatedDialogs = this.mergeTurnDialogs(turn);
    const busy = this.isBusy();
    const queue = [...(this.body?.pendingTurnQueue ?? [])];
    const hasTools = Object.keys(this.body?.toolsByName ?? {}).length > 0;
    let executionPatch: Partial<BrainBody>;
    if (busy) {
      const nextQueue =
        queue.length >= MAX_BRAIN_TURN_QUEUE
          ? [...queue.slice(-(MAX_BRAIN_TURN_QUEUE - 1)), turn]
          : [...queue, turn];
      executionPatch = { pendingTurnQueue: nextQueue };
    } else {
      executionPatch = {
        ...this.buildStartContextPatch(turn),
        ...(!hasTools
          ? {
              pendingToolCommand: {
                signal: ToolDispatcherSignalType.REFRESH_TOOLS,
                payload: { timestamp: Date.now() },
              },
            }
          : {}),
      };
    }
    const syncPayload: PageObserverSyncPayload = {
      ...(wasSuspended ? { isSuspended: false } : {}),
      ...(turn.requirements ? { requirements: turn.requirements } : {}),
      language: lang,
    };
    return {
      ...(wasSuspended ? { isSuspended: false } : {}),
      language: lang,
      ...(turn.requirements ? { lastRequirements: turn.requirements } : {}),
      recentDialogs: updatedDialogs,
      pendingPageObserverSync: syncPayload,
      ...executionPatch,
    };
  }

  private buildStartContextPatch(turn: BrainTurnPayload): Partial<BrainBody> {
    const query = turn.userMessage.trim();
    const shouldSearchMemory = query.length > 0;
    const analyzePayload = shouldSearchMemory ? null : this.buildTaskContextAnalyzePayload(turn);
    return {
      llmMode: 'idle',
      taskPhase: 'hydrating_context',
      planRound: 0,
      priorStepResults: [],
      matchedVisitedPages: [],
      activeTurn: turn,
      activeActionHash: turn.actionHash ?? null,
      activeActionHashExpiresAt: turn.actionHashExpiresAt ?? null,
      activePersistentStepIds: [],
      lastStepResult: null,
      ...(shouldSearchMemory
        ? {
            pendingPageObserverCommand: {
              signal: PageObserverSignalType.RECALL_PAGES,
              payload: { requestId: turn.turnId, query },
            },
          }
        : {
            pendingTaskContextCommand: {
              signal: TaskContextSignalType.ANALYZE,
              payload: analyzePayload ?? {},
            },
          }),
    };
  }

  private buildTaskContextAnalyzePayload(turn: BrainTurnPayload): Record<string, unknown> {
    const now = Date.now();
    return {
      taskId: turn.turnId,
      goal: turn.userMessage,
      slots: [
        { key: 'toolsByName', value: this.body?.toolsByName ?? {}, updatedAt: now, required: false },
        {
          key: 'navigationSession',
          value: this.body?.navigationSession ?? null,
          updatedAt: now,
          required: false,
        },
      ],
    };
  }

  private resolveToolsForLlm(
    includePageTools: boolean,
    allowedDomains?: readonly string[],
  ): Array<{ name: string; description: string; inputSchema: Record<string, unknown> }> {
    const discovered = Object.values(this.body?.toolsByName ?? {})
      .filter(
        (tool) =>
          (includePageTools || tool.domain !== 'interaction-page') &&
          (!allowedDomains || (tool.domain !== undefined && allowedDomains.includes(tool.domain))),
      )
      .sort((a, b) => (a.priority ?? 100) - (b.priority ?? 100))
      .map((tool) => ({
        name: tool.name,
        description: tool.description,
        inputSchema: tool.inputSchema,
      }));
    const noopTool = {
      name: BRAIN_NOOP_TOOL_NAME,
      description: BRAIN_NOOP_TOOL_DESC,
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    };
    return [...discovered, noopTool];
  }

  private buildStartPlanPatch(
    turn: BrainTurnPayload,
    planRound: number = 1,
    priorStepResults: TaskStepResult[] = [],
  ): Partial<BrainBody> {
    const lang = turn.language?.trim() || this.body?.language || BRAIN_DEFAULT_LANGUAGE;
    const currentUrl = this.body?.navigationSession?.currentUrl ?? '';
    const hasHttpPage = Boolean(currentUrl && /^https?:\/\//i.test(currentUrl));
    const hasValidHash = this.hasValidActionHash(
      this.body?.activeActionHash,
      this.body?.activeActionHashExpiresAt,
    );
    const isAutoFilterTurn = turn.turnId.startsWith(BRAIN_AUTO_FILTER_TURN_PREFIX);
    const allowedDomains = isAutoFilterTurn ? (['interaction-page'] as const) : undefined;
    const tools = hasValidHash ? this.resolveToolsForLlm(hasHttpPage, allowedDomains) : [];
    const toolNames = tools.map((tool) => tool.name).join(', ');
    const rulesText = JSON.stringify(BRAIN_PLAN_RULES, null, 2);
    const systemInstruction = [`sessionLanguage: ${lang}`, rulesText, `AuthorizedTOOLS: [${toolNames}]`].join('\n\n');
    const promptPriorResults = priorStepResults.map((item) => ({
      action: item.action,
      ok: item.ok,
      summary: item.summary,
      ...(item.data ? { data: item.data } : {}),
    }));
    const activePageContext = this.resolveMatchingPageContext(currentUrl);
    const prompt = this.buildPlanPrompt({
      turn,
      activePageContext,
      priorStepResults: promptPriorResults,
    });
    return {
      llmMode: 'turn_plan',
      taskPhase: 'planning',
      planRound,
      priorStepResults,
      pendingLlmCommand: {
        signal: LlmSignalType.INFER,
        payload: {
          prompt,
          intent: LlmIntent.TOOLING,
          systemInstruction,
          language: lang,
          tools,
          useFreshClone: true,
          omitResponseConstraintInput: true,
        },
      },
    };
  }

  private buildPlanPrompt(params: {
    turn: BrainTurnPayload;
    activePageContext: PageObserverContext | null;
    priorStepResults: Array<Record<string, unknown>>;
  }): string {
    const visited = this.body?.matchedVisitedPages ?? [];
    const dialogs = this.body?.recentDialogs ?? [];
    const requestObj = {
      userMessage: params.turn.userMessage,
      ...(params.turn.assistantSpeech ? { assistantSpeech: params.turn.assistantSpeech } : {}),
      ...(params.turn.previousAssistantQuestion
        ? { previousAssistantQuestion: params.turn.previousAssistantQuestion }
        : {}),
      ...(params.turn.activePageTitle ? { activePageTitle: params.turn.activePageTitle } : {}),
      ...(params.turn.requirements ? { requirements: params.turn.requirements } : {}),
      ...(params.turn.planningDirective
        ? { planningDirective: params.turn.planningDirective }
        : {}),
      ...(this.body?.navigationSession ? { navigationSession: this.body.navigationSession } : {}),
      ...(params.activePageContext ? { activePageContext: params.activePageContext } : {}),
      ...(visited.length > 0 ? { matchedVisitedPages: visited.slice(0, 5) } : {}),
      ...(this.body?.learnedMemories ? { learnedMemories: this.body.learnedMemories } : {}),
      ...(dialogs.length > 0 ? { recentDialogs: dialogs.slice(-6) } : {}),
      ...(params.priorStepResults.length > 0 ? { priorStepResults: params.priorStepResults } : {}),
    };
    const serialized = JSON.stringify(requestObj, null, 2);
    return `[BRAIN_REQUEST]\n${serialized}`;
  }

  private resolveLlmResponsePatch(
    mode: BrainBody['llmMode'],
    activeTurn: BrainTurnPayload | null | undefined,
    text: string,
  ): Partial<BrainBody> | null {
    const phase = this.body?.taskPhase;
    const isRecoveredPlan =
      mode === 'idle' &&
      Boolean(activeTurn) &&
      (phase === 'planning' || phase === 'hydrating_context');
    const effectiveMode = isRecoveredPlan ? 'turn_plan' : mode;
    let patch: Partial<BrainBody> | null = null;
    switch (effectiveMode) {
      case 'turn_plan':
        if (activeTurn) {
          patch = this.buildPlanParsedPatch(activeTurn, text);
        }
        break;
      case 'synthesis':
      case 'reasoning':
        if (activeTurn) {
          patch = {
            llmMode: 'idle',
            pendingTaskInterpreterCommand: {
              signal: TaskInterpreterSignalType.PARSE,
              payload: { taskId: activeTurn.turnId, rawOutput: text },
            },
          };
        }
        break;
      case 'page_summary': {
        const callId = this.body?.activePageObserverInferCallId ?? null;
        if (callId && text) {
          patch = {
            llmMode: 'idle',
            pendingTaskInterpreterCommand: {
              signal: TaskInterpreterSignalType.PARSE,
              payload: { taskId: callId, rawOutput: text },
            },
          };
        } else if (callId) {
          patch = {
            llmMode: 'idle',
            activePageObserverInferCallId: null,
            pendingPageObserverCommand: {
              signal: PageObserverSignalType.INFER_FAILED,
              payload: { callId },
            },
          };
        }
        break;
      }
      default:
        break;
    }
    return patch;
  }

  private buildPlanParsedPatch(turn: BrainTurnPayload, rawText: string): Partial<BrainBody> {
    let patch: Partial<BrainBody>;
    if (rawText.trim().length === 0) {
      const nextPatch = this.buildIdleOrNextTurnPatch();
      patch = {
        ...nextPatch,
        pendingFailedResult: {
          requestId: turn.turnId,
          operation: 'plan_turn',
          message: 'Empty planner response without tool call.',
          timestamp: Date.now(),
        },
      };
    } else {
      patch = this.buildNonEmptyPlanPatch(turn, rawText);
    }
    return patch;
  }

  private tryParseJson(rawText: string): unknown {
    let parsed: unknown = null;
    if (rawText) {
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = null;
      }
    }
    const start = parsed === null ? rawText.indexOf('{') : -1;
    const end = parsed === null ? rawText.lastIndexOf('}') : -1;
    if (parsed === null && start >= 0 && end > start) {
      try {
        const slice = rawText.slice(start, end + 1);
        parsed = JSON.parse(slice);
      } catch {
        parsed = null;
      }
    }
    return parsed;
  }

  private parsePlannedActions(rawText: string): BrainAction[] {
    const toolsByName = this.body?.toolsByName ?? {};
    const parsed = this.tryParseJson(rawText.trim());
    const validated = brainPlannedActionsResponseSchema.safeParse(parsed);
    const candidates = validated.success
      ? 'actions' in validated.data
        ? validated.data.actions
        : [validated.data]
      : [];
    const actions: BrainAction[] = [];
    const seenIdempotent = new Set<string>();
    for (const candidate of candidates) {
      if (actions.length >= BRAIN_MAX_FLOW_STEPS) {
        break;
      }
      const toolName = candidate.tool.trim();
      const desc = Object.prototype.hasOwnProperty.call(toolsByName, toolName)
        ? toolsByName[toolName]
        : undefined;
      const isAuthorized = Boolean(desc && toolName !== BRAIN_NOOP_TOOL_NAME);
      const isIdempotent = Boolean(desc?.dedupeInPlan);
      const dedupeKey = `${toolName}|${JSON.stringify(candidate.args)}`;
      const isDuplicate = isIdempotent && seenIdempotent.has(dedupeKey);
      if (isIdempotent && isAuthorized && !isDuplicate) {
        seenIdempotent.add(dedupeKey);
      }
      if (isAuthorized && !isDuplicate) {
        actions.push({ tool: toolName, args: candidate.args });
      }
    }
    return actions;
  }

  private mapActionToTaskStep(
    action: BrainAction,
    index: number,
    taskId: string,
    previousActionTool: string | undefined,
    planRound: number,
  ): TaskStep {
    const toolsByName = this.body?.toolsByName ?? {};
    const tool = action.tool.trim();
    const desc = toolsByName[tool];
    const prevDesc = previousActionTool ? toolsByName[previousActionTool] : undefined;
    const cleanArgs: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(action.args ?? {})) {
      if (key !== 'delayMs' && value !== undefined && value !== null) {
        cleanArgs[key] = value;
      }
    }
    const rawDelayMs = action.args?.delayMs;
    const isValidDelay =
      typeof rawDelayMs === 'number' && Number.isFinite(rawDelayMs) && rawDelayMs > 0;
    const explicitDelayMs = isValidDelay
      ? Math.min(Math.round(rawDelayMs), TASK_PLANNER_MAX_STEP_DELAY_MS)
      : 0;
    const isSequentialVisual = Boolean(
      index > 0 && desc?.visualPaced && prevDesc?.visualPaced,
    );
    const resolvedDelayMs =
      explicitDelayMs > 0
        ? explicitDelayMs
        : isSequentialVisual
          ? BRAIN_SEQUENTIAL_VISUAL_STEP_DELAY_MS
          : undefined;
    const confirmArg = desc?.requiresConfirmationArg;
    const requiresArgConfirm = Boolean(confirmArg && cleanArgs[confirmArg] === true);
    const requiresConfirmation = Boolean(desc?.requiresConfirmation || requiresArgConfirm);
    const confirmationSummary = desc?.requiresConfirmation
      ? `${tool} (${String(cleanArgs.collection ?? 'data')})`
      : `${tool} (${confirmArg ?? 'confirm'})`;
    return {
      id: `${taskId}_r${planRound}_step_${index + 1}_${tool}`,
      action: tool,
      args: cleanArgs,
      mutex: desc?.domain ?? 'page',
      resource: desc?.resource ?? 'page',
      mutates: desc ? !desc.readOnly : true,
      persistOnCancel: Boolean(desc?.persistOnCancel),
      ...(resolvedDelayMs !== undefined ? { delayMs: resolvedDelayMs } : {}),
      ...(requiresConfirmation ? { requiresConfirmation: true, confirmationSummary } : {}),
    };
  }

  private buildNonEmptyPlanPatch(turn: BrainTurnPayload, rawText: string): Partial<BrainBody> {
    const actions = this.parsePlannedActions(rawText);
    const currentRound = this.body?.planRound ?? 1;
    const hasValidHash = this.hasValidActionHash(
      this.body?.activeActionHash,
      this.body?.activeActionHashExpiresAt,
    );
    let patch: Partial<BrainBody>;
    if (actions.length === 0) {
      patch = this.buildEmptyPlanPatch(turn);
    } else if (!hasValidHash) {
      const emptyPatch = this.buildEmptyPlanPatch(turn);
      patch = {
        ...emptyPatch,
        activeActionHash: null,
        activeActionHashExpiresAt: null,
        securityDroppedCalls: (this.body?.securityDroppedCalls ?? 0) + actions.length,
      };
    } else {
      const steps: TaskStep[] = actions.map((action, index) => {
        const prevTool = index > 0 ? actions[index - 1]?.tool : undefined;
        return this.mapActionToTaskStep(action, index, turn.turnId, prevTool, currentRound);
      });
      const filterContinuation = this.buildAssistedFilterContinuation(turn, steps);
      patch = {
        llmMode: 'idle',
        taskPhase: 'executing',
        activeActionHash: null,
        activeActionHashExpiresAt: null,
        ...(filterContinuation ? { pendingAssistedFilterContinuation: filterContinuation } : {}),
        pendingTaskPlannerCommand: {
          signal: TaskPlannerSignalType.COMMIT,
          payload: { taskId: turn.turnId, goal: turn.userMessage, steps },
        },
      };
    }
    return patch;
  }

  private buildEmptyPlanPatch(turn: BrainTurnPayload): Partial<BrainBody> {
    const priorResults = this.body?.priorStepResults ?? [];
    let patch: Partial<BrainBody>;
    if (priorResults.length > 0) {
      patch = {
        llmMode: 'idle',
        taskPhase: 'interpreting',
        priorStepResults: [],
        pendingTaskInterpreterCommand: {
          signal: TaskInterpreterSignalType.EVALUATE,
          payload: { taskId: turn.turnId, goal: turn.userMessage, results: priorResults },
        },
      };
    } else {
      const nextPatch = this.buildIdleOrNextTurnPatch();
      patch = {
        ...nextPatch,
        pendingCompletedResult: {
          requestId: turn.turnId,
          purpose: BRAIN_EVALUATE_TURN_PURPOSE,
          tool: 'none',
          args: {},
          result: {},
          summary: 'No tool action needed.',
          timestamp: Date.now(),
        },
      };
    }
    return patch;
  }

  private buildPlannerCompletedPatch(
    activeTurn: BrainTurnPayload,
    payload: TaskPlannerCompleted,
  ): Partial<BrainBody> {
    const toolsByName = this.body?.toolsByName ?? {};
    const accumulatedResults = [...(this.body?.priorStepResults ?? []), ...payload.results];
    const allStepsFailed =
      accumulatedResults.length > 0 && accumulatedResults.every((item) => item.ok === false);
    const allFollowupEligible =
      payload.results.length > 0 &&
      payload.results.every((item) => Boolean(toolsByName[item.action]?.readOnly));
    const currentRound = this.body?.planRound ?? 1;
    const allUserDataRoundOne =
      currentRound === 1 &&
      payload.results.length > 0 &&
      payload.results.every((item) => toolsByName[item.action]?.domain === 'user-data');
    const hasValidHash = this.hasValidActionHash(
      this.body?.activeActionHash,
      this.body?.activeActionHashExpiresAt,
    );
    const shouldReplan =
      hasValidHash &&
      payload.status === 'completed' &&
      (allFollowupEligible || allUserDataRoundOne) &&
      currentRound < BRAIN_MAX_PLAN_ROUNDS;
    let patch: Partial<BrainBody>;
    if (shouldReplan) {
      patch = this.buildStartPlanPatch(activeTurn, currentRound + 1, accumulatedResults);
    } else if (allStepsFailed) {
      const lastFailed = accumulatedResults[accumulatedResults.length - 1];
      const nextPatch = this.buildIdleOrNextTurnPatch();
      patch = {
        ...nextPatch,
        pendingFailedResult: {
          requestId: activeTurn.turnId,
          purpose: activeTurn.reasoning ? BRAIN_REASONING_PURPOSE : BRAIN_EVALUATE_TURN_PURPOSE,
          tool: lastFailed?.action ?? 'brain',
          operation: lastFailed?.action ?? 'execute',
          message: lastFailed?.summary || 'All planned steps failed',
          timestamp: Date.now(),
        },
      };
    } else {
      patch = {
        taskPhase: 'interpreting',
        priorStepResults: [],
        pendingTaskInterpreterCommand: {
          signal: TaskInterpreterSignalType.EVALUATE,
          payload: { taskId: payload.taskId, goal: payload.goal, results: accumulatedResults },
        },
      };
    }
    return patch;
  }

  private buildTaskInterpreterNoopPatch(
    activeTurn: BrainTurnPayload,
    payload: TaskInterpreterNoop,
  ): Partial<BrainBody> {
    const last = this.body?.lastStepResult;
    const nextPatch = this.buildIdleOrNextTurnPatch();
    const shouldCaptureAfterAction = Boolean(
      last?.triggersVisualCapture && !this.body?.isSuspended,
    );
    let patch: Partial<BrainBody>;
    if (shouldCaptureAfterAction && last) {
      patch = {
        ...nextPatch,
        pendingPageObserverCommand: {
          signal: PageObserverSignalType.CAPTURE_AFTER_ACTION,
          payload: { tool: last.tool },
        },
      };
    } else {
      patch = {
        ...nextPatch,
        pendingCompletedResult: {
          requestId: activeTurn.turnId,
          purpose: activeTurn.reasoning ? BRAIN_REASONING_PURPOSE : BRAIN_EVALUATE_TURN_PURPOSE,
          tool: last?.tool ?? 'none',
          args: last?.args ?? {},
          result: last?.result ?? {},
          summary: payload.combinedSummary || last?.summary || 'Completed',
          ...(last
            ? { isReadAnalysis: last.isReadAnalysis, isNavigationAction: last.isNavigationAction }
            : {}),
          timestamp: Date.now(),
        },
      };
    }
    return patch;
  }

  private buildTaskInterpreterReadyPatch(
    activeTurn: BrainTurnPayload,
    payload: TaskInterpreterReady,
  ): Partial<BrainBody> {
    const allStepsFailed =
      payload.results.length > 0 && payload.results.every((item) => !item.ok);
    let patch: Partial<BrainBody>;
    if (allStepsFailed) {
      const nextPatch = this.buildIdleOrNextTurnPatch();
      const last = this.body?.lastStepResult;
      patch = {
        ...nextPatch,
        pendingFailedResult: {
          requestId: activeTurn.turnId,
          purpose: activeTurn.reasoning ? BRAIN_REASONING_PURPOSE : BRAIN_EVALUATE_TURN_PURPOSE,
          operation: last?.tool ?? 'task_execution',
          message: payload.combinedSummary || 'Action could not be completed.',
          timestamp: Date.now(),
        },
      };
    } else {
      const lang = activeTurn.language?.trim() || this.body?.language || BRAIN_DEFAULT_LANGUAGE;
      const currentUrl = this.body?.navigationSession?.currentUrl;
      const priorPageContext = this.resolveMatchingPageContext(currentUrl);
      const truncatedSummary =
        payload.combinedSummary.length > 4_000
          ? `${payload.combinedSummary.slice(0, 4_000)}...`
          : payload.combinedSummary;
      const promptBody = JSON.stringify(
        {
          goal: payload.goal,
          ...(this.body?.navigationSession
            ? { navigationSession: this.body.navigationSession }
            : {}),
          ...(this.body?.lastRequirements ? { requirements: this.body.lastRequirements } : {}),
          ...(priorPageContext ? { priorPageContext } : {}),
          combinedSummary: truncatedSummary,
          results: payload.results,
        },
        null,
        2,
      );
      const systemInstruction = [
        `sessionLanguage: ${lang}`,
        JSON.stringify(BRAIN_SYNTHESIS_RULES, null, 2),
      ].join('\n\n');
      patch = {
        llmMode: activeTurn.reasoning ? 'reasoning' : 'synthesis',
        pendingLlmCommand: {
          signal: LlmSignalType.INFER,
          payload: {
            prompt: `[TOOL_EXECUTION_RESULTS]\n${promptBody}`,
            intent: activeTurn.reasoning ? LlmIntent.REASONING : LlmIntent.CONVERSATIONAL,
            systemInstruction,
            language: lang,
            responseConstraint: BRAIN_ANALYSIS_RESPONSE_JSON_SCHEMA,
            useFreshClone: true,
            omitResponseConstraintInput: true,
          },
        },
      };
    }
    return patch;
  }

  private buildAssistedFilterContinuation(
    turn: BrainTurnPayload,
    steps: TaskStep[],
  ): BrainAssistedFilterContinuation | null {
    const toolsByName = this.body?.toolsByName ?? {};
    const isAlreadyAutoFilter = turn.turnId.startsWith(BRAIN_AUTO_FILTER_TURN_PREFIX);
    const actionHash = this.body?.activeActionHash ?? null;
    const actionHashExpiresAt = this.body?.activeActionHashExpiresAt ?? null;
    const reqs = turn.requirements ?? this.body?.lastRequirements ?? undefined;
    const hasRequirements = Boolean(
      reqs &&
        Object.keys(reqs).some((key) => {
          const val = reqs[key];
          return Array.isArray(val) ? val.length > 0 : Boolean(val);
        }),
    );
    const hasPageInteraction = steps.some((step) => {
      const desc = toolsByName[step.action];
      return Boolean(desc?.visualPaced && !desc.readOnly);
    });
    const hasNav = steps.some((step) => {
      const desc = toolsByName[step.action];
      return Boolean(desc?.domain === 'navigation' && !desc.triggersAssistedPageLoad);
    });
    const nextRemainingRounds = !isAlreadyAutoFilter
      ? BRAIN_MAX_FILTER_CONTINUATION_ROUNDS
      : (turn.continuationRemainingRounds ?? 0);
    const hasValidTrigger = !isAlreadyAutoFilter ? hasNav || hasPageInteraction : hasPageInteraction;
    const canStage = Boolean(
      nextRemainingRounds > 0 && actionHash && actionHashExpiresAt && hasRequirements && hasValidTrigger,
    );
    let continuation: BrainAssistedFilterContinuation | null = null;
    if (canStage && actionHash && actionHashExpiresAt) {
      continuation = {
        turnId: turn.turnId,
        userMessage: turn.userMessage,
        language: turn.language?.trim() || this.body?.language || BRAIN_DEFAULT_LANGUAGE,
        ...(reqs ? { requirements: reqs } : {}),
        actionHash,
        actionHashExpiresAt,
        ...(this.body?.navigationSession?.currentUrl
          ? { sourceUrl: this.body.navigationSession.currentUrl }
          : {}),
        allowSameUrl: hasPageInteraction,
        remainingRounds: nextRemainingRounds,
        createdAt: Date.now(),
      };
    }
    return continuation;
  }

  private canTriggerAutoFilter(elementsCount: number): boolean {
    const cont = this.body?.pendingAssistedFilterContinuation ?? null;
    const hasValidHash = this.hasValidActionHash(cont?.actionHash, cont?.actionHashExpiresAt);
    const isTurnIdle =
      (!this.body?.taskPhase || this.body.taskPhase === 'idle') &&
      (this.body?.llmMode ?? 'idle') === 'idle';
    return Boolean(
      cont &&
        cont.remainingRounds > 0 &&
        elementsCount > 0 &&
        hasValidHash &&
        isTurnIdle &&
        !this.body?.isSuspended,
    );
  }

  private buildAutoFilterTriggerPatch(
    url: string,
    visualSource: 'page_load' | 'assisted_visual' | 'user_scroll',
    elementsCount: number,
    now: number,
  ): Partial<BrainBody> {
    const cont = this.body?.pendingAssistedFilterContinuation ?? null;
    const isEligibleSource = visualSource === 'page_load' || visualSource === 'assisted_visual';
    const isNewUrl = Boolean(url && url !== cont?.sourceUrl);
    const isSameUrlAssisted = Boolean(cont?.allowSameUrl && visualSource === 'assisted_visual');
    const hasValidHash = this.hasValidActionHash(cont?.actionHash, cont?.actionHashExpiresAt);
    const canTrigger = Boolean(
      this.canTriggerAutoFilter(elementsCount) &&
        isEligibleSource &&
        (isNewUrl || isSameUrlAssisted),
    );
    let patch: Partial<BrainBody> = {};
    if (canTrigger && cont) {
      const filterTurn: BrainTurnPayload = {
        turnId: `${BRAIN_AUTO_FILTER_TURN_PREFIX}${now}`,
        language: cont.language,
        userMessage: cont.userMessage,
        ...(cont.requirements ? { requirements: cont.requirements } : {}),
        planningDirective: BRAIN_AUTO_FILTER_DIRECTIVE,
        continuationRemainingRounds: Math.max(0, cont.remainingRounds - 1),
        actionHash: cont.actionHash,
        actionHashExpiresAt: cont.actionHashExpiresAt,
        timestamp: now,
      };
      const analyzePayload = this.buildTaskContextAnalyzePayload(filterTurn);
      patch = {
        pendingAssistedFilterContinuation: null,
        activeTurn: filterTurn,
        taskPhase: 'hydrating_context',
        planRound: 0,
        priorStepResults: [],
        activeActionHash: cont.actionHash,
        activeActionHashExpiresAt: cont.actionHashExpiresAt,
        matchedVisitedPages: [],
        pendingTaskContextCommand: {
          signal: TaskContextSignalType.ANALYZE,
          payload: analyzePayload,
        },
      };
    } else if (cont && !hasValidHash) {
      patch = { pendingAssistedFilterContinuation: null };
    }
    return patch;
  }

  private buildDrainQueuedTurnPatch(): Partial<BrainBody> {
    const remaining = [...(this.body?.pendingTurnQueue ?? [])];
    const nextTurn = remaining.shift() ?? null;
    let patch: Partial<BrainBody> = {};
    if (nextTurn) {
      const contextPatch = this.buildStartContextPatch(nextTurn);
      patch = { pendingTurnQueue: remaining, ...contextPatch };
    }
    return patch;
  }

  private buildIdleOrNextTurnPatch(): Partial<BrainBody> {
    const remaining = [...(this.body?.pendingTurnQueue ?? [])];
    const nextTurn = remaining.shift() ?? null;
    const resetPatch: Partial<BrainBody> = {
      llmMode: 'idle',
      taskPhase: 'idle',
      planRound: 0,
      priorStepResults: [],
      activeTurn: null,
      activeActionHash: null,
      activeActionHashExpiresAt: null,
      activePersistentStepIds: [],
      pendingTurnQueue: remaining,
    };
    return nextTurn ? { ...resetPatch, ...this.buildStartContextPatch(nextTurn) } : resetPatch;
  }

  private resolveMatchingPageContext(url?: string | null): PageObserverContext | null {
    const ctx = this.body?.lastPageContext ?? null;
    const targetCanonical = (url ?? '').trim().split('#')[0] ?? '';
    const storedCanonical = (ctx?.url ?? '').trim().split('#')[0] ?? '';
    return ctx && targetCanonical && storedCanonical === targetCanonical ? ctx : null;
  }

  private isBusy(): boolean {
    return Boolean(
      (this.body?.taskPhase && this.body.taskPhase !== 'idle') ||
        (this.body?.llmMode && this.body.llmMode !== 'idle') ||
        this.body?.activePageObserverInferCallId,
    );
  }

  private mergeTurnDialogs(turn: BrainTurnPayload): BrainDialogEntry[] {
    const base = turn.recentDialogs?.length
      ? [...turn.recentDialogs]
      : [...(this.body?.recentDialogs ?? [])];
    const last = base[base.length - 1];
    if (!last || last.role !== 'user' || last.text !== turn.userMessage) {
      base.push({ role: 'user', text: turn.userMessage });
    }
    if (turn.assistantSpeech?.trim()) {
      base.push({ role: 'assistant', text: turn.assistantSpeech.trim() });
    }
    return base.slice(-MAX_BRAIN_RECENT_DIALOGS);
  }

  @onDispositionEqual<boolean>('ready', true)
  private onReadyConfigureLlm(): void {
    const language = this.body?.language ?? BRAIN_DEFAULT_LANGUAGE;
    this.pulse(LlmSignalType.CONFIGURE, {
      policy: LlmRoutingPolicy.REMOTE_ONLY,
      intent: LlmIntent.TOOLING,
      language,
    });
  }

  @onDispositionPresent<BrainSignalCommand>('pendingLlmCommand')
  private onPendingLlmCommandPresent(cmd: BrainSignalCommand): void {
    this.pulse(cmd.signal, cmd.payload);
  }

  @onDispositionPresent<BrainSignalCommand>('pendingTaskContextCommand')
  private onPendingTaskContextCommandPresent(cmd: BrainSignalCommand): void {
    this.pulse(cmd.signal, cmd.payload);
  }

  @onDispositionPresent<BrainSignalCommand>('pendingTaskPlannerCommand')
  private onPendingTaskPlannerCommandPresent(cmd: BrainSignalCommand): void {
    this.pulse(cmd.signal, cmd.payload);
  }

  @onDispositionPresent<BrainSignalCommand>('pendingTaskInterpreterCommand')
  private onPendingTaskInterpreterCommandPresent(cmd: BrainSignalCommand): void {
    this.pulse(cmd.signal, cmd.payload);
  }

  @onDispositionPresent<BrainSignalCommand>('pendingToolCommand')
  private onPendingToolCommandPresent(cmd: BrainSignalCommand): void {
    this.pulse(cmd.signal, cmd.payload);
  }

  @onDispositionPresent<PageObserverSyncPayload>('pendingPageObserverSync')
  private onPendingPageObserverSyncPresent(payload: PageObserverSyncPayload): void {
    this.pulse(PageObserverSignalType.SYNC, payload);
  }

  @onDispositionPresent<BrainSignalCommand>('pendingPageObserverCommand')
  private onPendingPageObserverCommandPresent(cmd: BrainSignalCommand): void {
    this.pulse(cmd.signal, cmd.payload);
  }

  @onDispositionPresent<BrainCompletedResult>('pendingCompletedResult')
  private onPendingCompletedResultPresent(payload: BrainCompletedResult): void {
    this.pulse(SignalType.COMPLETED, payload);
  }

  @onDispositionPresent<NavigationPageChangedResult>('pendingPageChangedResult')
  private onPendingPageChangedResultPresent(payload: NavigationPageChangedResult): void {
    this.pulse(SignalType.PAGE_CHANGED, payload);
  }

  @onDispositionPresent<NavigationSessionUpdatedResult>('pendingSessionUpdatedResult')
  private onPendingSessionUpdatedResultPresent(payload: NavigationSessionUpdatedResult): void {
    this.pulse(SignalType.SESSION_UPDATED, payload);
  }

  @onDispositionPresent<BrainSyncUpdatedResult>('pendingSyncUpdatedResult')
  private onPendingSyncUpdatedResultPresent(payload: BrainSyncUpdatedResult): void {
    this.pulse(SignalType.SYNC_UPDATED, payload);
  }

  @onDispositionPresent<Record<string, unknown>>('pendingCancelledResult')
  private onPendingCancelledResultPresent(payload: Record<string, unknown>): void {
    this.pulse(SignalType.CANCELLED, payload);
  }

  @onDispositionPresent<BrainFailedResult>('pendingFailedResult')
  private onPendingFailedResultPresent(payload: BrainFailedResult): void {
    this.pulse(SignalType.FAILED, payload);
  }
}

export default OffscreenBrainUca;
