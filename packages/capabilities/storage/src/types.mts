import type { z } from 'zod';
import type {
  changedPayloadSchema,
  clearedPayloadSchema,
  clearPayloadSchema,
  errorPayloadSchema,
  gotPayloadSchema,
  removedPayloadSchema,
  setCompletedPayloadSchema,
  storageChangeItemSchema,
} from './schema.mts';

export type StorageBody = Record<string, never>;

export type StorageGetPayload =
  | { key: string; keys?: never }
  | { keys: readonly string[]; key?: never };

export type StorageGotPayload = z.infer<typeof gotPayloadSchema>;

export type StorageSetPayload =
  | { key: string; value: unknown; entries?: never }
  | { entries: Record<string, unknown>; key?: never; value?: never };

export type StorageSetCompletedPayload = z.infer<typeof setCompletedPayloadSchema>;

export type StorageRemovePayload =
  | { key: string; keys?: never }
  | { keys: readonly string[]; key?: never };

export type StorageRemovedPayload = z.infer<typeof removedPayloadSchema>;
export type StorageClearPayload = NonNullable<z.infer<typeof clearPayloadSchema>>;
export type StorageClearedPayload = z.infer<typeof clearedPayloadSchema>;
export type StorageChangeItem<T = unknown> = Omit<
  z.infer<typeof storageChangeItemSchema>,
  'oldValue' | 'newValue'
> & {
  oldValue?: T;
  newValue?: T;
};
export type StorageChanges = Record<string, StorageChangeItem>;
export type StorageChangedPayload = z.infer<typeof changedPayloadSchema>;
export type StorageErrorPayload = z.infer<typeof errorPayloadSchema>;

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
