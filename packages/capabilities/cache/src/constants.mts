export const CACHE_CAPABILITY_ID = 'cache';
export const PAGES_CACHE_CAPABILITY_ID = 'pages-cache';

export const SignalType = {
  INSPECT: 'cache.inspect',
  DELETE: 'cache.delete',
  INSPECTED: 'cache.inspected',
  DELETED: 'cache.deleted',
  ERROR: 'cache.error',
} as const;

export const DataType = {
  BODY: 'cache.body',
  INSPECT_PAYLOAD: 'cache.inspect.payload',
  DELETE_PAYLOAD: 'cache.delete.payload',
  INSPECTED_RESULT: 'cache.inspected.result',
  DELETED_RESULT: 'cache.deleted.result',
  ERROR_RESULT: 'cache.error.result',
} as const;

export const DEFAULT_CACHE_BODY = {
  pendingInspected: null,
  pendingDeleted: null,
  pendingError: null,
};
