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
  SPEAKING: 'piper.speaking',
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
  SPEAKING_RESULT: 'piper.speaking.result',
  VOICES_RESULT: 'piper.voices.result',
  LANGUAGES_RESULT: 'piper.languages.result',
  STATUS_RESULT: 'piper.status.result',
  ERROR_RESULT: 'piper.error.result',
} as const;

export const DEFAULT_LANGUAGE = 'es-ES';
export const DEFAULT_RATE = 1.0;
export const DEFAULT_PITCH = 1.0;
export const DEFAULT_VOLUME = 1.0;

export const DEFAULT_VITS_NOISE_SCALE = 0.52;
export const DEFAULT_VITS_LENGTH_SCALE = 1.03;
export const DEFAULT_VITS_NOISE_W = 0.62;

/** Pausas respiratorias prosódicas entre segmentos programados en AudioContext (segundos). */
export const PROSODY_PAUSE_CLAUSE_SEC = 0.1;
export const PROSODY_PAUSE_SHORT_CLAUSE_SEC = 0.08;
export const PROSODY_PAUSE_LONG_CLAUSE_SEC = 0.13;
export const PROSODY_LONG_CLAUSE_MIN_CHARS = 75;
export const PROSODY_PAUSE_SENTENCE_SEC = 0.26;
export const PROSODY_PAUSE_BEFORE_QUESTION_SEC = 0.3;
export const PROSODY_PAUSE_INTERNAL_SENTENCE_SEC = 0.14;

/** Silencio preparatorio mínimo (45 ms) antes del primer ataque consonántico/vocálico. */
export const MIN_PCM_LEADING_PREROLL_SEC = 0.045;

/**
 * Límite preventivo de invocaciones a callMain() sobre una misma instancia WASM de piper_phonemize
 * antes de reciclarla en RAM (el binario C++ agota el heap lineal en ~79 llamadas provocando Aborted()).
 */
export const MAX_PHONEMIZE_CALLS_BEFORE_RESET = 45;

/**
 * Todos los recursos se empaquetan dentro de la extensión (dist/vendor/piper y dist/vendor/ort).
 * Piper no realiza ninguna petición de red: las rutas se resuelven con chrome.runtime.getURL.
 */
export const PIPER_ASSETS_PATH = 'vendor/piper/';
export const PIPER_WASM_FILE = 'piper_phonemize.wasm';
export const PIPER_DATA_FILE = 'piper_phonemize.data';
export const ORT_WASM_PATH = 'vendor/ort/';
export const PIPER_VITS_WORKER_PATH = 'app/offscreen/workers/piper-vits.worker.js';

/** Tokens de puntuación y delimitadores de secuencia resueltos dinámicamente desde config.phoneme_id_map */
export interface ModelPunctuationTokens {
  readonly comma: number;
  readonly period: number;
  readonly question: number;
  readonly space: number;
  readonly bos: number;
  readonly eos: number;
}

/** Reglas declarativas puras de normalización léxica y limpieza de artefactos por idioma / locale */
export interface LocaleTextRules {
  readonly lang: string;
  readonly unitRules: ReadonlyArray<readonly [RegExp, string]>;
  readonly accentRules?: ReadonlyArray<readonly [RegExp, string, string]>;
  readonly artifactRules: ReadonlyArray<readonly [RegExp, string]>;
  readonly trailingIncompletePattern?: RegExp;
}

