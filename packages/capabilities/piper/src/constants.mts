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

/** Perfiles prosódicos adaptativos VITS [noiseScale, lengthScale, noiseW] por intención entonativa. */
export const QUESTION_VITS_SCALES: readonly [number, number, number] = [0.5, 0.99, 0.68];
export const NUMERIC_VITS_SCALES: readonly [number, number, number] = [0.5, 1.07, 0.58];

/** Pausas respiratorias prosódicas entre segmentos programados en AudioContext (segundos). */
export const PROSODY_PAUSE_CLAUSE_SEC = 0.095;
export const PROSODY_PAUSE_SENTENCE_SEC = 0.21;
export const PROSODY_PAUSE_BEFORE_QUESTION_SEC = 0.25;

/**
 * Umbral de IDs fonéticos por debajo del cual un tensor oracional cae fuera de la distribución
 * media de entrenamiento de nhiko-medium.onnx (0 frases de 1 palabra en el corpus; mediana 80–140 IDs).
 * Si existe otra oración detrás se enlaza con coma prosódica (ID 8); si es locución única de turno,
 * se estabiliza con frontera léxica inicial y escalas pausadas anti-aceleración.
 */
export const SHORT_SENTENCE_PHONEME_THRESHOLD = 42;
export const DEFAULT_SHORT_VITS_NOISE_SCALE = 0.44;
export const DEFAULT_SHORT_VITS_LENGTH_SCALE = 1.28;
export const DEFAULT_SHORT_VITS_NOISE_W = 0.48;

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
    noiseScale: 0.52,
    lengthScale: 1.03,
    noiseW: 0.62,
    shortPhonemeThreshold: 42,
    shortNoiseScale: 0.44,
    shortLengthScale: 1.28,
    shortNoiseW: 0.48,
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
 * Vocales y semivocales castellanas (para distinguir R en coda silábica `V + ɾ + C`,
 * ej. "cargando", "puerta", "dormitorios", frente a R intervocálica o en grupo consonántico).
 */
export const SPANISH_VOWEL_PHONEME_IDS: ReadonlySet<number> = new Set<number>([
  14, // a
  18, // e
  21, // i
  22, // j
  27, // o
  33, // u
  35, // w
]);

/**
 * Tokens estructurales, pausas y acentos que no cuentan como consonante siguiente al evaluar coda silábica.
 */
export const SPANISH_NON_CONSONANT_BOUNDARY_IDS: ReadonlySet<number> =
  new Set<number>([
    0,   // _ (blank)
    1,   // ^ (BOS)
    2,   // $ (EOS)
    3,   // espacio léxico
    8,   // ,
    10,  // .
    13,  // ?
    120, // ˈ (acento primario)
    121, // ˌ (acento secundario)
  ]);

export const SPANISH_TAP_R_ID = 92; // ɾ
export const SPANISH_TRILL_R_ID = 30; // r
export const SPANISH_VELAR_STOP_K_ID = 23; // k

/**
 * Fortición de aproximantes sonoras tras R en coda silábica (`V + r + {ɣ, ð, β}` -> `{ɡ, d, b}`):
 * en `nhiko-medium.onnx`, la secuencia `r + ɣ` amortigua la vibrante y hace que "carga"/"cargando"
 * suenen como "caga"/"cagando", mientras que tras vibrante en coda (`rɡ`, `rd`, `rb`) el cierre oclusivo
 * devuelve la separación acústica natural entre la vibrante y la consonante siguiente.
 */
export const SPANISH_POST_R_FORTITION_MAP: ReadonlyMap<number, number> =
  new Map<number, number>([
    [68, 66],  // ɣ -> ɡ ("carga", "cargando", "largo", "orgánico")
    [41, 17],  // ð -> d ("verde", "guardarlo", "tarde")
    [125, 15], // β -> b ("árbol", "observa", "curva")
  ]);


