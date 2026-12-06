import {
  type Cooky,
  type Disposition,
  type Signal,
  Uca,
  onDispositionEqual,
  onDispositionPresent,
} from '@christian-marino-alvarez/uca-core';
import { interactionPageEventSchema } from '@nhiko/capability-interaction-page/schema';
import { onStorageChanged } from '@nhiko/capability-communication/decorators';
import {
  Communication,
  DataType as CommunicationDataType,
  SignalType as CommunicationSignalType,
} from '@nhiko/capability-communication/engine/offscreen';
import {
  DataType as EmbeddingSearchDataType,
  SignalType as EmbeddingSearchSignalType,
} from '@nhiko/capability-embedding-search/constants';
import { OffscreenEmbeddingSearch } from '@nhiko/capability-embedding-search/engine/offscreen';
import type {
  EmbeddingSearchError,
  EmbeddingSearchQueryPayload,
  EmbeddingSearchResults,
} from '@nhiko/capability-embedding-search/types';
import {
  DataType as EmbeddingsDataType,
  SignalType as EmbeddingsSignalType,
} from '@nhiko/capability-embeddings/constants';
import { OffscreenEmbeddings } from '@nhiko/capability-embeddings/engine/offscreen';
import type {
  EmbeddingsEmbeddedResult,
  EmbeddingsEmbedPayload,
  EmbeddingsError,
  EmbeddingsIndexPayload,
} from '@nhiko/capability-embeddings/types';
import {
  DataType as TaskContextDataType,
  SignalType as TaskContextSignalType,
} from '@nhiko/capability-task-context/constants';
import { OffscreenTaskContext } from '@nhiko/capability-task-context/engine/offscreen';
import type {
  TaskContextAnalyzePayload,
  TaskContextProvidePayload,
  TaskContextReady,
  TaskContextRefreshNeeded,
} from '@nhiko/capability-task-context/types';
import {
  DataType as TaskInterpreterDataType,
  SignalType as TaskInterpreterSignalType,
} from '@nhiko/capability-task-interpreter/constants';
import { OffscreenTaskInterpreter } from '@nhiko/capability-task-interpreter/engine/offscreen';
import type {
  TaskInterpreterEvaluatePayload,
  TaskInterpreterInterpreted,
  TaskInterpreterNoop,
  TaskInterpreterParsePayload,
  TaskInterpreterReady,
} from '@nhiko/capability-task-interpreter/types';
import {
  DataType as TaskPlannerDataType,
  SignalType as TaskPlannerSignalType,
} from '@nhiko/capability-task-planner/constants';
import { OffscreenTaskPlanner } from '@nhiko/capability-task-planner/engine/offscreen';
import type {
  TaskPlannerCancelPayload,
  TaskPlannerCancelled,
  TaskPlannerCommitPayload,
  TaskPlannerCompleted,
  TaskPlannerConfirmPayload,
  TaskPlannerConfirmationRequired,
  TaskPlannerNextBatch,
  TaskPlannerRecordResultPayload,
  TaskPlannerRejectPayload,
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
  NavigationViewportState,
  SetSessionInput,
} from '@nhiko/uca-navigation/types';
import {
  BRAIN_ASSISTED_ACTION_SUMMARY_GOAL,
  BRAIN_AUTO_FILTER_DIRECTIVE,
  BRAIN_AUTO_FILTER_TURN_PREFIX,
  BRAIN_DEFAULT_LANGUAGE,
  BRAIN_DIRECT_CAPTURE_TOOLS,
  BRAIN_DOMAIN_CALL_EVENT_MAP,
  BRAIN_DOMAIN_TOOL_EVENTS,
  BRAIN_EVALUATE_TURN_PURPOSE,
  BRAIN_MAX_PAGE_CONTEXT_CHARS,
  BRAIN_MAX_PLAN_ROUNDS,
  BRAIN_PAGE_LOAD_SUMMARY_PURPOSE,
  BRAIN_PAGE_SUMMARY_GOAL,
  BRAIN_REASONING_PURPOSE,
  BRAIN_STORAGE_EVENTS,
  BRAIN_UCA_ID,
  BRAIN_USER_SCROLL_SUMMARY_GOAL,
  BRAIN_VISUAL_CAPTURE_COOLDOWN_MS,
  DataType,
  MAX_BRAIN_RECENT_DIALOGS,
  MAX_BRAIN_TURN_QUEUE,
  SignalType,
} from '../constants.mjs';
import {
  BRAIN_ANALYSIS_RESPONSE_JSON_SCHEMA,
  buildBrainPlanPrompt,
  buildBrainPlanSystemInstruction,
  buildBrainSynthesisPrompt,
  buildBrainSynthesisSystemInstruction,
  findBrainToolDescriptor,
  flattenBrainDomainTools,
  hasValidBrainActionHash,
  isBrainNavigationTool,
  isBrainReadOnlyTool,
  mapBrainActionToTaskStep,
  parseBrainAnalysisResponse,
  parseBrainPlannedActions,
  resolveBrainToolsForLlm,
  validateBrainToolResultEnvelope,
} from '../helpers.mjs';
import {
  brainCancelPayloadSchema,
  brainDomainToolsCatalogSchema,
  brainGetSessionPayloadSchema,
  brainSetSyncPayloadSchema,
  brainTurnPayloadSchema,
} from '../schema.mjs';
import type {
  BrainAssistedFilterContinuation,
  BrainBody,
  BrainCompletedResult,
  BrainDialogEntry,
  BrainFailedResult,
  BrainPageContext,
  BrainStepResultSummary,
  BrainSyncUpdatedResult,
  BrainToolCallDispatch,
  BrainTurnPayload,
} from '../types.mjs';

