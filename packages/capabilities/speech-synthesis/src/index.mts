import {
  NEURAL_VOICE_CATALOG,
  NeuralTts,
  NeuralTtsVoiceId,
  type NeuralTtsVoiceIdType,
} from '@extensio/driver-neural-tts';
import { Capability, type Disposition, type Signal } from '@extensio/uca/core';
import {
  __ID__,
  AIM,
  DEFAULT_LANGUAGE,
  DEFAULT_PITCH,
  DEFAULT_RATE,
  DEFAULT_VOICE_NAME,
  DEFAULT_VOLUME,
} from './constants.mts';
import {
  errorPayloadSchema,
  speakPayloadSchema,
  spokenPayloadSchema,
  stopPayloadSchema,
} from './schema.mts';
import {
  DataType,
  SignalType,
  type Body,
  type SpeakPayload,
  type StopPayload,
} from './types.mts';

export class SpeechSynthesis extends Capability<Body> {
  public static readonly __ID__: string = __ID__;
  public static readonly AIM: string = AIM;

  public static override disposition: Disposition<Body> = {
    aim: {
      description: SpeechSynthesis.AIM,
      body: {
        lang: DEFAULT_LANGUAGE,
        voiceName: DEFAULT_VOICE_NAME,
        rate: DEFAULT_RATE,
        pitch: DEFAULT_PITCH,
        volume: DEFAULT_VOLUME,
      },
    },
    reactTo: SpeechSynthesis.resolveReactTo(),
    inputs: [
      {
        signal: SignalType.SPEAK,
        type: DataType.SPEAK_PAYLOAD,
        schema: speakPayloadSchema,
        description: 'Sintetizar y reproducir por voz neuronal el texto indicado',
        handler: SpeechSynthesis.prototype.handleSpeak,
      },
      {
        signal: SignalType.STOP,
        type: DataType.STOP_PAYLOAD,
        schema: stopPayloadSchema,
        description: 'Detener inmediatamente la locución en curso',
        handler: SpeechSynthesis.prototype.handleStop,
      },
    ],
    outputs: [
      {
        signal: SignalType.STARTED,
        type: DataType.SPOKEN_PAYLOAD,
        schema: spokenPayloadSchema,
        description: 'Confirmación de inicio de la síntesis de voz',
      },
      {
        signal: SignalType.SPOKEN,
        type: DataType.SPOKEN_PAYLOAD,
        schema: spokenPayloadSchema,
        description: 'Confirmación de finalización de la síntesis de voz',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_PAYLOAD,
        schema: errorPayloadSchema,
        description: 'Error emitido durante la síntesis de voz',
      },
    ],
  };

  private static isOffscreenContext(): boolean {
    return (
      typeof document !== 'undefined' &&
      Boolean(globalThis.location?.pathname?.endsWith('/engine/offscreen.html'))
    );
  }

  private static resolveReactTo(): string[] {
    if (!SpeechSynthesis.isOffscreenContext()) {
      return [];
    }
    return [
      SignalType.SPEAK,
      SignalType.STOP,
    ];
  }

  private static resolveNeuralVoiceId(voiceName?: string): NeuralTtsVoiceIdType {
    if (voiceName && voiceName in NEURAL_VOICE_CATALOG) {
      return voiceName as NeuralTtsVoiceIdType;
    }
    return NeuralTtsVoiceId.DavefxEs;
  }

  public constructor(id: string = __ID__) {
    super(id);
  }

  protected override onInnervated(): void {
    if (!SpeechSynthesis.isOffscreenContext()) {
      return;
    }
    if (typeof globalThis.speechSynthesis !== 'undefined') {
      globalThis.speechSynthesis.getVoices();
    }
    queueMicrotask(() => {
      if (!this.target) {
        return;
      }
      const preloadText = this.body?.preloadText;
      if (preloadText) {
        void NeuralTts.prefetchAudio(
          preloadText,
          this.body?.lang ?? DEFAULT_LANGUAGE,
        );
      } else {
        void NeuralTts.preloadModel(
          SpeechSynthesis.resolveNeuralVoiceId(this.body?.voiceName),
        );
      }
      console.info(
        '[Nhiko:SpeechSynthesis] Motor NeuralTts Español de España (es-ES, voz masculina natural) inicializado.',
      );
    });
  }

  public override denervate(): void {
    NeuralTts.stop();
    super.denervate();
  }

  private async handleSpeak(signal: Signal): Promise<void> {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<SpeakPayload>(value);
    if (!payload?.text) {
      return;
    }
    const lang = payload.lang ?? this.body?.lang ?? DEFAULT_LANGUAGE;
    const rate = payload.rate ?? this.body?.rate ?? DEFAULT_RATE;
    const pitch = payload.pitch ?? this.body?.pitch ?? DEFAULT_PITCH;
    const volume = payload.volume ?? this.body?.volume ?? DEFAULT_VOLUME;
    const rawVoiceName =
      payload.voiceName ?? this.body?.voiceName ?? DEFAULT_VOICE_NAME;
    const voiceId = SpeechSynthesis.resolveNeuralVoiceId(rawVoiceName);

    console.info(
      `[Nhiko:SpeechSynthesis] Sintetizando con motor NeuralTts integrado (voz="${voiceId}", lang="${lang}"): "${payload.text}"`,
    );

    try {
      await NeuralTts.speak(payload.text, {
        voiceId,
        lang,
        rate,
        pitch,
        volume,
        warmEq: true,
        enqueue: payload.enqueue,
        onStart: () => {
          console.info(`[Nhiko:SpeechSynthesis] Reproducción neuronal INICIADA: "${payload.text}"`);
          this.pulse(SignalType.STARTED, {
            text: payload.text,
            lang,
          });
        },
        onEnd: () => {
          console.info(`[Nhiko:SpeechSynthesis] Reproducción neuronal FINALIZADA: "${payload.text}"`);
          this.pulse(SignalType.SPOKEN, {
            text: payload.text,
            lang,
          });
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`[Nhiko:SpeechSynthesis] Error en síntesis neuronal: ${message}`);
      this.pulse(SignalType.ERROR, {
        error: message,
        text: payload.text,
      });
    }
  }

  private handleStop(signal: Signal): void {
    const {
      value,
    } = signal;
    const _payload = this.extractPayload<StopPayload>(value);
    NeuralTts.stop();
  }
}
