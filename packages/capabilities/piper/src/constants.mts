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

export const DEFAULT_VITS_NOISE_SCALE = 0.46;
export const DEFAULT_VITS_LENGTH_SCALE = 1.03;
export const DEFAULT_VITS_NOISE_W = 0.58;

/**
 * Umbral de IDs fonéticos por debajo del cual un tensor oracional cae fuera de la distribución
 * media de entrenamiento de nhiko-medium.onnx (0 frases de 1 palabra en el corpus; mediana 80–140 IDs).
 * Si existe otra oración detrás se enlaza con coma prosódica (ID 8); si es locución única de turno,
 * se estabiliza con frontera léxica inicial y escalas pausadas anti-aceleración.
 */
export const SHORT_SENTENCE_PHONEME_THRESHOLD = 42;
export const DEFAULT_SHORT_VITS_NOISE_SCALE = 0.44;
export const DEFAULT_SHORT_VITS_LENGTH_SCALE = 1.3;
export const DEFAULT_SHORT_VITS_NOISE_W = 0.36;

/** Silencio preparatorio mínimo (50 ms) antes del primer ataque consonántico/vocálico. */
export const MIN_PCM_LEADING_PREROLL_SEC = 0.050;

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

/** Tokens de puntuación y delimitadores de secuencia resueltos dinámicamente desde config.phoneme_id_map */
export interface ModelPunctuationTokens {
  readonly comma: number;
  readonly period: number;
  readonly question: number;
  readonly space: number;
  readonly bos: number;
  readonly eos: number;
}

/**
 * Resuelve dinámicamente los IDs fonéticos de puntuación a partir del config JSON del modelo ONNX.
 * Elimina cualquier dependencia de IDs fijos ("8", "10", "13") permitiendo usar modelos de cualquier idioma.
 */
export function resolveModelPunctuation(config: any): ModelPunctuationTokens {
  const map = config?.phoneme_id_map ?? {};
  return {
    comma: Array.isArray(map[',']) ? map[','][0] : 8,
    period: Array.isArray(map['.']) ? map['.'][0] : 10,
    question: Array.isArray(map['?']) ? map['?'][0] : 13,
    space: Array.isArray(map[' ']) ? map[' '][0] : 3,
    bos: Array.isArray(map['^']) ? map['^'][0] : 1,
    eos: Array.isArray(map['$']) ? map['$'][0] : 2,
  };
}

/** Adaptador de normalización léxica y limpieza de artefactos por idioma / locale */
export interface LocaleTextAdapter {
  readonly lang: string;
  normalizeUnits?(text: string): string;
  stripLanguageSpecificArtifacts?(text: string): string;
}

/**
 * Mapa de acentuación vocálica española para formas compuestas y esdrújulas regulares.
 */
const VOWEL_ACCENTS_MAP: Readonly<Record<string, string>> = {
  a: 'á',
  e: 'é',
  i: 'í',
  o: 'ó',
  u: 'ú',
  A: 'Á',
  E: 'É',
  I: 'Í',
  O: 'Ó',
  U: 'Ú',
};

/**
 * Expresión regular para formas compositivas neoclásicas grecolatinas en español que son
 * invariablemente esdrújulas (proparoxítonas): -fono, -grafo/a, -metro, -logo/a, -nomo/a, -voro/a, -podo/a.
 * Aplica acento gráfico en la vocal previa en palabras de 3 o más sílabas que carezcan de tilde.
 */
const NEOCLASSICAL_PROPAROXYTONES_REGEX =
  /\b([a-záéíóúñA-ZÁÉÍÓÚÑ]{2,})([aeiouAEIOU])(fono|fonos|grafo|grafos|grafa|grafas|metro|metros|logo|logos|loga|logas|nomo|nomos|noma|nomas|voro|voros|vora|voras|podo|podos|poda|podas)\b/g;

/**
 * Restaura algorítmicamente el acento ortográfico en palabras esdrújulas morfológicas
 * compuestas sin recurrir a listas deterministas de palabras fijas.
 */
