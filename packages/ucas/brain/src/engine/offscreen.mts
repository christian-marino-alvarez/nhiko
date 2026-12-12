import {
  type Cooky,
  type Disposition,
  type Signal,
  Uca,
  onDispositionEqual,
  onDispositionPresent,
} from '@christian-marino-alvarez/uca-core';
import { z } from 'zod';
import { SignalType as FrameWindowSignalType, DataType as FrameWindowDataType } from '@nhiko/capability-frame-window/constants';
import { OffscreenFrameWindow } from '@nhiko/capability-frame-window/engine/offscreen';
import type {
  FrameWindowActionClosed,
  FrameWindowFrameReady,
  FrameWindowSlotWaiting,
} from '@nhiko/capability-frame-window/types';
import type {
  PageEvent,
  PageOutline,
  PageViewportMap,
} from '@nhiko/capability-interaction-page/types';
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
  DataType as ToolDispatcherDataType,
  SignalType as ToolDispatcherSignalType,
} from '@nhiko/uca-tool-dispatcher/constants';
import { OffscreenToolDispatcherUca } from '@nhiko/uca-tool-dispatcher/engine/offscreen';
import type {
  ToolDispatcherConfirmationResponse,
  ToolDispatcherFailed,
  ToolDispatcherStepCompleted,
  ToolDispatcherToolsUpdated,
  ToolDispatcherVisualCaptureFailed,
  ToolDispatcherVisualCaptured,
} from '@nhiko/uca-tool-dispatcher/types';
import {
  BRAIN_CONFIRMATION_SUMMARY_MAX_CHARS,
  BRAIN_CONFIRMATION_TITLE_MAX_CHARS,
  BRAIN_CONFIRMATION_TITLE_MAX_WORDS,
  BRAIN_CONFIRMATION_VOICE_PREFIX_BY_LANGUAGE,
  BRAIN_DEFAULT_LANGUAGE,
  BRAIN_EVALUATE_TURN_PURPOSE,
  BRAIN_FOCUS_DEDUPE_MS,
  BRAIN_GOAL_TTL_MS,
  BRAIN_MAX_ASSISTED_HOSTNAMES,
  BRAIN_MAX_ASSISTED_TABS,
  BRAIN_MAX_COMBINED_VISUAL_SUMMARY_CHARS,
  BRAIN_MAX_FLOW_STEPS,
  BRAIN_MAX_GOAL_ATTEMPTS,
  BRAIN_MAX_GOAL_FINDING_CHARS,
  BRAIN_MAX_PAGE_KNOWLEDGE_SUMMARY_CHARS,
  BRAIN_MAX_PAGE_MEMORY_ABSENT,
  BRAIN_MAX_PAGE_MEMORY_BAND_CHARS,
  BRAIN_MAX_PAGE_MEMORY_BANDS,
  BRAIN_MAX_PAGE_MEMORY_CONTROLS,
  BRAIN_MAX_PAGE_MEMORY_FILTERS,
  BRAIN_MAX_PAGE_MEMORY_URLS,
  BRAIN_MAX_PENDING_GOALS,
  BRAIN_MAX_PROGRESS_SUMMARY_CHARS,
  BRAIN_MAX_TRACE_SUMMARY_CHARS,
  BRAIN_MAX_VISUAL_LEARNED_MEMORIES_CHARS,
  BRAIN_NOOP_TOOL_DESC,
  BRAIN_NOOP_TOOL_NAME,
  BRAIN_PAGE_MEMORY_BAND_PX,
  BRAIN_PENDING_GOAL_TTL_MS,
  BRAIN_PLAN_RULES,
  BRAIN_REASONING_PURPOSE,
  BRAIN_UCA_ID,
  BRAIN_VISUAL_EVENT_PURPOSE,
  BRAIN_VISUAL_EVENT_RULES,
  DataType,
  MAX_BRAIN_RECENT_DIALOGS,
  MAX_BRAIN_TURN_QUEUE,
  SignalType,
} from '../constants.mjs';
import {
  brainCancelPayloadSchema,
  brainConfirmationResponseSchema,
  brainGetSessionPayloadSchema,
  brainMemorySyncedPayloadSchema,
  brainPlannedActionsResponseSchema,
  brainSetSyncPayloadSchema,
  brainTurnPayloadSchema,
  brainVisualEventResponseSchema,
} from '../schema.mjs';
import type {
  BrainAction,
  BrainActionPendingResult,
  BrainActionProgressResult,
  BrainActionWaitingResult,
  BrainActiveGoal,
  BrainAimTraceEvent,
  BrainBody,
  BrainCancelledResult,
  BrainCompletedResult,
  BrainConfirmationRequired,
  BrainConfirmationResolved,
  BrainConfirmationResponse,
  BrainDialogEntry,
  BrainFailedResult,
  BrainMemorySyncedPayload,
  BrainPageKnowledgeEvent,
  BrainPageMemoryBand,
  BrainPageMemoryEntry,
  BrainPrePlanCapture,
  BrainSignalCommand,
  BrainStepResultSummary,
  BrainSyncUpdatedResult,
  BrainTurnPayload,
  BrainVisualContext,
  BrainVisualEventResponse,
} from '../types.mjs';

const { $schema: _visualSchemaIgnored, ...BRAIN_VISUAL_EVENT_JSON_SCHEMA } = z.toJSONSchema(
  brainVisualEventResponseSchema,
) as Record<string, unknown>;

