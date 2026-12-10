import {
  Capability,
  onDispositionPresent,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import { GOOGLE_FONTS_STYLESHEET_URL } from '@nhiko/capability-css/constants';
import {
  __ID__,
  DataType,
  DEFAULT_PIP_LANGUAGE,
  NHIKO_LOGO_DATA_URI,
  NHIKO_LOGO_MARK_SVG,
  PIP_COMPACT_AUTO_SCREEN_MAX_WIDTH,
  PIP_COMPACT_HEIGHT,
  PIP_COMPACT_PREF_STORAGE_KEY,
  PIP_COMPACT_WIDTH,
  PIP_EXPANDED_HEIGHT,
  PIP_EXPANDED_WIDTH,
  PIP_HYBRID_STATUS_STORAGE_KEY,
  PIP_MIN_EXPANDED_HEIGHT,
  PIP_MIN_EXPANDED_WIDTH,
  PIP_REQUIREMENTS_LABELS_BY_LANGUAGE,
  PIP_SAVED_PROPERTIES_STORAGE_KEY,
  SignalType,
} from '../constants.mts';
import {
  closePayloadSchema,
  closedResultSchema,
  documentPipBodySchema,
  errorSchema,
  eventResultSchema,
  openPayloadSchema,
  openedResultSchema,
  updatePayloadSchema,
  updatedResultSchema,
} from '../schema.mts';
import type {
  DocumentPipBody,
  DocumentPipClosedResult,
  DocumentPipErrorResult,
  DocumentPipEventResult,
  DocumentPipOpenedResult,
  DocumentPipOpenPayload,
  DocumentPipUpdatedResult,
  DocumentPipUpdatePayload,
  PipCompactPrompt,
  PipViewModel,
  TranscriptDelta,
} from '../types.mts';

type PipOrbState = 'idle' | 'listening' | 'thinking' | 'speaking';

interface PipOrbRuntime {
  rafId: number;
  orbState: PipOrbState;
  pip: Window;
}

const pipOrbRuntimes = new WeakMap<DocumentPip, PipOrbRuntime>();
const pipEventTimestamps = new WeakMap<DocumentPip, number>();

interface DocumentPictureInPictureApi {
  window?: Window | null;
  requestWindow(options: { width: number; height: number }): Promise<Window>;
}

type WindowWithDocumentPip = Window & {
  documentPictureInPicture?: DocumentPictureInPictureApi;
};

function resolveDocumentPipApi(): DocumentPictureInPictureApi | null {
  const candidate =
    typeof window !== 'undefined'
      ? (window as WindowWithDocumentPip).documentPictureInPicture
      : undefined;
  return candidate ?? null;
}

function extractErrorInfo(err: unknown): { name: string; message: string } {
  let name = 'Error';
  let message = String(err);
  if (err instanceof Error) {
    name = err.name || 'Error';
    message = err.message || String(err);
  } else if (err && typeof err === 'object') {
    const record = err as { name?: unknown; message?: unknown };
    if (typeof record.name === 'string' && record.name.length > 0) {
      name = record.name;
    }
    if (typeof record.message === 'string' && record.message.length > 0) {
      message = record.message;
    }
  }
  return { name, message };
}

interface LiquidOrbConfig {
  speed: number;
  ampRatio: number;
  lobes: number;
  navyFill: string;
  isListening: boolean;
}

function resolveLiquidOrbConfig(orbState: PipOrbState): LiquidOrbConfig {
  let config: LiquidOrbConfig = {
    speed: 0.6,
    ampRatio: 0.024,
    lobes: 3,
    navyFill: '#14213D',
    isListening: false,
  };
  switch (orbState) {
    case 'listening':
      config = {
        speed: 1.4,
        ampRatio: 0.044,
        lobes: 3,
        navyFill: 'rgba(20, 33, 61, 0.90)',
        isListening: true,
      };
      break;
    case 'thinking':
      config = {
        speed: 2.8,
        ampRatio: 0.054,
        lobes: 3,
        navyFill: '#14213D',
        isListening: false,
      };
      break;
    case 'speaking':
      config = {
        speed: 2.2,
        ampRatio: 0.068,
        lobes: 4,
        navyFill: '#14213D',
        isListening: false,
      };
      break;
    default:
      break;
  }
  return config;
}

function syncOrbCanvasSize(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  dpr: number,
): void {
  const targetW = Math.round(width * dpr);
  const targetH = Math.round(height * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
}

function buildLiquidAccentGradient(
  ctx: CanvasRenderingContext2D,
  size: number,
  isListening: boolean,
): CanvasGradient {
  const gradient = ctx.createLinearGradient(0, 0, size, size);
  if (isListening) {
    gradient.addColorStop(0, 'rgba(76, 175, 80, 0.88)');
    gradient.addColorStop(0.55, 'rgba(200, 155, 94, 0.88)');
    gradient.addColorStop(1, 'rgba(242, 211, 153, 0.90)');
  } else {
    gradient.addColorStop(0, 'rgba(242, 211, 153, 0.92)');
    gradient.addColorStop(0.5, 'rgba(200, 155, 94, 0.88)');
    gradient.addColorStop(1, 'rgba(181, 130, 59, 0.86)');
  }
  return gradient;
}

function drawLiquidBlob(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  baseR: number,
  amp: number,
  lobes: number,
  rot: number,
  t: number,
  fill: string | CanvasGradient,
): void {
  const steps = 64;
  ctx.fillStyle = fill;
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const angle = (i / steps) * Math.PI * 2;
    const wave =
      Math.sin(angle * lobes + rot) * amp +
      Math.cos(angle * (lobes - 1) - t * 2.1) * (amp * 0.55);
    const radius = baseR + wave;
    const x = cx + Math.cos(angle) * radius;
    const y = cy + Math.sin(angle) * radius;
    if (i === 0) {
      ctx.moveTo(x, y);
    } else {
      ctx.lineTo(x, y);
    }
  }
  ctx.closePath();
  ctx.fill();
}

function drawPipOrbFrame(
  pip: Window,
  canvas: HTMLCanvasElement,
  orbState: PipOrbState,
  timeMs: number,
): void {
  const rect = canvas.getBoundingClientRect();
  const ctx = canvas.getContext('2d');
  if (rect.width > 0 && rect.height > 0 && ctx) {
    const dpr = Math.min(pip.devicePixelRatio || 1, 2);
    syncOrbCanvasSize(canvas, rect.width, rect.height, dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const w = rect.width;
    const h = rect.height;
    ctx.clearRect(0, 0, w, h);

    const s = Math.min(w, h);
    const cx = w / 2;
    const cy = h / 2;
    const t = timeMs * 0.001;
    const cfg = resolveLiquidOrbConfig(orbState);
    const amp = s * cfg.ampRatio;
    const accentGrad = buildLiquidAccentGradient(ctx, s, cfg.isListening);

    drawLiquidBlob(ctx, cx, cy, s * 0.39, amp, cfg.lobes, t * cfg.speed, t, cfg.navyFill);
    drawLiquidBlob(
      ctx,
      cx,
      cy,
      s * 0.37,
      amp * 1.05,
      cfg.lobes,
      -t * cfg.speed * 1.15 + 1.4,
      t * 1.2,
      accentGrad,
    );
  }
}

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export interface TranscriptSlidingWindowTransformOptions {
  maxHistory?: number;
}

export class TranscriptSlidingWindowTransform extends TransformStream<
  TranscriptDelta,
  PipViewModel
> {
  constructor(options?: TranscriptSlidingWindowTransformOptions) {
    const maxHistory = options?.maxHistory ?? 5;
    const history: string[] = [];
    let currentInterim = '';
    let preview = '';

    super({
      transform(chunk, controller) {
        const textCandidate = (chunk.accumulated || chunk.delta || '').trim();

        if (!chunk.isFinal) {
          currentInterim = textCandidate;
          preview = (chunk.preview ?? '').trim();
        } else {
          const completed = (textCandidate || currentInterim).trim();
          currentInterim = '';
          preview = '';

          if (completed.length > 0) {
            history.push(completed);
            while (history.length > maxHistory) {
              history.shift();
            }
          }
        }

        const hasActive = currentInterim.length > 0 || preview.length > 0;
        let pastLine: string | null = null;
        let activeLine = '';

        if (hasActive) {
          pastLine = history.length > 0 ? history[history.length - 1] : null;
          activeLine = currentInterim;
        } else if (history.length > 0) {
          pastLine = history.length > 1 ? history[history.length - 2] : null;
          activeLine = history[history.length - 1];
        }

        const isEmpty = !hasActive && history.length === 0;

        controller.enqueue({
          pastLine,
          activeLine,
          preview,
          isFinal: chunk.isFinal,
          isEmpty,
        });
      },
    });
  }
}

function renderNonEmptyTranscriptBubble(
  pip: Window,
  bubble: HTMLElement,
  model: PipViewModel,
  escapeFn: (str: string) => string,
): void {
  const activeHtml = model.activeLine.length > 0 ? escapeFn(model.activeLine) : '';
  const previewHtml =
    model.preview.length > 0
      ? `<span class="transcript-preview">${escapeFn(model.preview)}</span>`
      : '';
  const fullActiveHtml = [activeHtml, previewHtml].filter(Boolean).join(' ');
  const pastHtml = model.pastLine
    ? `<div class="transcript-row past">${escapeFn(model.pastLine)}</div>`
    : '';
  const currentHtml =
    fullActiveHtml.length > 0
      ? `<div class="transcript-row active">${fullActiveHtml}</div>`
      : '';
  bubble.innerHTML = `<div class="transcript-viewport" id="transcript-viewport"><div class="transcript-content">${pastHtml}${currentHtml}</div></div>`;

  const viewport = bubble.querySelector('#transcript-viewport') as HTMLElement | null;
  if (viewport) {
    viewport.scrollTop = viewport.scrollHeight;
  }

  const compactUserText =
    [model.activeLine, model.preview]
      .map((part) => part.trim())
      .filter(Boolean)
      .join(' ') || (model.pastLine ?? '').trim();
  const lineEl = pip.document.getElementById('compact-conversation-line') as HTMLElement | null;
  const speakerEl = pip.document.getElementById('compact-line-speaker');
  const textEl = pip.document.getElementById('compact-line-text');
  if (compactUserText && lineEl && speakerEl && textEl) {
    lineEl.dataset.speaker = 'user';
    speakerEl.textContent = lineEl.dataset.userLabel || 'Tú';
    textEl.textContent = compactUserText;
  }
}

function renderPipViewModelToDom(
  pip: Window | null,
  model: PipViewModel,
  escapeFn: (str: string) => string,
): void {
  const bubble =
    pip && !pip.closed ? pip.document.getElementById('user-transcript-bubble') : null;
  if (pip && bubble && model.isEmpty) {
    bubble.innerHTML = '<div class="transcript-empty">Esperando voz...</div>';
  } else if (pip && bubble) {
    renderNonEmptyTranscriptBubble(pip, bubble, model, escapeFn);
  }
}

export function createPipRenderSink(
  getPipWindow: () => Window | null,
  escapeFn: (str: string) => string = escapeHtml
): WritableStream<PipViewModel> {
  return new WritableStream<PipViewModel>({
    write(model) {
      return new Promise<void>((resolve) => {
        const render = () => {
          try {
            renderPipViewModelToDom(getPipWindow(), model, escapeFn);
          } catch {
            // Ventana o documento en cierre/desacoplado concurrente
          } finally {
            resolve();
          }
        };

        if (typeof requestAnimationFrame === 'function') {
          requestAnimationFrame(render);
        } else {
          render();
        }
      });
    },
    abort(reason) {
    },
  });
}

export class DocumentPip extends Capability<DocumentPipBody> {
  public static readonly __ID__ = __ID__;

  public static override disposition: Disposition<DocumentPipBody> = {
    reactTo: [SignalType.OPEN, SignalType.UPDATE, SignalType.CLOSE],
    aim: {
      description:
        'Gestionar la ventana flotante Document Picture-in-Picture con interfaz de diálogo en tiempo real',
      body: {
        isOpen: false,
        isMuted: false,
        lines: [],
        currentInterim: '',
        activePipWindow: null,
        pipLines: [],
        pipCurrentInterim: '',
        pipPreview: '',
        pipAssistantText: '',
        pipRequirements: null,
        language: DEFAULT_PIP_LANGUAGE,
        pendingOpened: null,
        pendingUpdated: null,
        pendingClosed: null,
        pendingEvent: null,
        pendingError: null,
        transcriptInputController: null,
        transcriptInputStream: null,
        pipelineAbortController: null,
      },
    },
    inputs: [
      {
        signal: SignalType.OPEN,
        type: DataType.OPEN_PAYLOAD,
        schema: openPayloadSchema,
        description: 'Solicitar apertura de la ventana Document PiP',
        handler: DocumentPip.prototype.handleOpen,
      },
      {
        signal: SignalType.UPDATE,
        type: DataType.UPDATE_PAYLOAD,
        schema: updatePayloadSchema,
        description: 'Actualizar diálogo o transcripción en Document PiP',
        handler: DocumentPip.prototype.handleUpdate,
      },
      {
        signal: SignalType.CLOSE,
        type: DataType.CLOSE_PAYLOAD,
        schema: closePayloadSchema,
        description: 'Cerrar la ventana Document PiP activa',
        handler: DocumentPip.prototype.handleClose,
      },
    ],
    outputs: [
      {
        signal: SignalType.OPENED,
        type: DataType.OPENED_RESULT,
        schema: openedResultSchema,
        description: 'Ventana Document PiP abierta con éxito',
      },
      {
        signal: SignalType.UPDATED,
        type: DataType.UPDATED_RESULT,
        schema: updatedResultSchema,
        description: 'Contenido de Document PiP actualizado',
      },
      {
        signal: SignalType.CLOSED,
        type: DataType.CLOSED_RESULT,
        schema: closedResultSchema,
        description: 'Ventana Document PiP cerrada',
      },
      {
        signal: SignalType.EVENT,
        type: DataType.EVENT_RESULT,
        schema: eventResultSchema,
        description: 'Evento de interacción en Document PiP (pausa/reanudar)',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_RESULT,
        schema: errorSchema,
        description: 'Error en Document PiP',
      },
    ],
  };

  public constructor(id: string = __ID__) {
    super(id);
  }

  protected override onInnervated(): void {
    const chromeApi = typeof chrome !== 'undefined' ? chrome : undefined;
    if (chromeApi?.storage?.local) {
      void chromeApi.storage.local
        .get(PIP_COMPACT_PREF_STORAGE_KEY)
        .then((result) => this.hydrateCompactPreference(result))
        .catch(() => {});
    }
  }

  protected override onDenervated(): void {
    this.stopOrbLoop();
    this.teardownTranscriptPipeline();
    pipEventTimestamps.delete(this);
    const cleared = this.buildClearedOutputSlotsPatch();
    this.updateDisposition({
      ...cleared,
      activePipWindow: null,
      pipelineAbortController: null,
      transcriptInputController: null,
      transcriptInputStream: null,
    });
  }

  private handleOpen(signal: Signal): void {
    const pipApi = resolveDocumentPipApi();
    const existingWindow = pipApi ? this.resolveActivePipWindow() : null;
    const payload = Capability.extractPayload<DocumentPipOpenPayload>(signal.value);
    const nextLanguage =
      payload?.language ?? this.body?.language ?? DEFAULT_PIP_LANGUAGE;
    const labels = this.resolveLabels(nextLanguage);
    const title = payload?.title ?? 'Nhiko Assistant';
    const greeting =
      payload?.assistantGreeting ??
      (this.body?.pipAssistantText || labels.greetingFallback);
    const nextRequirements = payload?.requirements ?? this.body?.pipRequirements ?? null;

    if (!pipApi) {
      const cleared = this.buildClearedOutputSlotsPatch();
      const timestamp = this.nextUniqueTimestamp();
      this.updateDisposition({
        ...cleared,
        pendingError: {
          error: 'Document Picture-in-Picture API no está soportada en este entorno.',
          timestamp,
        },
      });
    } else if (existingWindow) {
      existingWindow.focus();
      const isCompact = this.resolveInitialCompactMode(payload?.compact, nextRequirements);
      const pipelineState = this.setupPipDom(
        existingWindow,
        title,
        greeting,
        nextRequirements,
        nextLanguage,
        isCompact,
      );
      const cleared = this.buildClearedOutputSlotsPatch();
      const timestamp = this.nextUniqueTimestamp();
      this.updateDisposition({
        ...cleared,
        activePipWindow: existingWindow,
        pipRequirements: nextRequirements,
        language: nextLanguage,
        isCompact,
        ...pipelineState,
        isOpen: true,
        isMuted: false,
        pendingOpened: {
          width: existingWindow.innerWidth,
          height: existingWindow.innerHeight,
          timestamp,
        },
      });
    } else {
      const shouldOpenCompact = this.resolveInitialCompactMode(payload?.compact, nextRequirements);
      const expandedWidth = Math.round(Number(payload?.width ?? PIP_EXPANDED_WIDTH));
      const expandedHeight = Math.round(Number(payload?.height ?? PIP_EXPANDED_HEIGHT));
      const width = shouldOpenCompact ? PIP_COMPACT_WIDTH : expandedWidth;
      const height = shouldOpenCompact ? PIP_COMPACT_HEIGHT : expandedHeight;
      try {
        const pipPromise = pipApi.requestWindow({
          width,
          height,
        });

        pipPromise
          .then((pip: Window) => {
            const liveLanguage =
              payload?.language ?? this.body?.language ?? DEFAULT_PIP_LANGUAGE;
            const liveLabels = this.resolveLabels(liveLanguage);
            const liveGreeting =
              payload?.assistantGreeting ??
              (this.body?.pipAssistantText || liveLabels.greetingFallback);
            const liveRequirements =
              payload?.requirements ?? this.body?.pipRequirements ?? null;
            const pipelineState = this.setupPipDom(
              pip,
              title,
              liveGreeting,
              liveRequirements,
              liveLanguage,
              shouldOpenCompact,
            );

            pip.addEventListener('pagehide', () => {
              this.stopOrbLoop();
              this.teardownTranscriptPipeline();
              const pagehideCleared = this.buildClearedOutputSlotsPatch();
              const pagehideTimestamp = this.nextUniqueTimestamp();
              this.updateDisposition({
                ...pagehideCleared,
                activePipWindow: null,
                pipelineAbortController: null,
                transcriptInputController: null,
                transcriptInputStream: null,
                isOpen: false,
                isMuted: false,
                pendingClosed: { reason: 'pagehide', timestamp: pagehideTimestamp },
              });
            });

            const openedCleared = this.buildClearedOutputSlotsPatch();
            const openedTimestamp = this.nextUniqueTimestamp();
            this.updateDisposition({
              ...openedCleared,
              activePipWindow: pip,
              pipPreview: '',
              pipCurrentInterim: '',
              pipRequirements: liveRequirements,
              language: liveLanguage,
              isCompact: shouldOpenCompact,
              expandedDimensions: { width: expandedWidth, height: expandedHeight },
              ...pipelineState,
              isOpen: true,
              isMuted: false,
              pendingOpened: { width, height, timestamp: openedTimestamp },
            });
          })
          .catch((err: unknown) => {
            const info = extractErrorInfo(err);
            const errorName = info.name === 'Error' ? 'DOMException' : info.name;
            const cleared = this.buildClearedOutputSlotsPatch();
            const timestamp = this.nextUniqueTimestamp();

            this.updateDisposition({
              ...cleared,
              pendingError: { error: `${errorName}: ${info.message}`, timestamp },
            });
          });
      } catch (err: unknown) {
        const info = extractErrorInfo(err);
        const errorName = info.name === 'Error' ? 'DOMException' : info.name;
        const cleared = this.buildClearedOutputSlotsPatch();
        const timestamp = this.nextUniqueTimestamp();
        this.updateDisposition({
          ...cleared,
          pendingError: { error: `${errorName}: ${info.message}`, timestamp },
        });
      }
    }
  }

  private handleUpdate(signal: Signal): void {
    const payload = Capability.extractPayload<DocumentPipUpdatePayload>(
      signal.value
    );
    const pipWindow = this.resolveActivePipWindow();
    let nextPipLines = [...(this.body?.pipLines ?? [])];
    let nextInterim = this.body?.pipCurrentInterim ?? '';
    let nextPreview = this.body?.pipPreview ?? '';
    const nextAssistantText =
      payload?.assistantText !== undefined
        ? payload.assistantText
        : (this.body?.pipAssistantText ?? '');
    const nextRequirements =
      payload?.requirements !== undefined
        ? payload.requirements
        : (this.body?.pipRequirements ?? null);
    const nextLanguage =
      payload?.language ?? this.body?.language ?? DEFAULT_PIP_LANGUAGE;
    const nextMuted =
      payload?.isMuted !== undefined ? payload.isMuted : Boolean(this.body?.isMuted);

    if (payload?.transcriptChunk) {
      const updatedTranscript = this.applyTranscriptChunkToPip(
        pipWindow,
        payload.transcriptChunk,
        nextPipLines,
        nextInterim,
        nextPreview,
      );
      nextPipLines = updatedTranscript.lines;
      nextInterim = updatedTranscript.interim;
      nextPreview = updatedTranscript.preview;
    }

    if (payload?.transcriptStream && typeof payload.transcriptStream.getReader === 'function') {
      this.bindTranscriptStream(payload.transcriptStream);
    }

    if (payload?.assistantText !== undefined && pipWindow) {
      this.updateAssistantBubbleInDom(pipWindow, payload.assistantText);
    }

    if (payload?.requirements !== undefined || payload?.language !== undefined) {
      this.renderRequirementsBar(pipWindow, nextRequirements, nextLanguage);
    }

    if (payload?.statusText && pipWindow) {
      this.updateStatusPillInDom(pipWindow, payload.statusText);
    }

    if (payload?.isMuted !== undefined && pipWindow) {
      this.applyMuteStateToDom(pipWindow, nextMuted, nextLanguage);
    }

    const nextPendingConfirmation =
      payload?.pendingConfirmation !== undefined
        ? payload.pendingConfirmation
        : (this.body?.pendingConfirmation ?? null);
    if (payload?.pendingConfirmation !== undefined && pipWindow) {
      this.renderConfirmationBanner(pipWindow, nextPendingConfirmation, nextLanguage);
    }

    const nextCompactPrompt =
      payload?.compactPrompt !== undefined
        ? payload.compactPrompt
        : (this.body?.pendingCompactPrompt ?? null);
    if (payload?.compactPrompt?.reason === 'voice' && payload.compactPrompt) {
      this.persistCompactPreference(payload.compactPrompt.mode === 'compact');
    }
    if (payload?.compactPrompt !== undefined && pipWindow) {
      this.renderCompactPromptBanner(pipWindow, nextCompactPrompt, nextLanguage);
    }

    const cleared = this.buildClearedOutputSlotsPatch();
    const timestamp = this.nextUniqueTimestamp();
    this.updateDisposition({
      ...cleared,
      lines: nextPipLines,
      pipLines: nextPipLines,
      currentInterim: nextInterim,
      pipCurrentInterim: nextInterim,
      pipPreview: nextPreview,
      pipAssistantText: nextAssistantText,
      pipRequirements: nextRequirements,
      pendingConfirmation: nextPendingConfirmation,
      pendingCompactPrompt: nextCompactPrompt,
      language: nextLanguage,
      isMuted: nextMuted,
      pendingUpdated: {
        lines: nextPipLines,
        activeText: nextInterim.trim(),
        timestamp,
      },
    });
  }

  private handleClose(): void {
    this.stopOrbLoop();
    this.teardownTranscriptPipeline();
    const pipWindow = this.body?.activePipWindow;
    if (pipWindow && !pipWindow.closed) {
      pipWindow.close();
    }
    const cleared = this.buildClearedOutputSlotsPatch();
    const timestamp = this.nextUniqueTimestamp();
    this.updateDisposition({
      ...cleared,
      activePipWindow: null,
      pipelineAbortController: null,
      transcriptInputController: null,
      transcriptInputStream: null,
      pipPreview: '',
      pipCurrentInterim: '',
      currentInterim: '',
      pipAssistantText: '',
      isOpen: false,
      pendingClosed: { reason: 'manual-close', timestamp },
    });
  }

  private hydrateCompactPreference(result: Record<string, unknown> | undefined): void {
    const stored = result?.[PIP_COMPACT_PREF_STORAGE_KEY];
    if (typeof stored === 'boolean') {
      const cleared = this.buildClearedOutputSlotsPatch();
      this.updateDisposition({ ...cleared, isCompact: stored });
    }
  }

  private resolveActivePipWindow(): Window | null {
    const bodyWindow = this.body?.activePipWindow ?? null;
    const pipApi = resolveDocumentPipApi();
    const browserWindow = pipApi?.window ?? null;
    const candidate = bodyWindow && !bodyWindow.closed ? bodyWindow : browserWindow;
    return candidate && !candidate.closed ? candidate : null;
  }

  public isOpen(): boolean {
    return Boolean(this.resolveActivePipWindow());
  }

  private createTranscriptPipelineState(pipWindow: Window): {
    pipelineAbortController: AbortController;
    transcriptInputStream: ReadableStream<TranscriptDelta>;
    transcriptInputController: ReadableStreamDefaultController<TranscriptDelta> | null;
  } {
    this.teardownTranscriptPipeline();

    const abortController = new AbortController();
    let capturedController: ReadableStreamDefaultController<TranscriptDelta> | null = null;
    const transform = new TranscriptSlidingWindowTransform();
    const sink = createPipRenderSink(() => this.resolveActivePipWindow() ?? pipWindow, escapeHtml);

    const inputStream = new ReadableStream<TranscriptDelta>({
      start: (controller) => {
        capturedController = controller;
      },
      cancel: (reason) => {
      },
    });

    inputStream
      .pipeThrough(transform)
      .pipeTo(sink, { signal: abortController.signal })
      .catch((err) => {
        const info = extractErrorInfo(err);
        const isAbort =
          abortController.signal.aborted ||
          (err instanceof DOMException && err.name === 'AbortError') ||
          info.name === 'AbortError';
        if (!isAbort) {
          void info.message;
        }
      });

    return {
      pipelineAbortController: abortController,
      transcriptInputStream: inputStream,
      transcriptInputController: capturedController,
    };
  }

  private teardownTranscriptPipeline(): void {
    const abortCtrl = this.body?.pipelineAbortController;
    if (abortCtrl) {
      abortCtrl.abort();
    }
    const inputCtrl = this.body?.transcriptInputController;
    if (inputCtrl) {
      try {
        inputCtrl.close();
      } catch {
        // Ignorar si ya estaba cerrado
      }
    }
  }

  public bindTranscriptStream(stream: ReadableStream<TranscriptDelta>): void {
    const transform = new TranscriptSlidingWindowTransform();
    const sink = createPipRenderSink(() => this.resolveActivePipWindow(), escapeHtml);
    const abortSignal = this.body?.pipelineAbortController?.signal;
    stream
      .pipeThrough(transform)
      .pipeTo(sink, abortSignal ? { signal: abortSignal } : {})
      .catch((err) => {
        const info = extractErrorInfo(err);
        const isAbort =
          abortSignal?.aborted ||
          (err instanceof DOMException && err.name === 'AbortError') ||
          info.name === 'AbortError';
        if (!isAbort) {
          void info.message;
        }
      });
  }

  private nextUniqueTimestamp(): number {
    const now = Date.now();
    const prev = pipEventTimestamps.get(this) ?? 0;
    const next = now > prev ? now : prev + 1;
    pipEventTimestamps.set(this, next);
    return next;
  }

  private buildClearedOutputSlotsPatch(): Partial<DocumentPipBody> {
    return {
      pendingOpened: null,
      pendingUpdated: null,
      pendingClosed: null,
      pendingEvent: null,
      pendingError: null,
    };
  }

  private setupPipDom(
    pip: Window,
    title: string,
    greeting: string,
    requirements: Record<string, unknown> | null = this.body?.pipRequirements ?? null,
    language: string = this.body?.language ?? DEFAULT_PIP_LANGUAGE,
    isCompact: boolean = Boolean(this.body?.isCompact),
  ): {
    pipelineAbortController: AbortController;
    transcriptInputStream: ReadableStream<TranscriptDelta>;
    transcriptInputController: ReadableStreamDefaultController<TranscriptDelta> | null;
  } {
    const pipLabels = this.resolveLabels(language);
    const doc = pip.document;
    doc.title = title;

    let favicon = doc.querySelector('link[rel="icon"]') as HTMLLinkElement | null;
    if (!favicon) {
      favicon = doc.createElement('link');
      favicon.rel = 'icon';
      doc.head.appendChild(favicon);
    }
    favicon.type = 'image/svg+xml';
    favicon.href = NHIKO_LOGO_DATA_URI;

    let fontsLink = doc.querySelector('link[data-nhiko-fonts="true"]') as HTMLLinkElement | null;
    if (!fontsLink) {
      fontsLink = doc.createElement('link');
      fontsLink.rel = 'stylesheet';
      fontsLink.href = GOOGLE_FONTS_STYLESHEET_URL;
      fontsLink.setAttribute('data-nhiko-fonts', 'true');
      doc.head.appendChild(fontsLink);
    }

    const styleEl = doc.createElement('style');
    styleEl.textContent = `
      * { box-sizing: border-box; margin: 0; padding: 0; }
      body {
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Sora', sans-serif;
        background: #faf8f5;
        color: #14213d;
        display: flex;
        flex-direction: column;
        height: 100vh;
        overflow: hidden;
        user-select: none;
      }
      header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        flex-shrink: 0;
        padding: 10px 14px;
        background: #ffffff;
        border-bottom: 1px solid rgba(20, 33, 61, 0.08);
      }
      .brand {
        display: flex;
        align-items: center;
        flex-shrink: 0;
        gap: 8px;
      }
      .pip-orb-host {
        position: relative;
        width: 40px;
        height: 40px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }
      .pip-orb-canvas {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        display: block;
      }
      .pip-orb-logo {
        position: relative;
        z-index: 2;
        width: 58%;
        height: 58%;
        border-radius: 50%;
        background: #faf8f5;
        border: 1px solid rgba(20, 33, 61, 0.10);
        box-shadow: 0 1px 4px rgba(20, 33, 61, 0.18);
        display: flex;
        align-items: center;
        justify-content: center;
        pointer-events: none;
      }
      .pip-orb-logo svg {
        width: 66%;
        height: 66%;
        display: block;
      }
      .brand-name {
        font-size: 13px;
        font-weight: 700;
        color: #14213d;
      }
      .hybrid-badge {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        padding: 2px 7px;
        border-radius: 9999px;
        font-size: 10px;
        font-weight: 700;
        letter-spacing: 0.02em;
        white-space: nowrap;
        flex-shrink: 0;
        background: #e6f4ea;
        color: #137333;
        border: 1px solid rgba(19, 115, 51, 0.22);
        transition: background-color 0.2s ease, color 0.2s ease, border-color 0.2s ease;
      }
      .hybrid-badge[data-source="in_cloud"] {
        background: #e8f0fe;
        color: #174ea6;
        border-color: rgba(23, 78, 166, 0.24);
      }
      .header-actions {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 6px;
        min-width: 0;
      }
      .header-meta-row {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        flex-wrap: wrap;
        gap: 6px;
      }
      .saved-panel-btn {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 3px 8px;
        border-radius: 9999px;
        border: 1px solid rgba(20, 33, 61, 0.14);
        background: #faf8f5;
        color: #14213d;
        font-size: 11px;
        font-weight: 600;
        cursor: pointer;
        transition: background-color 0.18s ease, border-color 0.18s ease, transform 0.12s ease;
      }
      .saved-panel-btn:hover {
        background: #f4ece0;
        border-color: rgba(200, 155, 94, 0.55);
      }
      .saved-panel-btn:active {
        transform: scale(0.97);
      }
      .saved-panel-btn[data-has-items="true"] {
        background: #fdf6ec;
        border-color: rgba(200, 155, 94, 0.52);
      }
      .saved-star {
        color: #c89b5e;
        font-size: 12px;
        line-height: 1;
      }
      .saved-count {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 16px;
        height: 16px;
        padding: 0 4px;
        border-radius: 9999px;
        background: rgba(20, 33, 61, 0.08);
        color: #14213d;
        font-size: 10px;
        font-weight: 700;
      }
      .saved-panel-btn[data-has-items="true"] .saved-count {
        background: #14213d;
        color: #faf8f5;
      }
      .status-pill {
        display: flex;
        align-items: center;
        gap: 5px;
        font-size: 11px;
        font-weight: 600;
        padding: 3px 8px;
        border-radius: 9999px;
        background: #e8f5e9;
        color: #2e7d32;
        transition: background-color 0.2s ease, color 0.2s ease;
      }
      .status-pill[data-state="loading"] {
        background: #fdf6ec;
        color: #9a6b24;
      }
      .status-pill[data-state="speaking"] {
        background: #eef2ff;
        color: #14213d;
      }
      .status-pill[data-state="paused"] {
        background: #f1f3f5;
        color: #5c6470;
      }
      .status-pill[data-state="paused"] .status-dot {
        animation: none;
        opacity: 0.7;
      }
      .mute-toggle-btn {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        padding: 3px 8px;
        border-radius: 9999px;
        border: 1px solid rgba(20, 33, 61, 0.14);
        background: #faf8f5;
        color: #14213d;
        font-size: 11px;
        font-weight: 600;
        cursor: pointer;
        transition: background-color 0.18s ease, border-color 0.18s ease, color 0.18s ease, transform 0.12s ease;
      }
      .mute-toggle-btn:hover {
        background: #f4ece0;
        border-color: rgba(200, 155, 94, 0.55);
      }
      .mute-toggle-btn:active {
        transform: scale(0.97);
      }
      .mute-toggle-btn[data-muted="true"] {
        background: #14213d;
        border-color: #14213d;
        color: #faf8f5;
      }
      .mute-toggle-btn .material-symbols-outlined {
        font-family: "Material Symbols Outlined", sans-serif;
        font-variation-settings: "FILL" 0, "wght" 500, "GRAD" 0, "opsz" 20;
        font-size: 13px;
        line-height: 1;
      }
      .status-dot {
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: currentColor;
        animation: pulse 1.5s infinite ease-in-out;
      }
      @keyframes pulse {
        0%, 100% { opacity: 1; transform: scale(1); }
        50% { opacity: 0.4; transform: scale(1.2); }
      }
      .assistant-loading {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        color: rgba(20, 33, 61, 0.72);
      }
      .loading-dots {
        display: inline-flex;
        align-items: center;
        gap: 3px;
      }
      .loading-dots span {
        width: 5px;
        height: 5px;
        border-radius: 50%;
        background: #c89b5e;
        animation: dotBounce 1.2s infinite ease-in-out;
      }
      .loading-dots span:nth-child(2) { animation-delay: 0.15s; }
      .loading-dots span:nth-child(3) { animation-delay: 0.3s; }
      @keyframes dotBounce {
        0%, 80%, 100% { opacity: 0.35; transform: scale(0.8); }
        40% { opacity: 1; transform: scale(1.15); }
      }
      .requirements-bar {
        display: flex;
        flex-direction: column;
        flex-shrink: 0;
        gap: 8px;
        padding: 10px 14px;
        background: rgba(255, 255, 255, 0.78);
        border-bottom: 1px solid rgba(20, 33, 61, 0.08);
        max-height: 128px;
        overflow-y: auto;
      }
      .requirements-bar[hidden] {
        display: none;
      }
      .req-header {
        display: flex;
        align-items: center;
        gap: 5px;
        font-size: 10px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: rgba(20, 33, 61, 0.62);
      }
      .req-chips {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      .req-chip {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 4px 10px;
        border-radius: 9999px;
        background: #ffffff;
        border: 1px solid rgba(20, 33, 61, 0.12);
        color: #14213d;
        font-size: 11px;
        font-weight: 500;
        line-height: 1.25;
        box-shadow: 0 1px 2px rgba(20, 33, 61, 0.04);
      }
      .req-chip--empty {
        background: rgba(20, 33, 61, 0.03);
        border-style: dashed;
        color: rgba(20, 33, 61, 0.58);
        box-shadow: none;
      }
      .req-chip--avoid {
        background: rgba(198, 40, 40, 0.05);
        border-color: rgba(198, 40, 40, 0.22);
        color: #7f1d1d;
      }
      .req-chip--avoid .material-symbols-outlined {
        color: #c62828;
      }
      .req-chip .material-symbols-outlined,
      .req-header .material-symbols-outlined {
        font-family: "Material Symbols Outlined", sans-serif;
        font-variation-settings: "FILL" 0, "wght" 500, "GRAD" 0, "opsz" 20;
        font-size: 14px;
        line-height: 1;
        color: #c89b5e;
        flex-shrink: 0;
      }
      .dialog-container {
        flex: 1;
        min-height: 0;
        display: flex;
        flex-direction: column;
        justify-content: flex-end;
        padding: 14px;
        gap: 12px;
        overflow: hidden;
      }
      .bubble-assistant {
        align-self: flex-start;
        background: #ffffff;
        color: #14213d;
        padding: 10px 14px;
        border-radius: 16px;
        border-bottom-left-radius: 4px;
        border: 1px solid rgba(20, 33, 61, 0.08);
        font-size: 13px;
        line-height: 1.45;
        box-shadow: 0 2px 8px rgba(20, 33, 61, 0.04);
        max-width: 88%;
        max-height: 220px;
        overflow-y: auto;
        word-break: break-word;
      }
      .user-container {
        align-self: flex-end;
        width: 100%;
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 4px;
      }
      .user-label {
        font-size: 11px;
        font-weight: 600;
        color: #8b92a0;
        padding-right: 4px;
      }
      .bubble-user {
        background: #14213d;
        color: #ffffff;
        padding: 8px 12px;
        border-radius: 14px;
        border-bottom-right-radius: 4px;
        box-shadow: 0 2px 10px rgba(20, 33, 61, 0.12);
        width: 100%;
        min-height: 36px;
        display: flex;
        flex-direction: column;
        justify-content: flex-end;
      }
      .transcript-viewport {
        width: 100%;
        max-height: 38px; /* exactamente 2 líneas de texto a 13px * 1.4 ~ 36.4px */
        line-height: 1.4;
        font-size: 13px;
        overflow-y: hidden;
        word-break: break-word;
        white-space: normal;
        display: block;
      }
      .transcript-content {
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .transcript-row {
        line-height: 1.4;
        word-break: break-word;
      }
      .transcript-row.past {
        opacity: 0.65;
        font-size: 12px;
      }
      .transcript-row.active {
        color: #ffffff;
        font-weight: 500;
        font-size: 13px;
      }
      .transcript-preview {
        opacity: 0.85;
        font-style: italic;
        color: #fca311;
      }
      .transcript-empty {
        color: rgba(255, 255, 255, 0.45);
        font-style: italic;
        font-size: 12px;
        line-height: 1.4;
      }
      .confirm-banner {
        flex-shrink: 0;
        margin: 0 12px 8px;
        padding: 10px 12px;
        border-radius: 12px;
        background: #fff8eb;
        border: 1px solid #e0b872;
        display: flex;
        flex-direction: column;
        gap: 8px;
        font-size: 12px;
        color: #14213d;
      }
      .confirm-banner[hidden] {
        display: none;
      }
      .confirm-banner-actions {
        display: flex;
        gap: 8px;
        justify-content: flex-end;
      }
      .confirm-btn {
        border: none;
        border-radius: 999px;
        padding: 5px 12px;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
      }
      .confirm-btn-approve {
        background: #14213d;
        color: #faf8f5;
      }
      .confirm-btn-reject {
        background: #e9e4dc;
        color: #14213d;
      }
      .compact-toggle-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 22px;
        height: 22px;
        padding: 0;
        border-radius: 9999px;
        border: 1px solid rgba(20, 33, 61, 0.14);
        background: #faf8f5;
        color: #14213d;
        cursor: pointer;
        transition: background-color 0.18s ease, border-color 0.18s ease, transform 0.12s ease;
      }
      .compact-toggle-btn:hover {
        background: #f4ece0;
        border-color: rgba(200, 155, 94, 0.55);
      }
      .compact-toggle-btn:active {
        transform: scale(0.97);
      }
      .compact-toggle-btn .material-symbols-outlined {
        font-family: "Material Symbols Outlined", sans-serif;
        font-variation-settings: "FILL" 0, "wght" 500, "GRAD" 0, "opsz" 20;
        font-size: 13px;
        line-height: 1;
      }
      .compact-conversation-line {
        display: none;
        align-items: center;
        gap: 6px;
        padding: 5px 10px;
        background: #ffffff;
        border-bottom: 1px solid rgba(20, 33, 61, 0.06);
        flex-shrink: 0;
        min-width: 0;
      }
      .compact-line-speaker {
        font-size: 10px;
        font-weight: 700;
        padding: 1px 6px;
        border-radius: 9999px;
        background: #fdf6ec;
        color: #9a6b24;
        border: 1px solid rgba(200, 155, 94, 0.35);
        flex-shrink: 0;
      }
      .compact-conversation-line[data-speaker="user"] .compact-line-speaker {
        background: #14213d;
        color: #faf8f5;
        border-color: #14213d;
      }
      .compact-line-text {
        flex: 1;
        min-width: 0;
        font-size: 12px;
        line-height: 1.3;
        color: #14213d;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .compact-prompt-banner {
        flex-shrink: 0;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        padding: 6px 10px;
        background: #fdf6ec;
        border-bottom: 1px solid rgba(200, 155, 94, 0.38);
        font-size: 11px;
        color: #14213d;
      }
      .compact-prompt-banner[hidden] {
        display: none;
      }
      .compact-prompt-title {
        font-weight: 600;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .compact-prompt-actions {
        display: flex;
        align-items: center;
        gap: 4px;
        flex-shrink: 0;
      }
      .compact-prompt-btn {
        border: none;
        border-radius: 9999px;
        padding: 3px 9px;
        font-size: 11px;
        font-weight: 600;
        cursor: pointer;
      }
      .compact-prompt-btn-apply {
        background: #14213d;
        color: #faf8f5;
      }
      .compact-prompt-btn-dismiss {
        background: rgba(20, 33, 61, 0.08);
        color: #14213d;
        padding: 3px 7px;
      }
      body[data-compact="true"] header {
        padding: 7px 10px;
        gap: 8px;
      }
      body[data-compact="true"] .pip-orb-host {
        width: 34px;
        height: 34px;
      }
      body[data-compact="true"] .compact-conversation-line {
        display: flex;
      }
      body[data-compact="true"] .brand-name,
      body[data-compact="true"] #hybrid-mode-badge,
      body[data-compact="true"] .requirements-bar,
      body[data-compact="true"] .dialog-container,
      body[data-compact="true"] #toggle-mute-label,
      body[data-compact="true"] .saved-label {
        display: none;
      }
      body[data-compact="true"] .header-actions {
        flex-direction: row;
        align-items: center;
        flex: 1;
        justify-content: flex-end;
        gap: 6px;
      }
      body[data-compact="true"] .header-meta-row {
        flex-wrap: nowrap;
        gap: 4px;
      }
      body[data-compact="true"] .mute-toggle-btn,
      body[data-compact="true"] .saved-panel-btn {
        padding: 3px 6px;
      }
    `;
    doc.head.appendChild(styleEl);
    doc.body.dataset.compact = isCompact ? 'true' : 'false';

    const isInitiallyReady = Boolean(this.body?.pipAssistantText);
    const initialStatusState = isInitiallyReady ? 'listening' : 'loading';
    const initialStatusText = isInitiallyReady
      ? pipLabels.listeningStatus
      : pipLabels.preparingStatus;
    const initialBubbleHtml = isInitiallyReady
      ? this.escapeHtml(greeting)
      : `<span class="assistant-loading"><span class="loading-dots" aria-hidden="true"><span></span><span></span><span></span></span><span>${this.escapeHtml(greeting)}</span></span>`;

    doc.body.innerHTML = `
      <header>
        <div class="brand">
          <div class="pip-orb-host" aria-hidden="true">
            <canvas class="pip-orb-canvas" id="pip-orb-canvas"></canvas>
            <div class="pip-orb-logo">${NHIKO_LOGO_MARK_SVG}</div>
          </div>
          <span class="brand-name">${title}</span>
        </div>
        <div class="header-actions">
          <div class="status-pill" id="status-pill" data-state="${initialStatusState}">
            <span class="status-dot"></span>
            <span id="status-text">${initialStatusText}</span>
          </div>
          <div class="header-meta-row">
            <span
              class="hybrid-badge"
              id="hybrid-mode-badge"
              data-source="on_device"
              title="Chrome Built-in AI · On-Device · TTS: Local Piper VITS"
            >⚡ ${this.escapeHtml(pipLabels.hybridOnDeviceLabel)}</span>
            <button
              type="button"
              class="mute-toggle-btn"
              id="toggle-mute-btn"
              data-muted="false"
              title="${this.escapeHtml(pipLabels.pauseTooltip)}"
            >
              <span class="material-symbols-outlined" id="toggle-mute-icon">pause</span>
              <span id="toggle-mute-label">${this.escapeHtml(pipLabels.pauseLabel)}</span>
            </button>
            <button
              type="button"
              class="saved-panel-btn"
              id="open-side-panel-btn"
              data-has-items="false"
              title="${this.escapeHtml(pipLabels.savedPropertiesTooltip)}"
            >
              <span class="saved-star" aria-hidden="true">★</span>
              <span class="saved-label">${this.escapeHtml(pipLabels.savedPropertiesLabel)}</span>
              <span class="saved-count" id="saved-panel-count">0</span>
            </button>
            <button
              type="button"
              class="compact-toggle-btn"
              id="toggle-compact-btn"
              data-compact="${isCompact ? 'true' : 'false'}"
              title="${this.escapeHtml(isCompact ? pipLabels.expandTooltip : pipLabels.compactTooltip)}"
            >
              <span class="material-symbols-outlined" id="toggle-compact-icon">${isCompact ? 'open_in_full' : 'close_fullscreen'}</span>
            </button>
          </div>
        </div>
      </header>
      <div
        class="compact-conversation-line"
        id="compact-conversation-line"
        data-speaker="assistant"
        data-user-label="${this.escapeHtml(pipLabels.userSpeakerLabel)}"
      >
        <span class="compact-line-speaker" id="compact-line-speaker">Nhiko</span>
        <span class="compact-line-text" id="compact-line-text">${this.escapeHtml(greeting || pipLabels.compactWaitingText)}</span>
      </div>
      <section class="compact-prompt-banner" id="compact-prompt-banner" hidden></section>
      <section class="requirements-bar" id="requirements-bar"></section>
      <section class="confirm-banner" id="confirm-action-banner" hidden></section>
      <div class="dialog-container">
        <div class="bubble-assistant" id="assistant-message-bubble">
          ${initialBubbleHtml}
        </div>
        <div class="user-container">
          <span class="user-label">Tú</span>
          <div class="bubble-user" id="user-transcript-bubble">
            <div class="transcript-empty">Esperando voz...</div>
          </div>
        </div>
      </div>
    `;

    const pipelineState = this.createTranscriptPipelineState(pip);
    this.startOrbLoop(pip, isInitiallyReady ? 'listening' : 'thinking');
    this.renderTranscriptView(
      pip,
      this.body?.pipLines ?? [],
      this.body?.pipCurrentInterim ?? '',
      this.body?.pipPreview ?? '',
    );
    this.renderRequirementsBar(pip, requirements, language);
    this.renderConfirmationBanner(pip, this.body?.pendingConfirmation ?? null, language);
    this.renderCompactPromptBanner(pip, this.body?.pendingCompactPrompt ?? null, language);
    this.setupSavedPropertiesButton(pip);
    this.setupMuteToggleButton(pip, language);
    this.setupCompactToggleButton(pip, language);
    this.setupHybridStatusBadge(pip, language);
    return pipelineState;
  }

  private renderConfirmationBanner(
    pipWindow: Window | null,
    confirmation: { taskId: string; confirmationId: string; summary: string } | null,
    language: string,
  ): void {
    const banner =
      pipWindow && !pipWindow.closed
        ? pipWindow.document.getElementById('confirm-action-banner')
        : null;
    if (banner && !confirmation) {
      banner.hidden = true;
      banner.innerHTML = '';
    } else if (banner && confirmation) {
      const isEnglish = language.toLowerCase().startsWith('en');
      const titleText = isEnglish ? 'Confirm action:' : 'Confirmar acción:';
      const approveLabel = isEnglish ? 'Confirm' : 'Confirmar';
      const rejectLabel = isEnglish ? 'Cancel' : 'Cancelar';
      banner.innerHTML = `
        <div><strong>${this.escapeHtml(titleText)}</strong> ${this.escapeHtml(confirmation.summary)}</div>
        <div class="confirm-banner-actions">
          <button type="button" class="confirm-btn confirm-btn-reject" id="confirm-reject-btn">${this.escapeHtml(rejectLabel)}</button>
          <button type="button" class="confirm-btn confirm-btn-approve" id="confirm-approve-btn">${this.escapeHtml(approveLabel)}</button>
        </div>
      `;
      banner.hidden = false;
      const approveBtn = pipWindow?.document.getElementById('confirm-approve-btn');
      const rejectBtn = pipWindow?.document.getElementById('confirm-reject-btn');
      const dispatchDecision = (approved: boolean): void => {
        banner.hidden = true;
        banner.innerHTML = '';
        const cleared = this.buildClearedOutputSlotsPatch();
        const timestamp = this.nextUniqueTimestamp();
        this.updateDisposition({
          ...cleared,
          pendingConfirmation: null,
          pendingEvent: {
            type: 'confirm-action',
            taskId: confirmation.taskId,
            confirmationId: confirmation.confirmationId,
            approved,
            timestamp,
          },
        });
      };
      approveBtn?.addEventListener('click', () => dispatchDecision(true), { once: true });
      rejectBtn?.addEventListener('click', () => dispatchDecision(false), { once: true });
    }
  }

  private setupHybridStatusBadge(pip: Window, language: string): void {
    const badgeEl = pip.document.getElementById('hybrid-mode-badge');
    if (badgeEl) {
      this.attachHybridBadgeListeners(pip, badgeEl, language);
    }
  }

  private applyTranscriptChunkToPip(
    pipWindow: Window | null,
    chunk: NonNullable<DocumentPipUpdatePayload['transcriptChunk']>,
    currentLines: string[],
    currentInterim: string,
    currentPreview: string,
  ): { lines: string[]; interim: string; preview: string } {
    const textCandidate = (chunk.accumulated || chunk.delta || '').trim();
    const lines = [...currentLines];
    const interim = !chunk.isFinal ? textCandidate : '';
    const preview = !chunk.isFinal ? (chunk.preview ?? '').trim() : '';
    const completed = chunk.isFinal ? (textCandidate || currentInterim).trim() : '';
    if (completed.length > 0) {
      lines.push(completed);
    }

    const trimmedLines = lines.length > 5 ? lines.slice(-5) : lines;
    this.enqueueOrRenderTranscriptChunk(pipWindow, chunk, trimmedLines, interim, preview);
    return { lines: trimmedLines, interim, preview };
  }

  private enqueueOrRenderTranscriptChunk(
    pipWindow: Window | null,
    chunk: NonNullable<DocumentPipUpdatePayload['transcriptChunk']>,
    lines: string[],
    interim: string,
    preview: string,
  ): void {
    const inputController = this.body?.transcriptInputController;
    if (inputController) {
      try {
        inputController.enqueue(chunk);
      } catch (err) {
        this.renderTranscriptView(pipWindow, lines, interim, preview);
      }
    } else {
      this.renderTranscriptView(pipWindow, lines, interim, preview);
    }
  }

  private updateAssistantBubbleInDom(pipWindow: Window, assistantText: string): void {
    const assistantEl = pipWindow.document.getElementById('assistant-message-bubble');
    if (assistantEl) {
      assistantEl.textContent = assistantText;
      assistantEl.scrollTop = assistantEl.scrollHeight;
    }
    this.updateCompactConversationLine(
      pipWindow,
      'assistant',
      assistantText,
      this.body?.language ?? DEFAULT_PIP_LANGUAGE,
    );
  }

  private updateCompactConversationLine(
    pipWindow: Window | null,
    speaker: 'assistant' | 'user',
    text: string,
    language: string = DEFAULT_PIP_LANGUAGE,
  ): void {
    const clean = text.trim();
    const lineEl =
      pipWindow && !pipWindow.closed
        ? (pipWindow.document.getElementById('compact-conversation-line') as HTMLElement | null)
        : null;
    const speakerEl = lineEl ? pipWindow?.document.getElementById('compact-line-speaker') : null;
    const textEl = lineEl ? pipWindow?.document.getElementById('compact-line-text') : null;
    if (clean && lineEl && speakerEl && textEl) {
      const labels = this.resolveLabels(language);
      lineEl.dataset.speaker = speaker;
      speakerEl.textContent = speaker === 'user' ? labels.userSpeakerLabel : 'Nhiko';
      textEl.textContent = clean;
    }
  }

  private startOrbLoop(pip: Window, initialState: PipOrbState): void {
    this.stopOrbLoop();
    const runtime: PipOrbRuntime = { rafId: 0, orbState: initialState, pip };
    pipOrbRuntimes.set(this, runtime);
    const tick = (timeMs: number): void => {
      const active = pipOrbRuntimes.get(this);
      if (active && !active.pip.closed) {
        const canvas = active.pip.document.getElementById('pip-orb-canvas') as HTMLCanvasElement | null;
        if (canvas) {
          drawPipOrbFrame(active.pip, canvas, active.orbState, timeMs);
        }
        active.rafId = active.pip.requestAnimationFrame(tick);
      }
    };
    runtime.rafId = pip.requestAnimationFrame(tick);
  }

  private setOrbState(orbState: PipOrbState): void {
    const runtime = pipOrbRuntimes.get(this);
    if (runtime) {
      runtime.orbState = orbState;
    }
  }

  private stopOrbLoop(): void {
    const runtime = pipOrbRuntimes.get(this);
    if (runtime) {
      try {
        runtime.pip.cancelAnimationFrame(runtime.rafId);
      } catch {
        // Ignore if PiP window already closed
      }
      pipOrbRuntimes.delete(this);
    }
  }

  private resolveStatusPillState(statusText: string): string {
    const normalized = statusText.toLowerCase();
    const isPaused =
      normalized.includes('pausa') ||
      normalized.includes('paused') ||
      normalized.includes('pause') ||
      normalized.includes('pausiert') ||
      normalized.includes('一時停止');
    const isSpeaking =
      normalized.includes('hablando') ||
      normalized.includes('speaking') ||
      normalized.includes('spricht') ||
      normalized.includes('parler') ||
      normalized.includes('発話');
    const isLoading =
      normalized.includes('preparando') ||
      normalized.includes('pensando') ||
      normalized.includes('preparing') ||
      normalized.includes('vorbereitet') ||
      normalized.includes('préparation') ||
      normalized.includes('準備');
    return isPaused ? 'paused' : isSpeaking ? 'speaking' : isLoading ? 'loading' : 'listening';
  }

  private updateStatusPillInDom(pipWindow: Window, statusText: string): void {
    const statusTextEl = pipWindow.document.getElementById('status-text');
    if (statusTextEl) {
      statusTextEl.textContent = statusText;
    }
    const statusPillEl = pipWindow.document.getElementById('status-pill');
    if (statusPillEl) {
      const nextState = this.resolveStatusPillState(statusText);
      statusPillEl.dataset.state = nextState;
      let orbState: PipOrbState = 'listening';
      switch (nextState) {
        case 'paused':
          orbState = 'idle';
          break;
        case 'loading':
          orbState = 'thinking';
          break;
        case 'speaking':
          orbState = 'speaking';
          break;
        default:
          orbState = 'listening';
          break;
      }
      this.setOrbState(orbState);
    }
  }

  private applyMuteStateToDom(pip: Window, isMuted: boolean, language: string): void {
    const labels = this.resolveLabels(language);
    const btnEl = pip.document.getElementById('toggle-mute-btn');
    const iconEl = pip.document.getElementById('toggle-mute-icon');
    const labelEl = pip.document.getElementById('toggle-mute-label');
    if (btnEl) {
      btnEl.setAttribute('data-muted', isMuted ? 'true' : 'false');
      btnEl.title = isMuted ? labels.resumeTooltip : labels.pauseTooltip;
    }
    if (iconEl) {
      iconEl.textContent = isMuted ? 'play_arrow' : 'pause';
    }
    if (labelEl) {
      labelEl.textContent = isMuted ? labels.resumeLabel : labels.pauseLabel;
    }
  }

  private setupMuteToggleButton(pip: Window, language: string): void {
    const btnEl = pip.document.getElementById('toggle-mute-btn');
    if (btnEl) {
      btnEl.addEventListener('click', () => {
        const nextMuted = !Boolean(this.body?.isMuted);
        const activeLang = this.body?.language ?? language;
        const labels = this.resolveLabels(activeLang);
        this.applyMuteStateToDom(pip, nextMuted, activeLang);
        this.updateStatusPillInDom(pip, nextMuted ? labels.pausedStatus : labels.listeningStatus);
        const cleared = this.buildClearedOutputSlotsPatch();
        const timestamp = this.nextUniqueTimestamp();
        this.updateDisposition({
          ...cleared,
          isMuted: nextMuted,
          pendingEvent: { type: 'toggle-mute', muted: nextMuted, timestamp },
        });
      });
    }
  }

  private hasMeaningfulRequirements(req?: Record<string, unknown> | null): boolean {
    return Boolean(
      req &&
        typeof req === 'object' &&
        Object.keys(req).some((key) => {
          const val = req[key];
          return Array.isArray(val) ? val.length > 0 : Boolean(val);
        }),
    );
  }

  private resolveInitialCompactMode(
    explicitCompact?: boolean,
    requirements?: Record<string, unknown> | null,
  ): boolean {
    let shouldCompact = false;
    if (typeof explicitCompact === 'boolean') {
      shouldCompact = explicitCompact;
    } else {
      shouldCompact = this.resolveAutoCompactMode(requirements);
    }
    return shouldCompact;
  }

  private resolveAutoCompactMode(requirements?: Record<string, unknown> | null): boolean {
    let shouldCompact: boolean;
    if (typeof this.body?.isCompact === 'boolean') {
      shouldCompact = this.body.isCompact;
    } else {
      const availWidth = typeof window !== 'undefined' ? (window.screen?.availWidth ?? 0) : 0;
      shouldCompact =
        this.hasMeaningfulRequirements(requirements) ||
        (availWidth > 0 && availWidth <= PIP_COMPACT_AUTO_SCREEN_MAX_WIDTH);
    }
    return shouldCompact;
  }

  private resolveNextExpandedDimensions(pip: Window): { width: number; height: number } {
    const canCaptureLive =
      !this.body?.isCompact &&
      pip.innerWidth >= PIP_MIN_EXPANDED_WIDTH &&
      pip.innerHeight >= PIP_MIN_EXPANDED_HEIGHT;
    const fallbackDims = this.body?.expandedDimensions ?? {
      width: PIP_EXPANDED_WIDTH,
      height: PIP_EXPANDED_HEIGHT,
    };
    return canCaptureLive
      ? { width: Math.round(pip.innerWidth), height: Math.round(pip.innerHeight) }
      : fallbackDims;
  }

  private applyCompactStateToDom(pip: Window, isCompact: boolean, language: string): void {
    const labels = this.resolveLabels(language);
    const btnEl = pip.document.getElementById('toggle-compact-btn');
    const iconEl = pip.document.getElementById('toggle-compact-icon');
    pip.document.body.dataset.compact = isCompact ? 'true' : 'false';
    if (btnEl) {
      btnEl.setAttribute('data-compact', isCompact ? 'true' : 'false');
      btnEl.title = isCompact ? labels.expandTooltip : labels.compactTooltip;
    }
    if (iconEl) {
      iconEl.textContent = isCompact ? 'open_in_full' : 'close_fullscreen';
    }
  }

  private persistCompactPreference(isCompact: boolean): void {
    const chromeApi = typeof chrome !== 'undefined' ? chrome : undefined;
    if (chromeApi?.storage?.local) {
      void chromeApi.storage.local
        .set({ [PIP_COMPACT_PREF_STORAGE_KEY]: isCompact })
        .catch(() => {});
    }
  }

  private applyCompactToggle(pip: Window, nextCompact: boolean, language: string): void {
    const savedExpanded = this.resolveNextExpandedDimensions(pip);
    const target = nextCompact
      ? { width: PIP_COMPACT_WIDTH, height: PIP_COMPACT_HEIGHT }
      : savedExpanded;
    try {
      pip.resizeTo(target.width, target.height);
    } catch {
      // Ignore browser resize rejection outside active gesture context.
    }
    const activeLang = this.body?.language ?? language;
    this.applyCompactStateToDom(pip, nextCompact, activeLang);
    this.persistCompactPreference(nextCompact);
    const promptBanner = pip.document.getElementById('compact-prompt-banner');
    if (promptBanner) {
      promptBanner.hidden = true;
      promptBanner.innerHTML = '';
    }
    const cleared = this.buildClearedOutputSlotsPatch();
    this.updateDisposition({
      ...cleared,
      isCompact: nextCompact,
      expandedDimensions: savedExpanded,
      pendingCompactPrompt: null,
    });
  }

  private renderCompactPromptBanner(
    pipWindow: Window | null,
    prompt: PipCompactPrompt | null,
    language: string,
  ): void {
    const banner =
      pipWindow && !pipWindow.closed
        ? pipWindow.document.getElementById('compact-prompt-banner')
        : null;
    const isAlreadyInMode = Boolean(
      prompt &&
        ((prompt.mode === 'compact' && Boolean(this.body?.isCompact)) ||
          (prompt.mode === 'expand' && !this.body?.isCompact)),
    );
    if (banner && (!prompt || isAlreadyInMode)) {
      banner.hidden = true;
      banner.innerHTML = '';
    } else if (banner && prompt && pipWindow) {
      const labels = this.resolveLabels(language);
      const wantsCompact = prompt.mode === 'compact';
      const titleText = wantsCompact ? labels.compactPromptTitle : labels.expandPromptTitle;
      const actionLabel = wantsCompact ? labels.compactActionLabel : labels.expandActionLabel;
      banner.innerHTML = `
        <span class="compact-prompt-title">${this.escapeHtml(titleText)}</span>
        <div class="compact-prompt-actions">
          <button type="button" class="compact-prompt-btn compact-prompt-btn-apply" id="compact-prompt-apply-btn">${this.escapeHtml(actionLabel)}</button>
          <button type="button" class="compact-prompt-btn compact-prompt-btn-dismiss" id="compact-prompt-dismiss-btn" aria-label="${this.escapeHtml(labels.dismissLabel)}">✕</button>
        </div>
      `;
      banner.hidden = false;
      const applyBtn = pipWindow.document.getElementById('compact-prompt-apply-btn');
      const dismissBtn = pipWindow.document.getElementById('compact-prompt-dismiss-btn');
      applyBtn?.addEventListener(
        'click',
        () => {
          this.applyCompactToggle(pipWindow, wantsCompact, language);
        },
        { once: true },
      );
      dismissBtn?.addEventListener(
        'click',
        () => {
          banner.hidden = true;
          banner.innerHTML = '';
          const cleared = this.buildClearedOutputSlotsPatch();
          this.updateDisposition({ ...cleared, pendingCompactPrompt: null });
        },
        { once: true },
      );
    }
  }

  private setupCompactToggleButton(pip: Window, language: string): void {
    const btnEl = pip.document.getElementById('toggle-compact-btn');
    if (btnEl) {
      btnEl.addEventListener('click', () => {
        const nextCompact = !Boolean(this.body?.isCompact);
        this.applyCompactToggle(pip, nextCompact, language);
      });
    }
  }

  private attachHybridBadgeListeners(
    pip: Window,
    badgeEl: HTMLElement,
    language: string,
  ): void {
    const labels = this.resolveLabels(language);
    const chromeApi = typeof chrome !== 'undefined' ? chrome : undefined;
    if (chromeApi?.storage?.local) {
      void chromeApi.storage.local
        .get(PIP_HYBRID_STATUS_STORAGE_KEY)
        .then((result) => {
          if (result && PIP_HYBRID_STATUS_STORAGE_KEY in result) {
            this.applyHybridStatusToBadge(badgeEl, labels, result[PIP_HYBRID_STATUS_STORAGE_KEY]);
          }
        })
        .catch(() => {});
    }

    const handleHybridChange = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string,
    ): void => {
      if (areaName === 'local' && PIP_HYBRID_STATUS_STORAGE_KEY in changes) {
        this.applyHybridStatusToBadge(
          badgeEl,
          labels,
          changes[PIP_HYBRID_STATUS_STORAGE_KEY]?.newValue,
        );
      }
    };

    if (chromeApi?.storage?.onChanged) {
      chromeApi.storage.onChanged.addListener(handleHybridChange);
      pip.addEventListener(
        'pagehide',
        () => {
          chromeApi.storage.onChanged.removeListener(handleHybridChange);
        },
        { once: true },
      );
    }
  }

  private applyHybridStatusToBadge(
    badgeEl: HTMLElement,
    labels: ReturnType<DocumentPip['resolveLabels']>,
    raw: unknown,
  ): void {
    const record =
      raw && typeof raw === 'object' && !Array.isArray(raw)
        ? (raw as { source?: string; model?: string; mode?: string; engine?: string })
        : null;
    const isCloud = record?.source === 'in_cloud';
    const sourceAttr = isCloud ? 'in_cloud' : 'on_device';
    const label = isCloud ? labels.hybridCloudLabel : labels.hybridOnDeviceLabel;
    const modelSuffix = record?.model
      ? ` (${record.model}${record.mode ? ` · ${record.mode}` : ''})`
      : '';
    badgeEl.setAttribute('data-source', sourceAttr);
    badgeEl.textContent = isCloud ? `☁️ ${label}` : `⚡ ${label}`;
    badgeEl.setAttribute(
      'title',
      isCloud
        ? `Firebase AI Logic · Cloud${modelSuffix} · TTS: Local Piper VITS`
        : `Chrome Built-in AI · On-Device${modelSuffix} · TTS: Local Piper VITS`,
    );
  }

  private extractSavedPropertyRecords(raw: unknown): unknown[] {
    let records: unknown[] = [];
    if (Array.isArray(raw)) {
      records = raw;
    } else if (raw && typeof raw === 'object') {
      const candidate = raw as { items?: unknown };
      records = Array.isArray(candidate.items)
        ? candidate.items
        : Object.values(raw as Record<string, unknown>);
    }
    return records;
  }

  private isActiveSavedProperty(item: unknown): boolean {
    const status =
      item && typeof item === 'object' ? (item as { status?: string }).status : undefined;
    return (
      item !== null &&
      item !== undefined &&
      status !== 'discarded' &&
      status !== 'seen'
    );
  }

  private countSavedProperties(raw: unknown): number {
    const records = this.extractSavedPropertyRecords(raw);
    return records.filter((item) => this.isActiveSavedProperty(item)).length;
  }

  private setupSavedPropertiesButton(pip: Window): void {
    const button = pip.document.getElementById('open-side-panel-btn');
    const countEl = pip.document.getElementById('saved-panel-count');
    if (button && countEl) {
      this.attachSavedPropertiesPanelTrigger(pip, button, countEl);
    }
  }

  private attachSavedPropertiesPanelTrigger(
    pip: Window,
    button: HTMLElement,
    countEl: HTMLElement,
  ): void {
    let targetWindowId: number | null = null;
    const updateBadge = (raw: unknown): void => {
      const count = this.countSavedProperties(raw);
      countEl.textContent = String(count);
      button.setAttribute('data-has-items', count > 0 ? 'true' : 'false');
    };

    const chromeApi = typeof chrome !== 'undefined' ? chrome : undefined;
    if (chromeApi?.windows?.getLastFocused) {
      void chromeApi.windows
        .getLastFocused({ windowTypes: ['normal'] })
        .then((win) => {
          if (typeof win?.id === 'number') {
            targetWindowId = win.id;
          }
        })
        .catch(() => {});
    }

    if (chromeApi?.storage?.local) {
      void chromeApi.storage.local
        .get(PIP_SAVED_PROPERTIES_STORAGE_KEY)
        .then((result) => {
          updateBadge(result?.[PIP_SAVED_PROPERTIES_STORAGE_KEY]);
        })
        .catch(() => {});
    }

    const handleStorageChange = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string,
    ): void => {
      if (areaName === 'local' && PIP_SAVED_PROPERTIES_STORAGE_KEY in changes) {
        updateBadge(changes[PIP_SAVED_PROPERTIES_STORAGE_KEY]?.newValue);
      }
    };

    if (chromeApi?.storage?.onChanged) {
      chromeApi.storage.onChanged.addListener(handleStorageChange);
      pip.addEventListener(
        'pagehide',
        () => {
          chromeApi.storage.onChanged.removeListener(handleStorageChange);
        },
        { once: true },
      );
    }

    button.addEventListener('click', () => {
      this.triggerSidePanelOpen(chromeApi, targetWindowId);
    });
  }

  private triggerSidePanelOpen(
    chromeApi: typeof chrome | undefined,
    targetWindowId: number | null,
  ): void {
    const sidePanelApi = (
      chromeApi as unknown as {
        sidePanel?: { open?: (options: { windowId?: number }) => Promise<void> };
      }
    )?.sidePanel;
    const emitSidePanelEvent = (): void => {
      const cleared = this.buildClearedOutputSlotsPatch();
      const timestamp = this.nextUniqueTimestamp();
      this.updateDisposition({
        ...cleared,
        pendingEvent: { type: 'open-side-panel', timestamp },
      });
    };
    if (sidePanelApi?.open && targetWindowId !== null) {
      void sidePanelApi.open({ windowId: targetWindowId }).catch(() => {
        emitSidePanelEvent();
      });
    } else {
      emitSidePanelEvent();
    }
  }

  private resolveLabels(
    language: string = this.body?.language ?? DEFAULT_PIP_LANGUAGE,
  ) {
    const normalized = (language || DEFAULT_PIP_LANGUAGE)
      .split('-')[0]
      .toLowerCase();
    return (
      PIP_REQUIREMENTS_LABELS_BY_LANGUAGE[normalized] ??
      PIP_REQUIREMENTS_LABELS_BY_LANGUAGE.es
    );
  }

  private renderRequirementsBar(
    pipWindow: Window | null = this.resolveActivePipWindow(),
    req: Record<string, unknown> | null = this.body?.pipRequirements ?? null,
    language: string = this.body?.language ?? DEFAULT_PIP_LANGUAGE,
  ): void {
    const bar =
      pipWindow && !pipWindow.closed
        ? pipWindow.document.getElementById('requirements-bar')
        : null;

    if (bar) {
      const labels = this.resolveLabels(language);
      const chips = this.collectRequirementChips(req, labels);

      bar.hidden = false;
      bar.innerHTML = `
        <div class="req-header">
          <span class="material-symbols-outlined">tune</span>
          <span>${this.escapeHtml(labels.title)}</span>
        </div>
        <div class="req-chips">
          ${
            chips.length > 0
              ? chips
                  .map(
                    (c) =>
                      `<span class="req-chip${c.avoid ? ' req-chip--avoid' : ''}"><span class="material-symbols-outlined">${this.escapeHtml(c.icon)}</span><span>${this.escapeHtml(c.label)}</span></span>`,
                  )
                  .join('')
              : `<span class="req-chip req-chip--empty"><span class="material-symbols-outlined">edit_note</span><span>${this.escapeHtml(labels.emptyCriteria)}</span></span>`
          }
        </div>
      `;
    }
  }

  private collectRequirementChips(
    req: Record<string, unknown> | null,
    labels: ReturnType<DocumentPip['resolveLabels']>,
  ): Array<{ icon: string; label: string; avoid?: boolean }> {
    const chips: Array<{ icon: string; label: string; avoid?: boolean }> = [];
    if (req && typeof req === 'object') {
      this.appendCoreRequirementChips(req, labels, chips);
      this.appendNumericRequirementChips(req, labels, chips);
      this.appendFeatureRequirementChips(req, labels, chips);
      this.appendNewBuildRequirementChips(
        req.newBuild && typeof req.newBuild === 'object'
          ? (req.newBuild as Record<string, unknown>)
          : {},
        labels,
        chips,
      );
      this.appendResaleRequirementChips(
        req.resale && typeof req.resale === 'object'
          ? (req.resale as Record<string, unknown>)
          : {},
        labels,
        chips,
      );
    }
    const uniqueChips = this.deduplicateRequirementChips(chips);
    return uniqueChips;
  }

  private deduplicateRequirementChips(
    chips: Array<{ icon: string; label: string; avoid?: boolean }>,
  ): Array<{ icon: string; label: string; avoid?: boolean }> {
    const seen = new Set<string>();
    const unique: Array<{ icon: string; label: string; avoid?: boolean }> = [];
    for (const chip of chips) {
      const normalized = chip.label.trim().toLowerCase();
      const key = normalized ? `${chip.avoid ? '!' : ''}${normalized}` : '';
      if (key && !seen.has(key)) {
        seen.add(key);
        unique.push(chip);
      }
    }
    return unique;
  }

  private appendCoreRequirementChips(
    req: Record<string, unknown>,
    labels: ReturnType<DocumentPip['resolveLabels']>,
    chips: Array<{ icon: string; label: string; avoid?: boolean }>,
  ): void {
    const opCode = typeof req.operation === 'string' ? req.operation.trim() : '';
    const opLabel = opCode ? (labels.operation[opCode] ?? opCode) : '';
    const buildingTypeCode =
      typeof req.buildingType === 'string' ? req.buildingType.trim() : '';
    const buildingType = buildingTypeCode
      ? (labels.buildingType[buildingTypeCode] ?? buildingTypeCode.replace(/_/g, ' '))
      : '';
    const types = Array.isArray(req.propertyTypes)
      ? req.propertyTypes.map((t) => String(t).trim()).filter(Boolean)
      : [];
    if (opLabel || types.length > 0) {
      const label = [opLabel, types.join(', ')].filter(Boolean).join(' · ');
      chips.push({ icon: 'home_work', label });
    }
    if (buildingType) {
      chips.push({
        icon: buildingTypeCode === 'new_build' ? 'apartment' : 'domain',
        label: buildingType,
      });
    }

    const zones = Array.isArray(req.zones)
      ? req.zones.map((z) => String(z).trim()).filter(Boolean)
      : [];
    if (zones.length > 0) {
      chips.push({ icon: 'location_on', label: zones.slice(0, 3).join(', ') });
    }

    const minPrice = typeof req.minPrice === 'number' ? req.minPrice : undefined;
    const maxPrice = typeof req.maxPrice === 'number' ? req.maxPrice : undefined;
    if (minPrice !== undefined || maxPrice !== undefined) {
      const fmt = (n: number) => `${n.toLocaleString(labels.locale)} €`;
      const label =
        minPrice !== undefined && maxPrice !== undefined
          ? `${fmt(minPrice)} – ${fmt(maxPrice)}`
          : maxPrice !== undefined
            ? `${labels.upTo} ${fmt(maxPrice)}`
            : `${labels.from} ${fmt(minPrice!)}`;
      chips.push({ icon: 'euro', label });
    }
  }

  private appendNumericRequirementChips(
    req: Record<string, unknown>,
    labels: ReturnType<DocumentPip['resolveLabels']>,
    chips: Array<{ icon: string; label: string; avoid?: boolean }>,
  ): void {
    if (typeof req.minRooms === 'number' && req.minRooms > 0) {
      chips.push({ icon: 'bed', label: `${req.minRooms}${labels.roomsSuffix}` });
    }
    if (typeof req.minBathrooms === 'number' && req.minBathrooms > 0) {
      chips.push({ icon: 'bathtub', label: `${req.minBathrooms}${labels.bathroomsSuffix}` });
    }
    if (typeof req.minAreaM2 === 'number' && req.minAreaM2 > 0) {
      chips.push({ icon: 'straighten', label: `${req.minAreaM2}+ ${labels.areaSuffix}` });
    }
    if (typeof req.minFloor === 'number' && req.minFloor > 0) {
      chips.push({ icon: 'stairs', label: `${labels.minFloorPrefix} ${req.minFloor}` });
    }
  }

  private appendFeatureRequirementChips(
    req: Record<string, unknown>,
    labels: ReturnType<DocumentPip['resolveLabels']>,
    chips: Array<{ icon: string; label: string; avoid?: boolean }>,
  ): void {
    const mustHave = Array.isArray(req.mustHave)
      ? req.mustHave.map((m) => String(m).trim()).filter(Boolean)
      : [];
    for (const extra of mustHave.slice(0, 4)) {
      chips.push({ icon: 'check_circle', label: extra });
    }

    const dealBreakers = Array.isArray(req.dealBreakers)
      ? req.dealBreakers.map((d) => String(d).trim()).filter(Boolean)
      : [];
    for (const excluded of dealBreakers.slice(0, 3)) {
      chips.push({
        icon: 'block',
        label: `${labels.dealBreakerPrefix} ${excluded}`,
        avoid: true,
      });
    }
  }

  private appendNewBuildRequirementChips(
    newBuild: Record<string, unknown>,
    labels: ReturnType<DocumentPip['resolveLabels']>,
    chips: Array<{ icon: string; label: string; avoid?: boolean }>,
  ): void {
    if (typeof newBuild.constructionPhase === 'string' && newBuild.constructionPhase.trim()) {
      const phaseCode = newBuild.constructionPhase.trim();
      chips.push({
        icon: 'construction',
        label: labels.constructionPhase[phaseCode] ?? phaseCode.replace(/_/g, ' '),
      });
    }
    if (typeof newBuild.energyRating === 'string' && newBuild.energyRating.trim()) {
      chips.push({ icon: 'bolt', label: `${labels.energyPrefix} ${newBuild.energyRating.trim()}` });
    }
    if (typeof newBuild.maxDeliveryYear === 'number') {
      chips.push({ icon: 'event', label: `${labels.deliveryPrefix} ${newBuild.maxDeliveryYear}` });
    }
    if (newBuild.includesGarageAndStorage === true) {
      chips.push({ icon: 'garage', label: labels.garageAndStorage });
    }
    const amenities = Array.isArray(newBuild.commonAmenities)
      ? newBuild.commonAmenities.map((a) => String(a).trim()).filter(Boolean)
      : [];
    for (const amenity of amenities.slice(0, 2)) {
      chips.push({ icon: 'pool', label: amenity });
    }
  }

  private appendResaleRequirementChips(
    resale: Record<string, unknown>,
    labels: ReturnType<DocumentPip['resolveLabels']>,
    chips: Array<{ icon: string; label: string; avoid?: boolean }>,
  ): void {
    if (typeof resale.condition === 'string' && resale.condition.trim()) {
      const condCode = resale.condition.trim();
      chips.push({
        icon: 'handyman',
        label: labels.condition[condCode] ?? condCode.replace(/_/g, ' '),
      });
    }
    if (resale.requiresElevator === true) {
      chips.push({ icon: 'elevator', label: labels.elevator });
    }
    if (typeof resale.orientation === 'string' && resale.orientation.trim()) {
      chips.push({ icon: 'wb_sunny', label: resale.orientation.trim() });
    }
  }

  private renderTranscriptView(
    pipWindow: Window | null = this.resolveActivePipWindow(),
    pipLines: readonly string[] = this.body?.pipLines ?? [],
    currentInterim: string = this.body?.pipCurrentInterim ?? '',
    preview: string = this.body?.pipPreview ?? '',
  ): void {
    const bubble =
      pipWindow && !pipWindow.closed
        ? pipWindow.document.getElementById('user-transcript-bubble')
        : null;

    if (bubble) {
      this.renderTranscriptBubbleHtml(bubble, pipLines, currentInterim, preview);
    }
  }

  private renderTranscriptBubbleHtml(
    bubble: HTMLElement,
    pipLines: readonly string[],
    currentInterim: string,
    preview: string,
  ): void {
    const activeText = currentInterim.trim();
    const previewText = preview.trim();
    const hasActiveContent = activeText.length > 0 || previewText.length > 0;
    const activeParts = [
      ...(activeText.length > 0 ? [this.escapeHtml(activeText)] : []),
      ...(previewText.length > 0
        ? [`<span class="transcript-preview">${this.escapeHtml(previewText)}</span>`]
        : []),
    ];
    const fullActiveHtml = activeParts.join(' ');

    const pipWindow = this.resolveActivePipWindow();
    const language = this.body?.language ?? DEFAULT_PIP_LANGUAGE;
    if (hasActiveContent) {
      const pastLine = pipLines.length > 0 ? pipLines[pipLines.length - 1] : null;
      this.renderViewportTranscriptHtml(bubble, pastLine, fullActiveHtml);
      const compactUserText = [activeText, previewText].filter(Boolean).join(' ');
      this.updateCompactConversationLine(
        pipWindow,
        'user',
        compactUserText,
        language,
      );
    } else if (pipLines.length > 0) {
      const pastLine = pipLines.length > 1 ? pipLines[pipLines.length - 2] : null;
      const latestLine = pipLines[pipLines.length - 1];
      const escapedLatest = this.escapeHtml(latestLine);
      this.renderViewportTranscriptHtml(bubble, pastLine, escapedLatest);
      this.updateCompactConversationLine(
        pipWindow,
        'user',
        latestLine,
        language,
      );
    } else {
      bubble.innerHTML = `<div class="transcript-empty">Esperando voz...</div>`;
    }
  }

  private renderViewportTranscriptHtml(
    bubble: HTMLElement,
    pastLine: string | null,
    activeHtml: string,
  ): void {
    let html = '<div class="transcript-viewport" id="transcript-viewport"><div class="transcript-content">';
    if (pastLine) {
      html += `<div class="transcript-row past">${this.escapeHtml(pastLine)}</div>`;
    }
    html += `<div class="transcript-row active">${activeHtml}</div>`;
    html += '</div></div>';
    bubble.innerHTML = html;

    const viewport = bubble.querySelector('#transcript-viewport') as HTMLElement | null;
    if (viewport) {
      viewport.scrollTop = viewport.scrollHeight;
    }
  }

  private escapeHtml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  @onDispositionPresent<DocumentPipOpenedResult>('pendingOpened')
  private onPipOpenedPresent(payload: DocumentPipOpenedResult): void {
    this.pulse(SignalType.OPENED, payload);
  }

  @onDispositionPresent<DocumentPipClosedResult>('pendingClosed')
  private onPipClosedPresent(payload: DocumentPipClosedResult): void {
    this.pulse(SignalType.CLOSED, payload);
  }

  @onDispositionPresent<DocumentPipUpdatedResult>('pendingUpdated')
  private onPipUpdatedPresent(payload: DocumentPipUpdatedResult): void {
    this.pulse(SignalType.UPDATED, payload);
  }

  @onDispositionPresent<DocumentPipErrorResult>('pendingError')
  private onPipErrorPresent(payload: DocumentPipErrorResult): void {
    this.pulse(SignalType.ERROR, payload);
  }

  @onDispositionPresent<DocumentPipEventResult>('pendingEvent')
  private onPipEventPresent(payload: DocumentPipEventResult): void {
    this.pulse(SignalType.EVENT, payload);
  }
}

