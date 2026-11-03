import {
  Page as ExtensioPage,
  property,
  onChanged,
  AreaName,
  type Change,
} from '@extensio/core';
import { Capability, type Disposition, type Signal } from '@extensio/uca/core';
import {
  __ID__,
  AIM,
  DEFAULT_NAMESPACE,
  DEFAULT_STATUS,
  ROOT_ELEMENT_ID,
} from './constants.mts';
import {
  assistantStateSchema,
  bodySchema,
  enqueueTranscriptPayloadSchema,
  renderPayloadSchema,
  requestDownloadPayloadSchema,
  startAssistantPayloadSchema,
} from './schema.mts';
import {
  DataType,
  SignalType,
  type AssistantState,
  type Body,
  type EnqueueTranscriptPayload,
  type PageStep,
  type RenderPayload,
} from './types.mts';

class PageRunner extends ExtensioPage {
  @property({ storage: AreaName.Session })
  accessor status: string = DEFAULT_STATUS;

  @property({ storage: AreaName.Session })
  accessor assistantState: Record<string, unknown> | null = null;

  @property({ storage: AreaName.Session })
  accessor transcriptStream: ReadableStream<unknown> | null = null;

  public onStatusChanged?: (status: string) => void;
  public onAssistantStateChanged?: (state: AssistantState) => void;

  public constructor(namespace: string) {
    super(namespace);
  }

  @onChanged({ property: 'status', storage: AreaName.Session })
  public handleStatusChanged(change: Change): void {
    const statusText = String(change.newValue?.value ?? DEFAULT_STATUS);
    this.onStatusChanged?.(statusText);
  }

  @onChanged({ property: 'assistantState', storage: AreaName.Session })
  public handleAssistantStateChanged(change: Change): void {
    const parsed = assistantStateSchema.safeParse(change.newValue?.value);
    if (parsed.success) {
      this.onAssistantStateChanged?.(parsed.data);
    }
  }
}

export class Page extends Capability<Body> {
  public static readonly __ID__: string = __ID__;
  public static readonly AIM: string = AIM;

  public static override disposition: Disposition<Body> = {
    aim: {
      description: Page.AIM,
      body: {
        namespace: DEFAULT_NAMESPACE,
        status: DEFAULT_STATUS,
        step: 'downloading',
        downloadPercent: 0,
      },
    },
    reactTo: Page.resolveReactTo(),
    inputs: [
      {
        signal: SignalType.RENDER,
        type: DataType.RENDER_PAYLOAD,
        schema: renderPayloadSchema,
        description: 'Renderizar el paso actual en la Page (barra de progreso centrada, permisos de micrófono o botón Start)',
        handler: Page.prototype.handleRender,
      },
      {
        signal: SignalType.SYNC,
        type: DataType.RENDER_PAYLOAD,
        schema: renderPayloadSchema,
        description: 'Sincronizar el estado de la Page en Session Storage',
        handler: Page.prototype.handleSync,
      },
      {
        signal: SignalType.ENQUEUE_TRANSCRIPT,
        type: DataType.ENQUEUE_TRANSCRIPT_PAYLOAD,
        schema: enqueueTranscriptPayloadSchema,
        description: 'Empujar una transcripción de SpeechRecognition al ReadableStream conectado con el Offscreen Engine',
        handler: Page.prototype.handleEnqueueTranscript,
      },
    ],
    outputs: [
      {
        signal: SignalType.RENDERED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Confirmación de que la Page se ha renderizado',
      },
      {
        signal: SignalType.SYNCED,
        type: DataType.RENDER_PAYLOAD,
        schema: renderPayloadSchema,
        description: 'Notificación de cambio de estado sincronizado desde Session Storage',
      },
      {
        signal: SignalType.REQUEST_DOWNLOAD,
        type: DataType.REQUEST_DOWNLOAD_PAYLOAD,
        schema: requestDownloadPayloadSchema,
        description: 'Solicitar descarga o verificación del modelo local Gemini Nano con gesto de usuario',
      },
      {
        signal: SignalType.START_ASSISTANT,
        type: DataType.START_ASSISTANT_PAYLOAD,
        schema: startAssistantPayloadSchema,
        description: 'Señal emitida al pulsar el botón Start para abrir el Document PiP (KITT) e iniciar la escucha',
      },
      {
        signal: SignalType.ASSISTANT_STATE_CHANGED,
        type: DataType.ASSISTANT_STATE_PAYLOAD,
        schema: assistantStateSchema,
        description: 'Cambio de estado del asistente (idle, listening, thinking, speaking) recibido desde Offscreen',
      },
    ],
  };

