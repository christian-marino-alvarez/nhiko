import type { Disposition } from '@christian-marino-alvarez/uca-core';
import { BaseIndexedDb } from '../base.mts';
import {
  DEFAULT_INDEXED_DB_BODY,
  PAGES_INDEXED_DB_CAPABILITY_ID,
} from '../constants.mts';
import type {
  DeletePayload,
  DeletedResult,
  IndexedDbBody,
  InspectPayload,
  InspectedResult,
} from '../types.mts';

const LAST_TIMESTAMP_BY_INSTANCE = new WeakMap<PagesIndexedDb, number>();

/** Pages-scoped IndexedDB capability performing safe non-creating inspection and deleteDatabase. */
export class PagesIndexedDb extends BaseIndexedDb {
  public static override readonly __ID__: string = PAGES_INDEXED_DB_CAPABILITY_ID;
  public static override readonly AIM: string =
    'Inspect and delete window.indexedDB databases safely in Extension Pages';

  public static override disposition: Disposition<IndexedDbBody> = {
    ...BaseIndexedDb.disposition,
    aim: {
      description: PagesIndexedDb.AIM,
      body: { ...DEFAULT_INDEXED_DB_BODY },
    },
  };

  public constructor(id: string = PagesIndexedDb.__ID__) {
    super(id);
  }

  protected override onDenervated(): void {
    LAST_TIMESTAMP_BY_INSTANCE.delete(this);
  }

  public override denervate(): void {
    LAST_TIMESTAMP_BY_INSTANCE.delete(this);
    super.denervate();
  }

  protected override nextTimestamp(): number {
    const now = Date.now();
    const previous = LAST_TIMESTAMP_BY_INSTANCE.get(this) ?? 0;
    const next = now > previous ? now : previous + 1;
    LAST_TIMESTAMP_BY_INSTANCE.set(this, next);
    return next;
  }

  protected override async onInspect(payload: InspectPayload): Promise<InspectedResult> {
    const idb = this.requireIndexedDb();
    const existsInCatalog = await this.checkDatabaseExists(idb, payload.dbName);
    let exists = false;
    let storeCounts: Record<string, number> = {};
    if (existsInCatalog) {
      const inspected = await this.inspectExistingDatabase(idb, payload.dbName, payload.storeNames);
      exists = inspected.exists;
      storeCounts = inspected.storeCounts;
    }
    const timestamp = this.nextTimestamp();
    const result: InspectedResult = {
      dbName: payload.dbName,
      exists,
      storeCounts,
      timestamp,
    };
    return result;
  }

  protected override async onDelete(payload: DeletePayload): Promise<DeletedResult> {
    const idb = this.requireIndexedDb();
    const outcome = await this.deleteDatabaseWithBlockedGuard(idb, payload.dbName);
    const timestamp = this.nextTimestamp();
    const result: DeletedResult = {
      dbName: payload.dbName,
      deleted: outcome.deleted,
      ...(outcome.blocked !== undefined ? { blocked: outcome.blocked } : {}),
      timestamp,
    };
    return result;
  }

  private requireIndexedDb(): IDBFactory {
    const windowIndexedDb = typeof window !== 'undefined' ? window.indexedDB : undefined;
    const factory = windowIndexedDb ?? globalThis.indexedDB;
    if (!factory) {
      throw new Error('IndexedDB API is unavailable in this context');
    }
    return factory;
  }

  private async checkDatabaseExists(idb: IDBFactory, dbName: string): Promise<boolean> {
    let exists = true;
    if (typeof idb.databases === 'function') {
      const databases = await idb.databases();
      exists = databases.some((entry) => entry.name === dbName);
    }
    return exists;
  }

  private async inspectExistingDatabase(
    idb: IDBFactory,
    dbName: string,
    storeNames?: readonly string[],
  ): Promise<{ exists: boolean; storeCounts: Record<string, number> }> {
    const db = await this.openDatabaseWithoutUpgrade(idb, dbName);
    let exists = false;
    let storeCounts: Record<string, number> = {};
    if (db !== null) {
      try {
        exists = true;
        storeCounts = await this.countDatabaseStores(db, storeNames);
      } finally {
        db.close();
      }
    }
    return { exists, storeCounts };
  }

  private openDatabaseWithoutUpgrade(idb: IDBFactory, dbName: string): Promise<IDBDatabase | null> {
    const promise = new Promise<IDBDatabase | null>((resolve, reject) => {
      const request = idb.open(dbName);
      let abortedMissing = false;
      request.onupgradeneeded = (event: IDBVersionChangeEvent): void => {
        if (event.oldVersion === 0) {
          abortedMissing = true;
          request.transaction?.abort();
        }
      };
      request.onsuccess = (): void => {
        resolve(request.result);
      };
      request.onerror = (): void => {
        if (abortedMissing) {
          resolve(null);
        } else {
          const message = request.error?.message ?? 'Failed to open IndexedDB database';
          reject(new Error(message));
        }
      };
    });
    return promise;
  }

  private async countDatabaseStores(
    db: IDBDatabase,
    requestedStores?: readonly string[],
  ): Promise<Record<string, number>> {
    const targetStores =
      requestedStores && requestedStores.length > 0
        ? [...requestedStores]
        : Array.from(db.objectStoreNames);
    const storeCounts: Record<string, number> = {};
    for (const name of targetStores) {
      storeCounts[name] = 0;
    }
    const existingStores = targetStores.filter((name) => db.objectStoreNames.contains(name));
    if (existingStores.length > 0) {
      await this.populateExistingStoreCounts(db, existingStores, storeCounts);
    }
    return storeCounts;
  }

  private async populateExistingStoreCounts(
    db: IDBDatabase,
    storeNames: readonly string[],
    storeCounts: Record<string, number>,
  ): Promise<void> {
    const tx = db.transaction([...storeNames], 'readonly');
    const pendingCounts = storeNames.map(async (storeName) => {
      const store = tx.objectStore(storeName);
      const count = await this.countSingleObjectStore(store);
      return { storeName, count };
    });
    const resolved = await Promise.all(pendingCounts);
    for (const entry of resolved) {
      storeCounts[entry.storeName] = entry.count;
    }
  }

  private countSingleObjectStore(store: IDBObjectStore): Promise<number> {
    const promise = new Promise<number>((resolve, reject) => {
      const request = store.count();
      request.onsuccess = (): void => {
        resolve(request.result);
      };
      request.onerror = (): void => {
        const message = request.error?.message ?? 'Failed to count IndexedDB object store';
        reject(new Error(message));
      };
    });
    return promise;
  }

  private deleteDatabaseWithBlockedGuard(
    idb: IDBFactory,
    dbName: string,
  ): Promise<{ deleted: boolean; blocked?: boolean }> {
    const promise = new Promise<{ deleted: boolean; blocked?: boolean }>((resolve, reject) => {
      const request = idb.deleteDatabase(dbName);
      let settled = false;
      request.onsuccess = (): void => {
        if (!settled) {
          settled = true;
          resolve({ deleted: true });
        }
      };
      request.onblocked = (): void => {
        if (!settled) {
          settled = true;
          resolve({ deleted: false, blocked: true });
        }
      };
      request.onerror = (): void => {
        if (!settled) {
          settled = true;
          const message = request.error?.message ?? 'Failed to delete IndexedDB database';
          reject(new Error(message));
        }
      };
    });
    return promise;
  }
}

export { BaseIndexedDb };
export { SignalType, DataType } from '../constants.mts';
export * from '../schema.mts';
export * from '../types.mts';
