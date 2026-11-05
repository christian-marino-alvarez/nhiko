export const __ID__ = 'speech-synthesis';

export const AIM =
  'Sintetizar la voz de Nhiko en tiempo real a 24 kHz mediante Kokoro-82M v1.0 (StyleTTS 2 + ISTFTNet ONNX con aceleración WebGPU/WASM y mezcla de estilo prosódico) con pipelining paralelo de frases y respaldo automático en las voces neurales de Google Chrome';

export const DEFAULT_LANGUAGE = 'es-ES';

export const DEFAULT_RATE = 1.0;

export const DEFAULT_PITCH = 1.0;

export const DEFAULT_VOLUME = 1.0;

export const CACHE_STORAGE_NAME = 'extensio-kokoro-tts-v1';

export const PIPER_WASM_URL =
  'https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/piper_phonemize.wasm';

export const PIPER_DATA_URL =
  'https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/piper_phonemize.data';

export const ORT_WASM_BASE_URL =
  'https://cdnjs.cloudflare.com/ajax/libs/onnxruntime-web/1.18.0/';

export const ORT_WASM_SIMD_URL =
  'https://cdnjs.cloudflare.com/ajax/libs/onnxruntime-web/1.18.0/ort-wasm-simd.wasm';

export const ORT_WASM_JSEP_URL =
  'https://cdnjs.cloudflare.com/ajax/libs/onnxruntime-web/1.18.0/ort-wasm-simd.jsep.wasm';

export const KOKORO_MODEL_URL =
  'https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/onnx/model_q8f16.onnx';

export const KOKORO_VOICES_BASE_URL =
  'https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/voices';

export const KOKORO_SAMPLE_RATE = 24000;

export const KOKORO_STYLE_DIM = 256;

export const KOKORO_MAX_STYLE_TOKENS = 509;

export interface KokoroVoiceDescriptor {
  readonly id: string;
  readonly name: string;
  readonly lang: string;
  readonly espeakVoice: string;
  readonly primaryVoiceUrl: string;
  readonly secondaryVoiceUrl?: string;
  readonly primaryWeight: number;
  readonly secondaryWeight: number;
  readonly baseSpeed: number;
}

export const KOKORO_VOICE_BY_SUBTAG: Readonly<
  Record<string, KokoroVoiceDescriptor>
> = {
  es: {
    baseSpeed: 1.08,
    espeakVoice: 'es',
    id: 'es-kokoro-alex-santa-blend',
    lang: 'es-ES',
    name: 'Alex + Santa Blend (Español — Masculina Natural StyleTTS2 24kHz)',
    primaryVoiceUrl: `${KOKORO_VOICES_BASE_URL}/em_alex.bin`,
    primaryWeight: 0.78,
    secondaryVoiceUrl: `${KOKORO_VOICES_BASE_URL}/em_santa.bin`,
    secondaryWeight: 0.22,
  },
  en: {
    baseSpeed: 1.05,
    espeakVoice: 'en-us',
    id: 'en-kokoro-fenrir-daniel-blend',
    lang: 'en-US',
    name: 'Fenrir + Daniel Blend (English — Male Natural StyleTTS2 24kHz)',
    primaryVoiceUrl: `${KOKORO_VOICES_BASE_URL}/am_fenrir.bin`,
    primaryWeight: 0.75,
    secondaryVoiceUrl: `${KOKORO_VOICES_BASE_URL}/bm_daniel.bin`,
    secondaryWeight: 0.25,
  },
  fr: {
    baseSpeed: 1.05,
    espeakVoice: 'fr',
    id: 'fr-kokoro-siwis',
    lang: 'fr-FR',
    name: 'Siwis (Français — Natural StyleTTS2 24kHz)',
    primaryVoiceUrl: `${KOKORO_VOICES_BASE_URL}/ff_siwis.bin`,
    primaryWeight: 1.0,
    secondaryWeight: 0.0,
  },
  de: {
    baseSpeed: 1.04,
    espeakVoice: 'de',
    id: 'de-kokoro-daniel',
    lang: 'de-DE',
    name: 'Daniel (Deutsch — Male Natural StyleTTS2 24kHz)',
    primaryVoiceUrl: `${KOKORO_VOICES_BASE_URL}/bm_daniel.bin`,
    primaryWeight: 1.0,
    secondaryWeight: 0.0,
  },
  it: {
    baseSpeed: 1.06,
    espeakVoice: 'it',
    id: 'it-kokoro-nicola',
    lang: 'it-IT',
    name: 'Nicola (Italiano — Voce Maschile Natural StyleTTS2 24kHz)',
    primaryVoiceUrl: `${KOKORO_VOICES_BASE_URL}/im_nicola.bin`,
    primaryWeight: 1.0,
    secondaryWeight: 0.0,
  },
  pt: {
    baseSpeed: 1.06,
    espeakVoice: 'pt-br',
    id: 'pt-kokoro-alex-santa-blend',
    lang: 'pt-BR',
    name: 'Alex + Santa Blend (Português — Voz Masculina Natural StyleTTS2 24kHz)',
    primaryVoiceUrl: `${KOKORO_VOICES_BASE_URL}/pm_alex.bin`,
    primaryWeight: 0.8,
    secondaryVoiceUrl: `${KOKORO_VOICES_BASE_URL}/pm_santa.bin`,
    secondaryWeight: 0.2,
  },
} as const;

