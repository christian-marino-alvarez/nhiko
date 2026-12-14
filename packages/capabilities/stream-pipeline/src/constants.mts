export const STREAM_PIPELINE_ID = 'offscreen-stream-pipeline';

export const STREAM_PIPELINE_AIM =
  'Domain-agnostic sequential Web Streams pipeline with native backpressure, coalescing, priority buffering, pause/resume gating, and generation-safe reset';

export const DEFAULT_STREAM_PIPELINE_MAX_BUFFERED = 16;
export const DEFAULT_STREAM_PIPELINE_TRANSFORM_TIMEOUT_MS = 25_000;
export const DEFAULT_STREAM_PIPELINE_WRITE_TIMEOUT_MS = 15_000;

export const SignalType = {
  CONFIGURE: 'stream-pipeline.configure',
  ENQUEUE: 'stream-pipeline.enqueue',
  TRANSFORMED: 'stream-pipeline.transformed',
  WRITTEN: 'stream-pipeline.written',
  FAIL: 'stream-pipeline.fail',
  PAUSE: 'stream-pipeline.pause',
  RESUME: 'stream-pipeline.resume',
  RESET: 'stream-pipeline.reset',

  PROCESS: 'stream-pipeline.process',
  WRITE: 'stream-pipeline.write',
  DRAINED: 'stream-pipeline.drained',
  ERROR: 'stream-pipeline.error',
} as const;

export const DataType = {
  BODY: 'stream-pipeline.body',
  CONFIGURE_PAYLOAD: 'stream-pipeline.configure.payload',
  ENQUEUE_PAYLOAD: 'stream-pipeline.enqueue.payload',
  TRANSFORMED_PAYLOAD: 'stream-pipeline.transformed.payload',
  WRITTEN_PAYLOAD: 'stream-pipeline.written.payload',
  FAIL_PAYLOAD: 'stream-pipeline.fail.payload',
  CONTROL_PAYLOAD: 'stream-pipeline.control.payload',

  PROCESS_EVENT: 'stream-pipeline.process.event',
  WRITE_EVENT: 'stream-pipeline.write.event',
  DRAINED_EVENT: 'stream-pipeline.drained.event',
  ERROR_EVENT: 'stream-pipeline.error.event',
} as const;

export const DEFAULT_STREAM_PIPELINE_BODY = {
  configured: false,
  paused: false,
  pendingProcess: null,
  pendingWrite: null,
  pendingDrained: null,
  pendingError: null,
};
