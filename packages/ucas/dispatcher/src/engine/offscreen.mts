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
import {
  DataType,
  DISPATCHER_STORAGE_EVENTS,
  DISPATCHER_UCA_ID,
  MAX_DISPATCHER_QUEUE,
  SignalType,
} from '../constants.mjs';
import {
  isPersistenceTool,
  resolveDispatcherTargetEvent,
  sanitizeDispatcherToolArgs,
  summarizeDispatcherResultPayload,
} from '../helpers.mjs';
import {
  dispatcherCancelPayloadSchema,
  dispatcherCompletedResultSchema,
  dispatcherExecutePayloadSchema,
  dispatcherFailedResultSchema,
} from '../schema.mjs';
import type {
  DispatcherActiveCall,
  DispatcherBody,
  DispatcherExecutePayload,
} from '../types.mjs';

export class OffscreenDispatcherUca extends Uca<DispatcherBody> {
  static readonly __ID__ = DISPATCHER_UCA_ID;
  static readonly AIM =
    'Deterministic zero-LLM WebMCP tool executor for UserData and InteractionPage commands dispatched by BrainUca';

  static override disposition: Disposition<DispatcherBody> = {
    aim: {
      description: OffscreenDispatcherUca.AIM,
      body: {} as DispatcherBody,
    },
    reactTo: [
      SignalType.EXECUTE,
      SignalType.CANCEL,
      CommunicationSignalType.CHANGED,
    ],
    inputs: [
      {
        signal: SignalType.EXECUTE,
        type: DataType.EXECUTE_PAYLOAD,
        schema: dispatcherExecutePayloadSchema,
        description: 'Execute a concrete UserData or InteractionPage tool call deterministically',
        handler: OffscreenDispatcherUca.prototype.handleExecute,
      },
      {
        signal: SignalType.CANCEL,
        type: DataType.CANCEL_PAYLOAD,
        schema: dispatcherCancelPayloadSchema,
        description: 'Cancel queued non-persistence calls while preserving in-flight persistence writes',
        handler: OffscreenDispatcherUca.prototype.handleCancel,
      },
      {
        signal: CommunicationSignalType.CHANGED,
        type: CommunicationDataType.CHANGED_PAYLOAD,
        description: 'Listen for EngineUserDataUca and EngineInteractionPage outcomes on Session Storage',
        handler: OffscreenDispatcherUca.prototype.handleCommunicationChanged,
      },
    ],
    outputs: [
      {
        signal: SignalType.COMPLETED,
        type: DataType.COMPLETED_RESULT,
        schema: dispatcherCompletedResultSchema,
        description: 'Emit completed deterministic InteractionPage or SidePanel outcome back to Brain',
      },
      {
        signal: SignalType.USER_DATA_COMPLETED,
        type: DataType.USER_DATA_COMPLETED_RESULT,
        schema: dispatcherCompletedResultSchema,
        description: 'Emit completed deterministic UserData outcome back to Brain',
      },
      {
        signal: SignalType.FAILED,
        type: DataType.FAILED_RESULT,
        schema: dispatcherFailedResultSchema,
        description: 'Emit deterministic execution failure back to Brain',
      },
      {
        signal: CommunicationSignalType.SET,
        type: CommunicationDataType.SET_PAYLOAD,
        description: 'Publish user-data.call or interaction.page.call command to Engine via Session Storage',
      },
    ],
  };

