import { Capability, type Disposition, type Signal } from '@extensio/uca/core';
import {
  __ID__,
  AIM,
  DEFAULT_HEIGHT,
  DEFAULT_SPEAK_TEXT,
  DEFAULT_USER_TEXT,
  DEFAULT_WIDTH,
  NHIKO_LOGO_SVG,
} from './constants.mts';
import {
  closePayloadSchema,
  openPayloadSchema,
  statePayloadSchema,
  updatePayloadSchema,
} from './schema.mts';
import {
  DataType,
  SignalType,
  type Body,
  type OpenPayload,
  type OscillatorMode,
  type PipAction,
  type UpdatePayload,
} from './types.mts';

const PIP_PAGE_HIDE_EVENT = 'pagehide';

class DocumentPipRuntime {
  private static pipWindow: Window | null = null;

  public static isActive(): boolean {
    return Boolean(
      DocumentPipRuntime.pipWindow && !DocumentPipRuntime.pipWindow.closed,
    );
  }

  public static async open(options?: {
    width?: number;
    height?: number;
  }): Promise<Window | null> {
    let resolvedWindow: Window | null = null;
    if (typeof window !== 'undefined') {
      const pipApi = (
        window as Window & {
          documentPictureInPicture?: {
            window?: Window | null;
            requestWindow?: (opts?: {
              width?: number;
              height?: number;
            }) => Promise<Window>;
          };
        }
      ).documentPictureInPicture;

      if (DocumentPipRuntime.isActive() && DocumentPipRuntime.pipWindow) {
        resolvedWindow = DocumentPipRuntime.pipWindow;
      } else if (pipApi?.window && !pipApi.window.closed) {
        DocumentPipRuntime.pipWindow = pipApi.window;
        resolvedWindow = pipApi.window;
      } else if (typeof pipApi?.requestWindow === 'function') {
        try {
          const requested = await pipApi.requestWindow({
            height: options?.height,
            width: options?.width,
          });
          DocumentPipRuntime.pipWindow = requested;
          requested.addEventListener(
            PIP_PAGE_HIDE_EVENT,
            () => {
              if (DocumentPipRuntime.pipWindow === requested) {
                DocumentPipRuntime.pipWindow = null;
              }
            },
            { once: true },
          );
          resolvedWindow = requested;
        } catch {
          resolvedWindow = DocumentPipRuntime.openPopupFallback(options);
        }
      } else {
        resolvedWindow = DocumentPipRuntime.openPopupFallback(options);
      }
    }
    return resolvedWindow;
  }

  public static async requestMicrophoneDeviceId(): Promise<string | undefined> {
    let resolvedDeviceId: string | undefined;
    try {
      const mediaDevices = globalThis.navigator?.mediaDevices;
      if (mediaDevices && typeof mediaDevices.getUserMedia === 'function') {
        const stream = await mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
          },
        });
        const tracks = stream.getAudioTracks();
        const primaryTrack = tracks[0];
        const settings =
          typeof primaryTrack?.getSettings === 'function'
            ? primaryTrack.getSettings()
            : undefined;
        if (
          typeof settings?.deviceId === 'string' &&
          settings.deviceId.trim().length > 0
        ) {
          resolvedDeviceId = settings.deviceId.trim();
        }
        for (const track of tracks) {
          try {
            track.stop();
          } catch {
            // Ignore track stop errors
          }
        }
        if (
          (!resolvedDeviceId || resolvedDeviceId === 'default') &&
          typeof mediaDevices.enumerateDevices === 'function'
        ) {
          const devices = await mediaDevices.enumerateDevices();
          const audioInput = devices.find(
            (device) =>
              device.kind === 'audioinput' &&
              Boolean(device.deviceId) &&
              device.deviceId !== 'default' &&
              device.deviceId !== 'communications',
          );
          if (audioInput?.deviceId) {
            resolvedDeviceId = audioInput.deviceId;
          }
        }
      }
    } catch {
      resolvedDeviceId = undefined;
    }
    return resolvedDeviceId;
  }

  private static openPopupFallback(options?: {
    width?: number;
    height?: number;
  }): Window | null {
    let popupWindow: Window | null = null;
    if (typeof window !== 'undefined' && typeof window.open === 'function') {
      const width = options?.width ?? DEFAULT_WIDTH;
      const height = options?.height ?? DEFAULT_HEIGHT;
      const features = `popup=yes,width=${width},height=${height}`;
      popupWindow = window.open('', '_blank', features);
      if (popupWindow) {
        DocumentPipRuntime.pipWindow = popupWindow;
        popupWindow.addEventListener(
          PIP_PAGE_HIDE_EVENT,
          () => {
            if (DocumentPipRuntime.pipWindow === popupWindow) {
              DocumentPipRuntime.pipWindow = null;
            }
          },
          { once: true },
        );
      }
    }
    return popupWindow;
  }

  public static close(): void {
    if (DocumentPipRuntime.pipWindow && !DocumentPipRuntime.pipWindow.closed) {
      DocumentPipRuntime.pipWindow.close();
    }
    DocumentPipRuntime.pipWindow = null;
  }
}

