export const __ID__ = 'stream-transformer';
export const AIM =
  'Transform text streams into ordered schema-validated objects chunk by chunk, retaining failed validation until recovery resolves';
export const VALIDATION_ERROR_MESSAGE =
  'Fragment validation failed; requesting a corrected value';
export const DEFAULT_MAX_ATTEMPTS = 2;
export const DEFAULT_TIMEOUT_MS = 30_000;
export const DEFAULT_MAX_BUFFER_SIZE = 1_048_576;
export const DEFAULT_HIGH_WATER_MARK = 0;
export const OPENING_FENCE = /^\s*(?:```(?:json)?\s*)?$/;
export const CLOSING_FENCE = /^\s*```\s*$/;
export const EMPTY_SUFFIX = /^\s*$/;

