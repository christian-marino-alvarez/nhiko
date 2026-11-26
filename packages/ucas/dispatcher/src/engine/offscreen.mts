import {
  type Cooky,
  type Disposition,
  type Signal,
  Uca,
  onDispositionChanged,
} from '@christian-marino-alvarez/uca-core';
import { onStorageChanged } from '@nhiko/capability-communication/decorators';
import { pageMapSchema } from '@nhiko/capability-interaction-page/schema';
import {
  Communication,
  DataType as CommunicationDataType,
  SignalType as CommunicationSignalType,
} from '@nhiko/capability-communication/engine/offscreen';
import {
  DataType as LlmDataType,
  LlmIntent,
  SignalType as LlmSignalType,
} from '@nhiko/uca-llm/constants';
import { OffscreenLlmUca } from '@nhiko/uca-llm/engine/offscreen';
import {
  DataType,
  DEFAULT_DISPATCHER_BODY,
  DISPATCHER_DEFAULT_LANGUAGE,
  DISPATCHER_EVALUATE_TURN_PURPOSE,
  DISPATCHER_NOOP_TOOL_NAME,
  DISPATCHER_STORAGE_EVENTS,
  DISPATCHER_UCA_ID,
  MAX_DISPATCHER_QUEUE,
  SignalType,
} from '../constants.mjs';
import {
  buildDispatcherGroundingText,
  buildDispatcherSystemInstruction,
  buildDispatcherToolCallJsonSchema,
  buildDispatcherTurnPrompt,
  dispatcherCancelPayloadSchema,
  dispatcherCompletedResultSchema,
  dispatcherDispatchPayloadSchema,
  dispatcherFailedResultSchema,
  dispatcherToolNameSchema,
  isPersistenceTool,
  isUserDataTool,
  parseSelectedDispatcherToolCall,
  resolveDeterministicFastPath,
  resolveDispatcherTargetEvent,
  resolveDispatcherTools,
  resolveScopedDispatcherTools,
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

  private handleDispatch(signal: Signal): void {
    const parsed = dispatcherDispatchPayloadSchema.safeParse(signal?.value);
    if (parsed.success) {
      const payload = parsed.data;
      const isBusy = Boolean(this.body?.activeDispatch || this.body?.activeToolCall);

      if (isBusy) {
        const existingQueue = [...(this.body?.pendingDispatchQueue ?? [])];
        const boundedQueue =
          existingQueue.length >= MAX_DISPATCHER_QUEUE
            ? [...existingQueue.slice(-(MAX_DISPATCHER_QUEUE - 1)), payload]
            : [...existingQueue, payload];
        this.updateDisposition({
          pendingDispatchQueue: boundedQueue,
        });
      } else {
        this.updateDisposition(
          this.buildStartDispatchPatch(payload, [...(this.body?.pendingDispatchQueue ?? [])]),
        );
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
        ...(shouldCancelLlm ? { llmCancelEventId: (this.body?.llmCancelEventId ?? 0) + 1 } : {}),
        ...this.buildStartDispatchPatch(nextPayload, restQueue),
      });
    } else {
      this.updateDisposition({
        activeDispatch: null,
        activeToolCall: null,
        pendingDispatchQueue: [],
        ...(shouldCancelLlm ? { llmCancelEventId: (this.body?.llmCancelEventId ?? 0) + 1 } : {}),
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
    const text = (signal?.value as { text?: string } | undefined)?.text ?? '';

    if (activeDispatch) {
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
    const err = signal?.value as { operation?: string; message?: string } | undefined;
    if (activeDispatch) {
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
    this.onUserTurnStored(signal);
    this.onUserDataResult(signal);
    this.onUserDataError(signal);
    this.onInteractionPageResult(signal);
    this.onInteractionPageError(signal);
    this.onInteractionPageMap(signal);
  }

  @onStorageChanged(DISPATCHER_STORAGE_EVENTS.USER_TURN)
  private onUserTurnStored(signal: Signal): void {
    const raw = (signal?.value ?? {}) as {
      turnId?: string;
      language?: string;
      userMessage?: string;
      previousAssistantQuestion?: string;
      activePageTitle?: string;
      missing?: string[];
    };
    const userMessage = typeof raw.userMessage === 'string' ? raw.userMessage.trim() : '';
    if (userMessage.length > 0) {
      const language = raw.language?.trim() || DISPATCHER_DEFAULT_LANGUAGE;
      const activePageTitle = raw.activePageTitle?.trim() || '';
      const missing = Array.isArray(raw.missing)
        ? raw.missing.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
        : [];
      const allTools = resolveDispatcherTools(undefined, language);
      const hasContactHint = /@|\b\d{9}\b/.test(userMessage);
      const turnTools = !activePageTitle
        ? missing.length > 0
          ? allTools.filter(
              (tool) =>
                tool.name === 'save_requirements' ||
                tool.name === 'get_requirements' ||
                (hasContactHint && tool.name === 'save_user_data'),
            )
          : !this.body?.pageMap
            ? allTools.filter((tool) => isUserDataTool(tool.name))
            : allTools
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
            ...(missing.length > 0 ? { missing } : {}),
          },
          tools: turnTools,
        },
      };
      const isBusy = Boolean(this.body?.activeDispatch || this.body?.activeToolCall);
      if (isBusy) {
        const existingQueue = [...(this.body?.pendingDispatchQueue ?? [])];
        const boundedQueue =
          existingQueue.length >= MAX_DISPATCHER_QUEUE
            ? [...existingQueue.slice(-(MAX_DISPATCHER_QUEUE - 1)), payload]
            : [...existingQueue, payload];
        this.updateDisposition({
          pendingDispatchQueue: boundedQueue,
        });
      } else {
        this.updateDisposition(
          this.buildStartDispatchPatch(payload, [...(this.body?.pendingDispatchQueue ?? [])]),
        );
      }
    }
  }

  @onStorageChanged(DISPATCHER_STORAGE_EVENTS.USER_DATA_RESULT)
  private onUserDataResult(signal: Signal): void {
    const activeCall = this.body?.activeToolCall;
    const value = (signal?.value ?? {}) as Record<string, unknown>;
    if (activeCall && activeCall.targetEvent === DISPATCHER_STORAGE_EVENTS.USER_DATA_CALL) {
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
      this.updateDisposition({
        pageMap: parsed.data,
      });
    }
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
      if (fastPath.toolName === DISPATCHER_NOOP_TOOL_NAME) {
        const nextDispatchPatch =
          remainingQueue.length > 0
            ? this.buildStartDispatchPatch(remainingQueue[0], remainingQueue.slice(1))
            : {
                activeDispatch: null,
                activeToolCall: null,
                pendingDispatchQueue: [],
              };
        patch = {
          ...nextDispatchPatch,
          pendingCompletedResult: {
            callId: `disp_skip_${Date.now()}`,
            requestId: scopedPayload.requestId,
            purpose: scopedPayload.purpose,
            tool: 'save_requirements',
            targetEvent: DISPATCHER_STORAGE_EVENTS.USER_DATA_CALL,
            args: {},
            state: scopedPayload.context.state,
            result: { skipped: true },
            summary: 'No tool action needed for this turn.',
            timestamp: Date.now(),
          },
          completedEventId: (this.body?.completedEventId ?? 0) + 1,
        };
      } else {
        patch = {
          pendingDispatchQueue: remainingQueue,
          ...this.buildStoreCallPatch(scopedPayload, fastPath.toolName, fastPath.args),
        };
      }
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
      const prompt = buildDispatcherTurnPrompt(scopedPayload, this.body?.pageMap);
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
    } else {
      patch = {
        activeDispatch: null,
        activeToolCall: null,
        pendingDispatchQueue: [],
      };
    }

    return patch;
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