interface CalmTheme {
  label: string;
  rgbPrimary: string;
  rgbSecondary: string;
  rgbAccent: string;
  textAccent: string;
  badgeBg: string;
  badgeBorder: string;
  breathSpeed: number;
  waveSpeed: number;
  waveAmplitude: number;
}

const CALM_THEMES: Record<OscillatorMode, CalmTheme> = {
  listening: {
    label: 'Escuchando',
    rgbPrimary: '16, 185, 129',
    rgbSecondary: '200, 155, 94',
    rgbAccent: '5, 150, 105',
    textAccent: '#0F766E',
    badgeBg: 'rgba(16, 185, 129, 0.14)',
    badgeBorder: 'rgba(16, 185, 129, 0.34)',
    breathSpeed: 1.1,
    waveSpeed: 0.75,
    waveAmplitude: 14,
  },
  thinking: {
    label: 'Reflexionando',
    rgbPrimary: '200, 155, 94',
    rgbSecondary: '20, 33, 61',
    rgbAccent: '180, 126, 56',
    textAccent: '#9A6B26',
    badgeBg: 'rgba(200, 155, 94, 0.18)',
    badgeBorder: 'rgba(200, 155, 94, 0.42)',
    breathSpeed: 1.4,
    waveSpeed: 1.05,
    waveAmplitude: 18,
  },
  speaking: {
    label: 'Hablando',
    rgbPrimary: '200, 155, 94',
    rgbSecondary: '245, 158, 11',
    rgbAccent: '180, 126, 56',
    textAccent: '#14213D',
    badgeBg: 'rgba(200, 155, 94, 0.22)',
    badgeBorder: 'rgba(200, 155, 94, 0.48)',
    breathSpeed: 1.65,
    waveSpeed: 1.35,
    waveAmplitude: 24,
  },
  idle: {
    label: 'En calma',
    rgbPrimary: '20, 33, 61',
    rgbSecondary: '200, 155, 94',
    rgbAccent: '71, 85, 105',
    textAccent: '#14213D',
    badgeBg: 'rgba(20, 33, 61, 0.08)',
    badgeBorder: 'rgba(20, 33, 61, 0.20)',
    breathSpeed: 0.7,
    waveSpeed: 0.45,
    waveAmplitude: 7,
  },
};

export class DocumentPip extends Capability<Body> {
  public static readonly __ID__: string = __ID__;
  public static readonly AIM: string = AIM;

  private static activePipWindow: Window | null = null;

  public static isOpen(): boolean {
    const nativeWindow = (
      globalThis as unknown as {
        documentPictureInPicture?: { window?: Window | null };
      }
    ).documentPictureInPicture?.window;
    const candidate = DocumentPip.activePipWindow ?? nativeWindow ?? null;
    return Boolean(candidate && !candidate.closed);
  }

