import { Capability, type Disposition, type Signal } from '@christian-marino-alvarez/uca-core';
import { EXTERNAL_ACTIONS } from '../constants.mts';
import {
  buildStatusFromReply,
  readSiteBuildConfig,
  sendExternalExtensionMessage,
  type ExternalCheckReply,
} from '../helpers.mts';
import {
  bridgeStatusSchema,
  emptyRequestSchema,
  errorSchema,
  openedResultSchema,
  reloadingResultSchema,
} from '../schema.mts';
import { DataType, SignalType, type Body } from '../types.mts';

/** Leaf capability bridging the official Nhiko website with Chrome MV3 runtime updates. */
export class ExtensionBridge extends Capability<Body> {
  static readonly __ID__ = 'extension-bridge';
  static readonly AIM =
    'Detectar plataforma del visitante y consultar o aplicar actualizaciones de la extensión vía chrome.runtime';

  static override disposition: Disposition<Body> = {
    aim: { description: ExtensionBridge.AIM, body: {} },
    reactTo: [
      SignalType.PROBE,
      SignalType.CHECK_UPDATE,
      SignalType.APPLY_UPDATE,
      SignalType.OPEN_APP,
    ],
    inputs: [
      {
        signal: SignalType.PROBE,
        type: DataType.EMPTY_REQUEST,
        schema: emptyRequestSchema,
        description: 'Detectar plataforma y comprobar estado inicial de la extensión',
        handler: ExtensionBridge.prototype.handleProbe,
      },
      {
        signal: SignalType.CHECK_UPDATE,
        type: DataType.EMPTY_REQUEST,
        schema: emptyRequestSchema,
        description: 'Consultar si existe nueva versión vía chrome.runtime.requestUpdateCheck()',
        handler: ExtensionBridge.prototype.handleCheckUpdate,
      },
      {
        signal: SignalType.APPLY_UPDATE,
        type: DataType.EMPTY_REQUEST,
        schema: emptyRequestSchema,
        description: 'Solicitar recarga inmediata de la extensión vía chrome.runtime.reload()',
        handler: ExtensionBridge.prototype.handleApplyUpdate,
      },
      {
        signal: SignalType.OPEN_APP,
        type: DataType.EMPTY_REQUEST,
        schema: emptyRequestSchema,
        description: 'Abrir o enfocar la página interna de Nhiko en Chrome',
        handler: ExtensionBridge.prototype.handleOpenApp,
      },
    ],
    outputs: [
      {
        signal: SignalType.STATUS,
        type: DataType.STATUS,
        schema: bridgeStatusSchema,
        description: 'Estado de plataforma, dominio e instalación/actualización de la extensión',
      },
      {
        signal: SignalType.RELOADING,
        type: DataType.RELOADING,
        schema: reloadingResultSchema,
        description: 'Confirmación de recarga en caliente de la extensión',
      },
      {
        signal: SignalType.OPENED,
        type: DataType.OPENED,
        schema: openedResultSchema,
        description: 'Confirmación de apertura de Nhiko en Chrome',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR,
        schema: errorSchema,
        description: 'Error al comunicarse con el runtime externo',
      },
    ],
  };

  constructor(id: string = ExtensionBridge.__ID__) {
    super(id);
  }

  protected override onInnervated(): void {
    queueMicrotask(() => {
      void this.executeProbe();
    });
  }

  private handleProbe(_signal: Signal): void {
    void this.executeProbe();
  }

  private handleCheckUpdate(_signal: Signal): void {
    void this.executeProbe();
  }

  private handleApplyUpdate(_signal: Signal): void {
    void this.executeApplyUpdate();
  }

  private handleOpenApp(_signal: Signal): void {
    void this.executeOpenApp();
  }

  private async executeProbe(): Promise<void> {
    const config = readSiteBuildConfig();
    const reply = await sendExternalExtensionMessage<ExternalCheckReply>(
      config.extensionId,
      { action: EXTERNAL_ACTIONS.CHECK_UPDATE },
    );
    const status = buildStatusFromReply(reply, config.extensionId);
    this.pulse(SignalType.STATUS, status);
  }

  private async executeApplyUpdate(): Promise<void> {
    const config = readSiteBuildConfig();
    const reply = await sendExternalExtensionMessage<{
      reloading?: boolean;
      targetVersion?: string;
    }>(config.extensionId, { action: EXTERNAL_ACTIONS.APPLY_UPDATE });

    if (reply?.reloading) {
      this.pulse(SignalType.RELOADING, {
        reloading: true,
        targetVersion: reply.targetVersion,
      });
    } else {
      this.pulse(SignalType.ERROR, {
        operation: 'apply-update',
        message: 'La extensión no respondió a la solicitud de recarga.',
      });
    }
  }

  private async executeOpenApp(): Promise<void> {
    const config = readSiteBuildConfig();
    const reply = await sendExternalExtensionMessage<{ opened?: boolean }>(
      config.extensionId,
      { action: EXTERNAL_ACTIONS.OPEN_APP },
    );
    this.pulse(SignalType.OPENED, { opened: Boolean(reply?.opened) });
  }
}

export { SignalType, DataType } from '../types.mts';
