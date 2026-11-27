import {
  type Cooky,
  type Disposition,
  type Signal,
  Uca,
  onDispositionChanged,
} from '@christian-marino-alvarez/uca-core';
import { onStorageChanged } from '@nhiko/capability-communication/decorators';
import { pageMapSchema } from '@nhiko/capability-interaction-page/schema';
import type { PageMap } from '@nhiko/capability-interaction-page/types';
import {
  Communication,
  DataType as CommunicationDataType,
  SignalType as CommunicationSignalType,
} from '@nhiko/capability-communication/engine/offscreen';
import {
  DataType as LlmDataType,
  LlmIntent,
  LlmRoutingPolicy,
  SignalType as LlmSignalType,
} from '@nhiko/uca-llm/constants';
import { OffscreenLlmUca } from '@nhiko/uca-llm/engine/offscreen';
import {
  DataType,
  DEFAULT_DISPATCHER_BODY,
  DISPATCHER_DEFAULT_LANGUAGE,
  DISPATCHER_EVALUATE_TURN_PURPOSE,
  DISPATCHER_NOOP_TOOL_NAME,
  DISPATCHER_PAGE_LOAD_SUMMARY_PURPOSE,
  DISPATCHER_PAGE_SUMMARY_MAX_TOKENS,
  DISPATCHER_PAGE_SUMMARY_SYSTEM_INSTRUCTION,
  DISPATCHER_STORAGE_EVENTS,
  DISPATCHER_UCA_ID,
  MAX_DISPATCHER_QUEUE,
  SignalType,
} from '../constants.mjs';
import {
  DISPATCHER_PAGE_SUMMARY_RESPONSE_JSON_SCHEMA,
  buildAutoPageMapSummaryPrompt,
  buildDispatcherGroundingText,
  buildDispatcherPageSummaryPrompt,
  buildDispatcherSystemInstruction,
  buildDispatcherToolCallJsonSchema,
  buildDispatcherTurnPrompt,
  dispatcherCancelPayloadSchema,
  dispatcherCompletedResultSchema,
  dispatcherDispatchPayloadSchema,
  dispatcherFailedResultSchema,
  dispatcherToolNameSchema,
  isInteractionPageTool,
  isPersistenceTool,
  isUserDataTool,
  parseDispatcherPageSummaryResponse,
  parseSelectedDispatcherToolCall,
  resolveDeterministicFastPath,
  resolveDispatcherTargetEvent,
  resolveDispatcherTools,
  resolveScopedDispatcherTools,
  shouldSummarizeInteractionPageResult,
  summarizeDispatcherResultPayload,
} from '../schema.mjs';
import type {
  DispatcherActiveCall,
  DispatcherBody,
  DispatcherDispatchPayload,
} from '../types.mjs';

export class OffscreenDispatcherUca extends Uca<DispatcherBody> {
  public static readonly __ID__: string = DISPATCHER_UCA_ID;
  public static readonly AIM: string =
    'Stateless WebMCP executor for real-estate UserData tools with deterministic fast-paths and isolated single-shot LLM planning';