  public static override disposition: Disposition<Body> = {
    aim: {
      description: DocumentPip.AIM,
      body: {
        active: false,
        mode: 'idle',
        userText: DEFAULT_USER_TEXT,
        speakText: DEFAULT_SPEAK_TEXT,
      },
    },
    reactTo: DocumentPip.resolveReactTo(),
    inputs: [
      {
        signal: SignalType.OPEN,
        type: DataType.OPEN_PAYLOAD,
        schema: openPayloadSchema,
        description:
          'Abrir la ventana flotante Document PiP donde se muestra el texto del usuario y las respuestas de Nhiko (speakText)',
        handler: DocumentPip.prototype.handleOpen,
      },
      {
        signal: SignalType.UPDATE,
        type: DataType.UPDATE_PAYLOAD,
        schema: updatePayloadSchema,
        description:
          'Actualizar en la ventana Document PiP el modo, el texto del usuario (userText), la respuesta de Nhiko (speakText) y sus acciones',
        handler: DocumentPip.prototype.handleUpdate,
      },
      {
        signal: SignalType.CLOSE,
        type: DataType.CLOSE_PAYLOAD,
        schema: closePayloadSchema,
        description: 'Cerrar la ventana flotante Document PiP',
        handler: DocumentPip.prototype.handleClose,
      },
    ],
    outputs: [
      {
        signal: SignalType.OPENED,
        type: DataType.STATE_PAYLOAD,
        schema: statePayloadSchema,
        description:
          'Confirmación de que la ventana Document PiP de Nhiko está abierta',
      },
      {
        signal: SignalType.UPDATED,
        type: DataType.STATE_PAYLOAD,
        schema: statePayloadSchema,
        description:
          'Confirmación de que el texto del usuario y la respuesta de Nhiko se han actualizado en Document PiP',
      },
      {
        signal: SignalType.CLOSED,
        type: DataType.STATE_PAYLOAD,
        schema: statePayloadSchema,
        description:
          'Notificación de que la ventana Document PiP se ha cerrado',
      },
    ],
  };

  private pipWindow: Window | null = null;
  private currentMode: OscillatorMode = 'idle';
  private currentUserText = DEFAULT_USER_TEXT;
  private currentSpeakText = DEFAULT_SPEAK_TEXT;
  private currentActions: PipAction[] = [];
  private userRowElement?: HTMLElement;
  private userTextElement?: HTMLElement;
  private speakTextElement?: HTMLElement;
  private statusGroupElement?: HTMLElement;
  private modeBadgeElement?: HTMLElement;
  private statusDotElement?: HTMLElement;

  private static isExtensionPage(): boolean {
    const hasDocument = typeof document !== 'undefined';
    const isExtensionProtocol = Boolean(
      globalThis.location?.protocol?.endsWith('-extension:'),
    );
    const isOffscreenPage = Boolean(
      globalThis.location?.pathname?.endsWith('/engine/offscreen.html'),
    );
    return hasDocument && isExtensionProtocol && !isOffscreenPage;
  }

  private static resolveReactTo(): string[] {
    let signals: string[] = [];
    if (DocumentPip.isExtensionPage()) {
      signals = [
        SignalType.OPEN,
        SignalType.UPDATE,
        SignalType.CLOSE,
      ];
    }
    return signals;
  }

  public constructor(id: string = __ID__) {
    super(id);
  }

  public override denervate(): void {
    DocumentPipRuntime.close();
    this.pipWindow = null;
    DocumentPip.activePipWindow = null;
    super.denervate();
  }

  private async handleOpen(signal: Signal): Promise<void> {
    const {
      value,
    } = signal;
    const rawPayload = this.extractPayload<OpenPayload>(value);
    const parsed = openPayloadSchema.safeParse(rawPayload ?? {});
    const payload = parsed.success ? parsed.data : {};

    this.currentMode = payload.mode ?? 'thinking';
    if (payload.userText !== undefined) {
      this.currentUserText = payload.userText;
    }
    const resolvedSpeakText = payload.speakText ?? payload.caption;
    if (resolvedSpeakText !== undefined) {
      this.currentSpeakText = resolvedSpeakText;
    }
    if (payload.actions !== undefined) {
      this.currentActions = payload.actions;
    }

    const pipWindow = await DocumentPipRuntime.open({
      width: payload.width ?? DEFAULT_WIDTH,
      height: payload.height ?? DEFAULT_HEIGHT,
    });

    if (pipWindow) {
      this.pipWindow = pipWindow;
      DocumentPip.activePipWindow = pipWindow;
      this.mountConversationView(pipWindow);
      const deviceId = await DocumentPipRuntime.requestMicrophoneDeviceId();

      pipWindow.addEventListener(
        PIP_PAGE_HIDE_EVENT,
        () => {
          this.pipWindow = null;
          DocumentPip.activePipWindow = null;
          this.pulse(SignalType.CLOSED, {
            active: false,
            mode: 'idle',
          });
        },
        { once: true },
      );

      this.pulse(SignalType.OPENED, {
        actions: this.currentActions,
        active: true,
        caption: this.currentSpeakText,
        ...(deviceId && { deviceId }),
        mode: this.currentMode,
        speakText: this.currentSpeakText,
        userText: this.currentUserText,
      });
    }
  }

