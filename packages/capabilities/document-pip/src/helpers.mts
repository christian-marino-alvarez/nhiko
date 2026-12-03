/**
 * Runtime type guard for Web ReadableStream instances used in DocumentPiP schemas.
 */
export function isReadableStreamLike(value: unknown): boolean {
  return Boolean(value && typeof value === 'object' && 'getReader' in value);
}
