import {
  type Cooky,
  type Disposition,
  type Signal,
  Uca,
  onDispositionPresent,
} from '@christian-marino-alvarez/uca-core';
import { dispatchStorageChanged, onStorageChanged } from '@nhiko/capability-communication/decorators';
import {
  Communication,
  DataType as CommunicationDataType,
  SignalType as CommunicationSignalType,
} from '@nhiko/capability-communication/engine/offscreen';
import { pageEventSchema } from '@nhiko/capability-interaction-page/schema';
import type { PageEvent } from '@nhiko/capability-interaction-page/types';
import {
  DataType as TaskPlannerDataType,
  SignalType as TaskPlannerSignalType,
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
  DataType as NavigationDataType,
  SignalType as NavigationSignalType,
} from '@nhiko/uca-navigation/constants';
import { OffscreenNavigationUca } from '@nhiko/uca-navigation/engine/offscreen';
import type {
  NavigationCancelPayload,
  NavigationCancelledResult,
  NavigationCompletedResult,
  NavigationExecutePayload,
  NavigationFailedResult,
  NavigationPageChangedResult,
  NavigationSessionUpdatedResult,
  NavigationToolName,
} from '@nhiko/uca-navigation/types';
import {
  DataType,
  SignalType,
  TOOL_DISPATCHER_AIM,
  TOOL_DISPATCHER_DEFAULT_LANGUAGE,
  TOOL_DISPATCHER_DOMAIN_CALL_EVENT_MAP,
  TOOL_DISPATCHER_DOMAIN_TOOL_EVENTS,
  TOOL_DISPATCHER_MAX_FLOW_STEPS,
  TOOL_DISPATCHER_MAX_KNOWN_SEARCH_ORIGINS,
  TOOL_DISPATCHER_STORAGE_EVENTS,
  TOOL_DISPATCHER_UCA_ID,
} from '../constants.mjs';
import {
  appendKnownSearchOrigin,
  buildActionDedupeKey,
  buildConfirmationRequiredRecord,
  computeIsPureNonVisualData,
  extractHttpOrigin,
  mapActionToTaskStep,
  mapActionsToTaskSteps,
  resolvePrimaryDomain,
} from '../helpers.mjs';
import {
  domainToolsCatalogSchema,
  toolDispatcherCancelPayloadSchema,
  toolDispatcherCaptureVisiblePayloadSchema,
  toolDispatcherConfirmationDecisionPayloadSchema,
  toolDispatcherConfirmationResponseSchema,
  toolDispatcherDispatchTaskPayloadSchema,
  toolDispatcherEnqueueToolPayloadSchema,
  toolDispatcherSealTaskPayloadSchema,
  toolDispatcherUserDataEventSchema,
  toolResultEnvelopeSchema,
} from '../schema.mjs';
import type {
  PublishedToolDescriptor,
  ToolDispatcherBody,
  ToolDispatcherConfirmationDecisionPayload,
  ToolDispatcherConfirmationRequired,
  ToolDispatcherConfirmationResolved,
  ToolDispatcherDispatchTaskPayload,
  ToolDispatcherEnqueueToolPayload,
  ToolDispatcherFailed,
  ToolDispatcherSealTaskPayload,
  ToolDispatcherSignalCommand,
  ToolDispatcherStepResultSummary,
  ToolDispatcherStorageCall,
  ToolDispatcherTaskCancelled,
  ToolDispatcherTaskCompleted,
  ToolDispatcherToolsUpdated,
  ToolDispatcherUserDataEvent,
  ToolDispatcherVisualCaptureFailed,
  ToolDispatcherVisualCaptured,
} from '../types.mjs';

export class OffscreenToolDispatcherUca extends Uca<ToolDispatcherBody> {
  static readonly __ID__ = TOOL_DISPATCHER_UCA_ID;
  static readonly AIM = TOOL_DISPATCHER_AIM;

