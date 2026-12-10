export const __ID__: string = 'stream-transformer';
export const AIM: string =
  'Demultiplex incremental JSON streams into live speech/chat Web Streams and structured stateUpdate deltas';

export const SignalType = {
  TRANSFORM: 'stream-transformer.transform',
  TRANSFORMED: 'stream-transformer.transformed',
  INTENT: 'stream-transformer.intent',
  ERROR: 'stream-transformer.error',
} as const;

export type SignalTypeValue = (typeof SignalType)[keyof typeof SignalType];

export const DataType = {
  TRANSFORM_PAYLOAD: 'stream-transformer.transform.payload',
  TRANSFORMED_RESULT: 'stream-transformer.transformed.result',
  INTENT_RESULT: 'stream-transformer.intent.result',
  ERROR_RESULT: 'stream-transformer.error.result',
} as const;

export type DataTypeValue = (typeof DataType)[keyof typeof DataType];

export const NULL_LIKE_NAVIGATION_VALUES: readonly string[] = [
  'null',
  'none',
  '',
];

export const DEFAULT_STREAM_TRANSFORMER_BODY = {
  lastError: null,
  pendingTransformedResult: null,
  pendingIntentResult: null,
} as const;
