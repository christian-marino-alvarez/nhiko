export type StorageBody = Record<string, never>;

export type StorageGetPayload =
  | { key: string; keys?: never }
  | { keys: readonly string[]; key?: never };

export interface StorageGotPayload {
  key?: string;
  value?: unknown;
  entries?: Record<string, unknown>;
}

export type StorageSetPayload =
  | { key: string; value: unknown; entries?: never }
  | { entries: Record<string, unknown>; key?: never; value?: never };

export interface StorageSetCompletedPayload {
  key?: string;
  entries?: Record<string, unknown>;
  timestamp: number;
}

export type StorageRemovePayload =
  | { key: string; keys?: never }
  | { keys: readonly string[]; key?: never };

export interface StorageRemovedPayload {
  key?: string;
  keys?: readonly string[];
  timestamp: number;
}

export interface StorageClearPayload {
  readonly timestamp?: number;
}

export interface StorageClearedPayload {
  timestamp: number;
}

export interface StorageChangeItem<T = unknown> {
  oldValue?: T;
  newValue?: T;
}

export type StorageChanges = Record<string, StorageChangeItem>;

export interface StorageChangedPayload {
  key?: string;
  oldValue?: unknown;
  newValue?: unknown;
  changes?: StorageChanges;
  areaName: 'local' | 'session' | 'sync' | 'managed';
}

export interface StorageErrorPayload {
  operation: string;
  message: string;
}

export interface IStorageFacade {
  get<T = unknown>(key: string, defaultValue?: T): Promise<T | undefined>;
  getMultiple<T = Record<string, unknown>>(keys: readonly string[]): Promise<Partial<T>>;
  set<T = unknown>(key: string, value: T): Promise<void>;
  setMultiple(entries: Record<string, unknown>): Promise<void>;
  remove(keyOrKeys: string | readonly string[]): Promise<void>;
  clear(): Promise<void>;
  has(key: string): Promise<boolean>;
  onChanged(callback: (changes: StorageChanges) => void): () => void;
}
