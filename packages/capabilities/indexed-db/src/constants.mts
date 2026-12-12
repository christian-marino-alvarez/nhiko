export const INDEXED_DB_CAPABILITY_ID = 'indexed-db';
export const PAGES_INDEXED_DB_CAPABILITY_ID = 'pages-indexed-db';

export const SignalType = {
  INSPECT: 'indexed-db.inspect',
  DELETE: 'indexed-db.delete',
  INSPECTED: 'indexed-db.inspected',
  DELETED: 'indexed-db.deleted',
  ERROR: 'indexed-db.error',
} as const;

export const DataType = {
  BODY: 'indexed-db.body',
  INSPECT_PAYLOAD: 'indexed-db.inspect.payload',
  DELETE_PAYLOAD: 'indexed-db.delete.payload',
  INSPECTED_RESULT: 'indexed-db.inspected.result',
  DELETED_RESULT: 'indexed-db.deleted.result',
  ERROR_RESULT: 'indexed-db.error.result',
} as const;

export const DEFAULT_INDEXED_DB_BODY = {
  pendingInspected: null,
  pendingDeleted: null,
  pendingError: null,
};
