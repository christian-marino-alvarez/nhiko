import type { IStorageFacade, StorageArea, StorageChanges } from './types.mts';

const inMemoryStore = new Map<string, unknown>();
const memoryListeners = new Set<(changes: StorageChanges) => void>();

function notifyMemoryListeners(changes: StorageChanges): void {
  for (const listener of memoryListeners) {
    try {
      listener(changes);
    } catch (err) {
    }
  }
}

export class StorageFacade implements IStorageFacade {
  private static instance?: StorageFacade;

  public static getInstance(): StorageFacade {
    if (!StorageFacade.instance) {
      StorageFacade.instance = new StorageFacade();
    }
    return StorageFacade.instance;
  }

  private hasChromeStorage(): boolean {
    return typeof chrome !== 'undefined' && Boolean(chrome.storage?.local);
  }

  private hasLocalStorage(): boolean {
    return typeof window !== 'undefined' && Boolean(window.localStorage);
  }

  private resolveBackend(): 'chrome' | 'localStorage' | 'memory' {
    let backend: 'chrome' | 'localStorage' | 'memory' = 'memory';
    if (this.hasChromeStorage()) {
      backend = 'chrome';
    } else if (this.hasLocalStorage()) {
      backend = 'localStorage';
    }
    return backend;
  }

