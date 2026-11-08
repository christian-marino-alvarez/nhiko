export const __ID__ = 'prompt-api';

export enum PromptApiAvailability {
  READILY = 'readily',
  AFTER_DOWNLOAD = 'after-download',
  NO = 'no',
}

export type PromptApiAvailabilityValue =
  PromptApiAvailability | `${PromptApiAvailability}`;

export const ALL_PROMPT_API_AVAILABILITIES: readonly PromptApiAvailabilityValue[] =
  Object.values(PromptApiAvailability);

export const SignalType = {
  // Inputs
  CHECK_AVAILABILITY: 'prompt-api.check-availability',
  DOWNLOAD: 'prompt-api.download',
  INFER: 'prompt-api.infer',
  STREAM: 'prompt-api.stream',
  ABORT: 'prompt-api.abort',
  DESTROY: 'prompt-api.destroy',

  // Outputs
  AVAILABILITY: 'prompt-api.availability',
  PROGRESS: 'prompt-api.progress',
  INFERRED: 'prompt-api.inferred',
  STREAM_CHUNK: 'prompt-api.stream-chunk',
  ERROR: 'prompt-api.error',
} as const;

export const DataType = {
  CHECK_AVAILABILITY_PAYLOAD: 'prompt-api.check-availability.payload',
  DOWNLOAD_PAYLOAD: 'prompt-api.download.payload',
  INFER_PAYLOAD: 'prompt-api.infer.payload',
  STREAM_PAYLOAD: 'prompt-api.stream.payload',
  ABORT_PAYLOAD: 'prompt-api.abort.payload',
  DESTROY_PAYLOAD: 'prompt-api.destroy.payload',

  AVAILABILITY_RESULT: 'prompt-api.availability.result',
  PROGRESS_RESULT: 'prompt-api.progress.result',
  INFERRED_RESULT: 'prompt-api.inferred.result',
  STREAM_CHUNK_RESULT: 'prompt-api.stream-chunk.result',
  ERROR_RESULT: 'prompt-api.error.result',
} as const;

export const PROMPT_API_BRIDGE_KEYS = {
  REQ_AVAILABILITY: 'signal::prompt-api.request.check-availability',
  REQ_DOWNLOAD: 'signal::prompt-api.request.download',
  REQ_INFER: 'signal::prompt-api.request.infer',
  REQ_STREAM: 'signal::prompt-api.request.stream',
  REQ_ABORT: 'signal::prompt-api.request.abort',
  REQ_DESTROY: 'signal::prompt-api.request.destroy',

  RES_AVAILABILITY: 'signal::prompt-api.availability',
  RES_PROGRESS: 'signal::prompt-api.progress',
  RES_INFERRED: 'signal::prompt-api.inferred',
  RES_STREAM_CHUNK: 'signal::prompt-api.stream-chunk',
  RES_ERROR: 'signal::prompt-api.error',
} as const;