export const KOKORO_VOCAB: Readonly<Record<string, number>> = {
  $: 0,
  ';': 1,
  ':': 2,
  ',': 3,
  '.': 4,
  '!': 5,
  '?': 6,
  '—': 9,
  '…': 10,
  '"': 11,
  '(': 12,
  ')': 13,
  '“': 14,
  '”': 15,
  ' ': 16,
  '\u0303': 17,
  ʣ: 18,
  ʥ: 19,
  ʦ: 20,
  ʨ: 21,
  ᵝ: 22,
  ꭧ: 23,
  A: 24,
  I: 25,
  O: 31,
  Q: 33,
  S: 35,
  T: 36,
  W: 39,
  Y: 41,
  ᵊ: 42,
  a: 43,
  b: 44,
  c: 45,
  d: 46,
  e: 47,
  f: 48,
  h: 50,
  i: 51,
  j: 52,
  k: 53,
  l: 54,
  m: 55,
  n: 56,
  o: 57,
  p: 58,
  q: 59,
  r: 60,
  s: 61,
  t: 62,
  u: 63,
  v: 64,
  w: 65,
  x: 66,
  y: 67,
  z: 68,
  ɑ: 69,
  ɐ: 70,
  ɒ: 71,
  æ: 72,
  β: 75,
  ɔ: 76,
  ɕ: 77,
  ç: 78,
  ɖ: 80,
  ð: 81,
  ʤ: 82,
  ə: 83,
  ɚ: 85,
  ɛ: 86,
  ɜ: 87,
  ɟ: 90,
  ɡ: 92,
  ɥ: 99,
  ɨ: 101,
  ɪ: 102,
  ʝ: 103,
  ɯ: 110,
  ɰ: 111,
  ŋ: 112,
  ɳ: 113,
  ɲ: 114,
  ɴ: 115,
  ø: 116,
  ɸ: 118,
  θ: 119,
  œ: 120,
  ɹ: 123,
  ɾ: 125,
  ɻ: 126,
  ʁ: 128,
  ɽ: 129,
  ʂ: 130,
  ʃ: 131,
  ʈ: 132,
  ʧ: 133,
  ʊ: 135,
  ʋ: 136,
  ʌ: 138,
  ɣ: 139,
  ɤ: 140,
  χ: 142,
  ʎ: 143,
  ʒ: 147,
  ʔ: 148,
  ˈ: 156,
  ˌ: 157,
  ː: 158,
  ʰ: 162,
  ʲ: 164,
  '↓': 169,
  '→': 171,
  '↗': 172,
  '↘': 173,
  ᵻ: 177,
} as const;

export const SPANISH_IPA_ALLOPHONE_MAP: Readonly<Record<string, string>> = {
  ʊ: 'u',
  ɪ: 'i',
  ɛ: 'e',
  ɔ: 'o',
  ə: 'e',
  ɑ: 'a',
  ɐ: 'a',
} as const;

export const ESPEAK_TO_MISAKI_REPLACEMENTS: ReadonlyArray<
  readonly [RegExp, string]
