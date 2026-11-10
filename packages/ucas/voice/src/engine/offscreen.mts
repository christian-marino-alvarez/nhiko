import {
  Uca,
  type Cooky,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import {
  DEFAULT_LANG,
  DEFAULT_PITCH,
  DEFAULT_RATE,
  DEFAULT_VOICE_DRIVER,
  DEFAULT_VOLUME,
  OFFSCREEN_UCA_ID,
  SignalType,
  VoiceDriver,
  __OFFSCREEN_REASONS__,
} from '../constants.mts';
import {
  SignalType as WebSpeechSignalType,
  OffscreenWebSpeech,
} from '@nhiko/capability-web-speech';
import type {
  VoiceBody,
  VoiceErrorPayload,
  VoicePausedPayload,
  VoiceResumedPayload,
  VoiceSetupCompletedPayload,
  VoiceSetupPayload,
  VoiceSpeakPayload,
  VoiceSpokenPayload,
  VoiceStoppedPayload,
  VoiceStreamPayload,
  VoiceSuitabilityPayload,
} from '../types.mts';

export class OffscreenVoiceUca extends Uca<VoiceBody> {
  public static readonly __ID__: string = OFFSCREEN_UCA_ID;
  public static readonly __OFFSCREEN_REASONS__ = __OFFSCREEN_REASONS__;
  public static override purpose: string =
    'Orquestador cognitivo de voz y síntesis que desacopla drivers y canaliza streams para Assistant';

  public static override disposition = {
    aim: {
      description:
        'Gestionar la configuración y síntesis de voz desacoplando drivers mediante Web Speech por defecto',
      body: {
        driver: DEFAULT_VOICE_DRIVER,
        configured: false,
        lang: DEFAULT_LANG,
        rate: DEFAULT_RATE,
        pitch: DEFAULT_PITCH,
        volume: DEFAULT_VOLUME,
        speaking: false,
        paused: false,
      } as VoiceBody,
    },
    inputs: [
      {
        signal: SignalType.SETUP,
        type: SignalType.SETUP,
        handler: OffscreenVoiceUca.prototype.handleSetup,
      },
      {
        signal: SignalType.STREAM,
        type: SignalType.STREAM,
        handler: OffscreenVoiceUca.prototype.handleStream,
      },
      {
        signal: SignalType.SPEAK,
        type: SignalType.SPEAK,
        handler: OffscreenVoiceUca.prototype.handleSpeak,
      },
      {
        signal: SignalType.STOP,
        type: SignalType.STOP,
        handler: OffscreenVoiceUca.prototype.handleStop,
      },
      {
        signal: SignalType.PAUSE,
        type: SignalType.PAUSE,
        handler: OffscreenVoiceUca.prototype.handlePause,
      },
      {
        signal: SignalType.RESUME,
        type: SignalType.RESUME,
        handler: OffscreenVoiceUca.prototype.handleResume,
      },
      {
        signal: SignalType.CHECK_SUITABILITY,
        type: SignalType.CHECK_SUITABILITY,
        handler: OffscreenVoiceUca.prototype.handleCheckSuitability,
      },
      // Receptors to driver (WebSpeech)
      {
        signal: WebSpeechSignalType.SETUP_COMPLETED,
        type: WebSpeechSignalType.SETUP_COMPLETED,
        handler: OffscreenVoiceUca.prototype.handleDriverSetupCompleted,
      },
      {
        signal: WebSpeechSignalType.SPOKEN,
        type: WebSpeechSignalType.SPOKEN,
        handler: OffscreenVoiceUca.prototype.handleDriverSpoken,
      },
      {
        signal: WebSpeechSignalType.STOPPED,
        type: WebSpeechSignalType.STOPPED,
        handler: OffscreenVoiceUca.prototype.handleDriverStopped,
      },
      {
        signal: WebSpeechSignalType.PAUSED,
        type: WebSpeechSignalType.PAUSED,
        handler: OffscreenVoiceUca.prototype.handleDriverPaused,
      },
      {
        signal: WebSpeechSignalType.RESUMED,
        type: WebSpeechSignalType.RESUMED,
        handler: OffscreenVoiceUca.prototype.handleDriverResumed,
      },
      {
        signal: WebSpeechSignalType.SUITABILITY,
        type: WebSpeechSignalType.SUITABILITY,
        handler: OffscreenVoiceUca.prototype.handleDriverSuitability,
      },
      {
        signal: WebSpeechSignalType.ERROR,
        type: WebSpeechSignalType.ERROR,
        handler: OffscreenVoiceUca.prototype.handleDriverError,
      },
    ],
    outputs: [
      { signal: SignalType.SETUP_COMPLETED, type: SignalType.SETUP_COMPLETED },
      { signal: SignalType.SUITABILITY, type: SignalType.SUITABILITY },
      { signal: SignalType.SPOKEN, type: SignalType.SPOKEN },
      { signal: SignalType.STOPPED, type: SignalType.STOPPED },
      { signal: SignalType.PAUSED, type: SignalType.PAUSED },
      { signal: SignalType.RESUMED, type: SignalType.RESUMED },
      { signal: SignalType.ERROR, type: SignalType.ERROR },
      // Driver outputs
      { signal: WebSpeechSignalType.SETUP, type: WebSpeechSignalType.SETUP },
      { signal: WebSpeechSignalType.STREAM, type: WebSpeechSignalType.STREAM },
      { signal: WebSpeechSignalType.SPEAK, type: WebSpeechSignalType.SPEAK },
      { signal: WebSpeechSignalType.STOP, type: WebSpeechSignalType.STOP },
      { signal: WebSpeechSignalType.PAUSE, type: WebSpeechSignalType.PAUSE },
      { signal: WebSpeechSignalType.RESUME, type: WebSpeechSignalType.RESUME },
      {
        signal: WebSpeechSignalType.CHECK_SUITABILITY,
        type: WebSpeechSignalType.CHECK_SUITABILITY,
      },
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
    ],
  };

  public constructor(id: string = OFFSCREEN_UCA_ID) {
    super(id);
  }

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(OffscreenWebSpeech),
    ];
  }

  // --------------------------------------------------
  // Port Handlers: Commands from Assistant (1 Handler = 1 Pulse)
  // --------------------------------------------------

  /**
   * Forwards setup request to active driver (WebSpeech).
   */
  public handleSetup(signal: Signal): void {
    const payload = this.extractPayload<VoiceSetupPayload>(signal.value) ?? {};
    const driver = payload.driver ?? this.body?.driver ?? DEFAULT_VOICE_DRIVER;

    this.pulse(WebSpeechSignalType.SETUP, {
      preferredVoice: payload.preferredVoice,
      lang: payload.lang ?? this.body?.lang ?? DEFAULT_LANG,
      rate: payload.rate ?? this.body?.rate ?? DEFAULT_RATE,
      pitch: payload.pitch ?? this.body?.pitch ?? DEFAULT_PITCH,
      volume: payload.volume ?? this.body?.volume ?? DEFAULT_VOLUME,
    });
  }

  /**
   * Forwards text ReadableStream to active driver (WebSpeech).
   */
  public handleStream(signal: Signal): void {
    const payload = this.extractPayload<VoiceStreamPayload | ReadableStream<string>>(
      signal.value
    );
    this.pulse(WebSpeechSignalType.STREAM, payload);
  }

  /**
   * Forwards direct speak command to active driver (WebSpeech).
   */
  public handleSpeak(signal: Signal): void {
    const payload = this.extractPayload<VoiceSpeakPayload>(signal.value);
    this.pulse(WebSpeechSignalType.SPEAK, payload);
  }

  /**
   * Forwards stop command to active driver (WebSpeech).
   */
  public handleStop(_signal: Signal): void {
    this.pulse(WebSpeechSignalType.STOP, {});
  }

  /**
   * Forwards pause command to active driver (WebSpeech).
   */
  public handlePause(_signal: Signal): void {
    this.pulse(WebSpeechSignalType.PAUSE, {});
  }

  /**
   * Forwards resume command to active driver (WebSpeech).
   */
  public handleResume(_signal: Signal): void {
    this.pulse(WebSpeechSignalType.RESUME, {});
  }

  /**
   * Forwards suitability check to active driver (WebSpeech).
   */
  public handleCheckSuitability(_signal: Signal): void {
    this.pulse(WebSpeechSignalType.CHECK_SUITABILITY, {});
  }

  // --------------------------------------------------
  // Reactions from Driver (WebSpeech) (1 Handler = 1 Pulse)
  // --------------------------------------------------

  public handleDriverSetupCompleted(signal: Signal): void {
    const driverPayload = this.extractPayload<any>(signal.value) ?? {};
    const response: VoiceSetupCompletedPayload = {
      driver: this.body?.driver ?? DEFAULT_VOICE_DRIVER,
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
    this.pulse(SignalType.SPOKEN, payload);
  }

  public handleDriverStopped(signal: Signal): void {
    const payload = this.extractPayload<VoiceStoppedPayload>(signal.value);
    this.pulse(SignalType.STOPPED, payload);
  }

  public handleDriverPaused(signal: Signal): void {
    const payload = this.extractPayload<VoicePausedPayload>(signal.value);
    this.pulse(SignalType.PAUSED, payload);
  }

  public handleDriverResumed(signal: Signal): void {
    const payload = this.extractPayload<VoiceResumedPayload>(signal.value);
    this.pulse(SignalType.RESUMED, payload);
  }

  public handleDriverSuitability(signal: Signal): void {
    const driverPayload = this.extractPayload<any>(signal.value) ?? {};
    const response: VoiceSuitabilityPayload = {
      supported: Boolean(driverPayload.supported),
      driver: this.body?.driver ?? DEFAULT_VOICE_DRIVER,
      totalVoices: driverPayload.totalVoices ?? 0,
      enhancedVoices: driverPayload.enhancedVoices ?? 0,
      bestVoice: driverPayload.bestVoice,
    };
    this.pulse(SignalType.SUITABILITY, response);
  }

  public handleDriverError(signal: Signal): void {
    const payload = this.extractPayload<VoiceErrorPayload>(signal.value);
    this.pulse(SignalType.ERROR, payload);
  }
}

export { OffscreenVoiceUca as VoiceUca };
export default OffscreenVoiceUca;