  public constructor(id: string = OffscreenDispatcherUca.__ID__) {
    super(id);
  }

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Communication, { source: `${this.id}:${Communication.__ID__}` }),
    ];
  }

  private buildExecutePatch(payload: DispatcherExecutePayload): Partial<DispatcherBody> {
    const existingQueue = [...(this.body?.pendingQueue ?? [])];
    const boundedQueue =
      existingQueue.length >= MAX_DISPATCHER_QUEUE
        ? [...existingQueue.slice(-(MAX_DISPATCHER_QUEUE - 1)), payload]
        : [...existingQueue, payload];
    return this.body?.activeToolCall
      ? { pendingQueue: boundedQueue }
      : this.buildStartExecutionPatch(payload, existingQueue);
  }

  private handleExecute(signal: Signal): void {
    const parsed = dispatcherExecutePayloadSchema.safeParse(signal?.value);
    const patch: Partial<DispatcherBody> = parsed.success
      ? this.buildExecutePatch(parsed.data)
      : {
          pendingFailedResult: {
            operation: 'dispatcher.execute',
            message: parsed.error.message,
            timestamp: Date.now(),
          },
          failedEventId: (this.body?.failedEventId ?? 0) + 1,
        };
    this.updateDisposition(patch);
  }

  private handleCancel(signal: Signal): void {
    const parsed = dispatcherCancelPayloadSchema.safeParse(signal?.value);
    const preservePersistence = Boolean(parsed.success && parsed.data?.preservePersistence);
    const activeCall = this.body?.activeToolCall;
    const keepActiveCall = Boolean(
      preservePersistence && activeCall && isPersistenceTool(activeCall.tool),
    );
    const remainingQueue = preservePersistence
      ? (this.body?.pendingQueue ?? []).filter((item) => isPersistenceTool(item.tool))
      : [];

    if (keepActiveCall) {
      this.updateDisposition({
        pendingQueue: remainingQueue,
      });
    } else if (remainingQueue.length > 0) {
      const [nextPayload, ...restQueue] = remainingQueue;
      this.updateDisposition({
        activeToolCall: null,
        ...this.buildStartExecutionPatch(nextPayload, restQueue),
      });
    } else {
      this.updateDisposition({
        activeToolCall: null,
        pendingQueue: [],
      });
    }
  }

  private handleCommunicationChanged(signal: Signal): void {
    this.onUserDataResult(signal);
    this.onUserDataError(signal);
    this.onInteractionPageResult(signal);
    this.onInteractionPageError(signal);
    this.onSidePanelResult(signal);
    this.onSidePanelError(signal);
  }

  private buildCompletedResultPayload(
    activeCall: DispatcherActiveCall,
    value: Record<string, unknown>,
  ) {
    return {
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
    };
  }

  private buildCompletedResultPatch(
    activeCall: DispatcherActiveCall,
    value: Record<string, unknown>,
  ): Partial<DispatcherBody> {
    return {
      ...this.buildAdvanceQueuePatch(),
      pendingCompletedResult: this.buildCompletedResultPayload(activeCall, value),
      completedEventId: (this.body?.completedEventId ?? 0) + 1,
    };
  }

  private buildUserDataCompletedResultPatch(
    activeCall: DispatcherActiveCall,
    value: Record<string, unknown>,
  ): Partial<DispatcherBody> {
    return {
      ...this.buildAdvanceQueuePatch(),
      pendingUserDataCompletedResult: this.buildCompletedResultPayload(activeCall, value),
      userDataCompletedEventId: (this.body?.userDataCompletedEventId ?? 0) + 1,
    };
  }

  private buildFailedResultPatch(
    activeCall: DispatcherActiveCall,
    value: { operation?: string; message?: string; error?: string },
    defaultMessage: string,
  ): Partial<DispatcherBody> {
    return {
      ...this.buildAdvanceQueuePatch(),
      pendingFailedResult: {
        callId: activeCall.callId,
        requestId: activeCall.requestId,
        purpose: activeCall.purpose,
        tool: activeCall.tool,
        state: activeCall.state,
        operation: value.operation ?? activeCall.tool,
        message: value.message ?? value.error ?? defaultMessage,
        timestamp: Date.now(),
      },
      failedEventId: (this.body?.failedEventId ?? 0) + 1,
    };
  }

  @onStorageChanged(DISPATCHER_STORAGE_EVENTS.USER_DATA_RESULT)
  private onUserDataResult(signal: Signal): void {
    const activeCall = this.body?.activeToolCall;
    if (activeCall && activeCall.targetEvent === DISPATCHER_STORAGE_EVENTS.USER_DATA_CALL) {
      const value = (signal?.value ?? {}) as Record<string, unknown>;
      this.updateDisposition(this.buildUserDataCompletedResultPatch(activeCall, value));
    }
  }

  @onStorageChanged(DISPATCHER_STORAGE_EVENTS.USER_DATA_ERROR)
  private onUserDataError(signal: Signal): void {
    const activeCall = this.body?.activeToolCall;
    if (activeCall && activeCall.targetEvent === DISPATCHER_STORAGE_EVENTS.USER_DATA_CALL) {
      const value = (signal?.value ?? {}) as { operation?: string; message?: string; error?: string };
      this.updateDisposition(
        this.buildFailedResultPatch(activeCall, value, 'UserData operation failed'),
      );
    }
  }

  @onStorageChanged(DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_RESULT)
  private onInteractionPageResult(signal: Signal): void {
    const activeCall = this.body?.activeToolCall;
    if (activeCall && activeCall.targetEvent === DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_CALL) {
      const value = (signal?.value ?? {}) as Record<string, unknown>;
      this.updateDisposition(this.buildCompletedResultPatch(activeCall, value));
    }
  }

  @onStorageChanged(DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_ERROR)
  private onInteractionPageError(signal: Signal): void {
    const activeCall = this.body?.activeToolCall;
    if (activeCall && activeCall.targetEvent === DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_CALL) {
      const value = (signal?.value ?? {}) as { operation?: string; message?: string; error?: string };
      this.updateDisposition(
        this.buildFailedResultPatch(activeCall, value, 'Page interaction operation failed'),
      );
    }
  }

  @onStorageChanged(DISPATCHER_STORAGE_EVENTS.SIDE_PANEL_RESULT)
  private onSidePanelResult(signal: Signal): void {
    const activeCall = this.body?.activeToolCall;
    if (activeCall && activeCall.targetEvent === DISPATCHER_STORAGE_EVENTS.SIDE_PANEL_CALL) {
      const value = (signal?.value ?? {}) as Record<string, unknown>;
      this.updateDisposition(this.buildCompletedResultPatch(activeCall, value));
    }
  }

  @onStorageChanged(DISPATCHER_STORAGE_EVENTS.SIDE_PANEL_ERROR)
  private onSidePanelError(signal: Signal): void {
    const activeCall = this.body?.activeToolCall;
    if (activeCall && activeCall.targetEvent === DISPATCHER_STORAGE_EVENTS.SIDE_PANEL_CALL) {
      const value = (signal?.value ?? {}) as { operation?: string; message?: string; error?: string };
      this.updateDisposition(
        this.buildFailedResultPatch(activeCall, value, 'Side panel operation failed'),
      );
    }
  }

  private buildSkippedExecutionPatch(
    payload: DispatcherExecutePayload,
    callId: string,
    targetEvent: string,
    remainingQueue: DispatcherExecutePayload[],
  ): Partial<DispatcherBody> {
    console.info(
      `[OffscreenDispatcher] ⏭️ skipping ungrounded save_requirements (${payload.requestId ?? callId})`,
    );
    return {
      ...this.buildAdvanceQueueFromList(remainingQueue),
      pendingUserDataCompletedResult: {
        callId,
        requestId: payload.requestId,
        purpose: payload.purpose,
        tool: payload.tool,
        targetEvent,
        args: {},
        state: payload.state,
        result: { skipped: true },
        summary: '',
        timestamp: Date.now(),
      },
      userDataCompletedEventId: (this.body?.userDataCompletedEventId ?? 0) + 1,
    };
  }

  private buildActiveExecutionPatch(
    payload: DispatcherExecutePayload,
    callId: string,
    targetEvent: string,
    sanitizedArgs: Record<string, unknown>,
    remainingQueue: DispatcherExecutePayload[],
  ): Partial<DispatcherBody> {
    const activeCall: DispatcherActiveCall = {
      callId,
      requestId: payload.requestId,
      purpose: payload.purpose,
      language: payload.language,
      tool: payload.tool,
      targetEvent,
      args: sanitizedArgs,
      state: payload.state,
      startedAt: Date.now(),
    };
    console.info(
      `[OffscreenDispatcher] ⚡ execute ${payload.tool}:`,
      JSON.stringify(sanitizedArgs),
    );
    return {
      pendingQueue: remainingQueue,
      activeToolCall: activeCall,
      pendingStoreDispatch: {
        event: targetEvent,
        value: {
          callId,
          name: payload.tool,
          tool: payload.tool,
          args: sanitizedArgs,
          arguments: sanitizedArgs,
          ...(payload.language ? { language: payload.language } : {}),
        },
      },
      storeDispatchEventId: (this.body?.storeDispatchEventId ?? 0) + 1,
    };
  }

  private buildStartExecutionPatch(
    payload: DispatcherExecutePayload,
    remainingQueue: DispatcherExecutePayload[],
  ): Partial<DispatcherBody> {
    const sanitizedArgs = sanitizeDispatcherToolArgs(
      payload.tool,
      payload.args,
      payload.groundingText,
    );
    const isEmptyGroundedRequirements =
      payload.tool === 'save_requirements' && Object.keys(sanitizedArgs).length === 0;
    const callId = payload.callId?.trim() || `disp_call_${Date.now()}`;
    const targetEvent = resolveDispatcherTargetEvent(payload.tool);

    return isEmptyGroundedRequirements
      ? this.buildSkippedExecutionPatch(payload, callId, targetEvent, remainingQueue)
      : this.buildActiveExecutionPatch(payload, callId, targetEvent, sanitizedArgs, remainingQueue);
  }

  private buildAdvanceQueuePatch(): Partial<DispatcherBody> {
    return this.buildAdvanceQueueFromList([...(this.body?.pendingQueue ?? [])]);
  }

  private buildAdvanceQueueFromList(
    queue: DispatcherExecutePayload[],
  ): Partial<DispatcherBody> {
    let patch: Partial<DispatcherBody>;
    if (queue.length > 0) {
      const [nextPayload, ...restQueue] = queue;
      patch = {
        activeToolCall: null,
        ...this.buildStartExecutionPatch(nextPayload, restQueue),
      };
    } else {
      patch = {
        activeToolCall: null,
        pendingQueue: [],
      };
    }
    return patch;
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

  @onDispositionChanged<number>('userDataCompletedEventId')
  private onUserDataCompletedEventIdChanged(eventId?: number): void {
    const result = this.body?.pendingUserDataCompletedResult;
    if (eventId && result) {
      this.pulse(SignalType.USER_DATA_COMPLETED, result);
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