  public static override disposition: Disposition<DispatcherBody> = {
    aim: {
      description: OffscreenDispatcherUca.AIM,
      body: {
        ...DEFAULT_DISPATCHER_BODY,
        pendingDispatchQueue: [],
      },
    },
    reactTo: [
      SignalType.DISPATCH,
      SignalType.CANCEL,
      LlmSignalType.STATUS,
      LlmSignalType.SESSION_CREATED,
      LlmSignalType.RESPONSE,
      LlmSignalType.ERROR,
      CommunicationSignalType.CHANGED,
      CommunicationSignalType.SET_COMPLETED,
    ],
    inputs: [
      {
        signal: SignalType.DISPATCH,
        type: DataType.DISPATCH_PAYLOAD,
        schema: dispatcherDispatchPayloadSchema,
        description: 'Execute a UserData tool request from Assistant',
        handler: OffscreenDispatcherUca.prototype.handleDispatch,
      },
      {
        signal: SignalType.CANCEL,
        type: DataType.CANCEL_PAYLOAD,
        schema: dispatcherCancelPayloadSchema,
        description: 'Cancel active Dispatcher inference or non-persistence calls',
        handler: OffscreenDispatcherUca.prototype.handleCancel,
      },
      {
        signal: LlmSignalType.STATUS,
        type: LlmDataType.STATUS_RESULT,
        description: 'Track remote Firebase AI readiness on isolated Dispatcher LLM',
        handler: OffscreenDispatcherUca.prototype.handleLlmStatus,
      },
      {
        signal: LlmSignalType.SESSION_CREATED,
        type: LlmDataType.SESSION_CREATED_RESULT,
        description: 'Mark isolated Dispatcher LLM bridge ready',
        handler: OffscreenDispatcherUca.prototype.handleLlmSessionCreated,
      },
      {
        signal: LlmSignalType.RESPONSE,
        type: LlmDataType.RESPONSE_RESULT,
        description: 'Parse constructed UserData tool call and dispatch to Engine',
        handler: OffscreenDispatcherUca.prototype.handleLlmResponse,
      },
      {
        signal: LlmSignalType.ERROR,
        type: LlmDataType.ERROR_RESULT,
        description: 'Propagate Dispatcher inference failure back to Assistant',
        handler: OffscreenDispatcherUca.prototype.handleLlmError,
      },
      {
        signal: CommunicationSignalType.CHANGED,
        type: CommunicationDataType.CHANGED_PAYLOAD,
        description: 'Listen for EngineUserDataUca outcomes on Session Storage',
        handler: OffscreenDispatcherUca.prototype.handleCommunicationChanged,
      },
    ],
    outputs: [
      {
        signal: SignalType.COMPLETED,
        type: DataType.COMPLETED_RESULT,
        schema: dispatcherCompletedResultSchema,
        description: 'Emit completed UserData tool outcome back to Assistant',
      },
      {
        signal: SignalType.FAILED,
        type: DataType.FAILED_RESULT,
        schema: dispatcherFailedResultSchema,
        description: 'Emit UserData planning or execution failure back to Assistant',
      },
      {
        signal: LlmSignalType.CONFIGURE,
        type: LlmDataType.CONFIGURE_PAYLOAD,
        description: 'Configure isolated OffscreenLlmUca as remote-only Firebase AI',
      },
      {
        signal: LlmSignalType.INFER,
        type: LlmDataType.INFER_PAYLOAD,
        description: 'Request stateless single-shot tool inference from isolated OffscreenLlmUca',
      },
      {
        signal: LlmSignalType.CANCEL,
        type: LlmDataType.CANCEL_PAYLOAD,
        description: 'Cancel active Dispatcher LLM inference',
      },
      {
        signal: CommunicationSignalType.SET,
        type: CommunicationDataType.SET_PAYLOAD,
        description: 'Publish user-data.call command to Engine via Session Storage',
      },
    ],
  };

