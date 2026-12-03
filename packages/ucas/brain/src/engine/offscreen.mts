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
  DataType as TaskContextDataType,
  SignalType as TaskContextSignalType,
} from '@nhiko/capability-task-context/constants';
import { OffscreenTaskContext } from '@nhiko/capability-task-context/engine/offscreen';
import type {
  TaskContextReady,
  TaskContextRefreshNeeded,
} from '@nhiko/capability-task-context/types';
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
} from '@nhiko/capability-task-planner/constants';
import { OffscreenTaskPlanner } from '@nhiko/capability-task-planner/engine/offscreen';
import type {
  TaskPlannerCancelled,
  TaskPlannerCompleted,
  TaskPlannerNextBatch,
} from '@nhiko/capability-task-planner/types';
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
import { findNavigationHistoryInterpretation } from '@nhiko/uca-navigation/helpers';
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
  BRAIN_DOMAIN_TOOL_EVENTS,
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
  mapBrainActionToTaskStep,
  normalizePageUrlForAutoSummary,
  parseBrainAnalysisResponse,
  parseBrainPlannedActions,
  resolveBrainFollowupToolDescriptors,
  resolveBrainToolDescriptors,
  validateBrainPageActionsAgainstPageMap,
} from '../helpers.mjs';
import {
  brainCancelPayloadSchema,
  brainCompletedResultSchema,
  brainDomainToolsCatalogSchema,
  brainFailedResultSchema,
  brainGetSessionPayloadSchema,
  brainSetSyncPayloadSchema,
  brainTurnPayloadSchema,
} from '../schema.mjs';
import type {
  BrainAnalysisContext,
  BrainBody,
  BrainDialogEntry,
  BrainTurnPayload,
} from '../types.mjs';