export function restoreNeoclassicalProparoxytones(text: string): string {
  return text.replace(
    NEOCLASSICAL_PROPAROXYTONES_REGEX,
    (match, prefix, vowel, suffix) => {
      if (/[áéíóúÁÉÍÓÚ]/.test(match)) {
        return match;
      }
      const accented = VOWEL_ACCENTS_MAP[vowel] ?? vowel;
      return `${prefix}${accented}${suffix}`;
    },
  );
}

export const LOCALE_TEXT_ADAPTERS: Readonly<Record<string, LocaleTextAdapter>> = {
  es: {
    lang: 'es',
    normalizeUnits: (t) =>
      t
        .replace(/€\s*\/mes/gi, ' euros al mes')
        .replace(/€/g, ' euros')
        .replace(/m²|m2/gi, ' metros cuadrados')
        .replace(/\bhab\./gi, 'habitaciones')
        .replace(/%/g, ' por ciento'),
    stripLanguageSpecificArtifacts: (t) =>
      restoreNeoclassicalProparoxytones(
        t
          .replace(/^(?:¡?\s*(?:ajá|aja|ah|eh)\b\s*[!,.:]?\s*)+/gi, '')
          .replace(/([^\s¡¿])([¡¿])/g, '$1 $2')
          .replace(/([¡¿])\s+/g, '$1')
          .replace(/\s+\b(?:punto|coma)\b(?=\s*[.!?]?$)/gi, ''),
      ),
  },
  en: {
    lang: 'en',
    normalizeUnits: (t) =>
      t
        .replace(/\$\s*(\d+(?:[.,]\d+)?)\s*\/\s*mo(?:nth)?/gi, '$1 dollars a month')
        .replace(/(\d+(?:[.,]\d+)?)\s*\$\s*\/\s*mo(?:nth)?/gi, '$1 dollars a month')
        .replace(/\$\s*\/mo(?:nth)?/gi, ' dollars a month')
        .replace(/\$\s*(\d+(?:[.,]\d+)?)/gi, '$1 dollars')
        .replace(/(\d+(?:[.,]\d+)?)\s*\$/gi, '$1 dollars')
        .replace(/\$/g, ' dollars ')
        .replace(/€\s*(\d+(?:[.,]\d+)?)\s*\/\s*mo(?:nth)?/gi, '$1 euros a month')
        .replace(/(\d+(?:[.,]\d+)?)\s*€\s*\/\s*mo(?:nth)?/gi, '$1 euros a month')
        .replace(/€\s*\/mo(?:nth)?/gi, ' euros a month')
        .replace(/€\s*(\d+(?:[.,]\d+)?)/gi, '$1 euros')
        .replace(/(\d+(?:[.,]\d+)?)\s*€/gi, '$1 euros')
        .replace(/€/g, ' euros ')
        .replace(/sq\s*ft|sqft/gi, ' square feet')
        .replace(/m²|m2/gi, ' square meters')
        .replace(/\bbr\./gi, 'bedrooms')
        .replace(/%/g, ' percent'),
    stripLanguageSpecificArtifacts: (t) =>
      t.replace(/^(?:(?:uh-huh|uh|ah|um)\s*[!,.:]?\s*)+/gi, ''),
  },
  fr: {
    lang: 'fr',
    normalizeUnits: (t) =>
      t
        .replace(/(\d+(?:[.,]\d+)?)\s*€\s*\/\s*mois/gi, '$1 euros par mois')
        .replace(/€\s*\/mois/gi, ' euros par mois')
        .replace(/(\d+(?:[.,]\d+)?)\s*€/gi, '$1 euros')
        .replace(/€/g, ' euros ')
        .replace(/m²|m2/gi, ' mètres carrés')
        .replace(/\bch\./gi, 'chambres')
        .replace(/%/g, ' pour cent'),
    stripLanguageSpecificArtifacts: (t) =>
      t.replace(/^(?:(?:ouais|ah|euh)\s*[!,.:]?\s*)+/gi, ''),
  },
  de: {
    lang: 'de',
    normalizeUnits: (t) =>
      t
        .replace(/(\d+(?:[.,]\d+)?)\s*€\s*\/\s*Monat/gi, '$1 Euro im Monat')
        .replace(/€\s*\/Monat/gi, ' Euro im Monat')
        .replace(/(\d+(?:[.,]\d+)?)\s*€/gi, '$1 Euro')
        .replace(/€/g, ' Euro ')
        .replace(/m²|m2/gi, ' Quadratmeter')
        .replace(/\bZi\./gi, 'Zimmer')
        .replace(/%/g, ' Prozent'),
    stripLanguageSpecificArtifacts: (t) =>
      t.replace(/^(?:(?:äh|hm|ach)\s*[!,.:]?\s*)+/gi, ''),
  },
};

