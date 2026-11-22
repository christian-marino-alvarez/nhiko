import { VoiceDriver } from './constants.mts';

export interface VoiceSetupPayload {
  driver?: VoiceDriver;
  preferredVoice?: string;
  lang?: string;
  rate?: number;
  pitch?: number;
  volume?: number;
}

export interface VoiceSetupCompletedPayload {
  driver: VoiceDriver;
  selectedVoice?: {
    name: string;
    lang: string;
    default: boolean;
    localService: boolean;
    voiceURI: string;
    score: number;
    isEnhanced: boolean;
  };
  lang: string;
  rate: number;
  pitch: number;
  volume: number;
  totalVoicesAvailable: number;
}

export interface VoiceStreamPayload {
  stream: ReadableStream<string>;
}

export interface VoiceSpeakPayload {
  text: string;
  lang?: string;
  voice?: string;
  rate?: number;
  pitch?: number;
  volume?: number;
  enqueue?: boolean;
}

export interface VoiceSpokenPayload {
  text: string;
  voice?: string;
  lang: string;
  durationMs: number;
  timestamp: number;
}

export interface VoiceStoppedPayload {
  timestamp: number;
}

export interface VoicePausedPayload {
  timestamp: number;
}

export interface VoiceResumedPayload {
  timestamp: number;
}

export interface VoiceSuitabilityPayload {
  supported: boolean;
  driver: VoiceDriver;
  totalVoices: number;
  enhancedVoices: number;
  bestVoice?: {
    name: string;
    lang: string;
    score: number;
    isEnhanced: boolean;
  };
}

export interface VoiceErrorPayload {
  error: string;
  code?: string;
  text?: string;
}

export interface VoiceBody {
  driver: VoiceDriver;
  configured: boolean;
  selectedVoice?: any;
  lang: string;
  rate: number;
  pitch: number;
  volume: number;
  speaking: boolean;
  paused: boolean;
  /** Contador monotónico de inicio de locución física en DAC; garantiza emitir voice.speaking incluso tras solapamientos sin spoken/stopped. */
  speakingEventId?: number;
  /** Último resultado de locución completada; su cambio emite voice.spoken tras resetear speaking. */
  lastSpoken?: VoiceSpokenPayload;
  /** Último resultado de detención física; su cambio emite voice.stopped tras resetear speaking. */
  lastStopped?: VoiceStoppedPayload;
  /** Último fallo del driver Piper; su cambio dispara voice.error hacia Assistant. */
  lastDriverError?: VoiceErrorPayload & { timestamp: number };
}