export class OffscreenBrainUca extends Uca<BrainBody> {
  static readonly __ID__ = BRAIN_UCA_ID;
  static readonly AIM =
    'Sistema 2 cognitive orchestrator attending user turns, discovering domain tools, planning ordered tool sequences, validating execution results, and synthesizing spoken/factual responses.';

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
      NavigationSignalType.COMPLETED,
      NavigationSignalType.PAGE_CHANGED,
      NavigationSignalType.SESSION_UPDATED,
      NavigationSignalType.CANCELLED,
      NavigationSignalType.FAILED,
      TaskContextSignalType.REFRESH_NEEDED,
      TaskContextSignalType.READY,
      TaskPlannerSignalType.NEXT_BATCH,
      TaskPlannerSignalType.CONFIRMATION_REQUIRED,
      TaskPlannerSignalType.COMPLETED,
      TaskPlannerSignalType.CANCELLED,
      TaskInterpreterSignalType.NOOP,
      TaskInterpreterSignalType.READY,
      TaskInterpreterSignalType.INTERPRETED,
      EmbeddingsSignalType.EMBEDDED,
      EmbeddingsSignalType.ERROR,
      EmbeddingSearchSignalType.RESULTS,
      EmbeddingSearchSignalType.ERROR,
      CommunicationSignalType.CHANGED,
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
        signal: SignalType.GET_SESSION,
        type: DataType.GET_SESSION_PAYLOAD,
        schema: brainGetSessionPayloadSchema,
        description: 'Request current NavigationSession snapshot from OffscreenNavigationUca',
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
        signal: NavigationSignalType.COMPLETED,
        type: NavigationDataType.COMPLETED_RESULT,
        description: 'Record completed Navigation step outcome',
        handler: OffscreenBrainUca.prototype.handleNavigationCompleted,
      },
      {
        signal: NavigationSignalType.PAGE_CHANGED,
        type: NavigationDataType.PAGE_CHANGED_RESULT,
        description: 'Forward navigation.page-changed events and refresh NavigationSession',
        handler: OffscreenBrainUca.prototype.handleNavigationPageChanged,
      },
      {
        signal: NavigationSignalType.SESSION_UPDATED,
        type: NavigationDataType.SESSION_UPDATED_RESULT,
        description: 'Update cached NavigationSession and notify listeners',
        handler: OffscreenBrainUca.prototype.handleNavigationSessionUpdated,
      },
      {
        signal: NavigationSignalType.CANCELLED,
        type: NavigationDataType.CANCELLED_RESULT,
        description: 'Handle cancelled navigation execution',
        handler: OffscreenBrainUca.prototype.handleNavigationCancelled,
      },
      {
        signal: NavigationSignalType.FAILED,
        type: NavigationDataType.FAILED_RESULT,
        description: 'Handle failed navigation step or command',
        handler: OffscreenBrainUca.prototype.handleNavigationFailed,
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
        description: 'Publish confirmation request to PiP UI over Communication',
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
        description: 'Emit cancellation or preserve retained persistent steps',
        handler: OffscreenBrainUca.prototype.handleTaskPlannerCancelled,
      },
      {
        signal: TaskInterpreterSignalType.NOOP,
        type: TaskInterpreterDataType.NOOP_PAYLOAD,
        description: 'Emit direct completion without extra LLM synthesis when possible',
        handler: OffscreenBrainUca.prototype.handleTaskInterpreterNoop,
      },
      {
        signal: TaskInterpreterSignalType.READY,
        type: TaskInterpreterDataType.READY_PAYLOAD,
        description: 'Invoke cloud LLM to synthesize readable spoken and factual summary',
        handler: OffscreenBrainUca.prototype.handleTaskInterpreterReady,
      },
      {
        signal: TaskInterpreterSignalType.INTERPRETED,
        type: TaskInterpreterDataType.INTERPRETED_PAYLOAD,
        description: 'Emit final synthesized response after TaskInterpreter parsing',
        handler: OffscreenBrainUca.prototype.handleTaskInterpreterInterpreted,
      },
      {
        signal: EmbeddingsSignalType.EMBEDDED,
        type: EmbeddingsDataType.EMBEDDED_RESULT,
        description: 'Receive query vector encoded with the active storage strategy and dispatch embedding-search.query',
        handler: OffscreenBrainUca.prototype.handleEmbeddingsEmbedded,
      },
      {
        signal: EmbeddingsSignalType.ERROR,
        type: EmbeddingsDataType.ERROR_RESULT,
        description: 'Fallback cleanly to TaskContext analysis when query embedding fails',
        handler: OffscreenBrainUca.prototype.handleEmbeddingsError,
      },
      {
        signal: EmbeddingSearchSignalType.RESULTS,
        type: EmbeddingSearchDataType.RESULTS_PAYLOAD,
        description: 'Hydrate matchedVisitedPages from strategy-matched vector search before planning',
        handler: OffscreenBrainUca.prototype.handleEmbeddingSearchResults,
      },
      {
        signal: EmbeddingSearchSignalType.ERROR,
        type: EmbeddingSearchDataType.ERROR_RESULT,
        description: 'Fallback cleanly to TaskContext analysis when embedding search fails',
        handler: OffscreenBrainUca.prototype.handleEmbeddingSearchError,
      },
      {
        signal: CommunicationSignalType.CHANGED,
        type: CommunicationDataType.CHANGED_PAYLOAD,
        description: 'Consume discovered *.tools catalogs and cross-context *.result/*.error events',
        handler: OffscreenBrainUca.prototype.handleCommunicationChanged,
      },
    ],
    outputs: [
      {
        signal: SignalType.COMPLETED,
        type: DataType.COMPLETED_RESULT,
        description: 'Emit turn planning or tool sequence completion result',
      },
      {
        signal: SignalType.PAGE_CHANGED,
        type: DataType.PAGE_CHANGED_RESULT,
        description: 'Forward navigation page change updates',
      },
      {
        signal: SignalType.SESSION_UPDATED,
        type: DataType.SESSION_UPDATED_RESULT,
        description: 'Forward navigation session updates',
      },
      {
        signal: SignalType.SYNC_UPDATED,
        type: DataType.SYNC_UPDATED_RESULT,
        description: 'Confirm sync updates',
      },
      {
        signal: SignalType.CANCELLED,
        type: DataType.CANCELLED_RESULT,
        description: 'Emit cancelled execution notice',
      },
      {
        signal: SignalType.FAILED,
        type: DataType.FAILED_RESULT,
        description: 'Emit planning or execution error notice',
      },
      {
        signal: LlmSignalType.CONFIGURE,
        type: LlmDataType.CONFIGURE_PAYLOAD,
        description: 'Configure isolated cloud OffscreenLlmUca for Brain',
      },
      {
        signal: LlmSignalType.INFER,
        type: LlmDataType.INFER_PAYLOAD,
        description: 'Invoke cloud LLM for tool planning or result synthesis',
      },
      {
        signal: LlmSignalType.CANCEL,
        type: LlmDataType.CANCEL_PAYLOAD,
        description: 'Cancel active cloud LLM inference',
      },
      {
        signal: TaskContextSignalType.ANALYZE,
        type: TaskContextDataType.ANALYZE_PAYLOAD,
        description: 'Validate required context slots before planning',
      },
      {
        signal: TaskContextSignalType.PROVIDE,
        type: TaskContextDataType.PROVIDE_PAYLOAD,
        description: 'Provide hydrated context slots to TaskContext',
      },
      {
        signal: TaskContextSignalType.RESET,
        type: TaskContextSignalType.RESET,
        description: 'Reset TaskContext state on full cancellation',
      },
      {
        signal: TaskPlannerSignalType.COMMIT,
        type: TaskPlannerDataType.COMMIT_PAYLOAD,
        description: 'Commit ordered TaskStep sequence to TaskPlanner',
      },
      {
        signal: TaskPlannerSignalType.RECORD_RESULT,
        type: TaskPlannerDataType.RECORD_RESULT_PAYLOAD,
        description: 'Record validated tool execution result in TaskPlanner',
      },
      {
        signal: TaskPlannerSignalType.CANCEL,
        type: TaskPlannerDataType.CANCEL_PAYLOAD,
        description: 'Cancel active TaskPlanner execution',
      },
      {
        signal: TaskPlannerSignalType.CONFIRM,
        type: TaskPlannerDataType.CONFIRM_PAYLOAD,
        description: 'Forward user approval to TaskPlanner',
      },
      {
        signal: TaskPlannerSignalType.REJECT,
        type: TaskPlannerDataType.REJECT_PAYLOAD,
        description: 'Forward user rejection to TaskPlanner',
      },
      {
        signal: TaskInterpreterSignalType.EVALUATE,
        type: TaskInterpreterDataType.EVALUATE_PAYLOAD,
        description: 'Evaluate TaskPlanner completion results',
      },
      {
        signal: TaskInterpreterSignalType.PARSE,
        type: TaskInterpreterDataType.PARSE_PAYLOAD,
        description: 'Parse structured JSON response from cloud LLM',
      },
      {
        signal: NavigationSignalType.EXECUTE,
        type: NavigationDataType.EXECUTE_PAYLOAD,
        description: 'Execute navigation primitive via OffscreenNavigationUca',
      },
      {
        signal: NavigationSignalType.CANCEL,
        type: NavigationDataType.CANCEL_PAYLOAD,
        description: 'Cancel active navigation command',
      },
      {
        signal: NavigationSignalType.GET_SESSION,
        type: NavigationDataType.GET_SESSION_PAYLOAD,
        description: 'Fetch NavigationSession from OffscreenNavigationUca',
      },
      {
        signal: NavigationSignalType.SET_SESSION,
        type: NavigationDataType.SET_SESSION_PAYLOAD,
        description: 'Persist updated viewportState and visual elements in NavigationSession',
      },
      {
        signal: EmbeddingsSignalType.EMBED,
        type: EmbeddingsDataType.EMBED_PAYLOAD,
        description: 'Encode user turn query with the exact same strategy used to store page embeddings',
      },
      {
        signal: EmbeddingsSignalType.INDEX,
        type: EmbeddingsDataType.INDEX_PAYLOAD,
        description: 'Index analyzed page facts into local IndexedDB semantic memory',
      },
      {
        signal: EmbeddingSearchSignalType.QUERY,
        type: EmbeddingSearchDataType.QUERY_PAYLOAD,
        description: 'Search IndexedDB page embeddings using strategy-matched cosine similarity',
      },
      {
        signal: CommunicationSignalType.GET,
        type: CommunicationDataType.GET_PAYLOAD,
        description: 'Fetch published domain *.tools catalogs from Session Storage',
      },
      {
        signal: CommunicationSignalType.SET,
        type: CommunicationDataType.SET_PAYLOAD,
        description: 'Publish domain *.call envelopes directly to Session Storage',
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
      this.addToCatalog(OffscreenNavigationUca, {
        source: `${this.id}:${OffscreenNavigationUca.__ID__}`,
      }),
      this.addToCatalog(OffscreenEmbeddings, {
        source: `${this.id}:${OffscreenEmbeddings.__ID__}`,
      }),
      this.addToCatalog(OffscreenEmbeddingSearch, {
        source: `${this.id}:${OffscreenEmbeddingSearch.__ID__}`,
      }),
    ];
  }

  protected override onReady(): void {
    this.updateDisposition({
      ready: true,
      pendingToolsFetch: { events: [...BRAIN_DOMAIN_TOOL_EVENTS], timestamp: Date.now() },
    });
  }

  private handleTurn(signal: Signal): void {
    const parsed = brainTurnPayloadSchema.safeParse(signal?.value);
    const isSuspended = Boolean(this.body?.isSuspended);
    const canResumeFromValidTurn = parsed.success
      ? hasValidBrainActionHash(parsed.data.actionHash, parsed.data.actionHashExpiresAt)
      : false;
    if (parsed.success && (!isSuspended || canResumeFromValidTurn)) {
      const turnPatch = this.buildIncomingTurnPatch(parsed.data);
      const patch: Partial<BrainBody> = {
        ...(isSuspended ? { isSuspended: false } : {}),
        ...turnPatch,
      };
      this.updateDisposition(patch);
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
        this.body?.activeStorageCall?.domain === 'user-data',
    );
    const now = Date.now();
    const activeTurn = this.body?.activeTurn;
    const patch: Partial<BrainBody> = {
      ...(shouldSuspend ? { isSuspended: true } : {}),
      llmMode: 'idle',
      activeActionHash: null,
      activeActionHashExpiresAt: null,
      pendingLlmCancel: { reason, timestamp: now },
      pendingTaskPlannerCancel: {
        ...(activeTurn ? { taskId: activeTurn.turnId } : {}),
        reason,
        keepPersistent: hasActivePersistentWrite,
      },
      pendingNavigationCancel: { reason },
      ...(hasActivePersistentWrite
        ? {
            pendingTurnQueue: [],
          }
        : {
            taskPhase: 'idle',
            planRound: 0,
            priorStepResults: [],
            activeTurn: null,
            pendingTurnQueue: [],
            activeNavigationStep: null,
            activeStorageCall: null,
            pendingStorageQueue: [],
            pendingAssistedFilterContinuation: null,
            lastStepResult: null,
            awaitingSearchPageLoad: false,
            activeVisualCapture: null,
            pendingPageSummaryMeta: null,
            pendingTaskPlannerRecordResult: null,
            cancelledCallIds: this.collectCancellableCallIds(),
            pendingTaskContextReset: { timestamp: now },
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
      const currentUrl = (this.body?.navigationSession?.currentUrl ?? '').trim();
      const currentTabId = this.body?.navigationSession?.currentTabId ?? null;
      const shouldObserveOpenTab =
        parsed.data.reason === 'pip-opened' &&
        currentTabId !== null &&
        (currentUrl.startsWith('http://') || currentUrl.startsWith('https://'));
      const patch: Partial<BrainBody> = {
        ...(shouldResume
          ? {
              isSuspended: false,
              awaitingSearchPageLoad: false,
              lastVisualCaptureTimestamp: 0,
              activeVisualCapture: null,
              pendingPageSummaryMeta: null,
            }
          : {}),
        ...(shouldObserveOpenTab
          ? {
              pendingStorageDispatch: {
                event: BRAIN_DOMAIN_CALL_EVENT_MAP['interaction-page'],
                value: {
                  callId: `observe_${now}`,
                  tool: 'page.observe',
                  name: 'page.observe',
                  args: currentTabId !== null ? { tabId: currentTabId } : {},
                },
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

  private handleGetSession(signal: Signal): void {
    const parsed = brainGetSessionPayloadSchema.safeParse(signal?.value);
    const requestId = parsed.success ? parsed.data?.requestId : undefined;
    const patch: Partial<BrainBody> = {
      pendingNavigationGetSession: {
        ...(requestId ? { requestId } : {}),
        timestamp: Date.now(),
      },
    };
    this.updateDisposition(patch);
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
    const message = payload?.message ?? 'Brain LLM inference failed';
    let patch: Partial<BrainBody> = {
      llmMode: 'idle',
      activeVisualCapture: null,
      pendingPageSummaryMeta: null,
    };
    if (activeTurn) {
      const nextPatch = this.buildIdleOrNextTurnPatch();
      patch = {
        ...nextPatch,
        activeVisualCapture: null,
        pendingPageSummaryMeta: null,
        pendingFailedResult: {
          requestId: activeTurn.turnId,
          purpose: BRAIN_EVALUATE_TURN_PURPOSE,
          operation: 'llm.infer',
          message,
          timestamp: Date.now(),
        },
      };
    }
    this.updateDisposition(patch);
  }

  private handleNavigationCompleted(signal: Signal): void {
    const completed = signal?.value as NavigationCompletedResult | undefined;
    const activeCapture = this.body?.activeVisualCapture;
    const isVisualCapture = Boolean(
      completed &&
        completed.tool === 'capture_visible' &&
        activeCapture &&
        (!completed.requestId || completed.requestId === activeCapture.callId),
    );
    const activeNav = this.body?.activeNavigationStep;
    const activeTurn = this.body?.activeTurn;
    const isTurnNav = Boolean(
      !isVisualCapture &&
        completed &&
        activeNav &&
        activeTurn &&
        (!completed.requestId || completed.requestId === activeNav.stepId),
    );
    let patch: Partial<BrainBody> | null = null;
    if (isVisualCapture && completed && activeCapture) {
      patch = this.buildVisualCaptureCompletedPatch(completed, activeCapture);
    } else if (isTurnNav && completed && activeNav && activeTurn) {
      patch = this.buildTurnNavigationCompletedPatch(completed, activeNav, activeTurn);
    }
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private handleNavigationPageChanged(signal: Signal): void {
    const event = signal?.value as NavigationPageChangedResult | undefined;
    if (event) {
      const isSuspended = Boolean(this.body?.isSuspended);
      const autoPatch = isSuspended ? {} : this.buildAutoPageSummaryPatch(event);
      const patch: Partial<BrainBody> = {
        ...(event.session ? { navigationSession: event.session } : {}),
        ...(isSuspended ? {} : { pendingPageChangedResult: event }),
        ...autoPatch,
      };
      this.updateDisposition(patch);
    }
  }

  private handleNavigationSessionUpdated(signal: Signal): void {
    const updated = signal?.value as NavigationSessionUpdatedResult | undefined;
    if (updated?.session) {
      const patch: Partial<BrainBody> = {
        navigationSession: updated.session,
        pendingSessionUpdatedResult: updated,
      };
      this.updateDisposition(patch);
    }
  }

  private handleNavigationCancelled(signal: Signal): void {
    const cancelled = signal?.value as NavigationCancelledResult | undefined;
    const activeNav = this.body?.activeNavigationStep;
    const activeTurn = this.body?.activeTurn;
    if (cancelled && activeNav && activeTurn) {
      this.updateDisposition({
        activeNavigationStep: null,
        pendingTaskPlannerRecordResult: {
          taskId: activeTurn.turnId,
          stepId: activeNav.stepId,
          action: activeNav.tool,
          ok: false,
          summary: cancelled.reason ?? 'Navigation cancelled',
        },
      });
    }
  }

  private handleNavigationFailed(signal: Signal): void {
    const failed = signal?.value as NavigationFailedResult | undefined;
    const activeCapture = this.body?.activeVisualCapture;
    const isCaptureFail = Boolean(
      failed &&
        activeCapture &&
        (failed.tool === 'capture_visible' || failed.requestId === activeCapture.callId),
    );
    let patch: Partial<BrainBody> | null = null;
    if (isCaptureFail && activeCapture) {
      patch = this.buildVisualCaptureFailedPatch(activeCapture);
    } else if (failed) {
      patch = this.buildTurnNavigationFailedPatch(failed);
    }
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private buildTurnNavigationFailedPatch(failed: NavigationFailedResult): Partial<BrainBody> {
    const activeNav = this.body?.activeNavigationStep;
    const activeTurn = this.body?.activeTurn;
    let patch: Partial<BrainBody>;
    if (activeNav && activeTurn) {
      patch = {
        activeNavigationStep: null,
        pendingTaskPlannerRecordResult: {
          taskId: activeTurn.turnId,
          stepId: activeNav.stepId,
          action: activeNav.tool,
          ok: false,
          summary: failed.message,
        },
      };
    } else {
      patch = {
        pendingFailedResult: {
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

  private handleTaskContextRefreshNeeded(signal: Signal): void {
    const payload = signal?.value as TaskContextRefreshNeeded | undefined;
    const activeTurn = this.body?.activeTurn;
    if (payload && activeTurn && activeTurn.turnId === payload.taskId) {
      const now = Date.now();
      const patch: Partial<BrainBody> = {
        pendingToolsFetch: { events: [...BRAIN_DOMAIN_TOOL_EVENTS], timestamp: now },
        pendingTaskContextProvide: {
          taskId: payload.taskId,
          slots: [
            {
              key: 'domainTools',
              value: this.body?.domainTools ?? {},
              updatedAt: now,
              required: false,
            },
            {
              key: 'navigationSession',
              value: this.body?.navigationSession ?? null,
              updatedAt: now,
              required: false,
            },
          ],
        },
      };
      this.updateDisposition(patch);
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
      const patch = this.buildDispatchBatchPatch(activeTurn, payload.steps);
      this.updateDisposition(patch);
    }
  }

  private isPendingFollowupStep(action: string): boolean {
    return isBrainReadOnlyTool(action, this.body?.domainTools);
  }

  private isUserDataOnlyStep(action: string): boolean {
    const desc = findBrainToolDescriptor(action, this.body?.domainTools);
    return desc?.domain === 'user-data';
  }

  private buildPlannerCompletedPatch(
    activeTurn: BrainTurnPayload,
    payload: TaskPlannerCompleted,
  ): Partial<BrainBody> {
    const accumulatedResults = [...(this.body?.priorStepResults ?? []), ...payload.results];
    const allStepsFailed =
      accumulatedResults.length > 0 && accumulatedResults.every((item) => item.ok === false);
    const allFollowupEligible =
      payload.results.length > 0 &&
      payload.results.every((item) => this.isPendingFollowupStep(item.action));
    const currentRound = this.body?.planRound ?? 1;
    const allUserDataRoundOne =
      currentRound === 1 &&
      payload.results.length > 0 &&
      payload.results.every((item) => this.isUserDataOnlyStep(item.action));
    const hasValidHash = hasValidBrainActionHash(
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
      patch = this.buildAllStepsFailedPatch(activeTurn, accumulatedResults);
    } else {
      patch = {
        taskPhase: 'interpreting',
        priorStepResults: [],
        pendingTaskInterpreterEvaluate: {
          taskId: payload.taskId,
          goal: payload.goal,
          results: accumulatedResults,
        },
      };
    }
    return patch;
  }

  private buildAllStepsFailedPatch(
    activeTurn: BrainTurnPayload,
    results: TaskStepResult[],
  ): Partial<BrainBody> {
    const lastFailed = results[results.length - 1];
    const nextPatch = this.buildIdleOrNextTurnPatch();
    const now = Date.now();
    return {
      ...nextPatch,
      pendingFailedResult: {
        requestId: activeTurn.turnId,
        purpose: activeTurn.reasoning ? BRAIN_REASONING_PURPOSE : BRAIN_EVALUATE_TURN_PURPOSE,
        tool: lastFailed?.action ?? 'brain',
        operation: lastFailed?.action ?? 'execute',
        message: lastFailed?.summary || 'All planned steps failed',
        timestamp: now,
      },
    };
  }

  private handleTaskPlannerConfirmationRequired(signal: Signal): void {
    const payload = signal?.value as TaskPlannerConfirmationRequired | undefined;
    const activeTurn = this.body?.activeTurn;
    if (payload && activeTurn && activeTurn.turnId === payload.taskId) {
      this.updateDisposition({
        pendingStorageDispatch: {
          event: BRAIN_STORAGE_EVENTS.CONFIRMATION_REQUIRED,
          value: {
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
      const patch: Partial<BrainBody> = {
        ...nextPatch,
        pendingCancelledResult: {
          reason: payload.reason ?? 'cancelled',
          session,
          timestamp: Date.now(),
        },
      };
      this.updateDisposition(patch);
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

  private buildTaskInterpreterNoopPatch(
    activeTurn: BrainTurnPayload,
    payload: TaskInterpreterNoop,
  ): Partial<BrainBody> {
    const last = this.body?.lastStepResult;
    const nextPatch = this.buildIdleOrNextTurnPatch();
    const isDirectCaptureAction = Boolean(
      last && (BRAIN_DIRECT_CAPTURE_TOOLS as readonly string[]).includes(last.tool),
    );
    const shouldCaptureAfterAction = Boolean(
      isDirectCaptureAction && !this.body?.isSuspended && !this.body?.activeVisualCapture,
    );
    let patch: Partial<BrainBody>;
    if (shouldCaptureAfterAction && last) {
      const capturePatch = this.buildStartVisualCapturePatch(
        this.body?.navigationSession?.currentUrl ?? '',
        this.body?.navigationSession?.currentTitle ?? '',
        this.body?.navigationSession?.currentTabId ?? null,
        'assisted_visual',
        last.tool,
      );
      patch = {
        ...nextPatch,
        ...capturePatch,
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
          ...(last ? { isReadAnalysis: last.isReadAnalysis, isNavigationAction: last.isNavigationAction } : {}),
          timestamp: Date.now(),
        },
      };
    }
    return patch;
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
    const activeTurn = this.body?.activeTurn;
    if (payload && activeTurn && activeTurn.turnId === payload.taskId) {
      const last = this.body?.lastStepResult;
      const updatedDialogs = this.appendAssistantDialog(payload.spokenSummary);
      const nextPatch = this.buildIdleOrNextTurnPatch();
      const patch: Partial<BrainBody> = {
        ...nextPatch,
        recentDialogs: updatedDialogs,
        pendingCompletedResult: {
          requestId: activeTurn.turnId,
          purpose: activeTurn.reasoning ? BRAIN_REASONING_PURPOSE : BRAIN_EVALUATE_TURN_PURPOSE,
          tool: last?.tool ?? 'task_interpreter',
          args: last?.args ?? {},
          result: {
            ...(last?.result ?? {}),
            facts: payload.facts,
          },
          summary: payload.facts,
          ...(payload.spokenSummary ? { spokenSummary: payload.spokenSummary } : {}),
          ...(last ? { isReadAnalysis: last.isReadAnalysis, isNavigationAction: last.isNavigationAction } : {}),
          timestamp: Date.now(),
        },
      };
      this.updateDisposition(patch);
    }
  }

  private handleEmbeddingsEmbedded(signal: Signal): void {
    const payload = signal?.value as EmbeddingsEmbeddedResult | undefined;
    const activeTurn = this.body?.activeTurn;
    const matchesActiveTurn = Boolean(
      payload &&
        activeTurn &&
        this.body?.taskPhase === 'hydrating_context' &&
        payload.requestId === activeTurn.turnId,
    );
    if (matchesActiveTurn && activeTurn && payload) {
      this.updateDisposition({
        pendingEmbeddingSearchQuery: {
          requestId: activeTurn.turnId,
          query: activeTurn.userMessage,
          queryVector: payload.vector,
          strategy: payload.strategy,
          topK: 5,
          minScore: 0.15,
        },
      });
    }
  }

  private handleEmbeddingsError(signal: Signal): void {
    const payload = signal?.value as EmbeddingsError | undefined;
    const activeTurn = this.body?.activeTurn;
    const matchesActiveTurn = Boolean(
      payload &&
        activeTurn &&
        this.body?.taskPhase === 'hydrating_context' &&
        payload.requestId === activeTurn.turnId,
    );
    if (matchesActiveTurn && activeTurn) {
      this.updateDisposition({
        pendingEmbeddingSearchQuery: {
          requestId: activeTurn.turnId,
          query: activeTurn.userMessage,
          topK: 5,
          minScore: 0.15,
        },
      });
    }
  }

  private handleEmbeddingSearchResults(signal: Signal): void {
    const payload = signal?.value as EmbeddingSearchResults | undefined;
    const activeTurn = this.body?.activeTurn;
    const matchesActiveTurn = Boolean(
      payload &&
        activeTurn &&
        this.body?.taskPhase === 'hydrating_context' &&
        payload.requestId === activeTurn.turnId,
    );
    if (matchesActiveTurn && activeTurn && payload) {
      const analyzePayload = this.buildTaskContextAnalyzePayload(activeTurn);
      this.updateDisposition({
        matchedVisitedPages: payload.hits,
        pendingTaskContextAnalyze: analyzePayload,
      });
    }
  }

  private handleEmbeddingSearchError(signal: Signal): void {
    const payload = signal?.value as EmbeddingSearchError | undefined;
    const activeTurn = this.body?.activeTurn;
    const matchesActiveTurn = Boolean(
      payload &&
        activeTurn &&
        this.body?.taskPhase === 'hydrating_context' &&
        payload.requestId === activeTurn.turnId,
    );
    if (matchesActiveTurn && activeTurn) {
      const analyzePayload = this.buildTaskContextAnalyzePayload(activeTurn);
      this.updateDisposition({
        matchedVisitedPages: [],
        pendingTaskContextAnalyze: analyzePayload,
      });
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

  private applyDomainToolsCatalog(signal: Signal): void {
    const parsed = brainDomainToolsCatalogSchema.safeParse(signal?.value);
    if (parsed.success) {
      const normalizedTools = parsed.data.tools.map((tool) => ({
        ...tool,
        domain: tool.domain ?? parsed.data.domain,
        executor: tool.executor ?? parsed.data.executor,
        resource: tool.resource ?? parsed.data.resource,
      }));
      const nextTools = {
        ...(this.body?.domainTools ?? {}),
        [parsed.data.domain]: normalizedTools,
      };
      this.updateDisposition({ domainTools: nextTools });
    }
  }

  private handleStorageOutcomeSignal(signal: Signal, isErrorChannel: boolean): void {
    const rawValue = signal?.value as { callId?: string } | undefined;
    const rawCallId = rawValue?.callId;
    const isInternalObserve = Boolean(rawCallId?.startsWith('observe_'));
    const patch = !isInternalObserve
      ? this.resolveRegularStorageOutcomePatch(signal?.value, rawCallId, isErrorChannel)
      : null;
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private resolveRegularStorageOutcomePatch(
    rawValue: unknown,
    callId: string | undefined,
    isErrorChannel: boolean,
  ): Partial<BrainBody> | null {
    const activeCall = this.body?.activeStorageCall;
    const activeTurn = this.body?.activeTurn;
    const outcome = validateBrainToolResultEnvelope(rawValue, activeCall?.callId, isErrorChannel);
    const cancelled = this.body?.cancelledCallIds ?? [];
    const isCancelled = Boolean(callId && cancelled.includes(callId));
    let patch: Partial<BrainBody> | null = null;
    if (outcome.matched && activeCall && !isCancelled && activeTurn) {
      patch = this.buildStorageStepSettledPatch(activeTurn, activeCall, outcome);
    } else if (isCancelled && callId) {
      patch = { cancelledCallIds: cancelled.filter((id) => id !== callId) };
    }
    return patch;
  }

  private resolveLlmResponsePatch(
    mode: BrainBody['llmMode'],
    activeTurn: BrainTurnPayload | null | undefined,
    text: string,
  ): Partial<BrainBody> | null {
    let patch: Partial<BrainBody> | null = null;
    switch (mode) {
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
            pendingTaskInterpreterParse: {
              taskId: activeTurn.turnId,
              rawOutput: text,
            },
          };
        }
        break;
      case 'page_summary':
        patch = this.buildPageSummaryLlmResponsePatch(text);
        break;
      default:
        break;
    }
    return patch;
  }

  private buildTurnNavigationCompletedPatch(
    completed: NavigationCompletedResult,
    activeNav: NonNullable<BrainBody['activeNavigationStep']>,
    activeTurn: BrainTurnPayload,
  ): Partial<BrainBody> {
    const summaryData: BrainStepResultSummary = {
      tool: activeNav.tool,
      args: activeNav.args,
      result: completed.data ?? {},
      summary: completed.summary,
      isReadAnalysis: isBrainReadOnlyTool(activeNav.tool, this.body?.domainTools),
      isNavigationAction: true,
    };
    return {
      ...(completed.session ? { navigationSession: completed.session } : {}),
      ...(activeNav.tool === 'search' ? { awaitingSearchPageLoad: true } : {}),
      activeNavigationStep: null,
      lastStepResult: summaryData,
      pendingTaskPlannerRecordResult: {
        taskId: activeTurn.turnId,
        stepId: activeNav.stepId,
        action: activeNav.tool,
        ok: true,
        summary: completed.summary,
        ...(completed.data ? { data: completed.data } : {}),
        hasPresentableOutput: summaryData.isReadAnalysis,
      },
    };
  }

  private buildStartVisualCapturePatch(
    url: string,
    title: string,
    tabId: number | null,
    source: 'page_load' | 'assisted_visual' | 'user_scroll',
    triggerKind?: string,
  ): Partial<BrainBody> {
    const now = Date.now();
    const callId = `visual_capture_${now}`;
    return {
      activeVisualCapture: {
        callId,
        url,
        title: title || url,
        tabId,
        source,
        ...(triggerKind ? { triggerKind } : {}),
        timestamp: now,
      },
      pendingNavigationExecute: {
        requestId: callId,
        tool: 'capture_visible',
        args: { format: 'jpeg', quality: 65 },
      },
    };
  }

  private buildAutoPageSummaryPatch(event: NavigationPageChangedResult): Partial<BrainBody> {
    const url = (event.url ?? '').trim();
    const canonicalUrl = url.split('#')[0] ?? url;
    const isHttp = url.startsWith('http://') || url.startsWith('https://');
    const isAssisted = event.source === 'assisted' || Boolean(this.body?.awaitingSearchPageLoad);
    const existingKeys = this.body?.recentAutoSummarizedPageKeys ?? [];
    const filteredKeys = isAssisted ? existingKeys.filter((k) => k !== canonicalUrl) : existingKeys;
    const rawLastKey = this.body?.lastAutoSummarizedPageKey ?? null;
    const lastKey = isAssisted && rawLastKey === canonicalUrl ? null : rawLastKey;
    const alreadySummarized = filteredKeys.includes(canonicalUrl) || lastKey === canonicalUrl;
    const resolvedTabId =
      typeof event.tabId === 'number' ? event.tabId : (event.session?.currentTabId ?? null);
    const resolvedTitle = (event.title ?? event.session?.currentTitle ?? url).trim();
    const now = Date.now();
    const observeDispatch = isHttp
      ? {
          pendingStorageDispatch: {
            event: BRAIN_DOMAIN_CALL_EVENT_MAP['interaction-page'],
            value: {
              callId: `observe_${now}`,
              tool: 'page.observe',
              name: 'page.observe',
              args: resolvedTabId !== null ? { tabId: resolvedTabId } : {},
            },
          },
        }
      : {};
    const isStaleVisualBusy =
      (this.body?.llmMode ?? 'idle') === 'page_summary' || Boolean(this.body?.activeVisualCapture);
    const hasBlockingTurn = Boolean(
      (this.body?.taskPhase && this.body.taskPhase !== 'idle') ||
        this.body?.activeNavigationStep ||
        this.body?.activeStorageCall,
    );
    const canCapture = isHttp && !hasBlockingTurn && !alreadySummarized;
    let patch: Partial<BrainBody> = observeDispatch;

    if (canCapture) {
      const nextKeys = [...filteredKeys, canonicalUrl].slice(-12);
      const capturePatch = this.buildStartVisualCapturePatch(
        url,
        resolvedTitle,
        resolvedTabId,
        'page_load',
        'load',
      );
      patch = {
        ...observeDispatch,
        ...capturePatch,
        ...(isStaleVisualBusy
          ? {
              llmMode: 'idle' as const,
              pendingPageSummaryMeta: null,
              pendingLlmCancel: { reason: 'superseded_by_page_changed', timestamp: now },
            }
          : {}),
        awaitingSearchPageLoad: false,
        lastAutoSummarizedPageKey: canonicalUrl,
        recentAutoSummarizedPageKeys: nextKeys,
      };
    } else if (isAssisted) {
      patch = {
        ...observeDispatch,
        awaitingSearchPageLoad: false,
        lastAutoSummarizedPageKey: lastKey,
        recentAutoSummarizedPageKeys: filteredKeys,
      };
    }

    return patch;
  }

  private resolveVisualSummaryGoal(
    source: 'page_load' | 'assisted_visual' | 'user_scroll',
  ): string {
    let goal = BRAIN_PAGE_SUMMARY_GOAL;
    switch (source) {
      case 'assisted_visual':
        goal = BRAIN_ASSISTED_ACTION_SUMMARY_GOAL;
        break;
      case 'user_scroll':
        goal = BRAIN_USER_SCROLL_SUMMARY_GOAL;
        break;
      default:
        goal = BRAIN_PAGE_SUMMARY_GOAL;
        break;
    }
    return goal;
  }

  private buildVisualCaptureCompletedPatch(
    completed: NavigationCompletedResult,
    activeCapture: NonNullable<BrainBody['activeVisualCapture']>,
  ): Partial<BrainBody> {
    const rawImage = completed.data?.imageDataUrl;
    const imageDataUrl = typeof rawImage === 'string' && rawImage.length > 0 ? rawImage : '';
    let patch: Partial<BrainBody> = { activeVisualCapture: null };
    if (imageDataUrl) {
      const lang = this.body?.language || BRAIN_DEFAULT_LANGUAGE;
      const now = Date.now();
      const resolvedUrl =
        (typeof completed.data?.url === 'string' && completed.data.url.trim()) ||
        activeCapture.url ||
        this.body?.navigationSession?.currentUrl ||
        '';
      const resolvedTitle =
        (typeof completed.data?.title === 'string' && completed.data.title.trim()) ||
        activeCapture.title ||
        this.body?.navigationSession?.currentTitle ||
        resolvedUrl;
      const priorPageContext = this.resolveMatchingPageContext(resolvedUrl);
      const goal = this.resolveVisualSummaryGoal(activeCapture.source);
      const summaryLine = `Captured active viewport (${activeCapture.triggerKind ?? activeCapture.source}) on ${resolvedTitle}`;
      const prompt = buildBrainSynthesisPrompt({
        goal,
        combinedSummary: summaryLine,
        navigationSession: this.body?.navigationSession ?? null,
        results: [
          {
            stepId: activeCapture.callId,
            action: 'capture_visible',
            ok: true,
            summary: summaryLine,
            data: {
              url: resolvedUrl,
              title: resolvedTitle,
              source: activeCapture.source,
              ...(activeCapture.triggerKind ? { triggerKind: activeCapture.triggerKind } : {}),
            },
            hasPresentableOutput: true,
          },
        ],
        ...(this.body?.lastRequirements ? { requirements: this.body.lastRequirements } : {}),
        ...(priorPageContext ? { priorPageContext } : {}),
      });
      const systemInstruction = buildBrainSynthesisSystemInstruction(lang);
      patch = {
        activeVisualCapture: null,
        lastVisualCaptureTimestamp: now,
        llmMode: 'page_summary',
        pendingPageSummaryMeta: {
          callId: activeCapture.callId,
          url: resolvedUrl,
          title: resolvedTitle,
          tool: 'capture_visible',
          source: activeCapture.source,
          timestamp: now,
        },
        pendingLlmInfer: {
          prompt,
          intent: LlmIntent.CONVERSATIONAL,
          systemInstruction,
          language: lang,
          responseConstraint: BRAIN_ANALYSIS_RESPONSE_JSON_SCHEMA,
          imageDataUrl,
          useFreshClone: true,
          omitResponseConstraintInput: true,
        },
      };
    } else {
      patch = this.buildVisualCaptureFailedPatch(activeCapture);
    }
    return patch;
  }

  private buildVisualCaptureFailedPatch(
    activeCapture: NonNullable<BrainBody['activeVisualCapture']>,
  ): Partial<BrainBody> {
    const canonicalUrl = activeCapture.url.trim().split('#')[0] ?? activeCapture.url.trim();
    const shouldRollback = activeCapture.source === 'page_load' && Boolean(canonicalUrl);
    const filteredRecent = shouldRollback
      ? (this.body?.recentAutoSummarizedPageKeys ?? []).filter((key) => key !== canonicalUrl)
      : (this.body?.recentAutoSummarizedPageKeys ?? []);
    const lastKey =
      shouldRollback && this.body?.lastAutoSummarizedPageKey === canonicalUrl
        ? null
        : (this.body?.lastAutoSummarizedPageKey ?? null);
    return {
      activeVisualCapture: null,
      recentAutoSummarizedPageKeys: filteredRecent,
      lastAutoSummarizedPageKey: lastKey,
    };
  }

  private resolveMatchingPageContext(url?: string | null): BrainPageContext | null {
    const ctx = this.body?.lastPageContext ?? null;
    const targetCanonical = (url ?? '').trim().split('#')[0] ?? '';
    const storedCanonical = (ctx?.url ?? '').trim().split('#')[0] ?? '';
    const matches = Boolean(ctx && targetCanonical && storedCanonical === targetCanonical);
    return matches ? ctx : null;
  }

  private mergePageContext(url: string, title: string, newFacts: string): BrainPageContext {
    const cleanFacts = newFacts.trim();
    const existing = this.resolveMatchingPageContext(url);
    let mergedFacts = cleanFacts;
    if (existing?.facts && cleanFacts && !existing.facts.includes(cleanFacts)) {
      mergedFacts = `${existing.facts}\n${cleanFacts}`;
    }
    const boundedFacts =
      mergedFacts.length > BRAIN_MAX_PAGE_CONTEXT_CHARS
        ? mergedFacts.slice(-BRAIN_MAX_PAGE_CONTEXT_CHARS)
        : mergedFacts;
    return {
      url,
      title: title || existing?.title || url,
      facts: boundedFacts,
      updatedAt: Date.now(),
    };
  }

  private buildPageEventCapturePatch(rawValue: unknown): Partial<BrainBody> | null {
    const parsed = interactionPageEventSchema.safeParse(rawValue);
    const event = parsed.success ? parsed.data : null;
    const lastTs = this.body?.lastVisualCaptureTimestamp ?? 0;
    const cooldownElapsed = Boolean(
      event && event.timestamp - lastTs >= BRAIN_VISUAL_CAPTURE_COOLDOWN_MS,
    );
    const isIdle =
      !this.isBusy() &&
      !this.body?.activeVisualCapture &&
      (this.body?.llmMode ?? 'idle') === 'idle';
    const isEligible = Boolean(!this.body?.isSuspended && isIdle && event && cooldownElapsed);
    let patch: Partial<BrainBody> | null = null;
    if (isEligible && event) {
      const visualSource =
        event.source === 'assisted'
          ? 'assisted_visual'
          : event.kind === 'scroll'
            ? 'user_scroll'
            : 'page_load';
      const resolvedTitle =
        event.title || this.body?.navigationSession?.currentTitle || event.url;
      patch = this.buildStartVisualCapturePatch(
        event.url,
        resolvedTitle,
        this.body?.navigationSession?.currentTabId ?? null,
        visualSource,
        event.kind,
      );
    }
    return patch;
  }

  private buildViewportStateWithElements(
    url: string,
    elements: Array<{ label: string; kind: string; x: number; y: number }>,
    now: number,
  ): NavigationViewportState {
    const prev = this.body?.navigationSession?.viewportState;
    const viewport = prev?.viewport ?? { width: 0, height: 0 };
    const enriched = elements.map((el) => ({
      ...el,
      ...(viewport.width > 0 ? { px: Math.round((el.x / 1000) * viewport.width) } : {}),
      ...(viewport.height > 0 ? { py: Math.round((el.y / 1000) * viewport.height) } : {}),
    }));
    return {
      url,
      tabId: this.body?.navigationSession?.currentTabId ?? prev?.tabId ?? null,
      viewport,
      scrollX: prev?.scrollX ?? 0,
      scrollY: prev?.scrollY ?? 0,
      maxScrollX: prev?.maxScrollX ?? 0,
      maxScrollY: prev?.maxScrollY ?? 0,
      elements: enriched,
      updatedAt: now,
    };
  }

  private buildPageSummaryLlmResponsePatch(rawText: string): Partial<BrainBody> {
    const meta = this.body?.pendingPageSummaryMeta;
    const parsed = parseBrainAnalysisResponse(rawText);
    const summaryText = parsed.facts || parsed.spoken;
    let patch: Partial<BrainBody> = {
      llmMode: 'idle',
      pendingPageSummaryMeta: null,
    };
    if (meta && summaryText) {
      const now = Date.now();
      const updatedDialogs = this.appendAssistantDialog(parsed.spoken);
      const updatedContext = this.mergePageContext(meta.url, meta.title, summaryText);
      const nextViewportState = this.buildViewportStateWithElements(meta.url, parsed.elements, now);
      const nextSession = this.body?.navigationSession
        ? { ...this.body.navigationSession, viewportState: nextViewportState, updatedAt: now }
        : null;
      const resultArgs =
        meta.source === 'user_scroll' ? { url: meta.url, source: 'user' } : { url: meta.url };
      const visualSource = meta.source ?? 'page_load';
      const autoFilterPatch = this.buildAutoFilterTriggerPatch(meta, nextViewportState, now);
      patch = {
        llmMode: 'idle',
        pendingPageSummaryMeta: null,
        lastPageContext: updatedContext,
        ...(nextSession ? { navigationSession: nextSession } : {}),
        pendingNavigationSetSession: { viewportState: nextViewportState },
        pendingEmbeddingsIndex: {
          url: meta.url,
          title: meta.title,
          facts: updatedContext.facts,
          tabId: this.body?.navigationSession?.currentTabId ?? null,
          timestamp: now,
        },
        recentDialogs: updatedDialogs,
        pendingCompletedResult: {
          requestId: meta.callId,
          purpose: BRAIN_PAGE_LOAD_SUMMARY_PURPOSE,
          tool: meta.tool ?? 'capture_visible',
          args: resultArgs,
          result: { title: meta.title, url: meta.url, elements: nextViewportState.elements },
          summary: summaryText,
          ...(parsed.spoken ? { spokenSummary: parsed.spoken } : {}),
          isReadAnalysis: true,
          visualSource,
          isNavigationAction: false,
          timestamp: now,
        },
        ...autoFilterPatch,
      };
    }
    return patch;
  }

  private buildStorageStepSettledPatch(
    activeTurn: BrainTurnPayload,
    activeCall: BrainToolCallDispatch,
    outcome: { ok: boolean; summary: string; data: Record<string, unknown> },
  ): Partial<BrainBody> {
    const remainingQueue = [...(this.body?.pendingStorageQueue ?? [])];
    const nextCall = remainingQueue.shift() ?? null;
    const isReadOnly = isBrainReadOnlyTool(activeCall.tool, this.body?.domainTools);
    const hasPresentableOutput = isReadOnly || !outcome.ok;
    const summaryData: BrainStepResultSummary = {
      tool: activeCall.tool,
      args: activeCall.args,
      result: outcome.data,
      summary: outcome.summary,
      isReadAnalysis: hasPresentableOutput,
      isNavigationAction: false,
    };
    return {
      activeStorageCall: nextCall,
      pendingStorageQueue: remainingQueue,
      lastStepResult: summaryData,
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
      pendingTaskPlannerRecordResult: {
        taskId: activeTurn.turnId,
        stepId: activeCall.stepId,
        action: activeCall.tool,
        ok: outcome.ok,
        summary: outcome.summary,
        data: outcome.data,
        hasPresentableOutput,
      },
    };
  }

  private buildIncomingTurnPatch(turn: BrainTurnPayload): Partial<BrainBody> {
    const lang = turn.language?.trim() || this.body?.language || BRAIN_DEFAULT_LANGUAGE;
    const updatedDialogs = this.mergeTurnDialogs(turn);
    const busy = this.isBusy();
    const queue = [...(this.body?.pendingTurnQueue ?? [])];
    const hasTools = flattenBrainDomainTools(this.body?.domainTools).length > 0;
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
          ? { pendingToolsFetch: { events: [...BRAIN_DOMAIN_TOOL_EVENTS], timestamp: Date.now() } }
          : {}),
      };
    }

    return {
      language: lang,
      ...(turn.requirements ? { lastRequirements: turn.requirements } : {}),
      recentDialogs: updatedDialogs,
      ...executionPatch,
    };
  }

  private buildTaskContextAnalyzePayload(turn: BrainTurnPayload): TaskContextAnalyzePayload {
    const now = Date.now();
    return {
      taskId: turn.turnId,
      goal: turn.userMessage,
      slots: [
        {
          key: 'domainTools',
          value: this.body?.domainTools ?? {},
          updatedAt: now,
          required: false,
        },
        {
          key: 'navigationSession',
          value: this.body?.navigationSession ?? null,
          updatedAt: now,
          required: false,
        },
      ],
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
      activeNavigationStep: null,
      activeStorageCall: null,
      pendingStorageQueue: [],
      lastStepResult: null,
      activeVisualCapture: null,
      pendingPageSummaryMeta: null,
      pendingTaskPlannerRecordResult: null,
      ...(shouldSearchMemory
        ? {
            pendingEmbeddingsEmbed: {
              requestId: turn.turnId,
              text: query,
              role: 'query' as const,
            },
          }
        : { pendingTaskContextAnalyze: analyzePayload }),
    };
  }

  private buildStartPlanPatch(
    turn: BrainTurnPayload,
    planRound: number = 1,
    priorStepResults: TaskStepResult[] = [],
  ): Partial<BrainBody> {
    const lang = turn.language?.trim() || this.body?.language || BRAIN_DEFAULT_LANGUAGE;
    const currentUrl = this.body?.navigationSession?.currentUrl ?? '';
    const hasHttpPage = Boolean(currentUrl && /^https?:\/\//i.test(currentUrl));
    const hasValidHash = hasValidBrainActionHash(
      this.body?.activeActionHash,
      this.body?.activeActionHashExpiresAt,
    );
    const tools = hasValidHash
      ? resolveBrainToolsForLlm(this.body?.domainTools, hasHttpPage)
      : [];
    const systemInstruction = buildBrainPlanSystemInstruction(tools, lang);
    const promptPriorResults = priorStepResults.map((item) => ({
      action: item.action,
      ok: item.ok,
      summary: item.summary,
      ...(item.data ? { data: item.data } : {}),
    }));
    const activePageContext = this.resolveMatchingPageContext(currentUrl);
    const prompt = buildBrainPlanPrompt({
      turn,
      navigationSession: this.body?.navigationSession,
      activePageContext,
      matchedVisitedPages: this.body?.matchedVisitedPages,
      recentDialogs: this.body?.recentDialogs,
      priorStepResults: promptPriorResults,
    });
    return {
      llmMode: 'turn_plan',
      taskPhase: 'planning',
      planRound,
      priorStepResults,
      pendingLlmInfer: {
        prompt,
        intent: LlmIntent.TOOLING,
        systemInstruction,
        language: lang,
        tools,
        useFreshClone: true,
        omitResponseConstraintInput: true,
      },
    };
  }

  private buildEmptyPlanPatch(turn: BrainTurnPayload): Partial<BrainBody> {
    const priorResults = this.body?.priorStepResults ?? [];
    let patch: Partial<BrainBody>;
    if (priorResults.length > 0) {
      patch = {
        llmMode: 'idle',
        taskPhase: 'interpreting',
        priorStepResults: [],
        pendingTaskInterpreterEvaluate: {
          taskId: turn.turnId,
          goal: turn.userMessage,
          results: priorResults,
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

  private buildEmptyPlannerFailurePatch(turn: BrainTurnPayload): Partial<BrainBody> {
    const nextPatch = this.buildIdleOrNextTurnPatch();
    return {
      ...nextPatch,
      pendingFailedResult: {
        requestId: turn.turnId,
        operation: 'plan_turn',
        message: 'Empty planner response without tool call.',
        timestamp: Date.now(),
      },
    };
  }

  private buildNonEmptyPlanPatch(turn: BrainTurnPayload, rawText: string): Partial<BrainBody> {
    const flatTools = flattenBrainDomainTools(this.body?.domainTools);
    const toolNames = flatTools.map((t) => t.name);
    const authorized = new Set(toolNames);
    const actions = parseBrainPlannedActions(rawText, authorized);
    const currentRound = this.body?.planRound ?? 1;
    const hasValidHash = hasValidBrainActionHash(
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
        return mapBrainActionToTaskStep(
          action,
          index,
          turn.turnId,
          this.body?.domainTools,
          prevTool,
          currentRound,
        );
      });
      const filterContinuation = this.buildAssistedFilterContinuation(turn, steps);
      patch = {
        llmMode: 'idle',
        taskPhase: 'executing',
        activeActionHash: null,
        activeActionHashExpiresAt: null,
        ...(filterContinuation ? { pendingAssistedFilterContinuation: filterContinuation } : {}),
        pendingTaskPlannerCommit: {
          taskId: turn.turnId,
          goal: turn.userMessage,
          steps,
        },
      };
    }

    return patch;
  }

  private buildAssistedFilterContinuation(
    turn: BrainTurnPayload,
    steps: TaskStep[],
  ): BrainAssistedFilterContinuation | null {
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
    const hasNavOrClick = steps.some(
      (step) =>
        isBrainNavigationTool(step.action, this.body?.domainTools) ||
        step.action === 'page.click_at',
    );
    const canStage = Boolean(
      !isAlreadyAutoFilter && actionHash && actionHashExpiresAt && hasRequirements && hasNavOrClick,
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
        createdAt: Date.now(),
      };
    }
    return continuation;
  }

  private buildAutoFilterTriggerPatch(
    meta: NonNullable<BrainBody['pendingPageSummaryMeta']>,
    nextViewportState: NavigationViewportState,
    now: number,
  ): Partial<BrainBody> {
    const cont = this.body?.pendingAssistedFilterContinuation ?? null;
    const isEligibleSource = meta.source === 'page_load' || meta.source === 'assisted_visual';
    const isNewUrl = Boolean(meta.url && meta.url !== cont?.sourceUrl);
    const hasElements = nextViewportState.elements.length > 0;
    const hasValidHash = hasValidBrainActionHash(cont?.actionHash, cont?.actionHashExpiresAt);
    const isTurnIdle =
      (!this.body?.taskPhase || this.body.taskPhase === 'idle') &&
      !this.body?.activeNavigationStep &&
      !this.body?.activeStorageCall;
    const canTrigger = Boolean(
      cont &&
        isEligibleSource &&
        isNewUrl &&
        hasElements &&
        hasValidHash &&
        isTurnIdle &&
        !this.body?.isSuspended,
    );
    let patch: Partial<BrainBody> = {};
    if (canTrigger && cont) {
      const filterTurn: BrainTurnPayload = {
        turnId: `${BRAIN_AUTO_FILTER_TURN_PREFIX}${now}`,
        language: cont.language,
        userMessage: cont.userMessage,
        ...(cont.requirements ? { requirements: cont.requirements } : {}),
        planningDirective: BRAIN_AUTO_FILTER_DIRECTIVE,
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
        pendingTaskContextAnalyze: analyzePayload,
      };
    } else if (cont && !hasValidHash) {
      patch = { pendingAssistedFilterContinuation: null };
    }
    return patch;
  }

  private buildPlanParsedPatch(turn: BrainTurnPayload, rawText: string): Partial<BrainBody> {
    let patch: Partial<BrainBody>;
    if (rawText.trim().length === 0) {
      patch = this.buildEmptyPlannerFailurePatch(turn);
    } else {
      patch = this.buildNonEmptyPlanPatch(turn, rawText);
    }
    return patch;
  }

  private buildDispatchBatchPatch(turn: BrainTurnPayload, steps: TaskStep[]): Partial<BrainBody> {
    const navStep = steps.find((step) => isBrainNavigationTool(step.action, this.body?.domainTools));
    const sessionTabId = this.body?.navigationSession?.currentTabId;
    const storageDispatches: BrainToolCallDispatch[] = [];
    for (const step of steps) {
      if (!isBrainNavigationTool(step.action, this.body?.domainTools)) {
        const desc = findBrainToolDescriptor(step.action, this.body?.domainTools);
        const domain =
          desc?.domain && desc.domain !== 'navigation' ? desc.domain : 'interaction-page';
        const event = BRAIN_DOMAIN_CALL_EVENT_MAP[domain];
        const resolvedArgs =
          domain === 'interaction-page' &&
          typeof step.args.tabId !== 'number' &&
          typeof sessionTabId === 'number'
            ? { ...step.args, tabId: sessionTabId }
            : step.args;
        storageDispatches.push({
          callId: step.id,
          stepId: step.id,
          domain,
          event,
          tool: step.action,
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
      ...(navStep
        ? {
            activeNavigationStep: {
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
        ? {
            activeStorageCall: promoted,
            pendingStorageQueue: queue,
          }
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
      activeNavigationStep: null,
      activeStorageCall: null,
      pendingStorageQueue: [],
      pendingTurnQueue: remaining,
      pendingTaskPlannerRecordResult: null,
    };
    return nextTurn ? { ...resetPatch, ...this.buildStartContextPatch(nextTurn) } : resetPatch;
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
      const prompt = buildBrainSynthesisPrompt({
        goal: payload.goal,
        combinedSummary: payload.combinedSummary,
        navigationSession: this.body?.navigationSession ?? null,
        results: payload.results as Array<Record<string, unknown>>,
        ...(this.body?.lastRequirements ? { requirements: this.body.lastRequirements } : {}),
        ...(priorPageContext ? { priorPageContext } : {}),
      });
      const systemInstruction = buildBrainSynthesisSystemInstruction(lang);
      const intent = activeTurn.reasoning ? LlmIntent.REASONING : LlmIntent.CONVERSATIONAL;
      patch = {
        llmMode: activeTurn.reasoning ? 'reasoning' : 'synthesis',
        pendingLlmInfer: {
          prompt,
          intent,
          systemInstruction,
          language: lang,
          responseConstraint: BRAIN_ANALYSIS_RESPONSE_JSON_SCHEMA,
          useFreshClone: true,
          omitResponseConstraintInput: true,
        },
      };
    }

    return patch;
  }

  private isBusy(): boolean {
    return Boolean(
      (this.body?.taskPhase && this.body.taskPhase !== 'idle') ||
        (this.body?.llmMode && this.body.llmMode !== 'idle') ||
        this.body?.activeNavigationStep ||
        this.body?.activeStorageCall,
    );
  }

  private collectCancellableCallIds(): string[] {
    const existing = [...(this.body?.cancelledCallIds ?? [])];
    const active = this.body?.activeStorageCall;
    if (active && !existing.includes(active.callId)) {
      existing.push(active.callId);
    }
    return existing.slice(-24);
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

  private appendAssistantDialog(spoken?: string): BrainDialogEntry[] {
    const clean = (spoken ?? '').trim();
    const base = [...(this.body?.recentDialogs ?? [])];
    if (clean) {
      base.push({ role: 'assistant', text: clean });
    }
    return base.slice(-MAX_BRAIN_RECENT_DIALOGS);
  }

  @onStorageChanged(BRAIN_STORAGE_EVENTS.USER_DATA_RESULT)
  private onUserDataResult(signal: Signal): void {
    this.handleStorageOutcomeSignal(signal, false);
  }

  @onStorageChanged(BRAIN_STORAGE_EVENTS.USER_DATA_ERROR)
  private onUserDataError(signal: Signal): void {
    this.handleStorageOutcomeSignal(signal, true);
  }

  @onStorageChanged(BRAIN_STORAGE_EVENTS.INTERACTION_PAGE_RESULT)
  private onInteractionPageResult(signal: Signal): void {
    this.handleStorageOutcomeSignal(signal, false);
  }

  @onStorageChanged(BRAIN_STORAGE_EVENTS.INTERACTION_PAGE_ERROR)
  private onInteractionPageError(signal: Signal): void {
    this.handleStorageOutcomeSignal(signal, true);
  }

  @onStorageChanged(BRAIN_STORAGE_EVENTS.INTERACTION_PAGE_EVENT)
  private onInteractionPageEvent(signal: Signal): void {
    const patch = this.buildPageEventCapturePatch(signal?.value);
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  @onStorageChanged(BRAIN_STORAGE_EVENTS.SIDE_PANEL_RESULT)
  private onSidePanelResult(signal: Signal): void {
    this.handleStorageOutcomeSignal(signal, false);
  }

  @onStorageChanged(BRAIN_STORAGE_EVENTS.NAVIGATION_TOOLS)
  private onNavigationToolsChanged(signal: Signal): void {
    this.applyDomainToolsCatalog(signal);
  }

  @onStorageChanged(BRAIN_STORAGE_EVENTS.USER_DATA_TOOLS)
  private onUserDataToolsChanged(signal: Signal): void {
    this.applyDomainToolsCatalog(signal);
  }

  @onStorageChanged(BRAIN_STORAGE_EVENTS.INTERACTION_PAGE_TOOLS)
  private onInteractionPageToolsChanged(signal: Signal): void {
    this.applyDomainToolsCatalog(signal);
  }

  @onStorageChanged(BRAIN_STORAGE_EVENTS.SIDE_PANEL_TOOLS)
  private onSidePanelToolsChanged(signal: Signal): void {
    this.applyDomainToolsCatalog(signal);
  }

  @onStorageChanged(BRAIN_STORAGE_EVENTS.SIDE_PANEL_ERROR)
  private onSidePanelError(signal: Signal): void {
    this.handleStorageOutcomeSignal(signal, true);
  }

  @onStorageChanged(BRAIN_STORAGE_EVENTS.CONFIRMATION_RESPONSE)
  private onConfirmationResponse(signal: Signal): void {
    const raw = (signal?.value ?? {}) as {
      taskId?: string;
      confirmationId?: string;
      approved?: boolean;
      reason?: string;
    };
    const hasIds = Boolean(raw.taskId && raw.confirmationId);
    if (hasIds) {
      const taskId = raw.taskId as string;
      const confirmationId = raw.confirmationId as string;
      const patch: Partial<BrainBody> =
        raw.approved === true
          ? { pendingTaskPlannerConfirm: { taskId, confirmationId } }
          : {
              pendingTaskPlannerReject: {
                taskId,
                confirmationId,
                reason: raw.reason ?? 'rejected_by_user',
              },
            };
      this.updateDisposition(patch);
    }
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

  @onDispositionPresent<{ events: string[]; timestamp: number }>('pendingToolsFetch')
  private onPendingToolsFetchPresent(payload: { events: string[] }): void {
    this.pulse(CommunicationSignalType.GET, { events: payload.events });
  }

  @onDispositionPresent<Record<string, unknown>>('pendingLlmInfer')
  private onPendingLlmInferPresent(payload: Record<string, unknown>): void {
    this.pulse(LlmSignalType.INFER, payload);
  }

  @onDispositionPresent<{ reason: string; timestamp: number }>('pendingLlmCancel')
  private onPendingLlmCancelPresent(_payload: { reason: string }): void {
    this.pulse(LlmSignalType.CANCEL, {});
  }

  @onDispositionPresent<TaskContextAnalyzePayload>('pendingTaskContextAnalyze')
  private onPendingTaskContextAnalyzePresent(payload: TaskContextAnalyzePayload): void {
    this.pulse(TaskContextSignalType.ANALYZE, payload);
  }

  @onDispositionPresent<TaskContextProvidePayload>('pendingTaskContextProvide')
  private onPendingTaskContextProvidePresent(payload: TaskContextProvidePayload): void {
    this.pulse(TaskContextSignalType.PROVIDE, payload);
  }

  @onDispositionPresent<{ timestamp: number }>('pendingTaskContextReset')
  private onPendingTaskContextResetPresent(_payload: { timestamp: number }): void {
    this.pulse(TaskContextSignalType.RESET, {});
  }

  @onDispositionPresent<TaskPlannerCommitPayload>('pendingTaskPlannerCommit')
  private onPendingTaskPlannerCommitPresent(payload: TaskPlannerCommitPayload): void {
    this.pulse(TaskPlannerSignalType.COMMIT, payload);
  }

  @onDispositionPresent<TaskPlannerRecordResultPayload>('pendingTaskPlannerRecordResult')
  private onPendingTaskPlannerRecordResultPresent(payload: TaskPlannerRecordResultPayload): void {
    this.pulse(TaskPlannerSignalType.RECORD_RESULT, payload);
  }

  @onDispositionPresent<TaskPlannerCancelPayload>('pendingTaskPlannerCancel')
  private onPendingTaskPlannerCancelPresent(payload: TaskPlannerCancelPayload): void {
    this.pulse(TaskPlannerSignalType.CANCEL, payload);
  }

  @onDispositionPresent<TaskPlannerConfirmPayload>('pendingTaskPlannerConfirm')
  private onPendingTaskPlannerConfirmPresent(payload: TaskPlannerConfirmPayload): void {
    this.pulse(TaskPlannerSignalType.CONFIRM, payload);
  }

  @onDispositionPresent<TaskPlannerRejectPayload>('pendingTaskPlannerReject')
  private onPendingTaskPlannerRejectPresent(payload: TaskPlannerRejectPayload): void {
    this.pulse(TaskPlannerSignalType.REJECT, payload);
  }

  @onDispositionPresent<TaskInterpreterEvaluatePayload>('pendingTaskInterpreterEvaluate')
  private onPendingTaskInterpreterEvaluatePresent(payload: TaskInterpreterEvaluatePayload): void {
    this.pulse(TaskInterpreterSignalType.EVALUATE, payload);
  }

  @onDispositionPresent<TaskInterpreterParsePayload>('pendingTaskInterpreterParse')
  private onPendingTaskInterpreterParsePresent(payload: TaskInterpreterParsePayload): void {
    this.pulse(TaskInterpreterSignalType.PARSE, payload);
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

  @onDispositionPresent<EmbeddingsEmbedPayload>('pendingEmbeddingsEmbed')
  private onPendingEmbeddingsEmbedPresent(payload: EmbeddingsEmbedPayload): void {
    this.pulse(EmbeddingsSignalType.EMBED, payload);
  }

  @onDispositionPresent<EmbeddingsIndexPayload>('pendingEmbeddingsIndex')
  private onPendingEmbeddingsIndexPresent(payload: EmbeddingsIndexPayload): void {
    this.pulse(EmbeddingsSignalType.INDEX, payload);
  }

  @onDispositionPresent<EmbeddingSearchQueryPayload>('pendingEmbeddingSearchQuery')
  private onPendingEmbeddingSearchQueryPresent(payload: EmbeddingSearchQueryPayload): void {
    this.pulse(EmbeddingSearchSignalType.QUERY, payload);
  }

  @onDispositionPresent<{ event: string; value: Record<string, unknown> }>('pendingStorageDispatch')
  private onPendingStorageDispatchPresent(payload: {
    event: string;
    value: Record<string, unknown>;
  }): void {
    this.pulse(CommunicationSignalType.SET, payload);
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

  @onDispositionPresent<NavigationCancelledResult>('pendingCancelledResult')
  private onPendingCancelledResultPresent(payload: NavigationCancelledResult): void {
    this.pulse(SignalType.CANCELLED, payload);
  }

  @onDispositionPresent<BrainFailedResult>('pendingFailedResult')
  private onPendingFailedResultPresent(payload: BrainFailedResult): void {
    this.pulse(SignalType.FAILED, payload);
  }
}

export default OffscreenBrainUca;
