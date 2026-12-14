import assert from 'node:assert/strict';
import test from 'node:test';
import { SignalType as BrowserSignalType } from '@nhiko/capability-browser/constants';
import { SignalType as StorageSignalType } from '@nhiko/capability-storage/constants';
import {
  TELEMETRY_LOG_CLEARED_AT_STORAGE_KEY,
  TELEMETRY_LOG_STORAGE_KEY_PREFIX,
} from '@nhiko/capability-telemetry/constants';
import { SignalType as WorkspaceSignalType } from '@nhiko/uca-workspace/constants';
import {
  SUPPORTED_LANGUAGES,
  WORKSPACE_ENGINE_TOAST_BY_LANGUAGE,
} from '../src/constants.mjs';
import {
  buildWorkspaceStorageGotPatch,
  buildWorkspaceUtilityActionPatch,
  resolveWorkspaceEngineToast,
} from '../src/pages/workspace-engine-helpers.mjs';
import { buildClearedWorkspacePendingSlotsPatch } from '../src/pages/workspace-helpers.mjs';
import { WorkspaceAppUca } from '../src/pages/workspace.mjs';
import {
  workspaceAppBodySchema,
  workspaceEnginesStatusSchema,
} from '../src/schema.mjs';
import type { WorkspaceAppBody } from '../src/types.mjs';

function createNoopEvent() {
  return {
    addListener: () => {},
    removeListener: () => {},
  };
}

function installWorkspaceMockEnvironment(options: {
  localEntries?: Record<string, unknown>;
  sessionEntries?: Record<string, unknown>;
}): () => void {
  const g = globalThis as Record<string, unknown>;
  const prevChrome = g.chrome;
  const prevWindow = g.window;
  const prevDocument = g.document;
  const prevCaches = g.caches;
  const prevIndexedDb = g.indexedDB;

  const localStore: Record<string, unknown> = { ...(options.localEntries ?? {}) };
  const sessionStore: Record<string, unknown> = { ...(options.sessionEntries ?? {}) };

  g.chrome = {
    storage: {
      local: {
        get: async (keys?: string | string[] | null) => {
          if (keys === null || keys === undefined) {
            return { ...localStore };
          }
          const keyList = Array.isArray(keys) ? keys : [keys];
          const out: Record<string, unknown> = {};
          for (const key of keyList) {
            if (key in localStore) {
              out[key] = localStore[key];
            }
          }
          return out;
        },
        set: async (entries: Record<string, unknown>) => {
          Object.assign(localStore, entries);
        },
        remove: async () => {},
        clear: async () => {},
        onChanged: createNoopEvent(),
      },
      session: {
        get: async (keys?: string | string[] | null) => {
          if (keys === null || keys === undefined) {
            return { ...sessionStore };
          }
          const keyList = Array.isArray(keys) ? keys : [keys];
          const out: Record<string, unknown> = {};
          for (const key of keyList) {
            if (key in sessionStore) {
              out[key] = sessionStore[key];
            }
          }
          return out;
        },
        set: async (entries: Record<string, unknown>) => {
          Object.assign(sessionStore, entries);
        },
        remove: async () => {},
        clear: async () => {},
        onChanged: createNoopEvent(),
      },
      onChanged: createNoopEvent(),
    },
    runtime: {
      id: 'test-ext-id',
      getManifest: () => ({ version: '1.0.0' }),
      getURL: (path: string) => `chrome-extension://test-ext-id/${path}`,
      onMessage: createNoopEvent(),
      onMessageExternal: createNoopEvent(),
    },
    permissions: {
      contains: async () => false,
    },
  };

  g.window = {
    location: { hash: '' },
    addEventListener: () => {},
    removeEventListener: () => {},
  };

  g.document = {
    head: { appendChild: () => {} },
    body: { appendChild: () => {} },
    getElementById: () => null,
    querySelector: () => null,
    createElement: () => ({
      style: {},
      setAttribute: () => {},
      appendChild: () => {},
      addEventListener: () => {},
      remove: () => {},
      click: () => {},
    }),
  };

  g.caches = {
    has: async () => false,
    open: async () => ({ keys: async () => [] }),
  };

  g.indexedDB = {
    databases: async () => [],
  };

  return () => {
    g.chrome = prevChrome;
    g.window = prevWindow;
    g.document = prevDocument;
    g.caches = prevCaches;
    g.indexedDB = prevIndexedDb;
  };
}

