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
  DataType as StorageDataType,
  SignalType as StorageSignalType,
} from '@nhiko/capability-storage/constants';
import { OffscreenStorage } from '@nhiko/capability-storage/engine/offscreen';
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
  NAVIGATION_SESSION_STORAGE_KEY,
  NAVIGATION_STORAGE_EVENTS,
  NAVIGATION_SYNC_STORAGE_KEY,
  OFFSCREEN_ID,
  SignalType,
} from '../constants.mjs';
import {
  appendOrUpdateNavigationVisit,
  buildNavigationSystemInstruction,
  buildNavigationTurnPrompt,
  createDefaultNavigationSyncState,
  createEmptyNavigationSession,
  getLatestSearchQuery,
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
  normalizeNavigationSession,
  normalizeNavigationSyncState,
  parseNavigationLlmResponse,
  resolveNavigationToolDescriptors,
  summarizeNavigationActionOutcome,
  summarizeNavigationPageUpdate,
} from '../schema.mjs';
import type {
  NavigationAction,
  NavigationCancelPayload,
  NavigationEngineEvent,
  NavigationEngineResult,
  NavigationQueuedStorageOp,
  NavigationRequestPayload,
  NavigationSessionData,
  NavigationSetSyncPayload,
  NavigationSyncState,
  NavigationToolName,
  OffscreenNavigationBody,
} from '../types.mjs';

