import assert from 'node:assert/strict';
import test from 'node:test';
import type { Signal } from '@christian-marino-alvarez/uca-core';
import { SignalType } from '../src/constants.mjs';
import { OffscreenEmbeddingSearch } from '../src/engine/offscreen.mjs';
import type { MemoryStoredResult } from '../src/types.mjs';

function createInMemoryIndexedDb(): IDBFactory {
  const stores = new Map<string, Map<string, Record<string, unknown>>>();

  const ensureStore = (name: string): Map<string, Record<string, unknown>> => {
    let store = stores.get(name);
    if (!store) {
      store = new Map();
      stores.set(name, store);
    }
    return store;
  };

  const makeRequest = <T,>(executor: () => T): IDBRequest<T> => {
    const req = {
      result: undefined as unknown as T,
      error: null,
      onsuccess: null as ((ev: Event) => void) | null,
      onerror: null as ((ev: Event) => void) | null,
    };
    queueMicrotask(() => {
      try {
        req.result = executor();
        req.onsuccess?.(new Event('success'));
      } catch (error) {
        (req as { error: unknown }).error = error;
        req.onerror?.(new Event('error'));
      }
    });
    return req as unknown as IDBRequest<T>;
  };

  const factory = {
    open: (_name: string, _version?: number): IDBOpenDBRequest => {
      const dbObj = {
        objectStoreNames: {
          contains: (name: string) => stores.has(name),
        },
        createObjectStore: (name: string) => {
          ensureStore(name);
          return {
            createIndex: () => undefined,
          };
        },
        transaction: (storeName: string) => {
          const map = ensureStore(storeName);
          const tx = {
            error: null,
            oncomplete: null as ((ev: Event) => void) | null,
            onerror: null as ((ev: Event) => void) | null,
            objectStore: () => ({
              getAll: () => makeRequest(() => Array.from(map.values())),
              put: (record: Record<string, unknown>) => {
                const key = String(record.id ?? record.url ?? '');
                map.set(key, structuredClone(record));
                return makeRequest(() => key);
              },
              delete: (id: string) => {
                map.delete(String(id));
                return makeRequest(() => undefined);
              },
            }),
          };
          queueMicrotask(() => {
            tx.oncomplete?.(new Event('complete'));
          });
          return tx;
        },
        close: () => undefined,
      };

      const openReq = {
        result: dbObj,
        error: null,
        onupgradeneeded: null as ((ev: Event) => void) | null,
        onsuccess: null as ((ev: Event) => void) | null,
        onerror: null as ((ev: Event) => void) | null,
      };

      queueMicrotask(() => {
        openReq.onupgradeneeded?.(new Event('upgradeneeded'));
        openReq.onsuccess?.(new Event('success'));
      });

      return openReq as unknown as IDBOpenDBRequest;
    },
  };

  return factory as unknown as IDBFactory;
}

async function upsertAndAwaitStored(
  search: OffscreenEmbeddingSearch,
  target: EventTarget,
  payload: Record<string, unknown>,
): Promise<MemoryStoredResult> {
  return new Promise<MemoryStoredResult>((resolve, reject) => {
    const onStored = (event: Event): void => {
      const detail = (event as CustomEvent<Signal<MemoryStoredResult>>).detail;
      if (detail?.value) {
        cleanup();
        resolve(detail.value);
      }
    };
    const onError = (event: Event): void => {
      const detail = (event as CustomEvent<Signal<{ message: string }>>).detail;
      cleanup();
      reject(new Error(detail?.value?.message ?? 'embedding-search error'));
    };
    const cleanup = (): void => {
      target.removeEventListener(SignalType.MEMORY_STORED, onStored);
      target.removeEventListener(SignalType.ERROR, onError);
    };

    target.addEventListener(SignalType.MEMORY_STORED, onStored);
    target.addEventListener(SignalType.ERROR, onError);
    target.dispatchEvent(
      new CustomEvent(SignalType.MEMORY_UPSERT, {
        detail: {
          source: 'test',
          property: SignalType.MEMORY_UPSERT,
          value: payload,
          timestamp: Date.now(),
        } satisfies Signal,
        bubbles: true,
      }),
    );
  });
}

test('symmetric lexical dedupe prevents short 4-token text from overwriting rich 20-token memory and deduplicates >= 0.72 paraphrases', async () => {
  const originalIndexedDb = globalThis.indexedDB;
  Object.defineProperty(globalThis, 'indexedDB', {
    value: createInMemoryIndexedDb(),
    configurable: true,
    writable: true,
  });

  const target = new EventTarget();
  const search = new OffscreenEmbeddingSearch();
  search.innervate(target);

  try {
    // 1. Rich 20-token memory stored without vectors (lexical fallback mode).
    const richContent =
      'usuario prefiere vivienda luminosa silenciosa terraza amplia cerca parque metro centro reformada orientacion sur planta alta ascensor garaje incluido';
    const r1 = await upsertAndAwaitStored(search, target, {
      topic: 'preferences',
      content: richContent,
      importance: 0.9,
    });
    assert.equal(r1.deduplicated, false);
    assert.equal(r1.totalMemories, 1);

    // 2. Short 4-token text subset of richContent must NOT deduplicate/overwrite (4 / 20 = 0.20 < 0.72).
    const r2 = await upsertAndAwaitStored(search, target, {
      topic: 'preferences',
      content: 'vivienda luminosa silenciosa terraza',
      importance: 0.6,
    });
    assert.equal(r2.deduplicated, false);
    assert.equal(r2.totalMemories, 2);

    // 3. Paraphrase sharing 8 of 10 unique tokens (Jaccard = 8 / 10 = 0.80 >= 0.72) DOES deduplicate.
    const baseLearning =
      'always wait page controls settle before clicking filter button inside portal';
    const r3 = await upsertAndAwaitStored(search, target, {
      topic: 'learning',
      content: baseLearning,
      importance: 0.75,
    });
    assert.equal(r3.deduplicated, false);
    assert.equal(r3.totalMemories, 3);

    const paraphraseLearning =
      'always wait page controls settle before clicking filter button inside search';
    // Shared unique tokens: always, wait, page, controls, settle, before, clicking, filter, button, inside (10)
    // Union: 10 + portal + search = 12 -> 10 / 12 = 0.833 >= 0.72
    const r4 = await upsertAndAwaitStored(search, target, {
      topic: 'learning',
      content: paraphraseLearning,
      importance: 0.8,
    });
    assert.equal(r4.deduplicated, true);
    assert.equal(r4.record.id, r3.record.id);
    assert.equal(r4.record.accessCount, 2);
    assert.equal(r4.totalMemories, 3);

    // 4. Short < 4 unique token memory does NOT trigger symmetric lexical dedupe even with high overlap.
    const r5 = await upsertAndAwaitStored(search, target, {
      topic: 'context',
      content: 'madrid retiro park',
    });
    const r6 = await upsertAndAwaitStored(search, target, {
      topic: 'context',
      content: 'madrid retiro park metro',
    });
    assert.equal(r5.deduplicated, false);
    assert.equal(r6.deduplicated, false);
    assert.equal(r6.totalMemories, 5);

    // 5. Same content in a different topic does NOT deduplicate.
    const r7 = await upsertAndAwaitStored(search, target, {
      topic: 'lessons',
      content: paraphraseLearning,
    });
    assert.equal(r7.deduplicated, false);
    assert.equal(r7.totalMemories, 6);
  } finally {
    search.denervate();
    Object.defineProperty(globalThis, 'indexedDB', {
      value: originalIndexedDb,
      configurable: true,
      writable: true,
    });
  }
});