  private runner?: PageRunner;
  private streamController?: ReadableStreamDefaultController<EnqueueTranscriptPayload>;
  private currentStep: PageStep = 'downloading';
  private downloadPercent = 0;
  private lastTranscript = '';
  private lastAssistantCaption = '';
  private lastAssistantMode: AssistantState['mode'] = 'idle';
  private transcriptBoxEl?: HTMLElement;
  private responseBoxEl?: HTMLElement;

  private static isExtensionPage(): boolean {
    if (typeof document === 'undefined') {
      return false;
    }
    if (!globalThis.location?.protocol?.endsWith('-extension:')) {
      return false;
    }
    return !globalThis.location?.pathname?.endsWith('/engine/offscreen.html');
  }

  private static resolveReactTo(): string[] {
    if (!Page.isExtensionPage()) {
      return [];
    }
    return [
      SignalType.RENDER,
      SignalType.SYNC,
      SignalType.ENQUEUE_TRANSCRIPT,
    ];
  }

  public constructor(id: string = __ID__) {
    super(id);
  }

  protected override onInnervated(): void {
    if (!Page.isExtensionPage()) {
      return;
    }
    const {
      namespace = DEFAULT_NAMESPACE,
    } = this.body ?? {};
    console.info(`[Nhiko:Page] Innervated con namespace="${namespace}"`);
    this.runner ??= new PageRunner(namespace);
    this.runner.onStatusChanged = (status: string) => this.emitSynced(status);
    this.runner.onAssistantStateChanged = (state: AssistantState) => {
      console.info('[Nhiko:Page] Estado del asistente recibido desde Offscreen:', state);
      this.lastAssistantMode = state.mode;
      if (state.caption) {
        this.lastAssistantCaption = state.caption;
        const pctMatch = /CARGANDO MODELO IA \((\d+)%\)/.exec(state.caption);
        if (pctMatch?.[1]) {
          this.downloadPercent = Math.max(this.downloadPercent, Number(pctMatch[1]));
        } else if (state.caption === 'MODELO IA LISTO') {
          this.downloadPercent = 100;
        }
      }
      if (this.currentStep !== 'active') {
        this.mountCenteredView();
      } else {
        this.updateLiveBoxes();
      }
      this.pulse(SignalType.ASSISTANT_STATE_CHANGED, state);
    };
    void this.runner.run().then(() => {
      const initialState = assistantStateSchema.safeParse(this.runner?.assistantState);
      if (initialState.success) {
        this.lastAssistantMode = initialState.data.mode;
        if (initialState.data.caption) {
          this.lastAssistantCaption = initialState.data.caption;
          if (initialState.data.caption === 'MODELO IA LISTO') {
            this.downloadPercent = 100;
          }
        }
        if (this.currentStep !== 'active') {
          this.mountCenteredView();
        }
      }
    });
    this.mountCenteredView();

    // Solicitar verificación/descarga del modelo tras montar la Page para actualizar la barra de progreso
    setTimeout(() => {
      if (this.target && this.downloadPercent < 100) {
        console.info('[Nhiko:Page] Verificando disponibilidad y progreso de descarga del modelo Gemini Nano...');
        this.pulse(SignalType.REQUEST_DOWNLOAD, {
          requestedAt: Date.now(),
        });
      }
    }, 80);
  }

  public override denervate(): void {
    try {
      this.streamController?.close();
    } catch {
      // Ignore close errors
    }
    this.streamController = undefined;
    if (this.runner) {
      this.runner.onStatusChanged = undefined;
      this.runner.onAssistantStateChanged = undefined;
      this.runner.stop();
    }
    super.denervate();
  }

