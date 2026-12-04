import {
  Uca,
  onDispositionChanged,
  onDispositionEqual,
  type Cooky,
  type Signal,
} from '@christian-marino-alvarez/uca-core';

import {
  Browser,
  SignalType as BrowserSignalType,
  DataType as BrowserDataType,
  browserContextSchema,
  type BrowserContext,
} from '@nhiko/capability-browser/engine';

import {
  Communication,
  onStorageChanged,
} from '@nhiko/capability-communication/engine';

import {
  changedPayloadSchema,
} from '@nhiko/capability-communication/schema';

import { EngineInteractionPage } from '@nhiko/capability-interaction-page/engine';
import { EngineRuntime } from '@nhiko/capability-runtime/engine';
import { EngineSidePanel } from '@nhiko/capability-side-panel/engine';
import { EngineNavigationUca } from '@nhiko/uca-navigation/engine';
import { EngineUserDataUca } from '@nhiko/uca-user-data/engine';

import {
  BrowserSignalType as AppBrowserSignalType,
  CommunicationSignalType,
  CommunicationDataType,
  RuntimeSignalType,
  RuntimeDataType,
} from '../types.mjs';

import { installSchema } from '../schema.mjs';

import {
  DEFAULT_LANGUAGE,
  SUPPORTED_LANGUAGES,
  type SupportedLanguage,
} from '../constants.mjs';

const COMMUNICATION_CAPABILITY_ID = 'communication';

export interface EngineBody {
  online?: boolean;
  browser?: BrowserContext;
  language?: SupportedLanguage;
  reason?: string;
  setupCompleted?: boolean;
}

export class AppUca extends Uca<EngineBody> {
  static readonly __ID__ = 'Nhiko';

  static readonly AIM =
    'Proporcionar las capacidades de Nhiko en el contexto engine';

  static override disposition = {
    aim: {
      description: AppUca.AIM,
      body: {},
    },
    reactTo: [
      BrowserSignalType.DETECTED,
      BrowserSignalType.ONLINE,
      BrowserSignalType.OFFLINE,
      CommunicationSignalType.CHANGED,
      RuntimeSignalType.INSTALLED,
      RuntimeSignalType.UPDATED,
      RuntimeSignalType.ICON_CLICKED,
    ],
    inputs: [
      {
        signal: BrowserSignalType.DETECTED,
        type: BrowserDataType.CONTEXT,
        schema: browserContextSchema,
        description: 'Recibir el snapshot inicial del entorno del Service Worker',
        handler: AppUca.prototype.handleBrowserDetected,
      },
      {
        signal: BrowserSignalType.ONLINE,
        type: BrowserDataType.CONNECTIVITY,
        description: 'Detectar conexión restablecida en el propio Service Worker',
        handler: AppUca.prototype.handleOnline,
      },
      {
        signal: BrowserSignalType.OFFLINE,
        type: BrowserDataType.CONNECTIVITY,
        description: 'Detectar pérdida de conexión en el propio Service Worker',
        handler: AppUca.prototype.handleOffline,
      },
      {
        signal: RuntimeSignalType.INSTALLED,
        type: RuntimeDataType.INSTALL,
        schema: installSchema,
        description: 'Reaccionar a la instalación de Nhiko',
        handler: AppUca.prototype.handleInstalled,
      },
      {
        signal: RuntimeSignalType.UPDATED,
        type: RuntimeDataType.INSTALL,
        schema: installSchema,
        description: 'Reaccionar a la actualización o recarga de Nhiko',
        handler: AppUca.prototype.handleRuntimeUpdated,
      },
      {
        signal: RuntimeSignalType.ICON_CLICKED,
        type: RuntimeDataType.CLICK,
        description: 'Reaccionar al clic en el icono de la extensión',
        handler: AppUca.prototype.handleIconClicked,
      },
      {
        signal: CommunicationSignalType.CHANGED,
        type: CommunicationDataType.CHANGED_PAYLOAD,
        schema: changedPayloadSchema,
        description:
          'Reaccionar a cambios sincronizados desde otros ámbitos (ej. browser.online emitido por Page)',
        handler: AppUca.prototype.handleCommunicationChanged,
      },
    ],
    outputs: [
      {
        signal: BrowserSignalType.DETECT,
        type: BrowserDataType.DETECT_PAYLOAD,
        description: 'Solicitar snapshot del navegador en el Service Worker',
      },
      {
        signal: CommunicationSignalType.GET,
        type: CommunicationDataType.GET_PAYLOAD,
        description:
          'Consultar estado persistido en Session Storage al arrancar Engine',
      },
      {
        signal: CommunicationSignalType.SET,
        type: CommunicationDataType.SET_PAYLOAD,
        description: 'Persistir estado de conectividad detectado por el Service Worker',
      },
    ],
  };

