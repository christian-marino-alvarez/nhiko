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
  CREATE_SESSION: 'prompt-api.create-session',
  INFER: 'prompt-api.infer',
  STREAM: 'prompt-api.stream',
  APPEND: 'prompt-api.append',
  ABORT: 'prompt-api.abort',
  DESTROY: 'prompt-api.destroy',

  // Outputs
  AVAILABILITY: 'prompt-api.availability',
  PROGRESS: 'prompt-api.progress',
  SESSION_CREATED: 'prompt-api.session-created',
  INFERRED: 'prompt-api.inferred',
  STREAMED: 'prompt-api.streamed',
  QUOTA: 'prompt-api.quota',
  ERROR: 'prompt-api.error',
} as const;

export const DataType = {
  CHECK_AVAILABILITY_PAYLOAD: 'prompt-api.check-availability.payload',
  DOWNLOAD_PAYLOAD: 'prompt-api.download.payload',
  CREATE_SESSION_PAYLOAD: 'prompt-api.create-session.payload',
  INFER_PAYLOAD: 'prompt-api.infer.payload',
  STREAM_PAYLOAD: 'prompt-api.stream.payload',
  APPEND_PAYLOAD: 'prompt-api.append.payload',
  ABORT_PAYLOAD: 'prompt-api.abort.payload',
  DESTROY_PAYLOAD: 'prompt-api.destroy.payload',

  AVAILABILITY_RESULT: 'prompt-api.availability.result',
  PROGRESS_RESULT: 'prompt-api.progress.result',
  SESSION_CREATED_RESULT: 'prompt-api.session-created.result',
  INFERRED_RESULT: 'prompt-api.inferred.result',
  STREAMED_RESULT: 'prompt-api.streamed.result',
  QUOTA_RESULT: 'prompt-api.quota.result',
  ERROR_RESULT: 'prompt-api.error.result',
} as const;

export const PROMPT_API_BRIDGE_EVENTS = {
  REQ_AVAILABILITY: 'prompt-api.request.check-availability',
  REQ_DOWNLOAD: 'prompt-api.request.download',
  REQ_CREATE_SESSION: 'prompt-api.request.create-session',
  REQ_INFER: 'prompt-api.request.infer',
  REQ_STREAM: 'prompt-api.request.stream',
  REQ_APPEND: 'prompt-api.request.append',
  REQ_ABORT: 'prompt-api.request.abort',
  REQ_DESTROY: 'prompt-api.request.destroy',
} as const;

export const PROMPT_API_BRIDGE_KEYS = {
  REQ_AVAILABILITY: 'signal::prompt-api.request.check-availability',
  REQ_DOWNLOAD: 'signal::prompt-api.request.download',
  REQ_CREATE_SESSION: 'signal::prompt-api.request.create-session',
  REQ_INFER: 'signal::prompt-api.request.infer',
  REQ_STREAM: 'signal::prompt-api.request.stream',
  REQ_APPEND: 'signal::prompt-api.request.append',
  REQ_ABORT: 'signal::prompt-api.request.abort',
  REQ_DESTROY: 'signal::prompt-api.request.destroy',

  RES_AVAILABILITY: 'signal::prompt-api.availability',
  RES_PROGRESS: 'signal::prompt-api.progress',
  RES_SESSION_CREATED: 'signal::prompt-api.session-created',
  RES_INFERRED: 'signal::prompt-api.inferred',
  RES_STREAMED: 'signal::prompt-api.streamed',
  RES_ERROR: 'signal::prompt-api.error',
} as const;

export const DEFAULT_PROMPT_API_BODY = {
  availability: PromptApiAvailability.NO,
  downloadProgress: 0,
  availabilityEventId: 0,
  progressEventId: 0,
  sessionCreatedEventId: 0,
  inferredEventId: 0,
  quotaEventId: 0,
  streamedEventId: 0,
  errorEventId: 0,
  bridgeRequestId: 0,
  activeSession: null,
  baseSession: null,
  systemInstruction: undefined,
  initialPromptsSignature: undefined,
  sessionLanguage: undefined,
  activeAbortController: null,
  isStreamingActive: false,
  streamIdleResolvers: [],
} as const;
