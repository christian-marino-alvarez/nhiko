export const STORAGE_CAPABILITY_ID = 'storage';

export enum SignalType {
  GET = 'storage.get',
  SET = 'storage.set',
  REMOVE = 'storage.remove',
  CLEAR = 'storage.clear',
  GOT = 'storage.got',
  SET_COMPLETED = 'storage.set-completed',
  REMOVED = 'storage.removed',
  CLEARED = 'storage.cleared',
  CHANGED = 'storage.changed',
  ERROR = 'storage.error',
}

export enum DataType {
  BODY = 'storage.body',
  GET = 'storage.get.payload',
  SET = 'storage.set.payload',
  REMOVE = 'storage.remove.payload',
  CLEAR = 'storage.clear.payload',
  GOT = 'storage.got.payload',
  SET_COMPLETED = 'storage.set-completed.payload',
  REMOVED = 'storage.removed.payload',
  CLEARED = 'storage.cleared.payload',
  CHANGED = 'storage.changed.payload',
  ERROR = 'storage.error.payload',
}

export const DEFAULT_STORAGE_BODY: Record<string, never> = {};
