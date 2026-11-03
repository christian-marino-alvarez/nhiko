import {
  DocumentPip as DocumentPipDriver,
  PipEvent,
} from '@extensio/driver-document-pip';
import { Capability, type Disposition, type Signal } from '@extensio/uca/core';
import {
  __ID__,
  AIM,
  DEFAULT_HEIGHT,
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
    rgbPrimary: '94, 234, 212',   // Soft Seafoam (#5eead4)
    rgbSecondary: '56, 189, 248', // Soft Sky (#38bdf8)
    rgbAccent: '153, 246, 228',   // Mint Mist (#99f6e4)
    textAccent: '#99f6e4',
    badgeBg: 'rgba(94, 234, 212, 0.10)',
    badgeBorder: 'rgba(153, 246, 228, 0.28)',
    breathSpeed: 1.1,
    waveSpeed: 0.75,
    waveAmplitude: 14,
  },
  thinking: {
    label: 'Reflexionando',
    rgbPrimary: '165, 180, 252',  // Soft Periwinkle (#a5b4fc)
    rgbSecondary: '196, 181, 253',// Calm Lavender (#c4b5fd)
    rgbAccent: '224, 231, 255',   // Soft Mist (#e0e7ff)
    textAccent: '#c4b5fd',
    badgeBg: 'rgba(165, 180, 252, 0.12)',
    badgeBorder: 'rgba(196, 181, 253, 0.30)',
    breathSpeed: 1.4,
    waveSpeed: 1.05,
    waveAmplitude: 18,
  },
  speaking: {
    label: 'Hablando',
    rgbPrimary: '125, 211, 252',  // Serene Sky (#7dd3fc)
    rgbSecondary: '94, 234, 212', // Seafoam Aqua (#5eead4)
    rgbAccent: '186, 230, 253',   // Pearl Blue (#bae6fd)
    textAccent: '#bae6fd',
    badgeBg: 'rgba(125, 211, 252, 0.12)',
    badgeBorder: 'rgba(186, 230, 253, 0.32)',
    breathSpeed: 1.65,
    waveSpeed: 1.35,
    waveAmplitude: 24,
  },
  idle: {
    label: 'En calma',
    rgbPrimary: '148, 163, 184',  // Moonlight Slate (#94a3b8)
    rgbSecondary: '100, 116, 139',// Calm Slate (#64748b)
    rgbAccent: '203, 213, 225',   // Soft Silver (#cbd5e1)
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
      },
    },
    reactTo: DocumentPip.resolveReactTo(),
    inputs: [
      {
        signal: SignalType.OPEN,
        type: DataType.OPEN_PAYLOAD,
        schema: openPayloadSchema,
        description: 'Abrir la ventana flotante Document PiP con el oscilador sereno de Nhiko',
        handler: DocumentPip.prototype.handleOpen,
      },
      {
        signal: SignalType.UPDATE,
        type: DataType.UPDATE_PAYLOAD,
        schema: updatePayloadSchema,
        description: 'Actualizar el modo del oscilador sereno de Nhiko (idle, listening, thinking, speaking) y subtítulo',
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
        description: 'Confirmación de que la ventana Document PiP con el oscilador sereno de Nhiko está abierta',
      },
      {
        signal: SignalType.CLOSED,
        type: DataType.STATE_PAYLOAD,
        schema: statePayloadSchema,
        description: 'Notificación de que la ventana Document PiP se ha cerrado',
      },
    ],
  };

  private pipWindow: Window | null = null;
  private animationFrameId?: number;
  private currentMode: OscillatorMode = 'idle';
  private currentCaption = 'Te escucho con calma...';
  private smoothedAmplitude = 10;
  private canvasEl?: HTMLCanvasElement;
  private captionElement?: HTMLElement;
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

    this.currentMode = payload.mode ?? 'listening';
    if (payload.caption) {
      this.currentCaption = payload.caption;
    }

    console.info('[Nhiko:DocumentPip] Abriendo ventana Document PiP (Nhiko Calm Silk Oscillator)...');
    const pipWindow = await DocumentPipDriver.open({
      width: payload.width ?? DEFAULT_WIDTH,
      height: payload.height ?? DEFAULT_HEIGHT,
    });

    if (!pipWindow) {
      console.warn('[Nhiko:DocumentPip] No se pudo abrir Document PiP (API no disponible o sin gesto de usuario).');
      return;
    }

    console.info('[Nhiko:DocumentPip] Ventana Document PiP abierta con éxito.');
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
      active: true,
      mode: this.currentMode,
      caption: this.currentCaption,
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
    if (parsed.data.caption !== undefined) {
      this.currentCaption = parsed.data.caption;
    }
    console.info(
      `[Nhiko:DocumentPip] Oscilador Nhiko actualizado: mode="${this.currentMode}", caption="${this.currentCaption}"`,
    );
    this.applyCalmTheme();
    if (this.captionElement) {
      this.captionElement.textContent = this.currentCaption;
    }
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
    doc.title = 'Nhiko — Presencia Serena';
    doc.body.innerHTML = '';
    doc.body.style.cssText = [
      'margin: 0',
      'padding: 14px 18px',
      'height: 100vh',
      'box-sizing: border-box',
      'background: radial-gradient(circle at 50% 42%, #131d31 0%, #090e18 100%)',
      'color: #e2e8f0',
      'font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      'display: flex',
      'flex-direction: column',
      'align-items: center',
      'justify-content: space-between',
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
      'font-weight: 500',
      'letter-spacing: 0.4px',
      'color: #f1f5f9',
    ].join(';');

    brandGroup.appendChild(statusDot);
    brandGroup.appendChild(title);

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
      'height: 110px',
      'display: flex',
      'align-items: center',
      'justify-content: center',
      'border-radius: 16px',
      'background: rgba(15, 23, 42, 0.35)',
      'border: 1px solid rgba(255, 255, 255, 0.05)',
      'overflow: hidden',
    ].join(';');

    const canvas = doc.createElement('canvas');
    canvas.width = 680;
    canvas.height = 220;
    canvas.style.cssText = [
      'width: 100%',
      'height: 100%',
      'display: block',
    ].join(';');
    this.canvasEl = canvas;
    stage.appendChild(canvas);

    const captionWrap = doc.createElement('div');
    captionWrap.style.cssText = [
      'width: 100%',
      'padding: 8px 14px',
      'box-sizing: border-box',
      'border-radius: 12px',
      'background: rgba(255, 255, 255, 0.03)',
      'border: 1px solid rgba(255, 255, 255, 0.06)',
      'min-height: 36px',
      'display: flex',
      'align-items: center',
      'justify-content: center',
    ].join(';');

    const caption = doc.createElement('div');
    caption.textContent = this.currentCaption;
    caption.style.cssText = [
      'width: 100%',
      'text-align: center',
      'font-size: 12px',
      'font-weight: 400',
      'line-height: 1.4',
      'color: #cbd5e1',
      'display: -webkit-box',
      '-webkit-line-clamp: 2',
      '-webkit-box-orient: vertical',
      'overflow: hidden',
      'text-overflow: ellipsis',
      'transition: color 500ms ease',
    ].join(';');
    this.captionElement = caption;
    captionWrap.appendChild(caption);

    doc.body.appendChild(header);
    doc.body.appendChild(stage);
    doc.body.appendChild(captionWrap);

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

    // Smoothly interpolate wave amplitude so state transitions feel weightless and serene
    this.smoothedAmplitude += (theme.waveAmplitude - this.smoothedAmplitude) * 0.035;

    ctx.clearRect(0, 0, w, h);

    // 1. Slow diaphragmatic breathing orb in the center
    const breathCycle = (Math.sin(elapsedSeconds * theme.breathSpeed) + 1) / 2; // 0..1
    const outerHaloRadius = 72 + breathCycle * 28;
    const innerOrbRadius = 24 + breathCycle * 9;

    const haloGrad = ctx.createRadialGradient(
      centerX,
      centerY,
      4,
      centerX,
      centerY,
      outerHaloRadius * 1.6,
    );
    haloGrad.addColorStop(0, `rgba(${theme.rgbAccent}, ${0.22 + breathCycle * 0.10})`);
    haloGrad.addColorStop(0.45, `rgba(${theme.rgbPrimary}, ${0.10 + breathCycle * 0.06})`);
    haloGrad.addColorStop(1, 'rgba(9, 14, 24, 0)');
    ctx.fillStyle = haloGrad;
    ctx.fillRect(0, 0, w, h);

    // Subtle concentric breathing ring
    ctx.save();
    ctx.beginPath();
    ctx.arc(centerX, centerY, innerOrbRadius + 16 + breathCycle * 10, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(${theme.rgbAccent}, ${0.12 - breathCycle * 0.05})`;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Soft glowing core pearl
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

    // 2. Three slow, flowing silk aurora ribbons (no vertical bars, no fast spikes)
    const ribbons = [
      {
        rgb: theme.rgbSecondary,
        freq: 0.0055,
        speed: theme.waveSpeed * 0.7,
        phaseOffset: 0,
        ampScale: 0.75,
        fillAlpha: 0.10,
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
        // Smooth bell envelope so edges rest gently at the horizon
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

      // Soft silk veil fill toward the center line
      ctx.lineTo(w, centerY + 50);
      ctx.lineTo(0, centerY + 50);
      ctx.closePath();
      const veilGrad = ctx.createLinearGradient(0, centerY - 35, 0, centerY + 50);
      veilGrad.addColorStop(0, `rgba(${ribbon.rgb}, ${ribbon.fillAlpha})`);
      veilGrad.addColorStop(1, `rgba(${ribbon.rgb}, 0)`);
      ctx.fillStyle = veilGrad;
      ctx.fill();
      ctx.restore();
    }
  }
}