export class OffscreenBrainUca extends Uca<BrainBody> {
  static readonly __ID__ = BRAIN_UCA_ID;
  static readonly AIM =
    'Unified Cloud Sistema 2 UCA coordinating multi-tool planning, UserData/InteractionPage/Navigation deterministic execution, loaded page analysis, and quantitative reasoning';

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
      DispatcherSignalType.USER_DATA_COMPLETED,
      DispatcherSignalType.FAILED,
      NavigationSignalType.COMPLETED,
      NavigationSignalType.PAGE_CHANGED,
      NavigationSignalType.SESSION_UPDATED,
      NavigationSignalType.SYNC_UPDATED,
      NavigationSignalType.CANCELLED,
      NavigationSignalType.FAILED,
      TaskContextSignalType.REFRESH_NEEDED,
      TaskContextSignalType.READY,
      TaskPlannerSignalType.NEXT_BATCH,
      TaskPlannerSignalType.COMPLETED,
      TaskPlannerSignalType.CANCELLED,
      TaskInterpreterSignalType.NOOP,
      TaskInterpreterSignalType.READY,
      TaskInterpreterSignalType.INTERPRETED,
      CommunicationSignalType.CHANGED,
    ],
    inputs: [
      {
        signal: SignalType.TURN,
        type: DataType.TURN_PAYLOAD,
        schema: brainTurnPayloadSchema,
        description: 'Plan tools or execute quantitative reasoning for an Explore voice turn',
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
        description: 'Receive deterministic InteractionPage or SidePanel tool execution results',
        handler: OffscreenBrainUca.prototype.handleDispatcherCompleted,
      },
      {
        signal: DispatcherSignalType.USER_DATA_COMPLETED,
        type: DispatcherDataType.USER_DATA_COMPLETED_RESULT,
        description: 'Receive deterministic UserData tool execution results',
        handler: OffscreenBrainUca.prototype.handleUserDataCompleted,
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
        signal: TaskContextSignalType.REFRESH_NEEDED,
        type: TaskContextDataType.REFRESH_NEEDED_PAYLOAD,
        description: 'Hydrate missing or stale context slots requested by TaskContext capability',
        handler: OffscreenBrainUca.prototype.handleTaskContextRefreshNeeded,
      },
      {
        signal: TaskContextSignalType.READY,
        type: TaskContextDataType.READY_PAYLOAD,
        description: 'Proceed to turn planning once TaskContext confirms context readiness',
        handler: OffscreenBrainUca.prototype.handleTaskContextReady,
      },
      {
        signal: TaskPlannerSignalType.NEXT_BATCH,
        type: TaskPlannerDataType.NEXT_BATCH_PAYLOAD,
        description: 'Dispatch next dependency-safe batch of steps from TaskPlanner capability',
        handler: OffscreenBrainUca.prototype.handleTaskPlannerNextBatch,
      },
      {
        signal: TaskPlannerSignalType.COMPLETED,
        type: TaskPlannerDataType.COMPLETED_PAYLOAD,
        description: 'Forward completed task step results to TaskInterpreter capability',
        handler: OffscreenBrainUca.prototype.handleTaskPlannerCompleted,
      },
      {
        signal: TaskPlannerSignalType.CANCELLED,
        type: TaskPlannerDataType.CANCELLED_PAYLOAD,
        description: 'Handle task plan cancellation from TaskPlanner capability',
        handler: OffscreenBrainUca.prototype.handleTaskPlannerCancelled,
      },
      {
        signal: TaskInterpreterSignalType.NOOP,
        type: TaskInterpreterDataType.NOOP_PAYLOAD,
        description: 'Handle non-presentable task completions without extra LLM interpretation',
        handler: OffscreenBrainUca.prototype.handleTaskInterpreterNoop,
      },
      {
        signal: TaskInterpreterSignalType.READY,
        type: TaskInterpreterDataType.READY_PAYLOAD,
        description: 'Run single interpretation synthesis for aggregated readable or visual outputs',
        handler: OffscreenBrainUca.prototype.handleTaskInterpreterReady,
      },
      {
        signal: TaskInterpreterSignalType.INTERPRETED,
        type: TaskInterpreterDataType.INTERPRETED_PAYLOAD,
        description: 'Deliver parsed spoken and factual interpretation result to Assistant',
        handler: OffscreenBrainUca.prototype.handleTaskInterpreterInterpreted,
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
      {
        signal: NavigationSignalType.RECORD_INTERPRETATION,
        type: NavigationDataType.RECORD_INTERPRETATION_PAYLOAD,
        description: 'Persist grounded page interpretation and actions into NavigationSession history',
      },
      {
        signal: TaskContextSignalType.ANALYZE,
        type: TaskContextDataType.ANALYZE_PAYLOAD,
        description: 'Validate and analyze required task context slots before planning',
      },
      {
        signal: TaskContextSignalType.PROVIDE,
        type: TaskContextDataType.PROVIDE_PAYLOAD,
        description: 'Provide hydrated context slots into TaskContext capability',
      },
      {
        signal: TaskContextSignalType.RESET,
        type: 'task-context.reset.payload',
        description: 'Reset TaskContext state',
      },
      {
        signal: TaskPlannerSignalType.COMMIT,
        type: TaskPlannerDataType.COMMIT_PAYLOAD,
        description: 'Commit planned task step sequence into TaskPlanner capability',
      },
      {
        signal: TaskPlannerSignalType.RECORD_RESULT,
        type: TaskPlannerDataType.RECORD_RESULT_PAYLOAD,
        description: 'Record step execution result into TaskPlanner capability',
      },
      {
        signal: TaskPlannerSignalType.CANCEL,
        type: TaskPlannerDataType.CANCEL_PAYLOAD,
        description: 'Cancel active task execution inside TaskPlanner capability',
      },
      {
        signal: TaskInterpreterSignalType.EVALUATE,
        type: TaskInterpreterDataType.EVALUATE_PAYLOAD,
        description: 'Evaluate collected task step results inside TaskInterpreter capability',
      },
      {
        signal: TaskInterpreterSignalType.PARSE,
        type: TaskInterpreterDataType.PARSE_PAYLOAD,
        description: 'Parse structured interpretation response inside TaskInterpreter capability',
      },
      {
        signal: CommunicationSignalType.GET,
        type: CommunicationDataType.GET_PAYLOAD,
        description: 'Fetch published domain tool catalogs from Communication',
      },
    ],
  };

  public constructor(id: string = OffscreenBrainUca.__ID__) {
    super(id);
  }

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Communication, { source: `${this.id}:${Communication.__ID__}` }),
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
      toolsFetchEventId: (this.body?.toolsFetchEventId ?? 0) + 1,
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
      (this.body?.taskPhase && this.body.taskPhase !== 'idle') ||
        (this.body?.llmMode && this.body.llmMode !== 'idle') ||
        this.body?.activeDispatcherStepId ||
        this.body?.activeNavigationStepId ||
        this.body?.activeAction,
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

  private resolveTurnExecutionPatch(
    turn: BrainTurnPayload,
    updatedDialogs: BrainDialogEntry[],
  ): Partial<BrainBody> {
    const canSupersedeBackgroundLlm = Boolean(
      !this.body?.activeDispatcherStepId &&
        !this.body?.activeNavigationStepId &&
        !this.body?.activeAction &&
        (this.body?.llmMode === 'reasoning' || this.body?.llmMode === 'page_summary'),
    );
    if (canSupersedeBackgroundLlm) {
      console.info(
        `[OffscreenBrain] ⏭️ Superseding stale ${this.body?.llmMode} for new user turn (${turn.turnId})`,
      );
    }
    return this.isBusy() && !canSupersedeBackgroundLlm
      ? { pendingTurnQueue: this.enqueuePendingTurn(turn) }
      : {
          ...(canSupersedeBackgroundLlm
            ? { llmCancelEventId: (this.body?.llmCancelEventId ?? 0) + 1 }
            : {}),
          ...this.buildStartContextAnalyzePatch(
            turn,
            [...(this.body?.pendingTurnQueue ?? [])],
            updatedDialogs,
          ),
        };
  }

  private handleTurn(signal: Signal): void {
    const parsed = brainTurnPayloadSchema.safeParse(signal?.value);
    if (parsed.success) {
      const turn = parsed.data;
      const updatedDialogs = this.mergeRecentDialogs(turn);
      const memoryPatch = this.buildTurnMemoryPatch(turn, updatedDialogs);
      const executionPatch = this.resolveTurnExecutionPatch(turn, updatedDialogs);

      this.updateDisposition({
        ...memoryPatch,
        ...executionPatch,
      });
    }
  }

  private buildStartContextAnalyzePatch(
    turn: BrainTurnPayload,
    remainingQueue: BrainTurnPayload[],
    dialogsOverride?: BrainDialogEntry[],
  ): Partial<BrainBody> {
    const hasNavigated = Boolean(turn.activePageTitle?.trim() || this.body?.exploreNavigated);
    const now = Date.now();
    return {
      llmMode: 'idle',
      taskPhase: 'hydrating_context',
      pendingTaskGoal: turn.userMessage,
      lastSaveRequirementsTurnId: null,
      cancelledTurnPersistenceOnly: false,
      turnPlanFollowupDone: false,
      activeTurn: turn,
      pendingTurnQueue: remainingQueue,
      ...(dialogsOverride ? { recentDialogs: dialogsOverride } : {}),
      activeAction: null,
      activeDispatcherStepId: null,
      activeNavigationStepId: null,
      pendingAnalysisContext: null,
      pendingTaskContextAnalyzePayload: {
        taskId: turn.turnId,
        goal: turn.userMessage,
        slots: [
          {
            key: 'navigationSession',
            value: this.body?.navigationSession ?? null,
            updatedAt: now,
            required: hasNavigated && !this.body?.navigationSession,
          },
          {
            key: 'pageMap',
            value: this.body?.pageMap ?? null,
            updatedAt: this.body?.pageMap?.timestamp ?? now,
            required: false,
          },
          {
            key: 'requirements',
            value: turn.requirements ?? this.body?.latestRequirements ?? null,
            updatedAt: now,
            required: false,
          },
        ],
      },
      taskContextAnalyzeEventId: (this.body?.taskContextAnalyzeEventId ?? 0) + 1,
    };
  }

  private buildPreservePersistenceCancelPatch(reason: string): Partial<BrainBody> {
    const keepTurnPlan = this.body?.llmMode === 'turn_plan';
    return {
      cancelledTurnPersistenceOnly: keepTurnPlan,
      pendingTurnQueue: [],
      pendingDispatcherCancelPayload: { reason, preservePersistence: true },
      dispatcherCancelEventId: (this.body?.dispatcherCancelEventId ?? 0) + 1,
      pendingTaskPlannerCancelPayload: {
        taskId: this.body?.activeTurn?.turnId,
        reason,
        keepPersistent: true,
      },
      taskPlannerCancelEventId: (this.body?.taskPlannerCancelEventId ?? 0) + 1,
    };
  }

  private buildFullCancelPatch(
    reason: string,
    preservePersistence: boolean,
    isPipClosed: boolean,
  ): Partial<BrainBody> {
    return {
      llmMode: 'idle',
      taskPhase: 'idle',
      pendingTaskGoal: null,
      lastSaveRequirementsTurnId: null,
      cancelledTurnPersistenceOnly: false,
      activeTurn: null,
      pendingTurnQueue: [],
      activeAction: null,
      activeDispatcherStepId: null,
      activeNavigationStepId: null,
      pendingAnalysisContext: null,
      pendingLlmInferPayload: null,
      ...(isPipClosed
        ? {
            autoSummarizeEnabled: false,
            exploreNavigated: false,
            latestPageScreenshotDataUrl: null,
            pendingAutoPageMap: null,
            lastAutoSummarizedPageKey: null,
            recentAutoSummarizedPageKeys: [],
            lastAssistantSpeech: null,
            lastUserMessage: null,
          }
        : {}),
      taskContextResetEventId: (this.body?.taskContextResetEventId ?? 0) + 1,
      llmCancelEventId: (this.body?.llmCancelEventId ?? 0) + 1,
      pendingTaskPlannerCancelPayload: {
        taskId: this.body?.activeTurn?.turnId,
        reason,
        keepPersistent: false,
      },
      taskPlannerCancelEventId: (this.body?.taskPlannerCancelEventId ?? 0) + 1,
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

    this.updateDisposition(
      keepTurnPlan || keepActiveAction
        ? this.buildPreservePersistenceCancelPatch(reason)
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

  private resolveEmptyPlanPatch(
    activeTurn: BrainTurnPayload,
    persistenceOnly: boolean,
    isFollowup: boolean,
  ): Partial<BrainBody> {
    let patch: Partial<BrainBody>;
    if (persistenceOnly || isFollowup) {
      patch = {
        cancelledTurnPersistenceOnly: false,
        ...this.buildAdvanceNextWorkPatch(),
      };
    } else if (activeTurn.reasoning) {
      patch = {
        cancelledTurnPersistenceOnly: false,
        ...this.buildStartReasoningPatch(activeTurn, null),
      };
    } else {
      patch = {
        cancelledTurnPersistenceOnly: false,
        ...this.buildNoActionTurnCompletedPatch(activeTurn),
      };
    }
    return patch;
  }

  private buildCompletedFlags(tool: string): {
    isReadAnalysis: boolean;
    isNavigationAction: boolean;
  } {
    const isReadAnalysis = isBrainReadAnalysisTool(tool, this.body?.domainTools);
    const isNavigationAction =
      isBrainNavigationTool(tool, this.body?.domainTools) && !isReadAnalysis;
    return { isReadAnalysis, isNavigationAction };
  }

  private buildCommitPlannedStepsPatch(
    plannedActions: Array<{ tool: string; args: Record<string, unknown> }>,
    activeTurn: BrainTurnPayload,
  ): Partial<BrainBody> {
    const steps = plannedActions.map((action, index) =>
      mapBrainActionToTaskStep(
        action,
        index,
        activeTurn.turnId,
        this.body?.domainTools,
        index > 0 ? plannedActions[index - 1].tool : undefined,
      ),
    );
    return {
      llmMode: 'idle',
      taskPhase: 'executing',
      pendingTaskGoal: activeTurn.userMessage,
      cancelledTurnPersistenceOnly: false,
      pendingLlmInferPayload: null,
      pendingTaskPlannerCommitPayload: {
        taskId: activeTurn.turnId,
        goal: activeTurn.userMessage,
        steps,
      },
      taskPlannerCommitEventId: (this.body?.taskPlannerCommitEventId ?? 0) + 1,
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
      ? resolveBrainFollowupToolDescriptors(this.body?.domainTools, usePortalFollowup)
      : resolveBrainToolDescriptors(this.body?.domainTools, hasActivePage, hasTrackedTab, isSerp);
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

    return plannedActions.length > 0
      ? this.buildCommitPlannedStepsPatch(plannedActions, activeTurn)
      : this.resolveEmptyPlanPatch(activeTurn, persistenceOnly, isFollowup);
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

    const validatedActions =
      ctx.purpose === BRAIN_PAGE_LOAD_SUMMARY_PURPOSE && this.body?.pageMap?.url
        ? validateBrainPageActionsAgainstPageMap(parsed.actions, this.body.pageMap)
        : [];

    return {
      pendingLlmInferPayload: null,
      ...this.buildAdvanceNextWorkPatch(),
      recentDialogs: updatedDialogs,
      ...(parsed.spoken ? { lastAssistantSpeech: parsed.spoken } : {}),
      ...(ctx.purpose === BRAIN_PAGE_LOAD_SUMMARY_PURPOSE && this.body?.pageMap?.url
        ? {
            pendingNavigationRecordInterpretationPayload: {
              url: this.body.pageMap.url,
              facts: parsed.facts,
              actions: validatedActions,
              updatedAt: Date.now(),
            },
            navigationRecordInterpretationEventId:
              (this.body?.navigationRecordInterpretationEventId ?? 0) + 1,
          }
        : {}),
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
        ...this.buildCompletedFlags(ctx.tool),
        timestamp: Date.now(),
      },
      completedEventId: (this.body?.completedEventId ?? 0) + 1,
    };
  }

  private resolveAnalysisLlmResponsePatch(
    mode: BrainBody['llmMode'],
    rawText: string,
  ): Partial<BrainBody> | null {
    const isTaskInterpreting = Boolean(
      mode === 'tool_analysis' && this.body?.taskPhase === 'interpreting' && this.body?.activeTurn,
    );
    const isDirectAnalysis = Boolean(
      (mode === 'page_summary' || mode === 'tool_analysis' || mode === 'reasoning') &&
        this.body?.pendingAnalysisContext,
    );
    let patch: Partial<BrainBody> | null = null;

    if (isTaskInterpreting && this.body?.activeTurn) {
      patch = {
        pendingLlmInferPayload: null,
        pendingTaskInterpreterParsePayload: {
          taskId: this.body.activeTurn.turnId,
          rawOutput: rawText,
        },
        taskInterpreterParseEventId: (this.body.taskInterpreterParseEventId ?? 0) + 1,
      };
    } else if (isDirectAnalysis && this.body?.pendingAnalysisContext) {
      patch = this.buildAnalysisLlmResponsePatch(rawText, this.body.pendingAnalysisContext);
    }

    return patch;
  }

  private handleLlmResponse(signal: Signal): void {
    const mode = this.body?.llmMode ?? 'idle';
    const rawText = (signal?.value as { text?: string } | undefined)?.text ?? '';
    const isPlanning = mode === 'turn_plan' || mode === 'turn_plan_followup';
    const patch =
      isPlanning && this.body?.activeTurn
        ? this.buildPlannedLlmResponsePatch(mode, rawText, this.body.activeTurn)
        : this.resolveAnalysisLlmResponsePatch(mode, rawText);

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
        ...this.buildCompletedFlags(ctx.tool),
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

  private resolveTurnOrInterpreterErrorPatch(
    mode: BrainBody['llmMode'],
    err?: { operation?: string; message?: string },
  ): Partial<BrainBody> | null {
    let patch: Partial<BrainBody> | null = null;

    if (this.body?.taskPhase === 'interpreting' || mode === 'turn_plan_followup') {
      patch = this.buildAdvanceNextWorkPatch();
    } else if (mode === 'turn_plan' && this.body?.activeTurn) {
      patch = this.buildTurnPlanErrorPatch(this.body.activeTurn, err);
    }

    return patch;
  }

  private handleLlmError(signal: Signal): void {
    const mode = this.body?.llmMode ?? 'idle';
    const err = signal?.value as { operation?: string; message?: string } | undefined;
    const isDirectAnalysis = Boolean(
      (mode === 'page_summary' || mode === 'tool_analysis' || mode === 'reasoning') &&
        this.body?.pendingAnalysisContext,
    );
    const patch =
      isDirectAnalysis && this.body?.pendingAnalysisContext
        ? this.buildAnalysisErrorFallbackPatch(this.body.pendingAnalysisContext)
        : this.resolveTurnOrInterpreterErrorPatch(mode, err);

    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private resolveMergedRequirementValue(
    key: string,
    value: unknown,
    base: Record<string, unknown>,
    replace: unknown,
  ): unknown {
    return Array.isArray(value) && !replace && Array.isArray(base[key])
      ? Array.from(new Set([...(base[key] as unknown[]), ...value]))
      : value;
  }

  private mergeDefinedRequirementArgs(
    args: Record<string, unknown>,
  ): Record<string, unknown> | undefined {
    const { replace, ...definedArgs } = args;
    const base = this.body?.latestRequirements ?? {};
    const next: Record<string, unknown> = { ...base };
    for (const [key, value] of Object.entries(definedArgs)) {
      if (value !== undefined && value !== null) {
        next[key] = this.resolveMergedRequirementValue(key, value, base, replace);
      }
    }
    return Object.keys(next).length > 0 ? next : undefined;
  }

  private extractRequirementsFromResult(
    completed: DispatcherCompletedResult,
    isSkipped: boolean,
  ): Record<string, unknown> | undefined {
    const result = completed.result;
    const resultData = result?.data as { requirements?: Record<string, unknown> } | undefined;
    const candidate =
      resultData?.requirements ?? (result?.requirements as Record<string, unknown> | undefined);
    const hasCandidate = Boolean(
      candidate &&
        typeof candidate === 'object' &&
        !Array.isArray(candidate) &&
        Object.keys(candidate).length > 0,
    );
    const hasSaveArgs = Boolean(
      completed.tool === 'save_requirements' &&
        !isSkipped &&
        completed.args &&
        typeof completed.args === 'object' &&
        !Array.isArray(completed.args) &&
        Object.keys(completed.args).length > 0,
    );

    return hasCandidate
      ? candidate
      : hasSaveArgs
        ? this.mergeDefinedRequirementArgs(completed.args)
        : undefined;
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
        ...this.buildCompletedFlags(completed.tool),
        timestamp: completed.timestamp,
      },
      completedEventId: (this.body?.completedEventId ?? 0) + 1,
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

  private buildTaskStepRecordResultPatch(params: {
    completed: DispatcherCompletedResult;
    activeTurn: BrainTurnPayload;
    activeStepId: string;
    isSkipped: boolean;
    hasPresentableOutput: boolean;
    shortCircuit: boolean;
    data: Record<string, unknown>;
  }): Partial<BrainBody> {
    return {
      activeAction: null,
      activeDispatcherStepId: null,
      pendingTaskPlannerRecordResultPayload: {
        taskId: params.activeTurn.turnId,
        stepId: params.activeStepId,
        action: params.completed.tool,
        ok: !params.isSkipped,
        summary: params.completed.summary,
        data: params.data,
        hasPresentableOutput: params.hasPresentableOutput,
        shortCircuit: params.shortCircuit,
      },
      taskPlannerRecordResultEventId: (this.body?.taskPlannerRecordResultEventId ?? 0) + 1,
    };
  }

  private buildFallbackDispatcherCompletedPatch(
    completed: DispatcherCompletedResult,
    requirementsOverride?: Record<string, unknown> | null,
  ): Partial<BrainBody> {
    return {
      ...this.buildAdvanceNextWorkPatch(requirementsOverride ?? null),
      ...this.buildDispatcherCompletedResultPatch(completed, BRAIN_EVALUATE_TURN_PURPOSE),
    };
  }

  private buildUserDataCompletedPatch(completed: DispatcherCompletedResult): Partial<BrainBody> {
    const isSkipped = Boolean(completed.result?.skipped);
    const activeTurn = this.body?.activeTurn;
    const activeStepId = this.body?.activeDispatcherStepId;
    const updatedRequirements = this.extractRequirementsFromResult(completed, isSkipped);
    const effectiveRequirements = updatedRequirements ?? this.body?.latestRequirements ?? null;
    const shouldEmitImmediateSave = Boolean(
      !isSkipped && completed.tool.startsWith('save_') && activeStepId && activeTurn,
    );
    const resultData: Record<string, unknown> = {
      ...(completed.result ?? {}),
      ...(completed.tool === 'save_requirements' && updatedRequirements
        ? { updatedRequirements }
        : {}),
    };
    const corePatch =
      activeStepId && activeTurn
        ? this.buildTaskStepRecordResultPatch({
            completed,
            activeTurn,
            activeStepId,
            isSkipped,
            hasPresentableOutput:
              !isSkipped && isBrainReadAnalysisTool(completed.tool, this.body?.domainTools),
            shortCircuit: false,
            data: resultData,
          })
        : this.buildFallbackDispatcherCompletedPatch(completed, effectiveRequirements);

    return {
      ...(updatedRequirements ? { latestRequirements: updatedRequirements } : {}),
      ...(completed.tool === 'save_requirements' && !isSkipped && activeStepId && activeTurn
        ? { lastSaveRequirementsTurnId: activeTurn.turnId }
        : {}),
      ...(shouldEmitImmediateSave
        ? this.buildDispatcherCompletedResultPatch(completed, completed.tool)
        : {}),
      ...corePatch,
    };
  }

  private buildDispatcherCompletedPatch(completed: DispatcherCompletedResult): Partial<BrainBody> {
    const isSkipped = Boolean(completed.result?.skipped);
    const activeTurn = this.body?.activeTurn;
    const activeStepId = this.body?.activeDispatcherStepId;
    const revealedText =
      typeof completed.result?.revealedText === 'string'
        ? completed.result.revealedText.trim()
        : '';
    const triggersNavigation = Boolean(completed.result?.triggersNavigation);
    const hasPresentableOutput =
      !isSkipped &&
      (isBrainReadAnalysisTool(completed.tool, this.body?.domainTools) || revealedText.length > 0);
    const corePatch =
      activeStepId && activeTurn
        ? this.buildTaskStepRecordResultPatch({
            completed,
            activeTurn,
            activeStepId,
            isSkipped,
            hasPresentableOutput,
            shortCircuit: triggersNavigation,
            data: { ...(completed.result ?? {}) },
          })
        : this.buildFallbackDispatcherCompletedPatch(completed, this.body?.latestRequirements);

    return {
      ...this.buildPageClickTrackingPatch(completed, isSkipped),
      ...this.buildPageReadDedupPatch(completed.tool),
      ...corePatch,
    };
  }

  private handleUserDataCompleted(signal: Signal): void {
    const completed = signal?.value as DispatcherCompletedResult | undefined;
    if (completed) {
      this.updateDisposition(this.buildUserDataCompletedPatch(completed));
    }
  }

  private handleDispatcherCompleted(signal: Signal): void {
    const completed = signal?.value as DispatcherCompletedResult | undefined;
    if (completed) {
      this.updateDisposition(this.buildDispatcherCompletedPatch(completed));
    }
  }

  private buildTaskPlannerStepFailedPatch(
    stepField: 'activeDispatcherStepId' | 'activeNavigationStepId',
    activeTurn: BrainTurnPayload,
    stepId: string,
    action: string,
    message: string,
  ): Partial<BrainBody> {
    return {
      activeAction: null,
      [stepField]: null,
      pendingTaskPlannerRecordResultPayload: {
        taskId: activeTurn.turnId,
        stepId,
        action,
        ok: false,
        summary: message,
      },
      taskPlannerRecordResultEventId: (this.body?.taskPlannerRecordResultEventId ?? 0) + 1,
    };
  }

  private resolveDispatcherFailedPatch(failed: DispatcherFailedResult): Partial<BrainBody> {
    const activeTurn = this.body?.activeTurn;
    const activeStepId = this.body?.activeDispatcherStepId;
    return activeStepId && activeTurn
      ? this.buildTaskPlannerStepFailedPatch(
          'activeDispatcherStepId',
          activeTurn,
          activeStepId,
          failed.tool ?? 'dispatcher',
          failed.message,
        )
      : {
          ...this.buildAdvanceNextWorkPatch(),
          pendingFailedResult: {
            requestId: failed.requestId,
            purpose: failed.purpose,
            tool: failed.tool,
            operation: failed.operation,
            message: failed.message,
            timestamp: failed.timestamp,
          },
          failedEventId: (this.body?.failedEventId ?? 0) + 1,
        };
  }

  private handleDispatcherFailed(signal: Signal): void {
    const failed = signal?.value as DispatcherFailedResult | undefined;
    if (failed) {
      this.updateDisposition(this.resolveDispatcherFailedPatch(failed));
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
        ...this.buildCompletedFlags(completed.tool),
        timestamp: completed.timestamp,
      },
      completedEventId: (this.body?.completedEventId ?? 0) + 1,
    };
  }

  private buildTaskPlannerNavigationCompletedPatch(
    completed: NavigationCompletedResult,
    activeTurn: BrainTurnPayload,
    activeStepId: string,
    isSkipped: boolean,
    isDuplicateSearch: boolean,
    capturedImageDataUrl: string,
  ): Partial<BrainBody> {
    const isUrlChangingNav =
      !isSkipped &&
      (completed.tool === 'search' ||
        completed.tool === 'open_tab' ||
        completed.tool === 'back' ||
        completed.tool === 'forward' ||
        completed.tool === 'reload' ||
        (completed.tool === 'navigate' && !completed.data?.sameUrl));
    const hasPresentableOutput =
      !isSkipped &&
      (Boolean(capturedImageDataUrl) ||
        isBrainReadAnalysisTool(completed.tool, this.body?.domainTools));
    return {
      navigationSession: completed.session,
      activeAction: null,
      activeNavigationStepId: null,
      pendingTaskPlannerRecordResultPayload: {
        taskId: activeTurn.turnId,
        stepId: activeStepId,
        action: completed.tool,
        ok: !isSkipped,
        summary: completed.summary,
        data: {
          ...(completed.data ?? {}),
          ...(isDuplicateSearch ? { duplicateSearch: true } : {}),
        },
        ...(capturedImageDataUrl ? { mediaDataUrl: capturedImageDataUrl } : {}),
        hasPresentableOutput,
        shortCircuit: isUrlChangingNav || isDuplicateSearch,
      },
      taskPlannerRecordResultEventId: (this.body?.taskPlannerRecordResultEventId ?? 0) + 1,
    };
  }

  private handleNavigationCompleted(signal: Signal): void {
    const completed = signal?.value as NavigationCompletedResult | undefined;
    if (completed) {
      const activeTurn = this.body?.activeTurn;
      const activeStepId = this.body?.activeNavigationStepId;
      const isSkipped = Boolean(completed.data?.skipped);
      const isDuplicateSearch = Boolean(completed.data?.duplicateSearch);
      const capturedImageDataUrl =
        !isSkipped && typeof completed.data?.imageDataUrl === 'string'
          ? completed.data.imageDataUrl.trim()
          : '';
      const patch =
        activeStepId && activeTurn
          ? this.buildTaskPlannerNavigationCompletedPatch(
              completed,
              activeTurn,
              activeStepId,
              isSkipped,
              isDuplicateSearch,
              capturedImageDataUrl,
            )
          : this.buildNavigationCompletedResultPatch(completed, isSkipped);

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

  private buildTaskPlannerNavPageChangedPatch(
    activeTurn: BrainTurnPayload,
  ): Partial<BrainBody> {
    return {
      ...this.buildAdvanceNextWorkPatch(),
      pendingTaskPlannerCancelPayload: {
        taskId: activeTurn.turnId,
        reason: 'navigation-page-changed',
        keepPersistent: false,
      },
      taskPlannerCancelEventId: (this.body?.taskPlannerCancelEventId ?? 0) + 1,
    };
  }

  private resolveNavigationPageChangedContinuationPatch(
    relayed: NavigationPageChangedResult,
  ): Partial<BrainBody> {
    const activeTurn = this.body?.activeTurn;
    const activeStepId = this.body?.activeNavigationStepId;
    const isTaskPlannerNav = Boolean(relayed.source === 'assisted' && activeStepId && activeTurn);

    return isTaskPlannerNav && activeTurn ? this.buildTaskPlannerNavPageChangedPatch(activeTurn) : {};
  }

  private buildAssistedAutoSummaryResetPatch(
    relayed: NavigationPageChangedResult,
  ): Partial<BrainBody> {
    let patch: Partial<BrainBody> = {};
    if (relayed.source === 'assisted' && relayed.url) {
      const canonicalUrl = normalizePageUrlForAutoSummary(relayed.url);
      const nextRecentKeys = (this.body?.recentAutoSummarizedPageKeys ?? []).filter(
        (key) => !key.startsWith(`${canonicalUrl}|`),
      );
      const shouldClearLast = Boolean(
        this.body?.lastAutoSummarizedPageKey?.includes(`|${canonicalUrl}|`),
      );
      patch = {
        recentAutoSummarizedPageKeys: nextRecentKeys,
        ...(shouldClearLast ? { lastAutoSummarizedPageKey: null } : {}),
      };
    }
    return patch;
  }

  private handleNavigationPageChanged(signal: Signal): void {
    const event = signal?.value as NavigationPageChangedResult | undefined;
    if (event) {
      const { relayed, consumedPageClick } = this.resolveRelayedPageChangedEvent(event);
      const continuationPatch = this.resolveNavigationPageChangedContinuationPatch(relayed);

      this.updateDisposition({
        ...continuationPatch,
        ...this.buildAssistedAutoSummaryResetPatch(relayed),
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
      const isHydrating = Boolean(
        this.body?.taskPhase === 'hydrating_context' && this.body?.activeTurn,
      );
      this.updateDisposition({
        navigationSession: updated.session,
        pendingSessionUpdatedResult: updated,
        sessionUpdatedEventId: (this.body?.sessionUpdatedEventId ?? 0) + 1,
        ...(isHydrating && this.body?.activeTurn
          ? {
              pendingTaskContextProvidePayload: {
                taskId: this.body.activeTurn.turnId,
                slots: [
                  {
                    key: 'navigationSession',
                    value: updated.session,
                    updatedAt: Date.now(),
                    required: true,
                  },
                ],
              },
              taskContextProvideEventId: (this.body?.taskContextProvideEventId ?? 0) + 1,
            }
          : {}),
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
        this.body?.activeAction &&
          isBrainNavigationTool(this.body.activeAction.tool, this.body?.domainTools),
      );
      this.updateDisposition({
        navigationSession: cancelled.session,
        ...(wasNavActive ? { activeAction: null, activeNavigationStepId: null } : {}),
        pendingCancelledResult: cancelled,
        cancelledEventId: (this.body?.cancelledEventId ?? 0) + 1,
      });
    }
  }

  private resolveNavigationFailedPatch(failed: NavigationFailedResult): Partial<BrainBody> {
    const activeTurn = this.body?.activeTurn;
    const activeStepId = this.body?.activeNavigationStepId;
    return activeStepId && activeTurn
      ? {
          navigationSession: failed.session,
          ...this.buildTaskPlannerStepFailedPatch(
            'activeNavigationStepId',
            activeTurn,
            activeStepId,
            failed.tool ?? 'navigation',
            failed.message,
          ),
        }
      : {
          ...this.buildAdvanceNextWorkPatch(),
          navigationSession: failed.session,
          pendingFailedResult: {
            requestId: failed.requestId,
            tool: failed.tool,
            operation: failed.operation,
            message: failed.message,
            timestamp: failed.timestamp,
          },
          failedEventId: (this.body?.failedEventId ?? 0) + 1,
        };
  }

  private handleNavigationFailed(signal: Signal): void {
    const failed = signal?.value as NavigationFailedResult | undefined;
    if (failed) {
      this.updateDisposition(this.resolveNavigationFailedPatch(failed));
    }
  }

  private onDomainToolsCatalog(signal: Signal): void {
    const envelope = signal?.value as { event?: string; value?: unknown } | undefined;
    const isToolCatalogEvent = Boolean(
      envelope?.event && (BRAIN_DOMAIN_TOOL_EVENTS as readonly string[]).includes(envelope.event),
    );
    const parsed = isToolCatalogEvent
      ? brainDomainToolsCatalogSchema.safeParse(envelope?.value)
      : null;

    if (parsed?.success) {
      this.updateDisposition({
        domainTools: {
          ...(this.body?.domainTools ?? {}),
          [parsed.data.domain]: parsed.data.tools,
        },
      });
    }
  }

  private handleCommunicationChanged(signal: Signal): void {
    this.onAssistantListen(signal);
    this.onUserDataSnapshot(signal);
    this.onInteractionPageMap(signal);
    this.onDomainToolsCatalog(signal);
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

  private resolveInteractionPageMapPatch(rawMap: PageMap): Partial<BrainBody> {
    const { screenshotDataUrl, ...cleanMap } = rawMap;
    const urlChanged = cleanMap.url !== this.body?.pageMap?.url;
    const nextScreenshotDataUrl =
      screenshotDataUrl ?? (urlChanged ? null : (this.body?.latestPageScreenshotDataUrl ?? null));
    const baseMapPatch: Partial<BrainBody> = {
      pageMap: cleanMap,
      latestPageScreenshotDataUrl: nextScreenshotDataUrl,
    };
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
    let patch: Partial<BrainBody>;

    if (!isExploreEnabled || !isNewPage) {
      patch = baseMapPatch;
    } else if (busy || !isLlmReady) {
      patch = {
        ...baseMapPatch,
        pendingAutoPageMap: rawMap,
      };
    } else {
      patch = {
        ...baseMapPatch,
        ...this.buildAutoPageSummaryPatch(cleanMap, undefined, screenshotDataUrl),
      };
    }

    return patch;
  }

  @onStorageChanged(BRAIN_STORAGE_EVENTS.INTERACTION_PAGE_MAP)
  private onInteractionPageMap(signal: Signal): void {
    const parsed = pageMapSchema.safeParse(signal?.value);
    if (parsed.success) {
      this.updateDisposition(this.resolveInteractionPageMapPatch(parsed.data));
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
    const tools = resolveBrainToolDescriptors(
      this.body?.domainTools,
      hasActivePage,
      hasTrackedTab,
      isSerp,
    );
    const systemInstruction = buildBrainSystemInstruction(tools, hasActivePage);
    const liveScreenshot = hasActivePage ? this.body?.latestPageScreenshotDataUrl : null;
    const pageInterpretation =
      hasActivePage && this.body?.pageMap?.url
        ? findNavigationHistoryInterpretation(this.body?.navigationSession, this.body.pageMap.url)
        : null;
    const prompt = buildBrainTurnPrompt({
      turn,
      requirements: turn.requirements ?? this.body?.latestRequirements,
      navigationSession: this.body?.navigationSession,
      pageMap: hasActivePage ? this.body?.pageMap : null,
      pageInterpretation,
      recentDialogs: dialogsOverride ?? this.body?.recentDialogs,
      hasNavigated: this.hasExploreNavigated(turn),
    });

    console.info(
      `[OffscreenBrain] 📥 turn_plan (${JSON.stringify({
        turnId: turn.turnId,
        reasoning: Boolean(turn.reasoning),
        hasActivePage,
        hasTrackedTab,
        hasScreenshot: Boolean(liveScreenshot),
        toolsCount: tools.length,
        queuedRemaining: remainingQueue.length,
      })})\n[OffscreenBrain] 📝 prompt:\n${prompt}`,
    );

    return {
      llmMode: 'turn_plan',
      taskPhase: 'planning',
      cancelledTurnPersistenceOnly: false,
      turnPlanFollowupDone: false,
      activeTurn: turn,
      pendingTurnQueue: remainingQueue,
      activeAction: null,
      activeDispatcherStepId: null,
      activeNavigationStepId: null,
      pendingAnalysisContext: null,
      pendingLlmInferPayload: {
        prompt,
        intent: LlmIntent.TOOLING,
        systemInstruction,
        language: lang,
        tools,
        useFreshClone: true,
        omitResponseConstraintInput: true,
        ...(liveScreenshot ? { imageDataUrl: liveScreenshot } : {}),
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
    const hasFollowupPageMap = Boolean(usePortalFollowup && this.body?.pageMap);
    const liveScreenshot = hasFollowupPageMap ? this.body?.latestPageScreenshotDataUrl : null;
    const pageInterpretation =
      hasFollowupPageMap && this.body?.pageMap?.url
        ? findNavigationHistoryInterpretation(this.body?.navigationSession, this.body.pageMap.url)
        : null;
    const tools = resolveBrainFollowupToolDescriptors(this.body?.domainTools, usePortalFollowup);
    const systemInstruction = buildBrainFollowupSystemInstruction(tools, usePortalFollowup);
    const prompt = buildBrainTurnPrompt({
      turn,
      requirements: requirements ?? turn.requirements ?? this.body?.latestRequirements,
      navigationSession: this.body?.navigationSession,
      pageMap: hasFollowupPageMap ? this.body?.pageMap : null,
      pageInterpretation,
      recentDialogs: this.body?.recentDialogs,
      hasNavigated: this.hasExploreNavigated(turn),
    });

    console.info(
      `[OffscreenBrain] 🔁 turn_plan_followup (${JSON.stringify({
        turnId: turn.turnId,
        portalFilter: usePortalFollowup,
        hasScreenshot: Boolean(liveScreenshot),
        toolsCount: tools.length,
      })})\n[OffscreenBrain] 📝 prompt:\n${prompt}`,
    );

    return {
      llmMode: 'turn_plan_followup',
      taskPhase: 'planning',
      cancelledTurnPersistenceOnly: false,
      turnPlanFollowupDone: true,
      activeTurn: turn,
      activeAction: null,
      activeDispatcherStepId: null,
      activeNavigationStepId: null,
      pendingAnalysisContext: null,
      pendingLlmInferPayload: {
        prompt,
        intent: LlmIntent.TOOLING,
        systemInstruction,
        language: lang,
        tools,
        useFreshClone: true,
        omitResponseConstraintInput: true,
        ...(liveScreenshot ? { imageDataUrl: liveScreenshot } : {}),
      },
      llmInferEventId: (this.body?.llmInferEventId ?? 0) + 1,
    };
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
    combinedSummary?: string;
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
      combinedSummary: params.combinedSummary,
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
        ...(params.combinedSummary ? { summary: params.combinedSummary } : {}),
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

    console.info(`[OffscreenBrain] 💡 Running deep quantitative reasoning (${turn.turnId})`);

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

  private buildIdleResetPatch(): Partial<BrainBody> {
    return {
      llmMode: 'idle',
      taskPhase: 'idle',
      pendingTaskGoal: null,
      lastSaveRequirementsTurnId: null,
      activeTurn: null,
      activeAction: null,
      activeDispatcherStepId: null,
      activeNavigationStepId: null,
      pendingTurnQueue: [],
      pendingAnalysisContext: null,
    };
  }

  private resolveIdleOrAutoSummaryPatch(
    requirementsOverride?: Record<string, unknown> | null,
  ): Partial<BrainBody> {
    const pendingMap = this.body?.pendingAutoPageMap;
    const canAutoSummarize = Boolean(
      pendingMap && this.body?.autoSummarizeEnabled && this.body?.llmSessionReady,
    );
    return canAutoSummarize && pendingMap
      ? {
          ...this.buildIdleResetPatch(),
          ...this.buildAutoPageSummaryPatch(
            pendingMap,
            requirementsOverride,
            pendingMap.screenshotDataUrl,
          ),
        }
      : this.buildIdleResetPatch();
  }

  private buildAdvanceNextWorkPatch(
    requirementsOverride?: Record<string, unknown> | null,
  ): Partial<BrainBody> {
    const turnQueue = [...(this.body?.pendingTurnQueue ?? [])];
    return turnQueue.length > 0
      ? this.buildStartContextAnalyzePatch(turnQueue[0], turnQueue.slice(1))
      : this.resolveIdleOrAutoSummaryPatch(requirementsOverride);
  }

  private buildNavigationSessionRefreshPatch(): Partial<BrainBody> {
    return {
      navigationGetSessionEventId: (this.body?.navigationGetSessionEventId ?? 0) + 1,
    };
  }

  private buildFallbackContextProvidePatch(payload: TaskContextRefreshNeeded): Partial<BrainBody> {
    return {
      pendingTaskContextProvidePayload: {
        taskId: payload.taskId,
        slots: [
          {
            key: 'navigationSession',
            value: this.body?.navigationSession ?? null,
            updatedAt: Date.now(),
            required: false,
          },
        ],
      },
      taskContextProvideEventId: (this.body?.taskContextProvideEventId ?? 0) + 1,
    };
  }

  private resolveTaskContextRefreshPatch(payload: TaskContextRefreshNeeded): Partial<BrainBody> {
    return payload.missingKeys.includes('navigationSession')
      ? this.buildNavigationSessionRefreshPatch()
      : this.buildFallbackContextProvidePatch(payload);
  }

  private handleTaskContextRefreshNeeded(signal: Signal): void {
    const payload = signal?.value as TaskContextRefreshNeeded | undefined;
    const activeTurn = this.body?.activeTurn;
    if (payload && activeTurn && activeTurn.turnId === payload.taskId) {
      this.updateDisposition(this.resolveTaskContextRefreshPatch(payload));
    }
  }

  private handleTaskContextReady(signal: Signal): void {
    const payload = signal?.value as TaskContextReady | undefined;
    const activeTurn = this.body?.activeTurn;
    if (
      payload &&
      activeTurn &&
      activeTurn.turnId === payload.taskId &&
      this.body?.taskPhase === 'hydrating_context'
    ) {
      this.updateDisposition(
        this.buildStartTurnPlanPatch(activeTurn, [...(this.body?.pendingTurnQueue ?? [])]),
      );
    }
  }

  private resolveDispatcherStepArgs(step: TaskPlannerNextBatch['steps'][number]): Record<string, unknown> {
    const activePageTabId = this.body?.pageMap?.tabId;
    const shouldBindPageTabId = Boolean(
      step.action.startsWith('page_') &&
        step.args.tabId === undefined &&
        typeof activePageTabId === 'number' &&
        activePageTabId > 0,
    );
    return shouldBindPageTabId ? { ...step.args, tabId: activePageTabId } : step.args;
  }

  private handleTaskPlannerNextBatch(signal: Signal): void {
    const payload = signal?.value as TaskPlannerNextBatch | undefined;
    const activeTurn = this.body?.activeTurn;
    if (payload && activeTurn && activeTurn.turnId === payload.taskId && payload.steps.length > 0) {
      const lang = activeTurn.language?.trim() || this.body?.language || BRAIN_DEFAULT_LANGUAGE;
      const dispStep = payload.steps.find(
        (step) =>
          step.mutex === 'dispatcher' ||
          (!step.mutex && isBrainDispatcherTool(step.action, this.body?.domainTools)),
      );
      const navStep = payload.steps.find(
        (step) =>
          step.mutex === 'navigation' ||
          (!step.mutex && isBrainNavigationTool(step.action, this.body?.domainTools)),
      );
      const primaryStep = navStep ?? dispStep;
      const resolvedDispArgs = dispStep ? this.resolveDispatcherStepArgs(dispStep) : undefined;

      this.updateDisposition({
        taskPhase: 'executing',
        ...(primaryStep
          ? { activeAction: { tool: primaryStep.action, args: primaryStep.args } }
          : {}),
        ...(dispStep && resolvedDispArgs
          ? {
              activeDispatcherStepId: dispStep.id,
              pendingDispatcherExecutePayload: {
                requestId: activeTurn.turnId,
                purpose: BRAIN_EVALUATE_TURN_PURPOSE,
                language: lang,
                tool: dispStep.action as DispatcherToolName,
                args: resolvedDispArgs,
                groundingText: activeTurn.userMessage,
              },
              dispatcherExecuteEventId: (this.body?.dispatcherExecuteEventId ?? 0) + 1,
            }
          : {}),
        ...(navStep
          ? {
              activeNavigationStepId: navStep.id,
              pendingNavigationExecutePayload: {
                requestId: activeTurn.turnId,
                language: lang,
                tool: navStep.action as NavigationToolName,
                args: navStep.args,
                context: activeTurn.userMessage,
              },
              navigationExecuteEventId: (this.body?.navigationExecuteEventId ?? 0) + 1,
            }
          : {}),
      });
    }
  }

  private buildDuplicateSearchSummaryPatch(): Partial<BrainBody> {
    console.info(
      '[OffscreenBrain] 🔄 Duplicate active search short-circuited; summarizing active pageMap.',
    );
    return {
      ...this.buildIdleResetPatch(),
      ...this.buildAutoPageSummaryPatch(this.body!.pageMap!),
    };
  }

  private buildShortCircuitCompletedPatch(
    payload: TaskPlannerCompleted,
    activeTurn: BrainTurnPayload,
  ): Partial<BrainBody> {
    const dupStep = payload.results.find((result) => Boolean(result.data?.duplicateSearch));
    const canSummarizeActivePage = Boolean(
      dupStep &&
        this.body?.pageMap &&
        this.body?.llmSessionReady &&
        (this.body?.pendingTurnQueue ?? []).length === 0,
    );
    const lastResult = [...payload.results].reverse().find((result) => Boolean(result.summary));

    return canSummarizeActivePage
      ? this.buildDuplicateSearchSummaryPatch()
      : lastResult
        ? {
            ...this.buildAdvanceNextWorkPatch(),
            pendingCompletedResult: {
              requestId: activeTurn.turnId,
              purpose: BRAIN_EVALUATE_TURN_PURPOSE,
              tool: lastResult.action,
              args: {},
              result: lastResult.data ?? {},
              summary: lastResult.summary,
              ...this.buildCompletedFlags(lastResult.action),
              timestamp: Date.now(),
            },
            completedEventId: (this.body?.completedEventId ?? 0) + 1,
          }
        : this.buildAdvanceNextWorkPatch();
  }

  private buildEvaluateInterpreterPatch(
    payload: TaskPlannerCompleted,
    activeTurn: BrainTurnPayload,
  ): Partial<BrainBody> {
    return {
      taskPhase: 'interpreting',
      pendingTaskInterpreterEvaluatePayload: {
        taskId: activeTurn.turnId,
        goal: activeTurn.userMessage,
        results: payload.results,
      },
      taskInterpreterEvaluateEventId: (this.body?.taskInterpreterEvaluateEventId ?? 0) + 1,
    };
  }

  private resolveTaskPlannerCompletedPatch(
    payload: TaskPlannerCompleted,
    activeTurn: BrainTurnPayload,
  ): Partial<BrainBody> {
    return payload.status === 'short_circuited'
      ? this.buildShortCircuitCompletedPatch(payload, activeTurn)
      : payload.status === 'empty'
        ? this.buildAdvanceNextWorkPatch()
        : this.buildEvaluateInterpreterPatch(payload, activeTurn);
  }

  private handleTaskPlannerCompleted(signal: Signal): void {
    const payload = signal?.value as TaskPlannerCompleted | undefined;
    const activeTurn = this.body?.activeTurn;
    if (payload && activeTurn && activeTurn.turnId === payload.taskId) {
      this.updateDisposition(this.resolveTaskPlannerCompletedPatch(payload, activeTurn));
    }
  }

  private buildRecommitRetainedStepsPatch(
    payload: TaskPlannerCancelled,
    activeTurn: BrainTurnPayload,
  ): Partial<BrainBody> {
    return {
      taskPhase: 'executing',
      pendingTaskPlannerCommitPayload: {
        taskId: activeTurn.turnId,
        goal: activeTurn.userMessage,
        steps: payload.retainedSteps,
      },
      taskPlannerCommitEventId: (this.body?.taskPlannerCommitEventId ?? 0) + 1,
    };
  }

  private resolveTaskPlannerCancelledPatch(
    payload: TaskPlannerCancelled,
    activeTurn: BrainTurnPayload,
  ): Partial<BrainBody> | null {
    return payload.retainedSteps.length > 0
      ? this.buildRecommitRetainedStepsPatch(payload, activeTurn)
      : this.body?.taskPhase === 'executing'
        ? this.buildAdvanceNextWorkPatch()
        : null;
  }

  private handleTaskPlannerCancelled(signal: Signal): void {
    const payload = signal?.value as TaskPlannerCancelled | undefined;
    const activeTurn = this.body?.activeTurn;
    const patch =
      payload && activeTurn && activeTurn.turnId === payload.taskId
        ? this.resolveTaskPlannerCancelledPatch(payload, activeTurn)
        : null;
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private buildTaskExecutionCompletedPatch(
    activeTurn: BrainTurnPayload,
    combinedSummary: string,
  ): Partial<BrainBody> {
    return {
      ...this.buildAdvanceNextWorkPatch(),
      pendingCompletedResult: {
        requestId: activeTurn.turnId,
        purpose: BRAIN_EVALUATE_TURN_PURPOSE,
        tool: 'task_execution',
        args: {},
        result: { combinedSummary },
        summary: combinedSummary,
        timestamp: Date.now(),
      },
      completedEventId: (this.body?.completedEventId ?? 0) + 1,
    };
  }

  private resolveRemainingNoopPatch(
    payload: TaskInterpreterNoop,
    activeTurn: BrainTurnPayload,
  ): Partial<BrainBody> {
    const reasoningData = payload.combinedSummary ? { summary: payload.combinedSummary } : null;
    return activeTurn.reasoning
      ? this.buildStartReasoningPatch(activeTurn, reasoningData)
      : payload.combinedSummary
        ? this.buildTaskExecutionCompletedPatch(activeTurn, payload.combinedSummary)
        : this.buildAdvanceNextWorkPatch();
  }

  private resolveTaskInterpreterNoopPatch(
    payload: TaskInterpreterNoop,
    activeTurn: BrainTurnPayload,
  ): Partial<BrainBody> {
    const savedThisTurn = this.body?.lastSaveRequirementsTurnId === activeTurn.turnId;
    const shouldFollowup =
      savedThisTurn &&
      this.shouldRunNavigationFollowup(
        'save_requirements',
        false,
        0,
        activeTurn,
        this.body?.latestRequirements,
      );

    return shouldFollowup
      ? this.buildStartTurnFollowupPatch(activeTurn, this.body?.latestRequirements ?? null)
      : this.resolveRemainingNoopPatch(payload, activeTurn);
  }

  private handleTaskInterpreterNoop(signal: Signal): void {
    const payload = signal?.value as TaskInterpreterNoop | undefined;
    const activeTurn = this.body?.activeTurn;
    if (payload && activeTurn && activeTurn.turnId === payload.taskId) {
      this.updateDisposition(this.resolveTaskInterpreterNoopPatch(payload, activeTurn));
    }
  }

  private resolveTaskInterpreterReadyPatch(
    payload: TaskInterpreterReady,
    activeTurn: BrainTurnPayload,
  ): Partial<BrainBody> {
    const lang = activeTurn.language?.trim() || this.body?.language || BRAIN_DEFAULT_LANGUAGE;
    const lastPresentable =
      [...payload.results]
        .reverse()
        .find((item) => Boolean(item.hasPresentableOutput) || Boolean(item.mediaDataUrl)) ??
      payload.results[payload.results.length - 1];
    const lastData = (lastPresentable?.data ?? {}) as Record<string, unknown>;
    const pageTitle =
      (typeof lastData.title === 'string' ? lastData.title : undefined) ??
      this.body?.pageMap?.title ??
      activeTurn.activePageTitle;
    const pageUrl =
      (typeof lastData.url === 'string' ? lastData.url : undefined) ?? this.body?.pageMap?.url;
    const focus = typeof lastData.focus === 'string' ? lastData.focus : undefined;
    const tool = lastPresentable?.action ?? 'page_read_text';

    return payload.modality === 'multimodal' && payload.mediaDataUrl
      ? this.buildStartVisualAnalysisPatch({
          imageDataUrl: payload.mediaDataUrl,
          focus,
          combinedSummary: payload.combinedSummary,
          requestId: activeTurn.turnId,
          language: lang,
          pageTitle,
          pageUrl,
          userMessage: activeTurn.userMessage ?? this.body?.lastUserMessage ?? undefined,
        })
      : this.buildStartToolAnalysisPatch({
          tool,
          rawResult: {
            summary: payload.combinedSummary,
            data: {
              ...lastData,
              combinedSummary: payload.combinedSummary,
            },
          },
          requestId: activeTurn.turnId,
          language: lang,
          useReasoningModel: Boolean(activeTurn.reasoning),
          pageTitle,
        });
  }

  private handleTaskInterpreterReady(signal: Signal): void {
    const payload = signal?.value as TaskInterpreterReady | undefined;
    const activeTurn = this.body?.activeTurn;
    if (payload && activeTurn && activeTurn.turnId === payload.taskId) {
      this.updateDisposition(this.resolveTaskInterpreterReadyPatch(payload, activeTurn));
    }
  }

  private handleTaskInterpreterInterpreted(signal: Signal): void {
    const payload = signal?.value as TaskInterpreterInterpreted | undefined;
    const activeTurn = this.body?.activeTurn;
    if (payload && activeTurn && activeTurn.turnId === payload.taskId) {
      const ctx = this.body?.pendingAnalysisContext;
      const updatedDialogs: BrainDialogEntry[] = payload.spokenSummary
        ? [
            ...(this.body?.recentDialogs ?? []),
            { role: 'assistant' as const, text: payload.spokenSummary },
          ].slice(-MAX_BRAIN_RECENT_DIALOGS)
        : (this.body?.recentDialogs ?? []);

      this.updateDisposition({
        pendingLlmInferPayload: null,
        ...this.buildAdvanceNextWorkPatch(),
        recentDialogs: updatedDialogs,
        ...(payload.spokenSummary ? { lastAssistantSpeech: payload.spokenSummary } : {}),
        pendingCompletedResult: {
          requestId: ctx?.requestId ?? activeTurn.turnId,
          purpose: ctx?.purpose ?? 'task_interpretation',
          tool: ctx?.tool ?? 'task_interpreter',
          args: {},
          result: {
            ...(ctx?.rawResult ?? {}),
            facts: payload.facts,
          },
          summary: payload.facts,
          ...(payload.spokenSummary ? { spokenSummary: payload.spokenSummary } : {}),
          ...this.buildCompletedFlags(ctx?.tool ?? ''),
          timestamp: Date.now(),
        },
        completedEventId: (this.body?.completedEventId ?? 0) + 1,
      });
    }
  }

  @onDispositionChanged<number>('taskContextAnalyzeEventId')
  private onTaskContextAnalyzeEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingTaskContextAnalyzePayload;
    if (eventId && payload) {
      this.pulse(TaskContextSignalType.ANALYZE, payload);
    }
  }

  @onDispositionChanged<number>('taskContextProvideEventId')
  private onTaskContextProvideEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingTaskContextProvidePayload;
    if (eventId && payload) {
      this.pulse(TaskContextSignalType.PROVIDE, payload);
    }
  }

  @onDispositionChanged<number>('taskContextResetEventId')
  private onTaskContextResetEventIdChanged(eventId?: number): void {
    if (eventId) {
      this.pulse(TaskContextSignalType.RESET, {});
    }
  }

  @onDispositionChanged<number>('taskPlannerCommitEventId')
  private onTaskPlannerCommitEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingTaskPlannerCommitPayload;
    if (eventId && payload) {
      this.pulse(TaskPlannerSignalType.COMMIT, payload);
    }
  }

  @onDispositionChanged<number>('taskPlannerRecordResultEventId')
  private onTaskPlannerRecordResultEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingTaskPlannerRecordResultPayload;
    if (eventId && payload) {
      this.pulse(TaskPlannerSignalType.RECORD_RESULT, payload);
    }
  }

  @onDispositionChanged<number>('taskPlannerCancelEventId')
  private onTaskPlannerCancelEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingTaskPlannerCancelPayload;
    if (eventId && payload) {
      this.pulse(TaskPlannerSignalType.CANCEL, payload);
    }
  }

  @onDispositionChanged<number>('taskInterpreterEvaluateEventId')
  private onTaskInterpreterEvaluateEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingTaskInterpreterEvaluatePayload;
    if (eventId && payload) {
      this.pulse(TaskInterpreterSignalType.EVALUATE, payload);
    }
  }

  @onDispositionChanged<number>('taskInterpreterParseEventId')
  private onTaskInterpreterParseEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingTaskInterpreterParsePayload;
    if (eventId && payload) {
      this.pulse(TaskInterpreterSignalType.PARSE, payload);
    }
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

  @onDispositionChanged<number>('toolsFetchEventId')
  private onToolsFetchEventIdChanged(eventId?: number): void {
    if (eventId) {
      this.pulse(CommunicationSignalType.GET, {
        events: [...BRAIN_DOMAIN_TOOL_EVENTS],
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

  @onDispositionChanged<number>('navigationRecordInterpretationEventId')
  private onNavigationRecordInterpretationEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingNavigationRecordInterpretationPayload;
    if (eventId && payload) {
      this.pulse(NavigationSignalType.RECORD_INTERPRETATION, payload);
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