function createSampleSessionLogs() {
  return {
    [`${TELEMETRY_LOG_STORAGE_KEY_PREFIX}engine`]: {
      event: 'telemetry.logs.engine',
      key: `${TELEMETRY_LOG_STORAGE_KEY_PREFIX}engine`,
      value: {
        scope: 'engine',
        updatedAt: 1_700_000_003_000,
        entries: [
          {
            ts: 1_700_000_001_000,
            seq: 1,
            scope: 'engine',
            line: '10:00:01.000  [engine] uca: nhiko 🧭 navigation.sync-browser-state',
          },
          {
            ts: 1_700_000_003_000,
            seq: 2,
            scope: 'engine',
            line: '10:00:03.000  [engine] uca: engine-user-data 💾 user-data.result',
          },
        ],
      },
      timestamp: 1_700_000_003_000,
      source: 'engine-telemetry',
    },
    [`${TELEMETRY_LOG_STORAGE_KEY_PREFIX}offscreen`]: {
      event: 'telemetry.logs.offscreen',
      key: `${TELEMETRY_LOG_STORAGE_KEY_PREFIX}offscreen`,
      value: {
        scope: 'offscreen',
        updatedAt: 1_700_000_002_500,
        entries: [
          {
            ts: 1_700_000_002_000,
            seq: 1,
            scope: 'offscreen',
            line: '10:00:02.000  [offscreen] uca: offscreen-brain 🧠 brain.turn',
          },
        ],
      },
      timestamp: 1_700_000_002_500,
      source: 'offscreen-telemetry',
    },
    [`${TELEMETRY_LOG_STORAGE_KEY_PREFIX}page`]: {
      scope: 'page',
      updatedAt: 1_700_000_004_000,
      entries: [
        {
          ts: 1_700_000_004_000,
          seq: 1,
          scope: 'page',
          line: '10:00:04.000  [page] uca: NhikoPage 🎙️ assistant.ready',
        },
      ],
    },
  };
}

function createHarness(initialBody: WorkspaceAppBody = {}) {
  const app = new WorkspaceAppUca();
  let state: WorkspaceAppBody = { ...initialBody };
  const pulsed: Array<{ signal: string; value: unknown }> = [];

  Object.defineProperty(app, 'body', {
    get: () => state,
    configurable: true,
  });

  (app as unknown as { updateDisposition: (patch: Partial<WorkspaceAppBody>) => void }).updateDisposition = (
    patch,
  ) => {
    const prev = state;
    state = { ...state, ...patch };
    const dispatchIfPresent = <T>(
      key: keyof WorkspaceAppBody,
      methodName: string,
    ): void => {
      const nextVal = state[key];
      if (nextVal !== undefined && nextVal !== null && nextVal !== prev[key]) {
        (app as unknown as Record<string, (val: T) => void>)[methodName](nextVal as T);
      }
    };

    dispatchIfPresent('pendingStorageGet', 'onPendingStorageGetPresent');
    dispatchIfPresent('pendingSessionStorageGet', 'onPendingSessionStorageGetPresent');
    dispatchIfPresent('pendingStorageSet', 'onPendingStorageSetPresent');
    dispatchIfPresent('pendingBrowserDownloadFile', 'onPendingBrowserDownloadFilePresent');
    dispatchIfPresent('pendingToastShow', 'onPendingToastShowPresent');
    dispatchIfPresent('pendingViewRender', 'onPendingViewRenderPresent');
  };

  (app as unknown as { pulse: (signal: string, value: unknown) => void }).pulse = (
    signal,
    value,
  ) => {
    pulsed.push({ signal, value });
  };

  return {
    app,
    getState: () => state,
    pulsed,
  };
}