  private handleUpdate(signal: Signal): void {
    const {
      value,
    } = signal;
    const rawPayload = this.extractPayload<UpdatePayload>(value);
    const parsed = updatePayloadSchema.safeParse(rawPayload);
    if (parsed.success) {
      this.currentMode = parsed.data.mode;
      if (parsed.data.userText !== undefined) {
        this.currentUserText = parsed.data.userText;
      }
      const resolvedSpeakText = parsed.data.speakText ?? parsed.data.caption;
      if (resolvedSpeakText !== undefined) {
        this.currentSpeakText = resolvedSpeakText;
      }
      if (parsed.data.actions !== undefined) {
        this.currentActions = parsed.data.actions;
      }

      this.applyCalmTheme();
      this.syncConversationText();

      this.pulse(SignalType.UPDATED, {
        actions: this.currentActions,
        active: Boolean(this.pipWindow && !this.pipWindow.closed),
        caption: this.currentSpeakText,
        mode: this.currentMode,
        speakText: this.currentSpeakText,
        userText: this.currentUserText,
      });
    }
  }

  private handleClose(): void {
    DocumentPipRuntime.close();
    this.pipWindow = null;
    DocumentPip.activePipWindow = null;
    this.pulse(SignalType.CLOSED, {
      active: false,
      mode: 'idle',
    });
  }

  private syncConversationText(): void {
    if (this.userTextElement) {
      this.userTextElement.textContent = this.currentUserText;
    }
    if (this.userRowElement) {
      const hasUserMessage =
        Boolean(this.currentUserText.trim()) &&
        !this.currentUserText.startsWith('Start ·');
      this.userRowElement.style.display = hasUserMessage ? 'flex' : 'none';
    }
    if (this.speakTextElement) {
      this.speakTextElement.textContent = this.currentSpeakText;
    }
  }

  private applyCalmTheme(): void {
    const theme = CALM_THEMES[this.currentMode] ?? CALM_THEMES.idle;
    if (this.modeBadgeElement) {
      this.modeBadgeElement.textContent = theme.label;
    }
    if (this.statusGroupElement) {
      this.statusGroupElement.style.background = theme.badgeBg;
      this.statusGroupElement.style.borderColor = theme.badgeBorder;
      this.statusGroupElement.style.color = theme.textAccent;
    }
    if (this.statusDotElement) {
      this.statusDotElement.style.background = theme.textAccent;
      this.statusDotElement.style.boxShadow = `0 0 10px rgba(${theme.rgbPrimary}, 0.75)`;
    }
  }

