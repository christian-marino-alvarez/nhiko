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
import type { ChangedPayload } from '@nhiko/capability-communication/types';
import type { TranscriptDelta } from '@nhiko/uca-hearing/types';
import { OnboardingUca } from '@nhiko/uca-onboarding/pages';
import { SignalType as OnboardingSignalType } from '@nhiko/uca-onboarding/types';
import { SetupUca } from '@nhiko/uca-setup/pages';
import { SignalType as SetupSignalType } from '@nhiko/uca-setup/types';
import { PagesTelemetry } from '@nhiko/capability-telemetry/pages';
import { NHIKO_LOGO_DATA_URI } from '@nhiko/uca-setup/constants';
import { DocumentPip } from '@nhiko/capability-document-pip/pages';
import {
  SignalType as DocumentPipSignalType,
  DataType as DocumentPipDataType,
} from '@nhiko/capability-document-pip/constants';
import {
  openPayloadSchema as documentPipOpenPayloadSchema,
  updatePayloadSchema as documentPipUpdatePayloadSchema,
} from '@nhiko/capability-document-pip/schema';

export interface PageBody {
  online?: boolean;
  browser?: BrowserContext;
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
      CommunicationSignalType.CHANGED,
      OnboardingSignalType.RENDERED,
      OnboardingSignalType.EVENT,
      SetupSignalType.RENDERED,
      SetupSignalType.EVENT,
      DocumentPipSignalType.OPENED,
      DocumentPipSignalType.CLOSED,
      DocumentPip.__ID__,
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
        signal: CommunicationSignalType.CHANGED,
        type: CommunicationDataType.CHANGED_PAYLOAD,
        description: 'Recibir cambios de Session Storage',
        handler: PageAppUca.prototype.handleCommunicationChanged,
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
        signal: DocumentPipSignalType.OPENED,
        type: DocumentPipDataType.OPENED_RESULT,
        description: 'Ventana Document PiP abierta con éxito',
        handler: PageAppUca.prototype.handleDocumentPipOpened,
      },
      {
        signal: DocumentPipSignalType.CLOSED,
        type: DocumentPipDataType.CLOSED_RESULT,
        description: 'Ventana Document PiP cerrada',
        handler: PageAppUca.prototype.handleDocumentPipClosed,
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
        signal: SetupSignalType.PIP_CLOSED,
        type: PAGE_DATA_TYPE.NOTIFICATION,
        description: 'Notificar a Setup que la ventana PiP se ha cerrado',
      },
      {
        signal: DocumentPipSignalType.OPEN,
        type: DocumentPipDataType.OPEN_PAYLOAD,
        schema: documentPipOpenPayloadSchema,
        description: 'Solicitar apertura de la ventana Document PiP',
      },
      {
        signal: DocumentPipSignalType.UPDATE,
        type: DocumentPipDataType.UPDATE_PAYLOAD,
        schema: documentPipUpdatePayloadSchema,
        description: 'Actualizar diálogo o transcripción en Document PiP',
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
      this.addToCatalog(DocumentPip),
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
      this.updateDisposition({
        online: context.online,
        browser: context,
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

  private handleCommunicationChanged(signal: Signal): void {
    const payload = signal.value as ChangedPayload | undefined;
    if (payload?.event === 'assistant.transcript') {
      const chunk = payload.value as TranscriptDelta;
      this.pulse(DocumentPipSignalType.UPDATE, {
        transcriptChunk: chunk,
        statusText: '🎙️ Escuchando...',
      });
    } else if (payload?.event === 'assistant.stream') {
      const streamVal = payload.value as
        | { chunk?: string; accumulated?: string; done?: boolean }
        | undefined;
      if (streamVal?.accumulated !== undefined) {
        this.pulse(DocumentPipSignalType.UPDATE, {
          assistantText: streamVal.accumulated,
          statusText: streamVal.done ? '🎙️ Escuchando...' : '💬 Respondiendo...',
        });
      }
    }
  }

  private handleSetupEvent(signal: Signal): void {
    const payload = signal.value as { action: string; elementId?: string; presentationText?: string } | undefined;
    const presentationText = payload?.presentationText;

    console.log(
      '[PageAppUca] Setup evento capturado (click en comenzar a explorar), abriendo PiP directamente con presentación:',
      presentationText
    );
    this.pulse(DocumentPipSignalType.OPEN, {
      width: 380,
      height: 480,
      ...(presentationText ? { assistantGreeting: presentationText } : {}),
    });
    this.pulse(CommunicationSignalType.SET, {
      event: 'assistant.listen',
      value: { language: 'es-ES', continuous: true },
    });
    this.pulse(CommunicationSignalType.SET, {
      event: 'navigation.exploring',
      value: { exploring: true, timestamp: Date.now() },
    });
    this.updateDisposition({
      step: 'ready',
    });
  }

  private handleDocumentPipOpened(): void {
    console.log('[PageAppUca] Ventana Document PiP abierta correctamente');
  }

  private handleDocumentPipClosed(): void {
    console.log('[PageAppUca] Ventana Document PiP cerrada');
    this.pulse(SetupSignalType.PIP_CLOSED, {});
  }

  @onDispositionEqual('step', 'onboarding')
  private onStartOnboarding(): void {
    this.pulse(OnboardingSignalType.RENDER, {
      parentTo: '#app',
    });
  }

  @onDispositionEqual('step', 'setup')
  private onStartSetup(): void {
    const appEl =
      typeof document !== 'undefined' ? document.getElementById('app') : null;
    if (appEl) {
      appEl.innerHTML = '';
    }
    this.pulse(SetupSignalType.RENDER, {
      parentTo: '#app',
    });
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
    this.pulse(CommunicationSignalType.SET, {
      event: 'nhiko.setup.completed',
      value: { setupCompleted: true, timestamp: Date.now() },
    });

    const hasCard =
      typeof document !== 'undefined' &&
      Boolean(document.getElementById('setup-card'));
    if (!hasCard) {
      const appEl =
        typeof document !== 'undefined' ? document.getElementById('app') : null;
      if (appEl) {
        appEl.innerHTML = '';
      }
      this.pulse(SetupSignalType.RENDER, {
        parentTo: '#app',
        actionLabel: 'Volver a explorar',
        message: '¡Todo listo para explorar viviendas con Nhiko!',
      });
    }

    if (
      typeof window !== 'undefined' &&
      (window as any).documentPictureInPicture?.window
    ) {
      try {
        (window as any).documentPictureInPicture.window.focus();
      } catch {
        // focus can fail if window is closing
      }
    }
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