  constructor(id: string = AppUca.__ID__) {
    super(id);
  }

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Browser),
      this.addToCatalog(Communication),
      this.addToCatalog(EngineRuntime),
      this.addToCatalog(EngineInteractionPage),
      this.addToCatalog(EngineSidePanel),
      this.addToCatalog(EngineNavigationUca),
      this.addToCatalog(EngineUserDataUca),
    ];
  }

  protected override onReady(): void {
    this.pulse(BrowserSignalType.DETECT, {});
  }

  private resolveSupportedLanguage(rawLanguage?: string): SupportedLanguage {
    const primary = rawLanguage
      ? (rawLanguage.split('-')[0].toLowerCase() as SupportedLanguage)
      : undefined;
    return primary && (SUPPORTED_LANGUAGES as readonly string[]).includes(primary)
      ? primary
      : DEFAULT_LANGUAGE;
  }

  private handleBrowserDetected(signal: Signal): void {
    const context = this.extractPayload<BrowserContext>(signal.value);
    console.log('[AppUca:Engine] Browser DETECTED in Service Worker:', context);
    if (context) {
      const rawLanguage = context.navigator?.language;
      const language = this.resolveSupportedLanguage(rawLanguage);
      this.updateDisposition({
        online: context.online,
        browser: context,
        language,
      });
    }
  }

  private handleOnline(): void {
    console.log('[AppUca:Engine] Service Worker detected ONLINE');
    this.updateDisposition({
      online: true,
    });
  }

  private handleOffline(): void {
    console.log('[AppUca:Engine] Service Worker detected OFFLINE');
    this.updateDisposition({
      online: false,
    });
  }

  @onDispositionChanged<boolean>('online')
  private onOnlineChanged(online: boolean): void {
    this.pulse(CommunicationSignalType.SET, {
      event: BrowserSignalType.ONLINE,
      value: { online },
    });
  }

  private handleInstalled(signal: Signal): void {
    const rawPayload = this.extractPayload(signal.value);
    const payload = installSchema.parse(rawPayload);
    this.updateDisposition({
      reason: payload.reason,
    });
  }

  private handleRuntimeUpdated(signal: Signal): void {
    const rawPayload = this.extractPayload(signal.value);
    const payload = installSchema.parse(rawPayload);
    this.updateDisposition({
      reason: payload.reason,
    });
  }

  @onDispositionEqual('reason', 'install')
  private onInstallReason(): void {
    this.pulse(RuntimeSignalType.OPEN_PAGE, {
      path: 'app/pages/index.html',
    });
  }

  @onDispositionEqual('reason', 'update')
  private onUpdateReason(): void {
    this.pulse(RuntimeSignalType.OPEN_PAGE, {
      path: 'app/pages/index.html',
    });
  }

  private handleIconClicked(_signal: Signal): void {
    this.pulse(RuntimeSignalType.OPEN_PAGE, {
      path: 'app/pages/index.html',
    });
  }

  private handleCommunicationChanged(signal: Signal<any>): void {
    this.handleBrowserOnlineStorageChanged(signal);
    this.handleSetupCompletedChanged(signal);
  }

  @onStorageChanged<{ online?: boolean }>(BrowserSignalType.ONLINE)
  private handleBrowserOnlineStorageChanged(signal: Signal<any>): void {
    const value = signal?.value as { online?: boolean } | undefined;
    console.log('[AppUca:Engine] Received browser.online change from Communication:', value);
    if (typeof value?.online === 'boolean') {
      this.updateDisposition({
        online: value.online,
      });
    }
  }

  @onStorageChanged<{ setupCompleted?: boolean }>('nhiko.setup.completed')
  private handleSetupCompletedChanged(signal: Signal<any>): void {
    const value = signal?.value as { setupCompleted?: boolean } | undefined;
    console.log('[AppUca:Engine] Setup completed confirmed via Communication:', value);
    if (value?.setupCompleted) {
      this.updateDisposition({
        setupCompleted: true,
      });
    }
  }
}

export default AppUca;
