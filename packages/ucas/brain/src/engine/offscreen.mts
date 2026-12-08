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
import type { FrameWindowActionClosed, FrameWindowFrameReady } from '@nhiko/capability-frame-window/types';
import type { PageEvent } from '@nhiko/capability-interaction-page/types';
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
  BRAIN_DEFAULT_LANGUAGE,
  BRAIN_EVALUATE_TURN_PURPOSE,
  BRAIN_GOAL_TTL_MS,
  BRAIN_MAX_FLOW_STEPS,
  BRAIN_MAX_GOAL_ATTEMPTS,
  BRAIN_NOOP_TOOL_DESC,
  BRAIN_NOOP_TOOL_NAME,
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
  brainGetSessionPayloadSchema,
  brainMemorySyncedPayloadSchema,
  brainPlannedActionsResponseSchema,
  brainSetSyncPayloadSchema,
  brainTurnPayloadSchema,
  brainVisualEventResponseSchema,
} from '../schema.mjs';
import type {
  BrainAction,
  BrainActiveGoal,
  BrainBody,
  BrainCancelledResult,
  BrainCompletedResult,
  BrainDialogEntry,
  BrainFailedResult,
  BrainMemorySyncedPayload,
  BrainSignalCommand,
  BrainStepResultSummary,
  BrainSyncUpdatedResult,
  BrainTurnPayload,
  BrainVisualContext,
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
      LlmSignalType.STATUS,
      LlmSignalType.SESSION_CREATED,
      LlmSignalType.RESPONSE,
      LlmSignalType.ERROR,
      TaskPlannerSignalType.NEXT_BATCH,
      TaskPlannerSignalType.CONFIRMATION_REQUIRED,
      TaskPlannerSignalType.COMPLETED,
      TaskPlannerSignalType.CANCELLED,
      FrameWindowSignalType.FRAME_READY,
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
      { signal: FrameWindowSignalType.REGISTER_ACTION, type: FrameWindowDataType.REGISTER_ACTION_PAYLOAD, description: 'Bind assisted actionHash window in FrameWindow' },
      { signal: FrameWindowSignalType.INGEST, type: FrameWindowDataType.INGEST_PAYLOAD, description: 'Forward page event into FrameWindow' },
      { signal: FrameWindowSignalType.CANCEL, type: FrameWindowDataType.CANCEL_PAYLOAD, description: 'Cancel active FrameWindow timers' },
      { signal: ToolDispatcherSignalType.EXECUTE_BATCH, type: ToolDispatcherDataType.EXECUTE_BATCH_PAYLOAD, description: 'Execute tool batch' },
      { signal: ToolDispatcherSignalType.CANCEL, type: ToolDispatcherDataType.CANCEL_PAYLOAD, description: 'Cancel active tool calls' },
      { signal: ToolDispatcherSignalType.REFRESH_TOOLS, type: ToolDispatcherDataType.REFRESH_TOOLS_PAYLOAD, description: 'Refresh tool catalogs' },
      { signal: ToolDispatcherSignalType.CAPTURE_VISIBLE, type: ToolDispatcherDataType.CAPTURE_VISIBLE_PAYLOAD, description: 'Capture active viewport screenshot for frame analysis' },
      { signal: ToolDispatcherSignalType.GET_SESSION, type: ToolDispatcherDataType.GET_SESSION_PAYLOAD, description: 'Fetch NavigationSession' },
      { signal: ToolDispatcherSignalType.PUBLISH_CONFIRMATION, type: ToolDispatcherDataType.PUBLISH_CONFIRMATION_PAYLOAD, description: 'Publish confirmation prompt' },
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
    if (parsed.success && (!isSuspended || canResume)) {
      const turnPatch = this.buildIncomingTurnPatch(parsed.data);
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
    this.updateDisposition(patch);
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
    const patch = this.buildLlmErrorPatch(payload?.message ?? 'Brain LLM inference failed');
    this.updateDisposition(patch);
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
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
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
    const isPausedFlow = Boolean(this.body?.pausedGoal);
    if (payload && activeTurn && activeTurn.turnId === payload.taskId && !isPausedFlow) {
      const nextPatch = this.buildIdleOrNextWorkPatch(false);
      const session = this.resolveCurrentOrEmptySession();
      this.updateDisposition({
        ...nextPatch,
        pendingFrameWindowCommand: {
          signal: FrameWindowSignalType.CANCEL,
          payload: { reason: payload.reason ?? 'task_cancelled' },
        },
        pendingCancelledResult: {
          reason: payload.reason ?? 'cancelled',
          session,
          timestamp: Date.now(),
        },
      });
    }
  }

  private handleFrameWindowReady(signal: Signal): void {
    const frame = signal?.value as FrameWindowFrameReady | undefined;
    const isSuspended = Boolean(this.body?.isSuspended);
    if (frame && !isSuspended) {
      const patch = this.buildFrameReadyPatch(frame);
      this.updateDisposition(patch);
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
    const activeFrame = this.body?.activeVisualFrame;
    if (payload && activeFrame && payload.callId === activeFrame.frameId) {
      const patch = this.buildVisualCapturedPatch(activeFrame, payload);
      this.updateDisposition(patch);
    }
  }

  private handleToolVisualCaptureFailed(signal: Signal): void {
    const payload = signal?.value as ToolDispatcherVisualCaptureFailed | undefined;
    const activeFrame = this.body?.activeVisualFrame;
    if (payload && activeFrame && payload.callId === activeFrame.frameId) {
      const matchedGoal = this.resolveMatchingActiveGoal(activeFrame);
      const nextPatch = this.buildIdleOrNextWorkPatch();
      const failedPatch: Partial<BrainBody> = matchedGoal
        ? {
            pendingFailedResult: {
              requestId: matchedGoal.turnId,
              purpose: BRAIN_VISUAL_EVENT_PURPOSE,
              operation: 'capture_visible',
              message: payload.message || 'Visual validation capture failed',
              timestamp: Date.now(),
            },
          }
        : {};
      this.updateDisposition({
        ...nextPatch,
        ...failedPatch,
      });
    }
  }

  private handleToolPageChanged(signal: Signal): void {
    const event = signal?.value as NavigationPageChangedResult | undefined;
    if (event) {
      const isSuspended = Boolean(this.body?.isSuspended);
      const isHttpUrl = Boolean(event.url && /^https?:\/\//i.test(event.url));
      const loadEvent = !isSuspended && isHttpUrl ? this.buildPageChangedLoadEvent(event) : null;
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
        ...(event.session ? { navigationSession: event.session } : {}),
        ...(isSuspended ? {} : { pendingPageChangedResult: event }),
        ...framePatch,
      });
    }
  }

  private handleToolPageEvent(signal: Signal): void {
    const event = signal?.value as PageEvent | undefined;
    const isSuspended = Boolean(this.body?.isSuspended);
    if (event && !isSuspended) {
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
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        pendingTaskPlannerCommand: cmd,
      });
    }
  }

  private handleToolFailed(signal: Signal): void {
    const failed = signal?.value as ToolDispatcherFailed | undefined;
    if (failed) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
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

  private buildClearedPendingSlotsPatch(): Partial<BrainBody> {
    return {
      pendingLlmCommand: null,
      pendingTaskPlannerCommand: null,
      pendingToolCommand: null,
      pendingFrameWindowCommand: null,
      pendingCompletedResult: null,
      pendingPageChangedResult: null,
      pendingSessionUpdatedResult: null,
      pendingSyncUpdatedResult: null,
      pendingCancelledResult: null,
      pendingFailedResult: null,
    };
  }

  private buildPageChangedLoadEvent(event: NavigationPageChangedResult): PageEvent {
    const isAssisted = event.source === 'assisted' && Boolean(this.body?.activeGoal);
    const actionHash =
      isAssisted && this.body?.activeGoal
        ? this.body.activeGoal.actionHash
        : `nav_${event.timestamp}`;
    const title = event.title ?? event.url;
    return {
      eventId: `evt_nav_${event.timestamp}_${Math.random().toString(36).slice(2, 7)}`,
      eventType: 'load',
      origin: event.source === 'assisted' ? 'assisted' : 'user',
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

  private buildHardCancelPatch(
    reason: string,
    shouldSuspend: boolean,
    keepPersistent: boolean,
  ): Partial<BrainBody> {
    const hasActivePersistentWrite = Boolean(
      keepPersistent &&
        this.body?.taskPhase === 'executing' &&
        (this.body?.activePersistentStepIds?.length ?? 0) > 0,
    );
    const now = Date.now();
    const activeTurn = this.body?.activeTurn;
    const cleared = this.buildClearedPendingSlotsPatch();
    return {
      ...cleared,
      ...(shouldSuspend ? { isSuspended: true } : {}),
      llmMode: 'idle',
      activeVisualFrame: null,
      queuedVisualFrame: null,
      activeGoal: null,
      pausedGoal: null,
      activeActionHash: null,
      activeActionHashExpiresAt: null,
      pendingLlmCommand: { signal: LlmSignalType.CANCEL, payload: { reason, timestamp: now } },
      pendingFrameWindowCommand: { signal: FrameWindowSignalType.CANCEL, payload: { reason } },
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

  private buildBargeInPausePatch(reason: string, keepPersistent: boolean): Partial<BrainBody> {
    const now = Date.now();
    const activeTurn = this.body?.activeTurn;
    const activeGoal = this.body?.activeGoal ?? null;
    const nextPausedGoal = activeGoal ?? this.body?.pausedGoal ?? null;
    const isVisualInFlight = Boolean(
      this.body?.activeVisualFrame || this.body?.llmMode === 'visual_event',
    );
    const isExecuting = this.body?.taskPhase === 'executing';
    const hasActivePersistentWrite = Boolean(
      keepPersistent && isExecuting && (this.body?.activePersistentStepIds?.length ?? 0) > 0,
    );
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
    return {
      ...cleared,
      ...(isVisualInFlight
        ? {}
        : {
            llmMode: 'idle',
            pendingLlmCommand: { signal: LlmSignalType.CANCEL, payload: { reason, timestamp: now } },
          }),
      activeGoal: null,
      pausedGoal: nextPausedGoal,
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

  private buildSyntheticValidationFrame(closed: FrameWindowActionClosed): FrameWindowFrameReady {
    const currentUrl = this.body?.navigationSession?.currentUrl ?? '';
    const currentTitle = this.body?.navigationSession?.currentTitle ?? '';
    const tabId = this.body?.navigationSession?.currentTabId ?? 0;
    const fallbackRect = { x: 500, y: 500, left: 0, top: 0, width: 1000, height: 1000 };
    const syntheticEvent: PageEvent = {
      eventId: `evt_validate_${closed.actionHash}_${closed.timestamp}`,
      eventType: 'focus',
      actionHash: closed.actionHash,
      origin: closed.origin,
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
      timestamp: closed.timestamp,
    };
    return {
      frameId: `validate_${closed.actionHash}`,
      actionHash: closed.actionHash,
      origin: closed.origin,
      frameIndex: 1,
      maxFrames: 1,
      tabId: tabId ?? 0,
      url: currentUrl,
      title: currentTitle,
      viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
      primaryEvent: syntheticEvent,
      events: [],
      timestamp: closed.timestamp,
    };
  }

  private buildActionClosedPatch(closed: FrameWindowActionClosed): Partial<BrainBody> | null {
    const isEligible = Boolean(
      closed.reason !== 'cancelled' &&
        closed.framesEmitted === 0 &&
        !this.body?.isSuspended &&
        !this.body?.pausedGoal &&
        this.body?.taskPhase === 'validating' &&
        this.body?.activeGoal?.awaitingValidation === true &&
        this.body?.activeGoal?.actionHash === closed.actionHash,
    );
    const isBusyForCapture = Boolean(
      this.body?.activeVisualFrame || (this.body?.llmMode && this.body.llmMode !== 'idle'),
    );
    let patch: Partial<BrainBody> | null = null;
    if (isEligible && !isBusyForCapture) {
      const syntheticFrame = this.buildSyntheticValidationFrame(closed);
      patch = this.buildStartFrameValidationPatch(syntheticFrame);
    } else if (isEligible && isBusyForCapture) {
      const syntheticFrame = this.buildSyntheticValidationFrame(closed);
      const cleared = this.buildClearedPendingSlotsPatch();
      patch = {
        ...cleared,
        queuedVisualFrame: syntheticFrame,
      };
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

  private buildIncomingTurnPatch(turn: BrainTurnPayload): Partial<BrainBody> {
    const lang = turn.language?.trim() || this.body?.language || BRAIN_DEFAULT_LANGUAGE;
    const updatedDialogs = this.mergeTurnDialogs(turn);
    const busy = this.isBusy();
    const queue = [...(this.body?.pendingTurnQueue ?? [])];
    const hasTools = Object.keys(this.body?.toolsByName ?? {}).length > 0;
    let executionPatch: Partial<BrainBody>;
    if (busy || !hasTools) {
      const nextQueue =
        queue.length >= MAX_BRAIN_TURN_QUEUE
          ? [...queue.slice(-(MAX_BRAIN_TURN_QUEUE - 1)), turn]
          : [...queue, turn];
      const cleared = this.buildClearedPendingSlotsPatch();
      executionPatch = {
        ...cleared,
        pendingTurnQueue: nextQueue,
        ...(!busy && !hasTools
          ? {
              pendingToolCommand: {
                signal: ToolDispatcherSignalType.REFRESH_TOOLS,
                payload: { timestamp: Date.now() },
              },
            }
          : {}),
      };
    } else {
      executionPatch = this.buildStartPlanPatch(turn, turn.learnedMemories);
    }
    return {
      isSuspended: false,
      language: lang,
      ...(turn.requirements ? { lastRequirements: turn.requirements } : {}),
      ...(turn.learnedMemories !== undefined ? { learnedMemories: turn.learnedMemories } : {}),
      ...(turn.recalledMemoryIds !== undefined ? { recalledMemoryIds: turn.recalledMemoryIds } : {}),
      recentDialogs: updatedDialogs,
      ...executionPatch,
    };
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

  private buildStartPlanPatch(
    turn: BrainTurnPayload,
    learnedMemoriesOverride?: string,
  ): Partial<BrainBody> {
    const lang = turn.language?.trim() || this.body?.language || BRAIN_DEFAULT_LANGUAGE;
    const currentUrl = this.body?.navigationSession?.currentUrl ?? '';
    const hasHttpPage = Boolean(currentUrl && /^https?:\/\//i.test(currentUrl));
    const hasValidHash = this.hasValidActionHash(turn.actionHash, turn.actionHashExpiresAt);
    const tools = hasValidHash ? this.resolveToolsForLlm(hasHttpPage) : [];
    const toolNames = tools.map((tool) => tool.name).join(', ');
    const rulesText = JSON.stringify(BRAIN_PLAN_RULES, null, 2);
    const systemInstruction = [`sessionLanguage: ${lang}`, rulesText, `AuthorizedTOOLS: [${toolNames}]`].join('\n\n');
    const prompt = this.buildPlanPrompt(turn, learnedMemoriesOverride);
    const cleared = this.buildClearedPendingSlotsPatch();
    return {
      ...cleared,
      llmMode: 'turn_plan',
      taskPhase: 'planning',
      activeTurn: turn,
      activeGoal: null,
      pausedGoal: null,
      activeVisualFrame: null,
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
          useFreshClone: true,
          omitResponseConstraintInput: true,
        },
      },
    };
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
    const hasFreshVisual = Boolean(
      visualContext && (!currentUrl || !visualContext.url || visualContext.url === currentUrl),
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

  private buildStartFrameValidationPatch(frame: FrameWindowFrameReady): Partial<BrainBody> {
    let patch: Partial<BrainBody>;
    if (this.hasOpenHttpPage()) {
      const cleared = this.buildClearedPendingSlotsPatch();
      patch = {
        ...cleared,
        activeVisualFrame: frame,
        queuedVisualFrame: null,
      };
    } else {
      patch = this.buildVisualValidationInferPatch(frame, undefined);
    }
    return patch;
  }

  private buildFrameReadyPatch(frame: FrameWindowFrameReady): Partial<BrainBody> {
    const isLlmIdle = !this.body?.llmMode || this.body.llmMode === 'idle';
    const canCaptureNow = isLlmIdle && !this.body?.activeVisualFrame;
    let patch: Partial<BrainBody>;
    if (canCaptureNow) {
      patch = this.buildStartFrameValidationPatch(frame);
    } else {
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

  private resolveValidationToolsSummary(): string {
    const tools = Object.values(this.body?.toolsByName ?? {}).map((tool) => {
      const schema = tool.inputSchema as { properties?: Record<string, unknown> } | undefined;
      const propNames = Object.keys(schema?.properties ?? {});
      return { name: tool.name, args: propNames, description: tool.description };
    });
    return JSON.stringify(tools);
  }

  private isVisualFrameFresh(frame: FrameWindowFrameReady): boolean {
    const hasHttp = this.hasOpenHttpPage();
    let fresh = true;
    if (hasHttp || frame.url) {
      const session = this.body?.navigationSession;
      const currentTabId = session?.currentTabId ?? null;
      const isSameTab = !currentTabId || !frame.tabId || currentTabId === frame.tabId;
      const sessionMovedAfterFrame = Boolean(
        session?.currentUrl &&
          frame.url &&
          session.currentUrl !== frame.url &&
          (session.updatedAt ?? 0) > frame.timestamp,
      );
      fresh = isSameTab && !sessionMovedAfterFrame;
    }
    return fresh;
  }

  private buildVisualValidationInferPatch(
    frame: FrameWindowFrameReady,
    imageDataUrl?: string,
  ): Partial<BrainBody> {
    const lang = this.body?.language || BRAIN_DEFAULT_LANGUAGE;
    const rulesText = JSON.stringify(BRAIN_VISUAL_EVENT_RULES, null, 2);
    const matchedGoal = this.resolveMatchingActiveGoal(frame);
    const toolsBlock = matchedGoal
      ? `AuthorizedTOOLS: ${this.resolveValidationToolsSummary()}`
      : '';
    const systemInstruction = [`sessionLanguage: ${lang}`, rulesText, toolsBlock]
      .filter((part) => part.length > 0)
      .join('\n\n');
    const prompt = this.buildVisualEventPrompt(frame, matchedGoal);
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
          intent: LlmIntent.CONVERSATIONAL,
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
    const matchedGoal = this.resolveMatchingActiveGoal(frame);
    let patch: Partial<BrainBody>;
    if (isSuspended || !isFreshUrl) {
      const preserveForQueued =
        !isSuspended && !isFreshUrl && this.hasQueuedGoalValidationFrame(matchedGoal);
      const nextPatch = this.buildIdleOrNextWorkPatch(!matchedGoal || preserveForQueued);
      patch =
        !isSuspended && !isFreshUrl && matchedGoal && !preserveForQueued
          ? {
              ...nextPatch,
              pendingFailedResult: {
                requestId: matchedGoal.turnId,
                purpose: BRAIN_VISUAL_EVENT_PURPOSE,
                operation: 'visual_capture_stale',
                message: 'Visual validation frame became stale before inference.',
                timestamp: Date.now(),
              },
            }
          : nextPatch;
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

  private buildVisualEventPrompt(
    frame: FrameWindowFrameReady,
    matchedGoal: BrainActiveGoal | null,
  ): string {
    const now = Date.now();
    const currentDateTime = this.formatLocalIsoDateTime(now);
    const eventTypes = frame.events.map((evt) => evt.eventType);
    const lastStepResult = this.buildBoundedStepOutcome();
    const activeAim = this.resolvePromptActiveAim(matchedGoal);
    const scrollProgress = this.resolveFrameScrollProgress(frame);
    const goalPayload = matchedGoal
      ? {
          goal: matchedGoal.goal,
          attempt: matchedGoal.attempt,
          maxAttempts: matchedGoal.maxAttempts,
          lastActionsSummary: matchedGoal.lastActionsSummary,
        }
      : undefined;
    const framePayload = {
      dateNow: now,
      currentDateTime,
      ...(activeAim ? { activeAim } : {}),
      ...(goalPayload ? { activeGoal: goalPayload } : {}),
      ...(scrollProgress ? { scrollProgress } : {}),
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
    const isPlanMode = mode === 'turn_plan' || this.body?.taskPhase === 'planning';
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

  private buildGoalRetryPatch(
    goal: BrainActiveGoal,
    actions: BrainAction[],
    visualCache: BrainVisualContext,
  ): Partial<BrainBody> {
    const nextAttempt = goal.attempt + 1;
    const nextActionHash = `${goal.rootActionHash}:try_${nextAttempt}`;
    const nextTurnId = `${goal.turnId}_try_${nextAttempt}`;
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
      language: goal.language,
      actionHash: nextActionHash,
      rootActionHash: goal.rootActionHash,
      expiresAt: goal.expiresAt,
      attempt: nextAttempt,
      maxAttempts: goal.maxAttempts,
      actions,
    });
    return {
      ...commitPatch,
      activeTurn: nextTurn,
      lastVisualContext: visualCache,
    };
  }

  private resolveCompletedGoalPatch(
    matchedGoal: BrainActiveGoal | null,
    goalStatus: string,
  ): Record<string, unknown> {
    const passiveAim = this.body?.taskAim ?? null;
    let patch: Record<string, unknown> = {};
    if (matchedGoal) {
      patch = { goal: matchedGoal.goal, goalStatus, attempt: matchedGoal.attempt };
    } else if (passiveAim) {
      patch = { goal: passiveAim.description, goalStatus };
    }
    return patch;
  }

  private buildVisualCompletedPatch(
    frame: FrameWindowFrameReady,
    visualCache: BrainVisualContext | null,
    matchedGoal: BrainActiveGoal | null,
    goalStatus: string,
    isPausedPerception: boolean,
  ): Partial<BrainBody> {
    const allowPreserveGoal = !(matchedGoal && !isPausedPerception);
    const nextPatch = this.buildIdleOrNextWorkPatch(allowPreserveGoal);
    let patch: Partial<BrainBody> = nextPatch;
    if (visualCache && isPausedPerception) {
      patch = {
        ...nextPatch,
        lastVisualContext: visualCache,
      };
    }
    if (visualCache && !isPausedPerception) {
      const now = Date.now();
      const goalResultPatch = this.resolveCompletedGoalPatch(matchedGoal, goalStatus);
      patch = {
        ...nextPatch,
        lastVisualContext: visualCache,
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
            visualContext: visualCache.visualContext,
            target: frame.primaryEvent.target,
            elementsCount: visualCache.elements.length,
            ...goalResultPatch,
          },
          summary: visualCache.visualContext,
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
    return {
      ...nextPatch,
      pendingFailedResult: {
        requestId: matchedGoal.turnId,
        purpose: BRAIN_VISUAL_EVENT_PURPOSE,
        operation: 'visual_event_validation',
        message,
        timestamp: Date.now(),
      },
    };
  }

  private buildVisualInvalidOrStalePatch(
    matchedGoal: BrainActiveGoal,
    validated: ReturnType<typeof brainVisualEventResponseSchema.safeParse>,
  ): Partial<BrainBody> {
    const hasQueuedReplacement =
      validated.success && this.hasQueuedGoalValidationFrame(matchedGoal);
    let patch: Partial<BrainBody>;
    if (hasQueuedReplacement) {
      patch = this.buildIdleOrNextWorkPatch(true);
    } else {
      const failMessage = validated.success
        ? 'Visual validation frame became stale or lacked visual context.'
        : `Visual validation response invalid: ${validated.error.message}`;
      patch = this.buildVisualValidationFailedPatch(matchedGoal, failMessage);
    }
    return patch;
  }

  private buildVisualEventParsedPatch(
    frame: FrameWindowFrameReady,
    rawText: string,
  ): Partial<BrainBody> {
    const { validated, cache } = this.buildVisualContextCache(frame, rawText);
    const matchedGoal = this.resolveMatchingActiveGoal(frame);
    const isPausedPerception = Boolean(
      this.body?.pausedGoal && frame.actionHash === this.body.pausedGoal.actionHash,
    );
    const now = Date.now();
    const canRetryGoal = Boolean(
      matchedGoal &&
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
    const goalStatus = validated.success ? validated.data.goalStatus : 'none';
    let patch: Partial<BrainBody>;
    if (canRetryGoal && matchedGoal && cache && authorizedNext.length > 0) {
      patch = this.buildGoalRetryPatch(matchedGoal, authorizedNext, cache);
    } else if (matchedGoal && !isPausedPerception && (!validated.success || !cache)) {
      patch = this.buildVisualInvalidOrStalePatch(matchedGoal, validated);
    } else {
      patch = this.buildVisualCompletedPatch(
        frame,
        cache,
        matchedGoal,
        goalStatus,
        isPausedPerception,
      );
    }
    return patch;
  }

  private buildLlmErrorPatch(message: string): Partial<BrainBody> {
    const activeTurn = this.body?.activeTurn;
    const activeFrame = this.body?.activeVisualFrame;
    const isVisualMode = this.body?.llmMode === 'visual_event';
    const matchedGoal =
      isVisualMode && activeFrame
        ? this.resolveMatchingActiveGoal(activeFrame)
        : isVisualMode
          ? this.body?.activeGoal ?? null
          : null;
    const shouldFailVisualGoal = Boolean(isVisualMode && matchedGoal && !this.body?.pausedGoal);
    const nextPatch = this.buildIdleOrNextWorkPatch(!shouldFailVisualGoal);
    let patch: Partial<BrainBody> = nextPatch;
    if (!isVisualMode && activeTurn) {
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
    } else if (shouldFailVisualGoal && matchedGoal) {
      patch = {
        ...nextPatch,
        pendingFailedResult: {
          requestId: matchedGoal.turnId,
          purpose: BRAIN_VISUAL_EVENT_PURPOSE,
          operation: 'visual_llm_infer',
          message,
          timestamp: Date.now(),
        },
      };
    }
    return patch;
  }

  private buildPlanParsedPatch(turn: BrainTurnPayload, rawText: string): Partial<BrainBody> {
    let patch: Partial<BrainBody>;
    if (rawText.trim().length === 0) {
      const nextPatch = this.buildIdleOrNextWorkPatch();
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
    const confirmationSummary = desc?.requiresConfirmation
      ? `${tool} (${String(cleanArgs.collection ?? 'data')})`
      : `${tool} (${confirmArg ?? 'confirm'})`;
    return {
      id: `${taskId}_step_${index + 1}_${tool}`,
      action: tool,
      args: cleanArgs,
      mutex: desc?.domain ?? 'page',
      resource: desc?.resource ?? 'page',
      mutates: desc ? !desc.readOnly : true,
      persistOnCancel: Boolean(desc?.persistOnCancel),
      ...(explicitDelayMs !== undefined ? { delayMs: explicitDelayMs } : {}),
      ...(requiresConfirmation ? { requiresConfirmation: true, confirmationSummary } : {}),
    };
  }

  private buildExecutionCommitPatch(params: {
    turnId: string;
    goalText: string;
    goalContext?: string;
    language: string;
    actionHash: string;
    rootActionHash: string;
    expiresAt: number;
    attempt: number;
    maxAttempts: number;
    actions: BrainAction[];
  }): Partial<BrainBody> {
    const toolsByName = this.body?.toolsByName ?? {};
    const steps: TaskStep[] = params.actions.map((action, index) =>
      this.mapActionToTaskStep(action, index, params.turnId, params.actionHash),
    );
    const hasNavStep = steps.some((step) => toolsByName[step.action]?.domain === 'navigation');
    const hasPageInteractionStep = steps.some(
      (step) => toolsByName[step.action]?.domain === 'interaction-page',
    );
    const hasCommittedSteps = steps.length > 0;
    const currentTabId = this.body?.navigationSession?.currentTabId;
    const frameTabId =
      hasPageInteractionStep && !hasNavStep && typeof currentTabId === 'number' && currentTabId > 0
        ? currentTabId
        : undefined;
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
          goal: params.goalText,
          ...(params.goalContext ? { context: params.goalContext } : {}),
          language: params.language,
          rootActionHash: params.rootActionHash,
          actionHash: params.actionHash,
          expiresAt: params.expiresAt,
          attempt: params.attempt,
          maxAttempts: params.maxAttempts,
          lastActionsSummary,
          awaitingValidation: false,
          ...(frameTabId ? { frameTabId } : {}),
        }
      : null;
    const cleared = this.buildClearedPendingSlotsPatch();
    return {
      ...cleared,
      llmMode: 'idle',
      taskPhase: 'executing',
      activeGoal: nextActiveGoal,
      pausedGoal: null,
      activeVisualFrame: null,
      activeActionHash: null,
      activeActionHashExpiresAt: null,
      pendingTaskPlannerCommand: {
        signal: TaskPlannerSignalType.COMMIT,
        payload: { taskId: params.turnId, goal: params.goalText, steps },
      },
    };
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
    return {
      ...nextPatch,
      pendingCompletedResult: {
        requestId: turn.turnId,
        purpose: BRAIN_EVALUATE_TURN_PURPOSE,
        tool: 'none',
        args: {},
        result: { skipped: true },
        summary: '',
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
    let patch: Partial<BrainBody>;
    if (shouldValidate && activeGoal) {
      const currentTabId = this.body?.navigationSession?.currentTabId;
      const rearmTabId =
        typeof currentTabId === 'number' && currentTabId > 0 ? currentTabId : undefined;
      const cleared = this.buildClearedPendingSlotsPatch();
      patch = {
        ...cleared,
        llmMode: this.body?.llmMode ?? 'idle',
        taskPhase: 'validating',
        activeGoal: {
          ...activeGoal,
          awaitingValidation: true,
          ...(rearmTabId ? { frameTabId: rearmTabId } : {}),
        },
      };
    } else {
      const nextPatch = this.buildIdleOrNextWorkPatch(false);
      const hasPresentable = presentableResults.length > 0;
      const summaryText = hasPresentable
        ? presentableResults
            .map((item) => item.summary.trim())
            .filter((text) => text.length > 0)
            .join('\n')
        : (last?.summary?.trim() || 'Completed');
      const fallbackAction = payload.results[payload.results.length - 1]?.action ?? 'user-data';
      patch = {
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
    let patch: Partial<BrainBody>;
    if (allStepsFailed) {
      const nextPatch = this.buildIdleOrNextWorkPatch(false);
      const lastFailed = payload.results[payload.results.length - 1];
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
          timestamp: Date.now(),
        },
      };
    } else {
      patch = this.buildPlannerSuccessOrSkippedPatch(activeTurn, payload, purpose);
    }
    return patch;
  }

  private buildIdleOrNextWorkPatch(allowPreserveGoal: boolean = true): Partial<BrainBody> {
    const remainingTurns = [...(this.body?.pendingTurnQueue ?? [])];
    const nextTurn = remainingTurns.shift() ?? null;
    const queuedFrame = this.body?.queuedVisualFrame ?? null;
    const canDrainFrame = Boolean(!nextTurn && queuedFrame && !this.body?.isSuspended);
    const currentActiveGoal = this.body?.activeGoal ?? null;
    const preserveGoalForFrame = Boolean(
      allowPreserveGoal &&
        canDrainFrame &&
        queuedFrame &&
        currentActiveGoal &&
        queuedFrame.origin === 'assisted' &&
        queuedFrame.actionHash === currentActiveGoal.actionHash &&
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
    if (!nextTurn && canDrainFrame && queuedFrame) {
      const drainPatch = this.buildStartFrameValidationPatch(queuedFrame);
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
      activePhase === 'validating';
    const isLlmBusy = Boolean(this.body?.llmMode && this.body.llmMode !== 'idle');
    return isRunningPhase || isLlmBusy;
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
    const shouldRegister = !goal.awaitingValidation || !hasFrameInFlight;
    if (shouldRegister) {
      const tabPatch =
        typeof goal.frameTabId === 'number' && goal.frameTabId > 0
          ? { tabId: goal.frameTabId }
          : {};
      const now = Date.now();
      this.pulse(FrameWindowSignalType.REGISTER_ACTION, {
        actionHash: goal.actionHash,
        origin: 'assisted',
        ...tabPatch,
        timestamp: now,
      });
    }
  }

  @onDispositionPresent<FrameWindowFrameReady>('activeVisualFrame')
  private onActiveVisualFramePresent(frame: FrameWindowFrameReady): void {
    const shouldCapture = this.hasOpenHttpPage() && this.body?.llmMode !== 'visual_event';
    if (shouldCapture) {
      this.pulse(ToolDispatcherSignalType.CAPTURE_VISIBLE, { callId: frame.frameId });
    }
  }

  @onDispositionPresent<BrainSignalCommand>('pendingLlmCommand')
  private onPendingLlmCommandPresent(cmd: BrainSignalCommand): void {
    this.pulse(cmd.signal, cmd.payload);
  }

  @onDispositionPresent<BrainSignalCommand>('pendingTaskPlannerCommand')
  private onPendingTaskPlannerCommandPresent(cmd: BrainSignalCommand): void {
    this.pulse(cmd.signal, cmd.payload);
  }

  @onDispositionPresent<BrainSignalCommand>('pendingToolCommand')
  private onPendingToolCommandPresent(cmd: BrainSignalCommand): void {
    this.pulse(cmd.signal, cmd.payload);
  }

  @onDispositionPresent<BrainSignalCommand>('pendingFrameWindowCommand')
  private onPendingFrameWindowCommandPresent(cmd: BrainSignalCommand): void {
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
