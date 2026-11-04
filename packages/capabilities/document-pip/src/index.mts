import {
  DocumentPip as DocumentPipDriver,
  PipEvent,
} from '@extensio/driver-document-pip';
import { Capability, type Disposition, type Signal } from '@extensio/uca/core';
import {
  __ID__,
  AIM,
  DEFAULT_HEIGHT,
  DEFAULT_SPEAK_TEXT,
  DEFAULT_USER_TEXT,
  DEFAULT_WIDTH,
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
    rgbPrimary: '94, 234, 212',
    rgbSecondary: '56, 189, 248',
    rgbAccent: '153, 246, 228',
    textAccent: '#99f6e4',
    badgeBg: 'rgba(94, 234, 212, 0.10)',
    badgeBorder: 'rgba(153, 246, 228, 0.28)',
    breathSpeed: 1.1,
    waveSpeed: 0.75,
    waveAmplitude: 14,
  },
  thinking: {
    label: 'Reflexionando',
    rgbPrimary: '165, 180, 252',
    rgbSecondary: '196, 181, 253',
    rgbAccent: '224, 231, 255',
    textAccent: '#c4b5fd',
    badgeBg: 'rgba(165, 180, 252, 0.12)',
    badgeBorder: 'rgba(196, 181, 253, 0.30)',
    breathSpeed: 1.4,
    waveSpeed: 1.05,
    waveAmplitude: 18,
  },
  speaking: {
    label: 'Hablando',
    rgbPrimary: '125, 211, 252',
    rgbSecondary: '94, 234, 212',
    rgbAccent: '186, 230, 253',
    textAccent: '#bae6fd',
    badgeBg: 'rgba(125, 211, 252, 0.12)',
    badgeBorder: 'rgba(186, 230, 253, 0.32)',
    breathSpeed: 1.65,
    waveSpeed: 1.35,
    waveAmplitude: 24,
  },
  idle: {
    label: 'En calma',
    rgbPrimary: '148, 163, 184',
    rgbSecondary: '100, 116, 139',
    rgbAccent: '203, 213, 225',
    textAccent: '#cbd5e1',
    badgeBg: 'rgba(148, 163, 184, 0.10)',
    badgeBorder: 'rgba(203, 213, 225, 0.22)',
    breathSpeed: 0.7,
    waveSpeed: 0.45,
    waveAmplitude: 7,
  },
};

