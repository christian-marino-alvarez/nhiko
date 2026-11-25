import {
  Uca,
  onDispositionChanged,
  type Cooky,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import { onStorageChanged } from '@nhiko/capability-communication/decorators';
import {
  Communication,
  DataType as CommunicationDataType,
  SignalType as CommunicationSignalType,
} from '@nhiko/capability-communication/engine/offscreen';
import {
  DataType as NavigationSessionDataType,
  SignalType as NavigationSessionSignalType,
} from '@nhiko/uca-navigation-session/constants';
import { OffscreenNavigationSessionUca } from '@nhiko/uca-navigation-session/engine/offscreen';
import {
  appendOrUpdateNavigationVisit,
  createDefaultNavigationSyncState,
  createEmptyNavigationSession,
} from '@nhiko/uca-navigation-session/schema';
import type {
  NavigationSessionHistoryResult,
  NavigationSessionHydratedResult,
  NavigationSessionSavedResult,
  NavigationSessionSyncResult,
} from '@nhiko/uca-navigation-session/types';
import {
  DataType as LlmDataType,
  LlmIntent,
  LlmRoutingPolicy,
  SignalType as LlmSignalType,
} from '@nhiko/uca-llm/constants';
import { OffscreenLlmUca } from '@nhiko/uca-llm/engine/offscreen';
import type { LlmResponseResult } from '@nhiko/uca-llm/types';
import {
  AIM,
  DataType,
  MAX_NAVIGATION_INSPECTION_STEPS,
  NAVIGATION_DEFAULT_LANGUAGE,
  NAVIGATION_FOLLOWUP_ACTION_PATTERN,
  NAVIGATION_INTERNAL_CALL_NAMES,
  NAVIGATION_PURE_QUERY_PATTERN,
  NAVIGATION_STORAGE_EVENTS,
  OFFSCREEN_ID,
  SignalType,
} from '../constants.mjs';
import {
  buildInitialSearchQueryFromRequirements,
  buildNavigationSystemInstruction,
  buildNavigationTurnPrompt,
  isInspectionNavigationTool,
  NAVIGATION_LLM_RESPONSE_JSON_SCHEMA,
  navigationCancelPayloadSchema,
  navigationCancelledResultSchema,
  navigationCompletedResultSchema,
  navigationEngineEventSchema,
  navigationEngineResultSchema,
  navigationFailedResultSchema,
  navigationGetSessionPayloadSchema,
  navigationPageChangedResultSchema,
  navigationRequestPayloadSchema,
  navigationSessionUpdatedResultSchema,
  navigationSetSyncPayloadSchema,
  navigationSyncUpdatedResultSchema,
  parseNavigationLlmResponse,
  resolveNavigationToolDescriptors,
  summarizeNavigationActionOutcome,
  summarizeNavigationPageUpdate,
} from '../schema.mjs';
import type {
  NavigationCancelPayload,
  NavigationEngineEvent,
  NavigationEngineResult,
  NavigationRequestPayload,
  NavigationSetSyncPayload,
  NavigationToolName,
  OffscreenNavigationBody,
} from '../types.mjs';

function createInitialOffscreenNavigationBody(): OffscreenNavigationBody {
  return {
    language: NAVIGATION_DEFAULT_LANGUAGE,
    llmConfigured: false,
    llmReady: false,
    session: createEmptyNavigationSession(),
    sync: createDefaultNavigationSyncState(),
    requestToken: 0,
    activeRequest: null,
    activeRequestToken: 0,
    inspectionStep: 0,
    activeCallId: null,
    activeTool: null,
    activeArgs: null,
    pendingVisitContext: null,
    pendingQuery: null,
    liveBrowserData: null,
    hydrateEventId: 0,
    llmConfigureEventId: 0,
    llmInferEventId: 0,
    pendingLlmPrompt: null,
    llmCancelEventId: 0,
    engineCallEventId: 0,
    pendingEngineCall: null,
    recordVisitEventId: 0,
    pendingRecordVisit: null,
    updateRefEventId: 0,
    pendingUpdateRef: null,
    setSyncEventId: 0,
    pendingSetSync: null,
    getHistoryEventId: 0,
    pendingGetHistory: null,
    completedEventId: 0,
    pendingCompletedResult: null,
    pageChangedEventId: 0,
    pendingPageChangedResult: null,
    sessionUpdatedEventId: 0,
    pendingSessionUpdatedResult: null,
    syncUpdatedEventId: 0,
    pendingSyncUpdatedResult: null,
    cancelledEventId: 0,
    pendingCancelledResult: null,
    failedEventId: 0,
    pendingFailedResult: null,
  };
}

function isPageLoadingTool(tool: NavigationToolName): boolean {
  return (
    tool === 'search' ||
    tool === 'navigate' ||
    tool === 'open_tab' ||
    tool === 'back' ||
    tool === 'forward' ||
    tool === 'reload'
  );
}

export class OffscreenNavigationUca extends Uca<OffscreenNavigationBody> {
  static readonly __ID__: string = OFFSCREEN_ID;
  static readonly AIM: string = AIM;

  static override disposition: Disposition<OffscreenNavigationBody> = {
    aim: {
      description: OffscreenNavigationUca.AIM,
      body: createInitialOffscreenNavigationBody(),
    },
    reactTo: [
      SignalType.REQUEST,
      SignalType.CANCEL,
      SignalType.SET_SYNC,
      SignalType.GET_SESSION,
      NavigationSessionSignalType.HYDRATED,
      NavigationSessionSignalType.SAVED,
      NavigationSessionSignalType.SYNC_UPDATED,
      NavigationSessionSignalType.HISTORY,
      NavigationSessionSignalType.ERROR,
      LlmSignalType.SESSION_CREATED,
      LlmSignalType.RESPONSE,
      LlmSignalType.ERROR,
      CommunicationSignalType.CHANGED,
    ],
    inputs: [
      {
        signal: SignalType.REQUEST,
        type: DataType.REQUEST_PAYLOAD,
        schema: navigationRequestPayloadSchema,
        description: 'Plan and execute browser navigation triggered by Assistant navigationContext node',
        handler: OffscreenNavigationUca.prototype.handleRequest,
      },
      {
        signal: SignalType.CANCEL,
        type: DataType.CANCEL_PAYLOAD,
        schema: navigationCancelPayloadSchema,
        description: 'Abort active navigation planning/load and clear pending Assistant sync flag',
        handler: OffscreenNavigationUca.prototype.handleCancel,
      },
      {
        signal: SignalType.SET_SYNC,
        type: DataType.SET_SYNC_PAYLOAD,
        schema: navigationSetSyncPayloadSchema,
        description: 'Persist or clear pendingAssistantInference flag in nhiko:navigation:sync Storage',
        handler: OffscreenNavigationUca.prototype.handleSetSync,
      },
      {
        signal: SignalType.GET_SESSION,
        type: DataType.GET_SESSION_PAYLOAD,
        schema: navigationGetSessionPayloadSchema,
        description: 'Emit current NavigationSession and sync state snapshot',
        handler: OffscreenNavigationUca.prototype.handleGetSession,
      },
      {
        signal: NavigationSessionSignalType.HYDRATED,
        type: NavigationSessionDataType.HYDRATED_RESULT,
        description: 'Hydrate persisted NavigationSession and sync state from Storage',
        handler: OffscreenNavigationUca.prototype.handleSessionHydrated,
      },
      {
        signal: NavigationSessionSignalType.SAVED,
        type: NavigationSessionDataType.SAVED_RESULT,
        description: 'React to persisted NavigationSession writes',
        handler: OffscreenNavigationUca.prototype.handleSessionSaved,
      },
      {
        signal: NavigationSessionSignalType.SYNC_UPDATED,
        type: NavigationSessionDataType.SYNC_RESULT,
        description: 'React to persisted nhiko:navigation:sync updates',
        handler: OffscreenNavigationUca.prototype.handleSessionSyncUpdated,
      },
      {
        signal: NavigationSessionSignalType.HISTORY,
        type: NavigationSessionDataType.HISTORY_RESULT,
        description: 'Receive contextual navigation history for get_navigation_history tool',
        handler: OffscreenNavigationUca.prototype.handleSessionHistoryResult,
      },
      {
        signal: NavigationSessionSignalType.ERROR,
        type: NavigationSessionDataType.ERROR_RESULT,
        description: 'Log NavigationSession storage errors',
        handler: OffscreenNavigationUca.prototype.handleSessionError,
      },
      {
        signal: LlmSignalType.SESSION_CREATED,
        type: LlmDataType.SESSION_CREATED_RESULT,
        description: 'Mark isolated Navigation LLM session ready',
        handler: OffscreenNavigationUca.prototype.handleLlmSessionCreated,
      },
      {
        signal: LlmSignalType.RESPONSE,
        type: LlmDataType.RESPONSE_RESULT,
        description: 'Receive structured WebMCP navigation tool call from Navigation LLM',
        handler: OffscreenNavigationUca.prototype.handleLlmResponse,
      },
      {
        signal: LlmSignalType.ERROR,
        type: LlmDataType.ERROR_RESULT,
        description: 'Handle isolated Navigation LLM inference failures',
        handler: OffscreenNavigationUca.prototype.handleLlmError,
      },
      {
        signal: CommunicationSignalType.CHANGED,
        type: CommunicationDataType.CHANGED_PAYLOAD,
        description: 'Receive navigation.result and navigation.event signals from EngineNavigationUca',
        handler: OffscreenNavigationUca.prototype.handleCommunicationChanged,
      },
    ],
    outputs: [
      {
        signal: SignalType.COMPLETED,
        type: DataType.COMPLETED_RESULT,
        schema: navigationCompletedResultSchema,
        description: 'Emit completed navigation or live tab/window/history query outcome to Assistant',
      },
      {
        signal: SignalType.PAGE_CHANGED,
        type: DataType.PAGE_CHANGED_RESULT,
        schema: navigationPageChangedResultSchema,
        description: 'Emit settled assisted or manual page visit with NavigationSession to Assistant',
      },
      {
        signal: SignalType.SESSION_UPDATED,
        type: DataType.SESSION_UPDATED_RESULT,
        schema: navigationSessionUpdatedResultSchema,
        description: 'Emit NavigationSession state change (hydration or active ref cleanup)',
      },
      {
        signal: SignalType.SYNC_UPDATED,
        type: DataType.SYNC_UPDATED_RESULT,
        schema: navigationSyncUpdatedResultSchema,
        description: 'Emit nhiko:navigation:sync flag update to Assistant',
      },
      {
        signal: SignalType.CANCELLED,
        type: DataType.CANCELLED_RESULT,
        schema: navigationCancelledResultSchema,
        description: 'Confirm navigation cancellation cleanly without forcing Assistant speech',
      },
      {
        signal: SignalType.FAILED,
        type: DataType.FAILED_RESULT,
        schema: navigationFailedResultSchema,
        description: 'Emit navigation planning or Chrome API failure to Assistant',
      },
      {
        signal: NavigationSessionSignalType.HYDRATE,
        type: NavigationSessionDataType.HYDRATE_PAYLOAD,
        description: 'Hydrate NavigationSession from Storage on startup',
      },
      {
        signal: NavigationSessionSignalType.RECORD_VISIT,
        type: NavigationSessionDataType.RECORD_VISIT_PAYLOAD,
        description: 'Persist contextual visit into NavigationSession Storage',
      },
      {
        signal: NavigationSessionSignalType.UPDATE_ACTIVE_REF,
        type: NavigationSessionDataType.UPDATE_ACTIVE_REF_PAYLOAD,
        description: 'Persist active currentTabId/currentWindowId updates into NavigationSession Storage',
      },
      {
        signal: NavigationSessionSignalType.SET_SYNC,
        type: NavigationSessionDataType.SET_SYNC_PAYLOAD,
        description: 'Persist pendingAssistantInference sync flag into Storage',
      },
      {
        signal: NavigationSessionSignalType.GET_HISTORY,
        type: NavigationSessionDataType.GET_HISTORY_PAYLOAD,
        description: 'Query persisted contextual visit history in < 1 ms',
      },
      {
        signal: LlmSignalType.CONFIGURE,
        type: LlmDataType.CONFIGURE_PAYLOAD,
        description: 'Configure isolated OffscreenLlmUca for navigation tool planning',
      },
      {
        signal: LlmSignalType.INFER,
        type: LlmDataType.INFER_PAYLOAD,
        description: 'Invoke stateless Navigation LLM tool selection',
      },
      {
        signal: LlmSignalType.CANCEL,
        type: LlmDataType.CANCEL_PAYLOAD,
        description: 'Cancel active Navigation LLM inference on cancel or preemption',
      },
      {
        signal: CommunicationSignalType.SET,
        type: CommunicationDataType.SET_PAYLOAD,
        description: 'Dispatch navigation.call commands to EngineNavigationUca via Session Storage',
      },
    ],
  };

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Communication, { source: `${this.id}:${Communication.__ID__}` }),
      this.addToCatalog(OffscreenLlmUca, { source: `${this.id}:${OffscreenLlmUca.__ID__}` }),
      this.addToCatalog(OffscreenNavigationSessionUca, {
        source: `${this.id}:${OffscreenNavigationSessionUca.__ID__}`,
      }),
    ];
  }

  public constructor(id: string = OffscreenNavigationUca.__ID__) {
    super(id);
  }

  protected override onReady(): void {
    this.updateDisposition({
      hydrateEventId: (this.body?.hydrateEventId ?? 0) + 1,
      llmConfigureEventId: (this.body?.llmConfigureEventId ?? 0) + 1,
      llmConfigured: true,
    });
  }

  private handleRequest(signal: Signal): void {
    const parsed = navigationRequestPayloadSchema.safeParse(signal?.value);
    if (parsed.success) {
      const request = parsed.data as NavigationRequestPayload;
      const lang = request.language ?? this.body?.language ?? NAVIGATION_DEFAULT_LANGUAGE;
      const nextToken = (this.body?.requestToken ?? 0) + 1;
      const session = this.body?.session ?? createEmptyNavigationSession();
      const shouldFastPathInitialSearch = Boolean(
        request.initialSearch &&
          session.currentTabId === null &&
          session.history.length === 0 &&
          request.requirements &&
          Object.keys(request.requirements).length > 0,
      );

      if (shouldFastPathInitialSearch) {
        const query = buildInitialSearchQueryFromRequirements(
          request.requirements,
          request.navigationContext,
          lang,
        );
        const callId = `nav_call_${Date.now()}_${nextToken}`;
        const args = { query };
        console.info('[OffscreenNavigation] ⚡ fast-path initial search:', JSON.stringify(args));
        this.updateDisposition({
          language: lang,
          requestToken: nextToken,
          activeRequest: request,
          activeRequestToken: nextToken,
          inspectionStep: 0,
          liveBrowserData: null,
          activeCallId: callId,
          activeTool: 'search',
          activeArgs: args,
          pendingVisitContext: request.navigationContext,
          pendingQuery: query,
          pendingEngineCall: {
            callId,
            requestId: request.requestId,
            name: 'search',
            args,
            context: request.navigationContext,
            query,
            timestamp: Date.now(),
          },
          engineCallEventId: (this.body?.engineCallEventId ?? 0) + 1,
        });
      } else {
        const prompt = buildNavigationTurnPrompt({
          request,
          session,
          liveBrowserData: null,
          language: lang,
        });
        console.info('[OffscreenNavigation] 📥 request:', JSON.stringify({
          requestId: request.requestId,
          navigationContext: request.navigationContext,
          currentTabId: session.currentTabId,
        }));
        this.updateDisposition({
          language: lang,
          requestToken: nextToken,
          activeRequest: request,
          activeRequestToken: nextToken,
          inspectionStep: 0,
          liveBrowserData: null,
          activeCallId: null,
          activeTool: null,
          activeArgs: null,
          pendingVisitContext: request.navigationContext,
          pendingQuery: null,
          pendingLlmPrompt: prompt,
          llmInferEventId: (this.body?.llmInferEventId ?? 0) + 1,
        });
      }
    }
  }

  private handleCancel(signal: Signal): void {
    const payload = (signal?.value ?? {}) as NavigationCancelPayload;
    const reason = payload?.reason ?? 'user-cancelled';
    const nextToken = (this.body?.requestToken ?? 0) + 1;
    const session = this.body?.session ?? createEmptyNavigationSession();
    const nextSync = {
      ...(this.body?.sync ?? createDefaultNavigationSyncState()),
      pendingAssistantInference: false,
      reason,
      updatedAt: Date.now(),
    };
    const cancelCallId = `nav_cancel_${Date.now()}_${nextToken}`;
    const priorRequestId = this.body?.activeRequest?.requestId;

    console.info('[OffscreenNavigation] 🛑 cancel:', reason);

    this.updateDisposition({
      requestToken: nextToken,
      activeRequest: null,
      activeRequestToken: nextToken,
      inspectionStep: 0,
      activeCallId: null,
      activeTool: null,
      activeArgs: null,
      pendingVisitContext: null,
      pendingQuery: null,
      liveBrowserData: null,
      pendingLlmPrompt: null,
      sync: nextSync,
      llmCancelEventId: (this.body?.llmCancelEventId ?? 0) + 1,
      pendingSetSync: {
        pendingAssistantInference: false,
        reason,
      },
      setSyncEventId: (this.body?.setSyncEventId ?? 0) + 1,
      pendingEngineCall: {
        callId: cancelCallId,
        requestId: priorRequestId,
        name: NAVIGATION_INTERNAL_CALL_NAMES.CANCEL_NAVIGATION,
        args: { reason },
        timestamp: Date.now(),
      },
      engineCallEventId: (this.body?.engineCallEventId ?? 0) + 1,
      pendingCancelledResult: {
        ...(priorRequestId ? { requestId: priorRequestId } : {}),
        reason,
        session,
        sync: nextSync,
        timestamp: Date.now(),
      },
      cancelledEventId: (this.body?.cancelledEventId ?? 0) + 1,
    });
  }

  private handleSetSync(signal: Signal): void {
    const parsed = navigationSetSyncPayloadSchema.safeParse(signal?.value);
    if (parsed.success) {
      const payload = parsed.data as NavigationSetSyncPayload;
      this.updateDisposition({
        pendingSetSync: payload,
        setSyncEventId: (this.body?.setSyncEventId ?? 0) + 1,
      });
    }
  }

  private handleGetSession(_signal: Signal): void {
    const session = this.body?.session ?? createEmptyNavigationSession();
    const sync = this.body?.sync ?? createDefaultNavigationSyncState();
    this.updateDisposition({
      pendingSessionUpdatedResult: {
        session,
        sync,
        reason: 'session-requested',
        timestamp: Date.now(),
      },
      sessionUpdatedEventId: (this.body?.sessionUpdatedEventId ?? 0) + 1,
    });
  }

  private handleSessionHydrated(signal: Signal): void {
    const result = signal?.value as NavigationSessionHydratedResult | undefined;
    if (result?.session && result?.sync) {
      this.updateDisposition({
        session: result.session,
        sync: result.sync,
        pendingSessionUpdatedResult: {
          session: result.session,
          sync: result.sync,
          reason: 'hydrated',
          timestamp: result.timestamp,
        },
        sessionUpdatedEventId: (this.body?.sessionUpdatedEventId ?? 0) + 1,
      });
    }
  }

  private handleSessionSaved(signal: Signal): void {
    const result = signal?.value as NavigationSessionSavedResult | undefined;
    if (result?.session && result?.sync) {
      this.updateDisposition({
        session: result.session,
        sync: result.sync,
      });
    }
  }

  private handleSessionSyncUpdated(signal: Signal): void {
    const result = signal?.value as NavigationSessionSyncResult | undefined;
    if (result?.sync) {
      this.updateDisposition({
        sync: result.sync,
        pendingSyncUpdatedResult: {
          sync: result.sync,
          timestamp: result.timestamp,
        },
        syncUpdatedEventId: (this.body?.syncUpdatedEventId ?? 0) + 1,
      });
    }
  }

  private handleSessionHistoryResult(signal: Signal): void {
    const result = signal?.value as NavigationSessionHistoryResult | undefined;
    const activeRequest = this.body?.activeRequest;
    if (result && activeRequest && this.body?.activeTool === 'get_navigation_history') {
      const session = this.body?.session ?? createEmptyNavigationSession();
      const sync = this.body?.sync ?? createDefaultNavigationSyncState();
      const liveData: Record<string, unknown> = {
        history: result.history,
        lastQuery: result.lastQuery,
        currentTabId: result.currentTabId,
        currentWindowId: result.currentWindowId,
      };
      const nextStep = (this.body?.inspectionStep ?? 0) + 1;
      const shouldContinuePlanning =
        nextStep <= MAX_NAVIGATION_INSPECTION_STEPS &&
        this.requestImpliesActionAfterInspection(activeRequest.navigationContext, activeRequest.userMessage);

      if (shouldContinuePlanning) {
        const prompt = buildNavigationTurnPrompt({
          request: activeRequest,
          session,
          liveBrowserData: liveData,
          language: this.body?.language,
        });
        this.updateDisposition({
          inspectionStep: nextStep,
          liveBrowserData: liveData,
          activeTool: null,
          activeArgs: null,
          pendingLlmPrompt: prompt,
          llmInferEventId: (this.body?.llmInferEventId ?? 0) + 1,
        });
      } else {
        this.updateDisposition({
          activeRequest: null,
          activeTool: null,
          activeArgs: null,
          pendingCompletedResult: {
            ...(activeRequest.requestId ? { requestId: activeRequest.requestId } : {}),
            tool: 'get_navigation_history',
            args: this.body?.activeArgs ?? {},
            summary: summarizeNavigationActionOutcome('get_navigation_history', liveData, this.body?.language ?? 'es'),
            session,
            sync,
            data: liveData,
            timestamp: Date.now(),
          },
          completedEventId: (this.body?.completedEventId ?? 0) + 1,
        });
      }
    }
  }

  private handleSessionError(signal: Signal): void {
    const err = signal?.value as { operation?: string; message?: string } | undefined;
    if (err?.message) {
      console.warn(
        `[OffscreenNavigation] NavigationSession error (${err.operation ?? 'unknown'}):`,
        err.message,
      );
    }
  }

  private handleLlmSessionCreated(_signal: Signal): void {
    this.updateDisposition({ llmReady: true });
  }

  private handleLlmResponse(signal: Signal): void {
    const response = signal?.value as LlmResponseResult | undefined;
    const activeRequest = this.body?.activeRequest;
    const isCurrentRequest = Boolean(
      activeRequest && this.body?.activeRequestToken === this.body?.requestToken,
    );

    if (isCurrentRequest && activeRequest) {
      const rawText = response?.text ?? '';
      const parsed = parseNavigationLlmResponse(rawText, activeRequest.navigationContext);
      const session = this.body?.session ?? createEmptyNavigationSession();

      if (!parsed) {
        this.updateDisposition({
          activeRequest: null,
          activeCallId: null,
          activeTool: null,
          activeArgs: null,
          pendingFailedResult: {
            ...(activeRequest.requestId ? { requestId: activeRequest.requestId } : {}),
            operation: 'llm-parse',
            message: 'Navigation planner could not resolve a valid browser tool call.',
            session,
            timestamp: Date.now(),
          },
          failedEventId: (this.body?.failedEventId ?? 0) + 1,
        });
      } else if (parsed.tool === 'get_navigation_history') {
        const limit =
          typeof parsed.args.limit === 'number' && Number.isInteger(parsed.args.limit)
            ? parsed.args.limit
            : undefined;
        this.updateDisposition({
          activeTool: 'get_navigation_history',
          activeArgs: parsed.args,
          pendingVisitContext: parsed.visitContext || activeRequest.navigationContext,
          pendingGetHistory: {
            ...(activeRequest.requestId ? { requestId: activeRequest.requestId } : {}),
            ...(limit ? { limit } : {}),
          },
          getHistoryEventId: (this.body?.getHistoryEventId ?? 0) + 1,
        });
      } else {
        const callId = `nav_call_${Date.now()}_${this.body?.requestToken ?? 0}`;
        const query =
          parsed.tool === 'search' && typeof parsed.args.query === 'string'
            ? parsed.args.query.trim()
            : null;
        console.info(
          '[OffscreenNavigation] 🛠️ planned tool:',
          JSON.stringify({ tool: parsed.tool, args: parsed.args, visitContext: parsed.visitContext }),
        );
        this.updateDisposition({
          activeCallId: callId,
          activeTool: parsed.tool,
          activeArgs: parsed.args,
          pendingVisitContext: parsed.visitContext || activeRequest.navigationContext,
          pendingQuery: query,
          pendingEngineCall: {
            callId,
            requestId: activeRequest.requestId,
            name: parsed.tool,
            args: parsed.args,
            context: parsed.visitContext || activeRequest.navigationContext,
            query,
            timestamp: Date.now(),
          },
          engineCallEventId: (this.body?.engineCallEventId ?? 0) + 1,
        });
      }
    }
  }

  private handleLlmError(signal: Signal): void {
    const err = signal?.value as { operation?: string; message?: string } | undefined;
    const activeRequest = this.body?.activeRequest;
    const isCurrentRequest = Boolean(
      activeRequest && this.body?.activeRequestToken === this.body?.requestToken,
    );

    if (isCurrentRequest && activeRequest) {
      const session = this.body?.session ?? createEmptyNavigationSession();
      this.updateDisposition({
        activeRequest: null,
        activeCallId: null,
        activeTool: null,
        activeArgs: null,
        pendingFailedResult: {
          ...(activeRequest.requestId ? { requestId: activeRequest.requestId } : {}),
          operation: err?.operation ?? 'llm-infer',
          message: err?.message ?? 'Navigation LLM inference failed',
          session,
          timestamp: Date.now(),
        },
        failedEventId: (this.body?.failedEventId ?? 0) + 1,
      });
    }
  }

  private handleCommunicationChanged(signal: Signal): void {
    this.handleEngineResultStorageChanged(signal as Signal<NavigationEngineResult>);
    this.handleEngineEventStorageChanged(signal as Signal<NavigationEngineEvent>);
  }

  @onStorageChanged<NavigationEngineResult>(NAVIGATION_STORAGE_EVENTS.RESULT)
  private handleEngineResultStorageChanged(signal: Signal<NavigationEngineResult>): void {
    const parsed = navigationEngineResultSchema.safeParse(signal?.value);
    if (parsed.success) {
      const result = parsed.data;
      const activeRequest = this.body?.activeRequest;
      const activeTool = this.body?.activeTool;
      const isMatchingCall = Boolean(
        this.body?.activeCallId && result.callId === this.body.activeCallId,
      );

      if (isMatchingCall && activeTool) {
        const session = this.body?.session ?? createEmptyNavigationSession();
        const sync = this.body?.sync ?? createDefaultNavigationSyncState();
        const nextSession = {
          ...session,
          currentTabId: result.tabId !== undefined ? result.tabId : session.currentTabId,
          currentWindowId:
            result.windowId !== undefined ? result.windowId : session.currentWindowId,
        };

        if (!result.ok) {
          this.updateDisposition({
            session: nextSession,
            activeRequest: null,
            activeCallId: null,
            activeTool: null,
            activeArgs: null,
            pendingVisitContext: null,
            pendingQuery: null,
            pendingFailedResult: {
              ...(activeRequest?.requestId ? { requestId: activeRequest.requestId } : {}),
              tool: activeTool,
              operation: activeTool,
              message: result.error ?? 'Browser navigation command failed',
              session: nextSession,
              timestamp: result.timestamp,
            },
            failedEventId: (this.body?.failedEventId ?? 0) + 1,
          });
        } else if (isInspectionNavigationTool(activeTool)) {
          const nextStep = (this.body?.inspectionStep ?? 0) + 1;
          const shouldFollowUp = Boolean(
            activeRequest &&
              nextStep <= MAX_NAVIGATION_INSPECTION_STEPS &&
              this.requestImpliesActionAfterInspection(
                activeRequest.navigationContext,
                activeRequest.userMessage,
              ),
          );

          if (shouldFollowUp && activeRequest) {
            const prompt = buildNavigationTurnPrompt({
              request: activeRequest,
              session: nextSession,
              liveBrowserData: result.data ?? {},
              language: this.body?.language,
            });
            this.updateDisposition({
              session: nextSession,
              inspectionStep: nextStep,
              liveBrowserData: result.data ?? {},
              activeCallId: null,
              activeTool: null,
              activeArgs: null,
              pendingLlmPrompt: prompt,
              llmInferEventId: (this.body?.llmInferEventId ?? 0) + 1,
            });
          } else {
            this.updateDisposition({
              session: nextSession,
              activeRequest: null,
              activeCallId: null,
              activeTool: null,
              activeArgs: null,
              pendingVisitContext: null,
              pendingQuery: null,
              pendingCompletedResult: {
                ...(activeRequest?.requestId ? { requestId: activeRequest.requestId } : {}),
                tool: activeTool,
                args: this.body?.activeArgs ?? {},
                summary: summarizeNavigationActionOutcome(
                  activeTool,
                  result.data,
                  this.body?.language ?? NAVIGATION_DEFAULT_LANGUAGE,
                ),
                session: nextSession,
                sync,
                data: result.data,
                timestamp: result.timestamp,
              },
              completedEventId: (this.body?.completedEventId ?? 0) + 1,
            });
          }
        } else if (isPageLoadingTool(activeTool)) {
          this.updateDisposition({
            session: nextSession,
            pendingUpdateRef: {
              currentTabId: nextSession.currentTabId,
              currentWindowId: nextSession.currentWindowId,
              reason: `call:${activeTool}`,
            },
            updateRefEventId: (this.body?.updateRefEventId ?? 0) + 1,
          });
        } else {
          this.updateDisposition({
            session: nextSession,
            activeRequest: null,
            activeCallId: null,
            activeTool: null,
            activeArgs: null,
            pendingVisitContext: null,
            pendingQuery: null,
            pendingUpdateRef: {
              currentTabId: nextSession.currentTabId,
              currentWindowId: nextSession.currentWindowId,
              reason: `completed:${activeTool}`,
            },
            updateRefEventId: (this.body?.updateRefEventId ?? 0) + 1,
            pendingCompletedResult: {
              ...(activeRequest?.requestId ? { requestId: activeRequest.requestId } : {}),
              tool: activeTool,
              args: this.body?.activeArgs ?? {},
              summary: summarizeNavigationActionOutcome(
                activeTool,
                result.data,
                this.body?.language ?? NAVIGATION_DEFAULT_LANGUAGE,
              ),
              session: nextSession,
              sync,
              data: result.data,
              timestamp: result.timestamp,
            },
            completedEventId: (this.body?.completedEventId ?? 0) + 1,
          });
        }
      }
    }
  }

  @onStorageChanged<NavigationEngineEvent>(NAVIGATION_STORAGE_EVENTS.EVENT)
  private handleEngineEventStorageChanged(signal: Signal<NavigationEngineEvent>): void {
    const parsed = navigationEngineEventSchema.safeParse(signal?.value);
    if (parsed.success) {
      const event = parsed.data;
      const session = this.body?.session ?? createEmptyNavigationSession();
      const sync = this.body?.sync ?? createDefaultNavigationSyncState();

      if (event.kind === 'page-changed' && event.url) {
        const isAssisted =
          event.source === 'assisted' &&
          (!event.assistedCallId || event.assistedCallId === this.body?.activeCallId);
        const title = event.title?.trim() || event.url;
        const query =
          event.query ?? (isAssisted ? (this.body?.pendingQuery ?? null) : null);
        const context = isAssisted
          ? (this.body?.pendingVisitContext?.trim() ||
              this.body?.activeRequest?.navigationContext?.trim() ||
              `Assisted navigation to ${title}`)
          : query
            ? `Manual user search: ${query}`
            : `Manual user visit to ${title}`;
        const { session: updatedSession } = appendOrUpdateNavigationVisit(session, {
          tabId: event.tabId,
          windowId: event.windowId,
          url: event.url,
          title,
          query,
          context,
        });
        const summary = summarizeNavigationPageUpdate({
          source: isAssisted ? 'assisted' : 'manual',
          title,
          url: event.url,
          query,
          context,
          language: this.body?.language,
        });

        this.updateDisposition({
          session: updatedSession,
          ...(isAssisted
            ? {
                activeRequest: null,
                activeCallId: null,
                activeTool: null,
                activeArgs: null,
                pendingVisitContext: null,
                pendingQuery: null,
              }
            : {}),
          pendingRecordVisit: {
            tabId: event.tabId,
            windowId: event.windowId,
            url: event.url,
            title,
            query,
            context,
          },
          recordVisitEventId: (this.body?.recordVisitEventId ?? 0) + 1,
          pendingPageChangedResult: {
            source: isAssisted ? 'assisted' : 'manual',
            tabId: event.tabId,
            windowId: event.windowId,
            url: event.url,
            title,
            query,
            context,
            summary,
            session: updatedSession,
            sync,
            timestamp: event.timestamp,
          },
          pageChangedEventId: (this.body?.pageChangedEventId ?? 0) + 1,
        });
      } else if (event.kind === 'tab-removed' || event.kind === 'window-removed') {
        const updatedSession = {
          ...session,
          currentTabId: event.tabId,
          currentWindowId: event.windowId,
        };
        this.updateDisposition({
          session: updatedSession,
          pendingUpdateRef: {
            currentTabId: event.tabId,
            currentWindowId: event.windowId,
            reason: event.kind,
          },
          updateRefEventId: (this.body?.updateRefEventId ?? 0) + 1,
          pendingSessionUpdatedResult: {
            session: updatedSession,
            sync,
            reason: event.kind,
            timestamp: event.timestamp,
          },
          sessionUpdatedEventId: (this.body?.sessionUpdatedEventId ?? 0) + 1,
        });
      }
    }
  }

  private requestImpliesActionAfterInspection(
    navigationContext: string,
    userMessage?: string,
  ): boolean {
    const combined = `${navigationContext} ${userMessage ?? ''}`.toLowerCase();
    return (
      NAVIGATION_FOLLOWUP_ACTION_PATTERN.test(combined) &&
      !NAVIGATION_PURE_QUERY_PATTERN.test(combined)
    );
  }

  @onDispositionChanged<number>('hydrateEventId')
  private onHydrateEventIdChanged(eventId?: number): void {
    if (eventId) {
      this.pulse(NavigationSessionSignalType.HYDRATE, {});
    }
  }

  @onDispositionChanged<number>('llmConfigureEventId')
  private onLlmConfigureEventIdChanged(eventId?: number): void {
    if (eventId) {
      this.pulse(LlmSignalType.CONFIGURE, {
        policy: LlmRoutingPolicy.REMOTE_ONLY,
        intent: LlmIntent.TOOLING,
        language: this.body?.language ?? NAVIGATION_DEFAULT_LANGUAGE,
        systemInstruction: buildNavigationSystemInstruction(this.body?.language),
      });
    }
  }

  @onDispositionChanged<number>('llmCancelEventId')
  private onLlmCancelEventIdChanged(eventId?: number): void {
    if (eventId) {
      this.pulse(LlmSignalType.CANCEL, {});
    }
  }

  @onDispositionChanged<number>('llmInferEventId')
  private onLlmInferEventIdChanged(eventId?: number): void {
    const prompt = this.body?.pendingLlmPrompt;
    if (eventId && prompt) {
      const lang = this.body?.language ?? NAVIGATION_DEFAULT_LANGUAGE;
      this.pulse(LlmSignalType.INFER, {
        prompt,
        intent: LlmIntent.TOOLING,
        useFreshClone: true,
        language: lang,
        systemInstruction: buildNavigationSystemInstruction(lang),
        tools: resolveNavigationToolDescriptors(lang),
        responseConstraint: NAVIGATION_LLM_RESPONSE_JSON_SCHEMA,
      });
    }
  }

  @onDispositionChanged<number>('engineCallEventId')
  private onEngineCallEventIdChanged(eventId?: number): void {
    const call = this.body?.pendingEngineCall;
    if (eventId && call) {
      this.pulse(CommunicationSignalType.SET, {
        event: NAVIGATION_STORAGE_EVENTS.CALL,
        value: call,
      });
    }
  }

  @onDispositionChanged<number>('recordVisitEventId')
  private onRecordVisitEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingRecordVisit;
    if (eventId && payload) {
      this.pulse(NavigationSessionSignalType.RECORD_VISIT, payload);
    }
  }

  @onDispositionChanged<number>('updateRefEventId')
  private onUpdateRefEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingUpdateRef;
    if (eventId && payload) {
      this.pulse(NavigationSessionSignalType.UPDATE_ACTIVE_REF, payload);
    }
  }

  @onDispositionChanged<number>('setSyncEventId')
  private onSetSyncEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingSetSync;
    if (eventId && payload) {
      this.pulse(NavigationSessionSignalType.SET_SYNC, payload);
    }
  }

  @onDispositionChanged<number>('getHistoryEventId')
  private onGetHistoryEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingGetHistory;
    if (eventId && payload) {
      this.pulse(NavigationSessionSignalType.GET_HISTORY, payload);
    }
  }

  @onDispositionChanged<number>('completedEventId')
  private onCompletedEventIdChanged(eventId?: number): void {
    const result = this.body?.pendingCompletedResult;
    if (eventId && result) {
      this.pulse(SignalType.COMPLETED, result);
    }
  }

  @onDispositionChanged<number>('pageChangedEventId')
  private onPageChangedEventIdChanged(eventId?: number): void {
    const result = this.body?.pendingPageChangedResult;
    if (eventId && result) {
      this.pulse(SignalType.PAGE_CHANGED, result);
    }
  }

  @onDispositionChanged<number>('sessionUpdatedEventId')
  private onSessionUpdatedEventIdChanged(eventId?: number): void {
    const result = this.body?.pendingSessionUpdatedResult;
    if (eventId && result) {
      this.pulse(SignalType.SESSION_UPDATED, result);
    }
  }

  @onDispositionChanged<number>('syncUpdatedEventId')
  private onSyncUpdatedEventIdChanged(eventId?: number): void {
    const result = this.body?.pendingSyncUpdatedResult;
    if (eventId && result) {
      this.pulse(SignalType.SYNC_UPDATED, result);
    }
  }

  @onDispositionChanged<number>('cancelledEventId')
  private onCancelledEventIdChanged(eventId?: number): void {
    const result = this.body?.pendingCancelledResult;
    if (eventId && result) {
      this.pulse(SignalType.CANCELLED, result);
    }
  }

  @onDispositionChanged<number>('failedEventId')
  private onFailedEventIdChanged(eventId?: number): void {
    const result = this.body?.pendingFailedResult;
    if (eventId && result) {
      this.pulse(SignalType.FAILED, result);
    }
  }
}

export default OffscreenNavigationUca;
