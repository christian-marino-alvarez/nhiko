import {
  Capability,
  type Signal,
  type Disposition,
  onDispositionChanged,
} from '@christian-marino-alvarez/uca-core';
import {
  __ID__,
  AIM,
  SignalType,
  DataType,
  SummarizerType,
  SummarizerFormat,
  SummarizerLength,
  DEFAULT_SUMMARIZER_MAX_FALLBACK_CHARS,
  DEFAULT_SUMMARIZER_BODY,
} from '../constants.mjs';
import {
  summarizerSummarizePayloadSchema,
  summarizerSummarizedResultSchema,
  summarizerDestroyPayloadSchema,
  summarizerErrorSchema,
  summarizerBodySchema,
} from '../schema.mjs';
import type {
  SummarizerBody,
  SummarizerSummarizePayload,
  SummarizerSummarizedResult,
  SummarizerError,
} from '../types.mjs';

interface ChromeSummarizerInstance {
  summarize: (input: string, options?: { context?: string }) => Promise<string>;
  destroy?: () => void;
}

const nativeSummarizers = new WeakMap<OffscreenSummarizer, ChromeSummarizerInstance>();

/**
 * Capability OffscreenSummarizer (`@nhiko/capability-summarizer/engine/offscreen`).
 * Encapsula la API nativa de Chrome Built-in AI (`globalThis.Summarizer` / `self.ai.summarizer`)
 * con fallback extractivo limpio para condensar el historial de sesión antes de rotar contexto.
 */
export class OffscreenSummarizer extends Capability<SummarizerBody> {
  static readonly __ID__ = __ID__;
  static readonly AIM = AIM;

  static override disposition: Disposition<SummarizerBody> = {
    aim: {
      body: { ...DEFAULT_SUMMARIZER_BODY },
      description: AIM,
    },
    reactTo: [SignalType.SUMMARIZE, SignalType.DESTROY],
    inputs: [
      {
        signal: SignalType.SUMMARIZE,
        type: DataType.SUMMARIZE_PAYLOAD,
        schema: summarizerSummarizePayloadSchema,
        description: 'Resumir texto de conversación para preservar contexto entre sesiones',
        handler: OffscreenSummarizer.prototype.handleSummarize,
      },
      {
        signal: SignalType.DESTROY,
        type: DataType.DESTROY_PAYLOAD,
        schema: summarizerDestroyPayloadSchema,
        description: 'Liberar instancia activa de Summarizer API',
        handler: OffscreenSummarizer.prototype.handleDestroy,
      },
    ],
    outputs: [
      {
        signal: SignalType.SUMMARIZED,
        type: DataType.SUMMARIZED_RESULT,
        schema: summarizerSummarizedResultSchema,
        description: 'Resumen generado listo para inyectar en la siguiente sesión',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_RESULT,
        schema: summarizerErrorSchema,
        description: 'Error al resumir texto de sesión',
      },
    ],
  };

  @onDispositionChanged<number>('summarizedEventId')
  private onSummarizedEventIdChanged(_eventId: number): void {
    const result = this.body?.lastSummarized;
    if (result) {
      this.pulse(SignalType.SUMMARIZED, result);
    }
  }

  @onDispositionChanged<number>('errorEventId')
  private onErrorEventIdChanged(_eventId: number): void {
    const error = this.body?.lastError;
    if (error) {
      this.pulse(SignalType.ERROR, error);
    }
  }

  public override denervate(): void {
    this.destroyNativeInstance();
    super.denervate();
  }

  public handleDestroy(_signal: Signal): void {
    this.destroyNativeInstance();
  }

  public async handleSummarize(signal: Signal): Promise<void> {
    const parsed = summarizerSummarizePayloadSchema.safeParse(signal?.value);
    if (parsed.success) {
      const result = await this.executeSummarization(parsed.data);
      this.commitSummarizedResult(result);
    } else {
      const rawReqId =
        signal?.value && typeof signal.value === 'object' && 'requestId' in signal.value
          ? String((signal.value as { requestId?: unknown }).requestId ?? '')
          : undefined;
      this.commitSummarizeError(parsed.error.message, rawReqId || undefined);
    }
  }

  private async executeSummarization(
    payload: SummarizerSummarizePayload,
  ): Promise<SummarizerSummarizedResult> {
    const options = this.normalizeSummarizeOptions(payload);
    const nativeSummary = await this.runNativeSummarizer(options);
    const usedFallback = !nativeSummary;
    const summaryText =
      nativeSummary || this.buildExtractiveFallback(options.rawText, options.requestId);

    return this.buildSummarizedResult(
      summaryText,
      options.rawText.length,
      usedFallback,
      options.requestId,
    );
  }