test('schema and constants support logsCount, pendingLogsDownloadRequest, and all 5 toast locales', () => {
  for (const lang of SUPPORTED_LANGUAGES) {
    const entry = WORKSPACE_ENGINE_TOAST_BY_LANGUAGE[lang];
    assert.ok(entry.logsCleared.length > 0);
    assert.ok(entry.noLogs.length > 0);
    assert.ok(entry.logsDownloaded.length > 0);
    assert.equal(resolveWorkspaceEngineToast(lang, 'logsCleared'), entry.logsCleared);
    assert.equal(resolveWorkspaceEngineToast(lang, 'noLogs'), entry.noLogs);
    assert.equal(resolveWorkspaceEngineToast(lang, 'logsDownloaded'), entry.logsDownloaded);
  }

  assert.equal(
    workspaceEnginesStatusSchema.safeParse({
      indexedDbExists: false,
      pagesCount: 0,
      memoriesCount: 0,
      cacheModelsCount: 0,
      cacheModelNames: [],
      sessionKeysCount: 1,
      sessionBytes: 120,
      logsCount: 4,
      inspectedAt: 100,
    }).success,
    true,
  );

  assert.equal(
    workspaceEnginesStatusSchema.safeParse({
      indexedDbExists: false,
      pagesCount: 0,
      memoriesCount: 0,
      cacheModelsCount: 0,
      cacheModelNames: [],
      sessionKeysCount: 1,
      sessionBytes: 120,
      inspectedAt: 100,
    }).success,
    false,
  );

  assert.equal(
    workspaceAppBodySchema.safeParse({
      pendingLogsDownloadRequest: {
        filename: 'logs.txt',
        toastMessage: null,
        timestamp: 100,
      },
    }).success,
    true,
  );
  assert.equal(
    workspaceAppBodySchema.safeParse({ pendingLogsDownloadRequest: null }).success,
    true,
  );
});

test('download-logs fetches fresh session storage, merges engine/offscreen/page chronologically, and pulses browser.download-file', () => {
  const cleanup = installWorkspaceMockEnvironment({});
  try {
    const { app, getState, pulsed } = createHarness({
      language: 'en',
      storageEntries: {},
    });

    (app as unknown as { handleUtilityAction: (sig: { value: unknown }) => void }).handleUtilityAction({
      value: {
        type: 'download-logs',
        timestamp: 1_700_000_010_000,
      },
    });

    assert.deepEqual(getState().pendingLogsDownloadRequest, {
      filename: 'logs.txt',
      toastMessage: null,
      timestamp: 1_700_000_010_000,
    });

    const getCalls = pulsed.filter((entry) => entry.signal === StorageSignalType.GET);
    assert.equal(getCalls.length, 1);
    assert.deepEqual(getCalls[0]?.value, { all: true, area: 'session' });

    // Unrelated pending-slot clear (e.g., bookmark or local storage update) must NOT cancel in-flight download-logs
    const unrelatedClear = buildClearedWorkspacePendingSlotsPatch();
    assert.equal('pendingLogsDownloadRequest' in unrelatedClear, false);
    (app as unknown as { handleBookmarksPermission: (sig: { value: unknown }) => void }).handleBookmarksPermission({
      value: { granted: false },
    });
    assert.ok(getState().pendingLogsDownloadRequest, 'pendingLogsDownloadRequest must survive unrelated updates');

    const sessionEntries = createSampleSessionLogs();
    (app as unknown as { handleStorageGot: (sig: { value: unknown }) => void }).handleStorageGot({
      value: {
        all: true,
        area: 'session',
        entries: sessionEntries,
        timestamp: 1_700_000_010_050,
      },
    });

    assert.equal(getState().pendingLogsDownloadRequest, null);
    assert.equal(getState().enginesStatus?.logsCount, 4);

    const downloadCalls = pulsed.filter((entry) => entry.signal === BrowserSignalType.DOWNLOAD_FILE);
    assert.equal(downloadCalls.length, 1);
    const downloadPayload = downloadCalls[0]?.value as {
      filename: string;
      content: string;
      mimeType: string;
    };
    assert.equal(downloadPayload.filename, 'logs.txt');
    assert.equal(downloadPayload.mimeType, 'text/plain;charset=utf-8');

    const lines = downloadPayload.content.split('\n');
    assert.equal(lines.length, 4);
    assert.match(lines[0] ?? '', /10:00:01\.000  \[engine\]/);
    assert.match(lines[1] ?? '', /10:00:02\.000  \[offscreen\]/);
    assert.match(lines[2] ?? '', /10:00:03\.000  \[engine\]/);
    assert.match(lines[3] ?? '', /10:00:04\.000  \[page\]/);

    (app as unknown as { handleBrowserFileDownloaded: (sig: { value: unknown }) => void }).handleBrowserFileDownloaded({
      value: {
        downloaded: true,
        filename: downloadPayload.filename,
        timestamp: 1_700_000_010_080,
      },
    });

    const toastCalls = pulsed.filter((entry) => entry.signal === WorkspaceSignalType.TOAST_SHOW);
    assert.equal(toastCalls.length, 1);
    assert.deepEqual(toastCalls[0]?.value, {
      message: WORKSPACE_ENGINE_TOAST_BY_LANGUAGE.en.logsDownloaded,
    });
  } finally {
    cleanup();
  }
});

