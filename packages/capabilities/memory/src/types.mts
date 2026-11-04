export type {
  Body,
  CachedComponent,
  ClearedResult,
  ClearPayload,
  ErrorResult,
  FoundResult,
  GetPayload,
  RemovedResult,
  RemovePayload,
  SavedResult,
  SavePayload,
  TemplateRecord,
} from './schema.mts';

export enum SignalType {
  GET = 'memory.get',
  FOUND = 'memory.found',
  SAVE = 'memory.save',
  SAVED = 'memory.saved',
  REMOVE = 'memory.remove',
  REMOVED = 'memory.removed',
  CLEAR = 'memory.clear',
  CLEARED = 'memory.cleared',
  ERROR = 'memory.error',
}

export enum DataType {
  BODY = 'Body',
  GET_PAYLOAD = 'GetPayload',
  FOUND_RESULT = 'FoundResult',
  SAVE_PAYLOAD = 'SavePayload',
  SAVED_RESULT = 'SavedResult',
  REMOVE_PAYLOAD = 'RemovePayload',
  REMOVED_RESULT = 'RemovedResult',
  CLEAR_PAYLOAD = 'ClearPayload',
  CLEARED_RESULT = 'ClearedResult',
  ERROR = 'ErrorResult',
}