export class DocumentPip extends Capability<Body> {
  public static readonly __ID__: string = __ID__;
  public static readonly AIM: string = AIM;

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
  private animationFrameId?: number;
  private currentMode: OscillatorMode = 'idle';
  private currentUserText = DEFAULT_USER_TEXT;
  private currentSpeakText = DEFAULT_SPEAK_TEXT;
  private currentActions: PipAction[] = [];
  private smoothedAmplitude = 10;
  private canvasEl?: HTMLCanvasElement;
  private userTextElement?: HTMLElement;
  private speakTextElement?: HTMLElement;
  private actionsBadgeElement?: HTMLElement;
  private modeBadgeElement?: HTMLElement;
  private statusDotElement?: HTMLElement;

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
    if (!DocumentPip.isExtensionPage()) {
      return [];
    }
    return [
      SignalType.OPEN,
      SignalType.UPDATE,
      SignalType.CLOSE,
    ];
  }

  public constructor(id: string = __ID__) {
    super(id);
  }

  public override denervate(): void {
    this.stopOscillatorAnimation();
    DocumentPipDriver.close();
    this.pipWindow = null;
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

    const pipWindow = await DocumentPipDriver.open({
      width: payload.width ?? DEFAULT_WIDTH,
      height: payload.height ?? DEFAULT_HEIGHT,
    });

    if (!pipWindow) {
      return;
    }

    this.pipWindow = pipWindow;
    this.mountCalmOscillator(pipWindow);
    this.startOscillatorAnimation();

    pipWindow.addEventListener(
      PipEvent.PageHide,
      () => {
        this.stopOscillatorAnimation();
        this.pipWindow = null;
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
      mode: this.currentMode,
      speakText: this.currentSpeakText,
      userText: this.currentUserText,
    });
  }

  private handleUpdate(signal: Signal): void {
    const {
      value,
    } = signal;
    const rawPayload = this.extractPayload<UpdatePayload>(value);
    const parsed = updatePayloadSchema.safeParse(rawPayload);
    if (!parsed.success) {
      return;
    }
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
    if (this.userTextElement) {
      this.userTextElement.textContent = this.currentUserText;
    }
    if (this.speakTextElement) {
      this.speakTextElement.textContent = this.currentSpeakText;
    }
    if (this.actionsBadgeElement) {
      this.actionsBadgeElement.textContent = this.formatActionsLabel();
    }

    this.pulse(SignalType.UPDATED, {
      actions: this.currentActions,
      active: Boolean(this.pipWindow && !this.pipWindow.closed),
      caption: this.currentSpeakText,
      mode: this.currentMode,
      speakText: this.currentSpeakText,
      userText: this.currentUserText,
    });
  }

  private handleClose(): void {
    this.stopOscillatorAnimation();
    DocumentPipDriver.close();
    this.pipWindow = null;
    this.pulse(SignalType.CLOSED, {
      active: false,
      mode: 'idle',
    });
  }

  private formatActionsLabel(): string {
    if (this.currentActions.length === 0) {
      return '100% Local';
    }
    return this.currentActions.map((action) => action.type).join(' · ');
  }

  private applyCalmTheme(): void {
    const theme = CALM_THEMES[this.currentMode] ?? CALM_THEMES.idle;
    if (this.modeBadgeElement) {
      this.modeBadgeElement.textContent = theme.label;
      this.modeBadgeElement.style.background = theme.badgeBg;
      this.modeBadgeElement.style.borderColor = theme.badgeBorder;
      this.modeBadgeElement.style.color = theme.textAccent;
    }
    if (this.statusDotElement) {
      this.statusDotElement.style.background = theme.textAccent;
      this.statusDotElement.style.boxShadow = `0 0 12px rgba(${theme.rgbPrimary}, 0.7)`;
    }
  }

  private mountCalmOscillator(targetWindow: Window): void {
    const doc = targetWindow.document;
    doc.title = 'Nhiko — Asesor Inmobiliario Personal';
    doc.body.innerHTML = '';
    doc.body.style.cssText = [
      'margin: 0',
      'padding: 12px 16px',
      'height: 100vh',
      'box-sizing: border-box',
      'background: radial-gradient(circle at 50% 42%, #131d31 0%, #090e18 100%)',
      'color: #e2e8f0',
      'font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      'display: flex',
      'flex-direction: column',
      'align-items: center',
      'justify-content: space-between',
      'gap: 8px',
      'user-select: none',
      'overflow: hidden',
    ].join(';');

    const header = doc.createElement('div');
    header.style.cssText = [
      'width: 100%',
      'display: flex',
      'justify-content: space-between',
      'align-items: center',
    ].join(';');

    const brandGroup = doc.createElement('div');
    brandGroup.style.cssText = [
      'display: flex',
      'align-items: center',
      'gap: 8px',
    ].join(';');

    const statusDot = doc.createElement('span');
    statusDot.style.cssText = [
      'width: 7px',
      'height: 7px',
      'border-radius: 50%',
      'display: inline-block',
      'transition: background 700ms ease, box-shadow 700ms ease',
    ].join(';');
    this.statusDotElement = statusDot;

    const title = doc.createElement('span');
    title.textContent = 'Nhiko';
    title.style.cssText = [
      'font-size: 13px',
      'font-weight: 600',
      'letter-spacing: 0.4px',
      'color: #f1f5f9',
    ].join(';');

    const actionsBadge = doc.createElement('span');
    actionsBadge.textContent = this.formatActionsLabel();
    actionsBadge.style.cssText = [
      'font-size: 10px',
      'color: #94a3b8',
      'padding: 2px 7px',
      'border-radius: 999px',
      'background: rgba(255, 255, 255, 0.04)',
      'border: 1px solid rgba(255, 255, 255, 0.08)',
    ].join(';');
    this.actionsBadgeElement = actionsBadge;

    brandGroup.appendChild(statusDot);
    brandGroup.appendChild(title);
    brandGroup.appendChild(actionsBadge);

    const modeBadge = doc.createElement('span');
    modeBadge.style.cssText = [
      'padding: 3px 11px',
      'border-radius: 999px',
      'border: 1px solid rgba(255, 255, 255, 0.14)',
      'font-size: 11px',
      'font-weight: 500',
      'letter-spacing: 0.3px',
      'transition: all 700ms ease',
    ].join(';');
    this.modeBadgeElement = modeBadge;

    header.appendChild(brandGroup);
    header.appendChild(modeBadge);

    const stage = doc.createElement('div');
    stage.style.cssText = [
      'position: relative',
      'width: 100%',
      'height: 74px',
      'display: flex',
      'align-items: center',
      'justify-content: center',
      'border-radius: 14px',
      'background: rgba(15, 23, 42, 0.35)',
      'border: 1px solid rgba(255, 255, 255, 0.05)',
      'overflow: hidden',
      'flex-shrink: 0',
    ].join(';');

    const canvas = doc.createElement('canvas');
    canvas.width = 680;
    canvas.height = 160;
    canvas.style.cssText = [
      'width: 100%',
      'height: 100%',
      'display: block',
    ].join(';');
    this.canvasEl = canvas;
    stage.appendChild(canvas);

    const dialogueBox = doc.createElement('div');
    dialogueBox.style.cssText = [
      'width: 100%',
      'display: flex',
      'flex-direction: column',
      'gap: 6px',
      'flex: 1',
      'min-height: 0',
    ].join(';');

    const userRow = doc.createElement('div');
    userRow.style.cssText = [
      'width: 100%',
      'padding: 6px 10px',
      'box-sizing: border-box',
      'border-radius: 10px',
      'background: rgba(15, 23, 42, 0.55)',
      'border: 1px solid rgba(255, 255, 255, 0.06)',
      'display: flex',
      'align-items: center',
      'gap: 6px',
    ].join(';');

    const userLabel = doc.createElement('span');
    userLabel.textContent = 'Tú:';
    userLabel.style.cssText = [
      'font-size: 10px',
      'font-weight: 600',
      'text-transform: uppercase',
      'letter-spacing: 0.4px',
      'color: #94a3b8',
      'flex-shrink: 0',
    ].join(';');

    const userTextEl = doc.createElement('div');
    userTextEl.id = 'nhiko-pip-user-text';
    userTextEl.textContent = this.currentUserText;
    userTextEl.style.cssText = [
      'font-size: 11px',
      'color: #94a3b8',
      'white-space: nowrap',
      'overflow: hidden',
      'text-overflow: ellipsis',
      'width: 100%',
    ].join(';');
    this.userTextElement = userTextEl;

    userRow.appendChild(userLabel);
    userRow.appendChild(userTextEl);

    const assistantWrap = doc.createElement('div');
    assistantWrap.style.cssText = [
      'width: 100%',
      'padding: 8px 12px',
      'box-sizing: border-box',
      'border-radius: 12px',
      'background: rgba(255, 255, 255, 0.04)',
      'border: 1px solid rgba(255, 255, 255, 0.08)',
      'flex: 1',
      'display: flex',
      'flex-direction: column',
      'justify-content: center',
      'gap: 3px',
      'overflow: hidden',
    ].join(';');

    const assistantLabel = doc.createElement('span');
    assistantLabel.textContent = 'Nhiko:';
    assistantLabel.style.cssText = [
      'font-size: 10px',
      'font-weight: 600',
      'text-transform: uppercase',
      'letter-spacing: 0.4px',
      'color: #7dd3fc',
    ].join(';');

    const speakTextEl = doc.createElement('div');
    speakTextEl.id = 'nhiko-pip-speak-text';
    speakTextEl.textContent = this.currentSpeakText;
    speakTextEl.style.cssText = [
      'width: 100%',
      'font-size: 12px',
      'font-weight: 400',
      'line-height: 1.4',
      'color: #f1f5f9',
      'display: -webkit-box',
      '-webkit-line-clamp: 3',
      '-webkit-box-orient: vertical',
      'overflow: hidden',
      'text-overflow: ellipsis',
      'transition: color 500ms ease',
    ].join(';');
    this.speakTextElement = speakTextEl;

    assistantWrap.appendChild(assistantLabel);
    assistantWrap.appendChild(speakTextEl);

    dialogueBox.appendChild(userRow);
    dialogueBox.appendChild(assistantWrap);

    doc.body.appendChild(header);
    doc.body.appendChild(stage);
    doc.body.appendChild(dialogueBox);

    this.applyCalmTheme();
  }

  private startOscillatorAnimation(): void {
    this.stopOscillatorAnimation();
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = (now - startTime) / 1000;
      this.renderCalmSilkFrame(elapsed);
      if (this.pipWindow && !this.pipWindow.closed) {
        this.animationFrameId = this.pipWindow.requestAnimationFrame(tick);
      }
    };

    if (this.pipWindow) {
      this.animationFrameId = this.pipWindow.requestAnimationFrame(tick);
    }
  }

  private stopOscillatorAnimation(): void {
    if (this.animationFrameId !== undefined && this.pipWindow) {
      try {
        this.pipWindow.cancelAnimationFrame(this.animationFrameId);
      } catch {
        // Ignore if window already closed
      }
    }
    this.animationFrameId = undefined;
  }

  private renderCalmSilkFrame(elapsedSeconds: number): void {
    const canvas = this.canvasEl;
    if (!canvas) {
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }

    const w = canvas.width;
    const h = canvas.height;
    const centerX = w / 2;
    const centerY = h / 2;
    const theme = CALM_THEMES[this.currentMode] ?? CALM_THEMES.idle;

    this.smoothedAmplitude +=
      (theme.waveAmplitude - this.smoothedAmplitude) * 0.035;

    ctx.clearRect(0, 0, w, h);

    const breathCycle = (Math.sin(elapsedSeconds * theme.breathSpeed) + 1) / 2;
    const outerHaloRadius = 56 + breathCycle * 22;
    const innerOrbRadius = 18 + breathCycle * 7;

    const haloGrad = ctx.createRadialGradient(
      centerX,
      centerY,
      4,
      centerX,
      centerY,
      outerHaloRadius * 1.6,
    );
    haloGrad.addColorStop(
      0,
      `rgba(${theme.rgbAccent}, ${0.22 + breathCycle * 0.1})`,
    );
    haloGrad.addColorStop(
      0.45,
      `rgba(${theme.rgbPrimary}, ${0.1 + breathCycle * 0.06})`,
    );
    haloGrad.addColorStop(1, 'rgba(9, 14, 24, 0)');
    ctx.fillStyle = haloGrad;
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.beginPath();
    ctx.arc(
      centerX,
      centerY,
      innerOrbRadius + 12 + breathCycle * 8,
      0,
      Math.PI * 2,
    );
    ctx.strokeStyle = `rgba(${theme.rgbAccent}, ${0.12 - breathCycle * 0.05})`;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const orbGrad = ctx.createRadialGradient(
      centerX,
      centerY,
      2,
      centerX,
      centerY,
      innerOrbRadius,
    );
    orbGrad.addColorStop(0, `rgba(${theme.rgbAccent}, 0.55)`);
    orbGrad.addColorStop(0.6, `rgba(${theme.rgbPrimary}, 0.22)`);
    orbGrad.addColorStop(1, `rgba(${theme.rgbPrimary}, 0)`);
    ctx.beginPath();
    ctx.arc(centerX, centerY, innerOrbRadius, 0, Math.PI * 2);
    ctx.fillStyle = orbGrad;
    ctx.fill();
    ctx.restore();

    const ribbons = [
      {
        rgb: theme.rgbSecondary,
        freq: 0.0055,
        speed: theme.waveSpeed * 0.7,
        phaseOffset: 0,
        ampScale: 0.75,
        fillAlpha: 0.1,
        strokeAlpha: 0.28,
      },
      {
        rgb: theme.rgbPrimary,
        freq: 0.0072,
        speed: -theme.waveSpeed * 0.9,
        phaseOffset: 2.1,
        ampScale: 1.0,
        fillAlpha: 0.13,
        strokeAlpha: 0.42,
      },
      {
        rgb: theme.rgbAccent,
        freq: 0.0088,
        speed: theme.waveSpeed * 1.1,
        phaseOffset: 4.2,
        ampScale: 0.6,
        fillAlpha: 0.08,
        strokeAlpha: 0.55,
      },
    ];

    for (const ribbon of ribbons) {
      ctx.save();
      ctx.beginPath();

      const phase = elapsedSeconds * ribbon.speed + ribbon.phaseOffset;
      for (let x = 0; x <= w; x += 8) {
        const normX = (x - centerX) / (w / 2);
        const envelope = Math.exp(-normX * normX * 2.2);
        const yOffset =
          (Math.sin(x * ribbon.freq + phase) * 0.7 +
            Math.cos(x * ribbon.freq * 0.6 - phase * 0.8) * 0.3) *
          this.smoothedAmplitude *
          ribbon.ampScale *
          envelope;
        const y = centerY + yOffset;
        if (x === 0) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }
      }

      ctx.strokeStyle = `rgba(${ribbon.rgb}, ${ribbon.strokeAlpha})`;
      ctx.lineWidth = 2.2;
      ctx.stroke();

      ctx.lineTo(w, centerY + 42);
      ctx.lineTo(0, centerY + 42);
      ctx.closePath();
      const veilGrad = ctx.createLinearGradient(
        0,
        centerY - 30,
        0,
        centerY + 42,
      );
      veilGrad.addColorStop(0, `rgba(${ribbon.rgb}, ${ribbon.fillAlpha})`);
      veilGrad.addColorStop(1, `rgba(${ribbon.rgb}, 0)`);
      ctx.fillStyle = veilGrad;
      ctx.fill();
      ctx.restore();
    }
  }
}

