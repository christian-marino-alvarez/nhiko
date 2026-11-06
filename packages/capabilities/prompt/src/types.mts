export type {
  AbortPayload,
  AvailabilityResult,
  Body,
  Contract,
  ErrorPayload,
  FirstChunkResult,
  InferPayload,
  InferResult,
  PreparePayload,
  ProgressResult,
  PromptDeltaChunk,
  StreamMetrics,
  StreamResult,
} from './schema.mts';

export enum SignalType {
  PREPARE = 'prompt.prepare',
  PROGRESS = 'prompt.progress',
  INFER = 'prompt.infer',
  INFERRED = 'prompt.inferred',
  STREAM = 'prompt.stream',
  STREAMED = 'prompt.streamed',
  FIRST_CHUNK = 'prompt.first-chunk',
  ABORT = 'prompt.abort',
  AVAILABILITY = 'prompt.availability',
  ERROR = 'prompt.error',
}

export enum DataType {
  BODY = 'Body',
  PREPARE_PAYLOAD = 'PreparePayload',
  PROGRESS_RESULT = 'ProgressResult',
  INFER_PAYLOAD = 'InferPayload',
  INFER_RESULT = 'InferResult',
  STREAM_RESULT = 'StreamResult',
  FIRST_CHUNK_RESULT = 'FirstChunkResult',
  ABORT_PAYLOAD = 'AbortPayload',
  AVAILABILITY_RESULT = 'AvailabilityResult',
  ERROR = 'Error',
}