export function resolveLocaleTextAdapter(lang?: string): LocaleTextAdapter {
  if (!lang) return LOCALE_TEXT_ADAPTERS['es'];
  const subtag = lang.toLowerCase().split(/[-_]/)[0];
  return LOCALE_TEXT_ADAPTERS[subtag] ?? LOCALE_TEXT_ADAPTERS['es'];
}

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
  /** Activa el filtro estricto de fonemas castellanos convergidos + sinalefa homosilábica anti-acento extranjero */
  readonly applyAllophoneMap?: boolean;
  /** Hook opcional para post-procesamiento fonético específico de lengua o modelo */
  readonly postProcessPhonemeIds?: (rawIds: number[]) => number[];
  /** Escalas VITS específicas del modelo (si difieren de los valores por defecto) */
  readonly noiseScale?: number;
  readonly lengthScale?: number;
  readonly noiseW?: number;
  /** Escalas VITS adaptativas para locuciones cortas aisladas (< shortPhonemeThreshold IDs) */
  readonly shortPhonemeThreshold?: number;
  readonly shortNoiseScale?: number;
  readonly shortLengthScale?: number;
  readonly shortNoiseW?: number;
}

export const NEURAL_VOICE_BY_SUBTAG: Readonly<
  Record<string, NeuralVoiceDescriptor>
> = {
  es: {
    configFile: 'nhiko-medium.onnx.json',
    id: 'nhiko-es_ES-medium',
    lang: 'es-ES',
    name: 'Nhiko (Español Peninsular — VITS Medium Barítono, 300 épocas)',
    onnxFile: 'nhiko-medium.onnx',
    sampleRate: 22050,
    applyAllophoneMap: true,
    noiseScale: 0.46,
    lengthScale: 1.03,
    noiseW: 0.58,
    shortPhonemeThreshold: 42,
    shortNoiseScale: 0.44,
    shortLengthScale: 1.3,
    shortNoiseW: 0.36,
  },
} as const;

/**
 * Conjunto cerrado de los 38 IDs fonéticos y estructurales cuyos embeddings están plenamente
 * convergidos en español peninsular dentro de nhiko-medium.onnx / davefx. Cualquier diacrítico
 * foráneo, oclusiva glotal (ʔ=109) o marca de alargamiento (ː=122) fuera de esta lista se descarta
 * para impedir que VITS consulte vectores gaussianos no entrenados (causa del acento chino/asiático).
 */
export const TRAINED_SPANISH_PHONEME_IDS: ReadonlySet<number> = new Set<number>([
  0,   // _ (pad/blank interleave)
  1,   // ^ (BOS)
  2,   // $ (EOS)
  3,   // espacio léxico
  8,   // , (entrenado 256x)
  10,  // . (entrenado 341x)
  13,  // ? (entrenado 75x)
  14,  // a
  15,  // b
  17,  // d
  18,  // e
  19,  // f
  21,  // i
  22,  // j
  23,  // k
  24,  // l
  25,  // m
  26,  // n
  27,  // o
  28,  // p
  30,  // r
  31,  // s
  32,  // t
  33,  // u
  35,  // w
  36,  // x
  41,  // ð
  44,  // ŋ
  66,  // ɡ
  68,  // ɣ
  82,  // ɲ
  92,  // ɾ
  96,  // ʃ
  104, // ʎ
  115, // ʝ
  120, // ˈ (acento primario)
  121, // ˌ (acento secundario)
  125, // β
  126, // θ
]);

