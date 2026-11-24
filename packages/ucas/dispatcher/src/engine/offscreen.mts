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
  DataType as LlmDataType,
  LlmIntent,
  SignalType as LlmSignalType,
} from '@nhiko/uca-llm/constants';
import { OffscreenLlmUca } from '@nhiko/uca-llm/engine/offscreen';
import {
  __ID__,
  AIM,
  DataType,
  DEFAULT_DISPATCHER_BODY,
  DISPATCHER_SYSTEM_INSTRUCTION,
  DOMAIN_STORAGE_EVENTS,
  SignalType,
} from '../constants.mjs';
import {
  buildDispatcherInferencePrompt,
  buildDispatcherToolCallJsonSchema,
  dispatcherCancelPayloadSchema,
  dispatcherCompletedResultSchema,
  dispatcherDispatchPayloadSchema,
  dispatcherFailedResultSchema,
  dispatcherPageChangedResultSchema,
  isNavigationLoadTool,
  parseSelectedToolCall,
  summarizeToolResultPayload,
} from '../schema.mjs';
import type { DispatcherBody } from '../types.mjs';

export class OffscreenDispatcherUca extends Uca<DispatcherBody> {
  static readonly __ID__ = __ID__;
  static readonly AIM = AIM;

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Communication, { source: `${this.id}:${Communication.__ID__}` }),
      this.addToCatalog(OffscreenLlmUca, { source: `${this.id}:${OffscreenLlmUca.__ID__}` }),
    ];
  }

  static override disposition: Disposition<DispatcherBody> = {
    aim: {
      description: AIM,
      body: { ...DEFAULT_DISPATCHER_BODY },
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
        description: 'Build and execute WebMCP tool call from purpose, context, state, and tools',
        handler: OffscreenDispatcherUca.prototype.handleDispatch,
      },
      {
        signal: SignalType.CANCEL,
        type: DataType.CANCEL_PAYLOAD,
        schema: dispatcherCancelPayloadSchema,
        description: 'Cancel in-flight dispatcher tool call tracking',
        handler: OffscreenDispatcherUca.prototype.handleCancel,
      },
      {
        signal: LlmSignalType.SESSION_CREATED,
        type: LlmDataType.SESSION_CREATED_RESULT,
        description: 'Mark isolated LLM tooling bridge ready',
        handler: OffscreenDispatcherUca.prototype.handleLlmSessionCreated,
      },
      {
        signal: LlmSignalType.RESPONSE,
        type: LlmDataType.RESPONSE_RESULT,
        description: 'Parse constructed WebMCP tool call and dispatch to owning domain UCA',
        handler: OffscreenDispatcherUca.prototype.handleLlmResponse,
      },
      {
        signal: LlmSignalType.ERROR,
        type: LlmDataType.ERROR_RESULT,
        description: 'Propagate tooling inference failure back to Assistant',
        handler: OffscreenDispatcherUca.prototype.handleLlmError,
      },
      {
        signal: CommunicationSignalType.CHANGED,
        type: CommunicationDataType.CHANGED_PAYLOAD,
        description: 'Listen for domain UCA tool execution results, errors, and page changes',
        handler: OffscreenDispatcherUca.prototype.handleCommunicationChanged,
      },
    ],
    outputs: [
      {
        signal: SignalType.COMPLETED,
        type: DataType.COMPLETED_RESULT,
        schema: dispatcherCompletedResultSchema,
        description: 'Emits structured WebMCP tool execution result to Assistant',
      },
      {
        signal: SignalType.FAILED,
        type: DataType.FAILED_RESULT,
        schema: dispatcherFailedResultSchema,
        description: 'Emits structured WebMCP tool execution or inference error to Assistant',
      },
      {
        signal: SignalType.PAGE_CHANGED,
        type: DataType.PAGE_CHANGED_RESULT,
        schema: dispatcherPageChangedResultSchema,
        description: 'Emits newly loaded web page context when navigation occurs',
      },
      {
        signal: LlmSignalType.INFER,
        type: LlmDataType.INFER_PAYLOAD,
        description: 'Request single-shot WebMCP tool selection inference from OffscreenLlmUca',
      },
      {
        signal: CommunicationSignalType.SET,
        type: CommunicationDataType.SET_PAYLOAD,
        description: 'Publish WebMCP tool call payload to Session Storage',
      },
    ],
  };

  public constructor(id: string = OffscreenDispatcherUca.__ID__) {
    super(id);
  }

  private handleDispatch(signal: Signal): void {
    const parsed = dispatcherDispatchPayloadSchema.safeParse(signal?.value);
    if (parsed.success) {
      const payload = parsed.data;
      const prompt = buildDispatcherInferencePrompt(payload);
      const responseConstraint = buildDispatcherToolCallJsonSchema(payload.context.tools);
      const tools = payload.context.tools.map((tool) => ({
        name: tool.name,
        description: tool.description,
        inputSchema: tool.inputSchema,
      }));
      console.info(
        '[OffscreenDispatcher] 📥 dispatch context:',
        JSON.stringify({
          purpose: payload.purpose,
          input: payload.context.context.input,
          output: payload.context.context.output,
        }),
      );
      console.info('[OffscreenDispatcher] 📝 prompt:', prompt);

      this.updateDisposition({
        activeDispatch: payload,
        pendingLlmInferPayload: {
          prompt,
          intent: LlmIntent.TOOLING,
          systemInstruction: DISPATCHER_SYSTEM_INSTRUCTION,
          language: payload.language,
          tools,
          useFreshClone: true,
          omitResponseConstraintInput: true,
          responseConstraint,
        },
        llmInferEventId: (this.body?.llmInferEventId ?? 0) + 1,
      });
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

  private handleCancel(_signal: Signal): void {
    this.updateDisposition({
      activeDispatch: null,
      activeToolCall: null,
      awaitingPageInspectForNav: null,
    });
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
      const selected = parseSelectedToolCall(text, activeDispatch.context.tools);
      console.info('[OffscreenDispatcher] 🤖 llm.response raw:', text);
      console.info(
        '[OffscreenDispatcher] 🛠️ parsed tool call:',
        JSON.stringify(
          selected ? { tool: selected.descriptor.name, args: selected.args } : null,
        ),
      );
      if (selected) {
        const callId = `call_${Date.now()}`;
        const activeCall = {
          callId,
          requestId: activeDispatch.requestId,
          purpose: activeDispatch.purpose,
          tool: selected.descriptor.name,
          targetEvent: selected.descriptor.targetEvent,
          args: selected.args,
          state: activeDispatch.context.state,
          expectsNavigationLoad: isNavigationLoadTool(selected.descriptor.name),
          startedAt: Date.now(),
        };

        this.updateDisposition({
          activeDispatch: null,
          activeToolCall: activeCall,
          pendingStoreDispatch: {
            event: selected.descriptor.targetEvent,
            value: {
              callId,
              name: selected.descriptor.name,
              tool: selected.descriptor.name,
              args: selected.args,
              arguments: selected.args,
            },
          },
          storeDispatchEventId: (this.body?.storeDispatchEventId ?? 0) + 1,
        });
      } else {
        this.updateDisposition({
          activeDispatch: null,
          pendingFailedResult: {
            requestId: activeDispatch.requestId,
            purpose: activeDispatch.purpose,
            state: activeDispatch.context.state,
            operation: 'dispatcher.parse-tool',
            message: 'Model response did not match any authorized tool in the current workflow state.',
            timestamp: Date.now(),
          },
          failedEventId: (this.body?.failedEventId ?? 0) + 1,
        });
      }
    }
  }

  private handleLlmError(signal: Signal): void {
    const activeDispatch = this.body?.activeDispatch;
    const err = signal?.value as { operation?: string; message?: string } | undefined;
    if (activeDispatch) {
      this.updateDisposition({
        activeDispatch: null,
        pendingFailedResult: {
          requestId: activeDispatch.requestId,
          purpose: activeDispatch.purpose,
          state: activeDispatch.context.state,
          operation: err?.operation ?? 'dispatcher.llm',
          message: err?.message ?? 'Tooling inference error',
          timestamp: Date.now(),
        },
        failedEventId: (this.body?.failedEventId ?? 0) + 1,
      });
    }
  }

  private handleCommunicationChanged(signal: Signal): void {
    this.onUserDataResult(signal);
    this.onUserDataError(signal);
    this.onPageInteractionResult(signal);
    this.onPageInteractionCatalog(signal);
    this.onPageInteractionError(signal);
    this.onNavigationChanged(signal);
    this.onNavigationTabs(signal);
    this.onNavigationHistory(signal);
    this.onNavigationSession(signal);
    this.onNavigationError(signal);
    this.onDomChanged(signal);
  }

  @onStorageChanged(DOMAIN_STORAGE_EVENTS.USER_DATA_RESULT)
  private onUserDataResult(signal: Signal): void {
    const activeCall = this.body?.activeToolCall;
    const value = (signal?.value ?? {}) as Record<string, unknown>;
    if (activeCall && activeCall.targetEvent === DOMAIN_STORAGE_EVENTS.USER_DATA_CALL) {
      this.completeActiveCall(activeCall, value);
    }
  }

  @onStorageChanged(DOMAIN_STORAGE_EVENTS.USER_DATA_ERROR)
  private onUserDataError(signal: Signal): void {
    const activeCall = this.body?.activeToolCall;
    const value = (signal?.value ?? {}) as { operation?: string; message?: string; error?: string };
    if (activeCall && activeCall.targetEvent === DOMAIN_STORAGE_EVENTS.USER_DATA_CALL) {
      this.failActiveCall(
        activeCall,
        value.operation ?? activeCall.tool,
        value.message ?? value.error ?? 'User data operation failed',
      );
    }
  }

  @onStorageChanged(DOMAIN_STORAGE_EVENTS.PAGE_INTERACTION_RESULT)
  private onPageInteractionResult(signal: Signal): void {
    const activeCall = this.body?.activeToolCall;
    const value = (signal?.value ?? {}) as Record<string, unknown>;
    if (
      activeCall &&
      activeCall.targetEvent === DOMAIN_STORAGE_EVENTS.PAGE_INTERACTION_CALL &&
      activeCall.tool !== 'inspect_page'
    ) {
      if (value.success === false) {
        this.failActiveCall(
          activeCall,
          activeCall.tool,
          String(value.message ?? value.error ?? 'DOM action could not find matching element'),
        );
      } else {
        this.completeActiveCall(activeCall, value);
      }
    }
  }

  @onStorageChanged(DOMAIN_STORAGE_EVENTS.PAGE_INTERACTION_CATALOG)
  private onPageInteractionCatalog(signal: Signal): void {
    const value = (signal?.value ?? {}) as Record<string, unknown>;
    const pendingInspect = this.body?.awaitingPageInspectForNav;
    const activeCall = this.body?.activeToolCall;

    if (pendingInspect) {
      const mergedPayload = {
        ...value,
        title: pendingInspect.title || String(value.title ?? ''),
      };
      if (pendingInspect.fromActiveCall) {
        this.updateDisposition({
          awaitingPageInspectForNav: null,
          activeToolCall: null,
          pendingCompletedResult: {
            callId: pendingInspect.fromActiveCall.callId,
            requestId: pendingInspect.fromActiveCall.requestId,
            purpose: pendingInspect.fromActiveCall.purpose,
            tool: pendingInspect.fromActiveCall.tool,
            targetEvent: pendingInspect.fromActiveCall.targetEvent,
            args: pendingInspect.fromActiveCall.args,
            state: pendingInspect.fromActiveCall.state,
            result: mergedPayload,
            summary: summarizeToolResultPayload(pendingInspect.fromActiveCall.tool, mergedPayload),
            timestamp: Date.now(),
          },
          completedEventId: (this.body?.completedEventId ?? 0) + 1,
        });
      } else {
        this.updateDisposition({
          awaitingPageInspectForNav: null,
          pendingPageChangedResult: {
            title: pendingInspect.title || String(value.title ?? 'Web page'),
            eventType: pendingInspect.eventType,
            catalog: mergedPayload,
            summary: summarizeToolResultPayload('navigation.changed', mergedPayload),
            timestamp: Date.now(),
          },
          pageChangedEventId: (this.body?.pageChangedEventId ?? 0) + 1,
        });
      }
    } else if (activeCall && activeCall.tool === 'inspect_page') {
      this.completeActiveCall(activeCall, value);
    }
  }

  @onStorageChanged(DOMAIN_STORAGE_EVENTS.PAGE_INTERACTION_ERROR)
  private onPageInteractionError(signal: Signal): void {
    const activeCall = this.body?.activeToolCall;
    const pendingInspect = this.body?.awaitingPageInspectForNav;
    const value = (signal?.value ?? {}) as { operation?: string; message?: string; error?: string };

    if (pendingInspect) {
      const fallbackPayload = { title: pendingInspect.title };
      if (pendingInspect.fromActiveCall) {
        this.updateDisposition({
          awaitingPageInspectForNav: null,
          activeToolCall: null,
          pendingCompletedResult: {
            callId: pendingInspect.fromActiveCall.callId,
            requestId: pendingInspect.fromActiveCall.requestId,
            purpose: pendingInspect.fromActiveCall.purpose,
            tool: pendingInspect.fromActiveCall.tool,
            targetEvent: pendingInspect.fromActiveCall.targetEvent,
            args: pendingInspect.fromActiveCall.args,
            state: pendingInspect.fromActiveCall.state,
            result: fallbackPayload,
            summary: summarizeToolResultPayload(pendingInspect.fromActiveCall.tool, fallbackPayload),
            timestamp: Date.now(),
          },
          completedEventId: (this.body?.completedEventId ?? 0) + 1,
        });
      } else {
        this.updateDisposition({
          awaitingPageInspectForNav: null,
          pendingPageChangedResult: {
            title: pendingInspect.title || 'Web page',
            eventType: pendingInspect.eventType,
            summary: summarizeToolResultPayload('navigation.changed', fallbackPayload),
            timestamp: Date.now(),
          },
          pageChangedEventId: (this.body?.pageChangedEventId ?? 0) + 1,
        });
      }
    } else if (activeCall && activeCall.targetEvent === DOMAIN_STORAGE_EVENTS.PAGE_INTERACTION_CALL) {
      this.failActiveCall(
        activeCall,
        value.operation ?? activeCall.tool,
        value.message ?? value.error ?? 'Page interaction failed',
      );
    }
  }

  @onStorageChanged(DOMAIN_STORAGE_EVENTS.NAVIGATION_CHANGED)
  private onNavigationChanged(signal: Signal): void {
    const value = (signal?.value ?? {}) as {
      url?: string;
      title?: string;
      status?: string;
      eventType?: string;
      tabId?: number;
      timestamp?: number;
    };
    const url = String(value.url ?? '');
    const isHttpPage = /^https?:\/\//i.test(url);
    const sig = `${url}|${value.status ?? ''}|${value.eventType ?? ''}|${value.timestamp ?? 0}`;
    const activeCall = this.body?.activeToolCall;

    if (sig !== this.body?.lastHandledNavSignature) {
      if (value.status === 'complete' && isHttpPage) {
        const matchedCall = activeCall?.expectsNavigationLoad ? activeCall : null;
        const inspectCallId = `inspect_nav_${Date.now()}`;
        this.updateDisposition({
          lastHandledNavSignature: sig,
          ...(matchedCall ? { activeToolCall: null } : {}),
          awaitingPageInspectForNav: {
            title: String(value.title ?? ''),
            eventType: value.eventType,
            fromActiveCall: matchedCall,
          },
          pendingStoreDispatch: {
            event: DOMAIN_STORAGE_EVENTS.PAGE_INTERACTION_CALL,
            value: {
              callId: inspectCallId,
              name: 'inspect_page',
              tool: 'inspect_page',
              args: {},
              arguments: {},
              ...(typeof value.tabId === 'number' ? { tabId: value.tabId } : {}),
            },
          },
          storeDispatchEventId: (this.body?.storeDispatchEventId ?? 0) + 1,
        });
      } else if (
        value.status === 'closed' &&
        activeCall &&
        activeCall.tool === 'close_tab'
      ) {
        this.updateDisposition({
          lastHandledNavSignature: sig,
          activeToolCall: null,
          pendingCompletedResult: {
            callId: activeCall.callId,
            requestId: activeCall.requestId,
            purpose: activeCall.purpose,
            tool: activeCall.tool,
            targetEvent: activeCall.targetEvent,
            args: activeCall.args,
            state: activeCall.state,
            result: value as Record<string, unknown>,
            summary: summarizeToolResultPayload(activeCall.tool, value as Record<string, unknown>),
            timestamp: Date.now(),
          },
          completedEventId: (this.body?.completedEventId ?? 0) + 1,
        });
      }
    }
  }

  @onStorageChanged(DOMAIN_STORAGE_EVENTS.NAVIGATION_TABS)
  private onNavigationTabs(signal: Signal): void {
    const activeCall = this.body?.activeToolCall;
    const value = (signal?.value ?? {}) as Record<string, unknown>;
    if (activeCall && activeCall.tool === 'get_tabs') {
      this.completeActiveCall(activeCall, value);
    }
  }

  @onStorageChanged(DOMAIN_STORAGE_EVENTS.NAVIGATION_HISTORY)
  private onNavigationHistory(signal: Signal): void {
    const activeCall = this.body?.activeToolCall;
    const value = (signal?.value ?? {}) as Record<string, unknown>;
    if (activeCall && activeCall.tool === 'get_history') {
      this.completeActiveCall(activeCall, value);
    }
  }

  @onStorageChanged(DOMAIN_STORAGE_EVENTS.NAVIGATION_SESSION)
  private onNavigationSession(signal: Signal): void {
    const activeCall = this.body?.activeToolCall;
    const value = (signal?.value ?? {}) as Record<string, unknown>;
    if (
      activeCall &&
      (activeCall.tool === 'get_windows' ||
        activeCall.tool === 'duplicate_tab' ||
        activeCall.tool === 'group_tabs')
    ) {
      this.completeActiveCall(activeCall, value);
    }
  }

  @onStorageChanged(DOMAIN_STORAGE_EVENTS.NAVIGATION_ERROR)
  private onNavigationError(signal: Signal): void {
    const activeCall = this.body?.activeToolCall;
    const value = (signal?.value ?? {}) as { operation?: string; message?: string; error?: string };
    if (activeCall && activeCall.targetEvent === DOMAIN_STORAGE_EVENTS.NAVIGATION_CALL) {
      this.failActiveCall(
        activeCall,
        value.operation ?? activeCall.tool,
        value.message ?? value.error ?? 'Navigation tool failed',
      );
    }
  }

  @onStorageChanged(DOMAIN_STORAGE_EVENTS.DOM_CHANGED)
  private onDomChanged(signal: Signal): void {
    const value = (signal?.value ?? {}) as Record<string, unknown>;
    const activeCall = this.body?.activeToolCall;
    if (activeCall && activeCall.tool === 'inspect_page') {
      this.completeActiveCall(activeCall, value);
    }
  }

  private completeActiveCall(
    activeCall: NonNullable<DispatcherBody['activeToolCall']>,
    result: Record<string, unknown>,
  ): void {
    this.updateDisposition({
      activeToolCall: null,
      pendingCompletedResult: {
        callId: activeCall.callId,
        requestId: activeCall.requestId,
        purpose: activeCall.purpose,
        tool: activeCall.tool,
        targetEvent: activeCall.targetEvent,
        args: activeCall.args,
        state: activeCall.state,
        result,
        summary: summarizeToolResultPayload(activeCall.tool, result),
        timestamp: Date.now(),
      },
      completedEventId: (this.body?.completedEventId ?? 0) + 1,
    });
  }

  private failActiveCall(
    activeCall: NonNullable<DispatcherBody['activeToolCall']>,
    operation: string,
    message: string,
  ): void {
    this.updateDisposition({
      activeToolCall: null,
      pendingFailedResult: {
        callId: activeCall.callId,
        requestId: activeCall.requestId,
        purpose: activeCall.purpose,
        tool: activeCall.tool,
        state: activeCall.state,
        operation,
        message,
        timestamp: Date.now(),
      },
      failedEventId: (this.body?.failedEventId ?? 0) + 1,
    });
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

  @onDispositionChanged<number>('pageChangedEventId')
  private onPageChangedEventIdChanged(eventId?: number): void {
    const pageChanged = this.body?.pendingPageChangedResult;
    if (eventId && pageChanged) {
      this.pulse(SignalType.PAGE_CHANGED, pageChanged);
    }
  }
}

export default OffscreenDispatcherUca;
