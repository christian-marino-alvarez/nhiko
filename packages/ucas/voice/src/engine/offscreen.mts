import {
  Uca,
  type Cooky,
  type Signal,
  onDispositionChanged,
  onDispositionEqual,
  onDispositionPresent,
} from '@christian-marino-alvarez/uca-core';
import {
  DEFAULT_LANG,
  DEFAULT_PITCH,
  DEFAULT_RATE,
  DEFAULT_VOICE_DRIVER,
  DEFAULT_VOLUME,
  OFFSCREEN_UCA_ID,
  PIPER_VOICE_LABEL,
  SignalType,
  VoiceDriver,
  __OFFSCREEN_REASONS__,
} from '../constants.mts';
import {
  SignalType as WebSpeechSignalType,
  OffscreenWebSpeech,
} from '@nhiko/capability-web-speech/engine/offscreen';
import {
  SignalType as PiperSignalType,
  OffscreenPiper,
} from '@nhiko/capability-piper/engine/offscreen';
import type {
  VoiceBody,
  VoiceErrorPayload,
  VoicePausedPayload,
  VoiceResumedPayload,
  VoiceSetupCompletedPayload,
  VoiceSetupPayload,
  VoiceSpeakPayload,
  VoiceSpeakingPayload,
  VoiceSpokenPayload,
  VoiceStoppedPayload,
  VoiceStreamPayload,
  VoiceSuitabilityPayload,
} from '../types.mts';

/**
 * Orquestador de voz en Offscreen.
 * Driver principal: Piper (WASM, voz propia de Nhiko, sin red).
 * Respaldo: Web Speech con voces locales, activado automáticamente si Piper falla.
 */
export class OffscreenVoiceUca extends Uca<VoiceBody> {
  public static readonly __ID__: string = OFFSCREEN_UCA_ID;
  public static readonly __OFFSCREEN_REASONS__ = __OFFSCREEN_REASONS__;
  public static override purpose: string =
    'Orquestador cognitivo de voz y síntesis que desacopla drivers y canaliza streams para Assistant';