export const LOCALE_TEXT_RULES: Readonly<Record<string, LocaleTextRules>> = {
  es: {
    lang: 'es',
    unitRules: [
      [/€\s*\/\s*(?:m²|m2)/gi, ' euros por metro cuadrado'],
      [/€\s*\/\s*mes/gi, ' euros al mes'],
      [/€/g, ' euros'],
      [/m²|m2/gi, ' metros cuadrados'],
      [/\b(veinti)uno(?=\s+(?:mil|mill[oó]n(?:es)?)\b)/gi, '$1ún'],
      [/\buno(?=\s+(?:mil|mill[oó]n(?:es)?)\b)/gi, 'un'],
      [/\bhab\./gi, 'habitaciones'],
      [/\baprox\./gi, 'aproximadamente'],
      [/\bCYPE\b/gi, 'Cipe'],
      [/\bAEDAS\b/g, 'Aedas'],
      [/\bHomes\b/gi, 'Joms'],
      [/\bbuild[\s-]?to[\s-]?rent\b/gi, 'bilt tu rent'],
      [/\bhome[\s-]?staging\b/gi, 'jom esteiyin'],
      [/\bopen[\s-]?space\b/gi, 'open espéis'],
      [/\bchill[\s-]?out\b/gi, 'chil aut'],
      [/\bcoworking\b/gi, 'coworquin'],
      [/\bparking\b/gi, 'parquin'],
      [/\bonline\b/gi, 'onlain'],
      [/\bliving\b/gi, 'livin'],
      [/\bhall\b/gi, 'jol'],
      [/\bsuite\b/gi, 'suit'],
      [/\bGoogle\b/gi, 'Guguel'],
      [/\bWhatsApp\b/gi, 'Guasap'],
      [/\be-?mail\b/gi, 'imeil'],
      [/\bMIVAU\b/g, 'Ministerio de Vivienda'],
      [/\bAHE\b/g, 'Asociación Hipotecaria'],
      [/\bBCE\b/g, 'Banco Central Europeo'],
      [/\bINE\b/g, 'Instituto Nacional de Estadística'],
      [/\bITP\b/g, 'impuesto de transmisiones'],
      [/\bAJD\b/g, 'actos jurídicos documentados'],
      [/\bCIE\b/g, 'boletín eléctrico'],
      [/\bITE\b/g, 'inspección técnica'],
      [/\bTAE\b/g, 'tae'],
      [/\bTIN\b/g, 'tin'],
      [/%/g, ' por ciento'],
    ],
    accentRules: [
      [/\beuribor\b/gi, 'Euríbor', 'euríbor'],
      [/\bcredito(s)?\b/gi, 'Crédito', 'crédito'],
      [/\bprestamo(s)?\b/gi, 'Préstamo', 'préstamo'],
      [/\bpoliza(s)?\b/gi, 'Póliza', 'póliza'],
      [/\bmicrofono(s)?\b/gi, 'Micrófono', 'micrófono'],
      [/\btelefono(s)?\b/gi, 'Teléfono', 'teléfono'],
      [/\batico(s)?\b/gi, 'Ático', 'ático'],
      [/\bsotano(s)?\b/gi, 'Sótano', 'sótano'],
      [/\bduplex\b/gi, 'Dúplex', 'dúplex'],
      [/\bcodigo(s)?\b/gi, 'Código', 'código'],
      [/\bnumero(s)?\b/gi, 'Número', 'número'],
      [/\bpagina(s)?\b/gi, 'Página', 'página'],
      [/\bbusqueda(s)?\b/gi, 'Búsqueda', 'búsqueda'],
      [/\bkilometro(s)?\b/gi, 'Kilómetro', 'kilómetro'],
      [/\bcentimetro(s)?\b/gi, 'Centímetro', 'centímetro'],
    ],
    artifactRules: [
      [/^(?:¡?\s*(?:ajá|aja|ah|eh)(?!\p{L})\s*[!,.:]?\s*)+/giu, ''],
      [/([^\s¡¿])([¡¿])/g, '$1 $2'],
      [/([¡¿])\s+/g, '$1'],
    ],
    trailingIncompletePattern:
      /(?:\b(?:el|la|los|las|lo|le|les|me|te|se|nos|os|un|una|unos|unas|de|del|al|con|en|por|para|que|y|e|o|u|a|su|sus|mi|mis|tu|tus|nuestro|nuestra|nuestros|nuestras|vuestro|vuestra|vuestros|vuestras|este|esta|estos|estas|ese|esa|esos|esas|aquel|aquella|aquellos|aquellas|muy|tan|entre|hasta|desde|sobre|sin|más|menos|\d+(?:[.,]\d+)?|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|veinte|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa|cien|ciento|mil)\s*)+$/iu,
  },
  en: {
    lang: 'en',
    unitRules: [
      [/\$\s*(\d+(?:[.,]\d+)?)\s*\/\s*mo(?:nth)?/gi, '$1 dollars a month'],
      [/(\d+(?:[.,]\d+)?)\s*\$\s*\/\s*mo(?:nth)?/gi, '$1 dollars a month'],
      [/\$\s*\/mo(?:nth)?/gi, ' dollars a month'],
      [/\$\s*(\d+(?:[.,]\d+)?)/gi, '$1 dollars'],
      [/(\d+(?:[.,]\d+)?)\s*\$/gi, '$1 dollars'],
      [/\$/g, ' dollars '],
      [/€\s*(\d+(?:[.,]\d+)?)\s*\/\s*mo(?:nth)?/gi, '$1 euros a month'],
      [/(\d+(?:[.,]\d+)?)\s*€\s*\/\s*mo(?:nth)?/gi, '$1 euros a month'],
      [/€\s*\/mo(?:nth)?/gi, ' euros a month'],
      [/€\s*(\d+(?:[.,]\d+)?)/gi, '$1 euros'],
      [/(\d+(?:[.,]\d+)?)\s*€/gi, '$1 euros'],
      [/€/g, ' euros '],
      [/sq\s*ft|sqft/gi, ' square feet'],
      [/m²|m2/gi, ' square meters'],
      [/\bbr\./gi, 'bedrooms'],
      [/%/g, ' percent'],
    ],
    artifactRules: [
      [/^(?:(?:uh-huh|uh|ah|um)(?!\p{L})\s*[!,.:]?\s*)+/giu, ''],
    ],
    trailingIncompletePattern:
      /\b(?:the|a|an|of|to|in|on|at|for|with|from|by|about|between|up|into|over|under|and|or|but|that|this|these|those|my|your|our|their|\d+(?:[.,]\d+)?|hundred|thousand|million)\s*$/iu,
  },
  fr: {
    lang: 'fr',
    unitRules: [
      [/(\d+(?:[.,]\d+)?)\s*€\s*\/\s*mois/gi, '$1 euros par mois'],
      [/€\s*\/mois/gi, ' euros par mois'],
      [/(\d+(?:[.,]\d+)?)\s*€/gi, '$1 euros'],
      [/€/g, ' euros '],
      [/m²|m2/gi, ' mètres carrés'],
      [/\bch\./gi, 'chambres'],
      [/%/g, ' pour cent'],
    ],
    artifactRules: [
      [/^(?:(?:ouais|ah|euh)(?!\p{L})\s*[!,.:]?\s*)+/giu, ''],
    ],
    trailingIncompletePattern:
      /\b(?:le|la|les|un|une|des|du|de|au|aux|en|dans|avec|pour|par|sur|sans|entre|vers|jusqu|et|ou|que|qui|son|sa|ses|mon|ma|mes|\d+(?:[.,]\d+)?|cent|cents|mille)\s*$/iu,
  },
  de: {
    lang: 'de',
    unitRules: [
      [/(\d+(?:[.,]\d+)?)\s*€\s*\/\s*Monat/gi, '$1 Euro im Monat'],
      [/€\s*\/Monat/gi, ' Euro im Monat'],
      [/(\d+(?:[.,]\d+)?)\s*€/gi, '$1 Euro'],
      [/€/g, ' Euro '],
      [/m²|m2/gi, ' Quadratmeter'],
      [/\bZi\./gi, 'Zimmer'],
      [/%/g, ' Prozent'],
    ],
    artifactRules: [
      [/^(?:(?:äh|hm|ach)(?!\p{L})\s*[!,.:]?\s*)+/giu, ''],
    ],
    trailingIncompletePattern:
      /\b(?:der|die|das|den|dem|des|ein|eine|einen|einem|einer|in|im|an|am|auf|aus|bei|mit|nach|von|vom|zu|zum|zur|für|über|unter|zwischen|ohne|und|oder|dass|\d+(?:[.,]\d+)?|hundert|tausend)\s*$/iu,
  },
};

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
  /** Hook opcional para post-procesamiento fonético específico de lengua o modelo */
  readonly postProcessPhonemeIds?: (rawIds: number[]) => number[];
  /** Escalas VITS específicas del modelo (si difieren de los valores por defecto) */
  readonly noiseScale?: number;
  readonly lengthScale?: number;
  readonly noiseW?: number;
}

export const NEURAL_VOICE_BY_SUBTAG: Readonly<
  Record<string, NeuralVoiceDescriptor>
> = {
  es: {
    configFile: 'nhiko.onnx-r.json',
    id: 'nhiko-es_ES-medium',
    lang: 'es-ES',
    name: 'Nhiko (Español Peninsular — VITS Medium Barítono v3)',
    onnxFile: 'nhiko-r.onnx',
    sampleRate: 22050,
    noiseScale: 0.52,
    lengthScale: 1.03,
    noiseW: 0.62,
  },
} as const;