  private normalizeSummarizeOptions(payload: SummarizerSummarizePayload) {
    return {
      rawText: payload.text.trim(),
      type: payload.type ?? SummarizerType.TLDR,
      format: payload.format ?? SummarizerFormat.PLAIN_TEXT,
      length: payload.length ?? SummarizerLength.SHORT,
      language: (payload.language ?? 'es').split('-')[0].toLowerCase(),
      context: payload.context,
      requestId: payload.requestId,
    };
  }

  private async runNativeSummarizer(options: {
    rawText: string;
    type: string;
    format: string;
    length: string;
    language: string;
    context?: string;
  }): Promise<string> {
    let summaryText = '';
    try {
      const summarizer = await this.getOrCreateNativeSummarizer({
        type: options.type,
        format: options.format,
        length: options.length,
        language: options.language,
        sharedContext: options.context,
      });

      if (summarizer) {
        const result = await summarizer.summarize(options.rawText, {
          ...(options.context ? { context: options.context } : {}),
        });
        summaryText = String(result ?? '').trim();
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.warn('[OffscreenSummarizer] ⚠️ Error en Summarizer API, usando fallback extractivo:', message);
    }
    return summaryText;
  }

  private buildSummarizedResult(
    summaryText: string,
    sourceLength: number,
    usedFallback: boolean,
    requestId?: string,
  ): SummarizerSummarizedResult {
    return {
      summary: summaryText,
      requestId,
      sourceLength,
      summaryLength: summaryText.length,
      usedFallback,
    };
  }

  private commitSummarizedResult(result: SummarizerSummarizedResult): void {
    this.updateDisposition({
      lastSummarized: result,
      summarizedEventId: (this.body?.summarizedEventId ?? 0) + 1,
    });
  }

  private commitSummarizeError(message: string, requestId?: string): void {
    this.updateDisposition({
      lastError: {
        operation: 'summarize',
        message,
        ...(requestId ? { requestId } : {}),
      },
      errorEventId: (this.body?.errorEventId ?? 0) + 1,
    });
  }

  private async getOrCreateNativeSummarizer(options: {
    type: string;
    format: string;
    length: string;
    language: string;
    sharedContext?: string;
  }): Promise<ChromeSummarizerInstance | null> {
    const existing = nativeSummarizers.get(this);
    let instance: ChromeSummarizerInstance | null = existing ?? null;

    if (!existing) {
      const globalAny = globalThis as any;
      const modernApi = globalAny.Summarizer;
      const legacyApi = globalAny.ai?.summarizer ?? globalAny.self?.ai?.summarizer;

      if (modernApi && typeof modernApi.create === 'function') {
        let availability = 'available';
        if (typeof modernApi.availability === 'function') {
          availability = await modernApi.availability({
            type: options.type,
            format: options.format,
            length: options.length,
            expectedInputLanguages: [options.language, 'en'],
            outputLanguage: options.language,
          });
        }
        if (availability === 'available' || availability === 'readily') {
          instance = await modernApi.create({
            type: options.type,
            format: options.format,
            length: options.length,
            expectedInputLanguages: [options.language, 'en'],
            outputLanguage: options.language,
            ...(options.sharedContext ? { sharedContext: options.sharedContext } : {}),
          });
        }
      } else if (legacyApi && typeof legacyApi.create === 'function') {
        let available = 'readily';
        if (typeof legacyApi.capabilities === 'function') {
          const caps = await legacyApi.capabilities();
          available = caps?.available ?? 'no';
        }
        if (available === 'readily' || available === 'available') {
          instance = await legacyApi.create({
            type: options.type,
            format: options.format,
            length: options.length,
            ...(options.sharedContext ? { sharedContext: options.sharedContext } : {}),
          });
        }
      }

      if (instance) {
        nativeSummarizers.set(this, instance);
      }
    }
    return instance;
  }

  private buildExtractiveFallback(text: string, requestId?: string): string {
    const compact = text.replace(/\s+/g, ' ').trim();
    const keepLeading = Boolean(requestId?.startsWith('dom-'));
    const result =
      compact.length <= DEFAULT_SUMMARIZER_MAX_FALLBACK_CHARS
        ? compact
        : keepLeading
          ? `${compact.slice(0, DEFAULT_SUMMARIZER_MAX_FALLBACK_CHARS).trimEnd()}`
          : `${compact.slice(compact.length - DEFAULT_SUMMARIZER_MAX_FALLBACK_CHARS).trimStart()}`;
    return result;
  }

  private destroyNativeInstance(): void {
    const instance = nativeSummarizers.get(this);
    if (instance) {
      try {
        instance.destroy?.();
      } catch {
        // Ignorar errores al liberar instancia nativa
      }
      nativeSummarizers.delete(this);
    }
  }
}

export { OffscreenSummarizer as Summarizer };
export default OffscreenSummarizer;
