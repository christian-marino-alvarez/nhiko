import {
  Capability,
  onDispositionChanged,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import { GOOGLE_FONTS_STYLESHEET_URL } from '@nhiko/capability-css/constants';
import {
  __ID__,
  DataType,
  NHIKO_LOGO_DATA_URI,
  SignalType,
} from '../constants.mts';
import {
  closePayloadSchema,
  closedResultSchema,
  documentPipBodySchema,
  errorSchema,
  openPayloadSchema,
  openedResultSchema,
  updatePayloadSchema,
  updatedResultSchema,
} from '../schema.mts';
import type {
  DocumentPipBody,
  DocumentPipOpenPayload,
  DocumentPipUpdatePayload,
  PipViewModel,
  TranscriptDelta,
} from '../types.mts';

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

export function createPipRenderSink(
  getPipWindow: () => Window | null,
  escapeFn: (str: string) => string = escapeHtml
): WritableStream<PipViewModel> {
  return new WritableStream<PipViewModel>({
    write(model) {
      return new Promise<void>((resolve) => {
        const render = () => {
          try {
            const pip = getPipWindow();
            if (!pip || pip.closed) {
              resolve();
              return;
            }

            const bubble = pip.document.getElementById('user-transcript-bubble');
            if (!bubble) {
              resolve();
              return;
            }

            if (model.isEmpty) {
              bubble.innerHTML = '<div class="transcript-empty">Esperando voz...</div>';
              resolve();
              return;
            }

            let fullActiveHtml = '';
            if (model.activeLine.length > 0) {
              fullActiveHtml += escapeFn(model.activeLine);
            }
            if (model.preview.length > 0) {
              if (fullActiveHtml.length > 0) {
                fullActiveHtml += ' ';
              }
              fullActiveHtml += `<span class="transcript-preview">${escapeFn(model.preview)}</span>`;
            }

            let html =
              '<div class="transcript-viewport" id="transcript-viewport"><div class="transcript-content">';
            if (model.pastLine) {
              html += `<div class="transcript-row past">${escapeFn(model.pastLine)}</div>`;
            }
            if (fullActiveHtml.length > 0) {
              html += `<div class="transcript-row active">${fullActiveHtml}</div>`;
            }
            html += '</div></div>';

            bubble.innerHTML = html;

            const viewport = bubble.querySelector(
              '#transcript-viewport'
            ) as HTMLElement | null;
            if (viewport) {
              viewport.scrollTop = viewport.scrollHeight;
            }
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
      console.log('[DocumentPip] Render sink aborted:', reason);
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
        lines: [],
        currentInterim: '',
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
        signal: SignalType.ERROR,
        type: DataType.ERROR_RESULT,
        schema: errorSchema,
        description: 'Error en Document PiP',
      },
    ],
  };

  private activePipWindow: Window | null = null;
  private pipLines: string[] = [];
  private pipCurrentInterim: string = '';
  private pipPreview: string = '';
  private pipAssistantText: string = '';
  private pipRequirements: Record<string, unknown> | null = null;

  private transcriptInputController: ReadableStreamDefaultController<TranscriptDelta> | null = null;
  private transcriptInputStream: ReadableStream<TranscriptDelta> | null = null;
  private pipelineAbortController: AbortController | null = null;

  public constructor(id: string = __ID__) {
    super(id);
  }

  public isOpen(): boolean {
    const candidate =
      this.activePipWindow ??
      (typeof window !== 'undefined' && 'documentPictureInPicture' in window
        ? (window as any).documentPictureInPicture?.window
        : null);
    return Boolean(candidate && !candidate.closed);
  }

  private initTranscriptPipeline(): void {
    this.teardownTranscriptPipeline();

    const abortController = new AbortController();
    this.pipelineAbortController = abortController;

    const transform = new TranscriptSlidingWindowTransform();
    const sink = createPipRenderSink(() => this.activePipWindow, escapeHtml);

    this.transcriptInputStream = new ReadableStream<TranscriptDelta>({
      start: (controller) => {
        this.transcriptInputController = controller;
      },
      cancel: (reason) => {
        console.log('[DocumentPip] transcriptInputStream cancelado:', reason);
      },
    });

    this.transcriptInputStream
      .pipeThrough(transform)
      .pipeTo(sink, { signal: abortController.signal })
      .catch((err) => {
        if (
          abortController.signal.aborted ||
          (err instanceof DOMException && err.name === 'AbortError') ||
          (err as any)?.name === 'AbortError'
        ) {
          return;
        }
        const errorName = (err as any)?.name || 'Error';
        const errorMessage = (err as any)?.message || String(err);
        console.warn(
          `[DocumentPip] Error en pipeline de transcripción (${errorName}): ${errorMessage}`,
          err
        );
      });
  }

  private teardownTranscriptPipeline(): void {
    if (this.pipelineAbortController) {
      this.pipelineAbortController.abort();
      this.pipelineAbortController = null;
    }
    if (this.transcriptInputController) {
      try {
        this.transcriptInputController.close();
      } catch {
        // Ignorar si ya estaba cerrado
      }
      this.transcriptInputController = null;
    }
    this.transcriptInputStream = null;
  }

  public bindTranscriptStream(stream: ReadableStream<TranscriptDelta>): void {
    const transform = new TranscriptSlidingWindowTransform();
    const sink = createPipRenderSink(() => this.activePipWindow, escapeHtml);
    const abortSignal = this.pipelineAbortController?.signal;
    stream
      .pipeThrough(transform)
      .pipeTo(sink, abortSignal ? { signal: abortSignal } : {})
      .catch((err) => {
        if (
          abortSignal?.aborted ||
          (err instanceof DOMException && err.name === 'AbortError') ||
          (err as any)?.name === 'AbortError'
        ) {
          return;
        }
        const errorName = (err as any)?.name || 'Error';
        const errorMessage = (err as any)?.message || String(err);
        console.warn(
          `[DocumentPip] Error en bindTranscriptStream pipeline (${errorName}): ${errorMessage}`,
          err
        );
      });
  }

  private handleOpen(signal: Signal): void {
    console.log('[DocumentPip] 🚀 handleOpen ejecutado, solicitando PiP...');
    if (typeof window === 'undefined' || !('documentPictureInPicture' in window)) {
      console.warn('[DocumentPip] ⚠️ Document Picture-in-Picture API no disponible en este navegador');
      this.updateDisposition({
        lastErrorPayload: {
          error:
            'Document Picture-in-Picture API no está soportada en este entorno.',
        },
        errorEventId: ((this.body as any)?.errorEventId ?? 0) + 1,
      } as any);
      return;
    }

    const existingWindow: Window | null =
      this.activePipWindow && !this.activePipWindow.closed
        ? this.activePipWindow
        : typeof window !== 'undefined' && 'documentPictureInPicture' in window
          ? (window as any).documentPictureInPicture?.window
          : null;

    if (existingWindow && !existingWindow.closed) {
      console.log(
        '[DocumentPip] 🔄 Ventana PiP ya existente en el navegador, re-vinculando y enfocando...'
      );
      this.activePipWindow = existingWindow;
      existingWindow.focus();
      const payload = Capability.extractPayload<DocumentPipOpenPayload>(
        signal.value
      );
      const title = payload?.title ?? 'Nhiko Assistant';
      const greeting =
        payload?.assistantGreeting ??
        (this.pipAssistantText ||
          '¡Hola! Soy Nhiko. Preparando presentación...');
      if (payload?.requirements) {
        this.pipRequirements = payload.requirements;
      }
      this.setupPipDom(existingWindow, title, greeting);
      this.updateDisposition({
        isOpen: true,
        lastOpenedPayload: {
          width: existingWindow.innerWidth,
          height: existingWindow.innerHeight,
        },
        openedEventId: ((this.body as any)?.openedEventId ?? 0) + 1,
      } as any);
      return;
    }

    const payload = Capability.extractPayload<DocumentPipOpenPayload>(
      signal.value
    );
    const width = Math.round(Number(payload?.width ?? 380));
    const height = Math.round(Number(payload?.height ?? 480));
    const title = payload?.title ?? 'Nhiko Assistant';
    const greeting =
      payload?.assistantGreeting ??
      (this.pipAssistantText ||
        '¡Hola! Soy Nhiko. Preparando presentación...');
    if (payload?.requirements) {
      this.pipRequirements = payload.requirements;
    }

    this.pipPreview = '';
    this.pipCurrentInterim = '';

    try {
      console.log(
        '[DocumentPip] Invocando documentPictureInPicture.requestWindow({ width, height })...',
        { width, height }
      );
      const pipPromise = (window as any).documentPictureInPicture.requestWindow({
        width,
        height,
      });

      pipPromise
        .then((pip: Window) => {
          console.log('[DocumentPip] ✅ Ventana PiP obtenida con éxito');
          this.activePipWindow = pip;
          this.setupPipDom(pip, title, greeting);

          pip.addEventListener('pagehide', () => {
            console.log('[DocumentPip] Evento pagehide detectado en PiP');
            this.teardownTranscriptPipeline();
            this.activePipWindow = null;
            this.updateDisposition({
              isOpen: false,
              lastClosedPayload: { reason: 'pagehide' },
              closedEventId: ((this.body as any)?.closedEventId ?? 0) + 1,
            } as any);
          });

          this.updateDisposition({
            isOpen: true,
            lastOpenedPayload: { width, height },
            openedEventId: ((this.body as any)?.openedEventId ?? 0) + 1,
          } as any);
        })
        .catch((err: unknown) => {
          const domError = err as
            | (DOMException & { message?: string; name?: string })
            | undefined;
          const errorName = domError?.name || 'DOMException';
          const errorMessage = domError?.message || String(err);
          const userActivationState =
            typeof navigator !== 'undefined' &&
            (navigator as any)?.userActivation
              ? {
                  isActive: (navigator as any).userActivation.isActive,
                  hasBeenActive: (navigator as any).userActivation.hasBeenActive,
                }
              : 'not supported';

          console.error(
            `[DocumentPip] ❌ Error en promesa requestWindow (${errorName}): ${errorMessage}`,
            {
              errorName,
              errorMessage,
              userActivationState,
              existingPipWindow: Boolean(
                (window as any)?.documentPictureInPicture?.window
              ),
              err,
            }
          );
          this.updateDisposition({
            lastErrorPayload: { error: `${errorName}: ${errorMessage}` },
            errorEventId: ((this.body as any)?.errorEventId ?? 0) + 1,
          } as any);
        });
    } catch (err: unknown) {
      const domError = err as
        | (DOMException & { message?: string; name?: string })
        | undefined;
      const errorName = domError?.name || 'DOMException';
      const errorMessage = domError?.message || String(err);
      console.error(
        `[DocumentPip] ❌ Excepción al invocar requestWindow (${errorName}): ${errorMessage}`,
        err
      );
      this.updateDisposition({
        lastErrorPayload: { error: `${errorName}: ${errorMessage}` },
        errorEventId: ((this.body as any)?.errorEventId ?? 0) + 1,
      } as any);
    }
  }

  private handleUpdate(signal: Signal): void {
    const payload = Capability.extractPayload<DocumentPipUpdatePayload>(
      signal.value
    );

    if (payload?.transcriptChunk) {
      const chunk = payload.transcriptChunk;
      const textCandidate = (chunk.accumulated || chunk.delta || '').trim();

      if (!chunk.isFinal) {
        this.pipCurrentInterim = textCandidate;
        this.pipPreview = (chunk.preview ?? '').trim();
      } else {
        const completed = (textCandidate || this.pipCurrentInterim).trim();
        this.pipCurrentInterim = '';
        this.pipPreview = '';

        if (completed.length > 0) {
          this.pipLines.push(completed);
          while (this.pipLines.length > 5) {
            this.pipLines.shift();
          }
        }
      }

      this.updateDisposition({
        lines: [...this.pipLines],
        currentInterim: this.pipCurrentInterim,
      });

      if (this.transcriptInputController) {
        try {
          this.transcriptInputController.enqueue(chunk);
        } catch (err) {
          console.warn('[DocumentPip] Error encolando chunk en pipeline reactivo:', err);
          this.renderTranscriptView();
        }
      } else {
        this.renderTranscriptView();
      }
    }

    if (payload?.transcriptStream) {
      this.bindTranscriptStream(payload.transcriptStream);
    }

    if (payload?.assistantText !== undefined) {
      this.pipAssistantText = payload.assistantText;
      if (this.activePipWindow && !this.activePipWindow.closed) {
        const assistantEl = this.activePipWindow.document.getElementById(
          'assistant-message-bubble'
        );
        if (assistantEl) {
          assistantEl.textContent = payload.assistantText;
          assistantEl.scrollTop = assistantEl.scrollHeight;
        }
      }
    }

    if (payload?.requirements !== undefined) {
      this.pipRequirements = payload.requirements;
      this.renderRequirementsBar();
    }

    if (payload?.statusText && this.activePipWindow && !this.activePipWindow.closed) {
      const statusTextEl = this.activePipWindow.document.getElementById(
        'status-text'
      );
      if (statusTextEl) {
        statusTextEl.textContent = payload.statusText;
      }
      const statusPillEl = this.activePipWindow.document.getElementById(
        'status-pill'
      );
      if (statusPillEl) {
        const normalizedStatus = payload.statusText.toLowerCase();
        statusPillEl.dataset.state = normalizedStatus.includes('hablando')
          ? 'speaking'
          : normalizedStatus.includes('preparando') || normalizedStatus.includes('pensando')
            ? 'loading'
            : 'listening';
      }
    }

    this.updateDisposition({
      lastUpdatedPayload: {
        lines: [...this.pipLines],
        activeText: this.pipCurrentInterim.trim(),
      },
      updatedEventId: ((this.body as any)?.updatedEventId ?? 0) + 1,
    } as any);
  }

  private handleClose(): void {
    this.teardownTranscriptPipeline();
    this.pipPreview = '';
    this.pipCurrentInterim = '';
    this.pipAssistantText = '';
    if (this.activePipWindow && !this.activePipWindow.closed) {
      this.activePipWindow.close();
      this.activePipWindow = null;
    }
    this.updateDisposition({
      isOpen: false,
      lastClosedPayload: { reason: 'manual-close' },
      closedEventId: ((this.body as any)?.closedEventId ?? 0) + 1,
    } as any);
  }

  @onDispositionChanged<number>('openedEventId' as any)
  private onPipOpenedEvent(): void {
    const payload = (this.body as any)?.lastOpenedPayload;
    if (payload) {
      this.pulse(SignalType.OPENED, payload);
    }
  }

  @onDispositionChanged<number>('closedEventId' as any)
  private onPipClosedEvent(): void {
    const payload = (this.body as any)?.lastClosedPayload;
    if (payload) {
      this.pulse(SignalType.CLOSED, payload);
    }
  }

  @onDispositionChanged<number>('updatedEventId' as any)
  private onPipUpdatedEvent(): void {
    const payload = (this.body as any)?.lastUpdatedPayload;
    if (payload) {
      this.pulse(SignalType.UPDATED, payload);
    }
  }

  @onDispositionChanged<number>('errorEventId' as any)
  private onPipErrorEvent(): void {
    const payload = (this.body as any)?.lastErrorPayload;
    if (payload) {
      this.pulse(SignalType.ERROR, payload);
    }
  }

  private setupPipDom(pip: Window, title: string, greeting: string): void {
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
        padding: 10px 14px;
        background: #ffffff;
        border-bottom: 1px solid rgba(20, 33, 61, 0.08);
      }
      .brand {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .brand img {
        width: 26px;
        height: 26px;
        border-radius: 6px;
      }
      .brand-name {
        font-size: 13px;
        font-weight: 700;
        color: #14213d;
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
        gap: 6px;
        padding: 8px 14px;
        background: rgba(255, 255, 255, 0.72);
        border-bottom: 1px solid rgba(20, 33, 61, 0.08);
        max-height: 108px;
        overflow-y: auto;
      }
      .requirements-bar[hidden] {
        display: none;
      }
      .req-header {
        display: flex;
        align-items: center;
        gap: 4px;
        font-size: 10px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: rgba(20, 33, 61, 0.62);
      }
      .req-chips {
        display: flex;
        flex-wrap: wrap;
        gap: 5px;
      }
      .req-chip {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 3px 8px;
        border-radius: 9999px;
        background: #ffffff;
        border: 1px solid rgba(20, 33, 61, 0.12);
        color: #14213d;
        font-size: 11px;
        font-weight: 500;
        line-height: 1.25;
        box-shadow: 0 1px 2px rgba(20, 33, 61, 0.04);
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
    `;
    doc.head.appendChild(styleEl);

    const isInitiallyReady = Boolean(this.pipAssistantText);
    const initialStatusState = isInitiallyReady ? 'listening' : 'loading';
    const initialStatusText = isInitiallyReady ? 'Escuchando...' : 'Preparando...';
    const initialBubbleHtml = isInitiallyReady
      ? this.escapeHtml(greeting)
      : `<span class="assistant-loading"><span class="loading-dots" aria-hidden="true"><span></span><span></span><span></span></span><span>${this.escapeHtml(greeting)}</span></span>`;

    doc.body.innerHTML = `
      <header>
        <div class="brand">
          <img src="${NHIKO_LOGO_DATA_URI}" alt="Nhiko" />
          <span class="brand-name">${title}</span>
        </div>
        <div class="status-pill" id="status-pill" data-state="${initialStatusState}">
          <span class="status-dot"></span>
          <span id="status-text">${initialStatusText}</span>
        </div>
      </header>
      <section class="requirements-bar" id="requirements-bar" hidden></section>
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

    this.initTranscriptPipeline();
    this.renderTranscriptView();
    this.renderRequirementsBar();
  }

  private renderRequirementsBar(): void {
    if (!this.activePipWindow || this.activePipWindow.closed) return;
    const bar = this.activePipWindow.document.getElementById('requirements-bar');
    if (!bar) return;

    const req = this.pipRequirements;
    if (!req || typeof req !== 'object') {
      bar.hidden = true;
      bar.innerHTML = '';
      return;
    }

    const chips: Array<{ icon: string; label: string }> = [];
    const op = typeof req.operation === 'string' ? req.operation.trim() : '';
    const types = Array.isArray(req.propertyTypes)
      ? req.propertyTypes.map((t) => String(t).trim()).filter(Boolean)
      : [];
    if (op || types.length > 0) {
      const label = [op, types.join(', ')].filter(Boolean).join(' · ');
      chips.push({ icon: 'home_work', label });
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
      const fmt = (n: number) => `${n.toLocaleString('es-ES')} €`;
      const label =
        minPrice !== undefined && maxPrice !== undefined
          ? `${fmt(minPrice)} – ${fmt(maxPrice)}`
          : maxPrice !== undefined
            ? `Hasta ${fmt(maxPrice)}`
            : `Desde ${fmt(minPrice!)}`;
      chips.push({ icon: 'euro', label });
    }

    if (typeof req.minRooms === 'number' && req.minRooms > 0) {
      chips.push({ icon: 'bed', label: `${req.minRooms}+ hab.` });
    }
    if (typeof req.minBathrooms === 'number' && req.minBathrooms > 0) {
      chips.push({ icon: 'bathtub', label: `${req.minBathrooms}+ baños` });
    }
    if (typeof req.minAreaM2 === 'number' && req.minAreaM2 > 0) {
      chips.push({ icon: 'straighten', label: `${req.minAreaM2}+ m²` });
    }

    const mustHave = Array.isArray(req.mustHave)
      ? req.mustHave.map((m) => String(m).trim()).filter(Boolean)
      : [];
    for (const extra of mustHave.slice(0, 4)) {
      chips.push({ icon: 'check_circle', label: extra });
    }

    if (chips.length === 0) {
      bar.hidden = true;
      bar.innerHTML = '';
      return;
    }

    bar.hidden = false;
    bar.innerHTML = `
      <div class="req-header">
        <span class="material-symbols-outlined">tune</span>
        <span>Requisitos de búsqueda</span>
      </div>
      <div class="req-chips">
        ${chips
          .map(
            (c) =>
              `<span class="req-chip"><span class="material-symbols-outlined">${this.escapeHtml(c.icon)}</span><span>${this.escapeHtml(c.label)}</span></span>`,
          )
          .join('')}
      </div>
    `;
  }

  private renderTranscriptView(): void {
    if (!this.activePipWindow || this.activePipWindow.closed) return;
    const bubble = this.activePipWindow.document.getElementById(
      'user-transcript-bubble'
    );
    if (!bubble) return;

    const activeText = this.pipCurrentInterim.trim();
    const previewText = this.pipPreview.trim();
    const hasActiveContent = activeText.length > 0 || previewText.length > 0;

    let fullActiveHtml = '';
    if (activeText.length > 0) {
      fullActiveHtml += this.escapeHtml(activeText);
    }
    if (previewText.length > 0) {
      if (fullActiveHtml.length > 0) {
        fullActiveHtml += ' ';
      }
      fullActiveHtml += `<span class="transcript-preview">${this.escapeHtml(previewText)}</span>`;
    }

    if (hasActiveContent) {
      const pastLine =
        this.pipLines.length > 0
          ? this.pipLines[this.pipLines.length - 1]
          : null;

      let html = '<div class="transcript-viewport" id="transcript-viewport"><div class="transcript-content">';
      if (pastLine) {
        html += `<div class="transcript-row past">${this.escapeHtml(pastLine)}</div>`;
      }
      html += `<div class="transcript-row active">${fullActiveHtml}</div>`;
      html += '</div></div>';
      bubble.innerHTML = html;

      // Mantener siempre visibles las 2 últimas líneas haciendo scroll automático al fondo
      const viewport = bubble.querySelector('#transcript-viewport') as HTMLElement | null;
      if (viewport) {
        viewport.scrollTop = viewport.scrollHeight;
      }
    } else if (this.pipLines.length > 0) {
      const pastLine =
        this.pipLines.length > 1
          ? this.pipLines[this.pipLines.length - 2]
          : null;
      const latestLine = this.pipLines[this.pipLines.length - 1];

      let html = '<div class="transcript-viewport" id="transcript-viewport"><div class="transcript-content">';
      if (pastLine) {
        html += `<div class="transcript-row past">${this.escapeHtml(pastLine)}</div>`;
      }
      html += `<div class="transcript-row active">${this.escapeHtml(latestLine)}</div>`;
      html += '</div></div>';
      bubble.innerHTML = html;

      const viewport = bubble.querySelector('#transcript-viewport') as HTMLElement | null;
      if (viewport) {
        viewport.scrollTop = viewport.scrollHeight;
      }
    } else {
      bubble.innerHTML = `<div class="transcript-empty">Esperando voz...</div>`;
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

  protected override onDenervated(): void {
    this.teardownTranscriptPipeline();
    if (this.activePipWindow && !this.activePipWindow.closed) {
      this.activePipWindow = null;
    }
  }
}

