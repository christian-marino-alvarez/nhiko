import {
  Capability,
  type Disposition,
  type Signal,
  onDispositionChanged,
} from '@christian-marino-alvarez/uca-core';
import {
  __ID__,
  AIM,
  DataType,
  DEFAULT_TURN_CONTEXT_BODY,
  SignalType,
} from '../constants.mjs';
import {
  isSearchEngineUrl,
  resolveNavigationStatus,
  turnContextSyncPayloadSchema,
} from '../schema.mjs';
import type { TurnContextBody } from '../types.mjs';

/**
 * Capability OffscreenTurnContext (`@nhiko/capability-turn-context/engine/offscreen`).
 * Tracks active navigation context and provides deterministic context/feedback prompt compilation.
 */
export class OffscreenTurnContext extends Capability<TurnContextBody> {
  static readonly __ID__ = __ID__;
  static readonly AIM = AIM;

  static override disposition: Disposition<TurnContextBody> = {
    aim: {
      description: AIM,
      body: { ...DEFAULT_TURN_CONTEXT_BODY },
    },
    reactTo: [SignalType.SYNC, SignalType.RESET],
    inputs: [
      {
        signal: SignalType.SYNC,
        type: DataType.SYNC_PAYLOAD,
        schema: turnContextSyncPayloadSchema,
        description: 'Synchronize active page URL and open-tabs metadata',
        handler: OffscreenTurnContext.prototype.handleSync,
      },
      {
        signal: SignalType.RESET,
        type: DataType.BODY,
        description: 'Reset turn-context navigation metadata',
        handler: OffscreenTurnContext.prototype.handleReset,
      },
    ],
    outputs: [
      {
        signal: SignalType.SYNCED,
        type: DataType.SYNCED_RESULT,
        description: 'Emits resolved navigationStatus and SERP classification',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_RESULT,
        description: 'Emits turn-context validation errors',
      },
    ],
  };

  public constructor(id: string = OffscreenTurnContext.__ID__) {
    super(id);
  }

  private handleSync(signal: Signal): void {
    const parsed = turnContextSyncPayloadSchema.safeParse(signal.value ?? {});
    if (parsed.success) {
      const url = parsed.data.url;
      const navigationStatus = resolveNavigationStatus(url);
      this.updateDisposition({
        navigationUrl: url,
        navigationStatus,
        ...(parsed.data.openTabsCount !== undefined
          ? { openTabsCount: parsed.data.openTabsCount }
          : {}),
        syncedEventId: (this.body?.syncedEventId ?? 0) + 1,
      });
    } else {
      this.updateDisposition({
        lastError: {
          operation: 'sync',
          message: parsed.error.message,
        },
        errorEventId: (this.body?.errorEventId ?? 0) + 1,
      });
    }
  }

  private handleReset(_signal: Signal): void {
    this.updateDisposition({
      ...DEFAULT_TURN_CONTEXT_BODY,
      navigationUrl: undefined,
      openTabsCount: undefined,
    });
  }

  @onDispositionChanged<number>('syncedEventId')
  private onSyncedEventIdChanged(eventId?: number): void {
    if (eventId) {
      const url = this.body?.navigationUrl;
      this.pulse(SignalType.SYNCED, {
        ...(url ? { url } : {}),
        navigationStatus: this.body?.navigationStatus ?? 'idle',
        isSearchEngine: isSearchEngineUrl(url),
        timestamp: Date.now(),
      });
    }
  }

  @onDispositionChanged<number>('errorEventId')
  private onErrorEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.lastError) {
      this.pulse(SignalType.ERROR, this.body.lastError);
    }
  }
}

export default OffscreenTurnContext;