test('clear-logs persists cleared-at timestamp, sets logsCount to 0, filters pre-clear entries, and shows noLogs toast instead of empty download', () => {
  const cleanup = installWorkspaceMockEnvironment({});
  try {
    const clearTs = 1_700_000_003_500;
    const { app, getState, pulsed } = createHarness({
      language: 'es',
      storageEntries: {},
      enginesStatus: {
        indexedDbExists: false,
        pagesCount: 0,
        memoriesCount: 0,
        cacheModelsCount: 0,
        cacheModelNames: [],
        sessionKeysCount: 3,
        sessionBytes: 500,
        logsCount: 4,
        inspectedAt: 1_700_000_003_000,
      },
    });

    (app as unknown as { handleUtilityAction: (sig: { value: unknown }) => void }).handleUtilityAction({
      value: {
        type: 'clear-logs',
        timestamp: clearTs,
      },
    });

    assert.equal(getState().storageEntries?.[TELEMETRY_LOG_CLEARED_AT_STORAGE_KEY], clearTs);
    assert.equal(getState().enginesStatus?.logsCount, 0);

    const setCalls = pulsed.filter((entry) => entry.signal === StorageSignalType.SET);
    assert.equal(setCalls.length, 1);
    assert.deepEqual(setCalls[0]?.value, {
      entries: { [TELEMETRY_LOG_CLEARED_AT_STORAGE_KEY]: clearTs },
    });

    const getCalls = pulsed.filter((entry) => entry.signal === StorageSignalType.GET);
    assert.equal(getCalls.length, 1);
    assert.deepEqual(getCalls[0]?.value, { all: true, area: 'session' });

    const toastCalls = pulsed.filter((entry) => entry.signal === WorkspaceSignalType.TOAST_SHOW);
    assert.equal(toastCalls.length, 1);
    assert.deepEqual(toastCalls[0]?.value, {
      message: WORKSPACE_ENGINE_TOAST_BY_LANGUAGE.es.logsCleared,
    });

    const renderCalls = pulsed.filter((entry) => entry.signal === WorkspaceSignalType.RENDER);
    assert.equal(renderCalls.length, 1);
    assert.equal(
      (renderCalls[0]?.value as { enginesStatus?: { logsCount?: number } }).enginesStatus?.logsCount,
      0,
    );

    // Pre-clear entries (ts <= clearTs) stay filtered out even if still in session storage
    const preClearSession = {
      [`${TELEMETRY_LOG_STORAGE_KEY_PREFIX}engine`]: {
        scope: 'engine',
        updatedAt: 1_700_000_003_000,
        entries: [
          {
            ts: 1_700_000_001_000,
            seq: 1,
            scope: 'engine',
            line: '10:00:01.000  [engine] uca: nhiko stale-before-clear',
          },
          {
            ts: clearTs,
            seq: 2,
            scope: 'engine',
            line: '10:00:03.500  [engine] uca: nhiko boundary-equal-cleared-at',
          },
        ],
      },
    };

    (app as unknown as { handleStorageGot: (sig: { value: unknown }) => void }).handleStorageGot({
      value: { all: true, area: 'session', entries: preClearSession, timestamp: clearTs + 10 },
    });
    assert.equal(getState().enginesStatus?.logsCount, 0);

    // download-logs when logsCount === 0 shows noLogs toast and does NOT download an empty file
    (app as unknown as { handleUtilityAction: (sig: { value: unknown }) => void }).handleUtilityAction({
      value: {
        type: 'download-logs',
        timestamp: clearTs + 20,
      },
    });
    (app as unknown as { handleStorageGot: (sig: { value: unknown }) => void }).handleStorageGot({
      value: { all: true, area: 'session', entries: preClearSession, timestamp: clearTs + 30 },
    });

    assert.equal(getState().pendingLogsDownloadRequest, null);
    assert.equal(
      pulsed.filter((entry) => entry.signal === BrowserSignalType.DOWNLOAD_FILE).length,
      0,
    );
    const allToasts = pulsed.filter((entry) => entry.signal === WorkspaceSignalType.TOAST_SHOW);
    assert.equal(allToasts.length, 2);
    assert.deepEqual(allToasts[1]?.value, {
      message: WORKSPACE_ENGINE_TOAST_BY_LANGUAGE.es.noLogs,
    });

    // Post-clear entry (ts > clearTs) IS counted and exported
    const postClearSession = {
      [`${TELEMETRY_LOG_STORAGE_KEY_PREFIX}engine`]: {
        scope: 'engine',
        updatedAt: clearTs + 100,
        entries: [
          ...preClearSession[`${TELEMETRY_LOG_STORAGE_KEY_PREFIX}engine`].entries,
          {
            ts: clearTs + 100,
            seq: 3,
            scope: 'engine',
            line: '10:00:03.600  [engine] uca: nhiko fresh-after-clear',
          },
        ],
      },
    };
    (app as unknown as { handleUtilityAction: (sig: { value: unknown }) => void }).handleUtilityAction({
      value: {
        type: 'download-logs',
        timestamp: clearTs + 200,
      },
    });
    (app as unknown as { handleStorageGot: (sig: { value: unknown }) => void }).handleStorageGot({
      value: { all: true, area: 'session', entries: postClearSession, timestamp: clearTs + 210 },
    });

    assert.equal(getState().enginesStatus?.logsCount, 1);
    const downloads = pulsed.filter((entry) => entry.signal === BrowserSignalType.DOWNLOAD_FILE);
    assert.equal(downloads.length, 1);
    assert.equal(
      (downloads[0]?.value as { content: string }).content,
      '10:00:03.600  [engine] uca: nhiko fresh-after-clear',
    );
  } finally {
    cleanup();
  }
});

