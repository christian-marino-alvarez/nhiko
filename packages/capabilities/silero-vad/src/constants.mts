export const __ID__ = 'silero-vad';

export const AIM =
  'Detectar actividad de voz humana y barge-in acústico en tiempo real a 16 kHz mediante Silero VAD v5 ONNX WASM local sobre getUserMedia con WebRTC AEC3 y AudioWorklet sin llamadas de red';

export const __OFFSCREEN_REASONS__ = ['USER_MEDIA'] as const;

export const SignalType = {
  CHECK_SUITABILITY: 'silero-vad.check-suitability',
  PREPARE: 'silero-vad.prepare',
  START: 'silero-vad.start',
  STOP: 'silero-vad.stop',
  SET_MODE: 'silero-vad.set-mode',
  SUITABILITY: 'silero-vad.suitability',
  READY: 'silero-vad.ready',
  STARTED: 'silero-vad.started',
  STOPPED: 'silero-vad.stopped',
  MODE_CHANGED: 'silero-vad.mode-changed',
  SPEECH_START: 'silero-vad.speech-start',
  SPEECH_END: 'silero-vad.speech-end',
  BARGE_IN: 'silero-vad.barge-in',
  ERROR: 'silero-vad.error',
} as const;

export type SignalTypeValue = (typeof SignalType)[keyof typeof SignalType];

export const DataType = {
  CHECK_SUITABILITY_PAYLOAD: 'silero-vad.check-suitability.payload',
  PREPARE_PAYLOAD: 'silero-vad.prepare.payload',
  START_PAYLOAD: 'silero-vad.start.payload',
  STOP_PAYLOAD: 'silero-vad.stop.payload',
  SET_MODE_PAYLOAD: 'silero-vad.set-mode.payload',
  SUITABILITY_RESULT: 'silero-vad.suitability.result',
  READY_RESULT: 'silero-vad.ready.result',
  STARTED_RESULT: 'silero-vad.started.result',
  STOPPED_RESULT: 'silero-vad.stopped.result',
  MODE_CHANGED_RESULT: 'silero-vad.mode-changed.result',
  SPEECH_EVENT_RESULT: 'silero-vad.speech-event.result',
  ERROR_RESULT: 'silero-vad.error.result',
} as const;

export type DataTypeValue = (typeof DataType)[keyof typeof DataType];

export const VAD_MODEL_PATH = 'vendor/vad/silero_vad.onnx';
export const VAD_WORKER_PATH = 'app/offscreen/workers/silero-vad.worker.js';
export const VAD_WORKLET_PATH = 'app/offscreen/workers/vad-capture.worklet.js';
export const VAD_TARGET_SAMPLE_RATE = 16000;

