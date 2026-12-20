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
import { pageEventSchema, viewportInspectedResultSchema } from '@nhiko/capability-interaction-page/schema';
import type { PageEvent } from '@nhiko/capability-interaction-page/types';
import {
  DataType as StorageDataType,
  SignalType as StorageSignalType,
} from '@nhiko/capability-storage/constants';
import { OffscreenStorage } from '@nhiko/capability-storage/engine/offscreen';
import { changedPayloadSchema, gotPayloadSchema } from '@nhiko/capability-storage/schema';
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
  TOOL_DISPATCHER_REMEMBERABLE_CATEGORIES,
  TOOL_DISPATCHER_SITE_PERMISSIONS_STORAGE_KEY,
  TOOL_DISPATCHER_STORAGE_EVENTS,
  TOOL_DISPATCHER_UCA_ID,
} from '../constants.mjs';
import {
  appendKnownSearchOrigin,
  areSitePermissionsEqual,
  buildActionDedupeKey,
  buildConfirmationRequiredRecord,
  computeIsPureNonVisualData,
  extractHttpOrigin,
  mapActionToTaskStep,
  mapActionsToTaskSteps,
  mergeSitePermissionGrant,
  resolvePrimaryDomain,
  stripDisallowedNullArgs,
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
import { toolDispatcherSitePermissionsMapSchema } from '../schema.mjs';
import type {
  PublishedToolDescriptor,
  ToolDispatcherBody,
  ToolDispatcherConfirmationDecisionPayload,
  ToolDispatcherConfirmationRequired,
  ToolDispatcherConfirmationResolved,
  ToolDispatcherDispatchTaskPayload,
  ToolDispatcherEnqueueToolPayload,
  ToolDispatcherFailed,
  ToolDispatcherInspectViewportPayload,
  ToolDispatcherSealTaskPayload,
  ToolDispatcherSignalCommand,
  ToolDispatcherSitePermissionsMap,
  ToolDispatcherStepConfirmMeta,
  ToolDispatcherStepResultSummary,
  ToolDispatcherStorageCall,
  ToolDispatcherStorageRead,
  ToolDispatcherStorageWrite,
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
      StorageSignalType.GOT,
      StorageSignalType.CHANGED,
      StorageSignalType.ERROR,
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
      {
        signal: StorageSignalType.GOT,
        type: StorageDataType.GOT,
        description: 'Hydrate persisted per-origin site permissions from durable Storage',
        handler: OffscreenToolDispatcherUca.prototype.handleStorageCapabilityGot,
      },
      {
        signal: StorageSignalType.CHANGED,
        type: StorageDataType.CHANGED,
        description: 'Synchronize external per-origin site permissions updates from durable Storage',
        handler: OffscreenToolDispatcherUca.prototype.handleStorageCapabilityChanged,
      },
      {
        signal: StorageSignalType.ERROR,
        type: StorageDataType.ERROR,
        description: 'Ignore transient durable Storage errors gracefully without crashing',
        handler: OffscreenToolDispatcherUca.prototype.handleStorageCapabilityError,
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
      {
        signal: StorageSignalType.GET,
        type: StorageDataType.GET,
        description: 'Read persisted per-origin site permissions from durable Storage',
      },
      {
        signal: StorageSignalType.SET,
        type: StorageDataType.SET,
        description: 'Persist per-origin site permissions to durable Storage',
      },
    ],
  };

  public constructor(id: string = OffscreenToolDispatcherUca.__ID__) {
    super(id);
  }

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Communication, { source: `${this.id}:${Communication.__ID__}` }),
      this.addToCatalog(OffscreenStorage, { source: `${this.id}:offscreen-storage` }),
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
      pendingSitePermissionsRead: {
        key: TOOL_DISPATCHER_SITE_PERMISSIONS_STORAGE_KEY,
        timestamp,
      },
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

  private handleStorageCapabilityGot(signal: Signal): void {
    const parsed = gotPayloadSchema.safeParse(signal?.value);
    const patch = parsed.success ? this.buildStorageGotPatch(parsed.data) : null;
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private handleStorageCapabilityChanged(signal: Signal): void {
    const parsed = changedPayloadSchema.safeParse(signal?.value);
    const patch = parsed.success ? this.buildStorageChangedPatch(parsed.data) : null;
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private handleStorageCapabilityError(_signal: Signal): void {
    // Storage read/write errors fall back cleanly to in-memory default permissions.
  }

  private buildClearedPendingSlotsPatch(): Partial<ToolDispatcherBody> {
    return {
      pendingToolsFetch: null,
      pendingSitePermissionsRead: null,
      pendingSitePermissionsWrite: null,
      pendingStorageDispatch: null,
      pendingNavigationExecute: null,
      pendingNavigationCancel: null,
      pendingTaskPlannerCommand: null,
      pendingToolsUpdated: null,
      pendingTaskCompleted: null,
      pendingTaskCancelled: null,
      pendingConfirmationRequired: null,
      pendingConfirmationResolved: null,
      pendingInspectViewport: null,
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
      pendingCapturedVisual: null,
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
    const sitePermissions = this.body?.sitePermissions ?? {};
    const mapped = mapActionsToTaskSteps({
      taskId: payload.taskId,
      goal: payload.goal,
      stepAim: activeStepAim,
      actionHash: activeActionHash,
      actions: payload.actions,
      toolsByName,
      currentUrl,
      knownSearchEngineOrigins,
      sitePermissions,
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
      pendingStepConfirmMeta: mapped.stepConfirmMetaById,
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
    const baseConfirmMeta = isSameTask ? (this.body?.pendingStepConfirmMeta ?? {}) : {};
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
    const normalizedArgs = desc
      ? stripDisallowedNullArgs(payload.args, desc.inputSchema)
      : payload.args;
    const withinLimit = baseCounter < TOOL_DISPATCHER_MAX_FLOW_STEPS;
    const dedupeKey =
      desc?.dedupeInPlan === true ? buildActionDedupeKey(payload.tool, normalizedArgs) : null;
    const isDuplicate = dedupeKey ? baseSeenKeys.includes(dedupeKey) : false;
    const allowed = Boolean(desc) && withinLimit && !isDuplicate;

    let nextCounter = baseCounter;
    let nextSeenKeys = baseSeenKeys;
    let nextConfirmMeta = baseConfirmMeta;
    let plannerCommand: ToolDispatcherSignalCommand | null = null;
    if (allowed && desc) {
      nextCounter = baseCounter + 1;
      nextSeenKeys = dedupeKey ? [...baseSeenKeys, dedupeKey] : baseSeenKeys;
      const currentUrl = this.body?.navigationSession?.currentUrl ?? null;
      const knownSearchEngineOrigins = this.body?.knownSearchEngineOrigins ?? [];
      const sitePermissions = this.body?.sitePermissions ?? {};
      const normalizedAction = { tool: payload.tool, args: normalizedArgs };
      const mappedStep = mapActionToTaskStep({
        taskId: payload.taskId,
        stepNumber: nextCounter,
        goal: activeGoalText,
        stepAim: activeStepAim,
        actionHash: activeActionHash,
        action: normalizedAction,
        desc,
        currentUrl,
        knownSearchEngineOrigins,
        sitePermissions,
      });
      nextConfirmMeta = mappedStep.confirmMeta
        ? { ...baseConfirmMeta, [mappedStep.step.id]: mappedStep.confirmMeta }
        : baseConfirmMeta;
      plannerCommand = {
        signal: TaskPlannerSignalType.ENQUEUE,
        payload: {
          taskId: payload.taskId,
          goal: activeGoalText,
          step: mappedStep.step,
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
      pendingStepConfirmMeta: nextConfirmMeta,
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
              pendingStepConfirmMeta: {},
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
            pendingStepConfirmMeta: {},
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
      pendingCapturedVisual: null,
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
      const confirmMeta = this.resolveStepConfirmMeta(required.steps);
      const record = buildConfirmationRequiredRecord({
        taskId: required.taskId,
        confirmationId: required.confirmationId,
        rawTitle: required.title,
        rawSummary: required.summary,
        summaries: required.summaries,
        confirmMeta,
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
    if (matches && activeConf) {
      const timestamp = decision.timestamp ?? Date.now();
      const cleared = this.buildClearedPendingSlotsPatch();
      const rememberPatch = this.resolveRememberedSitePermissionsPatch(
        activeConf,
        decision,
        timestamp,
      );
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
        ...rememberPatch,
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
        pendingStepConfirmMeta: {},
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

  private resolveStepConfirmMeta(
    steps: TaskPlannerConfirmationRequired['steps'],
  ): ToolDispatcherStepConfirmMeta | undefined {
    const metaById = this.body?.pendingStepConfirmMeta ?? {};
    const matchedList = steps
      .map((step) => metaById[step.id])
      .filter((meta): meta is ToolDispatcherStepConfirmMeta => Boolean(meta));
    const first = matchedList[0];
    const hasNonRememberable = matchedList.some((meta) => !meta.rememberable);
    const origins = matchedList.map((meta) => meta.origin).filter(Boolean);
    const uniqueOrigins = new Set(origins);
    const hasAmbiguousOrigin = uniqueOrigins.size > 1;
    let result: ToolDispatcherStepConfirmMeta | undefined = undefined;
    if (first) {
      result =
        hasNonRememberable || hasAmbiguousOrigin
          ? { category: first.category, rememberable: false }
          : first;
    }
    return result;
  }

  private resolveRememberedSitePermissionsPatch(
    activeConf: ToolDispatcherConfirmationRequired,
    decision: ToolDispatcherConfirmationDecisionPayload,
    timestamp: number,
  ): Partial<ToolDispatcherBody> {
    const category = activeConf.category;
    const rememberableList = TOOL_DISPATCHER_REMEMBERABLE_CATEGORIES as readonly string[];
    const isIncluded = category ? rememberableList.includes(category) : false;
    const isRememberableCategory = isIncluded && category !== 'form_submit';
    const shouldPersist = Boolean(
      decision.approved &&
        decision.rememberForSite === true &&
        activeConf.rememberable === true &&
        isRememberableCategory &&
        activeConf.origin &&
        category,
    );
    let patch: Partial<ToolDispatcherBody> = {};
    if (shouldPersist && activeConf.origin && category) {
      const existingPermissions = this.body?.sitePermissions ?? {};
      const nextPermissions = mergeSitePermissionGrant(
        existingPermissions,
        activeConf.origin,
        category,
        timestamp,
      );
      patch = {
        sitePermissions: nextPermissions,
        pendingSitePermissionsWrite: {
          key: TOOL_DISPATCHER_SITE_PERMISSIONS_STORAGE_KEY,
          value: nextPermissions,
          timestamp,
        },
      };
    }
    return patch;
  }

  private parseStoredSitePermissions(
    rawValue: unknown,
  ): ToolDispatcherSitePermissionsMap | null {
    let result: ToolDispatcherSitePermissionsMap | null = null;
    if (rawValue === undefined || rawValue === null) {
      result = {};
    } else {
      const parsed = toolDispatcherSitePermissionsMapSchema.safeParse(rawValue);
      result = parsed.success ? parsed.data : null;
    }
    return result;
  }

  private buildStorageGotPatch(payload: {
    key?: string;
    value?: unknown;
  }): Partial<ToolDispatcherBody> | null {
    const isTargetKey = payload.key === TOOL_DISPATCHER_SITE_PERMISSIONS_STORAGE_KEY;
    const nextPermissions = isTargetKey ? this.parseStoredSitePermissions(payload.value) : null;
    const currentPermissions = this.body?.sitePermissions ?? {};
    const hasChanged = nextPermissions
      ? !areSitePermissionsEqual(currentPermissions, nextPermissions)
      : false;
    let patch: Partial<ToolDispatcherBody> | null = null;
    if (nextPermissions && hasChanged) {
      const cleared = this.buildClearedPendingSlotsPatch();
      patch = {
        ...cleared,
        sitePermissions: nextPermissions,
      };
    }
    return patch;
  }

  private buildStorageChangedPatch(payload: {
    key?: string;
    newValue?: unknown;
    changes?: Record<string, { oldValue?: unknown; newValue?: unknown }>;
    areaName?: string;
  }): Partial<ToolDispatcherBody> | null {
    const isLocalArea = !payload.areaName || payload.areaName === 'local';
    const changeEntry = payload.changes?.[TOOL_DISPATCHER_SITE_PERMISSIONS_STORAGE_KEY];
    const hasDirectKey = payload.key === TOOL_DISPATCHER_SITE_PERMISSIONS_STORAGE_KEY;
    const isRelevant = isLocalArea && (Boolean(changeEntry) || hasDirectKey);
    const rawNewValue = changeEntry ? changeEntry.newValue : payload.newValue;
    const nextPermissions = isRelevant ? this.parseStoredSitePermissions(rawNewValue) : null;
    const currentPermissions = this.body?.sitePermissions ?? {};
    const hasChanged = nextPermissions
      ? !areSitePermissionsEqual(currentPermissions, nextPermissions)
      : false;
    let patch: Partial<ToolDispatcherBody> | null = null;
    if (nextPermissions && hasChanged) {
      const cleared = this.buildClearedPendingSlotsPatch();
      patch = {
        ...cleared,
        sitePermissions: nextPermissions,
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
              pendingStepConfirmMeta: {},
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
    const cleared = this.buildClearedPendingSlotsPatch();
    const timestamp = Date.now();
    let patch: Partial<ToolDispatcherBody>;
    if (imageDataUrl) {
      patch = this.buildImageCapturedPatch(completed, callId, imageDataUrl, cleared, timestamp);
    } else {
      patch = {
        ...cleared,
        activeVisualCaptureCallId: null,
        pendingCapturedVisual: null,
        pendingVisualCaptureFailed: {
          callId,
          message: 'Empty visual capture image.',
          timestamp,
        },
      };
    }
    return patch;
  }

  private buildImageCapturedPatch(
    completed: NavigationCompletedResult,
    callId: string,
    imageDataUrl: string,
    cleared: Partial<ToolDispatcherBody>,
    timestamp: number,
  ): Partial<ToolDispatcherBody> {
    const dataUrl = typeof completed.data?.url === 'string' ? completed.data.url.trim() : '';
    const sessionUrl = this.body?.navigationSession?.currentUrl?.trim() ?? '';
    const rawUrl = dataUrl || sessionUrl;
    const url = rawUrl || undefined;
    const title =
      typeof completed.data?.title === 'string' ? completed.data.title.trim() : undefined;
    const rawTabId =
      typeof completed.data?.tabId === 'number'
        ? completed.data.tabId
        : this.body?.navigationSession?.currentTabId;
    const validTabId = typeof rawTabId === 'number' && rawTabId > 0 ? rawTabId : undefined;
    const hasInteractionPageCatalog =
      (this.body?.domainTools?.['interaction-page']?.length ?? 0) > 0;
    const canInspectViewport = Boolean(
      hasInteractionPageCatalog && rawUrl && /^https?:\/\//i.test(rawUrl),
    );
    let patch: Partial<ToolDispatcherBody>;
    if (canInspectViewport) {
      patch = {
        ...cleared,
        activeVisualCaptureCallId: null,
        pendingCapturedVisual: {
          callId,
          imageDataUrl,
          ...(url ? { url } : {}),
          ...(title ? { title } : {}),
          ...(validTabId !== undefined ? { tabId: validTabId } : {}),
          timestamp,
        },
        pendingInspectViewport: {
          requestId: callId,
          ...(validTabId !== undefined ? { tabId: validTabId } : {}),
          timestamp,
        },
      };
    } else {
      const directUrl = dataUrl || undefined;
      patch = {
        ...cleared,
        activeVisualCaptureCallId: null,
        pendingCapturedVisual: null,
        pendingVisualCaptured: {
          callId,
          imageDataUrl,
          ...(directUrl ? { url: directUrl } : {}),
          ...(title ? { title } : {}),
          timestamp,
        },
      };
    }
    return patch;
  }

  private buildViewportInspectedPatch(rawValue: unknown): Partial<ToolDispatcherBody> | null {
    const parsed = viewportInspectedResultSchema.safeParse(rawValue);
    const staged = this.body?.pendingCapturedVisual ?? null;
    const matchesStaged = Boolean(
      parsed.success && staged && parsed.data.requestId === staged.callId,
    );
    let patch: Partial<ToolDispatcherBody> | null = null;
    if (matchesStaged && parsed.success && staged) {
      const inspected = parsed.data;
      const cleared = this.buildClearedPendingSlotsPatch();
      const resolvedUrl = staged.url || (inspected.url?.trim() || undefined);
      const resolvedTitle = staged.title || (inspected.title?.trim() || undefined);
      const hasEnrichment = inspected.ok === true;
      patch = {
        ...cleared,
        pendingCapturedVisual: null,
        pendingVisualCaptured: {
          callId: staged.callId,
          imageDataUrl: staged.imageDataUrl,
          ...(resolvedUrl ? { url: resolvedUrl } : {}),
          ...(resolvedTitle ? { title: resolvedTitle } : {}),
          ...(hasEnrichment && inspected.viewportMap !== undefined
            ? { viewportMap: inspected.viewportMap }
            : {}),
          ...(hasEnrichment && inspected.pageControls !== undefined
            ? { pageControls: inspected.pageControls }
            : {}),
          ...(hasEnrichment && inspected.outline !== undefined
            ? { outline: inspected.outline }
            : {}),
          timestamp: Date.now(),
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
              pendingCapturedVisual: null,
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
        pendingCapturedVisual: null,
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

  @onStorageChanged(TOOL_DISPATCHER_STORAGE_EVENTS.VIEWPORT_INSPECTED)
  private handleViewportInspectedFromStorage(signal: Signal): void {
    const patch = this.buildViewportInspectedPatch(signal?.value);
    if (patch) {
      this.updateDisposition(patch);
    }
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

  @onDispositionPresent<ToolDispatcherStorageRead>('pendingSitePermissionsRead')
  private onPendingSitePermissionsReadPresent(payload: ToolDispatcherStorageRead): void {
    this.pulse(StorageSignalType.GET, { key: payload.key });
  }

  @onDispositionPresent<ToolDispatcherStorageWrite>('pendingSitePermissionsWrite')
  private onPendingSitePermissionsWritePresent(payload: ToolDispatcherStorageWrite): void {
    this.pulse(StorageSignalType.SET, { key: payload.key, value: payload.value });
  }

  @onDispositionPresent<{ event: string; value: Record<string, unknown> }>('pendingStorageDispatch')
  private onPendingStorageDispatchPresent(payload: {
    event: string;
    value: Record<string, unknown>;
  }): void {
    this.pulse(CommunicationSignalType.SET, payload);
  }

  @onDispositionPresent<ToolDispatcherInspectViewportPayload>('pendingInspectViewport')
  private onPendingInspectViewportPresent(payload: ToolDispatcherInspectViewportPayload): void {
    this.pulse(CommunicationSignalType.SET, {
      event: TOOL_DISPATCHER_STORAGE_EVENTS.INSPECT_VIEWPORT,
      value: payload,
    });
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
