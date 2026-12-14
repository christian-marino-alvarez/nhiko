export const __ID__: string = 'stream-transformer';
export const AIM: string =
  'Schema-driven per-key JSON stream parser and chunk-gating/recording capability for live Web Streams';

export const SignalType = {
  TRANSFORM: 'stream-transformer.transform',
  GATE: 'stream-transformer.gate',
  DROP: 'stream-transformer.drop',
  TRANSFORMED: 'stream-transformer.transformed',
  ITEM: 'stream-transformer.item',
  FIELDS: 'stream-transformer.fields',
  GATED: 'stream-transformer.gated',
  COMPLETED: 'stream-transformer.completed',
  ERROR: 'stream-transformer.error',
} as const;

export type SignalTypeValue = (typeof SignalType)[keyof typeof SignalType];

export const DataType = {
  TRANSFORM_PAYLOAD: 'stream-transformer.transform.payload',
  GATE_PAYLOAD: 'stream-transformer.gate.payload',
  DROP_PAYLOAD: 'stream-transformer.drop.payload',
  TRANSFORMED_RESULT: 'stream-transformer.transformed.result',
  ITEM_RESULT: 'stream-transformer.item.result',
  FIELDS_RESULT: 'stream-transformer.fields.result',
  GATED_RESULT: 'stream-transformer.gated.result',
  COMPLETED_RESULT: 'stream-transformer.completed.result',
  ERROR_RESULT: 'stream-transformer.error.result',
} as const;

export type DataTypeValue = (typeof DataType)[keyof typeof DataType];

export const NULL_LIKE_SCHEMA_VALUES: readonly string[] = [
  'null',
  'none',
  '',
];

export const MAX_STRING_FIELD_CHARS = 1200;
export const POST_FIELD_WHITESPACE_ABORT_CHARS = 32;
export const DEFAULT_FALLBACK_FIELD_KEY = 'text';

export const DEFAULT_STREAM_TRANSFORMER_BODY = {
  lastError: null,
  pendingTransformedResult: null,
  pendingItemResult: null,
  pendingFieldsResult: null,
  pendingGatedResult: null,
  pendingCompletedResult: null,
} as const;
