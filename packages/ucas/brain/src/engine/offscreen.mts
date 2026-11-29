import {
  type Cooky,
  type Disposition,
  type Signal,
  Uca,
  onDispositionChanged,
} from '@christian-marino-alvarez/uca-core';
import { onStorageChanged } from '@nhiko/capability-communication/decorators';
import {
  Communication,
  DataType as CommunicationDataType,
  SignalType as CommunicationSignalType,
} from '@nhiko/capability-communication/engine/offscreen';
import { pageMapSchema } from '@nhiko/capability-interaction-page/schema';
import type { PageMap } from '@nhiko/capability-interaction-page/types';
import {
  DataType as DispatcherDataType,
  SignalType as DispatcherSignalType,
} from '@nhiko/uca-dispatcher/constants';
import { OffscreenDispatcherUca } from '@nhiko/uca-dispatcher/engine/offscreen';
import type {
  DispatcherCompletedResult,
  DispatcherFailedResult,
  DispatcherToolName,
} from '@nhiko/uca-dispatcher/types';
import {
  DataType as LlmDataType,
  LlmIntent,
  LlmRoutingPolicy,
  SignalType as LlmSignalType,
} from '@nhiko/uca-llm/constants';
import { OffscreenLlmUca } from '@nhiko/uca-llm/engine/offscreen';
import {
  DataType as NavigationDataType,
  SignalType as NavigationSignalType,
} from '@nhiko/uca-navigation/constants';
import { OffscreenNavigationUca } from '@nhiko/uca-navigation/engine/offscreen';
import {
  navigationCancelledResultSchema,
  navigationPageChangedResultSchema,
  navigationSessionUpdatedResultSchema,
  navigationSyncUpdatedResultSchema,
} from '@nhiko/uca-navigation/schema';
import type {
  NavigationCancelledResult,
  NavigationCompletedResult,
  NavigationFailedResult,
  NavigationPageChangedResult,
  NavigationSessionUpdatedResult,
  NavigationSyncUpdatedResult,
  NavigationToolName,
} from '@nhiko/uca-navigation/types';
import {
  BRAIN_DEFAULT_LANGUAGE,
  BRAIN_EVALUATE_TURN_PURPOSE,
  BRAIN_PAGE_CLICK_ASSISTED_WINDOW_MS,
  BRAIN_PAGE_LOAD_SUMMARY_PURPOSE,
  BRAIN_REASONING_PURPOSE,
  BRAIN_STORAGE_EVENTS,
  BRAIN_UCA_ID,
  BRAIN_VISUAL_ANALYSIS_PURPOSE,
  DataType,
  MAX_BRAIN_RECENT_DIALOGS,
  MAX_BRAIN_TURN_QUEUE,
  SignalType,
} from '../constants.mjs';
import {
  BRAIN_ANALYSIS_RESPONSE_JSON_SCHEMA,
  brainCancelPayloadSchema,
  brainCompletedResultSchema,
  brainFailedResultSchema,
  brainGetSessionPayloadSchema,
  brainSetSyncPayloadSchema,
  brainTurnPayloadSchema,
  buildBrainAutoPageSummaryPrompt,
  buildBrainFollowupSystemInstruction,
  buildBrainPageAnalysisSystemInstruction,
  buildBrainReasoningPrompt,
  buildBrainReasoningSystemInstruction,
  buildBrainSystemInstruction,
  buildBrainToolAnalysisPrompt,
  buildBrainTurnPrompt,
  buildBrainVisualAnalysisPrompt,
  buildBrainVisualAnalysisSystemInstruction,
  extractCompactPageControls,
  isBrainDispatcherTool,
  isBrainNavigationTool,
  isBrainReadAnalysisTool,
  isBrainSerpUrl,
  normalizePageUrlForAutoSummary,
  parseBrainAnalysisResponse,
  parseBrainPlannedActions,
  resolveBrainFollowupToolDescriptors,
  resolveBrainToolDescriptors,
} from '../schema.mjs';
import type {
  BrainAction,
  BrainAnalysisContext,
  BrainBody,
  BrainDialogEntry,
  BrainTurnPayload,
} from '../types.mjs';

export class OffscreenBrainUca extends Uca<BrainBody> {
  static readonly __ID__ = BRAIN_UCA_ID;
  static readonly AIM =
    'Unified Cloud Sistema 2 UCA coordinating multi-tool planning, UserData/InteractionPage/Navigation deterministic execution, loaded page analysis, and real-estate reasoning';

