import {
  Uca,
  onDispositionChanged,
  onDispositionEqual,
  type Cooky,
  type CapabilityConstructor,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import {
  Browser,
  SignalType as BrowserSignalType,
  DataType as BrowserDataType,
  browserContextSchema,
  type BrowserContext,
} from '@nhiko/capability-browser/pages';
import {
  Communication,
  SignalType as CommunicationSignalType,
  DataType as CommunicationDataType,
  setPayloadSchema,
} from '@nhiko/capability-communication/pages';
import { OnboardingUca } from '@nhiko/uca-onboarding/pages';
import { SignalType as OnboardingSignalType } from '@nhiko/uca-onboarding/types';
import { SetupUca } from '@nhiko/uca-setup/pages';
import { SignalType as SetupSignalType } from '@nhiko/uca-setup/types';
import { PagesTelemetry } from '@nhiko/capability-telemetry/pages';
import { PageMedia } from '@nhiko/capability-media/pages';
import {
  SignalType as MediaSignalType,
  DataType as MediaDataType,
} from '@nhiko/capability-media/types';
import {
  DEFAULT_LANGUAGE,
  resolveSupportedLanguage,
  resolveAssistantConfiguration,
  type SupportedLanguage,
} from '../constants.mjs';

export interface PageBody {
  online?: boolean;
  browser?: BrowserContext;
  language?: SupportedLanguage;
  step?: 'onboarding' | 'setup' | 'ready';
}

const PAGE_DATA_TYPE = {
  NOTIFICATION: 'uca::notification',
  EVENT: 'uca::event',
} as const;

export class PageAppUca extends Uca<PageBody> {
  static readonly __ID__ = 'NhikoPage';
  static readonly AIM =
    'Proporcionar las capacidades de Nhiko en el contexto page coordinando Onboarding y Setup';

  static override disposition = {
    aim: {
      description: PageAppUca.AIM,
      body: {},
    },
    reactTo: [
      BrowserSignalType.DETECTED,
      BrowserSignalType.ONLINE,
      BrowserSignalType.OFFLINE,
      OnboardingSignalType.RENDERED,
      OnboardingSignalType.EVENT,
      SetupSignalType.RENDERED,
      SetupSignalType.EVENT,
      SetupSignalType.REQUEST_MIC,
      SetupSignalType.SELECT_DEVICE,
      MediaSignalType.STATUS,
      MediaSignalType.DEVICES,
    ],
    inputs: [
      {
        signal: BrowserSignalType.DETECTED,
        type: BrowserDataType.CONTEXT,
        schema: browserContextSchema,
        description:
          'Recibir el snapshot del navegador y actualizar la disposición de la página',
        handler: PageAppUca.prototype.handleBrowserDetected,
      },
      {
        signal: BrowserSignalType.ONLINE,
        type: BrowserDataType.CONNECTIVITY,
        description: 'Actualizar la disposición a online: true',
        handler: PageAppUca.prototype.handleOnline,
      },
      {
        signal: BrowserSignalType.OFFLINE,
        type: BrowserDataType.CONNECTIVITY,
        description: 'Actualizar la disposición a online: false',
        handler: PageAppUca.prototype.handleOffline,
      },
      {
        signal: OnboardingSignalType.RENDERED,
        type: PAGE_DATA_TYPE.NOTIFICATION,
        description: 'Confirmación de que onboarding se ha renderizado',
        handler: PageAppUca.prototype.handleOnboardingRendered,
      },
      {
        signal: OnboardingSignalType.EVENT,
        type: PAGE_DATA_TYPE.EVENT,
        description: 'Capturar evento de interacción de onboarding para transicionar a setup',
        handler: PageAppUca.prototype.handleOnboardingEvent,
      },
      {
        signal: SetupSignalType.RENDERED,
        type: PAGE_DATA_TYPE.NOTIFICATION,
        description: 'Confirmación de que setup se ha renderizado',
        handler: PageAppUca.prototype.handleSetupRendered,
      },
      {
        signal: SetupSignalType.EVENT,
        type: PAGE_DATA_TYPE.EVENT,
        description: 'Capturar evento de interacción de setup',
        handler: PageAppUca.prototype.handleSetupEvent,
      },
      {
        signal: SetupSignalType.REQUEST_MIC,
        type: PAGE_DATA_TYPE.EVENT,
        description:
          'Gestionar solicitud de autorización de micrófono del usuario desde Setup',
        handler: PageAppUca.prototype.handleSetupRequestMic,
      },
      {
        signal: SetupSignalType.SELECT_DEVICE,
        type: PAGE_DATA_TYPE.EVENT,
        description:
          'Gestionar selección de dispositivo de micrófono desde Setup',
        handler: PageAppUca.prototype.handleSetupSelectDevice,
      },
      {
        signal: MediaSignalType.STATUS,
        type: MediaDataType.STATUS,
        description:
          'Recibir estado de permisos y dispositivos desde Capability Media',
        handler: PageAppUca.prototype.handleMediaStatus,
      },
      {
        signal: MediaSignalType.DEVICES,
        type: MediaDataType.DEVICES,
        description:
          'Recibir lista de dispositivos actualizada desde Capability Media',
        handler: PageAppUca.prototype.handleMediaDevices,
      },
    ],
    outputs: [
      {
        signal: BrowserSignalType.DETECT,
        type: BrowserDataType.DETECT_PAYLOAD,
        description: 'Solicitar snapshot del navegador',
      },
      {
        signal: CommunicationSignalType.SET,
        type: CommunicationDataType.SET_PAYLOAD,
        schema: setPayloadSchema,
        description:
          'Sincronizar el estado de conectividad en session storage para otros ámbitos',
      },
      {
        signal: OnboardingSignalType.RENDER,
        type: PAGE_DATA_TYPE.NOTIFICATION,
        description: 'Iniciar renderizado de la bienvenida en la página',
      },
      {
        signal: SetupSignalType.RENDER,
        type: PAGE_DATA_TYPE.NOTIFICATION,
        description: 'Iniciar renderizado de la configuración en la página',
      },
      {
        signal: SetupSignalType.MIC_GRANTED,
        type: PAGE_DATA_TYPE.EVENT,
        description: 'Notificar a Setup que el micrófono fue autorizado',
      },
      {
        signal: SetupSignalType.MIC_DENIED,
        type: PAGE_DATA_TYPE.EVENT,
        description: 'Notificar a Setup que el micrófono fue denegado',
      },
      {
        signal: MediaSignalType.QUERY,
        type: MediaDataType.QUERY_PAYLOAD,
        description: 'Consultar estado previo de permisos en Capability Media',
      },
      {
        signal: MediaSignalType.REQUEST,
        type: MediaDataType.REQUEST_PAYLOAD,
        description: 'Solicitar autorización de medios a Capability Media',
      },
      {
        signal: MediaSignalType.SELECT_DEVICE,
        type: MediaDataType.SELECT_PAYLOAD,
        description: 'Seleccionar dispositivo en Capability Media',
      },
    ],
  };

  constructor(id: string = PageAppUca.__ID__) {
    super(id);
  }

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Browser),
      this.addToCatalog(Communication),
      this.addToCatalog(PageMedia),
      this.addToCatalog(PagesTelemetry, { source: `${this.id}:${PagesTelemetry.__ID__}` }),
      this.addToCatalog(OnboardingUca),
      this.addToCatalog(SetupUca),
    ];
  }

  protected override onReady(): void {
    this.pulse(BrowserSignalType.DETECT, {});
  }

  private handleBrowserDetected(signal: Signal): void {
    const context = this.extractPayload<BrowserContext>(signal.value);
    console.log('[PageAppUca] Browser DETECTED:', context);
    if (context) {
      let isCompleted = false;
      try {
        isCompleted =
          typeof window !== 'undefined' &&
          window.localStorage?.getItem('nhiko.setup.completed') === 'true';
      } catch {
        isCompleted = false;
      }
      const rawLanguage = context.navigator?.language;
      const language = resolveSupportedLanguage(rawLanguage);
      console.log('[PageAppUca] 🌐 Idioma resuelto para App desde Capability Browser:', { rawLanguage, language });
      this.updateDisposition({
        online: context.online,
        browser: context,
        language,
        step: isCompleted ? 'ready' : 'onboarding',
      });
    }
  }

  private handleOnline(): void {
    this.updateDisposition({
      online: true,
    });
  }

  private handleOffline(): void {
    this.updateDisposition({
      online: false,
    });
  }

  private handleOnboardingRendered(): void {
    console.log('[PageAppUca] Onboarding renderizado correctamente en Page');
  }

  private handleOnboardingEvent(): void {
    console.log('[PageAppUca] Onboarding evento capturado (click en comenzar), navegando a setup');
    this.updateDisposition({
      step: 'setup',
    });
  }

  private handleSetupRendered(): void {
    console.log('[PageAppUca] Setup renderizado correctamente en Page');
  }

  private handleSetupEvent(): void {
    console.log('[PageAppUca] Setup evento capturado, transicionando a step: ready');
    this.updateDisposition({
      step: 'ready',
    });
  }

  private handleSetupRequestMic(): void {
    console.log('[PageAppUca] 🎙️ Solicitud de micrófono recibida de Setup. Delegando a Capability Media...');
    this.pulse(MediaSignalType.REQUEST, { audio: true });
  }

  private handleMediaStatus(signal: Signal): void {
    const status = signal.value as
      | { audio?: string; devices?: unknown[]; error?: string }
      | undefined;
    console.log('[PageAppUca] 🎙️ Estado de medios recibido de Capability Media:', status);
    if (status?.audio === 'granted') {
      this.pulse(SetupSignalType.MIC_GRANTED, {
        devices: status.devices ?? [],
      });
    } else if (status?.audio === 'denied') {
      this.pulse(SetupSignalType.MIC_DENIED, {
        error: status.error ?? 'Permiso de micrófono no concedido',
      });
    }
  }

  private handleMediaDevices(signal: Signal): void {
    const devices = (signal.value as unknown[]) ?? [];
    console.log('[PageAppUca] 🎙️ Dispositivos multimedia actualizados:', devices);
    this.pulse(SetupSignalType.MIC_GRANTED, { devices });
  }

  private handleSetupSelectDevice(signal: Signal): void {
    const payload = signal.value as { deviceId?: string } | undefined;
    const deviceId = payload?.deviceId ?? 'default';
    console.log('[PageAppUca] 🎙️ Dispositivo de micrófono seleccionado por Setup:', deviceId);
    this.pulse(CommunicationSignalType.SET, {
      event: 'media.selected-audio-device',
      value: { deviceId },
    });
  }

  @onDispositionEqual('step', 'onboarding')
  private onStartOnboarding(): void {
    this.pulse(OnboardingSignalType.RENDER, {});
  }

  @onDispositionEqual('step', 'setup')
  private onStartSetup(): void {
    const language = this.body?.language ?? DEFAULT_LANGUAGE;
    this.pulse(SetupSignalType.RENDER, {
      language,
      assistantConfig: resolveAssistantConfiguration(language),
    });
    this.pulse(MediaSignalType.QUERY, { kind: 'audio' });
  }

  @onDispositionEqual('step', 'ready')
  private onStartReady(): void {
    try {
      if (typeof window !== 'undefined') {
        window.localStorage?.setItem('nhiko.setup.completed', 'true');
      }
    } catch {
      // Ignore storage errors in restricted contexts
    }
    const language = this.body?.language ?? DEFAULT_LANGUAGE;
    this.pulse(CommunicationSignalType.SET, {
      event: 'nhiko.setup.completed',
      value: { setupCompleted: true, timestamp: Date.now() },
    });
    this.pulse(SetupSignalType.RENDER, {
      actionLabel: 'Volver a explorar',
      message: '¡Todo listo para explorar viviendas con Nhiko!',
      language,
      assistantConfig: resolveAssistantConfiguration(language),
    });
  }

  @onDispositionChanged<boolean>('online')
  private onOnlineChanged(online: boolean): void {
    this.pulse(CommunicationSignalType.SET, {
      event: BrowserSignalType.ONLINE,
      value: { online },
    });
  }
}

export default PageAppUca;