  public constructor(id: string = OffscreenDispatcherUca.__ID__) {
    super(id);
  }

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Communication, { source: `${this.id}:${Communication.__ID__}` }),
      this.addToCatalog(OffscreenLlmUca, { source: `${this.id}:${OffscreenLlmUca.__ID__}` }),
    ];
  }

  protected override onReady(): void {
    this.updateDisposition({
      llmConfigureEventId: (this.body?.llmConfigureEventId ?? 0) + 1,
    });
  }

  private handleDispatch(signal: Signal): void {
    const parsed = dispatcherDispatchPayloadSchema.safeParse(signal?.value);
    if (parsed.success) {
      const rawPayload = parsed.data;
      const hasExplicitTools = rawPayload.context.tools.length > 0;
      const hasAimField =
        typeof rawPayload.context.context.aim === 'string' &&
        rawPayload.context.context.aim.trim().length > 0;
      const hasActivePage =
        typeof rawPayload.context.context.activePageTitle === 'string' &&
        rawPayload.context.context.activePageTitle.trim().length > 0;
      const scopedIncomingTools =
        !hasExplicitTools && hasAimField && hasActivePage
          ? resolveDispatcherTools(undefined, rawPayload.language).filter((tool) =>
              isInteractionPageTool(tool.name),
            )
          : rawPayload.context.tools;
      const payload: DispatcherDispatchPayload = {
        ...rawPayload,
        context: {
          ...rawPayload.context,
          tools: scopedIncomingTools,
        },
      };
      const isBusy = Boolean(
        this.body?.activeDispatch ||
          this.body?.activeToolCall ||
          this.body?.pendingPageSummaryResult,
      );

      if (isBusy) {
        const existingQueue = [...(this.body?.pendingDispatchQueue ?? [])];
        const boundedQueue =
          existingQueue.length >= MAX_DISPATCHER_QUEUE
            ? [...existingQueue.slice(-(MAX_DISPATCHER_QUEUE - 1)), payload]
            : [...existingQueue, payload];
        this.updateDisposition({
          autoSummarizeEnabled: true,
          pendingDispatchQueue: boundedQueue,
        });
      } else {
        this.updateDisposition({
          autoSummarizeEnabled: true,
          ...this.buildStartDispatchPatch(payload, [...(this.body?.pendingDispatchQueue ?? [])]),
        });
      }
    } else {
      this.updateDisposition({
        pendingFailedResult: {
          operation: 'dispatcher.dispatch',
          message: parsed.error.message,
          timestamp: Date.now(),
        },
        failedEventId: (this.body?.failedEventId ?? 0) + 1,
      });
    }
  }

  private handleCancel(signal: Signal): void {
    const parsed = dispatcherCancelPayloadSchema.safeParse(signal?.value);
    const preservePersistence = Boolean(parsed.success && parsed.data?.preservePersistence);
    const isPipClosedCancel = Boolean(parsed.success && parsed.data?.reason === 'pip-closed');
    const activeDispatch = this.body?.activeDispatch;
    const activeToolCall = this.body?.activeToolCall;
    const keepActiveDispatch = Boolean(
      preservePersistence &&
        activeDispatch &&
        (isPersistenceTool(activeDispatch.purpose) ||
          activeDispatch.purpose === DISPATCHER_EVALUATE_TURN_PURPOSE),
    );
    const keepActiveCall = Boolean(
      preservePersistence && activeToolCall && isPersistenceTool(activeToolCall.tool),
    );
    const remainingQueue = preservePersistence
      ? (this.body?.pendingDispatchQueue ?? []).filter(
          (item) =>
            isPersistenceTool(item.purpose) || item.purpose === DISPATCHER_EVALUATE_TURN_PURPOSE,
        )
      : [];
    const shouldCancelLlm = Boolean(activeDispatch && !keepActiveDispatch);

    if (keepActiveDispatch || keepActiveCall) {
      this.updateDisposition({
        pendingDispatchQueue: remainingQueue,
      });
    } else if (remainingQueue.length > 0) {
      const [nextPayload, ...restQueue] = remainingQueue;
      this.updateDisposition({
        activeDispatch: null,
        activeToolCall: null,
        ...(isPipClosedCancel
          ? {
              autoSummarizeEnabled: false,
              pendingAutoPageMap: null,
              lastAssistantSpeech: null,
              lastUserMessage: null,
            }
          : {}),
        ...(shouldCancelLlm ? { llmCancelEventId: (this.body?.llmCancelEventId ?? 0) + 1 } : {}),
        ...this.buildStartDispatchPatch(nextPayload, restQueue),
      });
    } else {
      this.updateDisposition({
        activeDispatch: null,
        activeToolCall: null,
        pendingPageSummaryResult: null,
        pendingDispatchQueue: [],
        ...(isPipClosedCancel
          ? {
              autoSummarizeEnabled: false,
              pendingAutoPageMap: null,
              lastAssistantSpeech: null,
              lastUserMessage: null,
            }
          : {}),
        ...(shouldCancelLlm ? { llmCancelEventId: (this.body?.llmCancelEventId ?? 0) + 1 } : {}),
      });
    }
  }

  private handleLlmStatus(signal: Signal): void {
    const payload = signal?.value as { status?: string } | undefined;
    if (payload?.status === 'ready' && !this.body?.llmSessionReady) {
      const isBusy = Boolean(
        this.body?.activeDispatch ||
          this.body?.activeToolCall ||
          this.body?.pendingPageSummaryResult,
      );
      const pendingMap = this.body?.pendingAutoPageMap;
      const shouldDrainAutoMap = Boolean(
        this.body?.autoSummarizeEnabled && pendingMap && !isBusy,
      );
      this.updateDisposition({
        llmSessionReady: true,
        ...(shouldDrainAutoMap && pendingMap ? this.buildAutoPageSummaryPatch(pendingMap) : {}),
      });
    }
  }

  private handleLlmSessionCreated(_signal: Signal): void {
    this.updateDisposition({
      llmSessionReady: true,
    });
  }

  private handleLlmResponse(signal: Signal): void {
    const activeDispatch = this.body?.activeDispatch;
    const pendingSummary = this.body?.pendingPageSummaryResult;
    const text = (signal?.value as { text?: string } | undefined)?.text ?? '';

    if (pendingSummary) {
      const fallbackSummary = summarizeDispatcherResultPayload(
        pendingSummary.call.tool,
        pendingSummary.result,
      );
      const parsedSummary = parseDispatcherPageSummaryResponse(text, fallbackSummary);
      const nextPatch = this.buildAdvanceQueuePatch();
      this.updateDisposition({
        ...nextPatch,
        pendingPageSummaryResult: null,
        pendingCompletedResult: {
          callId: pendingSummary.call.callId,
          requestId: pendingSummary.call.requestId,
          purpose: pendingSummary.call.purpose,
          tool: pendingSummary.call.tool,
          targetEvent: pendingSummary.call.targetEvent,
          args: pendingSummary.call.args,
          state: pendingSummary.call.state,
          result: pendingSummary.result,
          summary: parsedSummary.facts,
          spokenSummary: parsedSummary.spoken,
          timestamp: Date.now(),
        },
        completedEventId: (this.body?.completedEventId ?? 0) + 1,
      });
    } else if (activeDispatch) {
      const groundingText = buildDispatcherGroundingText(activeDispatch);
      const selected = parseSelectedDispatcherToolCall(
        text,
        activeDispatch.context.tools,
        groundingText,
      );
      console.info('[OffscreenDispatcher] 🤖 llm.response raw:', text);
      console.info(
        '[OffscreenDispatcher] 🛠️ parsed tool:',
        JSON.stringify(selected ? { tool: selected.toolName, args: selected.args } : null),
      );

      if (selected) {
        const isEmptySaveRequirements =
          selected.toolName === 'save_requirements' && Object.keys(selected.args).length === 0;
        if (isEmptySaveRequirements) {
          const nextPatch = this.buildAdvanceQueuePatch();
          this.updateDisposition({
            ...nextPatch,
            pendingCompletedResult: {
              callId: `disp_skip_${Date.now()}`,
              requestId: activeDispatch.requestId,
              purpose: activeDispatch.purpose,
              tool: 'save_requirements',
              targetEvent: DISPATCHER_STORAGE_EVENTS.USER_DATA_CALL,
              args: {},
              state: activeDispatch.context.state,
              result: { skipped: true },
              summary: 'No new requirements to persist.',
              timestamp: Date.now(),
            },
            completedEventId: (this.body?.completedEventId ?? 0) + 1,
          });
        } else {
          this.updateDisposition(
            this.buildStoreCallPatch(activeDispatch, selected.toolName, selected.args),
          );
        }
      } else {
        const isSaveRequirementsOnly =
          activeDispatch.purpose === 'save_requirements' ||
          activeDispatch.context.tools.every((tool) => tool.name === 'save_requirements');
        const isConversationalOptionalTurn =
          isSaveRequirementsOnly ||
          activeDispatch.purpose === DISPATCHER_EVALUATE_TURN_PURPOSE ||
          activeDispatch.context.tools.length > 1;
        const nextPatch = this.buildAdvanceQueuePatch();
        if (isConversationalOptionalTurn) {
          const validatedFallback = dispatcherToolNameSchema.safeParse(
            activeDispatch.context.tools[0]?.name,
          );
          const fallbackTool = isSaveRequirementsOnly
            ? 'save_requirements'
            : validatedFallback.success
              ? validatedFallback.data
              : 'save_requirements';
          this.updateDisposition({
            ...nextPatch,
            pendingCompletedResult: {
              callId: `disp_skip_${Date.now()}`,
              requestId: activeDispatch.requestId,
              purpose: activeDispatch.purpose,
              tool: fallbackTool,
              targetEvent: DISPATCHER_STORAGE_EVENTS.USER_DATA_CALL,
              args: {},
              state: activeDispatch.context.state,
              result: { skipped: true },
              summary: 'No tool action needed for this turn.',
              timestamp: Date.now(),
            },
            completedEventId: (this.body?.completedEventId ?? 0) + 1,
          });
        } else {
          this.updateDisposition({
            ...nextPatch,
            pendingFailedResult: {
              requestId: activeDispatch.requestId,
              purpose: activeDispatch.purpose,
              state: activeDispatch.context.state,
              operation: 'dispatcher.parse-tool',
              message: 'Model response did not match any authorized Dispatcher tool.',
              timestamp: Date.now(),
            },
            failedEventId: (this.body?.failedEventId ?? 0) + 1,
          });
        }
      }
    }
  }

  private handleLlmError(signal: Signal): void {
    const activeDispatch = this.body?.activeDispatch;
    const pendingSummary = this.body?.pendingPageSummaryResult;
    const err = signal?.value as { operation?: string; message?: string } | undefined;
    if (pendingSummary) {
      const nextPatch = this.buildAdvanceQueuePatch();
      this.updateDisposition({
        ...nextPatch,
        pendingPageSummaryResult: null,
        pendingCompletedResult: {
          callId: pendingSummary.call.callId,
          requestId: pendingSummary.call.requestId,
          purpose: pendingSummary.call.purpose,
          tool: pendingSummary.call.tool,
          targetEvent: pendingSummary.call.targetEvent,
          args: pendingSummary.call.args,
          state: pendingSummary.call.state,
          result: pendingSummary.result,
          summary: summarizeDispatcherResultPayload(
            pendingSummary.call.tool,
            pendingSummary.result,
          ),
          timestamp: Date.now(),
        },
        completedEventId: (this.body?.completedEventId ?? 0) + 1,
      });
    } else if (activeDispatch) {
      const nextPatch = this.buildAdvanceQueuePatch();
      this.updateDisposition({
        ...nextPatch,
        pendingFailedResult: {
          requestId: activeDispatch.requestId,
          purpose: activeDispatch.purpose,
          state: activeDispatch.context.state,
          operation: err?.operation ?? 'dispatcher.llm',
          message: err?.message ?? 'Dispatcher inference error',
          timestamp: Date.now(),
        },
        failedEventId: (this.body?.failedEventId ?? 0) + 1,
      });
    }
  }

  private handleCommunicationChanged(signal: Signal): void {
    this.onAssistantListen(signal);
    this.onUserDataSnapshot(signal);
    this.onUserTurnStored(signal);
    this.onUserDataResult(signal);
    this.onUserDataError(signal);
    this.onInteractionPageResult(signal);
    this.onInteractionPageError(signal);
    this.onInteractionPageMap(signal);
  }

  @onStorageChanged(DISPATCHER_STORAGE_EVENTS.ASSISTANT_LISTEN)
  private onAssistantListen(_signal: Signal): void {
    if (!this.body?.autoSummarizeEnabled) {
      this.updateDisposition({
        autoSummarizeEnabled: true,
      });
    }
  }

  @onStorageChanged(DISPATCHER_STORAGE_EVENTS.USER_DATA_SNAPSHOT)
  private onUserDataSnapshot(signal: Signal): void {
    const snap = signal?.value as { requirements?: Record<string, unknown> } | undefined;
    const req = snap?.requirements;
    if (req && typeof req === 'object' && !Array.isArray(req) && Object.keys(req).length > 0) {
      this.updateDisposition({
        latestRequirements: req,
      });
    }
  }

  @onStorageChanged(DISPATCHER_STORAGE_EVENTS.USER_TURN)
  private onUserTurnStored(signal: Signal): void {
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
    const turnRequirements =
      raw.requirements &&
      typeof raw.requirements === 'object' &&
      !Array.isArray(raw.requirements) &&
      Object.keys(raw.requirements).length > 0
        ? raw.requirements
        : undefined;
    if (userMessage.length > 0) {
      const language = raw.language?.trim() || DISPATCHER_DEFAULT_LANGUAGE;
      const activePageTitle = raw.activePageTitle?.trim() || '';
      const allTools = resolveDispatcherTools(undefined, language);
      const turnTools = !activePageTitle
        ? allTools.filter((tool) => isUserDataTool(tool.name))
        : allTools;
      const payload: DispatcherDispatchPayload = {
        requestId: raw.turnId?.trim() || `disp_${Date.now()}`,
        language,
        purpose: DISPATCHER_EVALUATE_TURN_PURPOSE,
        context: {
          context: {
            ...(activePageTitle ? { activePageTitle } : {}),
            ...(raw.previousAssistantQuestion?.trim()
              ? { previousAssistantQuestion: raw.previousAssistantQuestion.trim() }
              : {}),
            userMessage,
            ...(assistantSpeech ? { assistantSpeech } : {}),
          },
          tools: turnTools,
        },
      };
      const turnMemoryPatch: Partial<DispatcherBody> = {
        autoSummarizeEnabled: true,
        lastUserMessage: userMessage,
        ...(assistantSpeech ? { lastAssistantSpeech: assistantSpeech } : {}),
        ...(turnRequirements ? { latestRequirements: turnRequirements } : {}),
      };
      const isBusy = Boolean(
        this.body?.activeDispatch ||
          this.body?.activeToolCall ||
          this.body?.pendingPageSummaryResult,
      );
      if (isBusy) {
        const existingQueue = [...(this.body?.pendingDispatchQueue ?? [])];
        const boundedQueue =
          existingQueue.length >= MAX_DISPATCHER_QUEUE
            ? [...existingQueue.slice(-(MAX_DISPATCHER_QUEUE - 1)), payload]
            : [...existingQueue, payload];
        this.updateDisposition({
          ...turnMemoryPatch,
          pendingDispatchQueue: boundedQueue,
        });
      } else {
        this.updateDisposition({
          ...turnMemoryPatch,
          ...this.buildStartDispatchPatch(payload, [...(this.body?.pendingDispatchQueue ?? [])]),
        });
      }
    }
  }

  @onStorageChanged(DISPATCHER_STORAGE_EVENTS.USER_DATA_RESULT)
  private onUserDataResult(signal: Signal): void {
    const activeCall = this.body?.activeToolCall;
    const value = (signal?.value ?? {}) as Record<string, unknown>;
    if (activeCall && activeCall.targetEvent === DISPATCHER_STORAGE_EVENTS.USER_DATA_CALL) {
      const resultData = value.data as { requirements?: Record<string, unknown> } | undefined;
      const updatedRequirements =
        resultData?.requirements ??
        (value.requirements as Record<string, unknown> | undefined);
      const hasUpdatedRequirements = Boolean(
        updatedRequirements &&
          typeof updatedRequirements === 'object' &&
          !Array.isArray(updatedRequirements) &&
          Object.keys(updatedRequirements).length > 0,
      );
      const nextPatch = this.buildAdvanceQueuePatch();
      this.updateDisposition({
        ...nextPatch,
        ...(hasUpdatedRequirements && updatedRequirements
          ? { latestRequirements: updatedRequirements }
          : {}),
        pendingCompletedResult: {
          callId: activeCall.callId,
          requestId: activeCall.requestId,
          purpose: activeCall.purpose,
          tool: activeCall.tool,
          targetEvent: activeCall.targetEvent,
          args: activeCall.args,
          state: activeCall.state,
          result: value,
          summary: summarizeDispatcherResultPayload(activeCall.tool, value),
          timestamp: Date.now(),
        },
        completedEventId: (this.body?.completedEventId ?? 0) + 1,
      });
    }
  }

  @onStorageChanged(DISPATCHER_STORAGE_EVENTS.USER_DATA_ERROR)
  private onUserDataError(signal: Signal): void {
    const activeCall = this.body?.activeToolCall;
    const value = (signal?.value ?? {}) as { operation?: string; message?: string; error?: string };
    if (activeCall && activeCall.targetEvent === DISPATCHER_STORAGE_EVENTS.USER_DATA_CALL) {
      const nextPatch = this.buildAdvanceQueuePatch();
      this.updateDisposition({
        ...nextPatch,
        pendingFailedResult: {
          callId: activeCall.callId,
          requestId: activeCall.requestId,
          purpose: activeCall.purpose,
          tool: activeCall.tool,
          state: activeCall.state,
          operation: value.operation ?? activeCall.tool,
          message: value.message ?? value.error ?? 'UserData operation failed',
          timestamp: Date.now(),
        },
        failedEventId: (this.body?.failedEventId ?? 0) + 1,
      });
    }
  }

  @onStorageChanged(DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_RESULT)
  private onInteractionPageResult(signal: Signal): void {
    const activeCall = this.body?.activeToolCall;
    const value = (signal?.value ?? {}) as Record<string, unknown>;
    if (activeCall && activeCall.targetEvent === DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_CALL) {
      if (shouldSummarizeInteractionPageResult(activeCall.tool, value)) {
        const language = this.body?.activeDispatch?.language ?? DISPATCHER_DEFAULT_LANGUAGE;
        const summaryPrompt = buildDispatcherPageSummaryPrompt(activeCall.tool, value, language, {
          requirements: this.body?.latestRequirements,
          lastAssistantSpeech: this.body?.lastAssistantSpeech,
          lastUserMessage: this.body?.lastUserMessage,
        });
        this.updateDisposition({
          activeToolCall: null,
          pendingPageSummaryResult: {
            call: activeCall,
            result: value,
            language,
          },
          pendingLlmInferPayload: {
            prompt: summaryPrompt,
            intent: LlmIntent.FAST,
            systemInstruction: DISPATCHER_PAGE_SUMMARY_SYSTEM_INSTRUCTION,
            language,
            maxTokens: DISPATCHER_PAGE_SUMMARY_MAX_TOKENS,
            responseConstraint: DISPATCHER_PAGE_SUMMARY_RESPONSE_JSON_SCHEMA,
            useFreshClone: true,
            omitResponseConstraintInput: true,
          },
          llmInferEventId: (this.body?.llmInferEventId ?? 0) + 1,
        });
      } else {
        const nextPatch = this.buildAdvanceQueuePatch();
        this.updateDisposition({
          ...nextPatch,
          pendingCompletedResult: {
            callId: activeCall.callId,
            requestId: activeCall.requestId,
            purpose: activeCall.purpose,
            tool: activeCall.tool,
            targetEvent: activeCall.targetEvent,
            args: activeCall.args,
            state: activeCall.state,
            result: value,
            summary: summarizeDispatcherResultPayload(activeCall.tool, value),
            timestamp: Date.now(),
          },
          completedEventId: (this.body?.completedEventId ?? 0) + 1,
        });
      }
    }
  }

  @onStorageChanged(DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_ERROR)
  private onInteractionPageError(signal: Signal): void {
    const activeCall = this.body?.activeToolCall;
    const value = (signal?.value ?? {}) as { operation?: string; message?: string; error?: string };
    if (activeCall && activeCall.targetEvent === DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_CALL) {
      const nextPatch = this.buildAdvanceQueuePatch();
      this.updateDisposition({
        ...nextPatch,
        pendingFailedResult: {
          callId: activeCall.callId,
          requestId: activeCall.requestId,
          purpose: activeCall.purpose,
          tool: activeCall.tool,
          state: activeCall.state,
          operation: value.operation ?? activeCall.tool,
          message: value.message ?? value.error ?? 'Page interaction operation failed',
          timestamp: Date.now(),
        },
        failedEventId: (this.body?.failedEventId ?? 0) + 1,
      });
    }
  }

  @onStorageChanged(DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_MAP)
  private onInteractionPageMap(signal: Signal): void {
    const parsed = pageMapSchema.safeParse(signal?.value);
    if (parsed.success) {
      const map = parsed.data;
      const pageKey = `${map.url}|${map.title}`;
      const isHttp = /^https?:\/\//i.test(map.url);
      const isNewPage = isHttp && pageKey !== this.body?.lastAutoSummarizedPageKey;
      const isExploreEnabled = Boolean(this.body?.autoSummarizeEnabled);
      const isLlmReady = Boolean(this.body?.llmSessionReady);
      const isBusy = Boolean(
        this.body?.activeDispatch ||
          this.body?.activeToolCall ||
          this.body?.pendingPageSummaryResult,
      );

      if (!isExploreEnabled) {
        this.updateDisposition({
          pageMap: map,
          ...(isHttp ? { lastAutoSummarizedPageKey: pageKey } : {}),
        });
      } else if (!isNewPage) {
        this.updateDisposition({ pageMap: map });
      } else if (isBusy || !isLlmReady) {
        this.updateDisposition({
          pageMap: map,
          pendingAutoPageMap: map,
        });
      } else {
        this.updateDisposition({
          pageMap: map,
          ...this.buildAutoPageSummaryPatch(map),
        });
      }
    }
  }

  private buildAutoPageSummaryPatch(map: PageMap): Partial<DispatcherBody> {
    const pageKey = `${map.url}|${map.title}`;
    const syntheticCall: DispatcherActiveCall = {
      callId: `disp_pagemap_${Date.now()}`,
      purpose: DISPATCHER_PAGE_LOAD_SUMMARY_PURPOSE,
      tool: 'page_read_text',
      targetEvent: DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_CALL,
      args: { title: map.title },
      startedAt: Date.now(),
    };
    const prompt = buildAutoPageMapSummaryPrompt(map, DISPATCHER_DEFAULT_LANGUAGE, {
      requirements: this.body?.latestRequirements,
      lastAssistantSpeech: this.body?.lastAssistantSpeech,
      lastUserMessage: this.body?.lastUserMessage,
    });
    console.info(`[OffscreenDispatcher] 🌐 Auto-summarizing loaded page: ${map.title}`);

    return {
      pendingAutoPageMap: null,
      lastAutoSummarizedPageKey: pageKey,
      pendingPageSummaryResult: {
        call: syntheticCall,
        result: {
          title: map.title,
          summary: map.description || map.title,
        },
      },
      pendingLlmInferPayload: {
        prompt,
        intent: LlmIntent.FAST,
        systemInstruction: DISPATCHER_PAGE_SUMMARY_SYSTEM_INSTRUCTION,
        maxTokens: DISPATCHER_PAGE_SUMMARY_MAX_TOKENS,
        responseConstraint: DISPATCHER_PAGE_SUMMARY_RESPONSE_JSON_SCHEMA,
        useFreshClone: true,
        omitResponseConstraintInput: true,
      },
      llmInferEventId: (this.body?.llmInferEventId ?? 0) + 1,
    };
  }

  private buildStartDispatchPatch(
    payload: DispatcherDispatchPayload,
    remainingQueue: DispatcherDispatchPayload[],
  ): Partial<DispatcherBody> {
    const resolvedTools = resolveDispatcherTools(payload.context.tools, payload.language);
    const scopedPayload: DispatcherDispatchPayload = {
      ...payload,
      context: {
        ...payload.context,
        tools: resolvedTools,
      },
    };
    const fastPath = resolveDeterministicFastPath(scopedPayload);

    let patch: Partial<DispatcherBody>;

    if (fastPath) {
      console.info(
        `[OffscreenDispatcher] ⚡ fast-path deterministic tool: ${fastPath.toolName}`,
        JSON.stringify(fastPath.args),
      );
      patch = {
        pendingDispatchQueue: remainingQueue,
        ...this.buildStoreCallPatch(scopedPayload, fastPath.toolName, fastPath.args),
      };
    } else {
      const scopedTools = resolveScopedDispatcherTools(resolvedTools, payload.purpose);
      const allowNoop =
        scopedTools.length > 1 ||
        !(payload.purpose && scopedTools.some((t) => t.name === payload.purpose.trim()));
      const baseLlmTools = scopedTools.map((tool) => ({
        name: tool.name,
        description: tool.description,
        inputSchema: tool.inputSchema,
      }));
      const llmTools = allowNoop
        ? [
            {
              name: DISPATCHER_NOOP_TOOL_NAME,
              description:
                'No-op when userMessage provides no new user data to save, requests no stored user data, and requires no in-page action (pure confirmations or general conversational turns).',
              inputSchema: {
                type: 'object',
                properties: {},
                additionalProperties: false,
              },
            },
            ...baseLlmTools,
          ]
        : baseLlmTools;
      const hasPageTools = scopedTools.some((tool) => isInteractionPageTool(tool.name));
      const hasActivePageTitle =
        typeof scopedPayload.context.context.activePageTitle === 'string' &&
        scopedPayload.context.context.activePageTitle.trim().length > 0;
      const prompt = buildDispatcherTurnPrompt(
        scopedPayload,
        hasPageTools && hasActivePageTitle ? this.body?.pageMap : null,
      );
      const systemInstruction = buildDispatcherSystemInstruction(scopedTools);
      const responseConstraint = buildDispatcherToolCallJsonSchema(scopedTools, payload.purpose);

      console.info(
        `[OffscreenDispatcher] 📥 dispatch (${JSON.stringify({
          purpose: payload.purpose,
          tools: llmTools.map((t) => t.name),
          queuedRemaining: remainingQueue.length,
        })})\n[OffscreenDispatcher] 📝 prompt:\n${prompt}`,
      );

      patch = {
        pendingDispatchQueue: remainingQueue,
        activeDispatch: scopedPayload,
        pendingLlmInferPayload: {
          prompt,
          intent: LlmIntent.TOOLING,
          systemInstruction,
          language: payload.language,
          tools: llmTools,
          useFreshClone: true,
          omitResponseConstraintInput: true,
          responseConstraint,
        },
        llmInferEventId: (this.body?.llmInferEventId ?? 0) + 1,
      };
    }

    return patch;
  }

  private buildStoreCallPatch(
    dispatch: DispatcherDispatchPayload,
    toolName: DispatcherActiveCall['tool'],
    args: Record<string, unknown>,
  ): Partial<DispatcherBody> {
    const targetEvent = resolveDispatcherTargetEvent(toolName);
    const callId = `disp_call_${Date.now()}`;
    const activeCall: DispatcherActiveCall = {
      callId,
      requestId: dispatch.requestId,
      purpose: dispatch.purpose,
      tool: toolName,
      targetEvent,
      args,
      state: dispatch.context.state,
      startedAt: Date.now(),
    };

    return {
      activeDispatch: null,
      activeToolCall: activeCall,
      pendingStoreDispatch: {
        event: targetEvent,
        value: {
          callId,
          name: toolName,
          tool: toolName,
          args,
          arguments: args,
          ...(dispatch.language ? { language: dispatch.language } : {}),
        },
      },
      storeDispatchEventId: (this.body?.storeDispatchEventId ?? 0) + 1,
    };
  }

  private buildAdvanceQueuePatch(): Partial<DispatcherBody> {
    const queue = [...(this.body?.pendingDispatchQueue ?? [])];
    let patch: Partial<DispatcherBody>;

    if (queue.length > 0) {
      const [nextPayload, ...restQueue] = queue;
      patch = {
        activeDispatch: null,
        activeToolCall: null,
        ...this.buildStartDispatchPatch(nextPayload, restQueue),
      };
    } else if (
      this.body?.pendingAutoPageMap &&
      this.body?.autoSummarizeEnabled &&
      this.body?.llmSessionReady
    ) {
      patch = {
        activeDispatch: null,
        activeToolCall: null,
        pendingDispatchQueue: [],
        ...this.buildAutoPageSummaryPatch(this.body.pendingAutoPageMap),
      };
    } else {
      patch = {
        activeDispatch: null,
        activeToolCall: null,
        pendingDispatchQueue: [],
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
        language: DISPATCHER_DEFAULT_LANGUAGE,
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

  @onDispositionChanged<number>('storeDispatchEventId')
  private onStoreDispatchEventIdChanged(eventId?: number): void {
    const cmd = this.body?.pendingStoreDispatch;
    if (eventId && cmd) {
      this.pulse(CommunicationSignalType.SET, cmd);
    }
  }

  @onDispositionChanged<number>('completedEventId')
  private onCompletedEventIdChanged(eventId?: number): void {
    const result = this.body?.pendingCompletedResult;
    if (eventId && result) {
      this.pulse(SignalType.COMPLETED, result);
    }
  }

  @onDispositionChanged<number>('failedEventId')
  private onFailedEventIdChanged(eventId?: number): void {
    const failed = this.body?.pendingFailedResult;
    if (eventId && failed) {
      this.pulse(SignalType.FAILED, failed);
    }
  }
}

export { OffscreenDispatcherUca as DispatcherUca };
export default OffscreenDispatcherUca;
