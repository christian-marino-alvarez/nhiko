import {
  Capability,
  onDispositionPresent,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import {
  BROWSER_MIN_CHROME_VERSION,
  BROWSER_MIN_CPU_CORES,
  BROWSER_MIN_RAM_GB,
  BROWSER_MIN_STORAGE_MB,
  BROWSER_NANO_CHROME_VERSION,
  BROWSER_NANO_STORAGE_MB,
  BROWSER_RECOMMENDED_CHROME_VERSION,
  BROWSER_RECOMMENDED_RAM_GB,
  BROWSER_RECOMMENDED_STORAGE_MB,
  BROWSER_WASM_SIMD_PROBE_BYTES,
} from './constants.mjs';
import {
  bodySchema,
  browserContextSchema,
  browserSuitabilityResultSchema,
  browserSuitabilityTierSchema,
  checkSuitabilityPayloadSchema,
  detectPayloadSchema,
  type Body,
  type BrowserContext,
  type BrowserSuitabilityResult,
  type BrowserSuitabilityTier,
  type CheckSuitabilityPayload,
} from './schema.mts';
import { DataType, SignalType } from './types.mts';

/** Solo documentos con DOM: Service Worker, Offscreen o extensión Pages. */
export class Browser extends Capability<Body> {
  static readonly __ID__: string = 'browser';
  static readonly AIM: string =
    'Detectar el entorno de ejecución, conectividad y sonda real de requisitos mínimos y hardware del navegador';
  static override disposition: Disposition<Body> = {
    aim: { description: Browser.AIM, body: {} },
    reactTo: [SignalType.DETECT, SignalType.CHECK_SUITABILITY],
    inputs: [
      {
        signal: SignalType.DETECT,
        type: DataType.DETECT_PAYLOAD,
        schema: detectPayloadSchema,
        description: 'Solicitar snapshot del navegador',
        handler: Browser.prototype.handleDetect,
      },
      {
        signal: SignalType.CHECK_SUITABILITY,
        type: DataType.CHECK_SUITABILITY_PAYLOAD,
        schema: checkSuitabilityPayloadSchema,
        description:
          'Ejecutar sonda real de APIs obligatorias, memoria, almacenamiento, WebGPU, SIMD y Gemini Nano',
        handler: Browser.prototype.handleCheckSuitability,
      },
    ],
    outputs: [
      {
        signal: SignalType.DETECTED,
        type: DataType.CONTEXT,
        schema: browserContextSchema,
        description: 'Snapshot del navegador',
      },
      {
        signal: SignalType.SUITABILITY,
        type: DataType.SUITABILITY_RESULT,
        schema: browserSuitabilityResultSchema,
        description:
          'Resultado estructurado de idoneidad con tier operativo, bloqueos reales y degradaciones',
      },
    ],
  };

  constructor(id: string = Browser.__ID__) {
    super(id);
  }

  protected attachNetworkListeners(): void {}

  private handleDetect(_signal: Signal): void {
    if (typeof window !== 'undefined' && typeof navigator !== 'undefined') {
      const detected = Browser.detect();
      this.pulse(SignalType.DETECTED, detected);
    }
  }

  private handleCheckSuitability(signal: Signal): void {
    const parsed = checkSuitabilityPayloadSchema.safeParse(signal?.value);
    const options: CheckSuitabilityPayload = parsed.success ? parsed.data : undefined;
    void this.runSuitabilityProbe(options);
  }

  private async runSuitabilityProbe(options?: CheckSuitabilityPayload): Promise<void> {
    const includeDocumentPip = options?.includeDocumentPip ?? true;
    const chromeMajor = this.probeChromeMajorVersion();
    const online = typeof navigator === 'undefined' || navigator.onLine !== false;
    const ramGb = this.probeDeviceMemoryGb();
    const cpuCores =
      typeof navigator !== 'undefined' && 'hardwareConcurrency' in navigator
        ? Number(navigator.hardwareConcurrency) || 0
        : 0;
    const freeStorageMb = await this.probeFreeStorageMb();
    const hasWebGpu = await this.probeWebGpuSupport();
    const hasWasmSimd = this.probeWasmSimdSupport();
    const hasAudioWorklet = typeof AudioWorkletNode !== 'undefined';
    const hasMediaDevices =
      typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);
    const hasSpeechRecognition = this.probeSpeechRecognitionSupport();
    const hasDocumentPip =
      typeof globalThis !== 'undefined' && 'documentPictureInPicture' in globalThis;
    const hasIndexedDb = typeof indexedDB !== 'undefined';
    const hasCacheApi = typeof caches !== 'undefined';
    const promptApiStatus = await this.probePromptApiStatus();

    const missingRequired = this.collectMissingRequired({
      includeDocumentPip,
      chromeMajor,
      online,
      ramGb,
      cpuCores,
      freeStorageMb,
      hasAudioWorklet,
      hasMediaDevices,
      hasSpeechRecognition,
      hasDocumentPip,
      hasIndexedDb,
      hasCacheApi,
      promptApiStatus,
    });
    const degradedFeatures = this.collectDegradedFeatures({
      hasWasmSimd,
      hasWebGpu,
      freeStorageMb,
      promptApiStatus,
    });
    const tier = this.resolveSuitabilityTier({
      missingCount: missingRequired.length,
      chromeMajor,
      ramGb,
      freeStorageMb,
      hasWebGpu,
      hasWasmSimd,
      promptApiStatus,
    });

    this.updateDisposition({
      lastSuitability: {
        compatible: missingRequired.length === 0,
        tier,
        missingRequired,
        degradedFeatures,
        chromeMajor,
        online,
        ramGb,
        cpuCores,
        freeStorageMb,
        hasWebGpu,
        hasWasmSimd,
        hasAudioWorklet,
        hasMediaDevices,
        hasSpeechRecognition,
        hasDocumentPip,
        hasIndexedDb,
        hasCacheApi,
        promptApiStatus,
        ...(options?.requestId ? { requestId: options.requestId } : {}),
        timestamp: Date.now(),
      },
    });
  }

  private probeChromeMajorVersion(): number {
    let major = 0;
    if (typeof navigator !== 'undefined') {
      const match = navigator.userAgent.match(/(?:Chrome|Edg)\/(\d+)/);
      major = match?.[1] ? Number.parseInt(match[1], 10) || 0 : 0;
    }
    return major;
  }

  private probeDeviceMemoryGb(): number {
    let ramGb = 0;
    if (typeof navigator !== 'undefined' && 'deviceMemory' in navigator) {
      ramGb = Number((navigator as { deviceMemory?: number }).deviceMemory) || 0;
    }
    return ramGb;
  }

  private probeSpeechRecognitionSupport(): boolean {
    const scope = globalThis as {
      SpeechRecognition?: unknown;
      webkitSpeechRecognition?: unknown;
    };
    return Boolean(scope.SpeechRecognition || scope.webkitSpeechRecognition);
  }

  private probeWasmSimdSupport(): boolean {
    let supported = false;
    try {
      if (typeof WebAssembly === 'object' && typeof WebAssembly.validate === 'function') {
        const probeBytes = new Uint8Array(BROWSER_WASM_SIMD_PROBE_BYTES);
        supported = WebAssembly.validate(probeBytes);
      }
    } catch {
      supported = false;
    }
    return supported;
  }

  private async probeFreeStorageMb(): Promise<number> {
    let freeMb = 0;
    try {
      if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
        const est = await navigator.storage.estimate();
        const quota = typeof est.quota === 'number' ? est.quota : 0;
        const usage = typeof est.usage === 'number' ? est.usage : 0;
        const availableBytes = Math.max(0, quota - usage);
        freeMb = Math.floor(availableBytes / (1024 * 1024));
      }
    } catch {
      freeMb = 0;
    }
    return freeMb;
  }

  private async probeWebGpuSupport(): Promise<boolean> {
    let available = false;
    try {
      const navGpu =
        typeof navigator !== 'undefined'
          ? (navigator as { gpu?: { requestAdapter?: () => Promise<unknown | null> } }).gpu
          : undefined;
      if (navGpu?.requestAdapter) {
        const adapter = await navGpu.requestAdapter();
        available = Boolean(adapter);
      }
    } catch {
      available = false;
    }
    return available;
  }

  private resolveSupportedPromptApiLanguage(): string {
    const raw = typeof navigator !== 'undefined' ? navigator.language : 'es';
    const primary = raw.split('-')[0].toLowerCase();
    const supported = ['de', 'en', 'es', 'fr', 'ja'];
    return supported.includes(primary) ? primary : 'es';
  }

  private async queryLanguageModelAvailability(
    lm: { availability: (options?: Record<string, unknown>) => Promise<string> },
    lang: string,
  ): Promise<string> {
    let status = 'unavailable';
    try {
      status = await lm.availability({
        expectedOutputs: [{ type: 'text', languages: [lang] }],
      });
    } catch {
      status = await lm.availability();
    }
    return status;
  }

  private async probePromptApiStatus(): Promise<'readily' | 'after-download' | 'no'> {
    let result: 'readily' | 'after-download' | 'no' = 'no';
    try {
      const lm = (
        globalThis as {
          LanguageModel?: {
            availability?: (options?: Record<string, unknown>) => Promise<string>;
          };
        }
      ).LanguageModel;
      if (lm?.availability) {
        const lang = this.resolveSupportedPromptApiLanguage();
        const status = await this.queryLanguageModelAvailability(
          { availability: lm.availability.bind(lm) },
          lang,
        );
        result =
          status === 'available' || status === 'readily'
            ? 'readily'
            : status === 'downloadable' || status === 'downloading' || status === 'after-download'
              ? 'after-download'
              : 'no';
      }
    } catch {
      result = 'no';
    }
    return result;
  }

  private collectMissingRequired(probe: {
    includeDocumentPip: boolean;
    chromeMajor: number;
    online: boolean;
    ramGb: number;
    cpuCores: number;
    freeStorageMb: number;
    hasAudioWorklet: boolean;
    hasMediaDevices: boolean;
    hasSpeechRecognition: boolean;
    hasDocumentPip: boolean;
    hasIndexedDb: boolean;
    hasCacheApi: boolean;
    promptApiStatus: 'readily' | 'after-download' | 'no';
  }): string[] {
    const missing: string[] = [];
    if (probe.chromeMajor > 0 && probe.chromeMajor < BROWSER_MIN_CHROME_VERSION) {
      missing.push('old_chrome');
    }
    if (!probe.hasMediaDevices) {
      missing.push('no_media_devices');
    }
    if (!probe.hasAudioWorklet) {
      missing.push('no_audio_worklet');
    }
    if (!probe.hasSpeechRecognition) {
      missing.push('no_speech_recognition');
    }
    if (probe.includeDocumentPip && !probe.hasDocumentPip) {
      missing.push('no_document_pip');
    }
    if (!probe.hasIndexedDb) {
      missing.push('no_indexeddb');
    }
    if (!probe.hasCacheApi) {
      missing.push('no_cache_api');
    }
    if (probe.ramGb > 0 && probe.ramGb < BROWSER_MIN_RAM_GB) {
      missing.push('low_ram');
    }
    if (probe.cpuCores > 0 && probe.cpuCores < BROWSER_MIN_CPU_CORES) {
      missing.push('low_cpu_cores');
    }
    if (probe.freeStorageMb > 0 && probe.freeStorageMb < BROWSER_MIN_STORAGE_MB) {
      missing.push('low_storage');
    }
    if (!probe.online && probe.promptApiStatus === 'no') {
      missing.push('offline_without_nano');
    }
    return missing;
  }

  private collectDegradedFeatures(probe: {
    hasWasmSimd: boolean;
    hasWebGpu: boolean;
    freeStorageMb: number;
    promptApiStatus: 'readily' | 'after-download' | 'no';
  }): string[] {
    const degraded: string[] = [];
    if (!probe.hasWasmSimd) {
      degraded.push('piper_to_web_speech');
    }
    if (!probe.hasWebGpu && !probe.hasWasmSimd) {
      degraded.push('embeddings_to_lexical');
    }
    if (probe.promptApiStatus === 'no') {
      degraded.push('nano_unavailable');
    }
    if (probe.freeStorageMb > 0 && probe.freeStorageMb < BROWSER_NANO_STORAGE_MB) {
      degraded.push('low_storage_for_nano');
    }
    return degraded;
  }

  private resolveSuitabilityTier(probe: {
    missingCount: number;
    chromeMajor: number;
    ramGb: number;
    freeStorageMb: number;
    hasWebGpu: boolean;
    hasWasmSimd: boolean;
    promptApiStatus: 'readily' | 'after-download' | 'no';
  }): BrowserSuitabilityTier {
    const hasHybridNano =
      probe.promptApiStatus !== 'no' &&
      (probe.chromeMajor === 0 || probe.chromeMajor >= BROWSER_NANO_CHROME_VERSION) &&
      (probe.freeStorageMb === 0 || probe.freeStorageMb >= BROWSER_NANO_STORAGE_MB);
    const hasRecommended =
      probe.hasWasmSimd &&
      (probe.chromeMajor === 0 || probe.chromeMajor >= BROWSER_RECOMMENDED_CHROME_VERSION) &&
      (probe.ramGb >= BROWSER_RECOMMENDED_RAM_GB || probe.hasWebGpu) &&
      (probe.freeStorageMb === 0 || probe.freeStorageMb >= BROWSER_RECOMMENDED_STORAGE_MB);
    const tier: BrowserSuitabilityTier =
      probe.missingCount > 0
        ? 'unsupported'
        : hasHybridNano
          ? 'hybrid_nano'
          : hasRecommended
            ? 'recommended'
            : 'cloud_minimal';
    return tier;
  }

  @onDispositionPresent<BrowserSuitabilityResult>('lastSuitability')
  private onSuitabilityReady(payload: BrowserSuitabilityResult): void {
    this.pulse(SignalType.SUITABILITY, payload);
  }

  private static parseOsMeta(ua: string): { osName: string; osVersion?: string } {
    return ua.includes('Mac OS X')
      ? { osName: 'macOS', osVersion: ua.split('Mac OS X ')[1]?.split(')')[0]?.replace(/_/g, '.') }
      : ua.includes('Windows NT')
        ? { osName: 'Windows', osVersion: ua.split('Windows NT ')[1]?.split(';')[0] }
        : ua.includes('Android')
          ? { osName: 'Android', osVersion: ua.split('Android ')[1]?.split(';')[0] }
          : ua.includes('Linux')
            ? { osName: 'Linux' }
            : { osName: 'Other' };
  }

  static detect(): BrowserContext {
    const visual = window.visualViewport;
    const ua = navigator.userAgent;
    const isEdge = ua.includes('Edg/');
    const isChrome = !isEdge && ua.includes('Chrome/');
    const isSafari = !isEdge && !isChrome && ua.includes('Safari/');
    const isFirefox = !isEdge && !isChrome && !isSafari && ua.includes('Firefox/');
    const browserName = isEdge
      ? 'Edge'
      : isChrome
        ? 'Chrome'
        : isSafari
          ? 'Safari'
          : isFirefox
            ? 'Firefox'
            : 'Other';
    const browserVersion = isEdge
      ? (ua.split('Edg/')[1]?.split(' ')[0] ?? '0')
      : isChrome
        ? (ua.split('Chrome/')[1]?.split(' ')[0] ?? '0')
        : isSafari
          ? (ua.split('Version/')[1]?.split(' ')[0] ?? '0')
          : isFirefox
            ? (ua.split('Firefox/')[1]?.split(' ')[0] ?? '0')
            : '0';
    const majorVersion = browserVersion.split('.')[0] ?? '0';
    const { osName, osVersion } = Browser.parseOsMeta(ua);
    const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
    const deviceType = isMobile ? (/iPad|tablet/i.test(ua) ? 'tablet' : 'mobile') : 'desktop';

    return {
      online: navigator.onLine,
      userAgent: {
        raw: ua,
        browser: { name: browserName, version: browserVersion, major: majorVersion },
        os: { name: osName, version: osVersion },
        device: { type: deviceType as 'desktop' | 'mobile' | 'tablet', mobile: isMobile },
        engine: { name: 'Blink', version: browserVersion },
      },
      navigator: {
        language: navigator.language,
        languages: [...navigator.languages],
        online: navigator.onLine,
        userAgent: navigator.userAgent,
        platform: navigator.platform,
        cookieEnabled: navigator.cookieEnabled,
        hardwareConcurrency: navigator.hardwareConcurrency,
        maxTouchPoints: navigator.maxTouchPoints,
      },
      window: {
        innerWidth: window.innerWidth,
        innerHeight: window.innerHeight,
        outerWidth: window.outerWidth,
        outerHeight: window.outerHeight,
        devicePixelRatio: window.devicePixelRatio,
        scrollX: window.scrollX,
        scrollY: window.scrollY,
      },
      viewport: {
        width: visual?.width ?? window.innerWidth,
        height: visual?.height ?? window.innerHeight,
        scale: visual?.scale ?? 1,
      },
      location: {
        href: location.href,
        origin: location.origin,
        pathname: location.pathname,
        hostname: location.hostname,
      },
    };
  }
}
export {
  bodySchema,
  browserContextSchema,
  browserSuitabilityResultSchema,
  browserSuitabilityTierSchema,
  checkSuitabilityPayloadSchema,
  detectPayloadSchema,
} from './schema.mts';
export type {
  Body,
  BrowserContext,
  BrowserSuitabilityResult,
  BrowserSuitabilityTier,
  CheckSuitabilityPayload,
  UserAgentInfo,
} from './schema.mts';
export { DataType, SignalType } from './types.mts';