> = [
  [/t\^?ʃ/g, 'ʧ'],
  [/d\^?ʒ/g, 'ʤ'],
  [/t\^?s/g, 'ʦ'],
  [/d\^?z/g, 'ʣ'],
  [/a\^ɪ/g, 'I'],
  [/a\^ʊ/g, 'W'],
  [/e\^ɪ/g, 'A'],
  [/o\^ʊ/g, 'O'],
  [/ə\^ʊ/g, 'Q'],
  [/ɔ\^ɪ/g, 'Y'],
  [/s\^s/g, 'S'],
  [/\^/g, ''],
] as const;

export const GOOGLE_VOICE_TOKENS: readonly string[] = [
  'google',
  'chrome os',
  'android',
  'wavenet',
  'neural2',
  'journey',
  'studio',
  'chirp',
] as const;

export const ENHANCED_VOICE_TOKENS: readonly string[] = [
  'natural',
  'neural',
  'wavenet',
  'enhanced',
  'premium',
  'studio',
  'journey',
  'chirp',
  'siri',
  'pro',
  'high',
  'online',
] as const;

export const ROBOTIC_VOICE_TOKENS: readonly string[] = [
  'compact',
  'espeak',
  'eloquence',
  'eddy',
  'reed',
  'rocko',
  'grandpa',
  'grandma',
  'flo',
  'sandy',
  'shelley',
  'albert',
  'fred',
  'junior',
  'kathy',
  'ralph',
  'whisper',
  'zarvox',
  'trinoids',
  'boing',
  'bubbles',
  'cellos',
  'organ',
  'jester',
  'superstar',
  'wobble',
  'bahh',
  'bells',
  'bad news',
  'good news',
] as const;

export const MALE_VOICE_KEYWORDS_BY_LOCALE: Readonly<
  Record<string, readonly string[]>
> = {
  common: [
    'male',
    'man',
    'masculine',
    'hombre',
    'masculino',
    'homme',
    'masculin',
    'mann',
    'männlich',
    'uomo',
    'maschile',
    'homem',
  ],
  es: [
    'jorge',
    'diego',
    'carlos',
    'alvaro',
    'álvaro',
    'pablo',
    'miguel',
    'andres',
    'andrés',
    'javier',
    'raul',
    'raúl',
    'alonso',
    'tomas',
    'tomás',
    'enrique',
    'sergio',
    'alejandro',
    'mateo',
    'nicolas',
    'nicolás',
    'emilio',
  ],
  en: [
    'daniel',
    'alex',
    'david',
    'guy',
    'christopher',
    'eric',
    'brian',
    'ryan',
    'andrew',
    'matthew',
    'oliver',
    'thomas',
    'george',
    'arthur',
    'james',
    'liam',
    'noah',
    'aaron',
    'fred',
    'rishi',
  ],
  fr: [
    'thomas',
    'henri',
    'nicolas',
    'antoine',
    'paul',
    'pierre',
    'luc',
    'mathieu',
    'jerome',
    'jérôme',
    'remy',
    'rémy',
  ],
  de: [
    'markus',
    'stefan',
    'conrad',
    'killian',
    'jonas',
    'florian',
    'lukas',
    'martin',
    'yannick',
    'hans',
  ],
  it: [
    'luca',
    'diego',
    'cosimo',
    'giuseppe',
    'marco',
    'matteo',
    'alessandro',
    'paolo',
  ],
  pt: [
    'antonio',
    'antônio',
    'duarte',
    'felipe',
    'ricardo',
    'tiago',
    'daniel',
    'joaquim',
    'cristiano',
  ],
} as const;

export const FEMALE_VOICE_KEYWORDS: readonly string[] = [
  'female',
  'woman',
  'feminine',
  'mujer',
  'femenino',
  'femme',
  'féminin',
  'frau',
  'weiblich',
  'donna',
  'femminile',
  'mulher',
  'monica',
  'mónica',
  'paulina',
  'marisol',
  'elvira',
  'helena',
  'sabina',
  'lucia',
  'lucía',
  'paloma',
  'samantha',
  'victoria',
  'karen',
  'moira',
  'tessa',
  'serena',
  'allison',
  'ava',
  'susan',
  'zoe',
  'zira',
  'hazel',
  'jenny',
  'aria',
  'sonia',
  'amelie',
  'amélie',
  'audrey',
  'aurelie',
  'aurélie',
  'denise',
  'anna',
  'petra',
  'katja',
  'alice',
  'federica',
  'elsa',
  'isabella',
  'luciana',
  'joana',
  'catarina',
  'francisca',
  'raquel',
] as const;

