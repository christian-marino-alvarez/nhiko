export const __ID__ = 'piper';

export const AIM =
  'Sintetizar voz neural en tiempo real a 22.05 kHz mediante Piper VITS ONNX en WASM SIMD dentro de Offscreen, 100% local y sin red, con la voz propia de Nhiko empaquetada en la extensión';

export const __OFFSCREEN_REASONS__ = ['AUDIO_PLAYBACK'];

export const SignalType = {
  CHECK_SUITABILITY: 'piper.check-suitability',
  PRELOAD: 'piper.preload',
  CREATE_SESSION: 'piper.create-session',
  WARM: 'piper.warm',
  PREPARE: 'piper.prepare',
  VOICES: 'piper.voices',
  LANGUAGES: 'piper.languages',
  STREAM: 'piper.stream',
  STOP: 'piper.stop',
  PAUSE: 'piper.pause',
  RESUME: 'piper.resume',
  SUITABILITY: 'piper.suitability',
  PRELOADED: 'piper.preloaded',
  SESSION_CREATED: 'piper.session-created',
  WARMED: 'piper.warmed',
  READY: 'piper.ready',
  VOICES_RESULT: 'piper.voices.result',
  LANGUAGES_RESULT: 'piper.languages.result',
  SPOKEN: 'piper.spoken',
  STOPPED: 'piper.stopped',
  PAUSED: 'piper.paused',
  RESUMED: 'piper.resumed',
  ERROR: 'piper.error',
} as const;

export const DataType = {
  CHECK_SUITABILITY_PAYLOAD: 'piper.check-suitability.payload',
  PRELOAD_PAYLOAD: 'piper.preload.payload',
  CREATE_SESSION_PAYLOAD: 'piper.create-session.payload',
  WARM_PAYLOAD: 'piper.warm.payload',
  PREPARE_PAYLOAD: 'piper.prepare.payload',
  VOICES_PAYLOAD: 'piper.voices.payload',
  LANGUAGES_PAYLOAD: 'piper.languages.payload',
  STREAM_PAYLOAD: 'piper.stream.payload',
  STOP_PAYLOAD: 'piper.stop.payload',
  PAUSE_PAYLOAD: 'piper.pause.payload',
  RESUME_PAYLOAD: 'piper.resume.payload',
  SUITABILITY_RESULT: 'piper.suitability.result',
  PRELOADED_RESULT: 'piper.preloaded.result',
  SESSION_CREATED_RESULT: 'piper.session-created.result',
  WARMED_RESULT: 'piper.warmed.result',
  READY_RESULT: 'piper.ready.result',
  VOICES_RESULT: 'piper.voices.result',
  LANGUAGES_RESULT: 'piper.languages.result',
  STATUS_RESULT: 'piper.status.result',
  ERROR_RESULT: 'piper.error.result',
} as const;

export const DEFAULT_LANGUAGE = 'es-ES';
export const DEFAULT_RATE = 1.0;
export const DEFAULT_PITCH = 1.0;
export const DEFAULT_VOLUME = 1.0;

export const DEFAULT_VITS_NOISE_SCALE = 0.55;
export const DEFAULT_VITS_LENGTH_SCALE = 1.02;
export const DEFAULT_VITS_NOISE_W = 0.72;

/**
 * Todos los recursos se empaquetan dentro de la extensión (dist/vendor/piper y dist/vendor/ort).
 * Piper no realiza ninguna petición de red: las rutas se resuelven con chrome.runtime.getURL.
 */
export const PIPER_ASSETS_PATH = 'vendor/piper/';
export const PIPER_WASM_FILE = 'piper_phonemize.wasm';
export const PIPER_DATA_FILE = 'piper_phonemize.data';
export const ORT_WASM_PATH = 'vendor/ort/';

export interface NeuralVoiceDescriptor {
  readonly id: string;
  readonly name: string;
  readonly lang: string;
  readonly sampleRate: number;
  /** Fichero ONNX relativo a PIPER_ASSETS_PATH */
  readonly onnxFile: string;
  /** Fichero de configuración relativo a PIPER_ASSETS_PATH */
  readonly configFile: string;
  readonly speakerId?: number;
  /** Remapeo de alófonos heredado de voces de terceros; desactivado en modelos propios */
  readonly applyAllophoneMap?: boolean;
}

export const NEURAL_VOICE_BY_SUBTAG: Readonly<
  Record<string, NeuralVoiceDescriptor>
> = {
  es: {
    configFile: 'nhiko.onnx.json',
    id: 'nhiko-es_ES-medium',
    lang: 'es-ES',
    name: 'Nhiko (Español Peninsular — VITS Medium, voz propia)',
    onnxFile: 'nhiko.onnx',
    sampleRate: 22050,
    applyAllophoneMap: true,
  },
} as const;

export const SPANISH_ALLOPHONE_ID_MAP: ReadonlyMap<number, number> = new Map<
  number,
  number
>([
  [100, 33], // ʊ -> u
  [74, 21],  // ɪ -> i
  [61, 18],  // ɛ -> e
  [54, 27],  // ɔ -> o
  [59, 18],  // ə -> e
  [50, 14],  // ɑ -> a
  [52, 27],  // ɒ -> o
  [102, 14], // ʌ -> a
  [73, 21],  // ɨ -> i
  [99, 33],  // ʉ -> u
  [45, 18],  // œ -> e
  [42, 18],  // ø -> e
  [39, 14],  // æ -> a
]);