  static override disposition: Disposition<BrainBody> = {
    aim: {
      description: OffscreenBrainUca.AIM,
      body: {} as BrainBody,
    },
    reactTo: [
      SignalType.TURN,
      SignalType.CANCEL,
      SignalType.SET_SYNC,
      SignalType.GET_SESSION,
      LlmSignalType.STATUS,
      LlmSignalType.SESSION_CREATED,
      LlmSignalType.RESPONSE,
      LlmSignalType.ERROR,
      DispatcherSignalType.COMPLETED,
      DispatcherSignalType.FAILED,
      NavigationSignalType.COMPLETED,
      NavigationSignalType.PAGE_CHANGED,
      NavigationSignalType.SESSION_UPDATED,
      NavigationSignalType.SYNC_UPDATED,
      NavigationSignalType.CANCELLED,
      NavigationSignalType.FAILED,
      CommunicationSignalType.CHANGED,
    ],
    inputs: [
      {
        signal: SignalType.TURN,
        type: DataType.TURN_PAYLOAD,
        schema: brainTurnPayloadSchema,
        description: 'Plan tools or execute real-estate reasoning for an Explore voice turn',
        handler: OffscreenBrainUca.prototype.handleTurn,
      },
      {
        signal: SignalType.CANCEL,
        type: DataType.CANCEL_PAYLOAD,
        schema: brainCancelPayloadSchema,
        description: 'Cancel active planning/navigation while preserving persistence writes on barge-in',
        handler: OffscreenBrainUca.prototype.handleCancel,
      },
      {
        signal: SignalType.SET_SYNC,
        type: DataType.SET_SYNC_PAYLOAD,
        schema: brainSetSyncPayloadSchema,
        description: 'Forward navigation sync flag and Explore session boundaries',
        handler: OffscreenBrainUca.prototype.handleSetSync,
      },
      {
        signal: SignalType.GET_SESSION,
        type: DataType.GET_SESSION_PAYLOAD,
        schema: brainGetSessionPayloadSchema,
        description: 'Request current NavigationSession snapshot from deterministic OffscreenNavigationUca',
        handler: OffscreenBrainUca.prototype.handleGetSession,
      },
      {
        signal: LlmSignalType.STATUS,
        type: LlmDataType.STATUS_RESULT,
        description: 'Track cloud LLM readiness for queued auto-summaries',
        handler: OffscreenBrainUca.prototype.handleLlmStatus,
      },
      {
        signal: LlmSignalType.SESSION_CREATED,
        type: LlmDataType.SESSION_CREATED_RESULT,
        description: 'Confirm cloud LLM session readiness',
        handler: OffscreenBrainUca.prototype.handleLlmSessionCreated,
      },
      {
        signal: LlmSignalType.RESPONSE,
        type: LlmDataType.RESPONSE_RESULT,
        description: 'Consume planned actions, page summaries, tool analyses, or reasoning outputs',
        handler: OffscreenBrainUca.prototype.handleLlmResponse,
      },
      {
        signal: LlmSignalType.ERROR,
        type: LlmDataType.ERROR_RESULT,
        description: 'Handle cloud LLM inference errors gracefully',
        handler: OffscreenBrainUca.prototype.handleLlmError,
      },
      {
        signal: DispatcherSignalType.COMPLETED,
        type: DispatcherDataType.COMPLETED_RESULT,
        description: 'Receive deterministic UserData or InteractionPage tool execution results',
        handler: OffscreenBrainUca.prototype.handleDispatcherCompleted,
      },
      {
        signal: DispatcherSignalType.FAILED,
        type: DispatcherDataType.FAILED_RESULT,
        description: 'Receive deterministic UserData or InteractionPage tool execution failures',
        handler: OffscreenBrainUca.prototype.handleDispatcherFailed,
      },
      {
        signal: NavigationSignalType.COMPLETED,
        type: NavigationDataType.COMPLETED_RESULT,
        description: 'Receive deterministic Navigation execution or live inspection outcomes',
        handler: OffscreenBrainUca.prototype.handleNavigationCompleted,
      },
      {
        signal: NavigationSignalType.PAGE_CHANGED,
        type: NavigationDataType.PAGE_CHANGED_RESULT,
        description: 'Receive settled assisted or manual page transitions and relay to Assistant',
        handler: OffscreenBrainUca.prototype.handleNavigationPageChanged,
      },
      {
        signal: NavigationSignalType.SESSION_UPDATED,
        type: NavigationDataType.SESSION_UPDATED_RESULT,
        description: 'Sync NavigationSession updates and relay to Assistant',
        handler: OffscreenBrainUca.prototype.handleNavigationSessionUpdated,
      },
      {
        signal: NavigationSignalType.SYNC_UPDATED,
        type: NavigationDataType.SYNC_UPDATED_RESULT,
        description: 'Relay Navigation sync flag updates to Assistant',
        handler: OffscreenBrainUca.prototype.handleNavigationSyncUpdated,
      },
      {
        signal: NavigationSignalType.CANCELLED,
        type: NavigationDataType.CANCELLED_RESULT,
        description: 'Relay Navigation cancellation confirmation to Assistant',
        handler: OffscreenBrainUca.prototype.handleNavigationCancelled,
      },
      {
        signal: NavigationSignalType.FAILED,
        type: NavigationDataType.FAILED_RESULT,
        description: 'Handle deterministic Navigation failures and relay to Assistant',
        handler: OffscreenBrainUca.prototype.handleNavigationFailed,
      },
      {
        signal: CommunicationSignalType.CHANGED,
        type: CommunicationDataType.CHANGED_PAYLOAD,
        description: 'Observe assistant.listen, user-data.snapshot, and interaction.page.map on Session Storage',
        handler: OffscreenBrainUca.prototype.handleCommunicationChanged,
      },
    ],
    outputs: [
      {
        signal: SignalType.COMPLETED,
        type: DataType.COMPLETED_RESULT,
        schema: brainCompletedResultSchema,
        description: 'Emit completed persistence updates, page summaries, tool analyses, or reasoning speech to Assistant',
      },
      {
        signal: SignalType.PAGE_CHANGED,
        type: DataType.PAGE_CHANGED_RESULT,
        schema: navigationPageChangedResultSchema,
        description: 'Relay settled navigation page change to Assistant',
      },
      {
        signal: SignalType.SESSION_UPDATED,
        type: DataType.SESSION_UPDATED_RESULT,
        schema: navigationSessionUpdatedResultSchema,
        description: 'Relay updated NavigationSession to Assistant',
      },
      {
        signal: SignalType.SYNC_UPDATED,
        type: DataType.SYNC_UPDATED_RESULT,
        schema: navigationSyncUpdatedResultSchema,
        description: 'Relay Navigation sync state update to Assistant',
      },
      {
        signal: SignalType.CANCELLED,
        type: DataType.CANCELLED_RESULT,
        schema: navigationCancelledResultSchema,
        description: 'Relay Navigation cancellation confirmation to Assistant',
      },
      {
        signal: SignalType.FAILED,
        type: DataType.FAILED_RESULT,
        schema: brainFailedResultSchema,
        description: 'Emit non-fatal Brain planning or execution failure to Assistant',
      },
      {
        signal: LlmSignalType.CONFIGURE,
        type: LlmDataType.CONFIGURE_PAYLOAD,
        description: 'Configure isolated cloud OffscreenLlmUca for Brain',
      },
      {
        signal: LlmSignalType.INFER,
        type: LlmDataType.INFER_PAYLOAD,
        description: 'Run unified tool planning, page/tool analysis, or deep reasoning on cloud LLM',
      },
      {
        signal: LlmSignalType.CANCEL,
        type: LlmDataType.CANCEL_PAYLOAD,
        description: 'Cancel active cloud LLM inference',
      },
      {
        signal: DispatcherSignalType.EXECUTE,
        type: DispatcherDataType.EXECUTE_PAYLOAD,
        description: 'Dispatch deterministic UserData or InteractionPage tool call to OffscreenDispatcherUca',
      },
      {
        signal: DispatcherSignalType.CANCEL,
        type: DispatcherDataType.CANCEL_PAYLOAD,
        description: 'Cancel queued non-persistence Dispatcher tool calls',
      },
      {
        signal: NavigationSignalType.EXECUTE,
        type: NavigationDataType.EXECUTE_PAYLOAD,
        description: 'Dispatch deterministic browser navigation action to OffscreenNavigationUca',
      },
      {
        signal: NavigationSignalType.CANCEL,
        type: NavigationDataType.CANCEL_PAYLOAD,
        description: 'Cancel active browser navigation',
      },
      {
        signal: NavigationSignalType.SET_SYNC,
        type: NavigationDataType.SET_SYNC_PAYLOAD,
        description: 'Forward navigation sync flag to OffscreenNavigationUca',
      },
      {
        signal: NavigationSignalType.GET_SESSION,
        type: NavigationDataType.GET_SESSION_PAYLOAD,
        description: 'Query NavigationSession snapshot from OffscreenNavigationUca',
      },
    ],
  };

