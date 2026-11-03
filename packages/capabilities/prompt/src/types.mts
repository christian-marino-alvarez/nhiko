export type {
  AbortPayload,
  AvailabilityPayload,
  Body,
  DownloadPayload,
  DownloadProgressPayload,
  ErrorPayload,
  InferPayload,
  InferResult,
  InferStreamPayload,
  Metrics,
  StreamChunkPayload,
} from './schema.mts';

export enum SignalType {
  INFER = 'prompt.infer',
  INFER_STREAM = 'prompt.infer-stream',
  DOWNLOAD = 'prompt.download',
  ABORT = 'prompt.abort',
  STREAM_CHUNK = 'prompt.stream-chunk',
  INFERRED = 'prompt.inferred',
  DOWNLOAD_PROGRESS = 'prompt.download-progress',
  AVAILABILITY = 'prompt.availability',
  ERROR = 'prompt.error',
}

export enum DataType {
  BODY = 'Body',
  INFER_PAYLOAD = 'InferPayload',
  INFER_STREAM_PAYLOAD = 'InferStreamPayload',
  STREAM_CHUNK_PAYLOAD = 'StreamChunkPayload',
  INFER_RESULT = 'InferResult',
  DOWNLOAD_PAYLOAD = 'DownloadPayload',
  DOWNLOAD_PROGRESS_PAYLOAD = 'DownloadProgressPayload',
  AVAILABILITY_PAYLOAD = 'AvailabilityPayload',
  ABORT_PAYLOAD = 'AbortPayload',
  ERROR_PAYLOAD = 'ErrorPayload',
}
