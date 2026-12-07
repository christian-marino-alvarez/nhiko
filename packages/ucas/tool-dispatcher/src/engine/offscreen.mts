import {
  type Cooky,
  type Disposition,
  type Signal,
  Uca,
  onDispositionPresent,
} from '@christian-marino-alvarez/uca-core';
import { onStorageChanged } from '@nhiko/capability-communication/decorators';
import {
  Communication,
  DataType as CommunicationDataType,
  SignalType as CommunicationSignalType,
} from '@nhiko/capability-communication/engine/offscreen';
import { interactionPageEventSchema } from '@nhiko/capability-interaction-page/schema';
import {
  DataType as NavigationDataType,
  SignalType as NavigationSignalType,
} from '@nhiko/uca-navigation/constants';
import { OffscreenNavigationUca } from '@nhiko/uca-navigation/engine/offscreen';
import { setSessionInputSchema } from '@nhiko/uca-navigation/schema';
import type {
  NavigationCancelPayload,
  NavigationCancelledResult,
  NavigationCompletedResult,
  NavigationExecutePayload,
  NavigationFailedResult,
  NavigationPageChangedResult,
  NavigationSessionUpdatedResult,
  NavigationToolName,
  SetSessionInput,
} from '@nhiko/uca-navigation/types';
import {
  DataType,
  SignalType,
  TOOL_DISPATCHER_AIM,
  TOOL_DISPATCHER_DOMAIN_CALL_EVENT_MAP,
  TOOL_DISPATCHER_DOMAIN_TOOL_EVENTS,
  TOOL_DISPATCHER_STORAGE_EVENTS,
  TOOL_DISPATCHER_UCA_ID,
} from '../constants.mjs';
import {
  domainToolsCatalogSchema,
  toolDispatcherCancelPayloadSchema,
  toolDispatcherCaptureVisiblePayloadSchema,
  toolDispatcherConfirmationResponseSchema,
  toolDispatcherExecuteBatchPayloadSchema,
  toolDispatcherGetSessionPayloadSchema,
  toolDispatcherObservePagePayloadSchema,
  toolDispatcherPublishConfirmationPayloadSchema,
  toolDispatcherReadPageTextPayloadSchema,
  toolResultEnvelopeSchema,
} from '../schema.mjs';
import type {
  PublishedToolDescriptor,
  ToolDispatcherBody,
  ToolDispatcherConfirmationResponse,
  ToolDispatcherFailed,
  ToolDispatcherPageTextRead,
  ToolDispatcherStep,
  ToolDispatcherStepCompleted,
  ToolDispatcherStorageCall,
  ToolDispatcherToolsUpdated,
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
      SignalType.EXECUTE_BATCH,
      SignalType.CANCEL,
      SignalType.REFRESH_TOOLS,
      SignalType.OBSERVE_PAGE,
      SignalType.CAPTURE_VISIBLE,
      SignalType.READ_PAGE_TEXT,
      SignalType.GET_SESSION,
      SignalType.SET_SESSION,
      SignalType.PUBLISH_CONFIRMATION,
      NavigationSignalType.COMPLETED,
      NavigationSignalType.PAGE_CHANGED,
      NavigationSignalType.SESSION_UPDATED,
      NavigationSignalType.CANCELLED,
      NavigationSignalType.FAILED,
      CommunicationSignalType.CHANGED,
    ],
    inputs: [
      {
        signal: SignalType.EXECUTE_BATCH,
        type: DataType.EXECUTE_BATCH_PAYLOAD,
        schema: toolDispatcherExecuteBatchPayloadSchema,
        description: 'Execute a batch of navigation and cross-context tool steps',
        handler: OffscreenToolDispatcherUca.prototype.handleExecuteBatch,
      },
      {
        signal: SignalType.CANCEL,
        type: DataType.CANCEL_PAYLOAD,
        schema: toolDispatcherCancelPayloadSchema,
        description: 'Cancel active tool, visual capture, or navigation executions',
        handler: OffscreenToolDispatcherUca.prototype.handleCancel,
      },
      {
        signal: SignalType.REFRESH_TOOLS,
        type: DataType.REFRESH_TOOLS_PAYLOAD,
        description: 'Re-fetch domain *.tools catalogs from Session Storage',
        handler: OffscreenToolDispatcherUca.prototype.handleRefreshTools,
      },
      {
        signal: SignalType.OBSERVE_PAGE,
        type: DataType.OBSERVE_PAGE_PAYLOAD,
        schema: toolDispatcherObservePagePayloadSchema,
        description: 'Inject lightweight page.observe listener onto active http(s) tab',
        handler: OffscreenToolDispatcherUca.prototype.handleObservePage,
      },
      {
        signal: SignalType.CAPTURE_VISIBLE,
        type: DataType.CAPTURE_VISIBLE_PAYLOAD,
        schema: toolDispatcherCaptureVisiblePayloadSchema,
        description: 'Capture active visible tab screenshot via Navigation',
        handler: OffscreenToolDispatcherUca.prototype.handleCaptureVisible,
      },
      {
        signal: SignalType.READ_PAGE_TEXT,
        type: DataType.READ_PAGE_TEXT_PAYLOAD,
        schema: toolDispatcherReadPageTextPayloadSchema,
        description: 'Read full visible text from active tab via InteractionPage',
        handler: OffscreenToolDispatcherUca.prototype.handleReadPageText,
      },
      {
        signal: SignalType.GET_SESSION,
        type: DataType.GET_SESSION_PAYLOAD,
        schema: toolDispatcherGetSessionPayloadSchema,
        description: 'Request current NavigationSession from OffscreenNavigationUca',
        handler: OffscreenToolDispatcherUca.prototype.handleGetSession,
      },
      {
        signal: SignalType.SET_SESSION,
        type: DataType.SET_SESSION_PAYLOAD,
        schema: setSessionInputSchema,
        description: 'Update NavigationSession (including mergeVisualElements)',
        handler: OffscreenToolDispatcherUca.prototype.handleSetSession,
      },
      {
        signal: SignalType.PUBLISH_CONFIRMATION,
        type: DataType.PUBLISH_CONFIRMATION_PAYLOAD,
        schema: toolDispatcherPublishConfirmationPayloadSchema,
        description: 'Publish confirmation-required prompt to PiP UI via Communication',
        handler: OffscreenToolDispatcherUca.prototype.handlePublishConfirmation,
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
        signal: SignalType.STEP_COMPLETED,
        type: DataType.STEP_COMPLETED_RESULT,
        description: 'Emit completed or failed tool step outcome',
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
        signal: SignalType.PAGE_TEXT_READ,
        type: DataType.PAGE_TEXT_READ_RESULT,
        description: 'Emit full-page text read outcome',
      },
      {
        signal: SignalType.PAGE_CHANGED,
        type: DataType.PAGE_CHANGED_RESULT,
        description: 'Forward browser navigation.page-changed event',
      },
      {
        signal: SignalType.SESSION_UPDATED,
        type: DataType.SESSION_UPDATED_RESULT,
        description: 'Forward NavigationSession snapshot updates',
      },
      {
        signal: SignalType.PAGE_EVENT,
        type: DataType.PAGE_EVENT_RESULT,
        description: 'Forward validated interaction.page.event snapshot',
      },
      {
        signal: SignalType.CONFIRMATION_RESPONSE,
        type: DataType.CONFIRMATION_RESPONSE_RESULT,
        description: 'Forward user confirmation decision from PiP UI',
      },
      {
        signal: SignalType.FAILED,
        type: DataType.FAILED_RESULT,
        description: 'Emit unattached navigation failure notice',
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
        signal: NavigationSignalType.GET_SESSION,
        type: NavigationDataType.GET_SESSION_PAYLOAD,
        description: 'Fetch NavigationSession from OffscreenNavigationUca',
      },
      {
        signal: NavigationSignalType.SET_SESSION,
        type: NavigationDataType.SET_SESSION_PAYLOAD,
        description: 'Persist NavigationSession updates via OffscreenNavigationUca',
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
    ];
  }

  protected override onReady(): void {
    this.updateDisposition({
      ready: true,
      pendingToolsFetch: { events: [...TOOL_DISPATCHER_DOMAIN_TOOL_EVENTS], timestamp: Date.now() },
    });
  }

  private handleExecuteBatch(signal: Signal): void {
    const parsed = toolDispatcherExecuteBatchPayloadSchema.safeParse(signal?.value);
    if (parsed.success && parsed.data.steps.length > 0) {
      const patch = this.buildExecuteBatchPatch(parsed.data.taskId, parsed.data.steps);
      this.updateDisposition(patch);
    }
  }

  private handleCancel(signal: Signal): void {
    const parsed = toolDispatcherCancelPayloadSchema.safeParse(signal?.value);
    const reason = parsed.success ? (parsed.data?.reason ?? 'cancelled') : 'cancelled';
    const keepPersistent = Boolean(parsed.success && parsed.data?.keepPersistent);
    const activeStorage = this.body?.activeStorageCall ?? null;
    const activeDesc = activeStorage ? this.body?.toolsByName?.[activeStorage.tool] : undefined;
    const preserveActiveWrite = Boolean(
      keepPersistent && activeStorage && activeDesc?.persistOnCancel === true,
    );
    const nextCancelledIds = preserveActiveWrite
      ? (this.body?.cancelledCallIds ?? [])
      : this.collectCancellableCallIds();
    const patch: Partial<ToolDispatcherBody> = {
      activeTaskId: null,
      activeNavigationStep: null,
      activeVisualCaptureCallId: null,
      activePageTextReadCallId: null,
      pendingNavigationCancel: { reason },
      cancelledCallIds: nextCancelledIds,
      ...(preserveActiveWrite
        ? { pendingStorageQueue: [] }
        : { activeStorageCall: null, pendingStorageQueue: [] }),
    };
    this.updateDisposition(patch);
  }

  private handleRefreshTools(_signal: Signal): void {
    this.updateDisposition({
      pendingToolsFetch: { events: [...TOOL_DISPATCHER_DOMAIN_TOOL_EVENTS], timestamp: Date.now() },
    });
  }

  private handleObservePage(signal: Signal): void {
    const parsed = toolDispatcherObservePagePayloadSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      const tabId = parsed.data.tabId ?? this.body?.navigationSession?.currentTabId ?? null;
      this.updateDisposition({
        pendingStorageDispatch: {
          event: TOOL_DISPATCHER_DOMAIN_CALL_EVENT_MAP['interaction-page'],
          value: {
            callId: `observe_${Date.now()}`,
            tool: 'page.observe',
            name: 'page.observe',
            args: tabId !== null ? { tabId } : {},
          },
        },
      });
    }
  }

  private handleCaptureVisible(signal: Signal): void {
    const parsed = toolDispatcherCaptureVisiblePayloadSchema.safeParse(signal?.value);
    if (parsed.success) {
      this.updateDisposition({
        activeVisualCaptureCallId: parsed.data.callId,
        pendingNavigationExecute: {
          requestId: parsed.data.callId,
          tool: 'capture_visible',
          args: { format: 'jpeg', quality: 65 },
        },
      });
    }
  }

  private handleReadPageText(signal: Signal): void {
    const parsed = toolDispatcherReadPageTextPayloadSchema.safeParse(signal?.value);
    if (parsed.success) {
      const tabId = parsed.data.tabId ?? this.body?.navigationSession?.currentTabId ?? null;
      this.updateDisposition({
        activePageTextReadCallId: parsed.data.callId,
        pendingStorageDispatch: {
          event: TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_CALL,
          value: {
            callId: parsed.data.callId,
            name: 'page.read_text',
            args: tabId !== null ? { tabId } : {},
          },
        },
      });
    }
  }

  private handleGetSession(signal: Signal): void {
    const parsed = toolDispatcherGetSessionPayloadSchema.safeParse(signal?.value);
    const requestId = parsed.success ? parsed.data?.requestId : undefined;
    this.updateDisposition({
      pendingNavigationGetSession: {
        ...(requestId ? { requestId } : {}),
        timestamp: Date.now(),
      },
    });
  }

  private handleSetSession(signal: Signal): void {
    const parsed = setSessionInputSchema.safeParse(signal?.value);
    if (parsed.success) {
      this.updateDisposition({
        pendingNavigationSetSession: parsed.data,
      });
    }
  }

  private handlePublishConfirmation(signal: Signal): void {
    const parsed = toolDispatcherPublishConfirmationPayloadSchema.safeParse(signal?.value);
    if (parsed.success) {
      this.updateDisposition({
        pendingStorageDispatch: {
          event: TOOL_DISPATCHER_STORAGE_EVENTS.CONFIRMATION_REQUIRED,
          value: parsed.data,
        },
      });
    }
  }

  private handleNavigationCompleted(signal: Signal): void {
    const completed = signal?.value as NavigationCompletedResult | undefined;
    const activeCaptureId = this.body?.activeVisualCaptureCallId ?? null;
    const isVisualCapture = Boolean(
      completed &&
        completed.tool === 'capture_visible' &&
        activeCaptureId &&
        (!completed.requestId || completed.requestId === activeCaptureId),
    );
    const activeNav = this.body?.activeNavigationStep ?? null;
    const isTurnNav = Boolean(
      !isVisualCapture &&
        completed &&
        activeNav &&
        (!completed.requestId || completed.requestId === activeNav.stepId),
    );
    let patch: Partial<ToolDispatcherBody> | null = null;
    if (isVisualCapture && completed && activeCaptureId) {
      patch = this.buildVisualCaptureCompletedPatch(completed, activeCaptureId);
    } else if (isTurnNav && completed && activeNav) {
      patch = this.buildNavigationStepCompletedPatch(completed, activeNav);
    }
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private handleNavigationPageChanged(signal: Signal): void {
    const event = signal?.value as NavigationPageChangedResult | undefined;
    if (event) {
      this.updateDisposition({
        ...(event.session ? { navigationSession: event.session } : {}),
        pendingPageChanged: event,
      });
    }
  }

  private handleNavigationSessionUpdated(signal: Signal): void {
    const updated = signal?.value as NavigationSessionUpdatedResult | undefined;
    if (updated?.session) {
      this.updateDisposition({
        navigationSession: updated.session,
        pendingSessionUpdated: updated,
      });
    }
  }

  private handleNavigationCancelled(signal: Signal): void {
    const cancelled = signal?.value as NavigationCancelledResult | undefined;
    const activeNav = this.body?.activeNavigationStep ?? null;
    if (cancelled && activeNav) {
      const desc = this.body?.toolsByName?.[activeNav.tool];
      this.updateDisposition({
        activeNavigationStep: null,
        pendingStepCompleted: {
          taskId: activeNav.taskId,
          callId: activeNav.stepId,
          stepId: activeNav.stepId,
          tool: activeNav.tool,
          domain: desc?.domain ?? 'navigation',
          args: activeNav.args,
          ok: false,
          summary: cancelled.reason ?? 'Navigation cancelled',
          data: {},
          readOnly: Boolean(desc?.readOnly),
          isNavigationAction: true,
          triggersVisualCapture: Boolean(desc?.triggersVisualCapture),
          triggersAssistedPageLoad: Boolean(desc?.triggersAssistedPageLoad),
          timestamp: Date.now(),
        },
      });
    }
  }

  private handleNavigationFailed(signal: Signal): void {
    const failed = signal?.value as NavigationFailedResult | undefined;
    const activeCaptureId = this.body?.activeVisualCaptureCallId ?? null;
    const isCaptureFail = Boolean(
      failed &&
        activeCaptureId &&
        (failed.tool === 'capture_visible' || failed.requestId === activeCaptureId),
    );
    let patch: Partial<ToolDispatcherBody> | null = null;
    if (isCaptureFail && failed && activeCaptureId) {
      patch = {
        activeVisualCaptureCallId: null,
        pendingVisualCaptureFailed: {
          callId: activeCaptureId,
          message: failed.message,
          timestamp: Date.now(),
        },
      };
    } else if (failed) {
      patch = this.buildTurnNavigationFailedPatch(failed);
    }
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private handleCommunicationChanged(signal: Signal): void {
    this.onNavigationToolsChanged(signal);
    this.onUserDataToolsChanged(signal);
    this.onInteractionPageToolsChanged(signal);
    this.onSidePanelToolsChanged(signal);
    this.onUserDataResult(signal);
    this.onUserDataError(signal);
    this.onInteractionPageResult(signal);
    this.onInteractionPageError(signal);
    this.onInteractionPageEvent(signal);
    this.onSidePanelResult(signal);
    this.onSidePanelError(signal);
    this.onConfirmationResponse(signal);
  }

  private isNavigationDescriptor(desc?: PublishedToolDescriptor): boolean {
    return desc?.domain === 'navigation' || desc?.executor === 'navigation';
  }

  private buildExecuteBatchPatch(
    taskId: string,
    steps: ToolDispatcherStep[],
  ): Partial<ToolDispatcherBody> {
    const toolsByName = this.body?.toolsByName ?? {};
    const navStep = steps.find((step) => this.isNavigationDescriptor(toolsByName[step.tool]));
    const sessionTabId = this.body?.navigationSession?.currentTabId;
    const storageDispatches: ToolDispatcherStorageCall[] = [];
    for (const step of steps) {
      const desc = toolsByName[step.tool];
      if (!this.isNavigationDescriptor(desc)) {
        const domain =
          desc?.domain && desc.domain !== 'navigation' ? desc.domain : 'interaction-page';
        const event = TOOL_DISPATCHER_DOMAIN_CALL_EVENT_MAP[domain];
        const resolvedArgs =
          domain === 'interaction-page' &&
          typeof step.args.tabId !== 'number' &&
          typeof sessionTabId === 'number'
            ? { ...step.args, tabId: sessionTabId }
            : step.args;
        storageDispatches.push({
          callId: step.callId,
          stepId: step.stepId,
          domain,
          event,
          tool: step.tool,
          args: resolvedArgs,
          timestamp: Date.now(),
        });
      }
    }
    const activeStorage = this.body?.activeStorageCall ?? null;
    const queue = [...(this.body?.pendingStorageQueue ?? []), ...storageDispatches];
    const promoted = !activeStorage ? (queue.shift() ?? null) : activeStorage;
    const shouldDispatchStorage = Boolean(!activeStorage && promoted);
    return {
      activeTaskId: taskId,
      ...(navStep
        ? {
            activeNavigationStep: {
              taskId,
              stepId: navStep.stepId,
              tool: navStep.tool,
              args: navStep.args,
            },
            pendingNavigationExecute: {
              requestId: navStep.stepId,
              tool: navStep.tool as NavigationToolName,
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

  private buildVisualCaptureCompletedPatch(
    completed: NavigationCompletedResult,
    callId: string,
  ): Partial<ToolDispatcherBody> {
    const rawImage = completed.data?.imageDataUrl;
    const imageDataUrl = typeof rawImage === 'string' && rawImage.length > 0 ? rawImage : '';
    const url = typeof completed.data?.url === 'string' ? completed.data.url.trim() : undefined;
    const title = typeof completed.data?.title === 'string' ? completed.data.title.trim() : undefined;
    let patch: Partial<ToolDispatcherBody>;
    if (imageDataUrl) {
      patch = {
        activeVisualCaptureCallId: null,
        pendingVisualCaptured: {
          callId,
          imageDataUrl,
          ...(url ? { url } : {}),
          ...(title ? { title } : {}),
          timestamp: Date.now(),
        },
      };
    } else {
      patch = {
        activeVisualCaptureCallId: null,
        pendingVisualCaptureFailed: {
          callId,
          message: 'Empty visual capture image.',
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
    return {
      ...(completed.session ? { navigationSession: completed.session } : {}),
      activeNavigationStep: null,
      pendingStepCompleted: {
        taskId: activeNav.taskId,
        callId: activeNav.stepId,
        stepId: activeNav.stepId,
        tool: activeNav.tool,
        domain: desc?.domain ?? 'navigation',
        args: activeNav.args,
        ok: true,
        summary: completed.summary,
        data: completed.data ?? {},
        readOnly: Boolean(desc?.readOnly),
        isNavigationAction: true,
        triggersVisualCapture: Boolean(desc?.triggersVisualCapture),
        triggersAssistedPageLoad: Boolean(desc?.triggersAssistedPageLoad),
        ...(completed.session ? { session: completed.session } : {}),
        timestamp: Date.now(),
      },
    };
  }

  private buildTurnNavigationFailedPatch(failed: NavigationFailedResult): Partial<ToolDispatcherBody> {
    const activeNav = this.body?.activeNavigationStep ?? null;
    let patch: Partial<ToolDispatcherBody>;
    if (activeNav) {
      const desc = this.body?.toolsByName?.[activeNav.tool];
      patch = {
        activeNavigationStep: null,
        pendingStepCompleted: {
          taskId: activeNav.taskId,
          callId: activeNav.stepId,
          stepId: activeNav.stepId,
          tool: activeNav.tool,
          domain: desc?.domain ?? 'navigation',
          args: activeNav.args,
          ok: false,
          summary: failed.message,
          data: {},
          readOnly: Boolean(desc?.readOnly),
          isNavigationAction: true,
          triggersVisualCapture: Boolean(desc?.triggersVisualCapture),
          triggersAssistedPageLoad: Boolean(desc?.triggersAssistedPageLoad),
          timestamp: failed.timestamp,
        },
      };
    } else {
      patch = {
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
      this.updateDisposition({
        domainTools: nextDomainTools,
        toolsByName,
        pendingToolsUpdated: {
          domainTools: nextDomainTools,
          toolsByName,
          timestamp: Date.now(),
        },
      });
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
    const matched = Boolean(env && (!expectedCallId || !env.callId || env.callId === expectedCallId));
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

  private handleStorageOutcomeSignal(signal: Signal, isErrorChannel: boolean): void {
    const rawValue = signal?.value as { callId?: string } | undefined;
    const rawCallId = rawValue?.callId;
    const isInternalObserve = Boolean(rawCallId?.startsWith('observe_'));
    const activeTextReadId = this.body?.activePageTextReadCallId ?? null;
    const isPageTextRead = Boolean(rawCallId && activeTextReadId && rawCallId === activeTextReadId);
    let patch: Partial<ToolDispatcherBody> | null = null;
    if (isPageTextRead && activeTextReadId) {
      const outcome = this.validateToolResultEnvelope(signal?.value, activeTextReadId, isErrorChannel);
      const text = typeof outcome.data?.text === 'string' ? outcome.data.text.trim() : '';
      patch = {
        activePageTextReadCallId: null,
        pendingPageTextRead: {
          callId: activeTextReadId,
          ok: outcome.ok,
          text,
          summary: outcome.summary,
          timestamp: Date.now(),
        },
      };
    } else if (!isInternalObserve) {
      patch = this.resolveRegularStorageOutcomePatch(signal?.value, rawCallId, isErrorChannel);
    }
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
      patch = { cancelledCallIds: cancelled.filter((id) => id !== callId) };
    }
    return patch;
  }

  private buildStorageStepSettledPatch(
    activeCall: ToolDispatcherStorageCall,
    outcome: { ok: boolean; summary: string; data: Record<string, unknown> },
  ): Partial<ToolDispatcherBody> {
    const remainingQueue = [...(this.body?.pendingStorageQueue ?? [])];
    const nextCall = remainingQueue.shift() ?? null;
    const desc = this.body?.toolsByName?.[activeCall.tool];
    const taskId = this.body?.activeTaskId ?? '';
    return {
      activeStorageCall: nextCall,
      pendingStorageQueue: remainingQueue,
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
      pendingStepCompleted: {
        taskId,
        callId: activeCall.callId,
        stepId: activeCall.stepId,
        tool: activeCall.tool,
        domain: activeCall.domain,
        args: activeCall.args,
        ok: outcome.ok,
        summary: outcome.summary,
        data: outcome.data,
        readOnly: Boolean(desc?.readOnly),
        isNavigationAction: false,
        triggersVisualCapture: Boolean(desc?.triggersVisualCapture),
        triggersAssistedPageLoad: Boolean(desc?.triggersAssistedPageLoad),
        timestamp: Date.now(),
      },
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
    this.handleStorageOutcomeSignal(signal, false);
  }

  @onStorageChanged(TOOL_DISPATCHER_STORAGE_EVENTS.USER_DATA_ERROR)
  private onUserDataError(signal: Signal): void {
    this.handleStorageOutcomeSignal(signal, true);
  }

  @onStorageChanged(TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_RESULT)
  private onInteractionPageResult(signal: Signal): void {
    this.handleStorageOutcomeSignal(signal, false);
  }

  @onStorageChanged(TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_ERROR)
  private onInteractionPageError(signal: Signal): void {
    this.handleStorageOutcomeSignal(signal, true);
  }

  @onStorageChanged(TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_EVENT)
  private onInteractionPageEvent(signal: Signal): void {
    const parsed = interactionPageEventSchema.safeParse(signal?.value);
    if (parsed.success) {
      this.updateDisposition({ pendingPageEvent: parsed.data });
    }
  }

  @onStorageChanged(TOOL_DISPATCHER_STORAGE_EVENTS.SIDE_PANEL_RESULT)
  private onSidePanelResult(signal: Signal): void {
    this.handleStorageOutcomeSignal(signal, false);
  }

  @onStorageChanged(TOOL_DISPATCHER_STORAGE_EVENTS.SIDE_PANEL_ERROR)
  private onSidePanelError(signal: Signal): void {
    this.handleStorageOutcomeSignal(signal, true);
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
    if (parsed.success) {
      this.updateDisposition({ pendingConfirmationResponse: parsed.data });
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

  @onDispositionPresent<NavigationExecutePayload>('pendingNavigationExecute')
  private onPendingNavigationExecutePresent(payload: NavigationExecutePayload): void {
    this.pulse(NavigationSignalType.EXECUTE, payload);
  }

  @onDispositionPresent<NavigationCancelPayload>('pendingNavigationCancel')
  private onPendingNavigationCancelPresent(payload: NavigationCancelPayload): void {
    this.pulse(NavigationSignalType.CANCEL, payload);
  }

  @onDispositionPresent<{ requestId?: string; timestamp: number }>('pendingNavigationGetSession')
  private onPendingNavigationGetSessionPresent(payload: { requestId?: string }): void {
    this.pulse(NavigationSignalType.GET_SESSION, {
      ...(payload.requestId ? { requestId: payload.requestId } : {}),
    });
  }

  @onDispositionPresent<SetSessionInput>('pendingNavigationSetSession')
  private onPendingNavigationSetSessionPresent(payload: SetSessionInput): void {
    this.pulse(NavigationSignalType.SET_SESSION, payload);
  }

  @onDispositionPresent<ToolDispatcherToolsUpdated>('pendingToolsUpdated')
  private onPendingToolsUpdatedPresent(payload: ToolDispatcherToolsUpdated): void {
    this.pulse(SignalType.TOOLS_UPDATED, payload);
  }

  @onDispositionPresent<ToolDispatcherStepCompleted>('pendingStepCompleted')
  private onPendingStepCompletedPresent(payload: ToolDispatcherStepCompleted): void {
    this.pulse(SignalType.STEP_COMPLETED, payload);
  }

  @onDispositionPresent<ToolDispatcherVisualCaptured>('pendingVisualCaptured')
  private onPendingVisualCapturedPresent(payload: ToolDispatcherVisualCaptured): void {
    this.pulse(SignalType.VISUAL_CAPTURED, payload);
  }

  @onDispositionPresent<ToolDispatcherVisualCaptureFailed>('pendingVisualCaptureFailed')
  private onPendingVisualCaptureFailedPresent(payload: ToolDispatcherVisualCaptureFailed): void {
    this.pulse(SignalType.VISUAL_CAPTURE_FAILED, payload);
  }

  @onDispositionPresent<ToolDispatcherPageTextRead>('pendingPageTextRead')
  private onPendingPageTextReadPresent(payload: ToolDispatcherPageTextRead): void {
    this.pulse(SignalType.PAGE_TEXT_READ, payload);
  }

  @onDispositionPresent<NavigationPageChangedResult>('pendingPageChanged')
  private onPendingPageChangedPresent(payload: NavigationPageChangedResult): void {
    this.pulse(SignalType.PAGE_CHANGED, payload);
  }

  @onDispositionPresent<NavigationSessionUpdatedResult>('pendingSessionUpdated')
  private onPendingSessionUpdatedPresent(payload: NavigationSessionUpdatedResult): void {
    this.pulse(SignalType.SESSION_UPDATED, payload);
  }

  @onDispositionPresent<Record<string, unknown>>('pendingPageEvent')
  private onPendingPageEventPresent(payload: Record<string, unknown>): void {
    this.pulse(SignalType.PAGE_EVENT, payload);
  }

  @onDispositionPresent<ToolDispatcherConfirmationResponse>('pendingConfirmationResponse')
  private onPendingConfirmationResponsePresent(payload: ToolDispatcherConfirmationResponse): void {
    this.pulse(SignalType.CONFIRMATION_RESPONSE, payload);
  }

  @onDispositionPresent<ToolDispatcherFailed>('pendingFailed')
  private onPendingFailedPresent(payload: ToolDispatcherFailed): void {
    this.pulse(SignalType.FAILED, payload);
  }
}

export default OffscreenToolDispatcherUca;