  public static override disposition = {
    aim: {
      description:
        'Gestionar la configuración y síntesis de voz desacoplando drivers: Piper local por defecto y Web Speech como respaldo',
      body: {} as VoiceBody,
    },
    inputs: [
      { signal: SignalType.SETUP, type: SignalType.SETUP, handler: OffscreenVoiceUca.prototype.handleSetup },
      { signal: SignalType.STREAM, type: SignalType.STREAM, handler: OffscreenVoiceUca.prototype.handleStream },
      { signal: SignalType.SPEAK, type: SignalType.SPEAK, handler: OffscreenVoiceUca.prototype.handleSpeak },
      { signal: SignalType.STOP, type: SignalType.STOP, handler: OffscreenVoiceUca.prototype.handleStop },
      { signal: SignalType.PAUSE, type: SignalType.PAUSE, handler: OffscreenVoiceUca.prototype.handlePause },
      { signal: SignalType.RESUME, type: SignalType.RESUME, handler: OffscreenVoiceUca.prototype.handleResume },
      {
        signal: SignalType.CHECK_SUITABILITY,
        type: SignalType.CHECK_SUITABILITY,
        handler: OffscreenVoiceUca.prototype.handleCheckSuitability,
      },
      // Receptores del driver Web Speech
      {
        signal: WebSpeechSignalType.SETUP_COMPLETED,
        type: WebSpeechSignalType.SETUP_COMPLETED,
        handler: OffscreenVoiceUca.prototype.handleDriverSetupCompleted,
      },
      { signal: WebSpeechSignalType.SPOKEN, type: WebSpeechSignalType.SPOKEN, handler: OffscreenVoiceUca.prototype.handleDriverSpoken },
      { signal: WebSpeechSignalType.STOPPED, type: WebSpeechSignalType.STOPPED, handler: OffscreenVoiceUca.prototype.handleDriverStopped },
      { signal: WebSpeechSignalType.PAUSED, type: WebSpeechSignalType.PAUSED, handler: OffscreenVoiceUca.prototype.handleDriverPaused },
      { signal: WebSpeechSignalType.RESUMED, type: WebSpeechSignalType.RESUMED, handler: OffscreenVoiceUca.prototype.handleDriverResumed },
      {
        signal: WebSpeechSignalType.SUITABILITY,
        type: WebSpeechSignalType.SUITABILITY,
        handler: OffscreenVoiceUca.prototype.handleDriverSuitability,
      },
      { signal: WebSpeechSignalType.ERROR, type: WebSpeechSignalType.ERROR, handler: OffscreenVoiceUca.prototype.handleDriverError },
      // Receptores del driver Piper
      { signal: PiperSignalType.READY, type: PiperSignalType.READY, handler: OffscreenVoiceUca.prototype.handlePiperReady },
      { signal: PiperSignalType.SUITABILITY, type: PiperSignalType.SUITABILITY, handler: OffscreenVoiceUca.prototype.handlePiperSuitability },
      { signal: PiperSignalType.SPEAKING, type: PiperSignalType.SPEAKING, handler: OffscreenVoiceUca.prototype.handlePiperSpeaking },
      { signal: PiperSignalType.SPOKEN, type: PiperSignalType.SPOKEN, handler: OffscreenVoiceUca.prototype.handlePiperSpoken },
      { signal: PiperSignalType.STOPPED, type: PiperSignalType.STOPPED, handler: OffscreenVoiceUca.prototype.handleDriverStopped },
      { signal: PiperSignalType.PAUSED, type: PiperSignalType.PAUSED, handler: OffscreenVoiceUca.prototype.handleDriverPaused },
      { signal: PiperSignalType.RESUMED, type: PiperSignalType.RESUMED, handler: OffscreenVoiceUca.prototype.handleDriverResumed },
      { signal: PiperSignalType.ERROR, type: PiperSignalType.ERROR, handler: OffscreenVoiceUca.prototype.handlePiperError },
    ],
    outputs: [
      { signal: SignalType.SETUP_COMPLETED, type: SignalType.SETUP_COMPLETED },
      { signal: SignalType.SUITABILITY, type: SignalType.SUITABILITY },
      { signal: SignalType.SPEAKING, type: SignalType.SPEAKING },
      { signal: SignalType.SPOKEN, type: SignalType.SPOKEN },
      { signal: SignalType.STOPPED, type: SignalType.STOPPED },
      { signal: SignalType.PAUSED, type: SignalType.PAUSED },
      { signal: SignalType.RESUMED, type: SignalType.RESUMED },
      { signal: SignalType.ERROR, type: SignalType.ERROR },
      // Comandos hacia Web Speech
      { signal: WebSpeechSignalType.SETUP, type: WebSpeechSignalType.SETUP },
      { signal: WebSpeechSignalType.STREAM, type: WebSpeechSignalType.STREAM },
      { signal: WebSpeechSignalType.SPEAK, type: WebSpeechSignalType.SPEAK },
      { signal: WebSpeechSignalType.STOP, type: WebSpeechSignalType.STOP },
      { signal: WebSpeechSignalType.PAUSE, type: WebSpeechSignalType.PAUSE },
      { signal: WebSpeechSignalType.RESUME, type: WebSpeechSignalType.RESUME },
      { signal: WebSpeechSignalType.CHECK_SUITABILITY, type: WebSpeechSignalType.CHECK_SUITABILITY },
      // Comandos hacia Piper
      { signal: PiperSignalType.PREPARE, type: PiperSignalType.PREPARE },
      { signal: PiperSignalType.CHECK_SUITABILITY, type: PiperSignalType.CHECK_SUITABILITY },
      { signal: PiperSignalType.STREAM, type: PiperSignalType.STREAM },
      { signal: PiperSignalType.STOP, type: PiperSignalType.STOP },
      { signal: PiperSignalType.PAUSE, type: PiperSignalType.PAUSE },
      { signal: PiperSignalType.RESUME, type: PiperSignalType.RESUME },
    ],
    reactTo: [
      SignalType.SETUP,
      SignalType.STREAM,
      SignalType.SPEAK,
      SignalType.STOP,
      SignalType.PAUSE,
      SignalType.RESUME,
      SignalType.CHECK_SUITABILITY,
      WebSpeechSignalType.SETUP_COMPLETED,
      WebSpeechSignalType.SPOKEN,
      WebSpeechSignalType.STOPPED,
      WebSpeechSignalType.PAUSED,
      WebSpeechSignalType.RESUMED,
      WebSpeechSignalType.SUITABILITY,
      WebSpeechSignalType.ERROR,
      PiperSignalType.READY,
      PiperSignalType.SUITABILITY,
      PiperSignalType.SPEAKING,
      PiperSignalType.SPOKEN,
      PiperSignalType.STOPPED,
      PiperSignalType.PAUSED,
      PiperSignalType.RESUMED,
      PiperSignalType.ERROR,
    ],
  };

