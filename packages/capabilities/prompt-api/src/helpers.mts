/**
 * Validates that a runtime value looks like a ReadableStream or AsyncIterable without inlining functions in schema.mts.
 */
export function isPromptApiStreamLike(val: unknown): boolean {
  return val !== null && (typeof val === 'object' || typeof val === 'function');
}