  public constructor(id: string = OffscreenBrainUca.__ID__) {
    super(id);
  }

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Communication, { source: `${this.id}:${Communication.__ID__}` }),
      this.addToCatalog(OffscreenLlmUca, { source: `${this.id}:${OffscreenLlmUca.__ID__}` }),
      this.addToCatalog(OffscreenDispatcherUca, {
        source: `${this.id}:${OffscreenDispatcherUca.__ID__}`,
      }),
      this.addToCatalog(OffscreenNavigationUca, {
        source: `${this.id}:${OffscreenNavigationUca.__ID__}`,
      }),
    ];
  }

  protected override onReady(): void {
    this.updateDisposition({
      llmConfigureEventId: (this.body?.llmConfigureEventId ?? 0) + 1,
    });
  }

  private mergeRecentDialogs(turn: BrainTurnPayload): BrainDialogEntry[] {
    const base = turn.recentDialogs?.length
      ? turn.recentDialogs
      : [...(this.body?.recentDialogs ?? [])];
    const next: BrainDialogEntry[] = [...base];
    const lastEntry = next[next.length - 1];
    if (!lastEntry || lastEntry.role !== 'user' || lastEntry.text !== turn.userMessage) {
      next.push({ role: 'user', text: turn.userMessage });
    }
    if (turn.assistantSpeech?.trim()) {
      next.push({ role: 'assistant', text: turn.assistantSpeech.trim() });
    }
    return next.slice(-MAX_BRAIN_RECENT_DIALOGS);
  }

  private isBusy(): boolean {
    return Boolean(
      (this.body?.llmMode && this.body.llmMode !== 'idle') ||
        this.body?.activeAction ||
        (this.body?.pendingActions?.length ?? 0) > 0,
    );
  }

  private buildTurnMemoryPatch(
    turn: BrainTurnPayload,
    updatedDialogs: BrainDialogEntry[],
  ): Partial<BrainBody> {
    const lang = turn.language?.trim() || this.body?.language || BRAIN_DEFAULT_LANGUAGE;
    return {
      language: lang,
      autoSummarizeEnabled: true,
      lastUserMessage: turn.userMessage,
      ...(turn.assistantSpeech ? { lastAssistantSpeech: turn.assistantSpeech } : {}),
      ...(turn.requirements && Object.keys(turn.requirements).length > 0
        ? { latestRequirements: turn.requirements }
        : {}),
      recentDialogs: updatedDialogs,
    };
  }

  private enqueuePendingTurn(turn: BrainTurnPayload): BrainTurnPayload[] {
    const existingQueue = [...(this.body?.pendingTurnQueue ?? [])];
    return existingQueue.length >= MAX_BRAIN_TURN_QUEUE
      ? [...existingQueue.slice(-(MAX_BRAIN_TURN_QUEUE - 1)), turn]
      : [...existingQueue, turn];
  }

  private handleTurn(signal: Signal): void {
    const parsed = brainTurnPayloadSchema.safeParse(signal?.value);
    if (parsed.success) {
      const turn = parsed.data;
      const updatedDialogs = this.mergeRecentDialogs(turn);
      const memoryPatch = this.buildTurnMemoryPatch(turn, updatedDialogs);
      const canSupersedeBackgroundLlm = Boolean(
        !this.body?.activeAction &&
          (this.body?.pendingActions?.length ?? 0) === 0 &&
          (this.body?.llmMode === 'reasoning' || this.body?.llmMode === 'page_summary'),
      );
      if (canSupersedeBackgroundLlm) {
        console.info(
          `[OffscreenBrain] ⏭️ Superseding stale ${this.body?.llmMode} for new user turn (${turn.turnId})`,
        );
      }
      const executionPatch: Partial<BrainBody> =
        this.isBusy() && !canSupersedeBackgroundLlm
          ? { pendingTurnQueue: this.enqueuePendingTurn(turn) }
          : {
              ...(canSupersedeBackgroundLlm
                ? { llmCancelEventId: (this.body?.llmCancelEventId ?? 0) + 1 }
                : {}),
              ...this.buildStartTurnPlanPatch(
                turn,
                [...(this.body?.pendingTurnQueue ?? [])],
                updatedDialogs,
              ),
            };

      this.updateDisposition({
        ...memoryPatch,
        ...executionPatch,
      });
    }
  }

  private buildPreservePersistenceCancelPatch(
    reason: string,
    remainingActions: BrainAction[],
  ): Partial<BrainBody> {
    const keepTurnPlan = this.body?.llmMode === 'turn_plan';
    return {
      cancelledTurnPersistenceOnly: keepTurnPlan,
      pendingActions: remainingActions,
      pendingTurnQueue: [],
      pendingDispatcherCancelPayload: { reason, preservePersistence: true },
      dispatcherCancelEventId: (this.body?.dispatcherCancelEventId ?? 0) + 1,
    };
  }

  private buildFullCancelPatch(
    reason: string,
    preservePersistence: boolean,
    isPipClosed: boolean,
  ): Partial<BrainBody> {
    return {
      llmMode: 'idle',
      cancelledTurnPersistenceOnly: false,
      activeTurn: null,
      pendingTurnQueue: [],
      activeAction: null,
      pendingActions: [],
      pendingAnalysisContext: null,
      pendingLlmInferPayload: null,
      ...(isPipClosed
        ? {
            autoSummarizeEnabled: false,
            exploreNavigated: false,
            pendingAutoPageMap: null,
            lastAutoSummarizedPageKey: null,
            recentAutoSummarizedPageKeys: [],
            lastAssistantSpeech: null,
            lastUserMessage: null,
          }
        : {}),
      llmCancelEventId: (this.body?.llmCancelEventId ?? 0) + 1,
      pendingDispatcherCancelPayload: { reason, preservePersistence },
      dispatcherCancelEventId: (this.body?.dispatcherCancelEventId ?? 0) + 1,
      ...(isPipClosed || !preservePersistence
        ? {
            pendingNavigationCancelPayload: { reason },
            navigationCancelEventId: (this.body?.navigationCancelEventId ?? 0) + 1,
          }
        : {}),
    };
  }

  private handleCancel(signal: Signal): void {
    const parsed = brainCancelPayloadSchema.safeParse(signal?.value);
    const reason = parsed.success ? (parsed.data?.reason ?? 'cancelled') : 'cancelled';
    const preservePersistence = Boolean(parsed.success && parsed.data?.preservePersistence);
    const isPipClosed = reason === 'pip-closed';
    const keepTurnPlan = Boolean(preservePersistence && this.body?.llmMode === 'turn_plan');
    const keepActiveAction = Boolean(
      preservePersistence && this.body?.activeAction?.tool?.startsWith('save_'),
    );
    const remainingActions = preservePersistence
      ? (this.body?.pendingActions ?? []).filter((action) => action.tool.startsWith('save_'))
      : [];

    this.updateDisposition(
      keepTurnPlan || keepActiveAction
        ? this.buildPreservePersistenceCancelPatch(reason, remainingActions)
        : this.buildFullCancelPatch(reason, preservePersistence, isPipClosed),
    );
  }

  private handleSetSync(signal: Signal): void {
    const parsed = brainSetSyncPayloadSchema.safeParse(signal?.value);
    if (parsed.success) {
      const payload = parsed.data;
      const isPipOpened = payload.reason === 'pip-opened';
      this.updateDisposition({
        ...(isPipOpened
          ? {
              autoSummarizeEnabled: true,
              exploreNavigated: false,
              cancelledTurnPersistenceOnly: false,
              lastAutoSummarizedPageKey: null,
              recentAutoSummarizedPageKeys: [],
              pendingAutoPageMap: null,
            }
          : {}),
        pendingNavigationSetSyncPayload: payload,
        navigationSetSyncEventId: (this.body?.navigationSetSyncEventId ?? 0) + 1,
      });
    }
  }

  private handleGetSession(_signal: Signal): void {
    this.updateDisposition({
      navigationGetSessionEventId: (this.body?.navigationGetSessionEventId ?? 0) + 1,
    });
  }

  private handleLlmStatus(signal: Signal): void {
    const payload = signal?.value as { status?: string } | undefined;
    if (payload?.status === 'ready' && !this.body?.llmSessionReady) {
      const pendingMap = this.body?.pendingAutoPageMap;
      const shouldDrainAutoMap = Boolean(
        this.body?.autoSummarizeEnabled && pendingMap && !this.isBusy(),
      );
      this.updateDisposition({
        llmSessionReady: true,
        ...(shouldDrainAutoMap && pendingMap
          ? this.buildAutoPageSummaryPatch(pendingMap, undefined, pendingMap.screenshotDataUrl)
          : {}),
      });
    }
  }

  private handleLlmSessionCreated(_signal: Signal): void {
    this.updateDisposition({ llmSessionReady: true });
  }

  private hasExploreNavigated(turn?: BrainTurnPayload | null): boolean {
    return Boolean(turn?.activePageTitle?.trim() || this.body?.exploreNavigated);
  }

  private hasTrackedNavigationTab(turn?: BrainTurnPayload | null): boolean {
    const session = this.body?.navigationSession;
    const navigatedInExplore = this.hasExploreNavigated(turn);
    return Boolean(
      navigatedInExplore &&
        (turn?.activePageTitle?.trim() ||
          (session && session.currentTabId !== null) ||
          (session?.history?.length ?? 0) > 0),
    );
  }

  private buildNoActionTurnCompletedPatch(activeTurn: BrainTurnPayload): Partial<BrainBody> {
    return {
      pendingLlmInferPayload: null,
      ...this.buildAdvanceNextWorkPatch(),
      pendingCompletedResult: {
        requestId: activeTurn.turnId,
        purpose: BRAIN_EVALUATE_TURN_PURPOSE,
        tool: 'none',
        args: {},
        result: { skipped: true },
        summary: '',
        timestamp: Date.now(),
      },
      completedEventId: (this.body?.completedEventId ?? 0) + 1,
    };
  }

  private buildPlannedLlmResponsePatch(
    mode: 'turn_plan' | 'turn_plan_followup',
    rawText: string,
    activeTurn: BrainTurnPayload,
  ): Partial<BrainBody> {
    const isFollowup = mode === 'turn_plan_followup';
    const hasActivePage = Boolean(activeTurn.activePageTitle?.trim() && this.body?.pageMap);
    const hasTrackedTab = this.hasTrackedNavigationTab(activeTurn);
    const isSerp = isBrainSerpUrl(this.body?.pageMap?.url);
    const hasNavigatedYet = this.hasExploreNavigated(activeTurn);
    const usePortalFollowup = Boolean(isFollowup && !isSerp && hasNavigatedYet);
    const tools = isFollowup
      ? resolveBrainFollowupToolDescriptors(activeTurn.language, usePortalFollowup)
      : resolveBrainToolDescriptors(activeTurn.language, hasActivePage, hasTrackedTab, isSerp);
    const authorizedNames = new Set(tools.map((tool) => tool.name));
    const rawPlannedActions = parseBrainPlannedActions(rawText, authorizedNames);
    const persistenceOnly = Boolean(this.body?.cancelledTurnPersistenceOnly);
    const plannedActions = persistenceOnly
      ? rawPlannedActions.filter((action) => action.tool.startsWith('save_'))
      : rawPlannedActions;

    if (persistenceOnly && plannedActions.length < rawPlannedActions.length) {
      console.info(
        `[OffscreenBrain] 🛑 Discarded ${rawPlannedActions.length - plannedActions.length} non-persistence action(s) after barge-in cancel (${activeTurn.turnId})`,
      );
    }

    console.info(
      `[OffscreenBrain] 🧠 planned (${mode} | ${activeTurn.turnId}):`,
      JSON.stringify(plannedActions),
    );

    let patch: Partial<BrainBody>;
    if (plannedActions.length > 0) {
      const [firstAction, ...restActions] = plannedActions;
      patch = {
        llmMode: 'idle',
        cancelledTurnPersistenceOnly: false,
        ...this.buildExecuteActionPatch(firstAction, restActions, activeTurn),
      };
    } else if (persistenceOnly) {
      patch = {
        cancelledTurnPersistenceOnly: false,
        ...this.buildAdvanceNextWorkPatch(),
      };
    } else if (activeTurn.reasoning) {
      patch = {
        cancelledTurnPersistenceOnly: false,
        ...this.buildStartReasoningPatch(activeTurn, null),
      };
    } else if (isFollowup) {
      patch = {
        cancelledTurnPersistenceOnly: false,
        ...this.buildAdvanceNextWorkPatch(),
      };
    } else {
      patch = {
        cancelledTurnPersistenceOnly: false,
        ...this.buildNoActionTurnCompletedPatch(activeTurn),
      };
    }

    return patch;
  }

  private buildAnalysisLlmResponsePatch(
    rawText: string,
    ctx: BrainAnalysisContext,
  ): Partial<BrainBody> {
    const fallbackFacts =
      typeof ctx.rawResult.summary === 'string' && ctx.rawResult.summary.trim().length > 0
        ? ctx.rawResult.summary.trim()
        : ctx.pageTitle || ctx.tool;
    const parsed = parseBrainAnalysisResponse(rawText, fallbackFacts);
    const updatedDialogs: BrainDialogEntry[] = parsed.spoken
      ? [...(this.body?.recentDialogs ?? []), { role: 'assistant' as const, text: parsed.spoken }].slice(
          -MAX_BRAIN_RECENT_DIALOGS,
        )
      : (this.body?.recentDialogs ?? []);

    return {
      pendingLlmInferPayload: null,
      ...this.buildAdvanceNextWorkPatch(),
      recentDialogs: updatedDialogs,
      ...(parsed.spoken ? { lastAssistantSpeech: parsed.spoken } : {}),
      pendingCompletedResult: {
        requestId: ctx.requestId,
        purpose: ctx.purpose,
        tool: ctx.tool,
        args: {},
        result: {
          ...ctx.rawResult,
          ...(ctx.pageTitle ? { title: ctx.pageTitle } : {}),
          ...(ctx.controls && Object.keys(ctx.controls).length > 0
            ? { controls: ctx.controls }
            : {}),
        },
        summary: parsed.facts,
        spokenSummary: parsed.spoken,
        timestamp: Date.now(),
      },
      completedEventId: (this.body?.completedEventId ?? 0) + 1,
    };
  }

  private handleLlmResponse(signal: Signal): void {
    const mode = this.body?.llmMode ?? 'idle';
    const rawText = (signal?.value as { text?: string } | undefined)?.text ?? '';
    let patch: Partial<BrainBody> | null = null;

    if ((mode === 'turn_plan' || mode === 'turn_plan_followup') && this.body?.activeTurn) {
      patch = this.buildPlannedLlmResponsePatch(mode, rawText, this.body.activeTurn);
    } else if (
      (mode === 'page_summary' || mode === 'tool_analysis' || mode === 'reasoning') &&
      this.body?.pendingAnalysisContext
    ) {
      patch = this.buildAnalysisLlmResponsePatch(rawText, this.body.pendingAnalysisContext);
    }

    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private buildAnalysisErrorFallbackPatch(ctx: BrainAnalysisContext): Partial<BrainBody> {
    const fallbackSummary =
      typeof ctx.rawResult.summary === 'string' ? ctx.rawResult.summary : ctx.pageTitle || '';
    return {
      pendingLlmInferPayload: null,
      ...this.buildAdvanceNextWorkPatch(),
      pendingCompletedResult: {
        requestId: ctx.requestId,
        purpose: ctx.purpose,
        tool: ctx.tool,
        args: {},
        result: ctx.rawResult,
        summary: fallbackSummary,
        timestamp: Date.now(),
      },
      completedEventId: (this.body?.completedEventId ?? 0) + 1,
    };
  }

  private buildTurnPlanErrorPatch(
    activeTurn: BrainTurnPayload,
    err?: { operation?: string; message?: string },
  ): Partial<BrainBody> {
    return {
      ...this.buildAdvanceNextWorkPatch(),
      pendingFailedResult: {
        requestId: activeTurn.turnId,
        purpose: BRAIN_EVALUATE_TURN_PURPOSE,
        operation: err?.operation ?? 'brain.llm',
        message: err?.message ?? 'Brain inference error',
        timestamp: Date.now(),
      },
      failedEventId: (this.body?.failedEventId ?? 0) + 1,
    };
  }

  private handleLlmError(signal: Signal): void {
    const mode = this.body?.llmMode ?? 'idle';
    const err = signal?.value as { operation?: string; message?: string } | undefined;
    let patch: Partial<BrainBody> | null = null;

    if (
      (mode === 'page_summary' || mode === 'tool_analysis' || mode === 'reasoning') &&
      this.body?.pendingAnalysisContext
    ) {
      patch = this.buildAnalysisErrorFallbackPatch(this.body.pendingAnalysisContext);
    } else if (mode === 'turn_plan_followup') {
      patch = this.buildAdvanceNextWorkPatch();
    } else if (mode === 'turn_plan' && this.body?.activeTurn) {
      patch = this.buildTurnPlanErrorPatch(this.body.activeTurn, err);
    }

    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private extractRequirementsFromResult(
    completed: DispatcherCompletedResult,
    isSkipped: boolean,
  ): Record<string, unknown> | undefined {
    const result = completed.result;
    const resultData = result?.data as { requirements?: Record<string, unknown> } | undefined;
    const candidate =
      resultData?.requirements ?? (result?.requirements as Record<string, unknown> | undefined);
    let resolved: Record<string, unknown> | undefined;

    if (
      candidate &&
      typeof candidate === 'object' &&
      !Array.isArray(candidate) &&
      Object.keys(candidate).length > 0
    ) {
      resolved = candidate;
    } else if (
      completed.tool === 'save_requirements' &&
      !isSkipped &&
      completed.args &&
      typeof completed.args === 'object' &&
      !Array.isArray(completed.args) &&
      Object.keys(completed.args).length > 0
    ) {
      const { replace, ...definedArgs } = completed.args;
      const base = this.body?.latestRequirements ?? {};
      const next: Record<string, unknown> = { ...base };
      for (const [key, value] of Object.entries(definedArgs)) {
        if (value !== undefined && value !== null) {
          if (Array.isArray(value) && !replace && Array.isArray(base[key])) {
            next[key] = Array.from(new Set([...(base[key] as unknown[]), ...value]));
          } else {
            next[key] = value;
          }
        }
      }
      resolved = Object.keys(next).length > 0 ? next : undefined;
    }

    return resolved;
  }

  private buildPageReadDedupPatch(tool: string): Partial<BrainBody> {
    const currentPageMap = this.body?.pageMap;
    const isPageReadOnActive = Boolean(
      tool === 'page_read_text' && currentPageMap?.url && /^https?:\/\//i.test(currentPageMap.url),
    );
    const normalizedActiveUrl =
      isPageReadOnActive && currentPageMap
        ? normalizePageUrlForAutoSummary(currentPageMap.url)
        : '';
    const activePageKey =
      isPageReadOnActive && currentPageMap
        ? `${currentPageMap.tabId ?? ''}|${normalizedActiveUrl}|${currentPageMap.title}`
        : '';
    const activeUrlPageKey =
      isPageReadOnActive && currentPageMap
        ? `${normalizedActiveUrl}|${currentPageMap.title}`
        : '';
    const recentKeys = this.body?.recentAutoSummarizedPageKeys ?? [];
    const nextRecentKeys =
      activeUrlPageKey && !recentKeys.includes(activeUrlPageKey)
        ? [...recentKeys, activeUrlPageKey].slice(-10)
        : recentKeys;
    const pendingMatchesActive = Boolean(
      isPageReadOnActive &&
        this.body?.pendingAutoPageMap &&
        currentPageMap &&
        normalizePageUrlForAutoSummary(this.body.pendingAutoPageMap.url) === normalizedActiveUrl,
    );

    return {
      ...(activePageKey
        ? {
            lastAutoSummarizedPageKey: activePageKey,
            recentAutoSummarizedPageKeys: nextRecentKeys,
          }
        : {}),
      ...(pendingMatchesActive ? { pendingAutoPageMap: null } : {}),
    };
  }

  private hasPortalFilterControls(): boolean {
    const map = this.body?.pageMap;
    const isPortalHttp = Boolean(map?.url && /^https?:\/\//i.test(map.url) && !isBrainSerpUrl(map.url));
    const controls = isPortalHttp && map ? extractCompactPageControls(map) : null;
    return Boolean(controls?.filters && controls.filters.length > 0);
  }

  private shouldRunNavigationFollowup(
    tool: string,
    isSkipped: boolean,
    remainingCount: number,
    activeTurn: BrainTurnPayload | null | undefined,
    effectiveRequirements: Record<string, unknown> | null | undefined,
  ): boolean {
    const hasZoneInRequirements = Boolean(
      effectiveRequirements &&
        Array.isArray(effectiveRequirements.zones) &&
        effectiveRequirements.zones.length > 0,
    );
    const hasNavigatedYet = this.hasExploreNavigated(activeTurn);
    const isOnSerp = isBrainSerpUrl(this.body?.pageMap?.url);
    const canTriggerInitialSearch = !hasNavigatedYet && !isSkipped;
    const canTriggerPortalFilter = Boolean(
      hasNavigatedYet && !isOnSerp && !isSkipped && this.hasPortalFilterControls(),
    );
    const canTriggerDetailCriteriaFollowup = Boolean(
      hasNavigatedYet &&
        !isOnSerp &&
        !isSkipped &&
        !this.hasPortalFilterControls() &&
        Boolean(activeTurn?.assistantSpeech?.trim()),
    );
    return Boolean(
      tool === 'save_requirements' &&
        remainingCount === 0 &&
        activeTurn &&
        !this.body?.turnPlanFollowupDone &&
        (canTriggerInitialSearch ||
          isOnSerp ||
          canTriggerPortalFilter ||
          canTriggerDetailCriteriaFollowup) &&
        hasZoneInRequirements,
    );
  }

  private buildDispatcherCompletedResultPatch(
    completed: DispatcherCompletedResult,
    fallbackPurpose: string,
  ): Partial<BrainBody> {
    return {
      pendingCompletedResult: {
        callId: completed.callId,
        requestId: completed.requestId,
        purpose: completed.purpose ?? fallbackPurpose,
        tool: completed.tool,
        args: completed.args,
        result: completed.result,
        summary: completed.summary,
        timestamp: completed.timestamp,
      },
      completedEventId: (this.body?.completedEventId ?? 0) + 1,
    };
  }

  private buildDispatcherReadAnalysisPatch(
    completed: DispatcherCompletedResult,
    activeTurn: BrainTurnPayload | null | undefined,
    requirementsPatch: Partial<BrainBody>,
  ): Partial<BrainBody> {
    return {
      activeAction: null,
      ...requirementsPatch,
      ...this.buildPageReadDedupPatch(completed.tool),
      ...this.buildStartToolAnalysisPatch({
        tool: completed.tool,
        rawResult: completed.result,
        requestId: completed.requestId ?? activeTurn?.turnId,
        language: activeTurn?.language ?? this.body?.language ?? BRAIN_DEFAULT_LANGUAGE,
        useReasoningModel: Boolean(activeTurn?.reasoning),
        pageTitle: this.body?.pageMap?.title ?? activeTurn?.activePageTitle,
      }),
    };
  }

  private buildPageClickTrackingPatch(
    completed: DispatcherCompletedResult,
    isSkipped: boolean,
  ): Partial<BrainBody> {
    const isSuccessfulClick = completed.tool === 'page_click' && !isSkipped;
    const rawLabel =
      typeof completed.args?.text === 'string' && completed.args.text.trim()
        ? completed.args.text.trim().slice(0, 100)
        : typeof completed.args?.selector === 'string'
          ? completed.args.selector.trim().slice(0, 100)
          : null;
    return isSuccessfulClick
      ? {
          lastPageClickAt: Date.now(),
          lastPageClickLabel: rawLabel,
        }
      : {};
  }

  private handleDispatcherCompleted(signal: Signal): void {
    const completed = signal?.value as DispatcherCompletedResult | undefined;
    if (completed) {
      const activeTurn = this.body?.activeTurn;
      const remainingActions = [...(this.body?.pendingActions ?? [])];
      const isSkipped = Boolean(completed.result?.skipped);
      const updatedRequirements = this.extractRequirementsFromResult(completed, isSkipped);
      const requirementsPatch: Partial<BrainBody> = updatedRequirements
        ? { latestRequirements: updatedRequirements }
        : {};
      const effectiveRequirements = updatedRequirements ?? this.body?.latestRequirements;
      const clickTrackingPatch = this.buildPageClickTrackingPatch(completed, isSkipped);
      let patch: Partial<BrainBody>;

      if (!isSkipped && isBrainReadAnalysisTool(completed.tool)) {
        patch = this.buildDispatcherReadAnalysisPatch(completed, activeTurn, requirementsPatch);
      } else if (remainingActions.length > 0 && activeTurn) {
        const [nextAction, ...restActions] = remainingActions;
        patch = {
          ...requirementsPatch,
          ...this.buildExecuteActionPatch(nextAction, restActions, activeTurn),
          ...(!isSkipped
            ? this.buildDispatcherCompletedResultPatch(completed, completed.tool)
            : {}),
        };
      } else if (
        activeTurn &&
        this.shouldRunNavigationFollowup(
          completed.tool,
          isSkipped,
          remainingActions.length,
          activeTurn,
          effectiveRequirements,
        )
      ) {
        patch = {
          ...requirementsPatch,
          ...this.buildStartTurnFollowupPatch(activeTurn, effectiveRequirements ?? null),
          ...(!isSkipped
            ? this.buildDispatcherCompletedResultPatch(completed, completed.tool)
            : {}),
        };
      } else if (activeTurn?.reasoning && !isSkipped && completed.tool !== 'page_click') {
        patch = {
          activeAction: null,
          ...requirementsPatch,
          ...this.buildStartReasoningPatch(activeTurn, completed.result),
        };
      } else {
        patch = {
          ...this.buildAdvanceNextWorkPatch(effectiveRequirements ?? null),
          ...requirementsPatch,
          ...this.buildDispatcherCompletedResultPatch(completed, BRAIN_EVALUATE_TURN_PURPOSE),
        };
      }

      this.updateDisposition({
        ...patch,
        ...clickTrackingPatch,
      });
    }
  }

  private handleDispatcherFailed(signal: Signal): void {
    const failed = signal?.value as DispatcherFailedResult | undefined;
    if (failed) {
      const remainingActions = [...(this.body?.pendingActions ?? [])];
      const activeTurn = this.body?.activeTurn;
      const continuationPatch =
        remainingActions.length > 0 && activeTurn
          ? this.buildExecuteActionPatch(remainingActions[0], remainingActions.slice(1), activeTurn)
          : this.buildAdvanceNextWorkPatch();

      this.updateDisposition({
        ...continuationPatch,
        pendingFailedResult: {
          requestId: failed.requestId,
          purpose: failed.purpose,
          tool: failed.tool,
          operation: failed.operation,
          message: failed.message,
          timestamp: failed.timestamp,
        },
        failedEventId: (this.body?.failedEventId ?? 0) + 1,
      });
    }
  }

  private buildNavigationCompletedResultPatch(
    completed: NavigationCompletedResult,
    isSkipped: boolean,
  ): Partial<BrainBody> {
    return {
      ...this.buildAdvanceNextWorkPatch(),
      navigationSession: completed.session,
      pendingCompletedResult: {
        requestId: completed.requestId,
        purpose: BRAIN_EVALUATE_TURN_PURPOSE,
        tool: completed.tool,
        args: completed.args,
        result: {
          ...(completed.data ?? {}),
          ...(isSkipped ? { skipped: true } : {}),
        },
        summary: completed.summary,
        timestamp: completed.timestamp,
      },
      completedEventId: (this.body?.completedEventId ?? 0) + 1,
    };
  }

  private handleNavigationCompleted(signal: Signal): void {
    const completed = signal?.value as NavigationCompletedResult | undefined;
    if (completed) {
      const activeTurn = this.body?.activeTurn;
      const remainingActions = [...(this.body?.pendingActions ?? [])];
      const isSkipped = Boolean(completed.data?.skipped);
      const isDuplicateSearch = Boolean(completed.data?.duplicateSearch);
      const capturedImageDataUrl =
        !isSkipped && typeof completed.data?.imageDataUrl === 'string'
          ? completed.data.imageDataUrl.trim()
          : '';
      let patch: Partial<BrainBody>;

      if (completed.tool === 'capture_screen' && capturedImageDataUrl) {
        const focus =
          typeof completed.data?.focus === 'string'
            ? completed.data.focus
            : typeof completed.args?.focus === 'string'
              ? completed.args.focus
              : undefined;
        patch = {
          navigationSession: completed.session,
          activeAction: null,
          ...this.buildStartVisualAnalysisPatch({
            imageDataUrl: capturedImageDataUrl,
            focus,
            requestId: completed.requestId ?? activeTurn?.turnId,
            language: activeTurn?.language ?? this.body?.language ?? BRAIN_DEFAULT_LANGUAGE,
            pageTitle:
              (typeof completed.data?.title === 'string' ? completed.data.title : undefined) ??
              this.body?.pageMap?.title ??
              activeTurn?.activePageTitle,
            pageUrl:
              (typeof completed.data?.url === 'string' ? completed.data.url : undefined) ??
              this.body?.pageMap?.url,
            userMessage: activeTurn?.userMessage ?? this.body?.lastUserMessage ?? undefined,
          }),
        };
      } else if (!isSkipped && isBrainReadAnalysisTool(completed.tool)) {
        patch = {
          navigationSession: completed.session,
          activeAction: null,
          ...this.buildStartToolAnalysisPatch({
            tool: completed.tool,
            rawResult: {
              summary: completed.summary,
              data: completed.data ?? {},
            },
            requestId: completed.requestId ?? activeTurn?.turnId,
            language: activeTurn?.language ?? this.body?.language ?? BRAIN_DEFAULT_LANGUAGE,
            useReasoningModel: Boolean(activeTurn?.reasoning),
          }),
        };
      } else if (remainingActions.length > 0 && activeTurn) {
        const [nextAction, ...restActions] = remainingActions;
        patch = {
          navigationSession: completed.session,
          ...this.buildExecuteActionPatch(nextAction, restActions, activeTurn),
        };
      } else if (isDuplicateSearch && this.body?.pageMap && this.body?.llmSessionReady) {
        console.info(
          '[OffscreenBrain] 🔄 Duplicate active search skipped; summarizing active pageMap to keep conversation moving.',
        );
        patch = {
          navigationSession: completed.session,
          activeTurn: null,
          activeAction: null,
          pendingActions: [],
          ...this.buildAutoPageSummaryPatch(this.body.pageMap),
        };
      } else {
        patch = this.buildNavigationCompletedResultPatch(completed, isSkipped);
      }

      this.updateDisposition({
        ...(!isSkipped ? { exploreNavigated: true } : {}),
        ...patch,
      });
    }
  }

  private resolveRelayedPageChangedEvent(event: NavigationPageChangedResult): {
    relayed: NavigationPageChangedResult;
    consumedPageClick: boolean;
  } {
    const lastClickAt = this.body?.lastPageClickAt ?? 0;
    const isRecentPageClick = Boolean(
      event.source === 'manual' &&
        lastClickAt > 0 &&
        Date.now() - lastClickAt <= BRAIN_PAGE_CLICK_ASSISTED_WINDOW_MS,
    );
    const label = this.body?.lastPageClickLabel?.trim();
    const relayed: NavigationPageChangedResult = isRecentPageClick
      ? {
          ...event,
          source: 'assisted',
          context: label ? `Opened "${label}"` : 'Opened selected link',
          summary: `Navegación cargada: "${event.title}"`,
        }
      : event;
    return { relayed, consumedPageClick: isRecentPageClick };
  }

  private handleNavigationPageChanged(signal: Signal): void {
    const event = signal?.value as NavigationPageChangedResult | undefined;
    if (event) {
      const { relayed, consumedPageClick } = this.resolveRelayedPageChangedEvent(event);
      const isAssistedCompletion = Boolean(
        relayed.source === 'assisted' &&
          this.body?.activeAction &&
          isBrainNavigationTool(this.body.activeAction.tool),
      );
      const remainingActions = isAssistedCompletion ? [...(this.body?.pendingActions ?? [])] : [];
      const activeTurn = this.body?.activeTurn;
      const continuationPatch: Partial<BrainBody> = isAssistedCompletion
        ? remainingActions.length > 0 && activeTurn
          ? this.buildExecuteActionPatch(remainingActions[0], remainingActions.slice(1), activeTurn)
          : this.buildAdvanceNextWorkPatch()
        : {};

      this.updateDisposition({
        ...continuationPatch,
        ...(this.body?.autoSummarizeEnabled ? { exploreNavigated: true } : {}),
        ...(consumedPageClick ? { lastPageClickAt: null, lastPageClickLabel: null } : {}),
        navigationSession: relayed.session,
        pendingPageChangedResult: relayed,
        pageChangedEventId: (this.body?.pageChangedEventId ?? 0) + 1,
      });
    }
  }

  private handleNavigationSessionUpdated(signal: Signal): void {
    const updated = signal?.value as NavigationSessionUpdatedResult | undefined;
    if (updated) {
      this.updateDisposition({
        navigationSession: updated.session,
        pendingSessionUpdatedResult: updated,
        sessionUpdatedEventId: (this.body?.sessionUpdatedEventId ?? 0) + 1,
      });
    }
  }

  private handleNavigationSyncUpdated(signal: Signal): void {
    const updated = signal?.value as NavigationSyncUpdatedResult | undefined;
    if (updated) {
      this.updateDisposition({
        pendingSyncUpdatedResult: updated,
        syncUpdatedEventId: (this.body?.syncUpdatedEventId ?? 0) + 1,
      });
    }
  }

  private handleNavigationCancelled(signal: Signal): void {
    const cancelled = signal?.value as NavigationCancelledResult | undefined;
    if (cancelled) {
      const wasNavActive = Boolean(
        this.body?.activeAction && isBrainNavigationTool(this.body.activeAction.tool),
      );
      this.updateDisposition({
        navigationSession: cancelled.session,
        ...(wasNavActive ? { activeAction: null, pendingActions: [] } : {}),
        pendingCancelledResult: cancelled,
        cancelledEventId: (this.body?.cancelledEventId ?? 0) + 1,
      });
    }
  }

  private handleNavigationFailed(signal: Signal): void {
    const failed = signal?.value as NavigationFailedResult | undefined;
    if (failed) {
      const nextPatch = this.buildAdvanceNextWorkPatch();
      this.updateDisposition({
        ...nextPatch,
        navigationSession: failed.session,
        pendingFailedResult: {
          requestId: failed.requestId,
          tool: failed.tool,
          operation: failed.operation,
          message: failed.message,
          timestamp: failed.timestamp,
        },
        failedEventId: (this.body?.failedEventId ?? 0) + 1,
      });
    }
  }

  private handleCommunicationChanged(signal: Signal): void {
    this.onAssistantListen(signal);
    this.onUserDataSnapshot(signal);
    this.onInteractionPageMap(signal);
  }

  @onStorageChanged(BRAIN_STORAGE_EVENTS.ASSISTANT_LISTEN)
  private onAssistantListen(_signal: Signal): void {
    if (!this.body?.autoSummarizeEnabled) {
      this.updateDisposition({
        autoSummarizeEnabled: true,
        lastAutoSummarizedPageKey: null,
        recentAutoSummarizedPageKeys: [],
      });
    }
  }

  @onStorageChanged(BRAIN_STORAGE_EVENTS.USER_DATA_SNAPSHOT)
  private onUserDataSnapshot(signal: Signal): void {
    const snap = signal?.value as { requirements?: Record<string, unknown> } | undefined;
    const req = snap?.requirements;
    if (req && typeof req === 'object' && !Array.isArray(req) && Object.keys(req).length > 0) {
      this.updateDisposition({
        latestRequirements: req,
      });
    }
  }

  @onStorageChanged(BRAIN_STORAGE_EVENTS.INTERACTION_PAGE_MAP)
  private onInteractionPageMap(signal: Signal): void {
    const parsed = pageMapSchema.safeParse(signal?.value);
    if (parsed.success) {
      const rawMap = parsed.data;
      const { screenshotDataUrl, ...cleanMap } = rawMap;
      const canonicalUrl = normalizePageUrlForAutoSummary(cleanMap.url);
      const pageKey = `${cleanMap.tabId ?? ''}|${canonicalUrl}|${cleanMap.title}`;
      const urlPageKey = `${canonicalUrl}|${cleanMap.title}`;
      const recentKeys = this.body?.recentAutoSummarizedPageKeys ?? [];
      const isHttp = /^https?:\/\//i.test(cleanMap.url);
      const isNewPage =
        isHttp &&
        pageKey !== this.body?.lastAutoSummarizedPageKey &&
        !recentKeys.includes(urlPageKey);
      const isExploreEnabled = Boolean(this.body?.autoSummarizeEnabled);
      const isLlmReady = Boolean(this.body?.llmSessionReady);
      const busy = this.isBusy();

      if (!isExploreEnabled || !isNewPage) {
        this.updateDisposition({ pageMap: cleanMap });
      } else if (busy || !isLlmReady) {
        this.updateDisposition({
          pageMap: cleanMap,
          pendingAutoPageMap: rawMap,
        });
      } else {
        this.updateDisposition({
          pageMap: cleanMap,
          ...this.buildAutoPageSummaryPatch(cleanMap, undefined, screenshotDataUrl),
        });
      }
    } else if (signal?.value !== undefined) {
      console.warn(
        '[OffscreenBrain] ⚠️ Dropped invalid interaction.page.map payload:',
        parsed.error.issues.slice(0, 3),
      );
    }
  }

  private buildStartTurnPlanPatch(
    turn: BrainTurnPayload,
    remainingQueue: BrainTurnPayload[],
    dialogsOverride?: BrainDialogEntry[],
  ): Partial<BrainBody> {
    const hasActivePage = Boolean(turn.activePageTitle?.trim() && this.body?.pageMap);
    const hasTrackedTab = this.hasTrackedNavigationTab(turn);
    const isSerp = isBrainSerpUrl(this.body?.pageMap?.url);
    const lang = turn.language?.trim() || this.body?.language || BRAIN_DEFAULT_LANGUAGE;
    const tools = resolveBrainToolDescriptors(lang, hasActivePage, hasTrackedTab, isSerp);
    const systemInstruction = buildBrainSystemInstruction(tools, hasActivePage);
    const prompt = buildBrainTurnPrompt({
      turn,
      requirements: turn.requirements ?? this.body?.latestRequirements,
      navigationSession: this.body?.navigationSession,
      pageMap: hasActivePage ? this.body?.pageMap : null,
      recentDialogs: dialogsOverride ?? this.body?.recentDialogs,
      hasNavigated: this.hasExploreNavigated(turn),
    });

    console.info(
      `[OffscreenBrain] 📥 turn_plan (${JSON.stringify({
        turnId: turn.turnId,
        reasoning: Boolean(turn.reasoning),
        hasActivePage,
        hasTrackedTab,
        toolsCount: tools.length,
        queuedRemaining: remainingQueue.length,
      })})\n[OffscreenBrain] 📝 prompt:\n${prompt}`,
    );

    return {
      llmMode: 'turn_plan',
      cancelledTurnPersistenceOnly: false,
      turnPlanFollowupDone: false,
      activeTurn: turn,
      pendingTurnQueue: remainingQueue,
      activeAction: null,
      pendingActions: [],
      pendingAnalysisContext: null,
      pendingLlmInferPayload: {
        prompt,
        intent: LlmIntent.TOOLING,
        systemInstruction,
        language: lang,
        tools,
        useFreshClone: true,
        omitResponseConstraintInput: true,
      },
      llmInferEventId: (this.body?.llmInferEventId ?? 0) + 1,
    };
  }

  private buildStartTurnFollowupPatch(
    turn: BrainTurnPayload,
    requirements: Record<string, unknown> | null,
  ): Partial<BrainBody> {
    const lang = turn.language?.trim() || this.body?.language || BRAIN_DEFAULT_LANGUAGE;
    const isOnSerp = isBrainSerpUrl(this.body?.pageMap?.url);
    const usePortalFollowup = Boolean(!isOnSerp && this.hasExploreNavigated(turn));
    const tools = resolveBrainFollowupToolDescriptors(lang, usePortalFollowup);
    const systemInstruction = buildBrainFollowupSystemInstruction(tools, usePortalFollowup);
    const prompt = buildBrainTurnPrompt({
      turn,
      requirements: requirements ?? turn.requirements ?? this.body?.latestRequirements,
      navigationSession: this.body?.navigationSession,
      pageMap: usePortalFollowup ? this.body?.pageMap : null,
      recentDialogs: this.body?.recentDialogs,
      hasNavigated: this.hasExploreNavigated(turn),
    });

    console.info(
      `[OffscreenBrain] 🔁 turn_plan_followup (${JSON.stringify({
        turnId: turn.turnId,
        portalFilter: usePortalFollowup,
        toolsCount: tools.length,
      })})\n[OffscreenBrain] 📝 prompt:\n${prompt}`,
    );

    return {
      llmMode: 'turn_plan_followup',
      cancelledTurnPersistenceOnly: false,
      turnPlanFollowupDone: true,
      activeTurn: turn,
      activeAction: null,
      pendingActions: [],
      pendingAnalysisContext: null,
      pendingLlmInferPayload: {
        prompt,
        intent: LlmIntent.TOOLING,
        systemInstruction,
        language: lang,
        tools,
        useFreshClone: true,
        omitResponseConstraintInput: true,
      },
      llmInferEventId: (this.body?.llmInferEventId ?? 0) + 1,
    };
  }

  private buildExecuteActionPatch(
    action: BrainAction,
    remainingActions: BrainAction[],
    activeTurn: BrainTurnPayload,
  ): Partial<BrainBody> {
    const lang = activeTurn.language?.trim() || this.body?.language || BRAIN_DEFAULT_LANGUAGE;
    let patch: Partial<BrainBody>;

    if (isBrainNavigationTool(action.tool)) {
      patch = {
        activeTurn,
        activeAction: action,
        pendingActions: remainingActions,
        pendingNavigationExecutePayload: {
          requestId: activeTurn.turnId,
          language: lang,
          tool: action.tool as NavigationToolName,
          args: action.args,
          context: activeTurn.userMessage,
        },
        navigationExecuteEventId: (this.body?.navigationExecuteEventId ?? 0) + 1,
      };
    } else if (isBrainDispatcherTool(action.tool)) {
      patch = {
        activeTurn,
        activeAction: action,
        pendingActions: remainingActions,
        pendingDispatcherExecutePayload: {
          requestId: activeTurn.turnId,
          purpose: BRAIN_EVALUATE_TURN_PURPOSE,
          language: lang,
          tool: action.tool as DispatcherToolName,
          args: action.args,
          groundingText: activeTurn.userMessage,
        },
        dispatcherExecuteEventId: (this.body?.dispatcherExecuteEventId ?? 0) + 1,
      };
    } else {
      patch = this.buildAdvanceNextWorkPatch();
    }

    return patch;
  }

  private buildAutoPageSummaryPatch(
    map: PageMap,
    requirementsOverride?: Record<string, unknown> | null,
    imageDataUrl?: string,
  ): Partial<BrainBody> {
    const canonicalUrl = normalizePageUrlForAutoSummary(map.url);
    const pageKey = `${map.tabId ?? ''}|${canonicalUrl}|${map.title}`;
    const urlPageKey = `${canonicalUrl}|${map.title}`;
    const recentKeys = this.body?.recentAutoSummarizedPageKeys ?? [];
    const nextRecentKeys = recentKeys.includes(urlPageKey)
      ? recentKeys
      : [...recentKeys, urlPageKey].slice(-10);
    const lang = this.body?.language || BRAIN_DEFAULT_LANGUAGE;
    const controls = extractCompactPageControls(map);
    const effectiveImageDataUrl = imageDataUrl ?? map.screenshotDataUrl;
    const hasScreenshot = Boolean(effectiveImageDataUrl);
    const prompt = buildBrainAutoPageSummaryPrompt(map, lang, {
      requirements: requirementsOverride ?? this.body?.latestRequirements,
      lastAssistantSpeech: this.body?.lastAssistantSpeech,
      lastUserMessage: this.body?.lastUserMessage,
      recentDialogs: this.body?.recentDialogs,
      hasScreenshot,
    });
    const analysisContext: BrainAnalysisContext = {
      purpose: BRAIN_PAGE_LOAD_SUMMARY_PURPOSE,
      tool: 'page_read_text',
      requestId: `brain_pagemap_${Date.now()}`,
      language: lang,
      useReasoningModel: false,
      pageTitle: map.title,
      ...(Object.keys(controls).length > 0 ? { controls } : {}),
      rawResult: {
        title: map.title,
        summary: map.description || map.title,
        ...(hasScreenshot ? { hasScreenshot: true } : {}),
      },
    };
    console.info(
      `[OffscreenBrain] ${hasScreenshot ? '📸🌐 Auto-summarizing loaded page with screenshot' : '🌐 Auto-summarizing loaded page'}: ${map.title}`,
    );

    return {
      llmMode: 'page_summary',
      pendingAutoPageMap: null,
      lastAutoSummarizedPageKey: pageKey,
      recentAutoSummarizedPageKeys: nextRecentKeys,
      pendingAnalysisContext: analysisContext,
      pendingLlmInferPayload: {
        prompt,
        intent: LlmIntent.CONVERSATIONAL,
        systemInstruction: buildBrainPageAnalysisSystemInstruction(lang),
        language: lang,
        responseConstraint: BRAIN_ANALYSIS_RESPONSE_JSON_SCHEMA,
        useFreshClone: true,
        omitResponseConstraintInput: true,
        ...(effectiveImageDataUrl ? { imageDataUrl: effectiveImageDataUrl } : {}),
      },
      llmInferEventId: (this.body?.llmInferEventId ?? 0) + 1,
    };
  }

  private buildStartVisualAnalysisPatch(params: {
    imageDataUrl: string;
    focus?: string;
    requestId?: string;
    language: string;
    pageTitle?: string;
    pageUrl?: string;
    userMessage?: string;
  }): Partial<BrainBody> {
    const prompt = buildBrainVisualAnalysisPrompt({
      language: params.language,
      pageTitle: params.pageTitle,
      pageUrl: params.pageUrl,
      focus: params.focus,
      userMessage: params.userMessage,
      lastAssistantSpeech: this.body?.lastAssistantSpeech,
      requirements: this.body?.latestRequirements,
      recentDialogs: this.body?.recentDialogs,
    });
    const analysisContext: BrainAnalysisContext = {
      purpose: BRAIN_VISUAL_ANALYSIS_PURPOSE,
      tool: 'capture_screen',
      requestId: params.requestId,
      language: params.language,
      useReasoningModel: false,
      ...(params.pageTitle ? { pageTitle: params.pageTitle } : {}),
      rawResult: {
        captured: true,
        ...(params.pageTitle ? { title: params.pageTitle } : {}),
        ...(params.focus ? { focus: params.focus } : {}),
      },
    };

    console.info(
      `[OffscreenBrain] 📸🔍 Running multimodal visual analysis (${Math.round(params.imageDataUrl.length / 1024)} KB)`,
    );

    return {
      llmMode: 'tool_analysis',
      pendingAnalysisContext: analysisContext,
      pendingLlmInferPayload: {
        prompt,
        intent: LlmIntent.CONVERSATIONAL,
        systemInstruction: buildBrainVisualAnalysisSystemInstruction(params.language),
        language: params.language,
        responseConstraint: BRAIN_ANALYSIS_RESPONSE_JSON_SCHEMA,
        useFreshClone: true,
        omitResponseConstraintInput: true,
        imageDataUrl: params.imageDataUrl,
      },
      llmInferEventId: (this.body?.llmInferEventId ?? 0) + 1,
    };
  }

  private buildStartToolAnalysisPatch(params: {
    tool: string;
    rawResult: Record<string, unknown>;
    requestId?: string;
    language: string;
    useReasoningModel: boolean;
    pageTitle?: string;
  }): Partial<BrainBody> {
    const prompt = buildBrainToolAnalysisPrompt({
      tool: params.tool,
      rawResult: params.rawResult,
      language: params.language,
      requirements: this.body?.latestRequirements,
      lastAssistantSpeech: this.body?.lastAssistantSpeech,
      lastUserMessage: this.body?.lastUserMessage,
      recentDialogs: this.body?.recentDialogs,
      pageTitle: params.pageTitle,
    });
    const analysisContext: BrainAnalysisContext = {
      purpose: params.useReasoningModel ? BRAIN_REASONING_PURPOSE : params.tool,
      tool: params.tool,
      requestId: params.requestId,
      language: params.language,
      useReasoningModel: params.useReasoningModel,
      ...(params.pageTitle ? { pageTitle: params.pageTitle } : {}),
      rawResult: params.rawResult,
    };

    console.info(
      `[OffscreenBrain] 🔍 Analyzing ${params.tool} result (intent=${params.useReasoningModel ? 'reasoning' : 'conversational'})`,
    );

    return {
      llmMode: 'tool_analysis',
      pendingAnalysisContext: analysisContext,
      pendingLlmInferPayload: {
        prompt,
        intent: params.useReasoningModel ? LlmIntent.REASONING : LlmIntent.CONVERSATIONAL,
        systemInstruction: params.useReasoningModel
          ? buildBrainReasoningSystemInstruction(params.language)
          : buildBrainPageAnalysisSystemInstruction(params.language),
        language: params.language,
        responseConstraint: BRAIN_ANALYSIS_RESPONSE_JSON_SCHEMA,
        useFreshClone: true,
        omitResponseConstraintInput: true,
      },
      llmInferEventId: (this.body?.llmInferEventId ?? 0) + 1,
    };
  }

  private buildStartReasoningPatch(
    turn: BrainTurnPayload,
    toolData: Record<string, unknown> | null,
  ): Partial<BrainBody> {
    const lang = turn.language?.trim() || this.body?.language || BRAIN_DEFAULT_LANGUAGE;
    const prompt = buildBrainReasoningPrompt({
      turn,
      requirements: turn.requirements ?? this.body?.latestRequirements,
      navigationSession: this.body?.navigationSession,
      pageMap: this.body?.pageMap,
      recentDialogs: this.body?.recentDialogs,
      toolData,
    });
    const analysisContext: BrainAnalysisContext = {
      purpose: BRAIN_REASONING_PURPOSE,
      tool: 'reasoning',
      requestId: turn.turnId,
      language: lang,
      useReasoningModel: true,
      ...(this.body?.pageMap?.title ? { pageTitle: this.body.pageMap.title } : {}),
      rawResult: toolData ?? {},
    };

    console.info(`[OffscreenBrain] 💡 Running deep real-estate reasoning (${turn.turnId})`);

    return {
      llmMode: 'reasoning',
      pendingAnalysisContext: analysisContext,
      pendingLlmInferPayload: {
        prompt,
        intent: LlmIntent.REASONING,
        systemInstruction: buildBrainReasoningSystemInstruction(lang),
        language: lang,
        responseConstraint: BRAIN_ANALYSIS_RESPONSE_JSON_SCHEMA,
        useFreshClone: true,
        omitResponseConstraintInput: true,
      },
      llmInferEventId: (this.body?.llmInferEventId ?? 0) + 1,
    };
  }

  private buildAdvanceNextWorkPatch(
    requirementsOverride?: Record<string, unknown> | null,
  ): Partial<BrainBody> {
    const remainingActions = [...(this.body?.pendingActions ?? [])];
    const activeTurn = this.body?.activeTurn;
    const turnQueue = [...(this.body?.pendingTurnQueue ?? [])];
    let patch: Partial<BrainBody>;

    if (remainingActions.length > 0 && activeTurn) {
      patch = {
        llmMode: 'idle',
        pendingAnalysisContext: null,
        ...this.buildExecuteActionPatch(remainingActions[0], remainingActions.slice(1), activeTurn),
      };
    } else if (turnQueue.length > 0) {
      const [nextTurn, ...restTurns] = turnQueue;
      patch = this.buildStartTurnPlanPatch(nextTurn, restTurns);
    } else if (
      this.body?.pendingAutoPageMap &&
      this.body?.autoSummarizeEnabled &&
      this.body?.llmSessionReady
    ) {
      patch = {
        activeTurn: null,
        activeAction: null,
        pendingActions: [],
        pendingTurnQueue: [],
        ...this.buildAutoPageSummaryPatch(
          this.body.pendingAutoPageMap,
          requirementsOverride,
          this.body.pendingAutoPageMap.screenshotDataUrl,
        ),
      };
    } else {
      patch = {
        llmMode: 'idle',
        activeTurn: null,
        activeAction: null,
        pendingActions: [],
        pendingTurnQueue: [],
        pendingAnalysisContext: null,
      };
    }

    return patch;
  }

  @onDispositionChanged<number>('llmConfigureEventId')
  private onLlmConfigureEventIdChanged(eventId?: number): void {
    if (eventId) {
      this.pulse(LlmSignalType.CONFIGURE, {
        policy: LlmRoutingPolicy.REMOTE_ONLY,
        intent: LlmIntent.TOOLING,
        language: this.body?.language ?? BRAIN_DEFAULT_LANGUAGE,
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
    const payload = this.body?.pendingLlmInferPayload;
    if (eventId && payload) {
      this.pulse(LlmSignalType.INFER, payload);
    }
  }

  @onDispositionChanged<number>('dispatcherExecuteEventId')
  private onDispatcherExecuteEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingDispatcherExecutePayload;
    if (eventId && payload) {
      this.pulse(DispatcherSignalType.EXECUTE, payload);
    }
  }

  @onDispositionChanged<number>('dispatcherCancelEventId')
  private onDispatcherCancelEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingDispatcherCancelPayload;
    if (eventId && payload) {
      this.pulse(DispatcherSignalType.CANCEL, payload);
    }
  }

  @onDispositionChanged<number>('navigationExecuteEventId')
  private onNavigationExecuteEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingNavigationExecutePayload;
    if (eventId && payload) {
      this.pulse(NavigationSignalType.EXECUTE, payload);
    }
  }

  @onDispositionChanged<number>('navigationCancelEventId')
  private onNavigationCancelEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingNavigationCancelPayload;
    if (eventId && payload) {
      this.pulse(NavigationSignalType.CANCEL, payload);
    }
  }

  @onDispositionChanged<number>('navigationSetSyncEventId')
  private onNavigationSetSyncEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingNavigationSetSyncPayload;
    if (eventId && payload) {
      this.pulse(NavigationSignalType.SET_SYNC, payload);
    }
  }

  @onDispositionChanged<number>('navigationGetSessionEventId')
  private onNavigationGetSessionEventIdChanged(eventId?: number): void {
    if (eventId) {
      this.pulse(NavigationSignalType.GET_SESSION, {});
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

export default OffscreenBrainUca;