  private mountConversationView(targetWindow: Window): void {
    const doc = targetWindow.document;
    doc.title = 'Nhiko — Asesor Inmobiliario Personal';
    doc.body.innerHTML = '';
    doc.body.style.cssText = [
      'margin: 0',
      'padding: 14px 16px',
      'height: 100vh',
      'box-sizing: border-box',
      'background: radial-gradient(circle at 18% 12%, rgba(200, 155, 94, 0.22) 0%, transparent 50%), linear-gradient(160deg, #FDFBF7 0%, #FAF5EC 55%, #F3E9D8 100%)',
      'color: #14213D',
      'font-family: "Plus Jakarta Sans", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      'display: flex',
      'flex-direction: column',
      'align-items: stretch',
      'justify-content: flex-start',
      'gap: 12px',
      'user-select: none',
      'overflow: hidden',
    ].join(';');

    const header = doc.createElement('div');
    header.style.cssText = [
      'width: 100%',
      'display: flex',
      'justify-content: space-between',
      'align-items: center',
      'flex-shrink: 0',
    ].join(';');

    const brandGroup = doc.createElement('div');
    brandGroup.style.cssText = [
      'display: flex',
      'align-items: center',
      'gap: 9px',
    ].join(';');

    const logoWrap = doc.createElement('span');
    logoWrap.innerHTML = NHIKO_LOGO_SVG;
    logoWrap.style.cssText = [
      'width: 26px',
      'height: 26px',
      'display: inline-flex',
      'align-items: center',
      'justify-content: center',
      'flex-shrink: 0',
      'filter: drop-shadow(0 3px 8px rgba(200, 155, 94, 0.28))',
    ].join(';');

    const title = doc.createElement('span');
    title.textContent = 'Nhiko';
    title.style.cssText = [
      'font-size: 15px',
      'font-weight: 700',
      'letter-spacing: 0.2px',
      'color: #14213D',
    ].join(';');

    brandGroup.appendChild(logoWrap);
    brandGroup.appendChild(title);

    const statusGroup = doc.createElement('div');
    statusGroup.style.cssText = [
      'display: inline-flex',
      'align-items: center',
      'gap: 7px',
      'padding: 4px 12px',
      'border-radius: 999px',
      'border: 1px solid rgba(200, 155, 94, 0.35)',
      'font-size: 11px',
      'font-weight: 600',
      'letter-spacing: 0.3px',
      'transition: all 500ms ease',
    ].join(';');

    const statusDot = doc.createElement('span');
    statusDot.style.cssText = [
      'width: 6px',
      'height: 6px',
      'border-radius: 50%',
      'display: inline-block',
      'flex-shrink: 0',
      'transition: background 500ms ease, box-shadow 500ms ease',
    ].join(';');
    this.statusDotElement = statusDot;

    const modeLabel = doc.createElement('span');
    this.modeBadgeElement = modeLabel;

    statusGroup.appendChild(statusDot);
    statusGroup.appendChild(modeLabel);
    this.statusGroupElement = statusGroup;

    header.appendChild(brandGroup);
    header.appendChild(statusGroup);

    const dialogueBox = doc.createElement('div');
    dialogueBox.style.cssText = [
      'width: 100%',
      'display: flex',
      'flex-direction: column',
      'gap: 8px',
      'flex: 1',
      'min-height: 0',
      'overflow-y: auto',
    ].join(';');

    const userRow = doc.createElement('div');
    userRow.style.cssText = [
      'width: 100%',
      'padding: 8px 12px',
      'box-sizing: border-box',
      'border-radius: 10px',
      'background: rgba(255, 255, 255, 0.72)',
      'border: 1px solid rgba(20, 33, 61, 0.10)',
      'display: flex',
      'align-items: baseline',
      'gap: 6px',
      'flex-shrink: 0',
    ].join(';');
    this.userRowElement = userRow;

    const userLabel = doc.createElement('span');
    userLabel.textContent = 'Tú:';
    userLabel.style.cssText = [
      'font-size: 11px',
      'font-weight: 700',
      'text-transform: uppercase',
      'letter-spacing: 0.4px',
      'color: #64748B',
      'flex-shrink: 0',
    ].join(';');

    const userTextEl = doc.createElement('div');
    userTextEl.id = 'nhiko-pip-user-text';
    userTextEl.textContent = this.currentUserText;
    userTextEl.style.cssText = [
      'font-size: 12px',
      'line-height: 1.4',
      'color: #334155',
      'width: 100%',
    ].join(';');
    this.userTextElement = userTextEl;

    userRow.appendChild(userLabel);
    userRow.appendChild(userTextEl);

    const assistantWrap = doc.createElement('div');
    assistantWrap.style.cssText = [
      'width: 100%',
      'padding: 12px 14px',
      'box-sizing: border-box',
      'border-radius: 14px',
      'background: linear-gradient(180deg, #FFFFFF 0%, #FDF9F1 100%)',
      'border: 1px solid rgba(200, 155, 94, 0.32)',
      'box-shadow: 0 10px 26px -6px rgba(20, 33, 61, 0.08), 0 2px 8px rgba(200, 155, 94, 0.10)',
      'flex: 1',
      'display: flex',
      'flex-direction: column',
      'justify-content: flex-start',
      'gap: 6px',
      'overflow-y: auto',
    ].join(';');

    const assistantLabel = doc.createElement('span');
    assistantLabel.textContent = 'Nhiko:';
    assistantLabel.style.cssText = [
      'font-size: 11px',
      'font-weight: 700',
      'text-transform: uppercase',
      'letter-spacing: 0.4px',
      'color: #B5823B',
      'flex-shrink: 0',
    ].join(';');

    const speakTextEl = doc.createElement('div');
    speakTextEl.id = 'nhiko-pip-speak-text';
    speakTextEl.textContent = this.currentSpeakText;
    speakTextEl.style.cssText = [
      'width: 100%',
      'font-size: 13.5px',
      'font-weight: 500',
      'line-height: 1.55',
      'color: #14213D',
      'transition: color 500ms ease',
    ].join(';');
    this.speakTextElement = speakTextEl;

    assistantWrap.appendChild(assistantLabel);
    assistantWrap.appendChild(speakTextEl);

    dialogueBox.appendChild(userRow);
    dialogueBox.appendChild(assistantWrap);

    doc.body.appendChild(header);
    doc.body.appendChild(dialogueBox);

    this.applyCalmTheme();
    this.syncConversationText();
  }
}