test('cold-boot race (session storage.got before local storage.got with logs-cleared-at) triggers single session re-read and corrects logsCount', () => {
  const sessionEntries = createSampleSessionLogs();
  const clearedAt = 1_700_000_002_500;

  // Step 1: session resolves before local arrives (body.storageEntries is undefined)
  let body: WorkspaceAppBody = {};
  const firstSessionPatch = buildWorkspaceStorageGotPatch(
    { all: true, area: 'session', entries: sessionEntries, timestamp: 1_700_000_005_000 },
    body,
  );
  assert.ok(firstSessionPatch);
  body = { ...body, ...firstSessionPatch };
  // Before local arrives, clearedAt defaulted to 0 so all 4 logs were counted
  assert.equal(body.enginesStatus?.logsCount, 4);

  // Step 2: local resolves with TELEMETRY_LOG_CLEARED_AT_STORAGE_KEY while body.storageEntries was undefined
  const localEntries = {
    [TELEMETRY_LOG_CLEARED_AT_STORAGE_KEY]: clearedAt,
  };
  const firstLocalPatch = buildWorkspaceStorageGotPatch(
    { all: true, area: 'local', entries: localEntries, timestamp: 1_700_000_005_010 },
    body,
  );
  assert.ok(firstLocalPatch);
  assert.deepEqual(firstLocalPatch.pendingSessionStorageGet?.area, 'session');
  assert.equal(firstLocalPatch.pendingSessionStorageGet?.all, true);
  body = { ...body, ...firstLocalPatch };

  // Step 3: recomputed session resolves with clearedAt now available in body.storageEntries
  const recomputedSessionPatch = buildWorkspaceStorageGotPatch(
    { all: true, area: 'session', entries: sessionEntries, timestamp: 1_700_000_005_020 },
    body,
  );
  assert.ok(recomputedSessionPatch);
  body = { ...body, ...recomputedSessionPatch };
  // Entries at 1000 and 2000 are <= 2500 (filtered out); entries at 3000 and 4000 remain -> logsCount = 2
  assert.equal(body.enginesStatus?.logsCount, 2);

  // Step 4: subsequent local storage.got does NOT trigger another session re-read (zero loop)
  const secondLocalPatch = buildWorkspaceStorageGotPatch(
    { all: true, area: 'local', entries: localEntries, timestamp: 1_700_000_005_030 },
    body,
  );
  assert.ok(secondLocalPatch);
  assert.equal(secondLocalPatch.pendingSessionStorageGet, null);
});

