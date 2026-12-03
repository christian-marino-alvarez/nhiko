/**
 * Validates that a runtime value looks like a ReadableStream without inlining functions in schema.mts.
 */
export function isReadableStreamLike(val: unknown): boolean {
  return typeof val === 'object' && val !== null && 'getReader' in val;
}
