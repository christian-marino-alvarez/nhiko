import {
  Capability,
  onDispositionChanged,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import type { RemoteConfig } from 'firebase/remote-config';
import { resolveRemoteFlagsAsync } from '../helpers.mts';
import { bodySchema, fetchRequestSchema, remoteFlagsSchema } from '../schema.mts';
import { DataType, SignalType, type Body, type RemoteFlags } from '../types.mts';

interface RemoteConfigRuntime {
  remoteConfig?: RemoteConfig;
  inFlight?: Promise<void>;
}

const REMOTE_CONFIG_RUNTIME = new WeakMap<FirebaseRemoteConfig, RemoteConfigRuntime>();

/** Leaf capability resolving site feature flags from Firebase Remote Config. */
export class FirebaseRemoteConfig extends Capability<Body> {
  static readonly __ID__ = 'firebase-remote-config';
  static readonly AIM =
    'Consultar y activar feature flags de Firebase Remote Config para habilitar o mantener en lanzamiento la web oficial de Nhiko';

  static override disposition: Disposition<Body> = {
    aim: { description: FirebaseRemoteConfig.AIM, body: {} },
    reactTo: [SignalType.FETCH],
    inputs: [
      {
        signal: SignalType.FETCH,
        type: DataType.FETCH_REQUEST,
        schema: fetchRequestSchema,
        description: 'Obtener y activar los feature flags actuales de Firebase Remote Config',
        handler: FirebaseRemoteConfig.prototype.handleFetch,
      },
    ],
    outputs: [
      {
        signal: SignalType.LOADED,
        type: DataType.REMOTE_FLAGS,
        schema: remoteFlagsSchema,
        description: 'Estado resuelto del flag site_enabled y metadatos de lanzamiento',
      },
    ],
  };

  constructor(id: string = FirebaseRemoteConfig.__ID__) {
    super(id);
  }

  protected override onInnervated(): void {
    queueMicrotask(() => {
      this.startFlagResolution(false);
    });
  }

  public override denervate(): void {
    REMOTE_CONFIG_RUNTIME.delete(this);
    super.denervate();
  }

  private handleFetch(signal: Signal): void {
    const raw = this.extractPayload(signal.value);
    const parsed = fetchRequestSchema.safeParse(raw);
    const forceRefresh = parsed.success ? Boolean(parsed.data.forceRefresh) : false;
    this.startFlagResolution(forceRefresh);
  }

  private getRuntime(): RemoteConfigRuntime {
    let rt = REMOTE_CONFIG_RUNTIME.get(this);
    if (!rt) {
      rt = {};
      REMOTE_CONFIG_RUNTIME.set(this, rt);
    }
    return rt;
  }

  private startFlagResolution(forceRefresh: boolean): void {
    const rt = this.getRuntime();
    if (forceRefresh || !rt.inFlight) {
      const task = this.executeFetch(rt, forceRefresh);
      rt.inFlight = task;
    }
  }

  private async executeFetch(
    rt: RemoteConfigRuntime,
    forceRefresh: boolean,
  ): Promise<void> {
    try {
      const resolution = await resolveRemoteFlagsAsync({
        forceRefresh,
        cachedRc: rt.remoteConfig,
      });
      rt.remoteConfig = resolution.remoteConfig;
      this.commitLoadedFlags(resolution.flags);
    } finally {
      rt.inFlight = undefined;
    }
  }

  private commitLoadedFlags(flags: RemoteFlags): void {
    const nextEventId = (this.body?.loadedEventId ?? 0) + 1;
    this.updateDisposition({
      lastFlags: flags,
      loadedEventId: nextEventId,
    });
  }

  @onDispositionChanged<number>('loadedEventId')
  private onFlagsLoaded(eventId: number): void {
    const flags = this.body?.lastFlags;
    if (eventId > 0 && flags) {
      this.pulse(SignalType.LOADED, flags);
    }
  }
}

export { SignalType, DataType } from '../types.mts';
export { bodySchema };
