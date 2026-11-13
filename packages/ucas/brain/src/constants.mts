export const __ID__: string = 'brain';
export const AIM: string =
  'Orquestar el razonamiento profundo, comprensión semántica, herramientas WebMCP, estado de navegación y JSON Schema (Sistema 2)';

export const DEFAULT_ASSISTANT_TEMPERATURE = 0.62;
export const DEFAULT_ASSISTANT_TOP_K = 30;

export const SignalType = {
  PREPARE: 'brain.prepare',
  DOWNLOAD: 'brain.download',
  INFER: 'brain.infer',
  STREAM: 'brain.stream',
  APPEND: 'brain.append',
  READY: 'brain.ready',
  PROGRESS: 'brain.progress',
  DOWNLOADED: 'brain.downloaded',
  STREAMED: 'brain.streamed',
  RESPONSE: 'brain.response',
  CALL: 'brain.call',
  ERROR: 'brain.error',
} as const;

export const BrainSignalType = SignalType;

export const DataType = {
  PREPARE_PAYLOAD: 'brain.prepare.payload',
  INFER_PAYLOAD: 'brain.infer.payload',
  STREAM_PAYLOAD: 'brain.stream.payload',
  APPEND_PAYLOAD: 'brain.append.payload',
  STREAMED_RESULT: 'brain.streamed.result',
  RESPONSE_RESULT: 'brain.response.result',
} as const;

