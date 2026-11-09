import {
  Capability,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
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
} from '../types.mts';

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

  public constructor() {
    super(__ID__);
  }

  public isOpen(): boolean {
    const candidate =
      this.activePipWindow ??
      (typeof window !== 'undefined' && 'documentPictureInPicture' in window
        ? (window as any).documentPictureInPicture?.window
        : null);
    return Boolean(candidate && !candidate.closed);
  }

  private handleOpen(signal: Signal): void {
    console.log('[DocumentPip] 🚀 handleOpen ejecutado, solicitando PiP...');
    if (typeof window === 'undefined' || !('documentPictureInPicture' in window)) {
      console.warn('[DocumentPip] ⚠️ Document Picture-in-Picture API no disponible en este navegador');
      this.pulse(SignalType.ERROR, {
        error:
          'Document Picture-in-Picture API no está soportada en este entorno.',
      });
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
        '¡Hola! Soy Nhiko. Estoy escuchándote para ayudarte a buscar y comparar pisos en tiempo real.';
      this.setupPipDom(existingWindow, title, greeting);
      this.updateDisposition({ isOpen: true });
      this.pulse(SignalType.OPENED, {
        width: existingWindow.innerWidth,
        height: existingWindow.innerHeight,
      });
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
      '¡Hola! Soy Nhiko. Estoy escuchándote para ayudarte a buscar y comparar pisos en tiempo real.';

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
            this.activePipWindow = null;
            this.updateDisposition({ isOpen: false });
            this.pulse(SignalType.CLOSED, {
              reason: 'pagehide',
            });
          });

          this.updateDisposition({ isOpen: true });
          this.pulse(SignalType.OPENED, {
            width,
            height,
          });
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
          this.pulse(SignalType.ERROR, {
            error: `${errorName}: ${errorMessage}`,
          });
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
      this.pulse(SignalType.ERROR, {
        error: `${errorName}: ${errorMessage}`,
      });
    }
  }

  private handleUpdate(signal: Signal): void {
    const payload = Capability.extractPayload<DocumentPipUpdatePayload>(
      signal.value
    );

    if (payload?.transcriptChunk) {
      const chunk = payload.transcriptChunk;
      if (!chunk.isFinal) {
        this.pipCurrentInterim += chunk.delta;
        this.pipPreview = chunk.preview ?? '';
      } else {
        this.pipCurrentInterim += chunk.delta;
        this.pipPreview = '';
        const completed = this.pipCurrentInterim.trim();
        this.pipCurrentInterim = '';

        if (completed.length > 0) {
          this.pipLines.push(completed);
          while (this.pipLines.length > 2) {
            this.pipLines.shift();
          }
        }
      }

      this.updateDisposition({
        lines: [...this.pipLines],
        currentInterim: this.pipCurrentInterim,
      });
      this.renderTranscriptView();
    }

    if (payload?.assistantText !== undefined && this.activePipWindow && !this.activePipWindow.closed) {
      const assistantEl = this.activePipWindow.document.getElementById(
        'assistant-message-bubble'
      );
      if (assistantEl) {
        assistantEl.textContent = payload.assistantText;
      }
    }

    if (payload?.statusText && this.activePipWindow && !this.activePipWindow.closed) {
      const statusTextEl = this.activePipWindow.document.getElementById(
        'status-text'
      );
      if (statusTextEl) {
        statusTextEl.textContent = payload.statusText;
      }
    }

    this.pulse(SignalType.UPDATED, {
      lines: [...this.pipLines],
      activeText: this.pipCurrentInterim.trim(),
    });
  }

  private handleClose(): void {
    this.pipPreview = '';
    this.pipCurrentInterim = '';
    if (this.activePipWindow && !this.activePipWindow.closed) {
      this.activePipWindow.close();
      this.activePipWindow = null;
    }
    this.updateDisposition({ isOpen: false });
    this.pulse(SignalType.CLOSED, {
      reason: 'manual-close',
    });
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
      }
      .status-dot {
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: #2e7d32;
        animation: pulse 1.5s infinite ease-in-out;
      }
      @keyframes pulse {
        0%, 100% { opacity: 1; transform: scale(1); }
        50% { opacity: 0.4; transform: scale(1.2); }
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
        padding: 10px 14px;
        border-radius: 16px;
        border-bottom-right-radius: 4px;
        box-shadow: 0 2px 10px rgba(20, 33, 61, 0.12);
        width: 100%;
        min-height: 48px;
        display: flex;
        flex-direction: column;
        justify-content: center;
        gap: 4px;
      }
      .transcript-line {
        font-size: 13px;
        line-height: 1.4;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .transcript-line.past {
        opacity: 0.65;
      }
      .transcript-line.active {
        color: #ffffff;
        font-weight: 500;
        scrollbar-width: none;
      }
      .transcript-line.active::-webkit-scrollbar {
        display: none;
      }
      .transcript-preview {
        opacity: 0.85;
        font-style: italic;
        color: #fca311;
      }
      .transcript-line.empty {
        color: rgba(255, 255, 255, 0.45);
        font-style: italic;
        font-size: 12px;
      }
    `;
    doc.head.appendChild(styleEl);

    doc.body.innerHTML = `
      <header>
        <div class="brand">
          <img src="${NHIKO_LOGO_DATA_URI}" alt="Nhiko" />
          <span class="brand-name">${title}</span>
        </div>
        <div class="status-pill">
          <span class="status-dot"></span>
          <span id="status-text">Escuchando...</span>
        </div>
      </header>
      <div class="dialog-container">
        <div class="bubble-assistant" id="assistant-message-bubble">
          ${greeting}
        </div>
        <div class="user-container">
          <span class="user-label">Tú</span>
          <div class="bubble-user" id="user-transcript-bubble">
            <div class="transcript-line empty">Esperando voz...</div>
          </div>
        </div>
      </div>
    `;

    this.renderTranscriptView();
  }

  private renderTranscriptView(): void {
    if (!this.activePipWindow || this.activePipWindow.closed) return;
    const bubble = this.activePipWindow.document.getElementById(
      'user-transcript-bubble'
    );
    if (!bubble) return;

    const activeText = this.pipCurrentInterim.trim();
    const previewText = this.pipPreview.trim();

    if (activeText.length > 0 || previewText.length > 0) {
      const pastLine =
        this.pipLines.length > 0
          ? this.pipLines[this.pipLines.length - 1]
          : null;

      let html = '';
      if (pastLine) {
        html += `<div class="transcript-line past">${this.escapeHtml(pastLine)}</div>`;
      }

      let activeContent = '';
      if (activeText.length > 0) {
        activeContent += this.escapeHtml(activeText);
      }
      if (previewText.length > 0) {
        if (activeContent.length > 0) {
          activeContent += ' ';
        }
        activeContent += `<span class="transcript-preview">${this.escapeHtml(previewText)}</span>`;
      }

      html += `<div class="transcript-line active">${activeContent}</div>`;
      bubble.innerHTML = html;

      const activeEl = bubble.querySelector('.transcript-line.active') as HTMLElement | null;
      if (activeEl) {
        activeEl.scrollLeft = activeEl.scrollWidth;
      }
    } else if (this.pipLines.length > 0) {
      const pastLine =
        this.pipLines.length > 1
          ? this.pipLines[this.pipLines.length - 2]
          : null;
      const latestLine = this.pipLines[this.pipLines.length - 1];

      let html = '';
      if (pastLine) {
        html += `<div class="transcript-line past">${this.escapeHtml(pastLine)}</div>`;
      }
      html += `<div class="transcript-line active">${this.escapeHtml(latestLine)}</div>`;
      bubble.innerHTML = html;
    } else {
      bubble.innerHTML = `<div class="transcript-line empty">Esperando voz...</div>`;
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
    if (this.activePipWindow && !this.activePipWindow.closed) {
      this.activePipWindow = null;
    }
  }
}