export class OffscreenBrainUca extends Uca<BrainBody> {
  static readonly __ID__ = BRAIN_UCA_ID;
  static readonly AIM =
    'Pure System 2 cognitive planner and multimodal visual event analyst coordinating TaskPlanner, FrameWindow, Cloud LLM, and ToolDispatcher.';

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
      SignalType.CONFIRMATION_RESPONSE,
      LlmSignalType.STATUS,
      LlmSignalType.SESSION_CREATED,
      LlmSignalType.RESPONSE,
      LlmSignalType.ERROR,
      TaskPlannerSignalType.NEXT_BATCH,
      TaskPlannerSignalType.CONFIRMATION_REQUIRED,
      TaskPlannerSignalType.COMPLETED,
      TaskPlannerSignalType.CANCELLED,
      FrameWindowSignalType.FRAME_READY,
      FrameWindowSignalType.SLOT_WAITING,
      FrameWindowSignalType.ACTION_CLOSED,
      ToolDispatcherSignalType.TOOLS_UPDATED,
      ToolDispatcherSignalType.STEP_COMPLETED,
      ToolDispatcherSignalType.VISUAL_CAPTURED,
      ToolDispatcherSignalType.VISUAL_CAPTURE_FAILED,
      ToolDispatcherSignalType.PAGE_CHANGED,
      ToolDispatcherSignalType.PAGE_EVENT,
      ToolDispatcherSignalType.SESSION_UPDATED,
      ToolDispatcherSignalType.CONFIRMATION_RESPONSE,
      ToolDispatcherSignalType.FAILED,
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
        description: 'Cancel active turn planning, visual event inference, or non-persistent tool execution on barge-in',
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
        signal: SignalType.CONFIRMATION_RESPONSE,
        type: DataType.CONFIRMATION_RESPONSE_PAYLOAD,
        schema: brainConfirmationResponseSchema,
        description: 'Receive confirmation approval or rejection from voice or PiP UI',
        handler: OffscreenBrainUca.prototype.handleConfirmationResponse,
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
        description: 'Consume planned actions or multimodal visual event analysis from cloud LLM',
        handler: OffscreenBrainUca.prototype.handleLlmResponse,
      },
      {
        signal: LlmSignalType.ERROR,
        type: LlmDataType.ERROR_RESULT,
        description: 'Handle cloud LLM inference errors safely',
        handler: OffscreenBrainUca.prototype.handleLlmError,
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
        description: 'Finalize turn execution after TaskPlanner completes',
        handler: OffscreenBrainUca.prototype.handleTaskPlannerCompleted,
      },
      {
        signal: TaskPlannerSignalType.CANCELLED,
        type: TaskPlannerDataType.CANCELLED_PAYLOAD,
        description: 'Emit cancellation notice after TaskPlanner aborts',
        handler: OffscreenBrainUca.prototype.handleTaskPlannerCancelled,
      },
      {
        signal: FrameWindowSignalType.FRAME_READY,
        type: FrameWindowDataType.FRAME_READY_RESULT,
        description: 'Request visual capture when an action-bound frame window closes',
        handler: OffscreenBrainUca.prototype.handleFrameWindowReady,
      },
      {
        signal: FrameWindowSignalType.SLOT_WAITING,
        type: FrameWindowDataType.SLOT_WAITING_RESULT,
        description: 'Forward Window 1 empty waiting pulse for anti-silence speech in Prefrontal',
        handler: OffscreenBrainUca.prototype.handleFrameWindowSlotWaiting,
      },
      {
        signal: FrameWindowSignalType.ACTION_CLOSED,
        type: FrameWindowDataType.ACTION_CLOSED_RESULT,
        description: 'Track closed actionHash frame window lifecycle',
        handler: OffscreenBrainUca.prototype.handleFrameWindowActionClosed,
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
        description: 'Run multimodal LLM inference pairing screenshot with active frame event schema',
        handler: OffscreenBrainUca.prototype.handleToolVisualCaptured,
      },
      {
        signal: ToolDispatcherSignalType.VISUAL_CAPTURE_FAILED,
        type: ToolDispatcherDataType.VISUAL_CAPTURE_FAILED_RESULT,
        description: 'Recover cleanly if visual capture fails for a frame',
        handler: OffscreenBrainUca.prototype.handleToolVisualCaptureFailed,
      },
      {
        signal: ToolDispatcherSignalType.PAGE_CHANGED,
        type: ToolDispatcherDataType.PAGE_CHANGED_RESULT,
        description: 'Forward page-changed event to Assistant',
        handler: OffscreenBrainUca.prototype.handleToolPageChanged,
      },
      {
        signal: ToolDispatcherSignalType.PAGE_EVENT,
        type: ToolDispatcherDataType.PAGE_EVENT_RESULT,
        description: 'Ingest unified page events into FrameWindow',
        handler: OffscreenBrainUca.prototype.handleToolPageEvent,
      },
      {
        signal: ToolDispatcherSignalType.SESSION_UPDATED,
        type: ToolDispatcherDataType.SESSION_UPDATED_RESULT,
        description: 'Update cached NavigationSession',
        handler: OffscreenBrainUca.prototype.handleToolSessionUpdated,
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
    ],
    outputs: [
      { signal: SignalType.COMPLETED, type: DataType.COMPLETED_RESULT, description: 'Emit completed turn or visual event result' },
      { signal: SignalType.CONFIRMATION_REQUIRED, type: DataType.CONFIRMATION_REQUIRED_RESULT, description: 'Emit confirmation request for sensitive action' },
      { signal: SignalType.CONFIRMATION_RESOLVED, type: DataType.CONFIRMATION_RESOLVED_RESULT, description: 'Emit confirmation resolution status (approved/rejected/expired/cancelled)' },
      { signal: SignalType.ACTION_WAITING, type: DataType.ACTION_WAITING_RESULT, description: 'Notify Window 1 timeout rolling into Window 2 (anti-silence prompt)' },
      { signal: SignalType.ACTION_PROGRESS, type: DataType.ACTION_PROGRESS_RESULT, description: 'Emit incremental progress update during activeGoal execution or validation' },
      { signal: SignalType.ACTION_PENDING, type: DataType.ACTION_PENDING_RESULT, description: 'Notify unresolved Window 2 action moved to non-blocking pending queue' },
      { signal: SignalType.AIM_TRACE, type: DataType.AIM_TRACE_EVENT, description: 'Emit bounded aim lifecycle trace events for cognitive logging' },
      { signal: SignalType.PAGE_KNOWLEDGE, type: DataType.PAGE_KNOWLEDGE_EVENT, description: 'Emit consolidated page observation knowledge on assisted goal completion' },
      { signal: SignalType.PAGE_CHANGED, type: DataType.PAGE_CHANGED_RESULT, description: 'Forward navigation page change updates' },
      { signal: SignalType.SESSION_UPDATED, type: DataType.SESSION_UPDATED_RESULT, description: 'Forward navigation session updates' },
      { signal: SignalType.SYNC_UPDATED, type: DataType.SYNC_UPDATED_RESULT, description: 'Confirm sync updates' },
      { signal: SignalType.CANCELLED, type: DataType.CANCELLED_RESULT, description: 'Emit cancelled execution notice' },
      { signal: SignalType.FAILED, type: DataType.FAILED_RESULT, description: 'Emit planning or execution error notice' },
      { signal: LlmSignalType.CONFIGURE, type: LlmDataType.CONFIGURE_PAYLOAD, description: 'Configure cloud OffscreenLlmUca' },
      { signal: LlmSignalType.INFER, type: LlmDataType.INFER_PAYLOAD, description: 'Invoke cloud LLM' },
      { signal: LlmSignalType.CANCEL, type: LlmDataType.CANCEL_PAYLOAD, description: 'Cancel active cloud LLM inference' },
      { signal: TaskPlannerSignalType.COMMIT, type: TaskPlannerDataType.COMMIT_PAYLOAD, description: 'Commit TaskStep sequence' },
      { signal: TaskPlannerSignalType.RECORD_RESULT, type: TaskPlannerDataType.RECORD_RESULT_PAYLOAD, description: 'Record tool step result' },
      { signal: TaskPlannerSignalType.CANCEL, type: TaskPlannerDataType.CANCEL_PAYLOAD, description: 'Cancel TaskPlanner execution' },
      { signal: TaskPlannerSignalType.CONFIRM, type: TaskPlannerDataType.CONFIRM_PAYLOAD, description: 'Approve awaiting step' },
      { signal: TaskPlannerSignalType.REJECT, type: TaskPlannerDataType.REJECT_PAYLOAD, description: 'Reject awaiting step' },
      { signal: FrameWindowSignalType.REGISTER_ACTION, type: FrameWindowDataType.REGISTER_ACTION_PAYLOAD, description: 'Bind assisted actionHash window with required aim in FrameWindow' },
      { signal: FrameWindowSignalType.MARK_PENDING, type: FrameWindowDataType.MARK_PENDING_PAYLOAD, description: 'Register unresolved actionHash into bounded pending tracking in FrameWindow' },
      { signal: FrameWindowSignalType.INGEST, type: FrameWindowDataType.INGEST_PAYLOAD, description: 'Forward page event into FrameWindow' },
      { signal: FrameWindowSignalType.CANCEL, type: FrameWindowDataType.CANCEL_PAYLOAD, description: 'Cancel active FrameWindow timers' },
      { signal: ToolDispatcherSignalType.EXECUTE_BATCH, type: ToolDispatcherDataType.EXECUTE_BATCH_PAYLOAD, description: 'Execute tool batch' },
      { signal: ToolDispatcherSignalType.CANCEL, type: ToolDispatcherDataType.CANCEL_PAYLOAD, description: 'Cancel active tool calls' },
      { signal: ToolDispatcherSignalType.REFRESH_TOOLS, type: ToolDispatcherDataType.REFRESH_TOOLS_PAYLOAD, description: 'Refresh tool catalogs' },
      { signal: ToolDispatcherSignalType.CAPTURE_VISIBLE, type: ToolDispatcherDataType.CAPTURE_VISIBLE_PAYLOAD, description: 'Capture active viewport screenshot for frame analysis' },
      { signal: ToolDispatcherSignalType.GET_SESSION, type: ToolDispatcherDataType.GET_SESSION_PAYLOAD, description: 'Fetch NavigationSession' },
      { signal: ToolDispatcherSignalType.PUBLISH_CONFIRMATION, type: ToolDispatcherDataType.PUBLISH_CONFIRMATION_PAYLOAD, description: 'Publish confirmation prompt' },
      { signal: ToolDispatcherSignalType.CLEAR_CONFIRMATION, type: ToolDispatcherDataType.CLEAR_CONFIRMATION_PAYLOAD, description: 'Clear active confirmation prompt' },
    ],
  };

  public constructor(id: string = OffscreenBrainUca.__ID__) {
    super(id);
  }

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(OffscreenTaskPlanner, {
        source: `${this.id}:${OffscreenTaskPlanner.__ID__}`,
      }),
      this.addToCatalog(OffscreenFrameWindow, {
        source: `${this.id}:${OffscreenFrameWindow.__ID__}`,
      }),
      this.addToCatalog(OffscreenLlmUca, { source: `${this.id}:${OffscreenLlmUca.__ID__}` }),
      this.addToCatalog(OffscreenToolDispatcherUca, {
        source: `${this.id}:${OffscreenToolDispatcherUca.__ID__}`,
      }),
    ];
  }

  protected override onReady(): void {
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      ready: true,
    });
  }

  private handleTurn(signal: Signal): void {
    const parsed = brainTurnPayloadSchema.safeParse(signal?.value);
    const isSuspended = Boolean(this.body?.isSuspended);
    const canResume = parsed.success
      ? this.hasValidActionHash(parsed.data.actionHash, parsed.data.actionHashExpiresAt)
      : false;
    const turnPatch =
      parsed.success && (!isSuspended || canResume)
        ? this.buildIncomingTurnPatch(parsed.data)
        : null;
    if (turnPatch) {
      this.updateDisposition(turnPatch);
    }
  }

  private handleCancel(signal: Signal): void {
    const parsed = brainCancelPayloadSchema.safeParse(signal?.value);
    const reason = parsed.success ? (parsed.data?.reason ?? 'cancelled') : 'cancelled';
    const shouldSuspend = reason === 'pip-closed' || reason === 'assistant-muted';
    const pauseFlow = Boolean(parsed.success && parsed.data?.pauseFlow && !shouldSuspend);
    const keepPersistent = Boolean(parsed.success && parsed.data?.preservePersistence);
    const patch = pauseFlow
      ? this.buildBargeInPausePatch(reason, keepPersistent)
      : this.buildHardCancelPatch(reason, shouldSuspend, keepPersistent);
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private handleSetSync(signal: Signal): void {
    const parsed = brainSetSyncPayloadSchema.safeParse(signal?.value);
    if (parsed.success) {
      const shouldResume =
        parsed.data.reason === 'pip-opened' || parsed.data.reason === 'assistant-unmuted';
      const now = Date.now();
      const cleared = this.buildClearedPendingSlotsPatch();
      const patch: Partial<BrainBody> = {
        ...cleared,
        ...(shouldResume ? { isSuspended: false } : {}),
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
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      pendingToolCommand: {
        signal: ToolDispatcherSignalType.GET_SESSION,
        payload: { ...(requestId ? { requestId } : {}), timestamp: Date.now() },
      },
    });
  }

  private handleConfirmationResponse(signal: Signal): void {
    const parsed = brainConfirmationResponseSchema.safeParse(signal?.value);
    const patch = parsed.success ? this.buildConfirmationDecisionPatch(parsed.data) : null;
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private handleLlmStatus(signal: Signal): void {
    const payload = signal?.value as { status?: string } | undefined;
    if (payload?.status === 'ready' && !this.body?.llmSessionReady) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        llmSessionReady: true,
      });
    }
  }

  private handleLlmSessionCreated(_signal: Signal): void {
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      llmSessionReady: true,
    });
  }

  private handleLlmResponse(signal: Signal): void {
    const payload = signal?.value as { text?: string; rawText?: string } | undefined;
    const text = (payload?.text ?? payload?.rawText ?? '').trim();
    const patch = this.resolveLlmResponsePatch(text);
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private handleLlmError(signal: Signal): void {
    const payload = signal?.value as { message?: string } | undefined;
    const isWaitingPrePlan = Boolean(
      this.body?.activePrePlanCaptureCallId && this.body?.llmMode === 'idle',
    );
    if (!isWaitingPrePlan) {
      const patch = this.buildLlmErrorPatch(payload?.message ?? 'Brain LLM inference failed');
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
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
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
      const firstStepAction = payload.steps?.[0]?.action ?? '';
      const rawTitle = payload.title?.trim();
      const title =
        rawTitle && rawTitle.length > 0
          ? rawTitle
          : this.buildConfirmationTitle(
              payload.goal,
              this.body?.activeGoal?.stepAim,
              firstStepAction,
            );
      const summary =
        payload.summary?.trim() ||
        this.buildConfirmationSummary(
          payload.goal,
          this.body?.activeGoal?.stepAim,
          firstStepAction,
        );
      const voiceCommand = this.buildConfirmationVoiceCommand(title, activeTurn.language);
      const confirmationRecord: BrainConfirmationRequired = {
        taskId: payload.taskId,
        confirmationId: payload.confirmationId,
        title,
        summary,
        voiceCommand,
        expiresAt: payload.expiresAt,
        timestamp: payload.timestamp,
      };
      const activeGoal = this.body?.activeGoal ?? null;
      const pauseFrameWindowPatch: Partial<BrainBody> = activeGoal
        ? {
            pendingFrameWindowCommand: {
              signal: FrameWindowSignalType.CANCEL,
              payload: {
                actionHash: activeGoal.actionHash,
                reason: 'awaiting_confirmation',
              },
            },
          }
        : {};
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        ...pauseFrameWindowPatch,
        taskPhase: 'awaiting_confirmation',
        activeConfirmation: confirmationRecord,
        pendingToolCommand: {
          signal: ToolDispatcherSignalType.PUBLISH_CONFIRMATION,
          payload: confirmationRecord,
        },
        pendingConfirmationRequired: confirmationRecord,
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
    const activeConfirmation = this.body?.activeConfirmation ?? null;
    const isPausedFlow = Boolean(this.body?.pausedGoal);
    const matchesTurn = Boolean(activeTurn && payload && activeTurn.turnId === payload.taskId);
    const matchesConfirmation = Boolean(
      activeConfirmation && payload && activeConfirmation.taskId === payload.taskId,
    );
    if (payload && (matchesTurn || matchesConfirmation) && !isPausedFlow) {
      const now = Date.now();
      const nextPatch = this.buildIdleOrNextWorkPatch(false);
      const session = this.resolveCurrentOrEmptySession();
      const confirmationCleanupPatch: Partial<BrainBody> = activeConfirmation
        ? {
            activeConfirmation: null,
            pendingToolCommand: {
              signal: ToolDispatcherSignalType.CLEAR_CONFIRMATION,
              payload: {
                confirmationId: activeConfirmation.confirmationId,
                timestamp: now,
              },
            },
            pendingConfirmationResolved: {
              taskId: activeConfirmation.taskId,
              confirmationId: activeConfirmation.confirmationId,
              status: payload.reason === 'confirmation_timeout' ? 'expired' : 'cancelled',
              ...(payload.reason ? { reason: payload.reason } : {}),
              timestamp: now,
            },
          }
        : {};
      this.updateDisposition({
        ...nextPatch,
        ...confirmationCleanupPatch,
        pendingFrameWindowCommand: {
          signal: FrameWindowSignalType.CANCEL,
          payload: { reason: payload.reason ?? 'task_cancelled' },
        },
        pendingCancelledResult: {
          reason: payload.reason ?? 'cancelled',
          session,
          timestamp: now,
        },
      });
    }
  }

  private handleFrameWindowReady(signal: Signal): void {
    const frame = signal?.value as FrameWindowFrameReady | undefined;
    const isSuspended = Boolean(this.body?.isSuspended);
    const patch = frame && !isSuspended ? this.buildFrameReadyPatch(frame) : null;
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private handleFrameWindowSlotWaiting(signal: Signal): void {
    const waiting = signal?.value as FrameWindowSlotWaiting | undefined;
    const activeGoal = this.body?.activeGoal;
    const isMatch = Boolean(
      waiting &&
        waiting.origin === 'assisted' &&
        !this.body?.isSuspended &&
        !this.body?.pausedGoal &&
        !this.body?.activeConfirmation &&
        activeGoal &&
        activeGoal.actionHash === waiting.actionHash,
    );
    if (isMatch && waiting && activeGoal) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const aimTraceEvent = this.buildAimTraceEvent({
        goal: activeGoal,
        stage: 'waiting',
        timestamp: waiting.timestamp,
      });
      this.updateDisposition({
        ...cleared,
        pendingAimTraceEvent: aimTraceEvent,
        pendingActionWaitingResult: {
          turnId: activeGoal.turnId,
          actionHash: waiting.actionHash,
          aim: activeGoal.goal,
          windowIndex: waiting.windowIndex,
          ...(waiting.tabId ? { tabId: waiting.tabId } : {}),
          timestamp: waiting.timestamp,
        },
      });
    }
  }

  private handleFrameWindowActionClosed(signal: Signal): void {
    const closed = signal?.value as FrameWindowActionClosed | undefined;
    const patch = closed ? this.buildActionClosedPatch(closed) : null;
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private handleToolToolsUpdated(signal: Signal): void {
    const payload = signal?.value as ToolDispatcherToolsUpdated | undefined;
    if (payload?.toolsByName) {
      const patch = this.buildToolsUpdatedPatch(payload.toolsByName);
      this.updateDisposition(patch);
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
      };
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        activePersistentStepIds: remainingPersistent,
        ...(payload.session ? { navigationSession: payload.session } : {}),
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
    const activePrePlanCallId = this.body?.activePrePlanCaptureCallId;
    const activeTurn = this.body?.activeTurn;
    const activeFrame = this.body?.activeVisualFrame;
    const isPrePlanMatch = Boolean(
      payload?.callId &&
        activePrePlanCallId &&
        payload.callId === activePrePlanCallId &&
        activeTurn,
    );
    const isFrameMatch = Boolean(
      !isPrePlanMatch && payload && activeFrame && payload.callId === activeFrame.frameId,
    );
    let patch: Partial<BrainBody> | null = null;
    if (isPrePlanMatch && payload && activeTurn) {
      patch = this.buildStartPlanPatch(
        activeTurn,
        activeTurn.learnedMemories,
        payload.imageDataUrl,
        true,
      );
    } else if (isFrameMatch && payload && activeFrame) {
      patch = this.buildVisualCapturedPatch(activeFrame, payload);
    }
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private handleToolVisualCaptureFailed(signal: Signal): void {
    const payload = signal?.value as ToolDispatcherVisualCaptureFailed | undefined;
    const activePrePlanCallId = this.body?.activePrePlanCaptureCallId;
    const activeTurn = this.body?.activeTurn;
    const activeFrame = this.body?.activeVisualFrame;
    const isPrePlanMatch = Boolean(
      payload?.callId &&
        activePrePlanCallId &&
        payload.callId === activePrePlanCallId &&
        activeTurn,
    );
    const isFrameMatch = Boolean(
      !isPrePlanMatch && payload && activeFrame && payload.callId === activeFrame.frameId,
    );
    let patch: Partial<BrainBody> | null = null;
    if (isPrePlanMatch && activeTurn) {
      patch = this.buildStartPlanPatch(activeTurn, activeTurn.learnedMemories, undefined, true);
    } else if (isFrameMatch && payload && activeFrame) {
      patch = this.resolveFrameCaptureFailedPatch(activeFrame, payload.message);
    }
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private handleToolPageChanged(signal: Signal): void {
    const event = signal?.value as NavigationPageChangedResult | undefined;
    if (event) {
      const isSuspended = Boolean(this.body?.isSuspended);
      const isHttpUrl = Boolean(event.url && /^https?:\/\//i.test(event.url));
      const loadEvent = !isSuspended && isHttpUrl ? this.buildPageChangedLoadEvent(event) : null;
      const assistedTabId = event.tabId ?? event.session?.currentTabId ?? null;
      const assistedContextPatch =
        event.source === 'assisted' && isHttpUrl
          ? this.buildAssistedContextPatch(assistedTabId, event.url)
          : {};
      const framePatch = loadEvent
        ? {
            pendingFrameWindowCommand: {
              signal: FrameWindowSignalType.INGEST,
              payload: { event: loadEvent },
            },
          }
        : {};
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        ...assistedContextPatch,
        ...(event.session ? { navigationSession: event.session } : {}),
        ...(isSuspended ? {} : { pendingPageChangedResult: event }),
        ...framePatch,
      });
    }
  }

  private handleToolPageEvent(signal: Signal): void {
    const event = signal?.value as PageEvent | undefined;
    const isSuspended = Boolean(this.body?.isSuspended);
    const isStrayAssistedStorage = Boolean(
      event &&
        event.eventType === 'storage' &&
        event.origin === 'assisted' &&
        !this.body?.activeGoal,
    );
    if (event && !isSuspended && !isStrayAssistedStorage) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        pendingFrameWindowCommand: {
          signal: FrameWindowSignalType.INGEST,
          payload: { event },
        },
      });
    }
  }

  private handleToolSessionUpdated(signal: Signal): void {
    const updated = signal?.value as NavigationSessionUpdatedResult | undefined;
    if (updated?.session) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        navigationSession: updated.session,
        pendingSessionUpdatedResult: updated,
      });
    }
  }

  private handleToolConfirmationResponse(signal: Signal): void {
    const payload = signal?.value as ToolDispatcherConfirmationResponse | undefined;
    const decision: BrainConfirmationResponse | null = payload
      ? {
          taskId: payload.taskId,
          confirmationId: payload.confirmationId,
          approved: payload.approved,
          source: 'pip',
          ...(payload.reason ? { reason: payload.reason } : {}),
        }
      : null;
    const patch = decision ? this.buildConfirmationDecisionPatch(decision) : null;
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private handleToolFailed(signal: Signal): void {
    const failed = signal?.value as ToolDispatcherFailed | undefined;
    if (failed) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const goalMeta = this.buildGoalFailureMeta(this.body?.activeGoal);
      this.updateDisposition({
        ...cleared,
        pendingFailedResult: {
          requestId: failed.requestId,
          tool: failed.tool,
          operation: failed.operation,
          message: failed.message,
          ...goalMeta,
          timestamp: failed.timestamp,
        },
      });
    }
  }

  private buildClearedPendingSlotsPatch(): Partial<BrainBody> {
    return {
      pendingPrePlanCapture: null,
      pendingConfirmationRequired: null,
      pendingConfirmationResolved: null,
      pendingLlmCommand: null,
      pendingTaskPlannerCommand: null,
      pendingToolCommand: null,
      pendingFrameWindowCommand: null,
      pendingCompletedResult: null,
      pendingActionWaitingResult: null,
      pendingActionProgressResult: null,
      pendingActionPendingResult: null,
      pendingAimTraceEvent: null,
      pendingPageKnowledgeEvent: null,
      pendingPageChangedResult: null,
      pendingSessionUpdatedResult: null,
      pendingSyncUpdatedResult: null,
      pendingCancelledResult: null,
      pendingFailedResult: null,
    };
  }

  private humanizeToolName(tool: string): string {
    const cleaned = tool.replace(/[._-]+/g, ' ').replace(/\s+/g, ' ').trim();
    return cleaned || 'action';
  }

  private normalizePhraseForPrefixCheck(text: string): string {
    return text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  private buildConfirmationTitle(goalText?: string, stepAim?: string, tool = ''): string {
    const fallbackLabel = this.humanizeToolName(tool);
    const rawSource = stepAim?.trim() || goalText?.trim() || fallbackLabel;
    const stripped = rawSource
      .replace(
        /^[\s"'`«»「」『』¿¡.,;:!?()[\]{}—–-]+|[\s"'`«»「」『』¿¡.,;:!?()[\]{}—–-]+$/g,
        '',
      )
      .replace(/\s+/g, ' ')
      .trim();
    const cleanText = stripped || fallbackLabel;
    const words = cleanText.split(' ').filter((word) => word.length > 0);
    const isSpacedScript = words.length > 1;
    const wordCapped = isSpacedScript
      ? words.slice(0, BRAIN_CONFIRMATION_TITLE_MAX_WORDS).join(' ')
      : cleanText;
    const capped = isSpacedScript
      ? this.truncateOnWordBoundary(wordCapped, BRAIN_CONFIRMATION_TITLE_MAX_CHARS)
      : wordCapped.slice(0, BRAIN_CONFIRMATION_TITLE_MAX_CHARS).trim();
    return capped || fallbackLabel.slice(0, BRAIN_CONFIRMATION_TITLE_MAX_CHARS);
  }

  private buildConfirmationSummary(goalText?: string, stepAim?: string, tool = ''): string {
    const fallbackLabel = this.humanizeToolName(tool);
    const rawSource = stepAim?.trim() || goalText?.trim() || fallbackLabel;
    const collapsed = rawSource.replace(/\s+/g, ' ').trim();
    const bounded = this.truncateOnWordBoundary(collapsed, BRAIN_CONFIRMATION_SUMMARY_MAX_CHARS);
    return bounded || fallbackLabel;
  }

  private buildConfirmationVoiceCommand(title: string, language?: string): string {
    const langRaw = (language ?? this.body?.language ?? BRAIN_DEFAULT_LANGUAGE).toLowerCase();
    const baseLang = langRaw.split('-')[0] || 'es';
    const prefix =
      BRAIN_CONFIRMATION_VOICE_PREFIX_BY_LANGUAGE[baseLang] ??
      BRAIN_CONFIRMATION_VOICE_PREFIX_BY_LANGUAGE.es;
    const cleanTitle = title.replace(/\s+/g, ' ').trim();
    const normalizedTitle = this.normalizePhraseForPrefixCheck(cleanTitle);
    const normalizedPrefix = this.normalizePhraseForPrefixCheck(prefix);
    const alreadyPrefixed =
      normalizedTitle === normalizedPrefix ||
      normalizedTitle.startsWith(`${normalizedPrefix} `) ||
      (baseLang === 'ja' && normalizedTitle.startsWith(normalizedPrefix));
    const startsWithUpperLatin =
      /^[A-ZÁÉÍÓÚÜÑÀÂÇÈÊËÎÏÔÙÛÄÖ][a-záéíóúüñàâçèêëîïôùûäöüß]/.test(cleanTitle);
    const bodyText =
      baseLang !== 'ja' && startsWithUpperLatin
        ? `${cleanTitle.charAt(0).toLowerCase()}${cleanTitle.slice(1)}`
        : cleanTitle;
    return !cleanTitle ? prefix : alreadyPrefixed ? cleanTitle : `${prefix} ${bodyText}`;
  }

  private buildConfirmationDecisionPatch(
    decision: BrainConfirmationResponse,
  ): Partial<BrainBody> | null {
    const activeConfirmation = this.body?.activeConfirmation ?? null;
    const isMatch = Boolean(
      activeConfirmation &&
        decision.confirmationId === activeConfirmation.confirmationId &&
        decision.taskId === activeConfirmation.taskId,
    );
    let patch: Partial<BrainBody> | null = null;
    if (isMatch && activeConfirmation) {
      const now = decision.timestamp ?? Date.now();
      const cleared = this.buildClearedPendingSlotsPatch();
      const activeGoal = this.body?.activeGoal ?? null;
      const effectiveAim = activeGoal?.stepAim?.trim() || activeGoal?.goal.trim() || '';
      const clearToolCmd: BrainSignalCommand = {
        signal: ToolDispatcherSignalType.CLEAR_CONFIRMATION,
        payload: {
          confirmationId: activeConfirmation.confirmationId,
          timestamp: now,
        },
      };
      const resolvedEvent: BrainConfirmationResolved = {
        taskId: activeConfirmation.taskId,
        confirmationId: activeConfirmation.confirmationId,
        status: decision.approved ? 'approved' : 'rejected',
        ...(decision.reason ? { reason: decision.reason } : {}),
        timestamp: now,
      };
      const plannerCmd: BrainSignalCommand = decision.approved
        ? {
            signal: TaskPlannerSignalType.CONFIRM,
            payload: {
              taskId: activeConfirmation.taskId,
              confirmationId: activeConfirmation.confirmationId,
            },
          }
        : {
            signal: TaskPlannerSignalType.REJECT,
            payload: {
              taskId: activeConfirmation.taskId,
              confirmationId: activeConfirmation.confirmationId,
              reason: decision.reason ?? 'user_rejected',
            },
          };
      const rearmFrameWindowPatch: Partial<BrainBody> =
        decision.approved && activeGoal && effectiveAim.length > 0
          ? {
              pendingFrameWindowCommand: {
                signal: FrameWindowSignalType.REGISTER_ACTION,
                payload: {
                  actionHash: activeGoal.actionHash,
                  aim: effectiveAim,
                  origin: 'assisted',
                  timestamp: now,
                },
              },
            }
          : {};
      patch = {
        ...cleared,
        ...rearmFrameWindowPatch,
        activeConfirmation: null,
        taskPhase: decision.approved ? 'executing' : 'idle',
        ...(decision.approved ? {} : { activeGoal: null }),
        pendingTaskPlannerCommand: plannerCmd,
        pendingToolCommand: clearToolCmd,
        pendingConfirmationResolved: resolvedEvent,
      };
    }
    return patch;
  }

  private resolveFrameCaptureFailedPatch(
    activeFrame: FrameWindowFrameReady,
    message?: string,
  ): Partial<BrainBody> {
    const { matchedGoal, isPendingGoal } = this.resolveMatchedGoal(activeFrame);
    return isPendingGoal && matchedGoal
      ? this.buildPendingGoalCaptureFailedPatch(matchedGoal, message)
      : this.buildActiveCaptureFailedPatch(matchedGoal, message);
  }

  private appendBoundedLru<T>(existing: T[] | undefined, value: T, maxItems: number): T[] {
    const filtered = (existing ?? []).filter((item) => item !== value);
    return [...filtered, value].slice(-maxItems);
  }

  private buildAssistedContextPatch(
    tabId?: number | null,
    url?: string | null,
  ): Partial<BrainBody> {
    const hasValidTab = typeof tabId === 'number' && Number.isInteger(tabId) && tabId > 0;
    const rawHostname = this.resolveSafeTraceHostname(url);
    const hostname = rawHostname ? rawHostname.toLowerCase() : '';
    const nextTabs = hasValidTab
      ? this.appendBoundedLru(this.body?.assistedTabIds, tabId, BRAIN_MAX_ASSISTED_TABS)
      : undefined;
    const nextHostnames =
      hostname.length > 0
        ? this.appendBoundedLru(
            this.body?.assistedHostnames,
            hostname,
            BRAIN_MAX_ASSISTED_HOSTNAMES,
          )
        : undefined;
    return {
      ...(nextTabs ? { assistedTabIds: nextTabs } : {}),
      ...(nextHostnames ? { assistedHostnames: nextHostnames } : {}),
    };
  }

  private hasAssistedContextForFrame(frame: FrameWindowFrameReady): boolean {
    const tabMatch =
      typeof frame.tabId === 'number' &&
      frame.tabId > 0 &&
      (this.body?.assistedTabIds ?? []).includes(frame.tabId);
    const rawHostname = this.resolveSafeTraceHostname(frame.url);
    const hostname = rawHostname ? rawHostname.toLowerCase() : '';
    const hostnameMatch =
      hostname.length > 0 && (this.body?.assistedHostnames ?? []).includes(hostname);
    const memoryKey = this.resolvePageMemoryKey(frame.url);
    const memoryMatch = Boolean(
      memoryKey &&
        Object.prototype.hasOwnProperty.call(this.body?.pageMemoryByUrl ?? {}, memoryKey),
    );
    return tabMatch || hostnameMatch || memoryMatch;
  }

  private shouldDropPassiveUserFrame(frame: FrameWindowFrameReady): boolean {
    const isPassiveNonStorageNoGoal = Boolean(
      frame.origin === 'user' &&
        frame.primaryEvent.eventType !== 'storage' &&
        !this.body?.activeGoal,
    );
    const isRedundantFocus = this.isRedundantPassiveFocusFrame(frame);
    const isUnrelatedContext = !this.body?.taskAim && !this.hasAssistedContextForFrame(frame);
    return isPassiveNonStorageNoGoal && (isRedundantFocus || isUnrelatedContext);
  }

  private buildPageChangedLoadEvent(event: NavigationPageChangedResult): PageEvent {
    const activeGoal = !this.body?.pausedGoal ? (this.body?.activeGoal ?? null) : null;
    const origin: 'assisted' | 'user' = activeGoal
      ? 'assisted'
      : event.source === 'assisted'
        ? 'assisted'
        : 'user';
    const actionHash = activeGoal ? activeGoal.actionHash : `nav_${event.timestamp}`;
    const title = event.title ?? event.url;
    return {
      eventId: `evt_nav_${event.timestamp}_${Math.random().toString(36).slice(2, 7)}`,
      eventType: 'load',
      origin,
      actionHash,
      tabId: event.tabId ?? event.session?.currentTabId ?? 0,
      url: event.url,
      title,
      viewport: { width: 0, height: 0, scrollX: 0, scrollY: 0 },
      target: {
        eid: 'document',
        tag: 'document',
        elementType: 'load',
        text: title,
        rect: { x: 0, y: 0, left: 0, top: 0, width: 0, height: 0 },
      },
      timestamp: event.timestamp,
    };
  }

  private hasActivePersistentWrite(): boolean {
    return Boolean(
      this.body?.taskPhase === 'executing' &&
        (this.body?.activePersistentStepIds?.length ?? 0) > 0,
    );
  }

  private buildHardCancelPatch(
    reason: string,
    shouldSuspend: boolean,
    keepPersistent: boolean,
  ): Partial<BrainBody> {
    const hasActivePersistentWrite = keepPersistent && this.hasActivePersistentWrite();
    const now = Date.now();
    const activeTurn = this.body?.activeTurn;
    const activeConfirmation = this.body?.activeConfirmation ?? null;
    const cleared = this.buildClearedPendingSlotsPatch();
    const toolCmd: BrainSignalCommand = activeConfirmation
      ? {
          signal: ToolDispatcherSignalType.CLEAR_CONFIRMATION,
          payload: {
            confirmationId: activeConfirmation.confirmationId,
            timestamp: now,
          },
        }
      : {
          signal: ToolDispatcherSignalType.CANCEL,
          payload: { reason, keepPersistent: hasActivePersistentWrite },
        };
    const confirmationResolvedPatch: Partial<BrainBody> = activeConfirmation
      ? {
          pendingConfirmationResolved: {
            taskId: activeConfirmation.taskId,
            confirmationId: activeConfirmation.confirmationId,
            status: 'cancelled',
            reason,
            timestamp: now,
          },
        }
      : {};
    return {
      ...cleared,
      ...(shouldSuspend ? { isSuspended: true, pendingGoals: [] } : {}),
      llmMode: 'idle',
      activePrePlanCaptureCallId: null,
      activeConfirmation: null,
      activeVisualFrame: null,
      queuedVisualFrame: null,
      activeGoal: null,
      pausedGoal: null,
      activeActionHash: null,
      activeActionHashExpiresAt: null,
      pendingLlmCommand: { signal: LlmSignalType.CANCEL, payload: { reason, timestamp: now } },
      pendingFrameWindowCommand: {
        signal: FrameWindowSignalType.CANCEL,
        payload: { reason, clearPending: shouldSuspend },
      },
      pendingTaskPlannerCommand: {
        signal: TaskPlannerSignalType.CANCEL,
        payload: {
          ...(activeTurn ? { taskId: activeTurn.turnId } : {}),
          reason,
          keepPersistent: hasActivePersistentWrite,
        },
      },
      pendingToolCommand: toolCmd,
      ...confirmationResolvedPatch,
      ...(hasActivePersistentWrite
        ? { pendingTurnQueue: [] }
        : {
            taskPhase: 'idle',
            activeTurn: null,
            pendingTurnQueue: [],
            activePersistentStepIds: [],
            lastStepResult: null,
          }),
    };
  }

  private buildBargeInPausePatch(
    reason: string,
    keepPersistent: boolean,
  ): Partial<BrainBody> | null {
    let patch: Partial<BrainBody> | null = null;
    if (!this.body?.activeConfirmation) {
      const now = Date.now();
      const activeTurn = this.body?.activeTurn;
      const activeGoal = this.body?.activeGoal ?? null;
      const nextPausedGoal = activeGoal ?? this.body?.pausedGoal ?? null;
      const isVisualInFlight = Boolean(
        this.body?.activeVisualFrame || this.body?.llmMode === 'visual_event',
      );
      const isExecuting = this.body?.taskPhase === 'executing';
      const hasActivePersistentWrite = keepPersistent && this.hasActivePersistentWrite();
      const session = this.resolveCurrentOrEmptySession();
      const activeTaskIdPatch = activeTurn ? { taskId: activeTurn.turnId } : {};
      const plannerCancelCmd: BrainSignalCommand | null = isExecuting
        ? {
            signal: TaskPlannerSignalType.CANCEL,
            payload: {
              ...activeTaskIdPatch,
              reason,
              keepPersistent: hasActivePersistentWrite,
            },
          }
        : null;
      const isCapturingVisual = Boolean(
        this.body?.activeVisualFrame && this.body?.llmMode !== 'visual_event',
      );
      const toolCancelCmd: BrainSignalCommand | null =
        isExecuting && !isCapturingVisual
          ? {
              signal: ToolDispatcherSignalType.CANCEL,
              payload: { reason, keepPersistent: hasActivePersistentWrite },
            }
          : null;
      const pausedNotifyPatch: Partial<BrainBody> = activeGoal
        ? {
            pendingCancelledResult: {
              reason: 'barge-in-paused',
              pausedGoal: activeGoal.goal,
              session,
              timestamp: now,
            },
          }
        : {};
      const cleared = this.buildClearedPendingSlotsPatch();
      patch = {
        ...cleared,
        ...(isVisualInFlight
          ? {}
          : {
              llmMode: 'idle',
              pendingLlmCommand: { signal: LlmSignalType.CANCEL, payload: { reason, timestamp: now } },
            }),
        activeGoal: null,
        pausedGoal: nextPausedGoal,
        activePrePlanCaptureCallId: null,
        activeActionHash: null,
        activeActionHashExpiresAt: null,
        pendingTaskPlannerCommand: plannerCancelCmd,
        ...(toolCancelCmd ? { pendingToolCommand: toolCancelCmd } : {}),
        pendingTurnQueue: [],
        ...(hasActivePersistentWrite
          ? {}
          : {
              taskPhase: 'idle',
              activeTurn: null,
              activePersistentStepIds: [],
              lastStepResult: null,
            }),
        ...pausedNotifyPatch,
      };
    }
    return patch;
  }

  private resolveCurrentOrEmptySession() {
    return (
      this.body?.navigationSession ?? {
        currentWindowId: null,
        currentTabId: null,
        currentUrl: null,
        currentTitle: null,
        openTabs: [],
        history: [],
        updatedAt: Date.now(),
      }
    );
  }

  private buildSyntheticFocusFrame(
    actionHash: string,
    frameId: string,
    timestamp: number,
    origin: 'assisted' | 'user' = 'assisted',
  ): FrameWindowFrameReady {
    const currentUrl = this.body?.navigationSession?.currentUrl ?? '';
    const currentTitle = this.body?.navigationSession?.currentTitle ?? '';
    const tabId = this.body?.navigationSession?.currentTabId ?? 0;
    const fallbackRect = { x: 500, y: 500, left: 0, top: 0, width: 1000, height: 1000 };
    const syntheticEvent: PageEvent = {
      eventId: `evt_validate_${actionHash}_${timestamp}`,
      eventType: 'focus',
      actionHash,
      origin,
      tabId: tabId ?? 0,
      url: currentUrl,
      title: currentTitle,
      viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
      target: {
        eid: 'viewport',
        tag: 'body',
        elementType: 'viewport',
        rect: fallbackRect,
      },
      timestamp,
    };
    return {
      frameId,
      actionHash,
      origin,
      frameIndex: 1,
      maxFrames: 1,
      tabId: tabId ?? 0,
      url: currentUrl,
      title: currentTitle,
      viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
      primaryEvent: syntheticEvent,
      events: [],
      timestamp,
    };
  }

  private buildSyntheticValidationFrame(closed: FrameWindowActionClosed): FrameWindowFrameReady {
    return this.buildSyntheticFocusFrame(
      closed.actionHash,
      `validate_${closed.actionHash}`,
      closed.timestamp,
      closed.origin,
    );
  }

  private buildPreCapturedValidationFrame(goal: BrainActiveGoal): FrameWindowFrameReady {
    const now = Date.now();
    return this.buildSyntheticFocusFrame(
      goal.actionHash,
      `precaptured_${goal.actionHash}_${now}`,
      now,
      'assisted',
    );
  }

  private buildZeroFrameClosedPatch(
    closed: FrameWindowActionClosed,
    isBusyForCapture: boolean,
  ): Partial<BrainBody> {
    const syntheticFrame = this.buildSyntheticValidationFrame(closed);
    let patch: Partial<BrainBody>;
    if (!isBusyForCapture) {
      patch = this.buildStartFrameValidationPatch(syntheticFrame);
    } else {
      const cleared = this.buildClearedPendingSlotsPatch();
      patch = {
        ...cleared,
        queuedVisualFrame: syntheticFrame,
      };
    }
    return patch;
  }

  private buildActionClosedPatch(closed: FrameWindowActionClosed): Partial<BrainBody> | null {
    const activeGoal = this.body?.activeGoal;
    const isValidatingMatch = Boolean(
      closed.reason !== 'cancelled' &&
        !this.body?.isSuspended &&
        !this.body?.pausedGoal &&
        !this.body?.activeConfirmation &&
        this.body?.taskPhase === 'validating' &&
        activeGoal?.awaitingValidation === true &&
        activeGoal.actionHash === closed.actionHash,
    );
    const isBusyForCapture = Boolean(
      this.body?.activeVisualFrame ||
        this.body?.activePrePlanCaptureCallId ||
        (this.body?.llmMode && this.body.llmMode !== 'idle'),
    );
    const isZeroFrames = closed.framesEmitted === 0;
    let patch: Partial<BrainBody> | null = null;
    if (isValidatingMatch && isZeroFrames) {
      patch = this.buildZeroFrameClosedPatch(closed, isBusyForCapture);
    } else if (isValidatingMatch && !isBusyForCapture && activeGoal) {
      patch = this.buildMoveGoalToPendingPatch(activeGoal, null, 'window_elapsed');
    }
    return patch;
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
    const cleared = this.buildClearedPendingSlotsPatch();
    return {
      ...cleared,
      learnedMemories: sections.join('\n').slice(0, 1200),
      recalledMemoryIds: payload.recalledIds ?? [],
    };
  }

  private buildToolsUpdatedPatch(toolsByName: BrainBody['toolsByName']): Partial<BrainBody> {
    const hasTools = Object.keys(toolsByName).length > 0;
    const remainingTurns = [...(this.body?.pendingTurnQueue ?? [])];
    const nextTurn = remainingTurns[0];
    const canDrain = Boolean(
      hasTools && nextTurn && !this.isBusy() && !this.body?.isSuspended,
    );
    const cleared = this.buildClearedPendingSlotsPatch();
    let patch: Partial<BrainBody> = { ...cleared, toolsByName };
    if (canDrain && nextTurn) {
      const planPatch = this.buildStartPlanPatch(nextTurn, nextTurn.learnedMemories);
      patch = {
        ...planPatch,
        toolsByName,
        pendingTurnQueue: remainingTurns.slice(1),
      };
    }
    return patch;
  }

  private buildQueuedTurnPatch(
    turn: BrainTurnPayload,
    shouldRefreshTools: boolean,
  ): Partial<BrainBody> {
    const queue = [...(this.body?.pendingTurnQueue ?? [])];
    const nextQueue =
      queue.length >= MAX_BRAIN_TURN_QUEUE
        ? [...queue.slice(-(MAX_BRAIN_TURN_QUEUE - 1)), turn]
        : [...queue, turn];
    const cleared = this.buildClearedPendingSlotsPatch();
    return {
      ...cleared,
      pendingTurnQueue: nextQueue,
      ...(shouldRefreshTools
        ? {
            pendingToolCommand: {
              signal: ToolDispatcherSignalType.REFRESH_TOOLS,
              payload: { timestamp: Date.now() },
            },
          }
        : {}),
    };
  }

  private buildPreemptTurnPlanPatch(turn: BrainTurnPayload): Partial<BrainBody> {
    const now = Date.now();
    const isExecuting = this.body?.taskPhase === 'executing';
    const wasLlmBusy = Boolean(this.body?.llmMode && this.body.llmMode !== 'idle');
    const activeTurn = this.body?.activeTurn;
    const priorGoal = this.body?.activeGoal ?? null;
    const hasPreemptedGoal = Boolean(priorGoal && priorGoal.attempt >= 1);
    const activeTaskIdPatch = activeTurn ? { taskId: activeTurn.turnId } : {};
    const plannerCancelCmd: BrainSignalCommand | null = isExecuting
      ? {
          signal: TaskPlannerSignalType.CANCEL,
          payload: {
            ...activeTaskIdPatch,
            reason: 'superseded_by_turn',
            keepPersistent: false,
          },
        }
      : null;
    const toolCancelCmd: BrainSignalCommand | null = isExecuting
      ? {
          signal: ToolDispatcherSignalType.CANCEL,
          payload: {
            reason: 'superseded_by_turn',
            keepPersistent: false,
          },
        }
      : null;
    const hostname = this.resolveSafeTraceHostname(this.body?.navigationSession?.currentUrl);
    const session = this.resolveCurrentOrEmptySession();
    const preemptAimTrace =
      hasPreemptedGoal && priorGoal
        ? this.buildAimTraceEvent({
            goal: priorGoal,
            stage: 'preempted',
            goalStatus: 'preempted',
            stepSummary: 'superseded_by_turn',
            timestamp: now,
          })
        : null;
    const preemptCancelledResult: BrainCancelledResult | null =
      hasPreemptedGoal && priorGoal
        ? {
            reason: 'superseded_by_turn',
            session,
            preemptedGoal: {
              aim: priorGoal.goal,
              rootActionHash: priorGoal.rootActionHash,
              attempts: priorGoal.attempt,
              maxAttempts: priorGoal.maxAttempts,
              ...(hostname ? { hostname } : {}),
            },
            timestamp: now,
          }
        : null;
    const planPatch = this.buildStartPlanPatch(turn, turn.learnedMemories);
    const llmCancelOverride: Partial<BrainBody> =
      wasLlmBusy && !planPatch.pendingLlmCommand
        ? {
            pendingLlmCommand: {
              signal: LlmSignalType.CANCEL,
              payload: { reason: 'superseded_by_turn', timestamp: now },
            },
          }
        : {};
    return {
      activePrePlanCaptureCallId: null,
      ...planPatch,
      ...llmCancelOverride,
      activeVisualFrame: null,
      queuedVisualFrame: null,
      pendingTurnQueue: [],
      pendingFrameWindowCommand: {
        signal: FrameWindowSignalType.CANCEL,
        payload: { reason: 'superseded_by_turn' },
      },
      ...(plannerCancelCmd ? { pendingTaskPlannerCommand: plannerCancelCmd } : {}),
      ...(toolCancelCmd ? { pendingToolCommand: toolCancelCmd } : {}),
      ...(preemptAimTrace ? { pendingAimTraceEvent: preemptAimTrace } : {}),
      ...(preemptCancelledResult ? { pendingCancelledResult: preemptCancelledResult } : {}),
    };
  }

  private resolveIncomingTurnExecutionPatch(
    turn: BrainTurnPayload,
    shouldQueue: boolean,
    canPreempt: boolean,
    busy: boolean,
    hasTools: boolean,
  ): Partial<BrainBody> {
    let executionPatch: Partial<BrainBody>;
    if (shouldQueue) {
      const shouldRefreshTools = !busy && !hasTools;
      executionPatch = this.buildQueuedTurnPatch(turn, shouldRefreshTools);
    } else if (canPreempt) {
      executionPatch = this.buildPreemptTurnPlanPatch(turn);
    } else {
      executionPatch = this.buildStartPlanPatch(turn, turn.learnedMemories);
    }
    return executionPatch;
  }

  private buildIncomingTurnPatch(turn: BrainTurnPayload): Partial<BrainBody> | null {
    let patch: Partial<BrainBody> | null = null;
    if (!this.body?.activeConfirmation) {
      const lang = turn.language?.trim() || this.body?.language || BRAIN_DEFAULT_LANGUAGE;
      const updatedDialogs = this.mergeTurnDialogs(turn);
      const busy = this.isBusy();
      const hasTools = Object.keys(this.body?.toolsByName ?? {}).length > 0;
      const mustQueue = !hasTools || this.hasActivePersistentWrite();
      const shouldQueue = mustQueue;
      const canPreempt = busy && !mustQueue;
      const executionPatch = this.resolveIncomingTurnExecutionPatch(
        turn,
        shouldQueue,
        canPreempt,
        busy,
        hasTools,
      );
      patch = {
        isSuspended: false,
        language: lang,
        ...(turn.requirements ? { lastRequirements: turn.requirements } : {}),
        ...(turn.learnedMemories !== undefined ? { learnedMemories: turn.learnedMemories } : {}),
        ...(turn.recalledMemoryIds !== undefined ? { recalledMemoryIds: turn.recalledMemoryIds } : {}),
        recentDialogs: updatedDialogs,
        ...executionPatch,
      };
    }
    return patch;
  }

  private resolveToolsForLlm(
    includePageTools: boolean,
  ): Array<{ name: string; description: string; inputSchema: Record<string, unknown> }> {
    const discovered = Object.values(this.body?.toolsByName ?? {})
      .filter((tool) => includePageTools || tool.domain !== 'interaction-page')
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

  private hasFreshVisualForCurrentUrl(): boolean {
    const visualContext = this.body?.lastVisualContext;
    const currentUrl = this.body?.navigationSession?.currentUrl ?? '';
    const currentMemoryKey = this.resolvePageMemoryKey(currentUrl);
    const visualMemoryKey = this.resolvePageMemoryKey(visualContext?.url);
    return Boolean(
      visualContext &&
        currentMemoryKey.length > 0 &&
        visualMemoryKey.length > 0 &&
        visualMemoryKey === currentMemoryKey,
    );
  }

  private hasViewportMapForCurrentUrl(): boolean {
    const currentUrl = this.body?.navigationSession?.currentUrl ?? '';
    const currentMemoryKey = this.resolvePageMemoryKey(currentUrl);
    const entry = currentMemoryKey ? this.body?.pageMemoryByUrl?.[currentMemoryKey] : undefined;
    return Boolean(entry?.viewportMap);
  }

  private buildStartPlanPatch(
    turn: BrainTurnPayload,
    learnedMemoriesOverride?: string,
    preCapturedImageDataUrl?: string,
    skipPrePlanCapture?: boolean,
  ): Partial<BrainBody> {
    const hasValidHash = this.hasValidActionHash(turn.actionHash, turn.actionHashExpiresAt);
    const isCurrentTabVisible = this.body?.navigationSession?.isCurrentTabVisible === true;
    const hasOpenPage = this.hasOpenHttpPage();
    const hasFreshVisual = this.hasFreshVisualForCurrentUrl();
    const hasViewportMap = this.hasViewportMapForCurrentUrl();
    const shouldPreCapture = Boolean(
      !skipPrePlanCapture &&
        !preCapturedImageDataUrl &&
        hasValidHash &&
        hasOpenPage &&
        isCurrentTabVisible &&
        !hasFreshVisual &&
        !hasViewportMap,
    );
    const cleared = this.buildClearedPendingSlotsPatch();
    let patch: Partial<BrainBody>;
    if (shouldPreCapture) {
      const callId = `preplan_${turn.turnId}_${Date.now()}`;
      patch = {
        ...cleared,
        llmMode: 'idle',
        taskPhase: 'planning',
        activeTurn: turn,
        activeGoal: null,
        activeVisualFrame: null,
        activePrePlanCaptureCallId: callId,
        activeActionHash: turn.actionHash ?? null,
        activeActionHashExpiresAt: turn.actionHashExpiresAt ?? null,
        activePersistentStepIds: [],
        lastStepResult: null,
        pendingPrePlanCapture: { callId },
      };
    } else {
      const lang = turn.language?.trim() || this.body?.language || BRAIN_DEFAULT_LANGUAGE;
      const currentUrl = this.body?.navigationSession?.currentUrl ?? '';
      const hasHttpPage = Boolean(currentUrl && /^https?:\/\//i.test(currentUrl));
      const tools = hasValidHash ? this.resolveToolsForLlm(hasHttpPage) : [];
      const toolNames = tools.map((tool) => tool.name).join(', ');
      const rulesText = JSON.stringify(BRAIN_PLAN_RULES, null, 2);
      const systemInstruction = [`sessionLanguage: ${lang}`, rulesText, `AuthorizedTOOLS: [${toolNames}]`].join('\n\n');
      const prompt = this.buildPlanPrompt(turn, learnedMemoriesOverride);
      patch = {
        ...cleared,
        llmMode: 'turn_plan',
        taskPhase: 'planning',
        activeTurn: turn,
        activeGoal: null,
        pausedGoal: null,
        activeVisualFrame: null,
        activePrePlanCaptureCallId: null,
        activeActionHash: turn.actionHash ?? null,
        activeActionHashExpiresAt: turn.actionHashExpiresAt ?? null,
        activePersistentStepIds: [],
        lastStepResult: null,
        pendingLlmCommand: {
          signal: LlmSignalType.INFER,
          payload: {
            prompt,
            intent: LlmIntent.TOOLING,
            systemInstruction,
            language: lang,
            tools,
            ...(preCapturedImageDataUrl ? { imageDataUrl: preCapturedImageDataUrl } : {}),
            useFreshClone: true,
            omitResponseConstraintInput: true,
          },
        },
      };
    }
    return patch;
  }

  private formatLocalIsoDateTime(now: number): string {
    const d = new Date(now);
    const pad = (val: number) => String(val).padStart(2, '0');
    const yearNum = d.getFullYear();
    const monthNum = d.getMonth() + 1;
    const dayNum = d.getDate();
    const hourNum = d.getHours();
    const minNum = d.getMinutes();
    const secNum = d.getSeconds();
    const offsetMinutes = -d.getTimezoneOffset();
    const sign = offsetMinutes >= 0 ? '+' : '-';
    const absOffset = Math.abs(offsetMinutes);
    const offHourNum = Math.floor(absOffset / 60);
    const offMinNum = absOffset % 60;
    const year = String(yearNum);
    const month = pad(monthNum);
    const day = pad(dayNum);
    const hours = pad(hourNum);
    const minutes = pad(minNum);
    const seconds = pad(secNum);
    const offHours = pad(offHourNum);
    const offMins = pad(offMinNum);
    return `${year}-${month}-${day}T${hours}:${minutes}:${seconds}${sign}${offHours}:${offMins}`;
  }

  private buildPlanPrompt(turn: BrainTurnPayload, learnedMemoriesOverride?: string): string {
    const now = Date.now();
    const currentDateTime = this.formatLocalIsoDateTime(now);
    const learnedMemories = learnedMemoriesOverride ?? this.body?.learnedMemories ?? '';
    const dialogs = this.body?.recentDialogs ?? [];
    const visualContext = this.body?.lastVisualContext;
    const pausedGoalText = this.body?.pausedGoal?.goal?.trim();
    const effectiveAim = turn.aim ?? this.body?.taskAim ?? null;
    const effectiveLimits = turn.limits ?? this.body?.taskLimits ?? null;
    const currentUrl = this.body?.navigationSession?.currentUrl ?? '';
    const pageMemory = this.buildPageMemoryPromptSnapshot(currentUrl);
    const currentMemoryKey = this.resolvePageMemoryKey(currentUrl);
    const visualMemoryKey = this.resolvePageMemoryKey(visualContext?.url);
    const hasSameVisualPage =
      currentMemoryKey && visualMemoryKey
        ? currentMemoryKey === visualMemoryKey
        : visualContext?.url === currentUrl;
    const hasFreshVisual = Boolean(
      visualContext && (!currentUrl || !visualContext.url || hasSameVisualPage),
    );
    const requestObj = {
      dateNow: now,
      currentDateTime,
      ...(effectiveAim ? { activeAim: effectiveAim } : {}),
      ...(effectiveLimits ? { limits: effectiveLimits } : {}),
      userMessage: turn.userMessage,
      ...(pausedGoalText ? { pausedGoal: pausedGoalText } : {}),
      ...(turn.assistantSpeech ? { assistantSpeech: turn.assistantSpeech } : {}),
      ...(turn.previousAssistantQuestion
        ? { previousAssistantQuestion: turn.previousAssistantQuestion }
        : {}),
      ...(turn.activePageTitle ? { activePageTitle: turn.activePageTitle } : {}),
      ...(turn.requirements ? { requirements: turn.requirements } : {}),
      ...(this.body?.navigationSession ? { navigationSession: this.body.navigationSession } : {}),
      ...(hasFreshVisual && visualContext ? { visualContext } : {}),
      ...(pageMemory ? { pageMemory } : {}),
      ...(learnedMemories ? { learnedMemories } : {}),
      ...(dialogs.length > 0 ? { recentDialogs: dialogs.slice(-6) } : {}),
    };
    const serialized = JSON.stringify(requestObj, null, 2);
    return `[BRAIN_REQUEST]\n${serialized}`;
  }

  private hasOpenHttpPage(): boolean {
    const session = this.body?.navigationSession;
    const currentUrl = session?.currentUrl ?? '';
    const currentTabId = session?.currentTabId ?? 0;
    return Boolean(
      currentUrl &&
        /^https?:\/\//i.test(currentUrl) &&
        typeof currentTabId === 'number' &&
        currentTabId > 0,
    );
  }

  private hasCapturableHttpPage(frame: FrameWindowFrameReady): boolean {
    const frameIsHttp = Boolean(
      frame.url &&
        /^https?:\/\//i.test(frame.url) &&
        typeof frame.tabId === 'number' &&
        frame.tabId > 0,
    );
    return this.hasOpenHttpPage() || frameIsHttp;
  }

  private isPendingResolutionOnOtherTab(frame: FrameWindowFrameReady): boolean {
    const currentTabId = this.body?.navigationSession?.currentTabId ?? 0;
    return Boolean(
      frame.isPendingResolution && currentTabId > 0 && frame.tabId > 0 && frame.tabId !== currentTabId,
    );
  }

  private shouldCaptureVisualForFrame(frame: FrameWindowFrameReady): boolean {
    const liveViewportMap = this.resolveFrameViewportMap(frame);
    const hasCapturablePage = this.hasCapturableHttpPage(frame);
    const isOtherTabPending = this.isPendingResolutionOnOtherTab(frame);
    return hasCapturablePage && !isOtherTabPending && !liveViewportMap;
  }

  private buildStartFrameValidationPatch(frame: FrameWindowFrameReady): Partial<BrainBody> {
    const shouldCapture = this.shouldCaptureVisualForFrame(frame);
    const { matchedGoal } = this.resolveMatchedGoal(frame);
    const isAssistedGoalHttpFrame = Boolean(
      matchedGoal &&
        frame.origin === 'assisted' &&
        frame.url &&
        /^https?:\/\//i.test(frame.url),
    );
    const effectiveTabId =
      frame.tabId > 0 ? frame.tabId : this.body?.navigationSession?.currentTabId;
    const assistedContextPatch = isAssistedGoalHttpFrame
      ? this.buildAssistedContextPatch(effectiveTabId, frame.url)
      : {};
    let patch: Partial<BrainBody>;
    if (shouldCapture) {
      const cleared = this.buildClearedPendingSlotsPatch();
      patch = {
        ...cleared,
        ...assistedContextPatch,
        activeVisualFrame: frame,
        queuedVisualFrame: null,
      };
    } else {
      const inferPatch = this.buildVisualValidationInferPatch(frame, undefined);
      patch = {
        ...inferPatch,
        ...assistedContextPatch,
      };
    }
    return patch;
  }

  private isRedundantPassiveFocusFrame(frame: FrameWindowFrameReady): boolean {
    const lastVisual = this.body?.lastVisualContext;
    const withinDedupe = Boolean(
      lastVisual &&
        lastVisual.url === frame.url &&
        Date.now() - lastVisual.timestamp < BRAIN_FOCUS_DEDUPE_MS,
    );
    return Boolean(
      frame.origin === 'user' &&
        frame.primaryEvent.eventType === 'focus' &&
        !this.body?.activeGoal &&
        withinDedupe,
    );
  }

  private buildFrameReadyPatch(frame: FrameWindowFrameReady): Partial<BrainBody> | null {
    const shouldDropPassive = this.shouldDropPassiveUserFrame(frame);
    const isLlmIdle = !this.body?.llmMode || this.body.llmMode === 'idle';
    const canCaptureNow =
      isLlmIdle &&
      !this.body?.activeVisualFrame &&
      !this.body?.activePrePlanCaptureCallId &&
      !this.body?.activeConfirmation;
    let patch: Partial<BrainBody> | null = null;
    if (!shouldDropPassive && canCaptureNow) {
      patch = this.buildStartFrameValidationPatch(frame);
    } else if (!shouldDropPassive) {
      const cleared = this.buildClearedPendingSlotsPatch();
      patch = {
        ...cleared,
        queuedVisualFrame: frame,
      };
    }
    return patch;
  }

  private resolveMatchingActiveGoal(frame: FrameWindowFrameReady): BrainActiveGoal | null {
    const goal = this.body?.activeGoal ?? null;
    const isMatch = Boolean(
      goal &&
        !this.body?.pausedGoal &&
        frame.origin === 'assisted' &&
        goal.actionHash === frame.actionHash,
    );
    return isMatch ? goal : null;
  }

  private resolveMatchingPendingGoal(frame: FrameWindowFrameReady): BrainActiveGoal | null {
    const now = Date.now();
    const pendingList = this.body?.pendingGoals ?? [];
    const match = frame.isPendingResolution
      ? pendingList.find((goal) => goal.actionHash === frame.actionHash && goal.expiresAt > now)
      : undefined;
    return match ?? null;
  }

  private resolveMatchedGoal(frame: FrameWindowFrameReady): {
    matchedGoal: BrainActiveGoal | null;
    isPendingGoal: boolean;
  } {
    const activeMatch = this.resolveMatchingActiveGoal(frame);
    const pendingMatch = !activeMatch ? this.resolveMatchingPendingGoal(frame) : null;
    return {
      matchedGoal: activeMatch ?? pendingMatch,
      isPendingGoal: Boolean(!activeMatch && pendingMatch),
    };
  }

  private resolveValidationToolsSummary(): string {
    const tools = Object.values(this.body?.toolsByName ?? {}).map((tool) => {
      const schema = tool.inputSchema as { properties?: Record<string, unknown> } | undefined;
      const propNames = Object.keys(schema?.properties ?? {});
      return { name: tool.name, args: propNames, description: tool.description };
    });
    return JSON.stringify(tools);
  }

  private resolveFrameNavRelation(
    frame: FrameWindowFrameReady,
  ): { isSameTab: boolean; sessionMovedAfterFrame: boolean } {
    const session = this.body?.navigationSession;
    const currentTabId = session?.currentTabId ?? null;
    const isSameTab = !currentTabId || !frame.tabId || currentTabId === frame.tabId;
    const sessionMovedAfterFrame = Boolean(
      session?.currentUrl &&
        frame.url &&
        session.currentUrl !== frame.url &&
        (session.updatedAt ?? 0) > frame.timestamp,
    );
    return { isSameTab, sessionMovedAfterFrame };
  }

  private isVisualFrameFresh(frame: FrameWindowFrameReady): boolean {
    const hasHttp = this.hasOpenHttpPage();
    let fresh = true;
    if (this.isPendingResolutionOnOtherTab(frame)) {
      fresh = true;
    } else if (hasHttp || frame.url) {
      const { isSameTab, sessionMovedAfterFrame } = this.resolveFrameNavRelation(frame);
      fresh = isSameTab && !sessionMovedAfterFrame;
    }
    return fresh;
  }

  private resolveStaleGoalFrameMode(
    matchedGoal: BrainActiveGoal,
  ): 'start_next_turn' | 'rebind_queued' | 'refresh_live' | 'fail' {
    const hasQueuedTurn = (this.body?.pendingTurnQueue?.length ?? 0) > 0;
    const isGoalAlive = Date.now() < matchedGoal.expiresAt;
    const queuedFrame = this.body?.queuedVisualFrame ?? null;
    const hasFreshQueued = Boolean(queuedFrame && this.isVisualFrameFresh(queuedFrame));
    let mode: 'start_next_turn' | 'rebind_queued' | 'refresh_live' | 'fail' = isGoalAlive
      ? 'refresh_live'
      : 'fail';
    if (isGoalAlive && hasFreshQueued) {
      mode = 'rebind_queued';
    }
    if (hasQueuedTurn) {
      mode = 'start_next_turn';
    }
    return mode;
  }

  private buildRebindOrRefreshFramePatch(
    matchedGoal: BrainActiveGoal,
    queuedFrame: FrameWindowFrameReady | null,
  ): Partial<BrainBody> {
    const now = Date.now();
    const refreshId = `refresh_${matchedGoal.actionHash}_${now}`;
    const targetFrame: FrameWindowFrameReady = queuedFrame
      ? {
          ...queuedFrame,
          actionHash: matchedGoal.actionHash,
          origin: 'assisted',
        }
      : this.buildSyntheticFocusFrame(matchedGoal.actionHash, refreshId, now, 'assisted');
    const startPatch = this.buildStartFrameValidationPatch(targetFrame);
    return {
      llmMode: 'idle',
      taskPhase: 'validating',
      ...startPatch,
    };
  }

  private resolveStaleGoalFramePatch(
    matchedGoal: BrainActiveGoal,
    failMessage: string,
    operation: string,
  ): Partial<BrainBody> {
    const mode = this.resolveStaleGoalFrameMode(matchedGoal);
    let patch: Partial<BrainBody>;
    switch (mode) {
      case 'start_next_turn': {
        const nextPatch = this.buildIdleOrNextWorkPatch(false);
        patch = {
          ...nextPatch,
          pendingFrameWindowCommand: {
            signal: FrameWindowSignalType.CANCEL,
            payload: { reason: 'superseded_by_turn' },
          },
        };
        break;
      }
      case 'rebind_queued': {
        const queuedFrame = this.body?.queuedVisualFrame ?? null;
        patch = this.buildRebindOrRefreshFramePatch(matchedGoal, queuedFrame);
        break;
      }
      case 'refresh_live':
        patch = this.buildRebindOrRefreshFramePatch(matchedGoal, null);
        break;
      case 'fail': {
        const nextPatch = this.buildIdleOrNextWorkPatch(false);
        const goalMeta = this.buildGoalFailureMeta(matchedGoal);
        patch = {
          ...nextPatch,
          pendingFailedResult: {
            requestId: matchedGoal.turnId,
            purpose: BRAIN_VISUAL_EVENT_PURPOSE,
            operation,
            message: failMessage,
            ...goalMeta,
            timestamp: Date.now(),
          },
        };
        break;
      }
    }
    return patch;
  }

  private resolveVisualValidationIntent(
    frame: FrameWindowFrameReady,
    matchedGoal: BrainActiveGoal | null,
  ): LlmIntent {
    const needsDeepReasoning = Boolean(
      (matchedGoal && matchedGoal.attempt >= 2) ||
        frame.frameId.startsWith('validate_') ||
        frame.frameId.startsWith('refresh_') ||
        frame.isPendingResolution ||
        (matchedGoal && frame.frameIndex >= frame.maxFrames),
    );
    return needsDeepReasoning ? LlmIntent.REASONING : LlmIntent.FAST;
  }

  private buildVisualValidationInferPatch(
    frame: FrameWindowFrameReady,
    imageDataUrl?: string,
  ): Partial<BrainBody> {
    const lang = this.body?.language || BRAIN_DEFAULT_LANGUAGE;
    const rulesText = JSON.stringify(BRAIN_VISUAL_EVENT_RULES, null, 2);
    const { matchedGoal } = this.resolveMatchedGoal(frame);
    const validationIntent = this.resolveVisualValidationIntent(frame, matchedGoal);
    const toolsBlock = matchedGoal
      ? `AuthorizedTOOLS: ${this.resolveValidationToolsSummary()}`
      : '';
    const systemInstruction = [`sessionLanguage: ${lang}`, rulesText, toolsBlock]
      .filter((part) => part.length > 0)
      .join('\n\n');
    const hasScreenshot = Boolean(imageDataUrl);
    const prompt = this.buildVisualEventPrompt(frame, matchedGoal, hasScreenshot);
    const cleared = this.buildClearedPendingSlotsPatch();
    return {
      ...cleared,
      activeVisualFrame: frame,
      queuedVisualFrame: null,
      llmMode: 'visual_event',
      pendingLlmCommand: {
        signal: LlmSignalType.INFER,
        payload: {
          prompt,
          intent: validationIntent,
          systemInstruction,
          language: lang,
          ...(imageDataUrl ? { imageDataUrl } : {}),
          responseConstraint: BRAIN_VISUAL_EVENT_JSON_SCHEMA,
          omitResponseConstraintInput: true,
          useFreshClone: true,
        },
      },
    };
  }

  private hasQueuedGoalValidationFrame(goal: BrainActiveGoal | null): boolean {
    const queuedFrame = this.body?.queuedVisualFrame ?? null;
    return Boolean(
      goal &&
        queuedFrame &&
        queuedFrame.origin === 'assisted' &&
        queuedFrame.actionHash === goal.actionHash &&
        !this.body?.pausedGoal,
    );
  }

  private buildVisualCapturedPatch(
    frame: FrameWindowFrameReady,
    captured: ToolDispatcherVisualCaptured,
  ): Partial<BrainBody> {
    const isFreshUrl = this.isVisualFrameFresh(frame);
    const isSuspended = Boolean(this.body?.isSuspended);
    const { matchedGoal, isPendingGoal } = this.resolveMatchedGoal(frame);
    let patch: Partial<BrainBody>;
    if (!isSuspended && !isFreshUrl && matchedGoal && !isPendingGoal) {
      patch = this.resolveStaleGoalFramePatch(
        matchedGoal,
        'Visual validation frame became stale before inference.',
        'visual_capture_stale',
      );
    } else if (isSuspended || !isFreshUrl) {
      patch = this.buildIdleOrNextWorkPatch(!matchedGoal || isPendingGoal);
    } else {
      patch = this.buildVisualValidationInferPatch(frame, captured.imageDataUrl);
    }
    return patch;
  }

  private buildBoundedStepOutcome(): {
    tool: string;
    summary: string;
    result: Record<string, unknown>;
  } | undefined {
    const step = this.body?.lastStepResult;
    let outcome:
      | { tool: string; summary: string; result: Record<string, unknown> }
      | undefined;
    if (step) {
      const { actionHash: _omittedHash, ...rawResult } = step.result ?? {};
      const serialized = JSON.stringify(rawResult);
      const boundedResult: Record<string, unknown> =
        serialized.length <= 800
          ? rawResult
          : { truncated: true, preview: serialized.slice(0, 800) };
      outcome = {
        tool: step.tool,
        summary: step.summary.slice(0, 320),
        result: boundedResult,
      };
    }
    return outcome;
  }

  private extractScrollProgress(
    raw: unknown,
  ): { scrollY: number; maxScrollY: number; atBottom: boolean } | undefined {
    const rec =
      typeof raw === 'object' && raw !== null && !Array.isArray(raw)
        ? (raw as Record<string, unknown>)
        : null;
    const hasNumbers = Boolean(
      rec &&
        typeof rec.scrollY === 'number' &&
        Number.isFinite(rec.scrollY) &&
        typeof rec.maxScrollY === 'number' &&
        Number.isFinite(rec.maxScrollY),
    );
    let progress: { scrollY: number; maxScrollY: number; atBottom: boolean } | undefined;
    if (rec && hasNumbers) {
      const scrollY = rec.scrollY as number;
      const maxScrollY = rec.maxScrollY as number;
      const atBottom =
        typeof rec.atBottom === 'boolean' ? rec.atBottom : scrollY >= maxScrollY;
      progress = { scrollY, maxScrollY, atBottom };
    }
    return progress;
  }

  private resolveFrameScrollProgress(
    frame: FrameWindowFrameReady,
  ): { scrollY: number; maxScrollY: number; atBottom: boolean } | undefined {
    const primaryRaw = frame.primaryEvent as { detail?: unknown };
    const fromDetail = this.extractScrollProgress(primaryRaw.detail);
    const fromStep = fromDetail
      ? undefined
      : this.extractScrollProgress(this.body?.lastStepResult?.result);
    return fromDetail ?? fromStep;
  }

  private resolvePromptActiveAim(
    matchedGoal: BrainActiveGoal | null,
  ): { description: string; context?: string } | undefined {
    const fallbackAim = this.body?.taskAim ?? null;
    let resolved: { description: string; context?: string } | undefined;
    if (matchedGoal) {
      resolved = {
        description: matchedGoal.goal,
        ...(matchedGoal.context ? { context: matchedGoal.context } : {}),
      };
    } else if (fallbackAim) {
      resolved = {
        description: fallbackAim.description,
        ...(fallbackAim.context ? { context: fallbackAim.context } : {}),
      };
    }
    return resolved;
  }

  private resolveFrameOutline(frame: FrameWindowFrameReady): PageOutline | undefined {
    const reversedEvents = [...frame.events].reverse();
    const match = reversedEvents.find((evt) => evt.outline !== undefined);
    const resolved = match?.outline ?? frame.primaryEvent.outline;
    return resolved;
  }

  private resolveFrameViewportMap(frame: FrameWindowFrameReady): PageViewportMap | undefined {
    const sourceEvents = frame.events.length > 0 ? frame.events : [frame.primaryEvent];
    let latest: PageViewportMap | undefined;
    for (const evt of sourceEvents) {
      const isMutatingWithoutMap =
        !evt.viewportMap &&
        (evt.eventType === 'click' || evt.eventType === 'drop' || evt.eventType === 'scroll');
      if (evt.viewportMap) {
        latest = evt.viewportMap;
      } else if (isMutatingWithoutMap) {
        latest = undefined;
      }
    }
    return latest;
  }

  private shouldClearStoredViewportMap(frame: FrameWindowFrameReady): boolean {
    const isSyntheticRevalidation =
      frame.frameId.startsWith('validate_') || frame.frameId.startsWith('refresh_');
    const sourceEvents = frame.events.length > 0 ? frame.events : [frame.primaryEvent];
    const hasMutatingEvent = sourceEvents.some(
      (evt) => evt.eventType === 'click' || evt.eventType === 'drop' || evt.eventType === 'scroll',
    );
    return isSyntheticRevalidation || hasMutatingEvent;
  }

  private buildVisualEventPrompt(
    frame: FrameWindowFrameReady,
    matchedGoal: BrainActiveGoal | null,
    hasScreenshot: boolean,
  ): string {
    const now = Date.now();
    const currentDateTime = this.formatLocalIsoDateTime(now);
    const eventTypes = frame.events.map((evt) => evt.eventType);
    const lastStepResult = this.buildBoundedStepOutcome();
    const activeAim = this.resolvePromptActiveAim(matchedGoal);
    const currentStepAim = matchedGoal?.stepAim?.trim();
    const scrollProgress = this.resolveFrameScrollProgress(frame);
    const liveOutline = this.resolveFrameOutline(frame);
    const liveViewportMap = this.resolveFrameViewportMap(frame);
    const pageMemory = this.buildPageMemoryPromptSnapshot(
      frame.url,
      liveOutline,
      liveViewportMap,
      false,
    );
    const rawLearned = this.body?.learnedMemories?.trim() ?? '';
    const learnedMemories =
      rawLearned.length > 0 ? rawLearned.slice(0, BRAIN_MAX_VISUAL_LEARNED_MEMORIES_CHARS) : '';
    const goalPayload = matchedGoal
      ? {
          goal: matchedGoal.goal,
          attempt: matchedGoal.attempt,
          maxAttempts: matchedGoal.maxAttempts,
          lastActionsSummary: matchedGoal.lastActionsSummary,
          ...(matchedGoal.visualFindings?.length
            ? { previousFindings: matchedGoal.visualFindings }
            : {}),
        }
      : undefined;
    const framePayload = {
      dateNow: now,
      currentDateTime,
      hasScreenshot,
      ...(activeAim ? { activeAim } : {}),
      ...(currentStepAim ? { currentStepAim } : {}),
      ...(goalPayload ? { activeGoal: goalPayload } : {}),
      ...(scrollProgress ? { scrollProgress } : {}),
      ...(pageMemory ? { pageMemory } : {}),
      ...(learnedMemories ? { learnedMemories } : {}),
      ...(lastStepResult ? { lastStepResult } : {}),
      eventType: frame.primaryEvent.eventType,
      origin: frame.origin,
      frame: `${frame.frameIndex}/${frame.maxFrames}`,
      url: frame.url,
      title: frame.title,
      viewport: frame.viewport,
      target: frame.primaryEvent.target,
      eventCount: frame.events.length,
      eventTypes,
    };
    const serialized = JSON.stringify(framePayload, null, 2);
    return `[PAGE_EVENT_FRAME]\n${serialized}`;
  }

  private resolveLlmResponsePatch(text: string): Partial<BrainBody> | null {
    const activeTurn = this.body?.activeTurn;
    const activeFrame = this.body?.activeVisualFrame;
    const mode = this.body?.llmMode;
    let patch: Partial<BrainBody> | null = null;
    if (mode === 'visual_event' && activeFrame) {
      patch = this.buildVisualEventParsedPatch(activeFrame, text);
    }
    const isPlanMode =
      mode === 'turn_plan' ||
      (this.body?.taskPhase === 'planning' && !this.body?.activePrePlanCaptureCallId);
    if (!patch && isPlanMode && activeTurn) {
      patch = this.buildPlanParsedPatch(activeTurn, text);
    }
    return patch;
  }

  private buildVisualContextCache(
    frame: FrameWindowFrameReady,
    rawText: string,
  ): {
    validated: ReturnType<typeof brainVisualEventResponseSchema.safeParse>;
    cache: BrainVisualContext | null;
  } {
    const trimmed = rawText.trim();
    const parsedJson = this.tryParseJson(trimmed);
    const validated = brainVisualEventResponseSchema.safeParse(parsedJson);
    const isFreshUrl = this.isVisualFrameFresh(frame);
    let cache: BrainVisualContext | null = null;
    if (isFreshUrl && validated.success && validated.data.visualContext.trim().length > 0) {
      cache = {
        url: frame.url,
        title: frame.title,
        targetDescription: validated.data.targetDescription.trim(),
        visualContext: validated.data.visualContext.trim(),
        elements: validated.data.elements,
        timestamp: Date.now(),
      };
    }
    return { validated, cache };
  }

  private truncateOnWordBoundary(text: string, maxChars: number): string {
    let result = text;
    if (text.length > maxChars) {
      const lastSpace = text.lastIndexOf(' ', maxChars);
      const minWordThreshold = Math.floor(maxChars * 0.6);
      const cutAt = lastSpace > minWordThreshold ? lastSpace : maxChars;
      result = text.slice(0, cutAt).trim();
    }
    return result;
  }

  private boundTraceText(value?: string): string | undefined {
    let result: string | undefined;
    const trimmed = value?.trim();
    if (trimmed && trimmed.length > 0) {
      result = this.truncateOnWordBoundary(trimmed, BRAIN_MAX_TRACE_SUMMARY_CHARS);
    }
    return result;
  }

  private resolveSafeTraceHostname(rawUrl?: string | null): string | undefined {
    let hostname: string | undefined;
    if (rawUrl && /^https?:\/\//i.test(rawUrl)) {
      try {
        const parsed = new URL(rawUrl);
        hostname = this.boundTraceText(parsed.hostname);
      } catch {
        hostname = undefined;
      }
    }
    return hostname;
  }

  private resolveCanonicalPageUrl(rawUrl?: string): string {
    let canonical = '';
    const trimmed = rawUrl?.trim() ?? '';
    if (trimmed && /^https?:\/\//i.test(trimmed)) {
      try {
        const parsed = new URL(trimmed);
        const rawPath = parsed.pathname || '/';
        const trimmedPath = rawPath.replace(/\/+$/, '');
        const normalizedPath = trimmedPath.length > 0 ? trimmedPath : '/';
        const protocol = parsed.protocol.toLowerCase();
        const host = parsed.host.toLowerCase();
        canonical = `${protocol}//${host}${normalizedPath}`;
      } catch {
        canonical = '';
      }
    }
    return canonical;
  }

  private isTrackingQueryParam(key: string): boolean {
    const lower = key.trim().toLowerCase();
    return (
      lower.startsWith('utm_') ||
      lower === 'fbclid' ||
      lower === 'gclid' ||
      lower === 'ref'
    );
  }

  private resolvePageMemoryKey(rawUrl?: string): string {
    let memoryKey = '';
    const trimmed = rawUrl?.trim() ?? '';
    if (trimmed && /^https?:\/\//i.test(trimmed)) {
      try {
        const parsed = new URL(trimmed);
        const rawPath = parsed.pathname || '/';
        const trimmedPath = rawPath.replace(/\/+$/, '');
        const normalizedPath = trimmedPath.length > 0 ? trimmedPath : '/';
        const protocol = parsed.protocol.toLowerCase();
        const host = parsed.host.toLowerCase();
        const base = `${protocol}//${host}${normalizedPath}`;
        const queryEntries = [...parsed.searchParams.entries()];
        const keptEntries = queryEntries
          .filter(([key]) => !this.isTrackingQueryParam(key))
          .sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));
        const sortedParams = new URLSearchParams();
        for (const [key, value] of keptEntries) {
          sortedParams.append(key, value);
        }
        const query = sortedParams.toString();
        memoryKey = query.length > 0 ? `${base}?${query}` : base;
      } catch {
        memoryKey = '';
      }
    }
    return memoryKey;
  }

  private mergeUniqueStrings(
    existing: string[],
    incoming: string[],
    maxItems: number,
  ): string[] {
    const result: string[] = [];
    const seen = new Set<string>();
    const combined = [...existing, ...incoming];
    for (const raw of combined) {
      const trimmed = raw.trim();
      const key = trimmed.toLowerCase();
      if (trimmed.length > 0 && !seen.has(key) && result.length < maxItems) {
        seen.add(key);
        result.push(trimmed);
      }
    }
    return result;
  }

  private mergeViewportObservationBand(
    bands: BrainPageMemoryBand[],
    scrollY: number,
    summary: string,
    timestamp: number,
  ): BrainPageMemoryBand[] {
    const trimmed = summary.trim();
    const boundedSummary = this.truncateOnWordBoundary(trimmed, BRAIN_MAX_PAGE_MEMORY_BAND_CHARS);
    let result = [...bands];
    if (boundedSummary.length > 0) {
      const safeScrollY = Math.max(0, scrollY);
      const bucketIndex = Math.floor(safeScrollY / BRAIN_PAGE_MEMORY_BAND_PX);
      const bucketScrollY = bucketIndex * BRAIN_PAGE_MEMORY_BAND_PX;
      const remaining = bands.filter((band) => band.scrollY !== bucketScrollY);
      const combined = [
        ...remaining,
        { scrollY: bucketScrollY, summary: boundedSummary, timestamp },
      ];
      result = combined
        .sort((a, b) => b.timestamp - a.timestamp)
        .slice(0, BRAIN_MAX_PAGE_MEMORY_BANDS)
        .sort((a, b) => a.scrollY - b.scrollY);
    }
    return result;
  }

  private buildUpdatedPageMemoryMap(
    frame: FrameWindowFrameReady,
    parsedVisual: BrainVisualEventResponse | null,
    scrollProgress?: { scrollY: number; maxScrollY: number; atBottom: boolean },
    visitContext?: string,
  ): Record<string, BrainPageMemoryEntry> {
    const currentMap = this.body?.pageMemoryByUrl ?? {};
    const memoryKey = this.resolvePageMemoryKey(frame.url);
    const isFresh = this.isVisualFrameFresh(frame);
    let result: Record<string, BrainPageMemoryEntry> = { ...currentMap };
    if (parsedVisual && memoryKey && isFresh) {
      const now = Date.now();
      const existing = currentMap[memoryKey];
      const scrollY = scrollProgress?.scrollY ?? frame.viewport?.scrollY ?? 0;
      const hostname = this.resolveSafeTraceHostname(frame.url) ?? memoryKey;
      const cleanTitle = frame.title?.trim() || existing?.title;
      const existingBands = existing?.viewportObservations ?? [];
      const nextBands = this.mergeViewportObservationBand(
        existingBands,
        scrollY,
        parsedVisual.visualContext,
        now,
      );
      const rawControls = parsedVisual.observedControls ?? [];
      const fallbackElementTexts = parsedVisual.elements
        .map((el) => el.text?.trim() ?? '')
        .filter((text) => text.length > 0);
      const incomingControls = rawControls.length > 0 ? rawControls : fallbackElementTexts;
      const existingControls = existing?.observedControls ?? [];
      const nextControls = this.mergeUniqueStrings(
        existingControls,
        incomingControls,
        BRAIN_MAX_PAGE_MEMORY_CONTROLS,
      );
      const incomingAbsent = parsedVisual.verifiedAbsent ?? [];
      const existingAbsent = existing?.verifiedAbsent ?? [];
      const nextAbsent = this.mergeUniqueStrings(
        existingAbsent,
        incomingAbsent,
        BRAIN_MAX_PAGE_MEMORY_ABSENT,
      );
      const incomingFilters = parsedVisual.appliedFilters ?? [];
      const existingFilters = existing?.appliedFilters ?? [];
      const nextFilters = this.mergeUniqueStrings(
        existingFilters,
        incomingFilters,
        BRAIN_MAX_PAGE_MEMORY_FILTERS,
      );
      const nextVisitContext = this.boundTraceText(visitContext) ?? existing?.visitContext;
      const nextFingerprint = existing?.lastKnowledgeFingerprint;
      const liveOutline = this.resolveFrameOutline(frame);
      const nextOutline = liveOutline ?? existing?.outline;
      const liveViewportMap = this.resolveFrameViewportMap(frame);
      const shouldClearMap = !liveViewportMap && this.shouldClearStoredViewportMap(frame);
      const nextViewportMap = liveViewportMap ?? (shouldClearMap ? undefined : existing?.viewportMap);
      const nextEntry: BrainPageMemoryEntry = {
        url: frame.url,
        hostname,
        ...(cleanTitle ? { title: cleanTitle } : {}),
        viewportObservations: nextBands,
        observedControls: nextControls,
        verifiedAbsent: nextAbsent,
        ...(nextFilters.length > 0 ? { appliedFilters: nextFilters } : {}),
        ...(nextVisitContext ? { visitContext: nextVisitContext } : {}),
        ...(nextFingerprint ? { lastKnowledgeFingerprint: nextFingerprint } : {}),
        ...(nextOutline ? { outline: nextOutline } : {}),
        ...(nextViewportMap ? { viewportMap: nextViewportMap } : {}),
        reachedTop: Boolean(existing?.reachedTop || scrollY <= 40),
        reachedBottom: Boolean(existing?.reachedBottom || scrollProgress?.atBottom),
        updatedAt: now,
      };
      const mergedMap = { ...currentMap, [memoryKey]: nextEntry };
      const entries = Object.entries(mergedMap);
      const sortedEntries =
        entries.length > BRAIN_MAX_PAGE_MEMORY_URLS
          ? entries
              .sort(([, a], [, b]) => b.updatedAt - a.updatedAt)
              .slice(0, BRAIN_MAX_PAGE_MEMORY_URLS)
          : entries;
      result =
        entries.length > BRAIN_MAX_PAGE_MEMORY_URLS
          ? Object.fromEntries(sortedEntries)
          : mergedMap;
    }
    return result;
  }

  private buildPageMemoryPromptSnapshot(
    rawUrl?: string,
    liveOutline?: PageOutline,
    liveViewportMap?: PageViewportMap,
    allowStoredViewportMap: boolean = true,
  ):
    | {
        url: string;
        reachedTop: boolean;
        reachedBottom: boolean;
        observedControls: string[];
        verifiedAbsent: string[];
        viewportObservations: Array<{ scrollY: number; summary: string }>;
        outline?: PageOutline;
        viewportMap?: PageViewportMap;
      }
    | undefined {
    const memoryKey = this.resolvePageMemoryKey(rawUrl);
    const entry = memoryKey ? this.body?.pageMemoryByUrl?.[memoryKey] : undefined;
    let snapshot:
      | {
          url: string;
          reachedTop: boolean;
          reachedBottom: boolean;
          observedControls: string[];
          verifiedAbsent: string[];
          viewportObservations: Array<{ scrollY: number; summary: string }>;
          outline?: PageOutline;
          viewportMap?: PageViewportMap;
        }
      | undefined;
    if (entry) {
      const compactBands = entry.viewportObservations.map((band) => ({
        scrollY: band.scrollY,
        summary: band.summary,
      }));
      const effectiveOutline = liveOutline ?? entry.outline;
      const storedViewportMap = allowStoredViewportMap ? entry.viewportMap : undefined;
      const effectiveViewportMap = liveViewportMap ?? storedViewportMap;
      snapshot = {
        url: entry.url,
        reachedTop: entry.reachedTop,
        reachedBottom: entry.reachedBottom,
        observedControls: entry.observedControls,
        verifiedAbsent: entry.verifiedAbsent,
        viewportObservations: compactBands,
        ...(effectiveOutline ? { outline: effectiveOutline } : {}),
        ...(effectiveViewportMap ? { viewportMap: effectiveViewportMap } : {}),
      };
    } else if ((liveOutline || liveViewportMap) && rawUrl) {
      snapshot = {
        url: rawUrl,
        reachedTop: false,
        reachedBottom: false,
        observedControls: [],
        verifiedAbsent: [],
        viewportObservations: [],
        ...(liveOutline ? { outline: liveOutline } : {}),
        ...(liveViewportMap ? { viewportMap: liveViewportMap } : {}),
      };
    }
    return snapshot;
  }

  private buildPageKnowledgeEvent(entry?: BrainPageMemoryEntry): BrainPageKnowledgeEvent | null {
    const isHttpUrl = Boolean(entry && /^https?:\/\//i.test(entry.url));
    const hasAppliedFilters = (entry?.appliedFilters?.length ?? 0) > 0;
    const hasSignal = Boolean(
      isHttpUrl &&
        entry &&
        entry.viewportObservations.length >= 1 &&
        (hasAppliedFilters ||
          entry.observedControls.length > 0 ||
          entry.verifiedAbsent.length > 0 ||
          entry.viewportObservations.length >= 2),
    );
    let event: BrainPageKnowledgeEvent | null = null;
    if (hasSignal && entry) {
      const canonicalUrl = this.resolveCanonicalPageUrl(entry.url) || entry.url;
      const memoryKey = this.resolvePageMemoryKey(entry.url) || canonicalUrl;
      const trimmedTitle = entry.title?.trim() ?? '';
      const titleText = trimmedTitle.length > 0 ? `title: ${trimmedTitle}` : '';
      const trimmedVisit = entry.visitContext?.trim() ?? '';
      const visitText = trimmedVisit.length > 0 ? `visit: ${trimmedVisit}` : '';
      const filters = entry.appliedFilters ?? [];
      const filtersText =
        filters.length > 0 ? `filters: ${filters.slice(0, 8).join(', ')}` : '';
      const controlsText =
        entry.observedControls.length > 0
          ? `controls: ${entry.observedControls.slice(0, 8).join(', ')}`
          : '';
      const absentText =
        entry.verifiedAbsent.length > 0
          ? `absent: ${entry.verifiedAbsent.slice(0, 6).join(', ')}`
          : '';
      const bandHighlights = entry.viewportObservations
        .slice(-3)
        .map((band) => `@y=${band.scrollY}: ${band.summary}`)
        .join(' | ');
      const parts = [
        `url: ${memoryKey}`,
        titleText,
        visitText,
        filtersText,
        controlsText,
        absentText,
        bandHighlights,
      ].filter((part) => part.length > 0);
      const rawSummary = parts.join('; ');
      const boundedSummary = this.truncateOnWordBoundary(
        rawSummary,
        BRAIN_MAX_PAGE_KNOWLEDGE_SUMMARY_CHARS,
      );
      const summary = boundedSummary.length > 0 ? boundedSummary : `url: ${memoryKey}`;
      event = {
        url: entry.url,
        canonicalUrl,
        memoryKey,
        hostname: entry.hostname,
        ...(entry.title ? { title: entry.title } : {}),
        ...(trimmedVisit.length > 0 ? { visitContext: trimmedVisit } : {}),
        ...(filters.length > 0 ? { appliedFilters: filters } : {}),
        summary,
        observedControls: entry.observedControls,
        verifiedAbsent: entry.verifiedAbsent,
        reachedTop: entry.reachedTop,
        reachedBottom: entry.reachedBottom,
        timestamp: Date.now(),
      };
    }
    return event;
  }

  private resolvePageKnowledgeDispatch(
    memoryMap: Record<string, BrainPageMemoryEntry>,
    url: string,
    shouldEmit: boolean,
  ): {
    event: BrainPageKnowledgeEvent | null;
    pageMemoryByUrl?: Record<string, BrainPageMemoryEntry>;
  } {
    const memoryKey = this.resolvePageMemoryKey(url);
    const entry = memoryKey ? memoryMap[memoryKey] : undefined;
    const candidate = shouldEmit ? this.buildPageKnowledgeEvent(entry) : null;
    const filtersKey = (entry?.appliedFilters ?? []).join(',');
    const fingerprint = `${memoryKey}|${entry?.visitContext ?? ''}|${filtersKey}|${entry?.observedControls.length ?? 0}|${entry?.verifiedAbsent.length ?? 0}|${entry?.viewportObservations.length ?? 0}`;
    const isNewKnowledge = Boolean(
      candidate && entry && memoryKey && fingerprint !== entry.lastKnowledgeFingerprint,
    );
    let dispatch: {
      event: BrainPageKnowledgeEvent | null;
      pageMemoryByUrl?: Record<string, BrainPageMemoryEntry>;
    } = { event: null };
    if (isNewKnowledge && candidate && entry && memoryKey) {
      const updatedEntry: BrainPageMemoryEntry = {
        ...entry,
        lastKnowledgeFingerprint: fingerprint,
      };
      dispatch = {
        event: candidate,
        pageMemoryByUrl: { ...memoryMap, [memoryKey]: updatedEntry },
      };
    }
    return dispatch;
  }

  private formatActionsTraceSummary(actions: BrainAction[]): string {
    return actions
      .map((action) => {
        const { actionHash: _omittedHash, ...publicArgs } = action.args;
        const serializedArgs = JSON.stringify(publicArgs);
        return `${action.tool}(${serializedArgs})`;
      })
      .join(', ')
      .slice(0, BRAIN_MAX_TRACE_SUMMARY_CHARS);
  }

  private formatStepTraceSummary(payload: TaskPlannerCompleted): string {
    const lastStep = payload.results[payload.results.length - 1];
    const fallbackTool = this.body?.lastStepResult?.tool ?? 'step';
    const tool = lastStep?.action ?? fallbackTool;
    const ok = lastStep ? lastStep.ok : payload.status !== 'failed';
    const rawSummary = (lastStep?.summary ?? this.body?.lastStepResult?.summary ?? '').trim();
    const statusLabel = ok ? 'ok' : 'failed';
    const detail = rawSummary.length > 0 ? `: ${rawSummary}` : '';
    return `${tool} (${statusLabel})${detail}`;
  }

  private buildGoalFailureMeta(goal?: BrainActiveGoal | null): Partial<BrainFailedResult> {
    let meta: Partial<BrainFailedResult> = {};
    if (goal) {
      meta = {
        rootActionHash: goal.rootActionHash,
        aim: goal.goal,
        attempts: goal.attempt,
        maxAttempts: goal.maxAttempts,
      };
    }
    return meta;
  }

  private buildTurnFailureMeta(turn: BrainTurnPayload): Partial<BrainFailedResult> {
    const rootActionHash = turn.actionHash ?? this.body?.activeActionHash ?? undefined;
    const aim = turn.aim?.description ?? this.body?.taskAim?.description ?? undefined;
    const maxAttempts =
      turn.limits?.maxAttempts ?? this.body?.taskLimits?.maxAttempts ?? BRAIN_MAX_GOAL_ATTEMPTS;
    const hasContext = Boolean(rootActionHash || aim);
    return {
      ...(rootActionHash ? { rootActionHash } : {}),
      ...(aim ? { aim } : {}),
      ...(hasContext ? { attempts: 1, maxAttempts } : {}),
    };
  }

  private buildAimTraceEvent(params: {
    goal: BrainActiveGoal;
    stepAim?: string;
    stage: BrainAimTraceEvent['stage'];
    actionsSummary?: string;
    stepSummary?: string;
    goalStatus?: string;
    visualSummary?: string;
    nextActionsSummary?: string;
    reset?: boolean;
    url?: string | null;
    timestamp?: number;
  }): BrainAimTraceEvent {
    const boundedAim = this.boundTraceText(params.goal.goal);
    const aim = boundedAim ?? params.goal.goal.slice(0, BRAIN_MAX_TRACE_SUMMARY_CHARS);
    const stepAim = this.boundTraceText(params.stepAim ?? params.goal.stepAim);
    const targetUrl = params.url ?? this.body?.navigationSession?.currentUrl;
    const hostname = this.resolveSafeTraceHostname(targetUrl);
    const actionsSummary = this.boundTraceText(params.actionsSummary);
    const stepSummary = this.boundTraceText(params.stepSummary);
    const goalStatus = this.boundTraceText(params.goalStatus);
    const visualSummary = this.boundTraceText(params.visualSummary);
    const nextActionsSummary = this.boundTraceText(params.nextActionsSummary);
    return {
      rootActionHash: params.goal.rootActionHash,
      actionHash: params.goal.actionHash,
      aim,
      ...(stepAim ? { stepAim } : {}),
      stage: params.stage,
      attempt: params.goal.attempt,
      maxAttempts: params.goal.maxAttempts,
      ...(hostname ? { hostname } : {}),
      ...(actionsSummary ? { actionsSummary } : {}),
      ...(stepSummary ? { stepSummary } : {}),
      ...(goalStatus ? { goalStatus } : {}),
      ...(visualSummary ? { visualSummary } : {}),
      ...(nextActionsSummary ? { nextActionsSummary } : {}),
      ...(params.reset !== undefined ? { reset: params.reset } : {}),
      timestamp: params.timestamp ?? Date.now(),
    };
  }

  private appendGoalVisualFinding(
    existing: string[] | undefined,
    visualContext: string,
  ): string[] {
    const cleaned = visualContext.trim();
    const bounded = this.truncateOnWordBoundary(cleaned, BRAIN_MAX_GOAL_FINDING_CHARS);
    const prior = [...(existing ?? [])];
    const isDuplicate = bounded.length === 0 || prior.includes(bounded);
    const updated = isDuplicate ? prior : [...prior, bounded];
    return updated.slice(-BRAIN_MAX_GOAL_ATTEMPTS);
  }

  private buildCombinedVisualSummary(
    matchedGoal: BrainActiveGoal | null,
    visualContext: string,
  ): string {
    const priorFindings = matchedGoal?.visualFindings ?? [];
    const uniquePrior = priorFindings.filter(
      (finding) => finding.trim().length > 0 && !visualContext.includes(finding),
    );
    const joined =
      uniquePrior.length > 0
        ? `${uniquePrior.join(' | ')} | ${visualContext}`
        : visualContext;
    return this.truncateOnWordBoundary(joined, BRAIN_MAX_COMBINED_VISUAL_SUMMARY_CHARS);
  }

  private buildActionProgressResult(params: {
    goal: BrainActiveGoal;
    observedSummary: string;
    nextStepAim?: string;
    timestamp?: number;
  }): BrainActionProgressResult | null {
    const trimmedSummary = params.observedSummary.trim();
    const cleanObserved = this.truncateOnWordBoundary(
      trimmedSummary,
      BRAIN_MAX_PROGRESS_SUMMARY_CHARS,
    );
    const cleanStepAim = params.goal.stepAim?.trim();
    const cleanNextStepAim = params.nextStepAim?.trim();
    let result: BrainActionProgressResult | null = null;
    if (cleanObserved.length > 0) {
      result = {
        turnId: params.goal.turnId,
        rootActionHash: params.goal.rootActionHash,
        actionHash: params.goal.actionHash,
        aim: params.goal.goal,
        ...(cleanStepAim ? { stepAim: cleanStepAim } : {}),
        observedSummary: cleanObserved,
        ...(cleanNextStepAim ? { nextStepAim: cleanNextStepAim } : {}),
        attempt: params.goal.attempt,
        maxAttempts: params.goal.maxAttempts,
        timestamp: params.timestamp ?? Date.now(),
      };
    }
    return result;
  }

  private resolveNextStepAim(
    rawNext: Array<{ tool: string; aim?: string }>,
    authorizedNext: BrainAction[],
  ): string | undefined {
    const firstAuthorized = authorizedNext[0];
    const matchedRaw = firstAuthorized
      ? rawNext.find((item) => item.tool.trim() === firstAuthorized.tool)
      : undefined;
    const rawAim = matchedRaw?.aim?.trim();
    const fallbackTool = firstAuthorized?.tool?.trim();
    return rawAim && rawAim.length > 0 ? rawAim : fallbackTool;
  }

  private buildGoalRetryPatch(
    goal: BrainActiveGoal,
    actions: BrainAction[],
    visualCache: BrainVisualContext,
    frameUrl?: string,
    nextStepAim?: string,
  ): Partial<BrainBody> {
    const nextAttempt = goal.attempt + 1;
    const nextActionHash = `${goal.rootActionHash}:try_${nextAttempt}`;
    const nextTurnId = `${goal.turnId}_try_${nextAttempt}`;
    const nextFindings = this.appendGoalVisualFinding(
      goal.visualFindings,
      visualCache.visualContext,
    );
    const nextTurn: BrainTurnPayload = {
      turnId: nextTurnId,
      language: goal.language,
      userMessage: goal.goal,
      actionHash: nextActionHash,
      actionHashExpiresAt: goal.expiresAt,
      timestamp: Date.now(),
    };
    const commitPatch = this.buildExecutionCommitPatch({
      turnId: nextTurnId,
      goalText: goal.goal,
      ...(goal.context ? { goalContext: goal.context } : {}),
      ...(nextStepAim ? { stepAim: nextStepAim } : {}),
      language: goal.language,
      actionHash: nextActionHash,
      rootActionHash: goal.rootActionHash,
      expiresAt: goal.expiresAt,
      attempt: nextAttempt,
      maxAttempts: goal.maxAttempts,
      ...(nextFindings.length > 0 ? { visualFindings: nextFindings } : {}),
      actions,
    });
    const nextActionsSummary = this.formatActionsTraceSummary(actions);
    const aimTraceEvent = this.buildAimTraceEvent({
      goal,
      ...(goal.stepAim ? { stepAim: goal.stepAim } : {}),
      stage: 'frame_evaluated',
      goalStatus: 'in_progress',
      visualSummary: visualCache.visualContext,
      nextActionsSummary,
      actionsSummary: commitPatch.activeGoal?.lastActionsSummary,
      url: frameUrl,
    });
    const progressResult = this.buildActionProgressResult({
      goal,
      observedSummary: visualCache.visualContext,
      ...(nextStepAim ? { nextStepAim } : {}),
    });
    return {
      ...commitPatch,
      activeTurn: nextTurn,
      lastVisualContext: visualCache,
      pendingAimTraceEvent: aimTraceEvent,
      ...(progressResult ? { pendingActionProgressResult: progressResult } : {}),
    };
  }

  private resolveCompletedGoalPatch(
    matchedGoal: BrainActiveGoal | null,
    goalStatus: string,
  ): Record<string, unknown> {
    const passiveAim = this.body?.taskAim ?? null;
    let patch: Record<string, unknown> = {};
    if (matchedGoal) {
      patch = {
        goal: matchedGoal.goal,
        goalStatus,
        attempt: matchedGoal.attempt,
        attempts: matchedGoal.attempt,
        maxAttempts: matchedGoal.maxAttempts,
        rootActionHash: matchedGoal.rootActionHash,
      };
    } else if (passiveAim) {
      patch = { goal: passiveAim.description, goalStatus };
    }
    return patch;
  }

  private prunePendingGoalsList(goals: BrainActiveGoal[], excludeHash?: string): BrainActiveGoal[] {
    const now = Date.now();
    return goals.filter((goal) => goal.expiresAt > now && goal.actionHash !== excludeHash);
  }

  private buildUpdatedGoalFindings(
    goal: BrainActiveGoal,
    visualCache: BrainVisualContext | null,
  ): BrainActiveGoal {
    const nextFindings = visualCache?.visualContext
      ? this.appendGoalVisualFinding(goal.visualFindings, visualCache.visualContext)
      : goal.visualFindings;
    return {
      ...goal,
      ...(nextFindings?.length ? { visualFindings: nextFindings } : {}),
    };
  }

  private buildAwaitWindow2Patch(
    matchedGoal: BrainActiveGoal,
    visualCache: BrainVisualContext | null,
  ): Partial<BrainBody> {
    const updatedGoal = this.buildUpdatedGoalFindings(matchedGoal, visualCache);
    const hasQueued = this.hasQueuedGoalValidationFrame(updatedGoal);
    const cleared = this.buildClearedPendingSlotsPatch();
    const observedText = visualCache?.visualContext ?? '';
    const progressResult = observedText
      ? this.buildActionProgressResult({
          goal: matchedGoal,
          observedSummary: observedText,
        })
      : null;
    const waitPatch: Partial<BrainBody> = {
      ...cleared,
      llmMode: 'idle',
      taskPhase: 'validating',
      activeGoal: { ...updatedGoal, awaitingValidation: true },
      activeVisualFrame: null,
      ...(visualCache ? { lastVisualContext: visualCache } : {}),
      ...(progressResult ? { pendingActionProgressResult: progressResult } : {}),
    };
    let patch: Partial<BrainBody> = waitPatch;
    if (hasQueued && this.body?.queuedVisualFrame) {
      const drainPatch = this.buildStartFrameValidationPatch(this.body.queuedVisualFrame);
      patch = {
        ...waitPatch,
        ...drainPatch,
        ...(progressResult ? { pendingActionProgressResult: progressResult } : {}),
      };
    }
    return patch;
  }

  private buildMoveGoalToPendingPatch(
    matchedGoal: BrainActiveGoal,
    visualCache: BrainVisualContext | null,
    reason: string,
    frameUrl?: string,
    pageMemoryByUrl?: Record<string, BrainPageMemoryEntry>,
  ): Partial<BrainBody> {
    const now = Date.now();
    const pendingEntry: BrainActiveGoal = {
      ...this.buildUpdatedGoalFindings(matchedGoal, visualCache),
      expiresAt: now + BRAIN_PENDING_GOAL_TTL_MS,
      awaitingValidation: false,
    };
    const prior = this.prunePendingGoalsList(
      this.body?.pendingGoals ?? [],
      pendingEntry.actionHash,
    );
    const nextPendingGoals = [...prior, pendingEntry].slice(-BRAIN_MAX_PENDING_GOALS);
    const tabId =
      typeof this.body?.navigationSession?.currentTabId === 'number' &&
      this.body.navigationSession.currentTabId > 0
        ? this.body.navigationSession.currentTabId
        : undefined;
    const nextPatch = this.buildIdleOrNextWorkPatch(false);
    const aimTraceEvent = this.buildAimTraceEvent({
      goal: pendingEntry,
      stage: 'pending',
      ...(visualCache ? { goalStatus: 'in_progress', visualSummary: visualCache.visualContext } : {}),
      stepSummary: reason,
      url: frameUrl,
      timestamp: now,
    });
    const targetUrl = frameUrl ?? this.body?.navigationSession?.currentUrl ?? '';
    const memoryMap = pageMemoryByUrl ?? this.body?.pageMemoryByUrl ?? {};
    const knowledgeDispatch = this.resolvePageKnowledgeDispatch(memoryMap, targetUrl, true);
    const pageKnowledgeEvent = knowledgeDispatch.event;
    return {
      ...nextPatch,
      ...(knowledgeDispatch.pageMemoryByUrl
        ? { pageMemoryByUrl: knowledgeDispatch.pageMemoryByUrl }
        : {}),
      pendingGoals: nextPendingGoals,
      ...(visualCache ? { lastVisualContext: visualCache } : {}),
      pendingAimTraceEvent: aimTraceEvent,
      ...(pageKnowledgeEvent ? { pendingPageKnowledgeEvent: pageKnowledgeEvent } : {}),
      pendingFrameWindowCommand: {
        signal: FrameWindowSignalType.MARK_PENDING,
        payload: {
          actionHash: pendingEntry.actionHash,
          aim: pendingEntry.goal,
          origin: 'assisted',
          ttlMs: BRAIN_PENDING_GOAL_TTL_MS,
          timestamp: now,
        },
      },
      pendingActionPendingResult: {
        turnId: pendingEntry.turnId,
        rootActionHash: pendingEntry.rootActionHash,
        actionHash: pendingEntry.actionHash,
        aim: pendingEntry.goal,
        ...(tabId ? { tabId } : {}),
        reason,
        timestamp: now,
      },
    };
  }

  private buildPendingGoalCaptureFailedPatch(
    pendingGoal: BrainActiveGoal,
    message?: string,
  ): Partial<BrainBody> {
    const remaining = this.prunePendingGoalsList(
      this.body?.pendingGoals ?? [],
      pendingGoal.actionHash,
    );
    const nextPatch = this.buildIdleOrNextWorkPatch(true);
    const goalMeta = this.buildGoalFailureMeta(pendingGoal);
    return {
      ...nextPatch,
      pendingGoals: remaining,
      pendingFailedResult: {
        requestId: pendingGoal.turnId,
        purpose: BRAIN_VISUAL_EVENT_PURPOSE,
        operation: 'capture_visible',
        message: message || 'Pending goal visual capture failed',
        ...goalMeta,
        timestamp: Date.now(),
      },
    };
  }

  private buildActiveCaptureFailedPatch(
    matchedGoal: BrainActiveGoal | null,
    message?: string,
  ): Partial<BrainBody> {
    const nextPatch = this.buildIdleOrNextWorkPatch();
    const goalMeta = this.buildGoalFailureMeta(matchedGoal);
    const failedPatch: Partial<BrainBody> = matchedGoal
      ? {
          pendingFailedResult: {
            requestId: matchedGoal.turnId,
            purpose: BRAIN_VISUAL_EVENT_PURPOSE,
            operation: 'capture_visible',
            message: message || 'Visual validation capture failed',
            ...goalMeta,
            timestamp: Date.now(),
          },
        }
      : {};
    return {
      ...nextPatch,
      ...failedPatch,
    };
  }

  private buildPendingGoalUnresolvedPatch(
    pendingGoal: BrainActiveGoal,
    visualCache: BrainVisualContext | null,
  ): Partial<BrainBody> {
    const updated = this.buildUpdatedGoalFindings(pendingGoal, visualCache);
    const prior = this.prunePendingGoalsList(this.body?.pendingGoals ?? [], updated.actionHash);
    const nextPendingGoals = [...prior, updated].slice(-BRAIN_MAX_PENDING_GOALS);
    const nextPatch = this.buildIdleOrNextWorkPatch(true);
    return {
      ...nextPatch,
      pendingGoals: nextPendingGoals,
      pendingFrameWindowCommand: {
        signal: FrameWindowSignalType.MARK_PENDING,
        payload: {
          actionHash: updated.actionHash,
          aim: updated.goal,
          origin: 'assisted',
          ttlMs: Math.max(1000, updated.expiresAt - Date.now()),
          timestamp: Date.now(),
        },
      },
    };
  }

  private buildPendingGoalCompletedPatch(
    frame: FrameWindowFrameReady,
    visualCache: BrainVisualContext | null,
    pendingGoal: BrainActiveGoal,
    goalStatus: string,
  ): Partial<BrainBody> {
    const remaining = this.prunePendingGoalsList(
      this.body?.pendingGoals ?? [],
      pendingGoal.actionHash,
    );
    const nextPatch = this.buildIdleOrNextWorkPatch(true);
    let patch: Partial<BrainBody> = {
      ...nextPatch,
      pendingGoals: remaining,
    };
    if (visualCache) {
      const combinedVisualContext = this.buildCombinedVisualSummary(
        pendingGoal,
        visualCache.visualContext,
      );
      patch = {
        ...patch,
        pendingCompletedResult: {
          requestId: frame.frameId,
          purpose: BRAIN_VISUAL_EVENT_PURPOSE,
          tool: frame.primaryEvent.eventType,
          args: {},
          result: {
            actionHash: frame.actionHash,
            origin: frame.origin,
            isPendingResolution: true,
            frameIndex: frame.frameIndex,
            maxFrames: frame.maxFrames,
            eventType: frame.primaryEvent.eventType,
            eventCount: frame.events.length,
            url: frame.url,
            title: frame.title,
            targetDescription: visualCache.targetDescription,
            visualContext: combinedVisualContext,
            target: frame.primaryEvent.target,
            elementsCount: visualCache.elements.length,
            goal: pendingGoal.goal,
            goalStatus,
            attempt: pendingGoal.attempt,
            attempts: pendingGoal.attempt,
            maxAttempts: pendingGoal.maxAttempts,
            rootActionHash: pendingGoal.rootActionHash,
          },
          summary: combinedVisualContext,
          isReadAnalysis: true,
          timestamp: Date.now(),
        },
      };
    }
    return patch;
  }

  private buildVisualCompletedPatch(
    frame: FrameWindowFrameReady,
    visualCache: BrainVisualContext | null,
    matchedGoal: BrainActiveGoal | null,
    goalStatus: string,
    isPausedPerception: boolean,
    pageMemoryByUrl?: Record<string, BrainPageMemoryEntry>,
  ): Partial<BrainBody> {
    const hasQueuedTurn = (this.body?.pendingTurnQueue?.length ?? 0) > 0;
    const isSupersededInProgress = Boolean(
      hasQueuedTurn && matchedGoal && !isPausedPerception && goalStatus === 'in_progress',
    );
    const allowPreserveGoal = !(matchedGoal && !isPausedPerception);
    const shouldCloseWindow = Boolean(
      matchedGoal &&
        !isPausedPerception &&
        (isSupersededInProgress || goalStatus === 'achieved' || goalStatus === 'blocked'),
    );
    const closeReason = isSupersededInProgress
      ? 'superseded_by_turn'
      : goalStatus === 'achieved'
        ? 'goal_achieved'
        : 'goal_blocked';
    const discardSameUrl = shouldCloseWindow ? frame.url : undefined;
    const nextPatch = this.buildIdleOrNextWorkPatch(allowPreserveGoal, discardSameUrl);
    const closeWindowPatch: Partial<BrainBody> = shouldCloseWindow && matchedGoal
      ? {
          pendingFrameWindowCommand: {
            signal: FrameWindowSignalType.CANCEL,
            payload: { actionHash: matchedGoal.actionHash, reason: closeReason },
          },
        }
      : {};
    let patch: Partial<BrainBody> = { ...nextPatch, ...closeWindowPatch };
    if (visualCache && (isPausedPerception || isSupersededInProgress)) {
      patch = {
        ...patch,
        lastVisualContext: visualCache,
      };
    }
    if (visualCache && !isPausedPerception && !isSupersededInProgress) {
      const now = Date.now();
      const goalResultPatch = this.resolveCompletedGoalPatch(matchedGoal, goalStatus);
      const combinedVisualContext = this.buildCombinedVisualSummary(
        matchedGoal,
        visualCache.visualContext,
      );
      const memoryMap = pageMemoryByUrl ?? this.body?.pageMemoryByUrl ?? {};
      const shouldEmitKnowledge = Boolean(matchedGoal || frame.origin === 'user');
      const knowledgeDispatch = this.resolvePageKnowledgeDispatch(
        memoryMap,
        frame.url,
        shouldEmitKnowledge,
      );
      const pageKnowledgeEvent = knowledgeDispatch.event;
      patch = {
        ...nextPatch,
        ...closeWindowPatch,
        ...(knowledgeDispatch.pageMemoryByUrl
          ? { pageMemoryByUrl: knowledgeDispatch.pageMemoryByUrl }
          : {}),
        lastVisualContext: visualCache,
        ...(pageKnowledgeEvent ? { pendingPageKnowledgeEvent: pageKnowledgeEvent } : {}),
        pendingCompletedResult: {
          requestId: frame.frameId,
          purpose: BRAIN_VISUAL_EVENT_PURPOSE,
          tool: frame.primaryEvent.eventType,
          args: {},
          result: {
            actionHash: frame.actionHash,
            origin: frame.origin,
            frameIndex: frame.frameIndex,
            maxFrames: frame.maxFrames,
            eventType: frame.primaryEvent.eventType,
            eventCount: frame.events.length,
            url: frame.url,
            title: frame.title,
            targetDescription: visualCache.targetDescription,
            visualContext: combinedVisualContext,
            target: frame.primaryEvent.target,
            elementsCount: visualCache.elements.length,
            ...goalResultPatch,
          },
          summary: combinedVisualContext,
          isReadAnalysis: true,
          timestamp: now,
        },
      };
    }
    return patch;
  }

  private resolveVisualNextActions(
    rawNext: Array<{ tool: string; argsJson?: string }>,
  ): BrainAction[] {
    return rawNext.map((item) => {
      const parsedArgs = this.tryParseJson(item.argsJson ?? '{}');
      const isPlainObject =
        typeof parsedArgs === 'object' && parsedArgs !== null && !Array.isArray(parsedArgs);
      const args = isPlainObject ? (parsedArgs as Record<string, unknown>) : {};
      return { tool: item.tool, args };
    });
  }

  private buildVisualValidationFailedPatch(
    matchedGoal: BrainActiveGoal,
    message: string,
  ): Partial<BrainBody> {
    const nextPatch = this.buildIdleOrNextWorkPatch(false);
    const goalMeta = this.buildGoalFailureMeta(matchedGoal);
    return {
      ...nextPatch,
      pendingFailedResult: {
        requestId: matchedGoal.turnId,
        purpose: BRAIN_VISUAL_EVENT_PURPOSE,
        operation: 'visual_event_validation',
        message,
        ...goalMeta,
        timestamp: Date.now(),
      },
    };
  }

  private buildVisualInvalidOrStalePatch(
    _frame: FrameWindowFrameReady,
    matchedGoal: BrainActiveGoal,
    validated: ReturnType<typeof brainVisualEventResponseSchema.safeParse>,
  ): Partial<BrainBody> {
    let patch: Partial<BrainBody>;
    if (validated.success) {
      patch = this.resolveStaleGoalFramePatch(
        matchedGoal,
        'Visual validation frame became stale or lacked visual context.',
        'visual_event_validation',
      );
    } else {
      const failMessage = `Visual validation response invalid: ${validated.error.message}`;
      patch = this.buildVisualValidationFailedPatch(matchedGoal, failMessage);
    }
    return patch;
  }

  private resolveVisualOutcomeBranch(params: {
    frame: FrameWindowFrameReady;
    matchedGoal: BrainActiveGoal | null;
    isPendingGoal: boolean;
    isPausedPerception: boolean;
    hasQueuedTurn: boolean;
    canRetryGoal: boolean;
    hasAuthorizedNext: boolean;
    validatedSuccess: boolean;
    hasCache: boolean;
    goalStatus: string;
    isGoalBudgetExhausted: boolean;
  }):
    | 'retry_actions'
    | 'pending_invalid'
    | 'invalid_or_stale'
    | 'await_window_2'
    | 'move_to_pending'
    | 'pending_unresolved'
    | 'pending_resolved'
    | 'complete' {
    const isInProgressActive = Boolean(
      params.matchedGoal &&
        !params.isPendingGoal &&
        !params.isPausedPerception &&
        params.validatedSuccess &&
        params.goalStatus === 'in_progress',
    );
    const hasMoreWindows =
      params.frame.frameIndex < params.frame.maxFrames &&
      !params.frame.frameId.startsWith('validate_');
    const isInvalidOrMissingCache = Boolean(
      params.matchedGoal &&
        !params.isPausedPerception &&
        (!params.validatedSuccess || !params.hasCache),
    );
    const isPendingStillOpen = Boolean(
      params.isPendingGoal &&
        params.matchedGoal &&
        params.validatedSuccess &&
        params.goalStatus === 'in_progress',
    );
    let outcome:
      | 'retry_actions'
      | 'pending_invalid'
      | 'invalid_or_stale'
      | 'await_window_2'
      | 'move_to_pending'
      | 'pending_unresolved'
      | 'pending_resolved'
      | 'complete' = 'complete';
    if (params.canRetryGoal && params.hasAuthorizedNext) {
      outcome = 'retry_actions';
    }
    if (outcome === 'complete' && isInvalidOrMissingCache) {
      outcome = params.isPendingGoal ? 'pending_invalid' : 'invalid_or_stale';
    }
    if (
      outcome === 'complete' &&
      isInProgressActive &&
      !params.isGoalBudgetExhausted &&
      !params.hasQueuedTurn
    ) {
      outcome = hasMoreWindows ? 'await_window_2' : 'move_to_pending';
    }
    if (outcome === 'complete' && isPendingStillOpen) {
      outcome = 'pending_unresolved';
    }
    if (outcome === 'complete' && params.isPendingGoal && params.matchedGoal) {
      outcome = 'pending_resolved';
    }
    return outcome;
  }

  private buildVisualEventParsedPatch(
    frame: FrameWindowFrameReady,
    rawText: string,
  ): Partial<BrainBody> {
    const { validated, cache } = this.buildVisualContextCache(frame, rawText);
    const scrollProgress = this.resolveFrameScrollProgress(frame);
    const parsedVisual = validated.success ? validated.data : null;
    const { matchedGoal, isPendingGoal } = this.resolveMatchedGoal(frame);
    const visitContext = matchedGoal?.goal ?? this.body?.taskAim?.description;
    const nextPageMemoryByUrl = this.buildUpdatedPageMemoryMap(
      frame,
      parsedVisual,
      scrollProgress,
      visitContext,
    );
    const isPausedPerception = Boolean(
      this.body?.pausedGoal && frame.actionHash === this.body.pausedGoal.actionHash,
    );
    const now = Date.now();
    const hasQueuedTurn = (this.body?.pendingTurnQueue?.length ?? 0) > 0;
    const isGoalBudgetExhausted = Boolean(
      matchedGoal &&
        !isPendingGoal &&
        (matchedGoal.attempt >= matchedGoal.maxAttempts || now >= matchedGoal.expiresAt),
    );
    const canRetryGoal = Boolean(
      matchedGoal &&
        !hasQueuedTurn &&
        !isPendingGoal &&
        cache &&
        !isPausedPerception &&
        validated.success &&
        validated.data.goalStatus === 'in_progress' &&
        matchedGoal.attempt < matchedGoal.maxAttempts &&
        now < matchedGoal.expiresAt,
    );
    const rawNext = canRetryGoal && validated.success ? validated.data.nextActions : [];
    const parsedNext = rawNext.length > 0 ? this.resolveVisualNextActions(rawNext) : [];
    const authorizedNext = parsedNext.length > 0 ? this.filterAuthorizedActions(parsedNext) : [];
    const nextStepAim = canRetryGoal
      ? this.resolveNextStepAim(rawNext, authorizedNext)
      : undefined;
    const goalStatus = validated.success ? validated.data.goalStatus : 'none';
    const branch = this.resolveVisualOutcomeBranch({
      frame,
      matchedGoal,
      isPendingGoal,
      isPausedPerception,
      hasQueuedTurn,
      canRetryGoal,
      hasAuthorizedNext: authorizedNext.length > 0,
      validatedSuccess: validated.success,
      hasCache: Boolean(cache),
      goalStatus,
      isGoalBudgetExhausted,
    });
    const effectiveGoalStatus =
      branch === 'complete' &&
      !hasQueuedTurn &&
      isGoalBudgetExhausted &&
      goalStatus === 'in_progress'
        ? 'blocked'
        : goalStatus;
    let patch: Partial<BrainBody>;
    switch (branch) {
      case 'retry_actions':
        patch =
          matchedGoal && cache
            ? this.buildGoalRetryPatch(matchedGoal, authorizedNext, cache, frame.url, nextStepAim)
            : this.buildVisualCompletedPatch(
                frame,
                cache,
                matchedGoal,
                effectiveGoalStatus,
                isPausedPerception,
                nextPageMemoryByUrl,
              );
        break;
      case 'pending_invalid':
        patch = matchedGoal
          ? this.buildPendingGoalCaptureFailedPatch(matchedGoal, 'Pending visual validation invalid')
          : this.buildIdleOrNextWorkPatch(true);
        break;
      case 'invalid_or_stale':
        patch = matchedGoal
          ? this.buildVisualInvalidOrStalePatch(frame, matchedGoal, validated)
          : this.buildIdleOrNextWorkPatch(true);
        break;
      case 'await_window_2':
        patch = matchedGoal
          ? this.buildAwaitWindow2Patch(matchedGoal, cache)
          : this.buildVisualCompletedPatch(
                frame,
                cache,
                matchedGoal,
                effectiveGoalStatus,
                isPausedPerception,
                nextPageMemoryByUrl,
              );
        break;
      case 'move_to_pending':
        patch = matchedGoal
          ? this.buildMoveGoalToPendingPatch(
                matchedGoal,
                cache,
                'window_unresolved',
                frame.url,
                nextPageMemoryByUrl,
              )
          : this.buildVisualCompletedPatch(
                frame,
                cache,
                matchedGoal,
                effectiveGoalStatus,
                isPausedPerception,
                nextPageMemoryByUrl,
              );
        break;
      case 'pending_unresolved':
        patch = matchedGoal
          ? this.buildPendingGoalUnresolvedPatch(matchedGoal, cache)
          : this.buildIdleOrNextWorkPatch(true);
        break;
      case 'pending_resolved':
        patch = matchedGoal
          ? this.buildPendingGoalCompletedPatch(frame, cache, matchedGoal, effectiveGoalStatus)
          : this.buildIdleOrNextWorkPatch(true);
        break;
      case 'complete':
        patch = this.buildVisualCompletedPatch(
          frame,
          cache,
          matchedGoal,
          effectiveGoalStatus,
          isPausedPerception,
          nextPageMemoryByUrl,
        );
        break;
    }
    const shouldAttachFrameTrace = Boolean(
      matchedGoal &&
        !isPausedPerception &&
        branch !== 'retry_actions' &&
        branch !== 'move_to_pending',
    );
    if (shouldAttachFrameTrace && matchedGoal) {
      const traceStatus = validated.success ? effectiveGoalStatus : 'invalid';
      const frameTrace = this.buildAimTraceEvent({
        goal: matchedGoal,
        stage: 'frame_evaluated',
        goalStatus: traceStatus,
        ...(cache ? { visualSummary: cache.visualContext } : {}),
        url: frame.url,
      });
      patch = { ...patch, pendingAimTraceEvent: frameTrace };
    }
    const isAssistedGoalHttpFrame = Boolean(
      matchedGoal &&
        frame.origin === 'assisted' &&
        frame.url &&
        /^https?:\/\//i.test(frame.url),
    );
    const effectiveTabId =
      frame.tabId > 0 ? frame.tabId : this.body?.navigationSession?.currentTabId;
    const assistedContextPatch = isAssistedGoalHttpFrame
      ? this.buildAssistedContextPatch(effectiveTabId, frame.url)
      : {};
    return {
      ...patch,
      ...assistedContextPatch,
      pageMemoryByUrl: patch.pageMemoryByUrl ?? nextPageMemoryByUrl,
    };
  }

  private buildLlmErrorPatch(message: string): Partial<BrainBody> {
    const activeTurn = this.body?.activeTurn;
    const activeFrame = this.body?.activeVisualFrame;
    const isVisualMode = this.body?.llmMode === 'visual_event';
    const resolved =
      isVisualMode && activeFrame
        ? this.resolveMatchedGoal(activeFrame)
        : { matchedGoal: isVisualMode ? (this.body?.activeGoal ?? null) : null, isPendingGoal: false };
    const matchedGoal = resolved.matchedGoal;
    const isPendingGoal = resolved.isPendingGoal;
    const shouldFailActiveGoal = Boolean(
      isVisualMode && matchedGoal && !isPendingGoal && !this.body?.pausedGoal,
    );
    const nextPatch = this.buildIdleOrNextWorkPatch(!shouldFailActiveGoal);
    let patch: Partial<BrainBody> = nextPatch;
    if (!isVisualMode && activeTurn) {
      const turnMeta = this.buildTurnFailureMeta(activeTurn);
      patch = {
        ...nextPatch,
        pendingFailedResult: {
          requestId: activeTurn.turnId,
          purpose: BRAIN_EVALUATE_TURN_PURPOSE,
          operation: 'llm.infer',
          message,
          ...turnMeta,
          timestamp: Date.now(),
        },
      };
    } else if (shouldFailActiveGoal && matchedGoal) {
      const goalMeta = this.buildGoalFailureMeta(matchedGoal);
      patch = {
        ...nextPatch,
        pendingFailedResult: {
          requestId: matchedGoal.turnId,
          purpose: BRAIN_VISUAL_EVENT_PURPOSE,
          operation: 'visual_llm_infer',
          message,
          ...goalMeta,
          timestamp: Date.now(),
        },
      };
    }
    if (isPendingGoal && matchedGoal) {
      patch = this.buildPendingGoalCaptureFailedPatch(matchedGoal, message);
    }
    return patch;
  }

  private buildPlanParsedPatch(turn: BrainTurnPayload, rawText: string): Partial<BrainBody> {
    let patch: Partial<BrainBody>;
    if (rawText.trim().length === 0) {
      const nextPatch = this.buildIdleOrNextWorkPatch();
      const turnMeta = this.buildTurnFailureMeta(turn);
      patch = {
        ...nextPatch,
        pendingFailedResult: {
          requestId: turn.turnId,
          operation: 'plan_turn',
          message: 'Empty planner response without tool call.',
          ...turnMeta,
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

  private filterAuthorizedActions(candidates: BrainAction[]): BrainAction[] {
    const toolsByName = this.body?.toolsByName ?? {};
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

  private parsePlannedActions(rawText: string): BrainAction[] {
    const trimmed = rawText.trim();
    const parsed = this.tryParseJson(trimmed);
    const validated = brainPlannedActionsResponseSchema.safeParse(parsed);
    let candidates: BrainAction[] = [];
    if (validated.success) {
      candidates = 'actions' in validated.data ? validated.data.actions : [validated.data];
    }
    return this.filterAuthorizedActions(candidates);
  }

  private mapActionToTaskStep(
    action: BrainAction,
    index: number,
    taskId: string,
    actionHash?: string,
    goalText?: string,
    stepAim?: string,
  ): TaskStep {
    const toolsByName = this.body?.toolsByName ?? {};
    const tool = action.tool.trim();
    const desc = toolsByName[tool];
    const cleanArgs: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(action.args ?? {})) {
      if (key !== 'delayMs' && value !== undefined && value !== null) {
        cleanArgs[key] = value;
      }
    }
    if (actionHash && desc?.domain === 'interaction-page') {
      cleanArgs.actionHash = actionHash;
    }
    const rawDelayMs = action.args?.delayMs;
    const isValidDelay =
      typeof rawDelayMs === 'number' && Number.isFinite(rawDelayMs) && rawDelayMs > 0;
    const roundedRawDelay = isValidDelay ? Math.round(rawDelayMs) : 0;
    const explicitDelayMs = isValidDelay
      ? Math.min(roundedRawDelay, TASK_PLANNER_MAX_STEP_DELAY_MS)
      : undefined;
    const confirmArg = desc?.requiresConfirmationArg;
    const requiresArgConfirm = Boolean(confirmArg && cleanArgs[confirmArg] === true);
    const requiresConfirmation = Boolean(desc?.requiresConfirmation || requiresArgConfirm);
    const confirmationTitle = this.buildConfirmationTitle(goalText, stepAim, tool);
    const confirmationSummary = this.buildConfirmationSummary(goalText, stepAim, tool);
    return {
      id: `${taskId}_step_${index + 1}_${tool}`,
      action: tool,
      args: cleanArgs,
      mutex: desc?.domain ?? 'page',
      resource: desc?.resource ?? 'page',
      mutates: desc ? !desc.readOnly : true,
      persistOnCancel: Boolean(desc?.persistOnCancel),
      ...(explicitDelayMs !== undefined ? { delayMs: explicitDelayMs } : {}),
      ...(requiresConfirmation
        ? { requiresConfirmation: true, confirmationTitle, confirmationSummary }
        : {}),
    };
  }

  private buildExecutionCommitPatch(params: {
    turnId: string;
    goalText: string;
    goalContext?: string;
    stepAim?: string;
    language: string;
    actionHash: string;
    rootActionHash: string;
    expiresAt: number;
    attempt: number;
    maxAttempts: number;
    visualFindings?: string[];
    actions: BrainAction[];
  }): Partial<BrainBody> {
    const steps: TaskStep[] = params.actions.map((action, index) =>
      this.mapActionToTaskStep(
        action,
        index,
        params.turnId,
        params.actionHash,
        params.goalText,
        params.stepAim,
      ),
    );
    const cleanGoal = params.goalText.trim();
    const cleanStepAim = params.stepAim?.trim();
    const hasCommittedSteps = steps.length > 0 && cleanGoal.length > 0;
    const lastActionsSummary = steps
      .map((step) => {
        const { actionHash: _omittedHash, ...publicArgs } = step.args;
        const serializedArgs = JSON.stringify(publicArgs);
        return `${step.action}(${serializedArgs})`;
      })
      .join(', ')
      .slice(0, 260);
    const nextActiveGoal: BrainActiveGoal | null = hasCommittedSteps
      ? {
          turnId: params.turnId,
          goal: cleanGoal,
          ...(cleanStepAim ? { stepAim: cleanStepAim } : {}),
          ...(params.goalContext ? { context: params.goalContext } : {}),
          language: params.language,
          rootActionHash: params.rootActionHash,
          actionHash: params.actionHash,
          expiresAt: params.expiresAt,
          attempt: params.attempt,
          maxAttempts: params.maxAttempts,
          lastActionsSummary,
          awaitingValidation: false,
          ...(params.visualFindings?.length ? { visualFindings: params.visualFindings } : {}),
        }
      : null;
    const cleared = this.buildClearedPendingSlotsPatch();
    const aimTracePatch: Partial<BrainBody> = nextActiveGoal
      ? {
          pendingAimTraceEvent: this.buildAimTraceEvent({
            goal: nextActiveGoal,
            ...(cleanStepAim ? { stepAim: cleanStepAim } : {}),
            stage: 'started',
            actionsSummary: lastActionsSummary,
            reset: params.attempt === 1,
          }),
        }
      : {};
    let patch: Partial<BrainBody>;
    if (!hasCommittedSteps && steps.length > 0) {
      patch = {
        ...cleared,
        llmMode: 'idle',
        taskPhase: 'idle',
        activeTurn: null,
        activeGoal: null,
        pendingFailedResult: {
          requestId: params.turnId,
          operation: 'commit_plan',
          message: 'NO_ACTION_WITHOUT_AIM: cannot execute action without explicit aim.',
          rootActionHash: params.rootActionHash,
          attempts: params.attempt,
          maxAttempts: params.maxAttempts,
          timestamp: Date.now(),
        },
      };
    } else {
      patch = {
        ...cleared,
        ...aimTracePatch,
        llmMode: 'idle',
        taskPhase: 'executing',
        activeGoal: nextActiveGoal,
        pausedGoal: null,
        activeVisualFrame: null,
        activeActionHash: null,
        activeActionHashExpiresAt: null,
        pendingTaskPlannerCommand: {
          signal: TaskPlannerSignalType.COMMIT,
          payload: { taskId: params.turnId, goal: cleanGoal, steps },
        },
      };
    }
    return patch;
  }

  private buildCommittedPlanPatch(turn: BrainTurnPayload, actions: BrainAction[]): Partial<BrainBody> {
    const lang = turn.language?.trim() || this.body?.language || BRAIN_DEFAULT_LANGUAGE;
    const committedActionHash = this.body?.activeActionHash ?? turn.turnId;
    const goalText =
      turn.aim?.description ?? this.body?.taskAim?.description ?? turn.userMessage;
    const goalContext = turn.aim?.context ?? this.body?.taskAim?.context;
    const maxAttempts =
      turn.limits?.maxAttempts ?? this.body?.taskLimits?.maxAttempts ?? BRAIN_MAX_GOAL_ATTEMPTS;
    const ttlMs = turn.limits?.ttlMs ?? this.body?.taskLimits?.ttlMs ?? BRAIN_GOAL_TTL_MS;
    const goalExpiresAt = Date.now() + ttlMs;
    return this.buildExecutionCommitPatch({
      turnId: turn.turnId,
      goalText,
      ...(goalContext ? { goalContext } : {}),
      language: lang,
      actionHash: committedActionHash,
      rootActionHash: committedActionHash,
      expiresAt: goalExpiresAt,
      attempt: 1,
      maxAttempts,
      actions,
    });
  }

  private buildNonEmptyPlanPatch(turn: BrainTurnPayload, rawText: string): Partial<BrainBody> {
    const actions = this.parsePlannedActions(rawText);
    const hasValidHash = this.hasValidActionHash(
      this.body?.activeActionHash,
      this.body?.activeActionHashExpiresAt,
    );
    let patch: Partial<BrainBody>;
    if (actions.length === 0) {
      patch = this.buildEmptyPlanPatch(turn);
    } else {
      const emptyPatch = this.buildEmptyPlanPatch(turn);
      patch = hasValidHash
        ? this.buildCommittedPlanPatch(turn, actions)
        : {
            ...emptyPatch,
            activeActionHash: null,
            activeActionHashExpiresAt: null,
            securityDroppedCalls: (this.body?.securityDroppedCalls ?? 0) + actions.length,
          };
    }
    return patch;
  }

  private buildEmptyPlanPatch(turn: BrainTurnPayload): Partial<BrainBody> {
    const nextPatch = this.buildIdleOrNextWorkPatch();
    const effectiveAim = turn.aim ?? this.body?.taskAim ?? null;
    const cleanAim = effectiveAim?.description?.trim();
    return {
      ...nextPatch,
      pendingCompletedResult: {
        requestId: turn.turnId,
        purpose: BRAIN_EVALUATE_TURN_PURPOSE,
        tool: 'none',
        args: {},
        result: {
          skipped: true,
          ...(cleanAim ? { aim: cleanAim } : {}),
        },
        summary: '',
        timestamp: Date.now(),
      },
    };
  }

  private isPureNonVisualDataPlan(payload: TaskPlannerCompleted): boolean {
    const toolsByName = this.body?.toolsByName ?? {};
    return (
      payload.results.length > 0 &&
      payload.results.every((item) => {
        const meta = toolsByName[item.action];
        const isUserData = meta?.domain === 'user-data' && meta?.resource === 'user-data';
        const isSidePanel = meta?.domain === 'side-panel' && meta?.resource === 'side-panel';
        return item.ok && (isUserData || isSidePanel);
      })
    );
  }

  private buildDeterministicUserDataCompletedPatch(
    activeTurn: BrainTurnPayload,
    payload: TaskPlannerCompleted,
    purpose: string,
    activeGoal: BrainActiveGoal,
    presentableResults: TaskPlannerCompleted['results'],
  ): Partial<BrainBody> {
    const last = this.body?.lastStepResult;
    const nextPatch = this.buildIdleOrNextWorkPatch(false);
    const hasPresentable = presentableResults.length > 0;
    const summarySource = hasPresentable ? presentableResults : payload.results;
    const joinedSummaries = summarySource
      .map((item) => item.summary.trim())
      .filter((text) => text.length > 0)
      .join('\n');
    const summaryText = joinedSummaries || last?.summary?.trim() || 'Completed';
    const fallbackAction = payload.results[payload.results.length - 1]?.action ?? 'user-data';
    const domainTool = last?.tool ?? fallbackAction;
    const resolvedDomain = this.body?.toolsByName?.[domainTool]?.domain ?? 'user-data';
    const baseResult =
      last?.result && typeof last.result === 'object' && !Array.isArray(last.result)
        ? last.result
        : {};
    return {
      ...nextPatch,
      pendingFrameWindowCommand: {
        signal: FrameWindowSignalType.CANCEL,
        payload: {
          actionHash: activeGoal.actionHash,
          reason: 'deterministic_completed',
        },
      },
      pendingCompletedResult: {
        requestId: activeTurn.turnId,
        purpose,
        tool: last?.tool ?? fallbackAction,
        args: last?.args ?? {},
        result: {
          ...baseResult,
          ok: true,
          domain: resolvedDomain,
          deterministicFastPath: true,
          goal: activeGoal.goal,
          goalStatus: 'achieved',
          attempt: activeGoal.attempt,
          attempts: activeGoal.attempt,
          maxAttempts: activeGoal.maxAttempts,
          rootActionHash: activeGoal.rootActionHash,
        },
        summary: summaryText,
        isReadAnalysis: hasPresentable,
        ...(last ? { isNavigationAction: last.isNavigationAction } : {}),
        timestamp: Date.now(),
      },
    };
  }

  private extractCapturedImageDataUrl(result?: Record<string, unknown>): string | undefined {
    const raw = result?.imageDataUrl;
    const isValidImage = typeof raw === 'string' && raw.startsWith('data:image/');
    return isValidImage ? raw : undefined;
  }

  private buildPreCapturedGoalInferPatch(
    activeGoal: BrainActiveGoal,
    preCapturedImage: string,
  ): Partial<BrainBody> {
    const syntheticFrame = this.buildPreCapturedValidationFrame(activeGoal);
    const inferPatch = this.buildVisualValidationInferPatch(syntheticFrame, preCapturedImage);
    return {
      ...inferPatch,
      taskPhase: 'validating',
      activeGoal: {
        ...activeGoal,
        awaitingValidation: true,
      },
      pendingFrameWindowCommand: {
        signal: FrameWindowSignalType.CANCEL,
        payload: { reason: 'pre_captured_visual_ready' },
      },
    };
  }

  private buildDirectPlannerCompletedPatch(
    activeTurn: BrainTurnPayload,
    payload: TaskPlannerCompleted,
    purpose: string,
    presentableResults: TaskPlannerCompleted['results'],
  ): Partial<BrainBody> {
    const last = this.body?.lastStepResult;
    const nextPatch = this.buildIdleOrNextWorkPatch(false);
    const hasPresentable = presentableResults.length > 0;
    const summaryText = hasPresentable
      ? presentableResults
          .map((item) => item.summary.trim())
          .filter((text) => text.length > 0)
          .join('\n')
      : (last?.summary?.trim() || 'Completed');
    const fallbackAction = payload.results[payload.results.length - 1]?.action ?? 'user-data';
    return {
      ...nextPatch,
      pendingCompletedResult: {
        requestId: activeTurn.turnId,
        purpose,
        tool: last?.tool ?? fallbackAction,
        args: last?.args ?? {},
        result: last?.result ?? { ok: true },
        summary: summaryText,
        ...(hasPresentable ? { isReadAnalysis: true } : {}),
        ...(last ? { isNavigationAction: last.isNavigationAction } : {}),
        timestamp: Date.now(),
      },
    };
  }

  private buildPlannerSuccessOrSkippedPatch(
    activeTurn: BrainTurnPayload,
    payload: TaskPlannerCompleted,
    purpose: string,
  ): Partial<BrainBody> {
    const presentableResults = payload.results.filter(
      (item) => item.ok && item.hasPresentableOutput === true,
    );
    const last = this.body?.lastStepResult;
    const activeGoal = this.body?.activeGoal;
    const shouldValidate = Boolean(
      activeGoal &&
        activeGoal.turnId === activeTurn.turnId &&
        !this.body?.pausedGoal,
    );
    const isPureData = this.isPureNonVisualDataPlan(payload);
    const preCapturedImage =
      shouldValidate && activeGoal ? this.extractCapturedImageDataUrl(last?.result) : undefined;
    const mode: 'deterministic_user_data' | 'pre_captured' | 'validate' | 'direct_complete' =
      shouldValidate && activeGoal && isPureData
        ? 'deterministic_user_data'
        : shouldValidate && activeGoal && preCapturedImage
          ? 'pre_captured'
          : shouldValidate && activeGoal
            ? 'validate'
            : 'direct_complete';
    let patch: Partial<BrainBody>;
    switch (mode) {
      case 'deterministic_user_data':
        patch = activeGoal
          ? this.buildDeterministicUserDataCompletedPatch(
              activeTurn,
              payload,
              purpose,
              activeGoal,
              presentableResults,
            )
          : this.buildDirectPlannerCompletedPatch(activeTurn, payload, purpose, presentableResults);
        break;
      case 'pre_captured':
        patch =
          activeGoal && preCapturedImage
            ? this.buildPreCapturedGoalInferPatch(activeGoal, preCapturedImage)
            : this.buildDirectPlannerCompletedPatch(
                activeTurn,
                payload,
                purpose,
                presentableResults,
              );
        break;
      case 'validate': {
        const cleared = this.buildClearedPendingSlotsPatch();
        patch = activeGoal
          ? {
              ...cleared,
              llmMode: this.body?.llmMode ?? 'idle',
              taskPhase: 'validating',
              activeGoal: {
                ...activeGoal,
                awaitingValidation: true,
              },
            }
          : this.buildDirectPlannerCompletedPatch(activeTurn, payload, purpose, presentableResults);
        break;
      }
      case 'direct_complete':
        patch = this.buildDirectPlannerCompletedPatch(
          activeTurn,
          payload,
          purpose,
          presentableResults,
        );
        break;
    }
    return patch;
  }

  private buildPlannerCompletedPatch(
    activeTurn: BrainTurnPayload,
    payload: TaskPlannerCompleted,
  ): Partial<BrainBody> {
    const allStepsFailed =
      payload.status === 'failed' ||
      (payload.results.length > 0 && payload.results.every((item) => item.ok === false));
    const purpose = activeTurn.reasoning ? BRAIN_REASONING_PURPOSE : BRAIN_EVALUATE_TURN_PURPOSE;
    const activeGoal = this.body?.activeGoal;
    let patch: Partial<BrainBody>;
    if (allStepsFailed) {
      const nextPatch = this.buildIdleOrNextWorkPatch(false);
      const lastFailed = payload.results[payload.results.length - 1];
      const goalMeta = this.buildGoalFailureMeta(activeGoal);
      patch = {
        ...nextPatch,
        pendingFrameWindowCommand: {
          signal: FrameWindowSignalType.CANCEL,
          payload: { reason: 'all_steps_failed' },
        },
        pendingFailedResult: {
          requestId: activeTurn.turnId,
          purpose,
          tool: lastFailed?.action ?? 'brain',
          operation: lastFailed?.action ?? 'execute',
          message: lastFailed?.summary || 'All planned steps failed',
          ...goalMeta,
          timestamp: Date.now(),
        },
      };
    } else {
      patch = this.buildPlannerSuccessOrSkippedPatch(activeTurn, payload, purpose);
    }
    if (activeGoal) {
      const stepSummary = this.formatStepTraceSummary(payload);
      const aimTraceEvent = this.buildAimTraceEvent({
        goal: activeGoal,
        stage: 'step_result',
        stepSummary,
      });
      patch = { ...patch, pendingAimTraceEvent: aimTraceEvent };
    }
    return patch;
  }

  private buildIdleOrNextWorkPatch(
    allowPreserveGoal: boolean = true,
    discardSameUrlFrameUrl?: string,
  ): Partial<BrainBody> {
    const remainingTurns = [...(this.body?.pendingTurnQueue ?? [])];
    const nextTurn = remainingTurns.shift() ?? null;
    const queuedFrame = this.body?.queuedVisualFrame ?? null;
    const currentActiveGoal = this.body?.activeGoal ?? null;
    const shouldDropQueued = Boolean(
      discardSameUrlFrameUrl &&
        queuedFrame &&
        queuedFrame.url === discardSameUrlFrameUrl &&
        (queuedFrame.origin === 'user' ||
          (currentActiveGoal && queuedFrame.actionHash === currentActiveGoal.actionHash)),
    );
    const effectiveQueued = shouldDropQueued ? null : queuedFrame;
    const canDrainFrame = Boolean(!nextTurn && effectiveQueued && !this.body?.isSuspended);
    const preserveGoalForFrame = Boolean(
      allowPreserveGoal &&
        canDrainFrame &&
        effectiveQueued &&
        currentActiveGoal &&
        effectiveQueued.origin === 'assisted' &&
        effectiveQueued.actionHash === currentActiveGoal.actionHash &&
        !this.body?.pausedGoal,
    );
    const cleared = this.buildClearedPendingSlotsPatch();
    const resetPatch: Partial<BrainBody> = {
      ...cleared,
      llmMode: 'idle',
      taskPhase: preserveGoalForFrame ? 'validating' : 'idle',
      activeTurn: null,
      activeGoal: preserveGoalForFrame ? currentActiveGoal : null,
      activeVisualFrame: null,
      activePrePlanCaptureCallId: null,
      ...(shouldDropQueued ? { queuedVisualFrame: null } : {}),
      activeActionHash: null,
      activeActionHashExpiresAt: null,
      activePersistentStepIds: [],
      lastStepResult: preserveGoalForFrame ? (this.body?.lastStepResult ?? null) : null,
      pendingTurnQueue: remainingTurns,
    };
    let patch: Partial<BrainBody> = resetPatch;
    if (nextTurn) {
      const turnStartPatch = this.buildStartPlanPatch(nextTurn);
      patch = { ...resetPatch, ...turnStartPatch };
    }
    if (!nextTurn && canDrainFrame && effectiveQueued) {
      const drainPatch = this.buildStartFrameValidationPatch(effectiveQueued);
      patch = {
        ...resetPatch,
        ...drainPatch,
      };
    }
    return patch;
  }

  private isBusy(): boolean {
    const activePhase = this.body?.taskPhase;
    const isRunningPhase =
      activePhase === 'planning' ||
      activePhase === 'executing' ||
      activePhase === 'awaiting_confirmation' ||
      activePhase === 'validating';
    const isLlmBusy = Boolean(this.body?.llmMode && this.body.llmMode !== 'idle');
    const isPrePlanCapturing = Boolean(this.body?.activePrePlanCaptureCallId);
    const isAwaitingConfirmation = Boolean(this.body?.activeConfirmation);
    return isRunningPhase || isLlmBusy || isPrePlanCapturing || isAwaitingConfirmation;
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

  @onDispositionPresent<BrainActiveGoal>('activeGoal')
  private onActiveGoalPresent(goal: BrainActiveGoal): void {
    const hasFrameInFlight = Boolean(
      this.body?.activeVisualFrame || this.body?.queuedVisualFrame,
    );
    const effectiveAim = goal.stepAim?.trim() || goal.goal.trim();
    const hasValidAim = effectiveAim.length > 0;
    const shouldRegister = hasValidAim && (!goal.awaitingValidation || !hasFrameInFlight);
    if (shouldRegister) {
      const now = Date.now();
      this.pulse(FrameWindowSignalType.REGISTER_ACTION, {
        actionHash: goal.actionHash,
        origin: 'assisted',
        aim: effectiveAim,
        timestamp: now,
      });
    }
  }

  @onDispositionPresent<FrameWindowFrameReady>('activeVisualFrame')
  private onActiveVisualFramePresent(frame: FrameWindowFrameReady): void {
    const shouldCapture =
      this.shouldCaptureVisualForFrame(frame) && this.body?.llmMode !== 'visual_event';
    if (shouldCapture) {
      this.pulse(ToolDispatcherSignalType.CAPTURE_VISIBLE, { callId: frame.frameId });
    }
  }

  @onDispositionPresent<BrainSignalCommand>('pendingLlmCommand')
  private onPendingLlmCommandPresent(cmd: BrainSignalCommand): void {
    this.pulse(cmd.signal, cmd.payload);
  }

  @onDispositionPresent<BrainAimTraceEvent>('pendingAimTraceEvent')
  private onAimTraceEventPresent(payload: BrainAimTraceEvent): void {
    this.pulse(SignalType.AIM_TRACE, payload);
  }

  @onDispositionPresent<BrainPageKnowledgeEvent>('pendingPageKnowledgeEvent')
  private onPendingPageKnowledgeEventPresent(payload: BrainPageKnowledgeEvent): void {
    this.pulse(SignalType.PAGE_KNOWLEDGE, payload);
  }

  @onDispositionPresent<BrainSignalCommand>('pendingTaskPlannerCommand')
  private onPendingTaskPlannerCommandPresent(cmd: BrainSignalCommand): void {
    this.pulse(cmd.signal, cmd.payload);
  }

  @onDispositionPresent<BrainSignalCommand>('pendingToolCommand')
  private onPendingToolCommandPresent(cmd: BrainSignalCommand): void {
    this.pulse(cmd.signal, cmd.payload);
  }

  @onDispositionPresent<BrainPrePlanCapture>('pendingPrePlanCapture')
  private onPendingPrePlanCapturePresent(payload: BrainPrePlanCapture): void {
    this.pulse(ToolDispatcherSignalType.CAPTURE_VISIBLE, { callId: payload.callId });
  }

  @onDispositionPresent<BrainSignalCommand>('pendingFrameWindowCommand')
  private onPendingFrameWindowCommandPresent(cmd: BrainSignalCommand): void {
    this.pulse(cmd.signal, cmd.payload);
  }

  @onDispositionPresent<BrainConfirmationRequired>('pendingConfirmationRequired')
  private onPendingConfirmationRequiredPresent(payload: BrainConfirmationRequired): void {
    this.pulse(SignalType.CONFIRMATION_REQUIRED, payload);
  }

  @onDispositionPresent<BrainConfirmationResolved>('pendingConfirmationResolved')
  private onPendingConfirmationResolvedPresent(payload: BrainConfirmationResolved): void {
    this.pulse(SignalType.CONFIRMATION_RESOLVED, payload);
  }

  @onDispositionPresent<BrainCompletedResult>('pendingCompletedResult')
  private onPendingCompletedResultPresent(payload: BrainCompletedResult): void {
    this.pulse(SignalType.COMPLETED, payload);
  }

  @onDispositionPresent<BrainActionWaitingResult>('pendingActionWaitingResult')
  private onPendingActionWaitingResultPresent(payload: BrainActionWaitingResult): void {
    this.pulse(SignalType.ACTION_WAITING, payload);
  }

  @onDispositionPresent<BrainActionProgressResult>('pendingActionProgressResult')
  private onPendingActionProgressResultPresent(payload: BrainActionProgressResult): void {
    this.pulse(SignalType.ACTION_PROGRESS, payload);
  }

  @onDispositionPresent<BrainActionPendingResult>('pendingActionPendingResult')
  private onPendingActionPendingResultPresent(payload: BrainActionPendingResult): void {
    this.pulse(SignalType.ACTION_PENDING, payload);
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