  static override disposition: Disposition<ToolDispatcherBody> = {
    aim: {
      description: OffscreenToolDispatcherUca.AIM,
      body: {} as ToolDispatcherBody,
    },
    reactTo: [
      SignalType.DISPATCH_TASK,
      SignalType.ENQUEUE_TOOL,
      SignalType.SEAL_TASK,
      SignalType.CONFIRMATION_DECISION,
      SignalType.CANCEL,
      SignalType.REFRESH_TOOLS,
      SignalType.CAPTURE_VISIBLE,
      TaskPlannerSignalType.NEXT_BATCH,
      TaskPlannerSignalType.CONFIRMATION_REQUIRED,
      TaskPlannerSignalType.COMPLETED,
      TaskPlannerSignalType.CANCELLED,
      NavigationSignalType.COMPLETED,
      NavigationSignalType.PAGE_CHANGED,
      NavigationSignalType.SESSION_UPDATED,
      NavigationSignalType.CANCELLED,
      NavigationSignalType.FAILED,
      CommunicationSignalType.CHANGED,
    ],
    inputs: [
      {
        signal: SignalType.DISPATCH_TASK,
        type: DataType.DISPATCH_TASK_PAYLOAD,
        schema: toolDispatcherDispatchTaskPayloadSchema,
        description: 'Map and commit a bounded task action sequence into TaskPlanner',
        handler: OffscreenToolDispatcherUca.prototype.handleDispatchTask,
      },
      {
        signal: SignalType.ENQUEUE_TOOL,
        type: DataType.ENQUEUE_TOOL_PAYLOAD,
        schema: toolDispatcherEnqueueToolPayloadSchema,
        description: 'Incrementally validate, map, and enqueue a streamed tool into TaskPlanner',
        handler: OffscreenToolDispatcherUca.prototype.handleEnqueueTool,
      },
      {
        signal: SignalType.SEAL_TASK,
        type: DataType.SEAL_TASK_PAYLOAD,
        schema: toolDispatcherSealTaskPayloadSchema,
        description: 'Seal an open streamed task in TaskPlanner or complete immediately if empty',
        handler: OffscreenToolDispatcherUca.prototype.handleSealTask,
      },
      {
        signal: SignalType.CONFIRMATION_DECISION,
        type: DataType.CONFIRMATION_DECISION_PAYLOAD,
        schema: toolDispatcherConfirmationDecisionPayloadSchema,
        description: 'Apply a unified voice or UI confirmation decision against activeConfirmation',
        handler: OffscreenToolDispatcherUca.prototype.handleConfirmationDecision,
      },
      {
        signal: SignalType.CANCEL,
        type: DataType.CANCEL_PAYLOAD,
        schema: toolDispatcherCancelPayloadSchema,
        description: 'Cancel active task, tool, visual capture, confirmation, or navigation',
        handler: OffscreenToolDispatcherUca.prototype.handleCancel,
      },
      {
        signal: SignalType.REFRESH_TOOLS,
        type: DataType.REFRESH_TOOLS_PAYLOAD,
        description: 'Re-fetch domain *.tools catalogs from Session Storage',
        handler: OffscreenToolDispatcherUca.prototype.handleRefreshTools,
      },
      {
        signal: SignalType.CAPTURE_VISIBLE,
        type: DataType.CAPTURE_VISIBLE_PAYLOAD,
        schema: toolDispatcherCaptureVisiblePayloadSchema,
        description: 'Capture active visible tab screenshot via Navigation',
        handler: OffscreenToolDispatcherUca.prototype.handleCaptureVisible,
      },
      {
        signal: TaskPlannerSignalType.NEXT_BATCH,
        type: TaskPlannerDataType.NEXT_BATCH_PAYLOAD,
        description: 'Execute scheduled step batch emitted by OffscreenTaskPlanner',
        handler: OffscreenToolDispatcherUca.prototype.handleTaskPlannerNextBatch,
      },
      {
        signal: TaskPlannerSignalType.CONFIRMATION_REQUIRED,
        type: TaskPlannerDataType.CONFIRMATION_REQUIRED_PAYLOAD,
        description: 'Handle confirmation gate raised by OffscreenTaskPlanner',
        handler: OffscreenToolDispatcherUca.prototype.handleTaskPlannerConfirmationRequired,
      },
      {
        signal: TaskPlannerSignalType.COMPLETED,
        type: TaskPlannerDataType.COMPLETED_PAYLOAD,
        description: 'Emit aggregated task completion when OffscreenTaskPlanner drains',
        handler: OffscreenToolDispatcherUca.prototype.handleTaskPlannerCompleted,
      },
      {
        signal: TaskPlannerSignalType.CANCELLED,
        type: TaskPlannerDataType.CANCELLED_PAYLOAD,
        description: 'Handle task cancellation or confirmation timeout from OffscreenTaskPlanner',
        handler: OffscreenToolDispatcherUca.prototype.handleTaskPlannerCancelled,
      },
      {
        signal: NavigationSignalType.COMPLETED,
        type: NavigationDataType.COMPLETED_RESULT,
        description: 'Handle completed Navigation or capture_visible step',
        handler: OffscreenToolDispatcherUca.prototype.handleNavigationCompleted,
      },
      {
        signal: NavigationSignalType.PAGE_CHANGED,
        type: NavigationDataType.PAGE_CHANGED_RESULT,
        description: 'Forward navigation.page-changed events and cache NavigationSession',
        handler: OffscreenToolDispatcherUca.prototype.handleNavigationPageChanged,
      },
      {
        signal: NavigationSignalType.SESSION_UPDATED,
        type: NavigationDataType.SESSION_UPDATED_RESULT,
        description: 'Forward navigation.session-updated events and cache NavigationSession',
        handler: OffscreenToolDispatcherUca.prototype.handleNavigationSessionUpdated,
      },
      {
        signal: NavigationSignalType.CANCELLED,
        type: NavigationDataType.CANCELLED_RESULT,
        description: 'Report cancelled active Navigation step',
        handler: OffscreenToolDispatcherUca.prototype.handleNavigationCancelled,
      },
      {
        signal: NavigationSignalType.FAILED,
        type: NavigationDataType.FAILED_RESULT,
        description: 'Report failed Navigation or capture_visible step',
        handler: OffscreenToolDispatcherUca.prototype.handleNavigationFailed,
      },
      {
        signal: CommunicationSignalType.CHANGED,
        type: CommunicationDataType.CHANGED_PAYLOAD,
        description: 'Receive *.tools catalogs and cross-context *.result/*.error/*.event signals',
        handler: OffscreenToolDispatcherUca.prototype.handleCommunicationChanged,
      },
    ],
    outputs: [
      {
        signal: SignalType.TOOLS_UPDATED,
        type: DataType.TOOLS_UPDATED_RESULT,
        description: 'Emit discovered domainTools and flat toolsByName registry',
      },
      {
        signal: SignalType.TASK_COMPLETED,
        type: DataType.TASK_COMPLETED_RESULT,
        description: 'Emit aggregated TaskPlanner task completion with step summary',
      },
      {
        signal: SignalType.TASK_CANCELLED,
        type: DataType.TASK_CANCELLED_RESULT,
        description: 'Emit TaskPlanner cancellation summary',
      },
      {
        signal: SignalType.CONFIRMATION_REQUIRED,
        type: DataType.CONFIRMATION_REQUIRED_RESULT,
        description: 'Emit localized confirmation prompt to Brain/Assistant',
      },
      {
        signal: SignalType.CONFIRMATION_RESOLVED,
        type: DataType.CONFIRMATION_RESOLVED_RESULT,
        description: 'Emit single confirmation resolution status (approved/rejected/expired/cancelled)',
      },
      {
        signal: SignalType.VISUAL_CAPTURED,
        type: DataType.VISUAL_CAPTURED_RESULT,
        description: 'Emit captured viewport screenshot data URL',
      },
      {
        signal: SignalType.VISUAL_CAPTURE_FAILED,
        type: DataType.VISUAL_CAPTURE_FAILED_RESULT,
        description: 'Emit visual capture failure notice',
      },
      {
        signal: SignalType.PAGE_CHANGED,
        type: DataType.PAGE_CHANGED_RESULT,
        description: 'Forward browser navigation.page-changed event',
      },
      {
        signal: SignalType.PAGE_EVENT,
        type: DataType.PAGE_EVENT_RESULT,
        description: 'Forward unified interaction.page.event and user-data.event triggers',
      },
      {
        signal: SignalType.SESSION_UPDATED,
        type: DataType.SESSION_UPDATED_RESULT,
        description: 'Forward NavigationSession snapshot updates',
      },
      {
        signal: SignalType.FAILED,
        type: DataType.FAILED_RESULT,
        description: 'Emit unattached navigation failure notice',
      },
      {
        signal: TaskPlannerSignalType.COMMIT,
        type: TaskPlannerDataType.COMMIT_PAYLOAD,
        description: 'Commit mapped task steps to OffscreenTaskPlanner',
      },
      {
        signal: TaskPlannerSignalType.ENQUEUE,
        type: TaskPlannerDataType.ENQUEUE_PAYLOAD,
        description: 'Enqueue a streamed step into OffscreenTaskPlanner',
      },
      {
        signal: TaskPlannerSignalType.SEAL,
        type: TaskPlannerDataType.SEAL_PAYLOAD,
        description: 'Seal an open streamed task in OffscreenTaskPlanner',
      },
      {
        signal: TaskPlannerSignalType.RECORD_RESULT,
        type: TaskPlannerDataType.RECORD_RESULT_PAYLOAD,
        description: 'Report settled step execution result to OffscreenTaskPlanner',
      },
      {
        signal: TaskPlannerSignalType.CANCEL,
        type: TaskPlannerDataType.CANCEL_PAYLOAD,
        description: 'Cancel active task inside OffscreenTaskPlanner',
      },
      {
        signal: TaskPlannerSignalType.CONFIRM,
        type: TaskPlannerDataType.CONFIRM_PAYLOAD,
        description: 'Approve active confirmation gate in OffscreenTaskPlanner',
      },
      {
        signal: TaskPlannerSignalType.REJECT,
        type: TaskPlannerDataType.REJECT_PAYLOAD,
        description: 'Reject active confirmation gate in OffscreenTaskPlanner',
      },
      {
        signal: NavigationSignalType.EXECUTE,
        type: NavigationDataType.EXECUTE_PAYLOAD,
        description: 'Execute Navigation primitive via OffscreenNavigationUca',
      },
      {
        signal: NavigationSignalType.CANCEL,
        type: NavigationDataType.CANCEL_PAYLOAD,
        description: 'Cancel active Navigation command',
      },
      {
        signal: CommunicationSignalType.GET,
        type: CommunicationDataType.GET_PAYLOAD,
        description: 'Fetch published *.tools catalogs from Session Storage',
      },
      {
        signal: CommunicationSignalType.SET,
        type: CommunicationDataType.SET_PAYLOAD,
        description: 'Publish *.call and confirmation envelopes to Session Storage',
      },
    ],
  };