function createInitialOffscreenNavigationBody(): OffscreenNavigationBody {
  return {
    language: NAVIGATION_DEFAULT_LANGUAGE,
    llmConfigured: false,
    llmReady: false,
    sessionKey: NAVIGATION_SESSION_STORAGE_KEY,
    syncKey: NAVIGATION_SYNC_STORAGE_KEY,
    session: createEmptyNavigationSession(),
    sync: createDefaultNavigationSyncState(),
    activeStorageOp: null,
    pendingStorageQueue: [],
    storageGetEventId: 0,
    pendingStorageGetPayload: null,
    storageSetEventId: 0,
    pendingStorageSetPayload: null,
    requestToken: 0,
    activeRequest: null,
    activeRequestToken: 0,
    inspectionStep: 0,
    activeCallId: null,
    activeTool: null,
    activeArgs: null,
    pendingActions: [],
    pendingVisitContext: null,
    pendingQuery: null,
    liveBrowserData: null,
    llmConfigureEventId: 0,
    llmInferEventId: 0,
    pendingLlmPrompt: null,
    llmCancelEventId: 0,
    engineCallEventId: 0,
    pendingEngineCall: null,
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
      StorageSignalType.GOT,
      StorageSignalType.SET_COMPLETED,
      StorageSignalType.ERROR,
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
        description: 'Plan and execute browser navigation for an assigned aim',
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
        signal: StorageSignalType.GOT,
        type: StorageDataType.GOT,
        description: 'Hydrate persisted NavigationSession and sync state from Storage capability',
        handler: OffscreenNavigationUca.prototype.handleStorageGot,
      },
      {
        signal: StorageSignalType.SET_COMPLETED,
        type: StorageDataType.SET_COMPLETED,
        description: 'React to persisted NavigationSession and sync writes from Storage capability',
        handler: OffscreenNavigationUca.prototype.handleStorageSetCompleted,
      },
      {
        signal: StorageSignalType.ERROR,
        type: StorageDataType.ERROR,
        description: 'Log Navigation Storage capability errors',
        handler: OffscreenNavigationUca.prototype.handleStorageError,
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
        signal: StorageSignalType.GET,
        type: StorageDataType.GET,
        description: 'Hydrate NavigationSession and sync state from Storage capability',
      },
      {
        signal: StorageSignalType.SET,
        type: StorageDataType.SET,
        description: 'Persist NavigationSession and sync state via Storage capability',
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
      this.addToCatalog(OffscreenStorage),
    ];
  }

  public constructor(id: string = OffscreenNavigationUca.__ID__) {
    super(id);
  }

  private buildDispatchOrQueuePatch(
    op: NavigationQueuedStorageOp,
  ): Partial<OffscreenNavigationBody> {
    const hasActiveOp = Boolean(this.body?.activeStorageOp);
    const currentQueue = this.body?.pendingStorageQueue ?? [];
    let patch: Partial<OffscreenNavigationBody>;

    if (hasActiveOp) {
      patch = {
        pendingStorageQueue: [...currentQueue, op],
      };
    } else if (op.kind === 'get') {
      patch = {
        activeStorageOp: op,
        pendingStorageGetPayload: op.storagePayload,
        storageGetEventId: (this.body?.storageGetEventId ?? 0) + 1,
      };
    } else {
      patch = {
        activeStorageOp: op,
        pendingStorageSetPayload: op.storagePayload,
        storageSetEventId: (this.body?.storageSetEventId ?? 0) + 1,
      };
    }

    return patch;
  }

  private buildAdvanceQueuePatch(): Partial<OffscreenNavigationBody> {
    const queue = this.body?.pendingStorageQueue ?? [];
    let patch: Partial<OffscreenNavigationBody> = {
      activeStorageOp: null,
      pendingStorageQueue: [],
    };

    if (queue.length > 0) {
      const [nextOp, ...rest] = queue;
      patch =
        nextOp.kind === 'get'
          ? {
              activeStorageOp: nextOp,
              pendingStorageQueue: rest,
              pendingStorageGetPayload: nextOp.storagePayload,
              storageGetEventId: (this.body?.storageGetEventId ?? 0) + 1,
            }
          : {
              activeStorageOp: nextOp,
              pendingStorageQueue: rest,
              pendingStorageSetPayload: nextOp.storagePayload,
              storageSetEventId: (this.body?.storageSetEventId ?? 0) + 1,
            };
    }

    return patch;
  }

  protected override onReady(): void {
    const sessionKey = this.body?.sessionKey ?? NAVIGATION_SESSION_STORAGE_KEY;
    const syncKey = this.body?.syncKey ?? NAVIGATION_SYNC_STORAGE_KEY;
    const op: NavigationQueuedStorageOp = {
      kind: 'get',
      operation: 'hydrate',
      storagePayload: { keys: [sessionKey, syncKey] },
    };
    this.updateDisposition({
      ...this.buildDispatchOrQueuePatch(op),
      llmConfigureEventId: (this.body?.llmConfigureEventId ?? 0) + 1,
      llmConfigured: true,
    });
  }

  private handleRequest(signal: Signal): void {
    const parsed = navigationRequestPayloadSchema.safeParse(signal?.value);
    if (parsed.success) {
      const request = parsed.data as NavigationRequestPayload;
      const assignedAim = request.aim.trim();
      const lang = request.language ?? this.body?.language ?? NAVIGATION_DEFAULT_LANGUAGE;
      const nextToken = (this.body?.requestToken ?? 0) + 1;
      const session = this.body?.session ?? createEmptyNavigationSession();

      if (!assignedAim) {
        this.updateDisposition({
          requestToken: nextToken,
          activeRequest: null,
          activeRequestToken: nextToken,
          pendingFailedResult: {
            ...(request.requestId ? { requestId: request.requestId } : {}),
            operation: 'aim-required',
            message: 'Navigation requires an explicit assigned goal (aim) before executing.',
            session,
            timestamp: Date.now(),
          },
          failedEventId: (this.body?.failedEventId ?? 0) + 1,
        });
      } else {
        const sessionWithAim = {
          ...session,
          aim: assignedAim,
        };
        const prompt = buildNavigationTurnPrompt({
          aim: assignedAim,
          session: sessionWithAim,
          liveBrowserData: null,
        });
        console.info(
          '[OffscreenNavigation] 📥 request:',
          JSON.stringify({
            requestId: request.requestId,
            aim: assignedAim,
            currentTabId: sessionWithAim.currentTabId,
          }),
        );
        this.updateDisposition({
          language: lang,
          session: sessionWithAim,
          requestToken: nextToken,
          activeRequest: request,
          activeRequestToken: nextToken,
          inspectionStep: 0,
          liveBrowserData: null,
          activeCallId: null,
          activeTool: null,
          activeArgs: null,
          pendingActions: [],
          pendingVisitContext: assignedAim,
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
    const syncKey = this.body?.syncKey ?? NAVIGATION_SYNC_STORAGE_KEY;
    const timestamp = Date.now();
    const session = {
      ...(this.body?.session ?? createEmptyNavigationSession()),
      aim: null,
    };
    const currentSync = this.body?.sync ?? createDefaultNavigationSyncState();
    const nextSync: NavigationSyncState = {
      pendingAssistantInference: false,
      revision: currentSync.revision + 1,
      reason,
      updatedAt: timestamp,
    };
    const cancelCallId = `nav_cancel_${timestamp}_${nextToken}`;
    const priorRequestId = this.body?.activeRequest?.requestId;
    const op: NavigationQueuedStorageOp = {
      kind: 'set',
      operation: 'set-sync',
      storagePayload: { key: syncKey, value: nextSync },
      syncUpdatedResult: { sync: nextSync, timestamp },
    };

    console.info('[OffscreenNavigation] 🛑 cancel:', reason);

    this.updateDisposition({
      session,
      requestToken: nextToken,
      activeRequest: null,
      activeRequestToken: nextToken,
      inspectionStep: 0,
      activeCallId: null,
      activeTool: null,
      activeArgs: null,
      pendingActions: [],
      pendingVisitContext: null,
      pendingQuery: null,
      liveBrowserData: null,
      pendingLlmPrompt: null,
      sync: nextSync,
      llmCancelEventId: (this.body?.llmCancelEventId ?? 0) + 1,
      ...this.buildDispatchOrQueuePatch(op),
      pendingEngineCall: {
        callId: cancelCallId,
        requestId: priorRequestId,
        name: NAVIGATION_INTERNAL_CALL_NAMES.CANCEL_NAVIGATION,
        args: { reason },
        timestamp,
      },
      engineCallEventId: (this.body?.engineCallEventId ?? 0) + 1,
      pendingCancelledResult: {
        ...(priorRequestId ? { requestId: priorRequestId } : {}),
        reason,
        session,
        sync: nextSync,
        timestamp,
      },
      cancelledEventId: (this.body?.cancelledEventId ?? 0) + 1,
    });
  }

  private handleSetSync(signal: Signal): void {
    const parsed = navigationSetSyncPayloadSchema.safeParse(signal?.value);
    if (parsed.success) {
      const payload = parsed.data as NavigationSetSyncPayload;
      const syncKey = this.body?.syncKey ?? NAVIGATION_SYNC_STORAGE_KEY;
      const currentSync = this.body?.sync ?? createDefaultNavigationSyncState();
      const timestamp = Date.now();
      const nextSync: NavigationSyncState = {
        pendingAssistantInference: payload.pendingAssistantInference,
        revision: currentSync.revision + 1,
        reason: payload.reason !== undefined ? payload.reason : currentSync.reason,
        updatedAt: timestamp,
      };
      const op: NavigationQueuedStorageOp = {
        kind: 'set',
        operation: 'set-sync',
        storagePayload: { key: syncKey, value: nextSync },
        syncUpdatedResult: { sync: nextSync, timestamp },
      };

      this.updateDisposition({
        sync: nextSync,
        ...this.buildDispatchOrQueuePatch(op),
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

  private handleStorageGot(signal: Signal): void {
    const activeOp = this.body?.activeStorageOp;
    if (activeOp && activeOp.kind === 'get') {
      const raw = (signal?.value ?? {}) as {
        key?: string;
        value?: unknown;
        entries?: Record<string, unknown>;
      };
      const entries: Record<string, unknown> =
        raw.entries && typeof raw.entries === 'object'
          ? raw.entries
          : raw.key
            ? { [raw.key]: raw.value }
            : {};
      const sessionKey = this.body?.sessionKey ?? NAVIGATION_SESSION_STORAGE_KEY;
      const syncKey = this.body?.syncKey ?? NAVIGATION_SYNC_STORAGE_KEY;
      const session = normalizeNavigationSession(entries[sessionKey]);
      const sanitizedSession =
        session.currentTabId !== null && session.currentWindowId === session.currentTabId
          ? { ...session, currentWindowId: null }
          : session;
      const sync = normalizeNavigationSyncState(entries[syncKey]);

      this.updateDisposition({
        session: sanitizedSession,
        sync,
        pendingSessionUpdatedResult: {
          session: sanitizedSession,
          sync,
          reason: 'hydrated',
          timestamp: Date.now(),
        },
        sessionUpdatedEventId: (this.body?.sessionUpdatedEventId ?? 0) + 1,
        ...this.buildAdvanceQueuePatch(),
      });
    }
  }

  private handleStorageSetCompleted(_signal: Signal): void {
    const activeOp = this.body?.activeStorageOp;
    if (activeOp && activeOp.kind === 'set') {
      if (activeOp.syncUpdatedResult) {
        this.updateDisposition({
          pendingSyncUpdatedResult: activeOp.syncUpdatedResult,
          syncUpdatedEventId: (this.body?.syncUpdatedEventId ?? 0) + 1,
          ...this.buildAdvanceQueuePatch(),
        });
      } else {
        this.updateDisposition(this.buildAdvanceQueuePatch());
      }
    }
  }

  private handleStorageError(signal: Signal): void {
    const activeOp = this.body?.activeStorageOp;
    const err = signal?.value as { operation?: string; message?: string } | undefined;
    if (err?.message) {
      console.warn(
        `[OffscreenNavigation] Storage error (${activeOp?.operation ?? err.operation ?? 'unknown'}):`,
        err.message,
      );
    }
    this.updateDisposition(this.buildAdvanceQueuePatch());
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
      const parsed = parseNavigationLlmResponse(rawText, activeRequest.aim);
      const baseSession = this.body?.session ?? createEmptyNavigationSession();
      const delta = parsed?.sessionState;
      const mergedSession = {
        ...baseSession,
        ...(delta?.aim !== undefined ? { aim: delta.aim } : {}),
        ...(delta?.currentTabId !== undefined ? { currentTabId: delta.currentTabId } : {}),
        ...(delta?.currentWindowId !== undefined ? { currentWindowId: delta.currentWindowId } : {}),
      };
      const actionQueue =
        parsed?.actions && parsed.actions.length > 0
          ? parsed.actions
          : parsed?.action
            ? [parsed.action]
            : [];
      const [resolvedAction, ...remainingActions] = actionQueue;

      if (!parsed || !resolvedAction) {
        if (activeRequest.requestId?.startsWith('nav_turn_')) {
          this.updateDisposition({
            session: { ...mergedSession, aim: null },
            activeRequest: null,
            activeCallId: null,
            activeTool: null,
            activeArgs: null,
            pendingActions: [],
          });
        } else {
          this.updateDisposition({
            session: { ...mergedSession, aim: null },
            activeRequest: null,
            activeCallId: null,
            activeTool: null,
            activeArgs: null,
            pendingActions: [],
            pendingFailedResult: {
              ...(activeRequest.requestId ? { requestId: activeRequest.requestId } : {}),
              operation: 'llm-parse',
              message: 'Navigation planner could not resolve a valid browser action.',
              session: { ...mergedSession, aim: null },
              timestamp: Date.now(),
            },
            failedEventId: (this.body?.failedEventId ?? 0) + 1,
          });
        }
      } else if (resolvedAction.tool === 'none') {
        console.info('[OffscreenNavigation] ⏭️ no navigation needed for turn.');
        this.updateDisposition({
          session: { ...mergedSession, aim: null },
          activeRequest: null,
          activeCallId: null,
          activeTool: null,
          activeArgs: null,
          pendingActions: [],
          pendingVisitContext: null,
          pendingQuery: null,
        });
      } else if (resolvedAction.tool === 'get_navigation_history') {
        const limit =
          typeof resolvedAction.args.limit === 'number' && Number.isInteger(resolvedAction.args.limit)
            ? resolvedAction.args.limit
            : mergedSession.history.length;
        const slicedHistory = limit > 0 ? mergedSession.history.slice(-limit) : [];
        const sync = this.body?.sync ?? createDefaultNavigationSyncState();
        const liveData: Record<string, unknown> = {
          history: slicedHistory,
          lastQuery: getLatestSearchQuery(mergedSession),
          currentTabId: mergedSession.currentTabId,
          currentWindowId: mergedSession.currentWindowId,
        };
        const nextStep = (this.body?.inspectionStep ?? 0) + 1;
        const shouldContinuePlanning =
          nextStep <= MAX_NAVIGATION_INSPECTION_STEPS &&
          this.requestImpliesActionAfterInspection(activeRequest.aim);

        if (shouldContinuePlanning) {
          const prompt = buildNavigationTurnPrompt({
            aim: activeRequest.aim,
            session: mergedSession,
            liveBrowserData: liveData,
          });
          this.updateDisposition({
            session: mergedSession,
            inspectionStep: nextStep,
            liveBrowserData: liveData,
            activeTool: null,
            activeArgs: null,
            pendingActions: remainingActions,
            pendingLlmPrompt: prompt,
            llmInferEventId: (this.body?.llmInferEventId ?? 0) + 1,
          });
        } else {
          const clearedSession = { ...mergedSession, aim: null };
          this.updateDisposition({
            session: clearedSession,
            activeRequest: null,
            activeTool: null,
            activeArgs: null,
            pendingActions: [],
            pendingCompletedResult: {
              ...(activeRequest.requestId ? { requestId: activeRequest.requestId } : {}),
              tool: 'get_navigation_history',
              args: resolvedAction.args,
              summary: summarizeNavigationActionOutcome(
                'get_navigation_history',
                liveData,
                this.body?.language ?? NAVIGATION_DEFAULT_LANGUAGE,
              ),
              session: clearedSession,
              sync,
              data: liveData,
              timestamp: Date.now(),
            },
            completedEventId: (this.body?.completedEventId ?? 0) + 1,
          });
        }
      } else {
        const lastQuery = (mergedSession.history[mergedSession.history.length - 1]?.query ?? '')
          .trim()
          .toLowerCase()
          .replace(/\s+/g, ' ');
        const nextQuery =
          resolvedAction.tool === 'search' && typeof resolvedAction.args.query === 'string'
            ? resolvedAction.args.query.trim().toLowerCase().replace(/\s+/g, ' ')
            : '';
        const isDuplicateActiveSearch =
          resolvedAction.tool === 'search' &&
          remainingActions.length === 0 &&
          mergedSession.currentTabId !== null &&
          !resolvedAction.args.newTab &&
          nextQuery.length > 0 &&
          nextQuery === lastQuery;

        if (isDuplicateActiveSearch) {
          console.info(
            '[OffscreenNavigation] ⏭️ skipping duplicate active search query:',
            resolvedAction.args.query,
          );
          this.updateDisposition({
            session: { ...mergedSession, aim: null },
            activeRequest: null,
            activeTool: null,
            activeArgs: null,
            pendingActions: [],
          });
        } else {
          console.info(
            '[OffscreenNavigation] 🛠️ planned actions:',
            JSON.stringify({
              sessionState: delta ?? {},
              actions: actionQueue,
            }),
          );
          this.updateDisposition(
            this.buildActionExecutionPatch(
              resolvedAction,
              remainingActions,
              activeRequest,
              mergedSession,
            ),
          );
        }
      }
    }
  }

  private buildActionExecutionPatch(
    action: NavigationAction,
    remainingActions: NavigationAction[],
    activeRequest: NavigationRequestPayload,
    session: NavigationSessionData,
  ): Partial<OffscreenNavigationBody> {
    const callId = `nav_call_${Date.now()}_${this.body?.requestToken ?? 0}`;
    const query =
      action.tool === 'search' && typeof action.args.query === 'string'
        ? action.args.query.trim()
        : null;
    const rawContext = session.aim?.trim() || activeRequest.aim;
    let resolvedContext = rawContext;
    if (rawContext.startsWith('{')) {
      try {
        const parsed = JSON.parse(rawContext) as { userMessage?: unknown };
        if (typeof parsed.userMessage === 'string' && parsed.userMessage.trim().length > 0) {
          resolvedContext = parsed.userMessage.trim();
        }
      } catch {
        resolvedContext = rawContext;
      }
    }
    return {
      session,
      activeCallId: callId,
      activeTool: action.tool,
      activeArgs: action.args,
      pendingActions: remainingActions,
      pendingVisitContext: resolvedContext,
      pendingQuery: query,
      pendingEngineCall: {
        callId,
        requestId: activeRequest.requestId,
        name: action.tool,
        args: action.args,
        context: resolvedContext,
        query,
        timestamp: Date.now(),
      },
      engineCallEventId: (this.body?.engineCallEventId ?? 0) + 1,
    };
  }

  private handleLlmError(signal: Signal): void {
    const err = signal?.value as { operation?: string; message?: string } | undefined;
    const activeRequest = this.body?.activeRequest;
    const isCurrentRequest = Boolean(
      activeRequest && this.body?.activeRequestToken === this.body?.requestToken,
    );

    if (isCurrentRequest && activeRequest) {
      const clearedSession = {
        ...(this.body?.session ?? createEmptyNavigationSession()),
        aim: null,
      };
      this.updateDisposition({
        session: clearedSession,
        activeRequest: null,
        activeCallId: null,
        activeTool: null,
        activeArgs: null,
        pendingActions: [],
        pendingFailedResult: {
          ...(activeRequest.requestId ? { requestId: activeRequest.requestId } : {}),
          operation: err?.operation ?? 'llm-infer',
          message: err?.message ?? 'Navigation LLM inference failed',
          session: clearedSession,
          timestamp: Date.now(),
        },
        failedEventId: (this.body?.failedEventId ?? 0) + 1,
      });
    }
  }

  private handleCommunicationChanged(signal: Signal): void {
    this.handleUserTurnStorageChanged(signal);
    this.handleEngineResultStorageChanged(signal as Signal<NavigationEngineResult>);
    this.handleEngineEventStorageChanged(signal as Signal<NavigationEngineEvent>);
  }

  @onStorageChanged(NAVIGATION_STORAGE_EVENTS.USER_TURN)
  private handleUserTurnStorageChanged(signal: Signal): void {
    const raw = (signal?.value ?? {}) as {
      turnId?: string;
      language?: string;
      userMessage?: string;
      assistantSpeech?: string;
      previousAssistantQuestion?: string;
      activePageTitle?: string;
      requirements?: Record<string, unknown>;
    };
    const userMessage = typeof raw.userMessage === 'string' ? raw.userMessage.trim() : '';
    const assistantSpeech =
      typeof raw.assistantSpeech === 'string' ? raw.assistantSpeech.trim() : '';
    if (userMessage.length > 0) {
      const lang = raw.language?.trim() || this.body?.language || NAVIGATION_DEFAULT_LANGUAGE;
      const nextToken = (this.body?.requestToken ?? 0) + 1;
      const session = this.body?.session ?? createEmptyNavigationSession();
      const turnAim = JSON.stringify({
        userMessage,
        ...(assistantSpeech ? { assistantSpeech } : {}),
        ...(raw.previousAssistantQuestion?.trim()
          ? { previousAssistantQuestion: raw.previousAssistantQuestion.trim() }
          : {}),
        ...(raw.activePageTitle?.trim()
          ? { activePageTitle: raw.activePageTitle.trim() }
          : {}),
        ...(raw.requirements && Object.keys(raw.requirements).length > 0
          ? { requirements: raw.requirements }
          : {}),
      });
      const request: NavigationRequestPayload = {
        requestId: `nav_${raw.turnId?.trim() || Date.now()}`,
        language: lang,
        aim: turnAim,
      };
      const sessionWithAim = {
        ...session,
        aim: turnAim,
      };
      const prompt = buildNavigationTurnPrompt({
        aim: turnAim,
        session: sessionWithAim,
        liveBrowserData: null,
      });
      console.info(
        '[OffscreenNavigation] 📥 evaluate_user_turn:',
        JSON.stringify({
          requestId: request.requestId,
          userMessage,
          currentTabId: sessionWithAim.currentTabId,
        }),
      );
      this.updateDisposition({
        language: lang,
        session: sessionWithAim,
        requestToken: nextToken,
        activeRequest: request,
        activeRequestToken: nextToken,
        inspectionStep: 0,
        liveBrowserData: null,
        activeCallId: null,
        activeTool: null,
        activeArgs: null,
        pendingActions: [],
        pendingVisitContext: userMessage,
        pendingQuery: null,
        pendingLlmPrompt: prompt,
        llmInferEventId: (this.body?.llmInferEventId ?? 0) + 1,
      });
    }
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
          const clearedSession = { ...nextSession, aim: null };
          this.updateDisposition({
            session: clearedSession,
            activeRequest: null,
            activeCallId: null,
            activeTool: null,
            activeArgs: null,
            pendingActions: [],
            pendingVisitContext: null,
            pendingQuery: null,
            pendingFailedResult: {
              ...(activeRequest?.requestId ? { requestId: activeRequest.requestId } : {}),
              tool: activeTool,
              operation: activeTool,
              message: result.error ?? 'Browser navigation command failed',
              session: clearedSession,
              timestamp: result.timestamp,
            },
            failedEventId: (this.body?.failedEventId ?? 0) + 1,
          });
        } else if (isInspectionNavigationTool(activeTool)) {
          const nextStep = (this.body?.inspectionStep ?? 0) + 1;
          const shouldFollowUp = Boolean(
            activeRequest &&
              nextStep <= MAX_NAVIGATION_INSPECTION_STEPS &&
              this.requestImpliesActionAfterInspection(activeRequest.aim),
          );

          if (shouldFollowUp && activeRequest) {
            const prompt = buildNavigationTurnPrompt({
              aim: activeRequest.aim,
              session: nextSession,
              liveBrowserData: result.data ?? {},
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
            const clearedSession = { ...nextSession, aim: null };
            this.updateDisposition({
              session: clearedSession,
              activeRequest: null,
              activeCallId: null,
              activeTool: null,
              activeArgs: null,
              pendingActions: [],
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
                session: clearedSession,
                sync,
                data: result.data,
                timestamp: result.timestamp,
              },
              completedEventId: (this.body?.completedEventId ?? 0) + 1,
            });
          }
        } else if (isPageLoadingTool(activeTool)) {
          const sessionKey = this.body?.sessionKey ?? NAVIGATION_SESSION_STORAGE_KEY;
          const op: NavigationQueuedStorageOp = {
            kind: 'set',
            operation: 'update-active-ref',
            storagePayload: { key: sessionKey, value: nextSession },
          };
          this.updateDisposition({
            session: nextSession,
            ...this.buildDispatchOrQueuePatch(op),
          });
        } else {
          const queuedActions = this.body?.pendingActions ?? [];
          if (queuedActions.length > 0 && activeRequest) {
            const [nextAction, ...restActions] = queuedActions;
            this.updateDisposition(
              this.buildActionExecutionPatch(nextAction, restActions, activeRequest, nextSession),
            );
          } else {
            const clearedSession = { ...nextSession, aim: null };
            const sessionKey = this.body?.sessionKey ?? NAVIGATION_SESSION_STORAGE_KEY;
            const op: NavigationQueuedStorageOp = {
              kind: 'set',
              operation: 'update-active-ref',
              storagePayload: { key: sessionKey, value: clearedSession },
            };
            this.updateDisposition({
              session: clearedSession,
              activeRequest: null,
              activeCallId: null,
              activeTool: null,
              activeArgs: null,
              pendingActions: [],
              pendingVisitContext: null,
              pendingQuery: null,
              ...this.buildDispatchOrQueuePatch(op),
              pendingCompletedResult: {
                ...(activeRequest?.requestId ? { requestId: activeRequest.requestId } : {}),
                tool: activeTool,
                args: this.body?.activeArgs ?? {},
                summary: summarizeNavigationActionOutcome(
                  activeTool,
                  result.data,
                  this.body?.language ?? NAVIGATION_DEFAULT_LANGUAGE,
                ),
                session: clearedSession,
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
              this.body?.activeRequest?.aim?.trim() ||
              `Assisted navigation to ${title}`)
          : query
            ? `Manual user search: ${query}`
            : `Manual user visit to ${title}`;
        const queuedActions = isAssisted ? (this.body?.pendingActions ?? []) : [];
        const activeRequest = this.body?.activeRequest ?? null;
        const hasMoreActions = Boolean(isAssisted && queuedActions.length > 0 && activeRequest);
        const { session: updatedSession } = appendOrUpdateNavigationVisit(session, {
          aim: isAssisted && !hasMoreActions ? null : session.aim,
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

        const sessionKey = this.body?.sessionKey ?? NAVIGATION_SESSION_STORAGE_KEY;
        const op: NavigationQueuedStorageOp = {
          kind: 'set',
          operation: 'record-visit',
          storagePayload: { key: sessionKey, value: updatedSession },
        };
        const nextActionPatch = hasMoreActions && activeRequest
          ? this.buildActionExecutionPatch(
              queuedActions[0],
              queuedActions.slice(1),
              activeRequest,
              updatedSession,
            )
          : {};

        this.updateDisposition({
          session: updatedSession,
          ...(isAssisted && !hasMoreActions
            ? {
                activeRequest: null,
                activeCallId: null,
                activeTool: null,
                activeArgs: null,
                pendingActions: [],
                pendingVisitContext: null,
                pendingQuery: null,
              }
            : {}),
          ...this.buildDispatchOrQueuePatch(op),
          ...nextActionPatch,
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
        const sessionKey = this.body?.sessionKey ?? NAVIGATION_SESSION_STORAGE_KEY;
        const op: NavigationQueuedStorageOp = {
          kind: 'set',
          operation: 'update-active-ref',
          storagePayload: { key: sessionKey, value: updatedSession },
        };
        this.updateDisposition({
          session: updatedSession,
          ...this.buildDispatchOrQueuePatch(op),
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

  private requestImpliesActionAfterInspection(aim: string): boolean {
    const normalized = aim.toLowerCase();
    return (
      NAVIGATION_FOLLOWUP_ACTION_PATTERN.test(normalized) &&
      !NAVIGATION_PURE_QUERY_PATTERN.test(normalized)
    );
  }

  @onDispositionChanged<number>('storageGetEventId')
  private onStorageGetEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingStorageGetPayload;
    if (eventId && payload) {
      this.pulse(StorageSignalType.GET, payload);
    }
  }

  @onDispositionChanged<number>('storageSetEventId')
  private onStorageSetEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingStorageSetPayload;
    if (eventId && payload) {
      this.pulse(StorageSignalType.SET, payload);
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
