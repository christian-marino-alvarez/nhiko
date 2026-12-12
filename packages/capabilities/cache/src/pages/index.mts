import type { Disposition } from '@christian-marino-alvarez/uca-core';
import { BaseCache } from '../base.mts';
import {
  DEFAULT_CACHE_BODY,
  PAGES_CACHE_CAPABILITY_ID,
} from '../constants.mts';
import type {
  CacheBody,
  DeletePayload,
  DeletedResult,
  InspectPayload,
  InspectedResult,
} from '../types.mts';

const LAST_TIMESTAMP_BY_INSTANCE = new WeakMap<PagesCache, number>();

/** Pages-scoped Cache Storage capability performing safe non-creating inspection and deletion. */
export class PagesCache extends BaseCache {
  public static override readonly __ID__: string = PAGES_CACHE_CAPABILITY_ID;
  public static override readonly AIM: string =
    'Inspect and delete window.caches buckets safely in Extension Pages';

  public static override disposition: Disposition<CacheBody> = {
    ...BaseCache.disposition,
    aim: {
      description: PagesCache.AIM,
      body: { ...DEFAULT_CACHE_BODY },
    },
  };

  public constructor(id: string = PagesCache.__ID__) {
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
    const cacheStorage = this.requireCacheStorage();
    const exists = await cacheStorage.has(payload.cacheName);
    let keys: string[] = [];
    if (exists) {
      const cache = await cacheStorage.open(payload.cacheName);
      const requests = await cache.keys();
      keys = requests.map((request) => request.url);
    }
    const timestamp = this.nextTimestamp();
    const result: InspectedResult = {
      cacheName: payload.cacheName,
      exists,
      count: keys.length,
      keys,
      timestamp,
    };
    return result;
  }

  protected override async onDelete(payload: DeletePayload): Promise<DeletedResult> {
    const cacheStorage = this.requireCacheStorage();
    const deleted = await cacheStorage.delete(payload.cacheName);
    const timestamp = this.nextTimestamp();
    const result: DeletedResult = {
      cacheName: payload.cacheName,
      deleted,
      timestamp,
    };
    return result;
  }

  private requireCacheStorage(): CacheStorage {
    const windowCaches = typeof window !== 'undefined' ? window.caches : undefined;
    const storage = windowCaches ?? globalThis.caches;
    if (!storage) {
      throw new Error('Cache Storage API is unavailable in this context');
    }
    return storage;
  }
}

export { BaseCache };
export { SignalType, DataType } from '../constants.mts';
export * from '../schema.mts';
export * from '../types.mts';
