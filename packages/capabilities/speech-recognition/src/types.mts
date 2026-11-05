export type {
  Body,
  ErrorPayload,
  StartPayload,
  StatusPayload,
  StopPayload,
  TranscriptDelta,
  TranscriptPayload,
} from './schema.mts';

export enum SignalType {
  START = 'speech-recognition.start',
  STOP = 'speech-recognition.stop',
  STARTED = 'speech-recognition.started',
  STOPPED = 'speech-recognition.stopped',
  TRANSCRIPT = 'speech-recognition.transcript',
  ERROR = 'speech-recognition.error',
}

export enum DataType {
  BODY = 'Body',
  START_PAYLOAD = 'StartPayload',
  STOP_PAYLOAD = 'StopPayload',
  STATUS_PAYLOAD = 'StatusPayload',
  TRANSCRIPT_PAYLOAD = 'TranscriptPayload',
  ERROR_PAYLOAD = 'ErrorPayload',
}

export interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence?: number;
}

export interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike | undefined;
}

export interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike | undefined;
  };
}

export interface SpeechRecognitionErrorEventLike extends Event {
  error?: string;
}

export interface NativeSpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives?: number;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export type NativeSpeechRecognitionConstructor =
  new () => NativeSpeechRecognitionInstance;

export interface SpeechRecognitionStartOptions {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onStart?: () => void;
  onEnd?: () => void;
  onResult?: (event: SpeechRecognitionEventLike) => void;
  onError?: (error: string) => void;
}

export interface ActiveRecognitionOptions {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
}

export interface TurnItemResult {
  readonly text: string;
  readonly isFinal: boolean;
  readonly confidence: number;
}

export type RecognitionStreamChunk =
  | {
      readonly kind: 'result';
      readonly event: SpeechRecognitionEventLike;
    }
  | {
      readonly kind: 'flush';
    };

