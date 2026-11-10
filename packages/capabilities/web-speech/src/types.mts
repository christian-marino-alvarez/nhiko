export interface VoiceDescriptor {
  name: string;
  lang: string;
  default: boolean;
  localService: boolean;
  voiceURI: string;
  score: number;
  isEnhanced: boolean;
}

export interface WebSpeechConfig {
  preferredVoice?: string;
  lang?: string;
  rate?: number;
  pitch?: number;
  volume?: number;
  /** Si true, solo se seleccionan voces del sistema local (`localService === true`), descartando voces en red. */
  localOnly?: boolean;
}

export interface WebSpeechSetupPayload {
  preferredVoice?: string;
  lang?: string;
  rate?: number;
  pitch?: number;
  volume?: number;
  /** Si true, restringe la selección a voces locales del sistema (sin llamadas de red). */
  localOnly?: boolean;
}

export interface WebSpeechSetupCompletedPayload {
  selectedVoice?: VoiceDescriptor;
  lang: string;
  rate: number;
  pitch: number;
  volume: number;
  totalVoicesAvailable: number;
}

export interface WebSpeechSpeakPayload {
  text: string;
  lang?: string;
  voice?: string;
  rate?: number;
  pitch?: number;
  volume?: number;
  enqueue?: boolean;
}

export interface WebSpeechStreamPayload {
  stream: ReadableStream<string>;
}

export interface WebSpeechStartedPayload {
  text: string;
  voice?: string;
  lang: string;
  timestamp: number;
}

export interface WebSpeechSpokenPayload {
  text: string;
  voice?: string;
  lang: string;
  durationMs: number;
  timestamp: number;
}

export interface WebSpeechStoppedPayload {
  timestamp: number;
}

export interface WebSpeechPausedPayload {
  timestamp: number;
}

export interface WebSpeechResumedPayload {
  timestamp: number;
}

export interface WebSpeechSuitabilityPayload {
  supported: boolean;
  totalVoices: number;
  enhancedVoices: number;
  bestVoice?: VoiceDescriptor;
}

export interface WebSpeechVoicesResultPayload {
  voices: VoiceDescriptor[];
  selectedVoice?: VoiceDescriptor;
}

export interface WebSpeechErrorPayload {
  error: string;
  code?: string;
  text?: string;
}

export interface WebSpeechBody {
  configured: boolean;
  selectedVoice?: VoiceDescriptor;
  lang: string;
  rate: number;
  pitch: number;
  volume: number;
  speaking: boolean;
  paused: boolean;
  queueLength: number;
}

