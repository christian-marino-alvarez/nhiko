import {
  Shard as ExtensioShard,
  property,
  onChanged,
  AreaName,
  type Change,
} from '@extensio/core';
import { Capability, type Disposition, type Signal } from '@extensio/uca/core';
import { __ID__, AIM, DEFAULT_NAMESPACE, DEFAULT_STATUS } from './constants.mts';
import { bodySchema, mountPayloadSchema } from './schema.mts';
import {
  DataType,
  SignalType,
  type Body,
  type MountPayload,
} from './types.mts';

class ShardRunner extends ExtensioShard {
  @property({ storage: AreaName.Session })
  accessor status: string = DEFAULT_STATUS;

  public onStatusChanged?: (status: string) => void;

  private hostElement?: HTMLElement;

  public constructor(namespace: string) {
    super(namespace);
  }

  public override getTagName(): string {
    const cleanId = this.id.replace(/[^a-z0-9-]/gi, '-').toLowerCase();
    return `nhiko-shard-${cleanId}`;
  }

  protected override async _mount(container: HTMLElement): Promise<void> {
    if (this.hostElement) {
      return;
    }
    const host = document.createElement(this.getTagName());
    host.attachShadow({ mode: 'open' });
    container.appendChild(host);
    this.hostElement = host;
  }

  protected override _unmount(): void {
    this.hostElement?.remove();
    this.hostElement = undefined;
  }

  @onChanged({ property: 'status', storage: AreaName.Session })
  public handleStatusChanged(change: Change): void {
    const statusText = String(change.newValue?.value ?? DEFAULT_STATUS);
    this.onStatusChanged?.(statusText);
  }
}

export class Shard extends Capability<Body> {
  public static readonly __ID__: string = __ID__;
  public static readonly AIM: string = AIM;

  public static override disposition: Disposition<Body> = {
    aim: {
      description: Shard.AIM,
      body: {
        namespace: DEFAULT_NAMESPACE,
        status: DEFAULT_STATUS,
      },
    },
    reactTo: Shard.resolveReactTo(),
    inputs: [
      {
        signal: SignalType.MOUNT,
        type: DataType.MOUNT_PAYLOAD,
        schema: mountPayloadSchema,
        description: Shard.AIM,
        handler: Shard.prototype.handleMount,
      },
      {
        signal: SignalType.SYNC,
        type: DataType.MOUNT_PAYLOAD,
        schema: mountPayloadSchema,
        description: Shard.AIM,
        handler: Shard.prototype.handleSync,
      },
    ],
    outputs: [
      {
        signal: SignalType.MOUNTED,
        type: DataType.BODY,
        schema: bodySchema,
        description: Shard.AIM,
      },
      {
        signal: SignalType.SYNCED,
        type: DataType.MOUNT_PAYLOAD,
        schema: mountPayloadSchema,
        description: Shard.AIM,
      },
    ],
  };

  private runner?: ShardRunner;

  private static resolveReactTo(): string[] {
    if (
      typeof document === 'undefined' ||
      globalThis.location?.protocol?.endsWith('-extension:')
    ) {
      return [];
    }
    return [
      SignalType.MOUNT,
      SignalType.SYNC,
    ];
  }

  public constructor(id: string = __ID__) {
    super(id);
  }

  protected override onInnervated(): void {
    if (
      typeof document === 'undefined' ||
      globalThis.location?.protocol?.endsWith('-extension:')
    ) {
      return;
    }
    const {
      namespace = DEFAULT_NAMESPACE,
    } = this.body ?? {};
    this.startShardRunner(namespace);
  }

  public override denervate(): void {
    if (this.runner) {
      this.runner.onStatusChanged = undefined;
      this.runner.unmount();
      this.runner.stop();
    }
    super.denervate();
  }

  private startShardRunner(namespace: string): void {
    this.runner ??= new ShardRunner(namespace);
    this.runner.onStatusChanged = (status: string) => this.emitSynced(status);
    if (document.body) {
      void this.runner.mount(document.body);
      return;
    }
    void this.runner.run();
  }

  private handleMount(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<MountPayload>(value);
    this.pulse(SignalType.MOUNTED, {
      ...this.body,
      ...payload,
    });
  }

  private handleSync(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      status = DEFAULT_STATUS,
    } = this.extractPayload<MountPayload>(value) ?? {};
    if (!this.runner) {
      return;
    }
    this.runner.status = status;
  }

  private emitSynced(status: string): void {
    this.pulse(SignalType.SYNCED, {
      status,
    });
  }
}