  public constructor(id: string = OFFSCREEN_UCA_ID) {
    super(id);
  }

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(OffscreenPiper),
      this.addToCatalog(OffscreenWebSpeech),
    ];
  }

  // --------------------------------------------------
  // Comandos desde Assistant (1 Handler = 1 Pulso hacia el driver activo)
  // --------------------------------------------------

  public handleSetup(signal: Signal): void {
    const payload = this.extractPayload<VoiceSetupPayload>(signal.value) ?? {};
    const targetSignal = this.usesPiper ? PiperSignalType.PREPARE : WebSpeechSignalType.SETUP;
    const targetPayload = this.usesPiper
      ? { lang: payload.lang ?? this.body?.lang ?? DEFAULT_LANG }
      : this.webSpeechConfig(payload);
    this.pulse(targetSignal, targetPayload);
  }

  public handleStream(signal: Signal): void {
    const payload = this.extractPayload<VoiceStreamPayload | ReadableStream<string>>(signal.value);
    const targetSignal = this.usesPiper ? PiperSignalType.STREAM : WebSpeechSignalType.STREAM;
    const stream = payload instanceof ReadableStream ? payload : payload?.stream;
    const targetPayload = this.usesPiper
      ? { stream, lang: this.body?.lang ?? DEFAULT_LANG }
      : payload;
    this.pulse(targetSignal, targetPayload);
  }

  public handleSpeak(signal: Signal): void {
    const payload = this.extractPayload<VoiceSpeakPayload>(signal.value);
    let targetSignal: string = WebSpeechSignalType.SPEAK;
    let targetPayload: unknown = payload;
    if (this.usesPiper) {
      const text = payload?.text ?? '';
      const stream = new ReadableStream<string>({
        start(controller) {
          if (text) controller.enqueue(text);
          controller.close();
        },
      });
      targetSignal = PiperSignalType.STREAM;
      targetPayload = { stream, lang: payload?.lang ?? this.body?.lang ?? DEFAULT_LANG };
    }
    this.pulse(targetSignal, targetPayload);
  }

  public handleStop(_signal: Signal): void {
    this.pulse(this.usesPiper ? PiperSignalType.STOP : WebSpeechSignalType.STOP, {});
  }

  public handlePause(_signal: Signal): void {
    this.pulse(this.usesPiper ? PiperSignalType.PAUSE : WebSpeechSignalType.PAUSE, {});
  }

  public handleResume(_signal: Signal): void {
    this.pulse(this.usesPiper ? PiperSignalType.RESUME : WebSpeechSignalType.RESUME, {});
  }

  public handleCheckSuitability(_signal: Signal): void {
    const targetSignal = this.usesPiper
      ? PiperSignalType.CHECK_SUITABILITY
      : WebSpeechSignalType.CHECK_SUITABILITY;
    const targetPayload = this.usesPiper
      ? { lang: this.body?.lang ?? DEFAULT_LANG }
      : {};
    this.pulse(targetSignal, targetPayload);
  }

  // --------------------------------------------------
  // Reacciones del driver Web Speech (1 Handler = 1 Pulso)
  // --------------------------------------------------

  public handleDriverSetupCompleted(signal: Signal): void {
    const driverPayload = this.extractPayload<any>(signal.value) ?? {};
    const response: VoiceSetupCompletedPayload = {
      driver: VoiceDriver.WEB_SPEECH,
      selectedVoice: driverPayload.selectedVoice,
      lang: driverPayload.lang ?? this.body?.lang ?? DEFAULT_LANG,
      rate: driverPayload.rate ?? this.body?.rate ?? DEFAULT_RATE,
      pitch: driverPayload.pitch ?? this.body?.pitch ?? DEFAULT_PITCH,
      volume: driverPayload.volume ?? this.body?.volume ?? DEFAULT_VOLUME,
      totalVoicesAvailable: driverPayload.totalVoicesAvailable ?? 0,
    };
    this.pulse(SignalType.SETUP_COMPLETED, response);
  }

  public handleDriverSpoken(signal: Signal): void {
    const payload = this.extractPayload<VoiceSpokenPayload>(signal.value);
    const response: VoiceSpokenPayload = {
      text: payload?.text ?? '',
      voice: payload?.voice,
      lang: payload?.lang ?? this.body?.lang ?? DEFAULT_LANG,
      durationMs: payload?.durationMs ?? 0,
      timestamp: payload?.timestamp ?? Date.now(),
    };
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      speaking: false,
      paused: false,
      lastSpoken: response,
    });
  }

  public handleDriverStopped(signal: Signal): void {
    const payload = this.extractPayload<any>(signal.value) ?? {};
    const response: VoiceStoppedPayload = { timestamp: payload.timestamp ?? Date.now() };
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      speaking: false,
      paused: false,
      lastStopped: response,
    });
  }

  public handleDriverPaused(signal: Signal): void {
    const payload = this.extractPayload<any>(signal.value) ?? {};
    const response: VoicePausedPayload = { timestamp: payload.timestamp ?? Date.now() };
    this.pulse(SignalType.PAUSED, response);
  }

  public handleDriverResumed(signal: Signal): void {
    const payload = this.extractPayload<any>(signal.value) ?? {};
    const response: VoiceResumedPayload = { timestamp: payload.timestamp ?? Date.now() };
    this.pulse(SignalType.RESUMED, response);
  }

  public handleDriverSuitability(signal: Signal): void {
    const driverPayload = this.extractPayload<any>(signal.value) ?? {};
    const response: VoiceSuitabilityPayload = {
      supported: Boolean(driverPayload.supported),
      driver: VoiceDriver.WEB_SPEECH,
      totalVoices: driverPayload.totalVoices ?? 0,
      enhancedVoices: driverPayload.enhancedVoices ?? 0,
      bestVoice: driverPayload.bestVoice,
    };
    this.pulse(SignalType.SUITABILITY, response);
  }

  public handleDriverError(signal: Signal): void {
    const payload = this.extractPayload<VoiceErrorPayload>(signal.value);
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      speaking: false,
      paused: false,
      lastDriverError: {
        error: payload?.error ?? 'Error desconocido en driver de voz',
        code: payload?.code ?? 'voice.error',
        timestamp: Date.now(),
      },
    });
  }

  // --------------------------------------------------
  // Reacciones del driver Piper (1 Handler = 1 Pulso)
  // --------------------------------------------------

  public handlePiperReady(signal: Signal): void {
    const piperPayload = this.extractPayload<any>(signal.value) ?? {};
    const response: VoiceSetupCompletedPayload = {
      driver: VoiceDriver.PIPER,
      selectedVoice: {
        name: piperPayload.voiceId ?? PIPER_VOICE_LABEL,
        lang: this.body?.lang ?? DEFAULT_LANG,
        default: true,
        localService: true,
        voiceURI: `piper:${piperPayload.voiceId ?? PIPER_VOICE_LABEL}`,
        score: 1000,
        isEnhanced: true,
      },
      lang: this.body?.lang ?? DEFAULT_LANG,
      rate: this.body?.rate ?? DEFAULT_RATE,
      pitch: this.body?.pitch ?? DEFAULT_PITCH,
      volume: this.body?.volume ?? DEFAULT_VOLUME,
      totalVoicesAvailable: 1,
    };
    this.pulse(SignalType.SETUP_COMPLETED, response);
  }

  /** Si Piper no es viable en esta máquina, se registra el fallo (sin pulso) para activar el respaldo. */
  public handlePiperSuitability(signal: Signal): void {
    const piperPayload = this.extractPayload<any>(signal.value) ?? {};
    if (!piperPayload.supported) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        driver: VoiceDriver.WEB_SPEECH,
        lastDriverError: {
          error: piperPayload.recommendation ?? 'Piper no soportado',
          code: 'piper-unsupported',
          timestamp: Date.now(),
        },
      });
    } else {
      this.emitPiperSuitabilitySuccess(piperPayload);
    }
  }

  public handlePiperSpeaking(_signal: Signal): void {
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      speaking: true,
      paused: false,
      pendingSpeakingPayload: { timestamp: Date.now() },
    });
  }

  public handlePiperSpoken(signal: Signal): void {
    const piperPayload = this.extractPayload<any>(signal.value) ?? {};
    const response: VoiceSpokenPayload = {
      text: piperPayload.text ?? '',
      voice: PIPER_VOICE_LABEL,
      lang: piperPayload.lang ?? this.body?.lang ?? DEFAULT_LANG,
      durationMs: piperPayload.durationMs ?? 0,
      timestamp: piperPayload.timestamp ?? Date.now(),
    };
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      speaking: false,
      paused: false,
      lastSpoken: response,
    });
  }

  /** Fallo de Piper: conmuta al respaldo Web Speech (sin pulso; lo emiten los reactores de disposición). */
  public handlePiperError(signal: Signal): void {
    const piperPayload = this.extractPayload<any>(signal.value) ?? {};
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      speaking: false,
      paused: false,
      driver: VoiceDriver.WEB_SPEECH,
      lastDriverError: {
        error: piperPayload.error ?? 'Error desconocido en Piper',
        code: piperPayload.operation ?? 'piper.error',
        timestamp: Date.now(),
      },
    });
  }

  // --------------------------------------------------
  // Helpers privados
  // --------------------------------------------------

  private get activeDriver(): VoiceDriver {
    return this.body?.driver ?? DEFAULT_VOICE_DRIVER;
  }

  private get usesPiper(): boolean {
    return this.activeDriver === VoiceDriver.PIPER;
  }

  private buildClearedPendingSlotsPatch(): Partial<VoiceBody> {
    return {
      pendingSpeakingPayload: null,
    };
  }

  private webSpeechConfig(payload: VoiceSetupPayload = {}) {
    return {
      preferredVoice: payload.preferredVoice,
      lang: payload.lang ?? this.body?.lang ?? DEFAULT_LANG,
      rate: payload.rate ?? this.body?.rate ?? DEFAULT_RATE,
      pitch: payload.pitch ?? this.body?.pitch ?? DEFAULT_PITCH,
      volume: payload.volume ?? this.body?.volume ?? DEFAULT_VOLUME,
      localOnly: true,
    };
  }

  private emitPiperSuitabilitySuccess(piperPayload: any): void {
    const response: VoiceSuitabilityPayload = {
      supported: true,
      driver: VoiceDriver.PIPER,
      totalVoices: 1,
      enhancedVoices: 1,
      bestVoice: {
        name: piperPayload.voiceId ?? PIPER_VOICE_LABEL,
        lang: this.body?.lang ?? DEFAULT_LANG,
        score: 1000,
        isEnhanced: true,
      },
    };
    this.pulse(SignalType.SUITABILITY, response);
  }

  // --------------------------------------------------
  // Reactores de disposición (1 Pulso cada uno)
  // --------------------------------------------------

  @onDispositionPresent<VoiceSpeakingPayload>('pendingSpeakingPayload')
  private onSpeakingStarted(payload: VoiceSpeakingPayload): void {
    this.pulse(SignalType.SPEAKING, payload);
  }

  /** Emite voice.spoken tras restablecer speaking: false para habilitar el siguiente voice.speaking. */
  @onDispositionChanged<VoiceSpokenPayload | undefined>('lastSpoken')
  private onSpokenRecorded(spoken: VoiceSpokenPayload | undefined): void {
    if (spoken) {
      this.pulse(SignalType.SPOKEN, spoken);
    }
  }

  /** Emite voice.stopped tras restablecer speaking: false. */
  @onDispositionChanged<VoiceStoppedPayload | undefined>('lastStopped')
  private onStoppedRecorded(stopped: VoiceStoppedPayload | undefined): void {
    if (stopped) {
      this.pulse(SignalType.STOPPED, stopped);
    }
  }

  /** Al activarse el respaldo se configura Web Speech, que responderá con voice.setup-completed. */
  @onDispositionEqual('driver', VoiceDriver.WEB_SPEECH)
  private onFallbackToWebSpeech(): void {
    const config = this.webSpeechConfig();
    this.pulse(WebSpeechSignalType.SETUP, config);
  }

  /** Notifica a Assistant el fallo del driver para que no quede esperando voice.spoken. */
  @onDispositionChanged('lastDriverError')
  private onDriverErrorRecorded(): void {
    const lastError = this.body?.lastDriverError;
    if (lastError) {
      const response: VoiceErrorPayload = { error: lastError.error, code: lastError.code };
      this.pulse(SignalType.ERROR, response);
    }
  }
}

export { OffscreenVoiceUca as VoiceUca };
export default OffscreenVoiceUca;
