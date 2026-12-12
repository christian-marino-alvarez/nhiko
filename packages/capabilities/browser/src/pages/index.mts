import {
  onDispositionPresent,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import { Browser } from '../base.mts';
import { DataType, SignalType } from '../constants.mts';
import {
  copyTextPayloadSchema,
  downloadFilePayloadSchema,
  fileDownloadedPayloadSchema,
  hashChangedPayloadSchema,
  readHashPayloadSchema,
  replaceHashPayloadSchema,
  textCopiedPayloadSchema,
} from '../schema.mts';
import type {
  Body,
  CopyTextPayload,
  DownloadFilePayload,
  FileDownloadedPayload,
  HashChangedPayload,
  TextCopiedPayload,
} from '../types.mts';

interface PagesBrowserRuntime {
  listening: boolean;
  lastTimestamp: number;
  onHashChange: () => void;
}

const PAGES_BROWSER_RUNTIME = new WeakMap<PagesBrowser, PagesBrowserRuntime>();

function nextMonotonicTimestamp(rt: PagesBrowserRuntime): number {
  const now = Date.now();
  const next = now > rt.lastTimestamp ? now : rt.lastTimestamp + 1;
  rt.lastTimestamp = next;
  return next;
}

export class PagesBrowser extends Browser {
  static override readonly __ID__: string = 'pages-browser';
  static override readonly AIM: string =
    'Detectar entorno del navegador y ejecutar utilidades DOM de página (hash, portapapeles, descarga)';

  static override disposition: Disposition<Body> = {
    aim: {
      description: PagesBrowser.AIM,
      body: {},
    },
    reactTo: [
      ...(Browser.disposition.reactTo ?? []),
      SignalType.READ_HASH,
      SignalType.REPLACE_HASH,
      SignalType.COPY_TEXT,
      SignalType.DOWNLOAD_FILE,
    ],
    inputs: [
      ...(Browser.disposition.inputs ?? []),
      {
        signal: SignalType.READ_HASH,
        type: DataType.READ_HASH_PAYLOAD,
        schema: readHashPayloadSchema,
        description: 'Leer el hash actual de window.location y emitir browser.hash-changed',
        handler: PagesBrowser.prototype.handleReadHash,
      },
      {
        signal: SignalType.REPLACE_HASH,
        type: DataType.REPLACE_HASH_PAYLOAD,
        schema: replaceHashPayloadSchema,
        description: 'Reemplazar window.location.hash mediante history.replaceState sin recargar',
        handler: PagesBrowser.prototype.handleReplaceHash,
      },
      {
        signal: SignalType.COPY_TEXT,
        type: DataType.COPY_TEXT_PAYLOAD,
        schema: copyTextPayloadSchema,
        description: 'Copiar texto al portapapeles de la página',
        handler: PagesBrowser.prototype.handleCopyText,
      },
      {
        signal: SignalType.DOWNLOAD_FILE,
        type: DataType.DOWNLOAD_FILE_PAYLOAD,
        schema: downloadFilePayloadSchema,
        description: 'Descargar un archivo generado desde memoria en el navegador',
        handler: PagesBrowser.prototype.handleDownloadFile,
      },
    ],
    outputs: [
      ...(Browser.disposition.outputs ?? []),
      {
        signal: SignalType.HASH_CHANGED,
        type: DataType.HASH_CHANGED_PAYLOAD,
        schema: hashChangedPayloadSchema,
        description: 'Hash de ubicación leído o actualizado por evento hashchange',
      },
      {
        signal: SignalType.TEXT_COPIED,
        type: DataType.TEXT_COPIED_PAYLOAD,
        schema: textCopiedPayloadSchema,
        description: 'Resultado de la copia de texto al portapapeles',
      },
      {
        signal: SignalType.FILE_DOWNLOADED,
        type: DataType.FILE_DOWNLOADED_PAYLOAD,
        schema: fileDownloadedPayloadSchema,
        description: 'Resultado de la descarga de archivo en la página',
      },
    ],
  };

  public constructor(id: string = PagesBrowser.__ID__) {
    super(id);
  }

  protected override onInnervated(): void {
    super.onInnervated();
    this.attachHashListener();
  }

  protected override onDenervated(): void {
    this.detachHashListener();
  }

  public override denervate(): void {
    this.detachHashListener();
    super.denervate();
  }

  private handleReadHash(signal: Signal): void {
    const parsed = readHashPayloadSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      this.publishCurrentHash();
    }
  }

  private handleReplaceHash(signal: Signal): void {
    const parsed = replaceHashPayloadSchema.safeParse(signal?.value);
    if (parsed.success) {
      this.replaceWindowHash(parsed.data.hash);
    }
  }

  private handleCopyText(signal: Signal): void {
    const parsed = copyTextPayloadSchema.safeParse(signal?.value);
    if (parsed.success) {
      void this.executeCopyText(parsed.data);
    }
  }

  private handleDownloadFile(signal: Signal): void {
    const parsed = downloadFilePayloadSchema.safeParse(signal?.value);
    if (parsed.success) {
      const downloaded = this.performDomDownload(parsed.data);
      const result = this.buildFileDownloadedPayload(parsed.data, downloaded);
      const patch = this.buildPendingFileDownloadedPatch(result);
      this.updateDisposition(patch);
    }
  }

  private getPagesRuntime(): PagesBrowserRuntime {
    let rt = PAGES_BROWSER_RUNTIME.get(this);
    if (!rt) {
      rt = {
        listening: false,
        lastTimestamp: 0,
        onHashChange: (): void => {
          this.publishCurrentHash();
        },
      };
      PAGES_BROWSER_RUNTIME.set(this, rt);
    }
    return rt;
  }

  private attachHashListener(): void {
    const rt = this.getPagesRuntime();
    if (!rt.listening && typeof window !== 'undefined') {
      window.addEventListener('hashchange', rt.onHashChange);
      rt.listening = true;
    }
  }

  private detachHashListener(): void {
    const rt = PAGES_BROWSER_RUNTIME.get(this);
    if (rt?.listening && typeof window !== 'undefined') {
      window.removeEventListener('hashchange', rt.onHashChange);
      rt.listening = false;
    }
  }

  private buildClearedPagesPendingSlotsPatch(): Pick<
    Body,
    'pendingHashChanged' | 'pendingTextCopied' | 'pendingFileDownloaded'
  > {
    return {
      pendingHashChanged: null,
      pendingTextCopied: null,
      pendingFileDownloaded: null,
    };
  }

  private buildPendingHashChangedPatch(payload: HashChangedPayload): Partial<Body> {
    const cleared = this.buildClearedPagesPendingSlotsPatch();
    return {
      ...cleared,
      pendingHashChanged: payload,
    };
  }

  private buildPendingTextCopiedPatch(payload: TextCopiedPayload): Partial<Body> {
    const cleared = this.buildClearedPagesPendingSlotsPatch();
    return {
      ...cleared,
      pendingTextCopied: payload,
    };
  }

  private buildPendingFileDownloadedPatch(payload: FileDownloadedPayload): Partial<Body> {
    const cleared = this.buildClearedPagesPendingSlotsPatch();
    return {
      ...cleared,
      pendingFileDownloaded: payload,
    };
  }

  private buildTextCopiedPayload(payload: CopyTextPayload, copied: boolean): TextCopiedPayload {
    const rt = this.getPagesRuntime();
    const timestamp = nextMonotonicTimestamp(rt);
    const result: TextCopiedPayload = {
      copied,
      timestamp,
    };
    if (payload.requestId) {
      result.requestId = payload.requestId;
    }
    return result;
  }

  private buildFileDownloadedPayload(
    payload: DownloadFilePayload,
    downloaded: boolean,
  ): FileDownloadedPayload {
    const rt = this.getPagesRuntime();
    const timestamp = nextMonotonicTimestamp(rt);
    const result: FileDownloadedPayload = {
      downloaded,
      filename: payload.filename,
      timestamp,
    };
    if (payload.requestId) {
      result.requestId = payload.requestId;
    }
    return result;
  }

  private readWindowHash(): string {
    let hash = '';
    if (typeof window !== 'undefined' && typeof window.location?.hash === 'string') {
      hash = window.location.hash;
    }
    return hash;
  }

  private publishCurrentHash(): void {
    const hash = this.readWindowHash();
    const rt = this.getPagesRuntime();
    const timestamp = nextMonotonicTimestamp(rt);
    const payload: HashChangedPayload = {
      hash,
      timestamp,
    };
    const patch = this.buildPendingHashChangedPatch(payload);
    this.updateDisposition(patch);
  }

  private normalizeHash(rawHash: string): string {
    let normalized = '';
    if (rawHash.length > 0) {
      normalized = rawHash.startsWith('#') ? rawHash : `#${rawHash}`;
    }
    return normalized;
  }

  private applyHistoryHash(nextHash: string): void {
    if (window.location.hash !== nextHash) {
      const nextUrl =
        nextHash.length > 0 ? nextHash : `${window.location.pathname}${window.location.search}`;
      window.history.replaceState(null, '', nextUrl);
    }
  }

  private replaceWindowHash(rawHash: string): void {
    if (typeof window !== 'undefined' && typeof window.history?.replaceState === 'function') {
      const nextHash = this.normalizeHash(rawHash);
      this.applyHistoryHash(nextHash);
    }
  }

  private async executeCopyText(payload: CopyTextPayload): Promise<void> {
    const copied = await this.writeClipboardText(payload.text);
    const result = this.buildTextCopiedPayload(payload, copied);
    const patch = this.buildPendingTextCopiedPatch(result);
    this.updateDisposition(patch);
  }

  private async writeClipboardText(text: string): Promise<boolean> {
    let copied = false;
    if (typeof navigator !== 'undefined' && typeof navigator.clipboard?.writeText === 'function') {
      copied = await this.performClipboardWrite(text);
    }
    return copied;
  }

  private async performClipboardWrite(text: string): Promise<boolean> {
    let copied = false;
    try {
      await navigator.clipboard.writeText(text);
      copied = true;
    } catch {
      copied = false;
    }
    return copied;
  }

  private performDomDownload(payload: DownloadFilePayload): boolean {
    let downloaded = false;
    if (typeof document !== 'undefined' && typeof URL !== 'undefined' && typeof Blob !== 'undefined') {
      downloaded = this.executeBlobAnchorDownload(payload);
    }
    return downloaded;
  }

  private executeBlobAnchorDownload(payload: DownloadFilePayload): boolean {
    let downloaded = false;
    let objectUrl: string | undefined;
    try {
      const mimeType = payload.mimeType ?? 'application/octet-stream';
      const blob = new Blob([payload.content], { type: mimeType });
      objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = payload.filename;
      anchor.style.display = 'none';
      document.body?.appendChild(anchor);
      anchor.click();
      anchor.remove();
      downloaded = true;
    } catch {
      downloaded = false;
    } finally {
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    }
    return downloaded;
  }

  @onDispositionPresent<HashChangedPayload>('pendingHashChanged')
  private onPendingHashChanged(payload: HashChangedPayload): void {
    this.pulse(SignalType.HASH_CHANGED, payload);
  }

  @onDispositionPresent<TextCopiedPayload>('pendingTextCopied')
  private onPendingTextCopied(payload: TextCopiedPayload): void {
    this.pulse(SignalType.TEXT_COPIED, payload);
  }

  @onDispositionPresent<FileDownloadedPayload>('pendingFileDownloaded')
  private onPendingFileDownloaded(payload: FileDownloadedPayload): void {
    this.pulse(SignalType.FILE_DOWNLOADED, payload);
  }
}

export { Browser } from '../base.mts';
export { SignalType, DataType } from '../constants.mts';
export {
  bodySchema,
  browserContextSchema,
  browserSuitabilityResultSchema,
  browserSuitabilityTierSchema,
  checkSuitabilityPayloadSchema,
  connectivityPayloadSchema,
  copyTextPayloadSchema,
  detectPayloadSchema,
  downloadFilePayloadSchema,
  fileDownloadedPayloadSchema,
  hashChangedPayloadSchema,
  readHashPayloadSchema,
  replaceHashPayloadSchema,
  textCopiedPayloadSchema,
  userAgentInfoSchema,
} from '../schema.mts';
export type {
  Body,
  BrowserContext,
  BrowserSuitabilityResult,
  BrowserSuitabilityTier,
  CheckSuitabilityPayload,
  ConnectivityPayload,
  CopyTextPayload,
  DetectPayload,
  DownloadFilePayload,
  FileDownloadedPayload,
  HashChangedPayload,
  ReadHashPayload,
  ReplaceHashPayload,
  TextCopiedPayload,
  UserAgentInfo,
} from '../types.mts';