export const SPANISH_ALLOPHONE_ID_MAP: ReadonlyMap<number, number> = new Map<
  number,
  number
>([
  // Puntuación sin soporte suficiente en el corpus (!=0x, :=1x, ;=2x) -> equivalentes entrenados (.=341x, ,=256x)
  [4, 10],   // ! -> .
  [11, 8],   // : -> ,
  [12, 8],   // ; -> ,
  // Vocales laxas/alofónicas con embedding ruidoso -> sistema pentavocálico puro castellano (a, e, i, o, u)
  [100, 33], // ʊ -> u ('euro', 'auto')
  [74, 21],  // ɪ -> i ('soy', 'hoy', 'veinte')
  [61, 18],  // ɛ -> e ('tengo', 'centro', 'doscientos')
  [54, 27],  // ɔ -> o
  [59, 18],  // ə -> e
  [60, 18],  // ɚ -> e
  [62, 18],  // ɜ -> e
  [58, 18],  // ɘ -> e
  [50, 14],  // ɐ -> a
  [51, 14],  // ɑ -> a
  [52, 27],  // ɒ -> o
  [102, 14], // ʌ -> a
  [73, 21],  // ɨ -> i
  [128, 21], // ᵻ -> i
  [99, 33],  // ʉ -> u
  [79, 33],  // ɯ -> u
  [69, 27],  // ɤ -> o
  [85, 27],  // ɵ -> o
  [45, 18],  // œ -> e
  [86, 18],  // ɶ -> e
  [42, 18],  // ø -> e
  [39, 14],  // æ -> a
  [37, 21],  // y -> i
  [105, 21], // ʏ -> i
  // Consonantes extranjeras en préstamos léxicos ('online', 'parking', 'loft', 'hall') -> fonemas castellanos
  [88, 92],  // ɹ -> ɾ
  [90, 92],  // ɻ -> ɾ
  [93, 30],  // ʀ -> r
  [94, 30],  // ʁ -> r
  [20, 36],  // h -> x
  [71, 36],  // ɦ -> x
  [127, 36], // χ -> x
  [34, 15],  // v -> b
  [101, 15], // ʋ -> b
  [38, 31],  // z -> s
  [108, 115],// ʒ -> ʝ
  [107, 96], // ʑ -> ʃ
  [55, 96],  // ɕ -> ʃ
  [95, 96],  // ʂ -> ʃ
  [119, 22], // ʲ -> j
  [154, 66], // g ASCII -> ɡ IPA entrenada
  [67, 66],  // ɢ -> ɡ
  [75, 24],  // ɫ -> l
  [81, 25],  // ɱ -> m
  [84, 26],  // ɴ -> n
  [16, 23],  // c -> k
  [29, 23],  // q -> k
  [155, 31], // ʦ -> s
]);

/**
 * Conjunto de IDs fonéticos de obstruentes (oclusivas y labiodentales) en español
 * que forman grupos consonánticos de ataque complejo con líquidas (/ɾ/, /r/, /l/).
 */
export const SPANISH_COMPLEX_ONSET_OBSTRUENTS: ReadonlySet<number> = new Set<number>([
  23,  // k
  16,  // c
  29,  // q
  28,  // p
  32,  // t
  15,  // b
  125, // β
  17,  // d
  41,  // ð
  66,  // ɡ
  154, // g ASCII
  68,  // ɣ
  19,  // f
]);

/**
 * Conjunto de IDs fonéticos de líquidas (vibrantes y laterales) en español
 * que componen ataques complejos tras una obstruente.
 */
export const SPANISH_COMPLEX_ONSET_LIQUIDS: ReadonlySet<number> = new Set<number>([
  92, // ɾ (tap)
  30, // r (trill)
  24, // l
]);

/**
 * Tokens de acento tónico (primario ˈ=120, secundario ˌ=121).
 */
export const SPANISH_STRESS_TOKENS: ReadonlySet<number> = new Set<number>([
  120, // ˈ (acento primario)
  121, // ˌ (acento secundario)
]);


