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
import { NHIKO_LOGO_DATA_URI } from '@nhiko/uca-setup/constants';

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
    ],
  };

  constructor(id: string = PageAppUca.__ID__) {
    super(id);
  }

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Browser),
      this.addToCatalog(Communication),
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
      this.updateDisposition({
        online: context.online,
        browser: context,
        step: 'onboarding',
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
    console.log('[PageAppUca] Setup evento capturado (click en comenzar), guardando configuración y avanzando');
    this.updateDisposition({
      step: 'ready',
    });
  }

  @onDispositionEqual('step', 'onboarding')
  private onStartOnboarding(): void {
    this.pulse(OnboardingSignalType.RENDER, {
      parentTo: '#app',
    });
  }

  @onDispositionEqual('step', 'setup')
  private onStartSetup(): void {
    const appEl = typeof document !== 'undefined' ? document.getElementById('app') : null;
    if (appEl) {
      appEl.innerHTML = '';
    }
    this.pulse(SetupSignalType.RENDER, {
      parentTo: '#app',
    });
  }

  @onDispositionEqual('step', 'ready')
  private onStartReady(): void {
    this.pulse(CommunicationSignalType.SET, {
      event: 'nhiko.setup.completed',
      value: { setupCompleted: true, timestamp: Date.now() },
    });

    const appEl = typeof document !== 'undefined' ? document.getElementById('app') : null;
    if (appEl) {
      appEl.innerHTML = `
        <div style="display:flex; flex-direction:column; align-items:center; justify-content:center; min-height:100vh; padding:24px; box-sizing:border-box;">
          <div style="display:flex; flex-direction:column; align-items:center; text-align:center; max-width:440px; padding:36px 32px; background:#ffffff; border-radius:28px; box-shadow:0 8px 32px rgba(20,33,61,0.08); border:1px solid rgba(20,33,61,0.06); gap:16px;">
            <img src="${NHIKO_LOGO_DATA_URI}" alt="Nhiko App" width="56" height="56" style="border-radius:14px;" />
            <h2 style="font-family:'Sora',sans-serif; font-size:24px; font-weight:700; color:#14213d; margin:0;">¡Todo listo!</h2>
            <p style="font-family:'Sora',sans-serif; font-size:15px; color:#555a64; line-height:1.6; margin:0;">Nhiko ha configurado correctamente el modelo de IA local en tu navegador. Ya puedes comenzar a buscar y comparar viviendas con total privacidad.</p>
            <button id="nhiko-ready-btn" style="margin-top:8px; width:100%; padding:14px 24px; border:none; border-radius:9999px; background:#14213d; color:#faf8f5; font-family:'Sora',sans-serif; font-weight:600; font-size:15px; cursor:pointer; transition:transform 0.15s ease, opacity 0.15s ease;">Comenzar a explorar</button>
          </div>
        </div>
      `;
      const btn = document.getElementById('nhiko-ready-btn');
      if (btn) {
        btn.addEventListener('click', () => {
          if (typeof window !== 'undefined') {
            window.close();
          }
        });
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