  public constructor(id: string = OffscreenToolDispatcherUca.__ID__) {
    super(id);
  }

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Communication, { source: `${this.id}:${Communication.__ID__}` }),
      this.addToCatalog(OffscreenNavigationUca, {
        source: `${this.id}:${OffscreenNavigationUca.__ID__}`,
      }),
      this.addToCatalog(OffscreenTaskPlanner, {
        source: `${this.id}:${OffscreenTaskPlanner.__ID__}`,
      }),
    ];
  }

  protected override onReady(): void {
    const cleared = this.buildClearedPendingSlotsPatch();
    const timestamp = Date.now();
    const patch: Partial<ToolDispatcherBody> = {
      ...cleared,
      ready: true,
      pendingToolsFetch: { events: [...TOOL_DISPATCHER_DOMAIN_TOOL_EVENTS], timestamp },
    };
    this.updateDisposition(patch);
  }

  private handleDispatchTask(signal: Signal): void {
    const parsed = toolDispatcherDispatchTaskPayloadSchema.safeParse(signal?.value);
    const patch = parsed.success ? this.buildDispatchTaskPatch(parsed.data) : null;
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private handleEnqueueTool(signal: Signal): void {
    const parsed = toolDispatcherEnqueueToolPayloadSchema.safeParse(signal?.value);
    const patch = parsed.success ? this.buildEnqueueToolPatch(parsed.data) : null;
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private handleSealTask(signal: Signal): void {
    const parsed = toolDispatcherSealTaskPayloadSchema.safeParse(signal?.value);
    const patch = parsed.success ? this.buildSealTaskPatch(parsed.data) : null;
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private handleConfirmationDecision(signal: Signal): void {
    const parsed = toolDispatcherConfirmationDecisionPayloadSchema.safeParse(signal?.value);
    const patch = parsed.success ? this.buildConfirmationDecisionPatch(parsed.data) : null;
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private handleCancel(signal: Signal): void {
    const patch = this.buildCancelPatch(signal?.value);
    this.updateDisposition(patch);
  }

  private handleRefreshTools(_signal: Signal): void {
    const cleared = this.buildClearedPendingSlotsPatch();
    const timestamp = Date.now();
    const patch: Partial<ToolDispatcherBody> = {
      ...cleared,
      pendingToolsFetch: { events: [...TOOL_DISPATCHER_DOMAIN_TOOL_EVENTS], timestamp },
    };
    this.updateDisposition(patch);
  }

  private handleCaptureVisible(signal: Signal): void {
    const parsed = toolDispatcherCaptureVisiblePayloadSchema.safeParse(signal?.value);
    const patch = parsed.success ? this.buildCaptureVisiblePatch(parsed.data.callId) : null;
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private handleTaskPlannerNextBatch(signal: Signal): void {
    const batch = signal?.value as TaskPlannerNextBatch | undefined;
    const isActiveTask = Boolean(batch?.taskId && batch.taskId === this.body?.activeTaskId);
    const patch =
      isActiveTask && batch ? this.buildExecuteBatchPatch(batch.taskId, batch.steps) : null;
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private handleTaskPlannerConfirmationRequired(signal: Signal): void {
    const required = signal?.value as TaskPlannerConfirmationRequired | undefined;
    const patch = required ? this.buildTaskPlannerConfirmationRequiredPatch(required) : null;
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private handleTaskPlannerCompleted(signal: Signal): void {
    const completed = signal?.value as TaskPlannerCompleted | undefined;
    const patch = completed ? this.buildTaskPlannerCompletedPatch(completed) : null;
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private handleTaskPlannerCancelled(signal: Signal): void {
    const cancelled = signal?.value as TaskPlannerCancelled | undefined;
    const patch = cancelled ? this.buildTaskPlannerCancelledPatch(cancelled) : null;
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private handleNavigationCompleted(signal: Signal): void {
    const completed = signal?.value as NavigationCompletedResult | undefined;
    const patch = completed ? this.buildNavigationCompletedPatch(completed) : null;
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private handleNavigationPageChanged(signal: Signal): void {
    const event = signal?.value as NavigationPageChangedResult | undefined;
    if (event) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const nextUrl = event.url || event.session?.currentUrl;
      const searchOriginPatch = this.buildSearchOriginCapturePatch(nextUrl);
      const patch: Partial<ToolDispatcherBody> = {
        ...cleared,
        ...searchOriginPatch,
        ...(event.session ? { navigationSession: event.session } : {}),
        pendingPageChanged: event,
      };
      this.updateDisposition(patch);
    }
  }

  private handleNavigationSessionUpdated(signal: Signal): void {
    const updated = signal?.value as NavigationSessionUpdatedResult | undefined;
    if (updated?.session) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const searchOriginPatch = this.buildSearchOriginCapturePatch(updated.session.currentUrl);
      const patch: Partial<ToolDispatcherBody> = {
        ...cleared,
        ...searchOriginPatch,
        navigationSession: updated.session,
        pendingSessionUpdated: updated,
      };
      this.updateDisposition(patch);
    }
  }

  private handleNavigationCancelled(signal: Signal): void {
    const cancelled = signal?.value as NavigationCancelledResult | undefined;
    const patch = cancelled ? this.buildNavigationCancelledPatch(cancelled) : null;
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private handleNavigationFailed(signal: Signal): void {
    const failed = signal?.value as NavigationFailedResult | undefined;
    const patch = failed ? this.buildNavigationFailedPatch(failed) : null;
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private handleCommunicationChanged(signal: Signal): void {
    dispatchStorageChanged(this, signal);
  }

  private buildClearedPendingSlotsPatch(): Partial<ToolDispatcherBody> {
    return {
      pendingToolsFetch: null,
      pendingStorageDispatch: null,
      pendingNavigationExecute: null,
      pendingNavigationCancel: null,
      pendingTaskPlannerCommand: null,
      pendingToolsUpdated: null,
      pendingTaskCompleted: null,
      pendingTaskCancelled: null,
      pendingConfirmationRequired: null,
      pendingConfirmationResolved: null,
      pendingVisualCaptured: null,
      pendingVisualCaptureFailed: null,
      pendingPageChanged: null,
      pendingPageEvent: null,
      pendingSessionUpdated: null,
      pendingFailed: null,
    };
  }

  private isNavigationDescriptor(desc?: PublishedToolDescriptor): boolean {
    return desc?.domain === 'navigation' || desc?.executor === 'navigation';
  }

  private buildCaptureVisiblePatch(callId: string): Partial<ToolDispatcherBody> {
    const cleared = this.buildClearedPendingSlotsPatch();
    return {
      ...cleared,
      activeVisualCaptureCallId: callId,
      pendingNavigationExecute: {
        requestId: callId,
        tool: 'capture_visible',
        args: { format: 'jpeg', quality: 65 },
      },
    };
  }

  private buildSearchOriginCapturePatch(rawUrl?: string | null): Partial<ToolDispatcherBody> {
    const isAwaiting = this.body?.awaitingSearchOriginCapture === true;
    const previousUrl = this.body?.navigationSession?.currentUrl?.trim() ?? '';
    const candidateUrl = rawUrl?.trim() ?? '';
    const origin = extractHttpOrigin(candidateUrl);
    const isNewHttpUrl = Boolean(origin && candidateUrl !== previousUrl);
    let patch: Partial<ToolDispatcherBody> = {};
    if (isAwaiting && isNewHttpUrl && origin) {
      const existing = this.body?.knownSearchEngineOrigins ?? [];
      const nextOrigins = appendKnownSearchOrigin(
        existing,
        origin,
        TOOL_DISPATCHER_MAX_KNOWN_SEARCH_ORIGINS,
      );
      patch = {
        knownSearchEngineOrigins: nextOrigins,
        awaitingSearchOriginCapture: false,
      };
    }
    return patch;
  }

  private buildDispatchTaskPatch(
    payload: ToolDispatcherDispatchTaskPayload,
  ): Partial<ToolDispatcherBody> {
    const toolsByName = this.body?.toolsByName ?? {};
    const activeLanguage = payload.language?.trim() || TOOL_DISPATCHER_DEFAULT_LANGUAGE;
    const activeActionHash = payload.actionHash?.trim() || null;
    const activeStepAim = payload.stepAim?.trim() || null;
    const currentUrl = this.body?.navigationSession?.currentUrl ?? null;
    const knownSearchEngineOrigins = this.body?.knownSearchEngineOrigins ?? [];
    const mapped = mapActionsToTaskSteps({
      taskId: payload.taskId,
      goal: payload.goal,
      stepAim: activeStepAim,
      actionHash: activeActionHash,
      actions: payload.actions,
      toolsByName,
      currentUrl,
      knownSearchEngineOrigins,
    });
    const cleared = this.buildClearedPendingSlotsPatch();
    return {
      ...cleared,
      activeTaskId: payload.taskId,
      activeLanguage,
      activeActionHash,
      activeGoalText: payload.goal,
      activeStepAim,
      activeStepCounter: mapped.steps.length,
      activeSeenIdempotentKeys: mapped.seenIdempotentKeys,
      lastStepResult: null,
      activeConfirmation: null,
      pendingTaskPlannerCommand: {
        signal: TaskPlannerSignalType.COMMIT,
        payload: {
          taskId: payload.taskId,
          goal: payload.goal,
          steps: mapped.steps,
        },
      },
    };
  }

  private buildEnqueueToolPatch(
    payload: ToolDispatcherEnqueueToolPayload,
  ): Partial<ToolDispatcherBody> {
    const isSameTask = payload.taskId === this.body?.activeTaskId;
    const baseCounter = isSameTask ? (this.body?.activeStepCounter ?? 0) : 0;
    const baseSeenKeys = isSameTask ? (this.body?.activeSeenIdempotentKeys ?? []) : [];
    const activeLanguage =
      payload.language?.trim() ||
      (isSameTask ? this.body?.activeLanguage : undefined) ||
      TOOL_DISPATCHER_DEFAULT_LANGUAGE;
    const activeActionHash =
      payload.actionHash?.trim() || (isSameTask ? (this.body?.activeActionHash ?? null) : null);
    const activeGoalText =
      payload.goal || (isSameTask ? (this.body?.activeGoalText ?? '') : '');
    const activeStepAim =
      payload.stepAim?.trim() || (isSameTask ? (this.body?.activeStepAim ?? null) : null);

    const toolsByName = this.body?.toolsByName ?? {};
    const desc = toolsByName[payload.tool];
    const withinLimit = baseCounter < TOOL_DISPATCHER_MAX_FLOW_STEPS;
    const dedupeKey =
      desc?.dedupeInPlan === true ? buildActionDedupeKey(payload.tool, payload.args) : null;
    const isDuplicate = Boolean(dedupeKey && baseSeenKeys.includes(dedupeKey));
    const allowed = Boolean(desc) && withinLimit && !isDuplicate;

    let nextCounter = baseCounter;
    let nextSeenKeys = baseSeenKeys;
    let plannerCommand: ToolDispatcherSignalCommand | null = null;
    if (allowed && desc) {
      nextCounter = baseCounter + 1;
      nextSeenKeys = dedupeKey ? [...baseSeenKeys, dedupeKey] : baseSeenKeys;
      const currentUrl = this.body?.navigationSession?.currentUrl ?? null;
      const knownSearchEngineOrigins = this.body?.knownSearchEngineOrigins ?? [];
      const step = mapActionToTaskStep({
        taskId: payload.taskId,
        stepNumber: nextCounter,
        goal: activeGoalText,
        stepAim: activeStepAim,
        actionHash: activeActionHash,
        action: { tool: payload.tool, args: payload.args },
        desc,
        currentUrl,
        knownSearchEngineOrigins,
      });
      plannerCommand = {
        signal: TaskPlannerSignalType.ENQUEUE,
        payload: {
          taskId: payload.taskId,
          goal: activeGoalText,
          step,
        },
      };
    }

    const cleared = this.buildClearedPendingSlotsPatch();
    return {
      ...cleared,
      activeTaskId: payload.taskId,
      activeLanguage,
      activeActionHash,
      activeGoalText,
      activeStepAim,
      activeStepCounter: nextCounter,
      activeSeenIdempotentKeys: nextSeenKeys,
      ...(isSameTask ? {} : { lastStepResult: null, activeConfirmation: null }),
      ...(plannerCommand ? { pendingTaskPlannerCommand: plannerCommand } : {}),
    };
  }

  private buildSealTaskPatch(
    payload: ToolDispatcherSealTaskPayload,
  ): Partial<ToolDispatcherBody> | null {
    const isActiveTask = payload.taskId === this.body?.activeTaskId;
    let patch: Partial<ToolDispatcherBody> | null = null;
    if (isActiveTask) {
      const stepCounter = this.body?.activeStepCounter ?? 0;
      const cleared = this.buildClearedPendingSlotsPatch();
      const timestamp = Date.now();
      const goalText = payload.goal ?? this.body?.activeGoalText ?? '';
      patch =
        stepCounter === 0
          ? {
              ...cleared,
              activeTaskId: null,
              activeActionHash: null,
              activeGoalText: null,
              activeStepAim: null,
              activeStepCounter: 0,
              activeSeenIdempotentKeys: [],
              lastStepResult: null,
              activeConfirmation: null,
              pendingTaskCompleted: {
                taskId: payload.taskId,
                goal: goalText,
                status: 'empty',
                results: [],
                lastStepResult: null,
                isPureNonVisualData: false,
                timestamp,
              },
            }
          : {
              ...cleared,
              pendingTaskPlannerCommand: {
                signal: TaskPlannerSignalType.SEAL,
                payload: { taskId: payload.taskId },
              },
            };
    }
    return patch;
  }

  private buildCancelConfirmationFields(
    activeConf: ToolDispatcherConfirmationRequired,
    reason: string,
    timestamp: number,
  ): Partial<ToolDispatcherBody> {
    return {
      activeConfirmation: null,
      pendingStorageDispatch: {
        event: TOOL_DISPATCHER_STORAGE_EVENTS.CONFIRMATION_REQUIRED,
        value: {
          cleared: true,
          confirmationId: activeConf.confirmationId,
          timestamp,
        },
      },
      pendingConfirmationResolved: {
        taskId: activeConf.taskId,
        confirmationId: activeConf.confirmationId,
        status: 'cancelled',
        reason,
        timestamp,
      },
    };
  }

  private buildCancelPatch(rawPayload: unknown): Partial<ToolDispatcherBody> {
    const parsed = toolDispatcherCancelPayloadSchema.safeParse(rawPayload);
    const reason = parsed.success ? (parsed.data?.reason ?? 'cancelled') : 'cancelled';
    const keepPersistent = Boolean(parsed.success && parsed.data?.keepPersistent);
    const activeTaskId = this.body?.activeTaskId ?? null;
    const activeStorage = this.body?.activeStorageCall ?? null;
    const activeDesc = activeStorage ? this.body?.toolsByName?.[activeStorage.tool] : undefined;
    const preserveActiveWrite = Boolean(
      keepPersistent && activeStorage && activeDesc?.persistOnCancel === true && activeTaskId,
    );
    const nextCancelledIds = preserveActiveWrite
      ? (this.body?.cancelledCallIds ?? [])
      : this.collectCancellableCallIds();
    const activeConf = this.body?.activeConfirmation ?? null;
    const timestamp = Date.now();
    const cleared = this.buildClearedPendingSlotsPatch();
    const confFields = activeConf
      ? this.buildCancelConfirmationFields(activeConf, reason, timestamp)
      : {};
    const hasTaskInPlanner = Boolean(
      this.body?.activeStepCounter ||
        activeConf ||
        activeStorage ||
        this.body?.activeNavigationStep,
    );
    const clearOrphanTask =
      !preserveActiveWrite && !hasTaskInPlanner
        ? {
            activeTaskId: null,
            activeActionHash: null,
            activeGoalText: null,
            activeStepAim: null,
            activeStepCounter: 0,
            activeSeenIdempotentKeys: [],
            lastStepResult: null,
          }
        : {};
    const isCancellingSearch = this.body?.activeNavigationStep?.tool === 'search';
    return {
      ...cleared,
      ...confFields,
      ...clearOrphanTask,
      ...(isCancellingSearch ? { awaitingSearchOriginCapture: false } : {}),
      activeNavigationStep: null,
      activeVisualCaptureCallId: null,
      pendingNavigationCancel: { reason },
      pendingTaskPlannerCommand: {
        signal: TaskPlannerSignalType.CANCEL,
        payload: {
          ...(activeTaskId ? { taskId: activeTaskId } : {}),
          reason,
          keepPersistent: preserveActiveWrite,
        },
      },
      cancelledCallIds: nextCancelledIds,
      ...(preserveActiveWrite
        ? { pendingStorageQueue: [] }
        : { activeStorageCall: null, pendingStorageQueue: [] }),
    };
  }

  private buildStorageCallFromStep(
    taskId: string,
    step: TaskStep,
    desc: PublishedToolDescriptor | undefined,
    sessionTabId: number | null | undefined,
    timestamp: number,
  ): ToolDispatcherStorageCall {
    const domain = desc?.domain && desc.domain !== 'navigation' ? desc.domain : 'interaction-page';
    const event = TOOL_DISPATCHER_DOMAIN_CALL_EVENT_MAP[domain];
    const shouldInjectTab =
      domain === 'interaction-page' &&
      typeof step.args.tabId !== 'number' &&
      typeof sessionTabId === 'number';
    const resolvedArgs = shouldInjectTab ? { ...step.args, tabId: sessionTabId } : step.args;
    return {
      taskId,
      callId: step.id,
      stepId: step.id,
      domain,
      event,
      tool: step.action,
      args: resolvedArgs,
      timestamp,
    };
  }

  private buildExecuteBatchPatch(taskId: string, steps: TaskStep[]): Partial<ToolDispatcherBody> {
    const toolsByName = this.body?.toolsByName ?? {};
    const navStep = steps.find((step) => this.isNavigationDescriptor(toolsByName[step.action]));
    const sessionTabId = this.body?.navigationSession?.currentTabId;
    const timestamp = Date.now();
    const storageDispatches: ToolDispatcherStorageCall[] = [];
    for (const step of steps) {
      const desc = toolsByName[step.action];
      if (!this.isNavigationDescriptor(desc)) {
        const call = this.buildStorageCallFromStep(taskId, step, desc, sessionTabId, timestamp);
        storageDispatches.push(call);
      }
    }
    const activeStorage = this.body?.activeStorageCall ?? null;
    const queue = [...(this.body?.pendingStorageQueue ?? []), ...storageDispatches];
    const promoted = !activeStorage ? (queue.shift() ?? null) : activeStorage;
    const shouldDispatchStorage = Boolean(!activeStorage && promoted);
    const cleared = this.buildClearedPendingSlotsPatch();
    return {
      ...cleared,
      activeTaskId: taskId,
      ...(navStep
        ? {
            ...(navStep.action === 'search' ? { awaitingSearchOriginCapture: true } : {}),
            activeNavigationStep: {
              taskId,
              stepId: navStep.id,
              tool: navStep.action,
              args: navStep.args,
            },
            pendingNavigationExecute: {
              requestId: navStep.id,
              tool: navStep.action as NavigationToolName,
              args: navStep.args,
            },
          }
        : {}),
      ...(storageDispatches.length > 0
        ? { activeStorageCall: promoted, pendingStorageQueue: queue }
        : {}),
      ...(shouldDispatchStorage && promoted
        ? {
            pendingStorageDispatch: {
              event: promoted.event,
              value: {
                callId: promoted.callId,
                tool: promoted.tool,
                name: promoted.tool,
                args: promoted.args,
              },
            },
          }
        : {}),
    };
  }

  private buildRecordResultCommand(params: {
    taskId: string;
    stepId: string;
    action: string;
    ok: boolean;
    summary: string;
    data: Record<string, unknown>;
    hasPresentableOutput: boolean;
  }): ToolDispatcherSignalCommand {
    return {
      signal: TaskPlannerSignalType.RECORD_RESULT,
      payload: {
        taskId: params.taskId,
        stepId: params.stepId,
        action: params.action,
        ok: params.ok,
        summary: params.summary,
        data: params.data,
        hasPresentableOutput: params.hasPresentableOutput,
      },
    };
  }

  private buildTaskPlannerConfirmationRequiredPatch(
    required: TaskPlannerConfirmationRequired,
  ): Partial<ToolDispatcherBody> | null {
    const isActiveTask = Boolean(
      this.body?.activeTaskId && required.taskId === this.body.activeTaskId,
    );
    let patch: Partial<ToolDispatcherBody> | null = null;
    if (isActiveTask) {
      const language = this.body?.activeLanguage || TOOL_DISPATCHER_DEFAULT_LANGUAGE;
      const record = buildConfirmationRequiredRecord({
        taskId: required.taskId,
        confirmationId: required.confirmationId,
        rawTitle: required.title,
        rawSummary: required.summary,
        goal: required.goal,
        stepAim: this.body?.activeStepAim ?? null,
        goalText: this.body?.activeGoalText ?? null,
        language,
        expiresAt: required.expiresAt,
        timestamp: required.timestamp,
      });
      const cleared = this.buildClearedPendingSlotsPatch();
      patch = {
        ...cleared,
        activeConfirmation: record,
        pendingStorageDispatch: {
          event: TOOL_DISPATCHER_STORAGE_EVENTS.CONFIRMATION_REQUIRED,
          value: record as unknown as Record<string, unknown>,
        },
        pendingConfirmationRequired: record,
      };
    }
    return patch;
  }

  private buildConfirmationDecisionPatch(
    decision: ToolDispatcherConfirmationDecisionPayload,
  ): Partial<ToolDispatcherBody> | null {
    const activeConf = this.body?.activeConfirmation ?? null;
    const matches = Boolean(
      activeConf &&
        activeConf.taskId === decision.taskId &&
        activeConf.confirmationId === decision.confirmationId,
    );
    let patch: Partial<ToolDispatcherBody> | null = null;
    if (matches) {
      const timestamp = decision.timestamp ?? Date.now();
      const cleared = this.buildClearedPendingSlotsPatch();
      const plannerSignal = decision.approved
        ? TaskPlannerSignalType.CONFIRM
        : TaskPlannerSignalType.REJECT;
      const plannerPayload: Record<string, unknown> = {
        taskId: decision.taskId,
        confirmationId: decision.confirmationId,
        ...(!decision.approved && decision.reason ? { reason: decision.reason } : {}),
      };
      const resolvedStatus: ToolDispatcherConfirmationResolved['status'] = decision.approved
        ? 'approved'
        : 'rejected';
      patch = {
        ...cleared,
        activeConfirmation: null,
        pendingStorageDispatch: {
          event: TOOL_DISPATCHER_STORAGE_EVENTS.CONFIRMATION_REQUIRED,
          value: {
            cleared: true,
            confirmationId: decision.confirmationId,
            timestamp,
          },
        },
        pendingTaskPlannerCommand: {
          signal: plannerSignal,
          payload: plannerPayload,
        },
        pendingConfirmationResolved: {
          taskId: decision.taskId,
          confirmationId: decision.confirmationId,
          status: resolvedStatus,
          ...(decision.reason ? { reason: decision.reason } : {}),
          timestamp,
        },
      };
    }
    return patch;
  }

  private buildTaskPlannerCompletedPatch(
    completed: TaskPlannerCompleted,
  ): Partial<ToolDispatcherBody> | null {
    const isActiveTask = Boolean(
      this.body?.activeTaskId && completed.taskId === this.body.activeTaskId,
    );
    let patch: Partial<ToolDispatcherBody> | null = null;
    if (isActiveTask) {
      const toolsByName = this.body?.toolsByName ?? {};
      const lastStepResult = this.body?.lastStepResult ?? null;
      const isPureNonVisualData = computeIsPureNonVisualData(completed.results, toolsByName);
      const primaryDomain = resolvePrimaryDomain(lastStepResult, completed.results, toolsByName);
      const cleared = this.buildClearedPendingSlotsPatch();
      patch = {
        ...cleared,
        activeTaskId: null,
        activeActionHash: null,
        activeGoalText: null,
        activeStepAim: null,
        activeStepCounter: 0,
        activeSeenIdempotentKeys: [],
        lastStepResult: null,
        activeConfirmation: null,
        pendingTaskCompleted: {
          taskId: completed.taskId,
          goal: completed.goal,
          status: completed.status,
          results: completed.results,
          lastStepResult,
          isPureNonVisualData,
          ...(primaryDomain ? { primaryDomain } : {}),
          timestamp: completed.timestamp,
        },
      };
    }
    return patch;
  }

  private buildTaskPlannerCancelledPatch(
    cancelled: TaskPlannerCancelled,
  ): Partial<ToolDispatcherBody> | null {
    const activeTaskId = this.body?.activeTaskId ?? null;
    const activeConf = this.body?.activeConfirmation ?? null;
    const matchesTask = Boolean(activeTaskId && cancelled.taskId === activeTaskId);
    const matchesConf = Boolean(activeConf && cancelled.taskId === activeConf.taskId);
    let patch: Partial<ToolDispatcherBody> | null = null;
    if (matchesTask || matchesConf) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const resolvedStatus: ToolDispatcherConfirmationResolved['status'] =
        cancelled.reason === 'confirmation_timeout' ? 'expired' : 'cancelled';
      const confCleanup = activeConf
        ? {
            activeConfirmation: null,
            pendingStorageDispatch: {
              event: TOOL_DISPATCHER_STORAGE_EVENTS.CONFIRMATION_REQUIRED,
              value: {
                cleared: true,
                confirmationId: activeConf.confirmationId,
                timestamp: cancelled.timestamp,
              },
            },
            pendingConfirmationResolved: {
              taskId: cancelled.taskId,
              confirmationId: activeConf.confirmationId,
              status: resolvedStatus,
              ...(cancelled.reason ? { reason: cancelled.reason } : {}),
              timestamp: cancelled.timestamp,
            },
          }
        : {};
      const clearTaskFields =
        cancelled.retainedSteps.length === 0
          ? {
              activeTaskId: null,
              activeActionHash: null,
              activeGoalText: null,
              activeStepAim: null,
              activeStepCounter: 0,
              activeSeenIdempotentKeys: [],
              lastStepResult: null,
            }
          : {};
      patch = {
        ...cleared,
        ...confCleanup,
        ...clearTaskFields,
        pendingTaskCancelled: {
          taskId: cancelled.taskId,
          ...(cancelled.reason ? { reason: cancelled.reason } : {}),
          retainedStepsCount: cancelled.retainedSteps.length,
          timestamp: cancelled.timestamp,
        },
      };
    }
    return patch;
  }

  private buildNavigationCompletedPatch(
    completed: NavigationCompletedResult,
  ): Partial<ToolDispatcherBody> | null {
    const activeCaptureId = this.body?.activeVisualCaptureCallId ?? null;
    const isVisualCapture = Boolean(activeCaptureId && completed.requestId === activeCaptureId);
    const activeNav = this.body?.activeNavigationStep ?? null;
    const isTurnNav = Boolean(
      !isVisualCapture && activeNav && completed.requestId === activeNav.stepId,
    );
    let patch: Partial<ToolDispatcherBody> | null = null;
    if (isVisualCapture && activeCaptureId) {
      patch = this.buildVisualCaptureCompletedPatch(completed, activeCaptureId);
    } else if (isTurnNav && activeNav) {
      patch = this.buildNavigationStepCompletedPatch(completed, activeNav);
    }
    return patch;
  }

  private buildVisualCaptureCompletedPatch(
    completed: NavigationCompletedResult,
    callId: string,
  ): Partial<ToolDispatcherBody> {
    const rawImage = completed.data?.imageDataUrl;
    const imageDataUrl = typeof rawImage === 'string' && rawImage.length > 0 ? rawImage : '';
    const url = typeof completed.data?.url === 'string' ? completed.data.url.trim() : undefined;
    const title = typeof completed.data?.title === 'string' ? completed.data.title.trim() : undefined;
    const cleared = this.buildClearedPendingSlotsPatch();
    const timestamp = Date.now();
    let patch: Partial<ToolDispatcherBody>;
    if (imageDataUrl) {
      patch = {
        ...cleared,
        activeVisualCaptureCallId: null,
        pendingVisualCaptured: {
          callId,
          imageDataUrl,
          ...(url ? { url } : {}),
          ...(title ? { title } : {}),
          timestamp,
        },
      };
    } else {
      patch = {
        ...cleared,
        activeVisualCaptureCallId: null,
        pendingVisualCaptureFailed: {
          callId,
          message: 'Empty visual capture image.',
          timestamp,
        },
      };
    }
    return patch;
  }

  private buildNavigationStepCompletedPatch(
    completed: NavigationCompletedResult,
    activeNav: NonNullable<ToolDispatcherBody['activeNavigationStep']>,
  ): Partial<ToolDispatcherBody> {
    const desc = this.body?.toolsByName?.[activeNav.tool];
    const data = completed.data ?? {};
    const isReadAnalysis = Boolean(desc?.readOnly);
    const lastStepResult: ToolDispatcherStepResultSummary = {
      tool: activeNav.tool,
      args: activeNav.args,
      result: data,
      summary: completed.summary,
      isReadAnalysis,
      isNavigationAction: true,
    };
    const plannerCommand = this.buildRecordResultCommand({
      taskId: activeNav.taskId,
      stepId: activeNav.stepId,
      action: activeNav.tool,
      ok: true,
      summary: completed.summary,
      data,
      hasPresentableOutput: isReadAnalysis,
    });
    const dataUrl = typeof data.url === 'string' ? data.url : undefined;
    const candidateUrl = dataUrl || completed.session?.currentUrl;
    const searchOriginPatch = this.buildSearchOriginCapturePatch(candidateUrl);
    const cleared = this.buildClearedPendingSlotsPatch();
    return {
      ...cleared,
      ...searchOriginPatch,
      ...(completed.session ? { navigationSession: completed.session } : {}),
      activeNavigationStep: null,
      lastStepResult,
      pendingTaskPlannerCommand: plannerCommand,
    };
  }

  private buildNavigationCancelledPatch(
    cancelled: NavigationCancelledResult,
  ): Partial<ToolDispatcherBody> | null {
    const activeCaptureId = this.body?.activeVisualCaptureCallId ?? null;
    const activeNav = this.body?.activeNavigationStep ?? null;
    let patch: Partial<ToolDispatcherBody> | null = null;
    if (activeCaptureId || activeNav) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const timestamp = Date.now();
      const navSummary = cancelled.reason ?? 'Navigation cancelled';
      const navPlannerCommand = activeNav
        ? this.buildRecordResultCommand({
            taskId: activeNav.taskId,
            stepId: activeNav.stepId,
            action: activeNav.tool,
            ok: false,
            summary: navSummary,
            data: {},
            hasPresentableOutput: true,
          })
        : null;
      const navFields = activeNav
        ? {
            ...(activeNav.tool === 'search' ? { awaitingSearchOriginCapture: false } : {}),
            activeNavigationStep: null,
            lastStepResult: {
              tool: activeNav.tool,
              args: activeNav.args,
              result: {},
              summary: navSummary,
              isReadAnalysis: true,
              isNavigationAction: true,
            },
            ...(navPlannerCommand ? { pendingTaskPlannerCommand: navPlannerCommand } : {}),
          }
        : {};
      patch = {
        ...cleared,
        ...(activeCaptureId
          ? {
              activeVisualCaptureCallId: null,
              pendingVisualCaptureFailed: {
                callId: activeCaptureId,
                message: navSummary,
                timestamp,
              },
            }
          : {}),
        ...navFields,
      };
    }
    return patch;
  }

  private buildNavigationFailedPatch(failed: NavigationFailedResult): Partial<ToolDispatcherBody> {
    const activeCaptureId = this.body?.activeVisualCaptureCallId ?? null;
    const isCaptureFail = Boolean(activeCaptureId && failed.requestId === activeCaptureId);
    const cleared = this.buildClearedPendingSlotsPatch();
    const timestamp = Date.now();
    let patch: Partial<ToolDispatcherBody>;
    if (isCaptureFail && activeCaptureId) {
      patch = {
        ...cleared,
        activeVisualCaptureCallId: null,
        pendingVisualCaptureFailed: {
          callId: activeCaptureId,
          message: failed.message,
          timestamp,
        },
      };
    } else {
      patch = this.buildTurnNavigationFailedPatch(failed);
    }
    return patch;
  }

  private buildTurnNavigationFailedPatch(failed: NavigationFailedResult): Partial<ToolDispatcherBody> {
    const activeNav = this.body?.activeNavigationStep ?? null;
    const isTurnNavFail = Boolean(activeNav && failed.requestId === activeNav.stepId);
    const cleared = this.buildClearedPendingSlotsPatch();
    let patch: Partial<ToolDispatcherBody>;
    if (isTurnNavFail && activeNav) {
      const lastStepResult: ToolDispatcherStepResultSummary = {
        tool: activeNav.tool,
        args: activeNav.args,
        result: {},
        summary: failed.message,
        isReadAnalysis: true,
        isNavigationAction: true,
      };
      const plannerCommand = this.buildRecordResultCommand({
        taskId: activeNav.taskId,
        stepId: activeNav.stepId,
        action: activeNav.tool,
        ok: false,
        summary: failed.message,
        data: {},
        hasPresentableOutput: true,
      });
      patch = {
        ...cleared,
        ...(activeNav.tool === 'search' ? { awaitingSearchOriginCapture: false } : {}),
        activeNavigationStep: null,
        lastStepResult,
        pendingTaskPlannerCommand: plannerCommand,
      };
    } else {
      patch = {
        ...cleared,
        pendingFailed: {
          requestId: failed.requestId,
          tool: failed.tool,
          operation: failed.operation,
          message: failed.message,
          timestamp: failed.timestamp,
        },
      };
    }
    return patch;
  }

  private applyDomainToolsCatalog(signal: Signal): void {
    const parsed = domainToolsCatalogSchema.safeParse(signal?.value);
    if (parsed.success) {
      const normalizedTools = parsed.data.tools.map((tool) => ({
        ...tool,
        domain: tool.domain ?? parsed.data.domain,
        executor: tool.executor ?? parsed.data.executor,
        resource: tool.resource ?? parsed.data.resource,
      }));
      const nextDomainTools = {
        ...(this.body?.domainTools ?? {}),
        [parsed.data.domain]: normalizedTools,
      };
      const toolsByName = this.buildToolsByName(nextDomainTools);
      const cleared = this.buildClearedPendingSlotsPatch();
      const timestamp = Date.now();
      const patch: Partial<ToolDispatcherBody> = {
        ...cleared,
        domainTools: nextDomainTools,
        toolsByName,
        pendingToolsUpdated: {
          domainTools: nextDomainTools,
          toolsByName,
          timestamp,
        },
      };
      this.updateDisposition(patch);
    }
  }

  private buildToolsByName(
    domainTools: Record<string, PublishedToolDescriptor[]>,
  ): Record<string, PublishedToolDescriptor> {
    const registry: Record<string, PublishedToolDescriptor> = {};
    for (const list of Object.values(domainTools)) {
      for (const tool of list) {
        if (tool?.name && !Object.prototype.hasOwnProperty.call(registry, tool.name)) {
          registry[tool.name] = tool;
        }
      }
    }
    return registry;
  }

  private validateToolResultEnvelope(
    rawValue: unknown,
    expectedCallId: string | undefined,
    isErrorChannel: boolean,
  ): { matched: boolean; ok: boolean; summary: string; data: Record<string, unknown> } {
    const parsed = toolResultEnvelopeSchema.safeParse(rawValue);
    const env = parsed.success ? parsed.data : null;
    const matched = Boolean(env && expectedCallId && env.callId === expectedCallId);
    let ok = false;
    let summary = '';
    let data: Record<string, unknown> = {};
    if (env && matched) {
      ok = isErrorChannel ? false : env.ok !== false && !env.error;
      const errMsg = env.error ?? env.message ?? '';
      data = env.data ?? env.result ?? (rawValue as Record<string, unknown>);
      const toolLabel = env.action ?? env.tool ?? env.name ?? 'tool';
      summary = env.summary?.trim() || errMsg.trim() || `${toolLabel} ${ok ? 'completed' : 'failed'}`;
    }
    return { matched, ok, summary, data };
  }

  private applyStorageOutcomeSignal(signal: Signal, isErrorChannel: boolean): void {
    const rawValue = signal?.value as { callId?: string } | undefined;
    const rawCallId = rawValue?.callId;
    const patch = this.resolveRegularStorageOutcomePatch(signal?.value, rawCallId, isErrorChannel);
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private resolveRegularStorageOutcomePatch(
    rawValue: unknown,
    callId: string | undefined,
    isErrorChannel: boolean,
  ): Partial<ToolDispatcherBody> | null {
    const activeCall = this.body?.activeStorageCall ?? null;
    const outcome = this.validateToolResultEnvelope(rawValue, activeCall?.callId, isErrorChannel);
    const cancelled = this.body?.cancelledCallIds ?? [];
    const isCancelled = Boolean(callId && cancelled.includes(callId));
    let patch: Partial<ToolDispatcherBody> | null = null;
    if (outcome.matched && activeCall && !isCancelled) {
      patch = this.buildStorageStepSettledPatch(activeCall, outcome);
    } else if (isCancelled && callId) {
      const cleared = this.buildClearedPendingSlotsPatch();
      patch = {
        ...cleared,
        cancelledCallIds: cancelled.filter((id) => id !== callId),
      };
    }
    return patch;
  }

  private buildStorageStepSettledPatch(
    activeCall: ToolDispatcherStorageCall,
    outcome: { ok: boolean; summary: string; data: Record<string, unknown> },
  ): Partial<ToolDispatcherBody> {
    const remainingQueue = [...(this.body?.pendingStorageQueue ?? [])];
    const nextCall = remainingQueue.shift() ?? null;
    const belongsToActiveTask = activeCall.taskId === this.body?.activeTaskId;
    const desc = this.body?.toolsByName?.[activeCall.tool];
    const isReadAnalysis = Boolean(desc?.readOnly) || !outcome.ok;
    const cleared = this.buildClearedPendingSlotsPatch();
    let activeTaskFields: Partial<ToolDispatcherBody> = {};
    if (belongsToActiveTask) {
      const lastStepResult: ToolDispatcherStepResultSummary = {
        tool: activeCall.tool,
        args: activeCall.args,
        result: outcome.data,
        summary: outcome.summary,
        isReadAnalysis,
        isNavigationAction: false,
      };
      const plannerCommand = this.buildRecordResultCommand({
        taskId: activeCall.taskId,
        stepId: activeCall.stepId,
        action: activeCall.tool,
        ok: outcome.ok,
        summary: outcome.summary,
        data: outcome.data,
        hasPresentableOutput: isReadAnalysis,
      });
      activeTaskFields = {
        lastStepResult,
        pendingTaskPlannerCommand: plannerCommand,
      };
    }
    return {
      ...cleared,
      activeStorageCall: nextCall,
      pendingStorageQueue: remainingQueue,
      ...activeTaskFields,
      ...(nextCall
        ? {
            pendingStorageDispatch: {
              event: nextCall.event,
              value: {
                callId: nextCall.callId,
                tool: nextCall.tool,
                name: nextCall.tool,
                args: nextCall.args,
              },
            },
          }
        : {}),
    };
  }

  private buildUserDataPageEvent(event: ToolDispatcherUserDataEvent): PageEvent {
    const session = this.body?.navigationSession;
    const assistedHash = this.body?.activeActionHash || this.body?.activeTaskId || event.eventId;
    const actionHash = event.origin === 'assisted' ? assistedHash : event.eventId;
    return {
      eventId: event.eventId,
      eventType: 'storage',
      actionHash,
      origin: event.origin,
      tabId: session?.currentTabId ?? 0,
      url: session?.currentUrl ?? '',
      title: session?.currentTitle ?? '',
      viewport: { width: 0, height: 0, scrollX: 0, scrollY: 0 },
      target: {
        eid: event.collection,
        tag: 'storage',
        elementType: 'user-data',
        name: event.collection,
        text: event.summary,
        rect: { x: 0, y: 0, left: 0, top: 0, width: 0, height: 0 },
      },
      detail: { collection: event.collection, action: event.action },
      timestamp: event.timestamp,
    };
  }

  private collectCancellableCallIds(): string[] {
    const existing = [...(this.body?.cancelledCallIds ?? [])];
    const active = this.body?.activeStorageCall;
    if (active && !existing.includes(active.callId)) {
      existing.push(active.callId);
    }
    return existing.slice(-24);
  }

  @onStorageChanged(TOOL_DISPATCHER_STORAGE_EVENTS.USER_DATA_RESULT)
  private onUserDataResult(signal: Signal): void {
    this.applyStorageOutcomeSignal(signal, false);
  }

  @onStorageChanged(TOOL_DISPATCHER_STORAGE_EVENTS.USER_DATA_EVENT)
  private onUserDataEvent(signal: Signal): void {
    const parsed = toolDispatcherUserDataEventSchema.safeParse(signal?.value);
    if (parsed.success) {
      const pageEvent = this.buildUserDataPageEvent(parsed.data);
      const cleared = this.buildClearedPendingSlotsPatch();
      const patch: Partial<ToolDispatcherBody> = {
        ...cleared,
        pendingPageEvent: pageEvent,
      };
      this.updateDisposition(patch);
    }
  }

  @onStorageChanged(TOOL_DISPATCHER_STORAGE_EVENTS.USER_DATA_ERROR)
  private onUserDataError(signal: Signal): void {
    this.applyStorageOutcomeSignal(signal, true);
  }

  @onStorageChanged(TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_RESULT)
  private onInteractionPageResult(signal: Signal): void {
    this.applyStorageOutcomeSignal(signal, false);
  }

  @onStorageChanged(TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_EVENT)
  private onInteractionPageEvent(signal: Signal): void {
    const parsed = pageEventSchema.safeParse(signal?.value);
    if (parsed.success) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const patch: Partial<ToolDispatcherBody> = {
        ...cleared,
        pendingPageEvent: parsed.data,
      };
      this.updateDisposition(patch);
    }
  }

  @onStorageChanged(TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_ERROR)
  private onInteractionPageError(signal: Signal): void {
    this.applyStorageOutcomeSignal(signal, true);
  }

  @onStorageChanged(TOOL_DISPATCHER_STORAGE_EVENTS.SIDE_PANEL_RESULT)
  private onSidePanelResult(signal: Signal): void {
    this.applyStorageOutcomeSignal(signal, false);
  }

  @onStorageChanged(TOOL_DISPATCHER_STORAGE_EVENTS.SIDE_PANEL_ERROR)
  private onSidePanelError(signal: Signal): void {
    this.applyStorageOutcomeSignal(signal, true);
  }

  @onStorageChanged(TOOL_DISPATCHER_STORAGE_EVENTS.NAVIGATION_TOOLS)
  private onNavigationToolsChanged(signal: Signal): void {
    this.applyDomainToolsCatalog(signal);
  }

  @onStorageChanged(TOOL_DISPATCHER_STORAGE_EVENTS.USER_DATA_TOOLS)
  private onUserDataToolsChanged(signal: Signal): void {
    this.applyDomainToolsCatalog(signal);
  }

  @onStorageChanged(TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_TOOLS)
  private onInteractionPageToolsChanged(signal: Signal): void {
    this.applyDomainToolsCatalog(signal);
  }

  @onStorageChanged(TOOL_DISPATCHER_STORAGE_EVENTS.SIDE_PANEL_TOOLS)
  private onSidePanelToolsChanged(signal: Signal): void {
    this.applyDomainToolsCatalog(signal);
  }

  @onStorageChanged(TOOL_DISPATCHER_STORAGE_EVENTS.CONFIRMATION_RESPONSE)
  private onConfirmationResponse(signal: Signal): void {
    const parsed = toolDispatcherConfirmationResponseSchema.safeParse(signal?.value);
    const patch = parsed.success
      ? this.buildConfirmationDecisionPatch({ ...parsed.data, source: 'pip' })
      : null;
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  @onDispositionPresent<{ events: string[]; timestamp: number }>('pendingToolsFetch')
  private onPendingToolsFetchPresent(payload: { events: string[] }): void {
    this.pulse(CommunicationSignalType.GET, { events: payload.events });
  }

  @onDispositionPresent<{ event: string; value: Record<string, unknown> }>('pendingStorageDispatch')
  private onPendingStorageDispatchPresent(payload: {
    event: string;
    value: Record<string, unknown>;
  }): void {
    this.pulse(CommunicationSignalType.SET, payload);
  }

  @onDispositionPresent<NavigationCancelPayload>('pendingNavigationCancel')
  private onPendingNavigationCancelPresent(payload: NavigationCancelPayload): void {
    this.pulse(NavigationSignalType.CANCEL, payload);
  }

  @onDispositionPresent<NavigationExecutePayload>('pendingNavigationExecute')
  private onPendingNavigationExecutePresent(payload: NavigationExecutePayload): void {
    this.pulse(NavigationSignalType.EXECUTE, payload);
  }

  @onDispositionPresent<ToolDispatcherSignalCommand>('pendingTaskPlannerCommand')
  private onPendingTaskPlannerCommandPresent(payload: ToolDispatcherSignalCommand): void {
    this.pulse(payload.signal, payload.payload);
  }

  @onDispositionPresent<ToolDispatcherConfirmationResolved>('pendingConfirmationResolved')
  private onPendingConfirmationResolvedPresent(
    payload: ToolDispatcherConfirmationResolved,
  ): void {
    this.pulse(SignalType.CONFIRMATION_RESOLVED, payload);
  }

  @onDispositionPresent<ToolDispatcherTaskCancelled>('pendingTaskCancelled')
  private onPendingTaskCancelledPresent(payload: ToolDispatcherTaskCancelled): void {
    this.pulse(SignalType.TASK_CANCELLED, payload);
  }

  @onDispositionPresent<ToolDispatcherConfirmationRequired>('pendingConfirmationRequired')
  private onPendingConfirmationRequiredPresent(
    payload: ToolDispatcherConfirmationRequired,
  ): void {
    this.pulse(SignalType.CONFIRMATION_REQUIRED, payload);
  }

  @onDispositionPresent<ToolDispatcherTaskCompleted>('pendingTaskCompleted')
  private onPendingTaskCompletedPresent(payload: ToolDispatcherTaskCompleted): void {
    this.pulse(SignalType.TASK_COMPLETED, payload);
  }

  @onDispositionPresent<ToolDispatcherToolsUpdated>('pendingToolsUpdated')
  private onPendingToolsUpdatedPresent(payload: ToolDispatcherToolsUpdated): void {
    this.pulse(SignalType.TOOLS_UPDATED, payload);
  }

  @onDispositionPresent<ToolDispatcherVisualCaptured>('pendingVisualCaptured')
  private onPendingVisualCapturedPresent(payload: ToolDispatcherVisualCaptured): void {
    this.pulse(SignalType.VISUAL_CAPTURED, payload);
  }

  @onDispositionPresent<ToolDispatcherVisualCaptureFailed>('pendingVisualCaptureFailed')
  private onPendingVisualCaptureFailedPresent(payload: ToolDispatcherVisualCaptureFailed): void {
    this.pulse(SignalType.VISUAL_CAPTURE_FAILED, payload);
  }

  @onDispositionPresent<NavigationPageChangedResult>('pendingPageChanged')
  private onPendingPageChangedPresent(payload: NavigationPageChangedResult): void {
    this.pulse(SignalType.PAGE_CHANGED, payload);
  }

  @onDispositionPresent<PageEvent>('pendingPageEvent')
  private onPendingPageEventPresent(payload: PageEvent): void {
    this.pulse(SignalType.PAGE_EVENT, payload);
  }

  @onDispositionPresent<NavigationSessionUpdatedResult>('pendingSessionUpdated')
  private onPendingSessionUpdatedPresent(payload: NavigationSessionUpdatedResult): void {
    this.pulse(SignalType.SESSION_UPDATED, payload);
  }

  @onDispositionPresent<ToolDispatcherFailed>('pendingFailed')
  private onPendingFailedPresent(payload: ToolDispatcherFailed): void {
    this.pulse(SignalType.FAILED, payload);
  }
}

export default OffscreenToolDispatcherUca;
