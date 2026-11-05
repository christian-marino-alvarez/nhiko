export const __ID__ = 'speech-synthesis';

export const AIM =
  'Sintetizar la voz de Nhiko en tiempo real consumiendo un ReadableStream de texto o locuciones directas mediante Piper VITS Neural ONNX (Opción 2) con respaldo automático en las voces neurales de Google Chrome (Opción 1)';

export const DEFAULT_LANGUAGE = 'es-ES';

export const DEFAULT_REGION_BY_SUBTAG: Readonly<Record<string, string>> = {
  de: 'de-DE',
  en: 'en-US',
  es: 'es-ES',
  fr: 'fr-FR',
  it: 'it-IT',
  pt: 'pt-PT',
} as const;

export const DEFAULT_RATE = 1.0;

export const DEFAULT_PITCH = 1.0;

export const DEFAULT_VOLUME = 1.0;

export const DEFAULT_VITS_NOISE_SCALE = 0.667;

export const DEFAULT_VITS_LENGTH_SCALE = 0.96;

export const DEFAULT_VITS_NOISE_W = 0.78;

export const CACHE_STORAGE_NAME = 'extensio-neural-tts-v1';

export const PIPER_WASM_URL =
  'https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/piper_phonemize.wasm';

export const PIPER_DATA_URL =
  'https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/piper_phonemize.data';

export const ORT_WASM_BASE_URL =
  'https://cdnjs.cloudflare.com/ajax/libs/onnxruntime-web/1.18.0/';

export const ORT_WASM_SIMD_URL =
  'https://cdnjs.cloudflare.com/ajax/libs/onnxruntime-web/1.18.0/ort-wasm-simd.wasm';

export interface NeuralVoiceDescriptor {
  readonly id: string;
  readonly name: string;
  readonly lang: string;
  readonly sampleRate: number;
  readonly onnxUrl: string;
  readonly configUrl: string;
}

export const NEURAL_VOICE_BY_SUBTAG: Readonly<
  Record<string, NeuralVoiceDescriptor>
> = {
  es: {
    configUrl:
      'https://huggingface.co/diffusionstudio/piper-voices/resolve/main/es/es_ES/davefx/medium/es_ES-davefx-medium.onnx.json',
    id: 'es_ES-davefx-medium',
    lang: 'es-ES',
    name: 'DaveFX (Español España — Masculina Neural VITS MIT)',
    onnxUrl:
      'https://huggingface.co/diffusionstudio/piper-voices/resolve/main/es/es_ES/davefx/medium/es_ES-davefx-medium.onnx',
    sampleRate: 22050,
  },
  en: {
    configUrl:
      'https://huggingface.co/diffusionstudio/piper-voices/resolve/main/en/en_US/ryan/medium/en_US-ryan-medium.onnx.json',
    id: 'en_US-ryan-medium',
    lang: 'en-US',
    name: 'Ryan (English — Male Neural VITS)',
    onnxUrl:
      'https://huggingface.co/diffusionstudio/piper-voices/resolve/main/en/en_US/ryan/medium/en_US-ryan-medium.onnx',
    sampleRate: 22050,
  },
  fr: {
    configUrl:
      'https://huggingface.co/diffusionstudio/piper-voices/resolve/main/fr/fr_FR/tom/medium/fr_FR-tom-medium.onnx.json',
    id: 'fr_FR-tom-medium',
    lang: 'fr-FR',
    name: 'Tom (Français — Voix Masculine Neural VITS)',
    onnxUrl:
      'https://huggingface.co/diffusionstudio/piper-voices/resolve/main/fr/fr_FR/tom/medium/fr_FR-tom-medium.onnx',
    sampleRate: 22050,
  },
  de: {
    configUrl:
      'https://huggingface.co/diffusionstudio/piper-voices/resolve/main/de/de_DE/thorsten/medium/de_DE-thorsten-medium.onnx.json',
    id: 'de_DE-thorsten-medium',
    lang: 'de-DE',
    name: 'Thorsten (Deutsch — Männliche Neural VITS)',
    onnxUrl:
      'https://huggingface.co/diffusionstudio/piper-voices/resolve/main/de/de_DE/thorsten/medium/de_DE-thorsten-medium.onnx',
    sampleRate: 22050,
  },
  it: {
    configUrl:
      'https://huggingface.co/diffusionstudio/piper-voices/resolve/main/it/it_IT/riccardo/x_low/it_IT-riccardo-x_low.onnx.json',
    id: 'it_IT-riccardo-x_low',
    lang: 'it-IT',
    name: 'Riccardo (Italiano — Voce Maschile Neural VITS)',
    onnxUrl:
      'https://huggingface.co/diffusionstudio/piper-voices/resolve/main/it/it_IT/riccardo/x_low/it_IT-riccardo-x_low.onnx',
    sampleRate: 16000,
  },
  pt: {
    configUrl:
      'https://huggingface.co/diffusionstudio/piper-voices/resolve/main/pt/pt_BR/faber/medium/pt_BR-faber-medium.onnx.json',
    id: 'pt_BR-faber-medium',
    lang: 'pt-BR',
    name: 'Faber (Português — Voz Masculina Neural VITS)',
    onnxUrl:
      'https://huggingface.co/diffusionstudio/piper-voices/resolve/main/pt/pt_BR/faber/medium/pt_BR-faber-medium.onnx',
    sampleRate: 22050,
  },
} as const;

export const SPANISH_ALLOPHONE_ID_MAP: ReadonlyMap<number, number> = new Map<
  number,
  number
>([
  [100, 33], // ʊ -> u ("euro", "euros", "deuda", "auto", "causa")
  [74, 21], // ɪ -> i ("soy", "hoy", "veinte", "aire", "peine")
  [61, 18], // ɛ -> e ("doscientos", "ochenta", "cincuenta", "noventa", "centro")
  [54, 27], // ɔ -> o
  [59, 18], // ə -> e
  [50, 14], // ɑ -> a
  [52, 14], // ɐ -> a
  [44, 26], // ŋ -> n
  [12, 8], // ; -> ,
  [9, 8], // : -> ,
]);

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

export const FIRST_PHRASE_MIN_CHARS = 3;
