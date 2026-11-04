import { Capability, type Disposition, type Signal } from '@extensio/uca/core';
import { __ID__, AIM, DEFAULT_NAMESPACE, DEFAULT_STATUS } from './constants.mts';
import { bodySchema, mountPayloadSchema } from './schema.mts';
import {
  DataType,
  SignalType,
  type Body,
  type MountPayload,
} from './types.mts';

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
    ],
    outputs: [
      {
        signal: SignalType.MOUNTED,
        type: DataType.BODY,
        schema: bodySchema,
        description: Shard.AIM,
      },
    ],
  };

  private hostElement?: HTMLElement;
  private domReadyListener?: () => void;

  private static isContentScriptScope(): boolean {
    return (
      typeof document !== 'undefined' &&
      !globalThis.location?.protocol?.endsWith('-extension:')
    );
  }

  private static resolveReactTo(): string[] {
    return Shard.isContentScriptScope() ? [SignalType.MOUNT] : [];
  }

  public constructor(id: string = __ID__) {
    super(id);
  }

  protected override onInnervated(): void {
    if (Shard.isContentScriptScope()) {
      const {
        namespace = DEFAULT_NAMESPACE,
      } = this.body ?? {};
      this.mountHostElement(namespace);
    }
  }

  public override denervate(): void {
    if (this.domReadyListener && typeof document !== 'undefined') {
      document.removeEventListener('DOMContentLoaded', this.domReadyListener);
      this.domReadyListener = undefined;
    }
    this.hostElement?.remove();
    this.hostElement = undefined;
    super.denervate();
  }

  private resolveTagName(namespace: string): string {
    const cleanId = namespace.replace(/[^a-z0-9-]/gi, '-').toLowerCase();
    return `nhiko-shard-${cleanId}`;
  }

  private mountHostElement(namespace: string): void {
    if (!this.hostElement && typeof document !== 'undefined') {
      if (document.body) {
        const host = document.createElement(this.resolveTagName(namespace));
        host.attachShadow({ mode: 'open' });
        document.body.appendChild(host);
        this.hostElement = host;
      } else if (!this.domReadyListener) {
        this.domReadyListener = () => {
          this.domReadyListener = undefined;
          this.mountHostElement(namespace);
        };
        document.addEventListener('DOMContentLoaded', this.domReadyListener, {
          once: true,
        });
      }
    }
  }

  private handleMount(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<MountPayload>(value);
    const {
      namespace = DEFAULT_NAMESPACE,
    } = this.body ?? {};
    this.mountHostElement(namespace);
    this.pulse(SignalType.MOUNTED, {
      ...this.body,
      ...payload,
    });
  }
}