test('handleClearPendingError clears stale pendingLogsDownloadRequest on storage.error', () => {
  const cleanup = installWorkspaceMockEnvironment({});
  try {
    const { app, getState, pulsed } = createHarness({
      language: 'en',
      storageEntries: {},
    });

    (app as unknown as { handleUtilityAction: (sig: { value: unknown }) => void }).handleUtilityAction({
      value: {
        type: 'download-logs',
        timestamp: 1_700_000_010_000,
      },
    });
    assert.ok(getState().pendingLogsDownloadRequest);

    (app as unknown as { handleClearPendingError: (sig: { value: unknown }) => void }).handleClearPendingError({
      value: { message: 'session read failed' },
    });
    assert.equal(getState().pendingLogsDownloadRequest, null);

    // Subsequent unrelated session storage.got (e.g. inspect-engines) must not trigger download
    (app as unknown as { handleStorageGot: (sig: { value: unknown }) => void }).handleStorageGot({
      value: {
        all: true,
        area: 'session',
        entries: createSampleSessionLogs(),
        timestamp: 1_700_000_011_000,
      },
    });
    assert.equal(
      pulsed.filter((entry) => entry.signal === BrowserSignalType.DOWNLOAD_FILE).length,
      0,
    );
  } finally {
    cleanup();
  }
});

test('buildWorkspaceUtilityActionPatch preserves default filename logs.txt when omitted', () => {
  const patch = buildWorkspaceUtilityActionPatch(
    { type: 'download-logs', timestamp: 1234 },
    {},
  );
  assert.deepEqual(patch.pendingLogsDownloadRequest, {
    filename: 'logs.txt',
    toastMessage: null,
    timestamp: 1234,
  });
  assert.deepEqual(patch.pendingSessionStorageGet, {
    all: true,
    area: 'session',
    timestamp: 1234,
  });
});