  private parseLocalStorageEntry(raw: string): unknown {
    let parsed: unknown = raw;
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = raw;
    }
    return parsed;
  }

  private readAllFromLocalStorage(): Record<string, unknown> {
    const output: Record<string, unknown> = {};
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const entryKey = window.localStorage.key(index);
      const raw = entryKey !== null ? window.localStorage.getItem(entryKey) : null;
      if (entryKey !== null && raw !== null) {
        output[entryKey] = this.parseLocalStorageEntry(raw);
      }
    }
    return output;
  }

  private readAllFromMemory(): Record<string, unknown> {
    const output: Record<string, unknown> = {};
    for (const [entryKey, entryValue] of inMemoryStore.entries()) {
      output[entryKey] = entryValue;
    }
    return output;
  }

  private async readAllFromSession(): Promise<Record<string, unknown>> {
    let output: Record<string, unknown> = {};
    if (typeof chrome !== 'undefined' && chrome.storage?.session?.get) {
      try {
        const entries = await chrome.storage.session.get(null);
        output = entries ?? {};
      } catch {
        output = {};
      }
    }
    return output;
  }

  public async get<T = unknown>(key: string, defaultValue?: T): Promise<T | undefined> {
    let result: T | undefined = defaultValue;

    if (this.hasChromeStorage()) {
      const storageResult = await chrome.storage.local.get(key);
      const val = storageResult[key] as T | undefined;
      if (val !== undefined) {
        result = val;
      }
    } else if (this.hasLocalStorage()) {
      const raw = window.localStorage.getItem(key);
      if (raw !== null) {
        try {
          result = JSON.parse(raw) as T;
        } catch {
          result = raw as unknown as T;
        }
      }
    } else {
      const memVal = inMemoryStore.get(key) as T | undefined;
      if (memVal !== undefined) {
        result = memVal;
      }
    }

    return result;
  }

  public async getMultiple<T = Record<string, unknown>>(keys: readonly string[]): Promise<Partial<T>> {
    let output: Record<string, unknown> = {};

    if (this.hasChromeStorage()) {
      const result = await chrome.storage.local.get([...keys]);
      output = result;
    } else if (this.hasLocalStorage()) {
      for (const k of keys) {
        const raw = window.localStorage.getItem(k);
        if (raw !== null) {
          try {
            output[k] = JSON.parse(raw);
          } catch {
            output[k] = raw;
          }
        }
      }
    } else {
      for (const k of keys) {
        if (inMemoryStore.has(k)) {
          output[k] = inMemoryStore.get(k);
        }
      }
    }

    return output as Partial<T>;
  }

  public async getAll<T = Record<string, unknown>>(area: StorageArea = 'local'): Promise<T> {
    let output: Record<string, unknown> = {};
    if (area === 'session') {
      output = await this.readAllFromSession();
    } else {
      switch (this.resolveBackend()) {
        case 'chrome': {
          output = await chrome.storage.local.get(null);
          break;
        }
        case 'localStorage': {
          output = this.readAllFromLocalStorage();
          break;
        }
        default: {
          output = this.readAllFromMemory();
          break;
        }
      }
    }
    return output as T;
  }

  public async set<T = unknown>(key: string, value: T): Promise<void> {
    if (this.hasChromeStorage()) {
      await chrome.storage.local.set({ [key]: value });
    } else if (this.hasLocalStorage()) {
      const oldValueRaw = window.localStorage.getItem(key);
      let oldValue: unknown = undefined;
      if (oldValueRaw !== null) {
        try {
          oldValue = JSON.parse(oldValueRaw);
        } catch {
          oldValue = oldValueRaw;
        }
      }
      const serialized = typeof value === 'string' ? value : JSON.stringify(value);
      window.localStorage.setItem(key, serialized);

      notifyMemoryListeners({
        [key]: { oldValue, newValue: value },
      });
    } else {
      const oldValue = inMemoryStore.get(key);
      inMemoryStore.set(key, value);
      notifyMemoryListeners({
        [key]: { oldValue, newValue: value },
      });
    }
  }

  public async setMultiple(entries: Record<string, unknown>): Promise<void> {
    if (this.hasChromeStorage()) {
      await chrome.storage.local.set(entries);
    } else if (this.hasLocalStorage()) {
      const changes: StorageChanges = {};
      for (const [key, value] of Object.entries(entries)) {
        const oldValueRaw = window.localStorage.getItem(key);
        let oldValue: unknown = undefined;
        if (oldValueRaw !== null) {
          try {
            oldValue = JSON.parse(oldValueRaw);
          } catch {
            oldValue = oldValueRaw;
          }
        }
        const serialized = typeof value === 'string' ? value : JSON.stringify(value);
        window.localStorage.setItem(key, serialized);
        changes[key] = { oldValue, newValue: value };
      }
      notifyMemoryListeners(changes);
    } else {
      const changes: StorageChanges = {};
      for (const [key, value] of Object.entries(entries)) {
        const oldValue = inMemoryStore.get(key);
        inMemoryStore.set(key, value);
        changes[key] = { oldValue, newValue: value };
      }
      notifyMemoryListeners(changes);
    }
  }

  public async remove(keyOrKeys: string | readonly string[]): Promise<void> {
    const keys = Array.isArray(keyOrKeys) ? keyOrKeys : [keyOrKeys as string];

    if (this.hasChromeStorage()) {
      await chrome.storage.local.remove([...keys]);
    } else if (this.hasLocalStorage()) {
      const changes: StorageChanges = {};
      for (const k of keys) {
        const oldValueRaw = window.localStorage.getItem(k);
        let oldValue: unknown = undefined;
        if (oldValueRaw !== null) {
          try {
            oldValue = JSON.parse(oldValueRaw);
          } catch {
            oldValue = oldValueRaw;
          }
        }
        window.localStorage.removeItem(k);
        changes[k] = { oldValue, newValue: undefined };
      }
      notifyMemoryListeners(changes);
    } else {
      const changes: StorageChanges = {};
      for (const k of keys) {
        const oldValue = inMemoryStore.get(k);
        inMemoryStore.delete(k);
        changes[k] = { oldValue, newValue: undefined };
      }
      notifyMemoryListeners(changes);
    }
  }

  public async clear(): Promise<void> {
    if (this.hasChromeStorage()) {
      await chrome.storage.local.clear();
    } else if (this.hasLocalStorage()) {
      window.localStorage.clear();
      notifyMemoryListeners({});
    } else {
      inMemoryStore.clear();
      notifyMemoryListeners({});
    }
  }

  public async has(key: string): Promise<boolean> {
    let exists = false;

    if (this.hasChromeStorage()) {
      const result = await chrome.storage.local.get(key);
      exists = key in result;
    } else if (this.hasLocalStorage()) {
      exists = window.localStorage.getItem(key) !== null;
    } else {
      exists = inMemoryStore.has(key);
    }

    return exists;
  }

  public onChanged(callback: (changes: StorageChanges) => void): () => void {
    let unsubscribe: () => void;

    if (this.hasChromeStorage()) {
      const listener = (
        changes: Record<string, chrome.storage.StorageChange>,
        areaName: string
      ): void => {
        if (areaName === 'local') {
          const transformed: StorageChanges = {};
          for (const [k, change] of Object.entries(changes)) {
            transformed[k] = {
              oldValue: change.oldValue,
              newValue: change.newValue,
            };
          }
          callback(transformed);
        }
      };

      chrome.storage.onChanged.addListener(listener);
      unsubscribe = () => {
        chrome.storage.onChanged.removeListener(listener);
      };
    } else {
      memoryListeners.add(callback);
      unsubscribe = () => {
        memoryListeners.delete(callback);
      };
    }

    return unsubscribe;
  }
}

export const storage = StorageFacade.getInstance();

export function storageGet<T = unknown>(key: string, defaultValue?: T): Promise<T | undefined> {
  return storage.get<T>(key, defaultValue);
}

export function storageGetMultiple<T = Record<string, unknown>>(
  keys: readonly string[]
): Promise<Partial<T>> {
  return storage.getMultiple<T>(keys);
}

export function storageSet<T = unknown>(key: string, value: T): Promise<void> {
  return storage.set<T>(key, value);
}

export function storageSetMultiple(entries: Record<string, unknown>): Promise<void> {
  return storage.setMultiple(entries);
}

export function storageRemove(keyOrKeys: string | readonly string[]): Promise<void> {
  return storage.remove(keyOrKeys);
}

export function storageClear(): Promise<void> {
  return storage.clear();
}

export function storageHas(key: string): Promise<boolean> {
  return storage.has(key);
}

export function storageWatch(callback: (changes: StorageChanges) => void): () => void {
  return storage.onChanged(callback);
}