  private handleRender(signal: Signal): void {
    const {
      value,
    } = signal;
    const rawPayload = this.extractPayload<RenderPayload>(value);
    const parsed = renderPayloadSchema.safeParse(rawPayload ?? {});
    if (!parsed.success) {
      return;
    }
    const payload = parsed.data;

    if (payload.downloadPercent !== undefined) {
      this.downloadPercent = payload.downloadPercent;
    }
    if (payload.step) {
      this.currentStep = payload.step;
    } else if (this.downloadPercent >= 100 && this.currentStep === 'downloading') {
      this.currentStep = 'permissions';
    }
    if (payload.transcript !== undefined) {
      this.lastTranscript = payload.transcript;
    }

    console.info(
      `[Nhiko:Page] Renderizando vista centrada: step="${this.currentStep}", downloadPercent=${this.downloadPercent}%`,
    );
    this.mountCenteredView();
    this.pulse(SignalType.RENDERED, {
      ...this.body,
      ...payload,
      step: this.currentStep,
      downloadPercent: this.downloadPercent,
    });
  }

  private handleSync(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      status = DEFAULT_STATUS,
    } = this.extractPayload<RenderPayload>(value) ?? {};
    if (!this.runner) {
      return;
    }
    this.runner.status = status;
  }

  private handleEnqueueTranscript(signal: Signal): void {
    const {
      value,
    } = signal;
    const rawPayload = this.extractPayload<EnqueueTranscriptPayload>(value);
    const parsed = enqueueTranscriptPayloadSchema.safeParse(rawPayload);
    if (!parsed.success) {
      return;
    }
    if (
      this.lastAssistantMode === 'speaking' ||
      this.lastAssistantMode === 'thinking'
    ) {
      console.info(
        `[Nhiko:Page] Ignorando transcripción durante modo "${this.lastAssistantMode}" (anti-eco): "${parsed.data.transcript}"`,
      );
      return;
    }
    const chunk = parsed.data;
    this.lastTranscript = chunk.transcript;
    this.updateLiveBoxes();

    if (!chunk.isFinal) {
      return;
    }

    console.info(
      `[Nhiko:Page] Encolando transcripción final en ReadableStream hacia Offscreen: "${chunk.transcript}"`,
    );
    const controller = this.ensureTranscriptStream();
    try {
      controller?.enqueue(chunk);
    } catch {
      this.streamController = undefined;
      this.ensureTranscriptStream()?.enqueue(chunk);
    }
  }

  private ensureTranscriptStream():
    | ReadableStreamDefaultController<EnqueueTranscriptPayload>
    | undefined {
    if (this.streamController) {
      return this.streamController;
    }
    if (!this.runner) {
      return undefined;
    }
    console.info('[Nhiko:Page] Creando y publicando ReadableStream (transcriptStream) hacia Offscreen...');
    const stream = new ReadableStream<EnqueueTranscriptPayload>({
      start: (controller) => {
        this.streamController = controller;
      },
      cancel: () => {
        console.info('[Nhiko:Page] ReadableStream (transcriptStream) cancelado.');
        this.streamController = undefined;
      },
    });
    this.runner.transcriptStream = stream;
    return this.streamController;
  }

  private async requestMicrophonePermission(): Promise<void> {
    console.info('[Nhiko:Page] Solicitando permisos de micrófono (getUserMedia)...');
    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
      try {
        const mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        for (const track of mediaStream.getTracks()) {
          track.stop();
        }
        console.info('[Nhiko:Page] Permiso de micrófono concedido.');
      } catch (err) {
        console.warn('[Nhiko:Page] Aviso en getUserMedia (se continuará con SpeechRecognition):', err);
      }
    }
    this.currentStep = 'ready';
    this.mountCenteredView();
  }

  private startAssistantSession(): void {
    console.info('[Nhiko:Page] Botón START pulsado — iniciando PiP KITT, SpeechRecognition y ReadableStream');
    if (typeof globalThis.speechSynthesis !== 'undefined') {
      globalThis.speechSynthesis.getVoices();
    }
    this.ensureTranscriptStream();
    this.currentStep = 'active';
    this.mountCenteredView();
    this.pulse(SignalType.START_ASSISTANT, {
      startedAt: Date.now(),
    });
  }

  private updateLiveBoxes(): void {
    if (this.transcriptBoxEl) {
      this.transcriptBoxEl.textContent = this.lastTranscript
        ? `🎤 Tú: “${this.lastTranscript}”`
        : '🎤 Habla por el micrófono para enviar tu consulta al modelo...';
    }
    if (this.responseBoxEl) {
      this.responseBoxEl.textContent = this.lastAssistantCaption
        ? `🤖 Nhiko (${this.lastAssistantMode.toUpperCase()}): ${this.lastAssistantCaption}`
        : `🤖 Estado: ${this.lastAssistantMode.toUpperCase()}`;
    }
  }

  private isModelLoaded(): boolean {
    return (
      this.downloadPercent >= 100 &&
      !this.lastAssistantCaption.startsWith('CARGANDO MODELO IA')
    );
  }

  private mountCenteredView(): void {
    if (typeof document === 'undefined') {
      return;
    }
    document.body.style.cssText = [
      'margin: 0',
      'min-height: 100vh',
      'display: flex',
      'align-items: center',
      'justify-content: center',
      'background: radial-gradient(circle at center, #141824 0%, #090b10 100%)',
      'color: #f3f4f6',
      'font-family: system-ui, -apple-system, sans-serif',
    ].join(';');

    let root = document.getElementById(ROOT_ELEMENT_ID);
    if (!root) {
      root = document.createElement('div');
      root.id = ROOT_ELEMENT_ID;
      document.body.appendChild(root);
    }

    root.innerHTML = '';
    this.transcriptBoxEl = undefined;
    this.responseBoxEl = undefined;

    const card = document.createElement('div');
    card.style.cssText = [
      'width: 460px',
      'max-width: 90vw',
      'padding: 36px 32px',
      'border-radius: 16px',
      'background: rgba(255, 255, 255, 0.04)',
      'border: 1px solid rgba(255, 255, 255, 0.1)',
      'box-shadow: 0 20px 50px rgba(0, 0, 0, 0.5)',
      'text-align: center',
      'display: flex',
      'flex-direction: column',
      'align-items: center',
      'gap: 18px',
    ].join(';');

    const title = document.createElement('h1');
    title.textContent = 'Nhiko — Asistente Inmobiliario IA';
    title.style.cssText = 'margin: 0; font-size: 20px; font-weight: 600;';
    card.appendChild(title);

    const modelReady = this.isModelLoaded();

    // Barra de progreso y loading centrada SIEMPRE visible para que el usuario vea el estado de carga y pre-warm (0% - 100%)
    const progressSection = document.createElement('div');
    progressSection.style.cssText = [
      'width: 100%',
      'display: flex',
      'flex-direction: column',
      'align-items: center',
      'gap: 8px',
      'padding: 12px 14px',
      'border-radius: 10px',
      'background: rgba(255, 255, 255, 0.03)',
      'border: 1px solid rgba(255, 255, 255, 0.08)',
      'box-sizing: border-box',
    ].join(';');

    const progressLabel = document.createElement('div');
    progressLabel.textContent = modelReady
      ? `✓ Modelo IA Gemini Nano cargado y precalentado (${this.downloadPercent}%)`
      : `⏳ Cargando y precalentando modelo IA en memoria (${this.downloadPercent}%)...`;
    progressLabel.style.cssText = [
      'font-size: 13px',
      'font-weight: 500',
      modelReady ? 'color: #4ade80' : 'color: #fbbf24',
    ].join(';');

    const track = document.createElement('div');
    track.style.cssText = [
      'width: 100%',
      'height: 12px',
      'border-radius: 999px',
      'background: rgba(255, 255, 255, 0.1)',
      'overflow: hidden',
    ].join(';');

    const fill = document.createElement('div');
    fill.style.cssText = [
      `width: ${Math.min(100, Math.max(8, this.downloadPercent))}%`,
      'height: 100%',
      modelReady
        ? 'background: linear-gradient(90deg, #10b981, #22c55e)'
        : 'background: linear-gradient(90deg, #f59e0b, #38bdf8)',
      'transition: width 250ms ease',
    ].join(';');
    track.appendChild(fill);

    progressSection.appendChild(progressLabel);
    progressSection.appendChild(track);
    card.appendChild(progressSection);

    const desc = document.createElement('p');
    desc.textContent =
      this.currentStep === 'active'
        ? 'Asistente Nhiko activo en Picture-in-Picture y enviando stream de transcripción al Engine Offscreen.'
        : modelReady
          ? 'Modelo IA cargado y listo. Pulsa START para autorizar micrófono, abrir el oscilador de voz en Picture-in-Picture y hablar.'
          : 'Precalentando pesos GPU y gramática estructurada en segundo plano. El botón START se activará automáticamente al terminar.';
    desc.style.cssText = 'margin: 0; font-size: 14px; color: #d1d5db; line-height: 1.5;';
    card.appendChild(desc);

    if (this.currentStep === 'permissions') {
      const permBtn = document.createElement('button');
      permBtn.textContent = 'Permitir micrófono para SpeechRecognition';
      permBtn.style.cssText = [
        'padding: 10px 20px',
        'border-radius: 10px',
        'border: 1px solid rgba(59, 130, 246, 0.4)',
        'background: rgba(37, 99, 235, 0.25)',
        'color: #93c5fd',
        'font-weight: 600',
        'font-size: 13px',
        'cursor: pointer',
      ].join(';');
      permBtn.addEventListener('click', () => {
        void this.requestMicrophonePermission();
      });
      card.appendChild(permBtn);
    }

    const startBtn = document.createElement('button');
    startBtn.disabled = !modelReady;
    startBtn.textContent = !modelReady
      ? `⏳ CARGANDO MODELO IA (${this.downloadPercent}%)...`
      : this.currentStep === 'active'
        ? 'Reabrir PiP / Reiniciar Escucha'
        : 'START';
    startBtn.style.cssText = [
      'padding: 14px 36px',
      'border-radius: 10px',
      modelReady
        ? 'border: 1px solid #38bdf8'
        : 'border: 1px solid rgba(255, 255, 255, 0.12)',
      modelReady
        ? 'background: linear-gradient(180deg, #0284c7 0%, #0369a1 100%)'
        : 'background: rgba(255, 255, 255, 0.06)',
      modelReady ? 'color: #ffffff' : 'color: #9ca3af',
      'font-weight: 700',
      'font-size: 15px',
      'letter-spacing: 1.2px',
      modelReady ? 'cursor: pointer' : 'cursor: not-allowed',
      modelReady
        ? 'box-shadow: 0 0 24px rgba(56, 189, 248, 0.4)'
        : 'box-shadow: none',
      'transition: all 200ms ease',
    ].join(';');
    startBtn.addEventListener('click', () => {
      if (!this.isModelLoaded()) {
        return;
      }
      if (this.currentStep !== 'ready' && this.currentStep !== 'active') {
        void this.requestMicrophonePermission().then(() => {
          this.startAssistantSession();
        });
      } else {
        this.startAssistantSession();
      }
    });
    card.appendChild(startBtn);

    if (this.currentStep === 'ready' || this.currentStep === 'active') {
      const transcriptBox = document.createElement('div');
      transcriptBox.style.cssText = [
        'width: 100%',
        'padding: 10px 14px',
        'border-radius: 8px',
        'background: rgba(0, 0, 0, 0.35)',
        'color: #7dd3fc',
        'font-size: 13px',
        'font-style: italic',
        'box-sizing: border-box',
      ].join(';');
      this.transcriptBoxEl = transcriptBox;
      card.appendChild(transcriptBox);

      const responseBox = document.createElement('div');
      responseBox.style.cssText = [
        'width: 100%',
        'padding: 10px 14px',
        'border-radius: 8px',
        'background: rgba(255, 255, 255, 0.05)',
        'color: #e5e7eb',
        'font-size: 13px',
        'box-sizing: border-box',
      ].join(';');
      this.responseBoxEl = responseBox;
      card.appendChild(responseBox);

      this.updateLiveBoxes();
    }

    root.appendChild(card);
  }

  private emitSynced(status: string): void {
    this.pulse(SignalType.SYNCED, {
      status,
    });
  }
}