test('WorkspaceAppUca innervated on EventTarget bus executes download-logs and clear-logs end-to-end via real @onDispositionPresent decorators', async () => {
  const sessionEntries = createSampleSessionLogs();
  const cleanup = installWorkspaceMockEnvironment({
    localEntries: {},
    sessionEntries,
  });
  const bus = new EventTarget();
  const app = new WorkspaceAppUca();
  const storageSetCalls: Array<{ entries?: Record<string, unknown> }> = [];
  const downloadCalls: Array<{ filename?: string; content?: string; mimeType?: string }> = [];
  const toastCalls: Array<{ message?: string }> = [];
  const renderCalls: Array<{ enginesStatus?: { logsCount?: number } }> = [];

  bus.addEventListener(StorageSignalType.SET, (event) => {
    const detail = (event as CustomEvent<{ value?: { entries?: Record<string, unknown> } }>).detail;
    if (detail?.value) {
      storageSetCalls.push(detail.value);
    }
  });
  bus.addEventListener(BrowserSignalType.DOWNLOAD_FILE, (event) => {
    const detail = (
      event as CustomEvent<{ value?: { filename?: string; content?: string; mimeType?: string } }>
    ).detail;
    if (detail?.value) {
      downloadCalls.push(detail.value);
    }
  });
  bus.addEventListener(WorkspaceSignalType.TOAST_SHOW, (event) => {
    const detail = (event as CustomEvent<{ value?: { message?: string } }>).detail;
    if (detail?.value) {
      toastCalls.push(detail.value);
    }
  });
  bus.addEventListener(WorkspaceSignalType.RENDER, (event) => {
    const detail = (
      event as CustomEvent<{ value?: { enginesStatus?: { logsCount?: number } } }>
    ).detail;
    if (detail?.value) {
      renderCalls.push(detail.value);
    }
  });

  try {
    app.innervate(bus);
    await new Promise((resolve) => setTimeout(resolve, 30));

    // Verify initial logsCount computed from session storage via real PageStorage
    const latestInitialRender = renderCalls[renderCalls.length - 1];
    assert.equal(latestInitialRender?.enginesStatus?.logsCount, 4);

    // Emit download-logs utility action via bus
    bus.dispatchEvent(
      new CustomEvent(WorkspaceSignalType.UTILITY_ACTION, {
        detail: {
          source: 'NhikoWorkspace:workspace',
          property: WorkspaceSignalType.UTILITY_ACTION,
          value: {
            type: 'download-logs',
            filename: 'logs.txt',
            toastMessage: 'Exported custom toast',
            timestamp: 1_700_000_010_000,
          },
          timestamp: Date.now(),
        },
        bubbles: true,
      }),
    );

    await new Promise((resolve) => setTimeout(resolve, 30));
    assert.equal(downloadCalls.length, 1);
    assert.equal(downloadCalls[0]?.filename, 'logs.txt');
    assert.equal(downloadCalls[0]?.mimeType, 'text/plain;charset=utf-8');
    assert.equal(downloadCalls[0]?.content?.split('\n').length, 4);

    // Emit clear-logs utility action via bus
    const clearTs = 1_700_000_010_500;
    bus.dispatchEvent(
      new CustomEvent(WorkspaceSignalType.UTILITY_ACTION, {
        detail: {
          source: 'NhikoWorkspace:workspace',
          property: WorkspaceSignalType.UTILITY_ACTION,
          value: {
            type: 'clear-logs',
            timestamp: clearTs,
          },
          timestamp: Date.now(),
        },
        bubbles: true,
      }),
    );

    await new Promise((resolve) => setTimeout(resolve, 30));
    assert.equal(storageSetCalls.length, 1);
    assert.deepEqual(storageSetCalls[0]?.entries, {
      [TELEMETRY_LOG_CLEARED_AT_STORAGE_KEY]: clearTs,
    });
    assert.equal(renderCalls[renderCalls.length - 1]?.enginesStatus?.logsCount, 0);
    assert.ok(toastCalls.some((t) => t.message === 'Exported custom toast'));
    assert.ok(
      toastCalls.some((t) => t.message === WORKSPACE_ENGINE_TOAST_BY_LANGUAGE.es.logsCleared),
    );
  } finally {
    app.denervate();
    cleanup();
  }
});
