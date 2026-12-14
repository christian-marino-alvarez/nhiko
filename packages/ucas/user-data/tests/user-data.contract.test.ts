import assert from 'node:assert/strict';
import test from 'node:test';
import { SignalType as CommunicationSignalType } from '@nhiko/capability-communication/engine';
import {
  SignalType as UserDataSignalType,
  USER_DATA_PROFILE_COLLECTION,
  USER_DATA_PROFILE_NAME_ALIAS_KEYS,
  USER_DATA_REQUIREMENTS_COLLECTION,
  USER_DATA_STORAGE_EVENTS,
  USER_DATA_STORAGE_PREFIX,
} from '../src/constants.mts';
import { EngineUserDataUca } from '../src/engine/index.mts';
import { userDataSaveInputSchema } from '../src/schema.mts';
import type { UserDataError, UserDataEvent, UserDataSnapshot } from '../src/types.mts';

const REQUIREMENTS_KEY = `${USER_DATA_STORAGE_PREFIX}${USER_DATA_REQUIREMENTS_COLLECTION}`;
const PROFILE_KEY = `${USER_DATA_STORAGE_PREFIX}${USER_DATA_PROFILE_COLLECTION}`;

function emitSignal(
  uca: { target?: EventTarget },
  property: string,
  value: unknown,
  source = 'test',
): void {
  uca.target?.dispatchEvent(
    new CustomEvent(property, {
      detail: { source, property, value, timestamp: Date.now() },
      bubbles: true,
    }),
  );
}

function listenSignal<T = unknown>(
  uca: { target?: EventTarget },
  property: string,
  handler: (value: T) => void,
): void {
  uca.target?.addEventListener(property, (event) => {
    const detail = (event as CustomEvent<{ value?: T }>).detail;
    if (detail && 'value' in detail) {
      handler(detail.value as T);
    }
  });
}

function withMockChromeStorage(
  initialLocal: Record<string, unknown>,
  run: (
    store: Record<string, unknown>,
    emitExternalChange: (key: string, oldValue: unknown, newValue: unknown) => void,
  ) => Promise<void>,
): Promise<void> {
  const localStore: Record<string, unknown> = { ...initialLocal };
  const sessionStore: Record<string, unknown> = {};
  const previousChrome = (globalThis as { chrome?: unknown }).chrome;
  const changeListeners = new Set<
    (changes: Record<string, { oldValue?: unknown; newValue?: unknown }>, areaName: string) => void
  >();

  const createArea = (backing: Record<string, unknown>) => ({
    get: async (keys?: string | string[] | Record<string, unknown> | null) => {
      const result: Record<string, unknown> = {};
      if (Array.isArray(keys)) {
        for (const key of keys) {
          if (key in backing) {
            result[key] = backing[key];
          }
        }
      } else if (typeof keys === 'string') {
        if (keys in backing) {
          result[keys] = backing[keys];
        }
      } else {
        Object.assign(result, backing);
      }
      return result;
    },
    set: async (items: Record<string, unknown>) => {
      Object.assign(backing, items);
    },
    remove: async (keys: string | string[]) => {
      const list = Array.isArray(keys) ? keys : [keys];
      for (const key of list) {
        delete backing[key];
      }
    },
    clear: async () => {
      for (const key of Object.keys(backing)) {
        delete backing[key];
      }
    },
  });

  (globalThis as { chrome?: unknown }).chrome = {
    storage: {
      local: createArea(localStore),
      session: {
        ...createArea(sessionStore),
        setAccessLevel: async () => {},
      },
      onChanged: {
        addListener: (
          listener: (
            changes: Record<string, { oldValue?: unknown; newValue?: unknown }>,
            areaName: string,
          ) => void,
        ) => {
          changeListeners.add(listener);
        },
        removeListener: (
          listener: (
            changes: Record<string, { oldValue?: unknown; newValue?: unknown }>,
            areaName: string,
          ) => void,
        ) => {
          changeListeners.delete(listener);
        },
      },
    },
  };

  const emitExternalChange = (key: string, oldValue: unknown, newValue: unknown): void => {
    for (const listener of changeListeners) {
      listener({ [key]: { oldValue, newValue } }, 'local');
    }
  };

  return run(localStore, emitExternalChange).finally(() => {
    if (previousChrome === undefined) {
      delete (globalThis as { chrome?: unknown }).chrome;
    } else {
      (globalThis as { chrome?: unknown }).chrome = previousChrome;
    }
  });
}

async function flushAsync(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 25));
}

test('userDataSaveInputSchema documents preferred data object, singleton profile, and canonical English name key', () => {
  const idDesc = userDataSaveInputSchema.shape.id.description ?? '';
  const dataDesc = userDataSaveInputSchema.shape.data.description ?? '';
  const dataJsonDesc = userDataSaveInputSchema.shape.dataJson.description ?? '';

  assert.ok(idDesc.includes('requirements and profile'));
  assert.ok(dataDesc.includes('preferred inside tool argsJson'));
  assert.ok(dataDesc.includes('collection "profile"'));
  assert.ok(dataDesc.includes('canonical English key "name"'));
  assert.ok(dataJsonDesc.includes('Optional legacy JSON-encoded object string'));
  assert.deepEqual(USER_DATA_PROFILE_NAME_ALIAS_KEYS, [
    'name',
    'userName',
    'fullName',
    'firstName',
    'displayName',
  ]);
});

test('Boot hydration unwraps legacy nested profile record to top-level profile.name in user-data.snapshot', async () => {
  await withMockChromeStorage(
    {
      [REQUIREMENTS_KEY]: { operation: 'buy', zones: ['Madrid'] },
      [PROFILE_KEY]: { user_profile: { name: 'Christian', updatedAt: 1 } },
    },
    async () => {
      const userData = new EngineUserDataUca();
      const snapshots: UserDataSnapshot[] = [];
      const commSnapshots: UserDataSnapshot[] = [];

      userData.innervate();
      listenSignal<UserDataSnapshot>(userData, UserDataSignalType.SNAPSHOT, (snap) =>
        snapshots.push(snap),
      );
      listenSignal<{ event?: string; value?: UserDataSnapshot }>(
        userData,
        CommunicationSignalType.SET,
        (payload) => {
          if (payload?.event === USER_DATA_STORAGE_EVENTS.USER_DATA_SNAPSHOT && payload.value) {
            commSnapshots.push(payload.value);
          }
        },
      );

      await flushAsync();

      assert.equal(snapshots.length, 1);
      assert.equal(snapshots[0].profile?.name, 'Christian');
      assert.equal(snapshots[0].requirements?.operation, 'buy');
      assert.equal(commSnapshots.length, 1);
      assert.equal(commSnapshots[0].profile?.name, 'Christian');

      userData.denervate();
    },
  );
});

test('Boot hydration and save_user_data normalize English alias keys (userName/firstName) to canonical profile.name', async () => {
  await withMockChromeStorage(
    {
      [REQUIREMENTS_KEY]: null,
      [PROFILE_KEY]: { userName: 'Christian' },
    },
    async (localStore) => {
      const userData = new EngineUserDataUca();
      const snapshots: UserDataSnapshot[] = [];

      userData.innervate();
      listenSignal<UserDataSnapshot>(userData, UserDataSignalType.SNAPSHOT, (snap) =>
        snapshots.push(snap),
      );

      await flushAsync();

      // 1) Boot hydration with alias { userName: 'Christian' }
      assert.equal(snapshots.length, 1);
      assert.equal(snapshots[0].profile?.name, 'Christian');

      // 2) save_user_data with alias { userName: 'Christian' } (even if id is passed) writes canonical name
      localStore[PROFILE_KEY] = null;
      emitSignal(userData, UserDataSignalType.SAVE, {
        callId: 'save-alias-1',
        collection: USER_DATA_PROFILE_COLLECTION,
        id: 'user_profile',
        dataJson: JSON.stringify({ userName: 'Christian' }),
        merge: true,
      });
      await flushAsync();

      const writtenProfile = localStore[PROFILE_KEY] as Record<string, unknown>;
      assert.equal(writtenProfile.name, 'Christian');
      assert.equal(writtenProfile.id, undefined);
      assert.equal(snapshots.length, 2);
      assert.equal(snapshots[1].profile?.name, 'Christian');

      // 3) save_user_data merge: true onto legacy nested record preserves flat name when new payload has no name
      localStore[PROFILE_KEY] = { user_profile: { firstName: 'Ana', updatedAt: 1 } };
      emitSignal(userData, UserDataSignalType.SAVE, {
        callId: 'save-merge-legacy',
        collection: USER_DATA_PROFILE_COLLECTION,
        data: { locale: 'es' },
        merge: true,
      });
      await flushAsync();

      const mergedProfile = localStore[PROFILE_KEY] as Record<string, unknown>;
      assert.equal(mergedProfile.name, 'Ana');
      assert.equal(mergedProfile.locale, 'es');
      assert.equal(snapshots.length, 3);
      assert.equal(snapshots[2].profile?.name, 'Ana');

      userData.denervate();
    },
  );
});

test('Explicit top-level profile.name takes precedence over legacy nested records on hydration and save', async () => {
  await withMockChromeStorage(
    {
      [REQUIREMENTS_KEY]: null,
      [PROFILE_KEY]: { user_profile: { name: 'Old' }, name: 'New' },
    },
    async (localStore) => {
      const userData = new EngineUserDataUca();
      const snapshots: UserDataSnapshot[] = [];

      userData.innervate();
      listenSignal<UserDataSnapshot>(userData, UserDataSignalType.SNAPSHOT, (snap) =>
        snapshots.push(snap),
      );

      await flushAsync();

      // Boot hydration: top-level name 'New' wins over nested 'Old'
      assert.equal(snapshots.length, 1);
      assert.equal(snapshots[0].profile?.name, 'New');

      // Save: incoming top-level name 'Updated' overwrites legacy nested 'Old'
      localStore[PROFILE_KEY] = { user_profile: { name: 'Old' } };
      emitSignal(userData, UserDataSignalType.SAVE, {
        callId: 'save-override-1',
        collection: USER_DATA_PROFILE_COLLECTION,
        data: { name: 'Updated' },
        merge: true,
      });
      await flushAsync();

      const savedProfile = localStore[PROFILE_KEY] as Record<string, unknown>;
      assert.equal(savedProfile.name, 'Updated');
      assert.equal(snapshots.length, 2);
      assert.equal(snapshots[1].profile?.name, 'Updated');

      userData.denervate();
    },
  );
});

test('save_user_data persists structured data object fields cleanly without double-escaping', async () => {
  await withMockChromeStorage({}, async (localStore) => {
    const userData = new EngineUserDataUca();
    const snapshots: UserDataSnapshot[] = [];
    const errors: UserDataError[] = [];

    userData.innervate();
    listenSignal<UserDataSnapshot>(userData, UserDataSignalType.SNAPSHOT, (snap) =>
      snapshots.push(snap),
    );
    listenSignal<UserDataError>(userData, UserDataSignalType.ERROR, (err) => errors.push(err));
    await flushAsync();

    emitSignal(userData, UserDataSignalType.SAVE, {
      callId: 'save-data-obj-1',
      collection: USER_DATA_REQUIREMENTS_COLLECTION,
      data: {
        zones: ['Getxo'],
        minRooms: 3,
        minBathrooms: 2,
        minPrice: 200000,
        maxPrice: 450000,
      },
      merge: true,
    });
    await flushAsync();

    assert.equal(errors.length, 0);
    const written = localStore[REQUIREMENTS_KEY] as Record<string, unknown>;
    assert.deepEqual(written.zones, ['Getxo']);
    assert.equal(written.minRooms, 3);
    assert.equal(written.minBathrooms, 2);
    assert.equal(written.minPrice, 200000);
    assert.equal(written.maxPrice, 450000);
    assert.equal(snapshots.length, 2);
    assert.deepEqual(snapshots[1].requirements?.zones, ['Getxo']);

    userData.denervate();
  });
});

test('save_user_data recovers flat top-level fields when data and dataJson are omitted', async () => {
  await withMockChromeStorage({}, async (localStore) => {
    const userData = new EngineUserDataUca();
    const snapshots: UserDataSnapshot[] = [];
    const errors: UserDataError[] = [];

    userData.innervate();
    listenSignal<UserDataSnapshot>(userData, UserDataSignalType.SNAPSHOT, (snap) =>
      snapshots.push(snap),
    );
    listenSignal<UserDataError>(userData, UserDataSignalType.ERROR, (err) => errors.push(err));
    await flushAsync();

    emitSignal(userData, UserDataSignalType.SAVE, {
      callId: 'save-flat-1',
      collection: USER_DATA_REQUIREMENTS_COLLECTION,
      zones: ['Portugalete'],
      minRooms: 3,
      minBathrooms: 2,
    });
    await flushAsync();

    assert.equal(errors.length, 0);
    const written = localStore[REQUIREMENTS_KEY] as Record<string, unknown>;
    assert.deepEqual(written.zones, ['Portugalete']);
    assert.equal(written.minRooms, 3);
    assert.equal(written.minBathrooms, 2);
    assert.equal(written.callId, undefined);
    assert.equal(written.collection, undefined);
    assert.equal(snapshots.length, 2);
    assert.deepEqual(snapshots[1].requirements?.zones, ['Portugalete']);

    userData.denervate();
  });
});

test('save_user_data emits user-data.error and avoids writing to storage on malformed dataJson', async () => {
  await withMockChromeStorage({}, async (localStore) => {
    const userData = new EngineUserDataUca();
    const errors: UserDataError[] = [];
    const commErrors: UserDataError[] = [];

    userData.innervate();
    listenSignal<UserDataError>(userData, UserDataSignalType.ERROR, (err) => errors.push(err));
    listenSignal<{ event?: string; value?: UserDataError }>(
      userData,
      CommunicationSignalType.SET,
      (payload) => {
        if (payload?.event === USER_DATA_STORAGE_EVENTS.USER_DATA_ERROR && payload.value) {
          commErrors.push(payload.value);
        }
      },
    );
    await flushAsync();

    emitSignal(userData, UserDataSignalType.SAVE, {
      callId: 'save-bad-json-1',
      collection: USER_DATA_REQUIREMENTS_COLLECTION,
      dataJson: '{bad',
    });
    await flushAsync();

    assert.equal(errors.length, 1);
    assert.equal(errors[0].operation, 'save_user_data');
    assert.equal(errors[0].callId, 'save-bad-json-1');
    assert.ok(errors[0].message.includes('Invalid dataJson'));
    assert.equal(commErrors.length, 1);
    assert.equal(localStore[REQUIREMENTS_KEY], undefined);

    userData.denervate();
  });
});

test('save_user_data emits user-data.error and refuses empty payloads instead of writing { updatedAt }', async () => {
  await withMockChromeStorage({}, async (localStore) => {
    const userData = new EngineUserDataUca();
    const errors: UserDataError[] = [];

    userData.innervate();
    listenSignal<UserDataError>(userData, UserDataSignalType.ERROR, (err) => errors.push(err));
    await flushAsync();

    emitSignal(userData, UserDataSignalType.SAVE, {
      callId: 'save-empty-profile',
      collection: USER_DATA_PROFILE_COLLECTION,
    });
    await flushAsync();

    assert.equal(errors.length, 1);
    assert.equal(errors[0].callId, 'save-empty-profile');
    assert.ok(errors[0].message.includes('requires at least one field'));
    assert.equal(localStore[PROFILE_KEY], undefined);

    emitSignal(userData, UserDataSignalType.SAVE, {
      callId: 'save-empty-reqs',
      collection: USER_DATA_REQUIREMENTS_COLLECTION,
      data: {},
    });
    await flushAsync();

    assert.equal(errors.length, 2);
    assert.equal(errors[1].callId, 'save-empty-reqs');
    assert.ok(errors[1].message.includes('requires at least one field'));
    assert.equal(localStore[REQUIREMENTS_KEY], undefined);

    userData.denervate();
  });
});

test('External storage.changed on requirements/profile emits user-data.event (user) and refreshes user-data.snapshot across edits and removals', async () => {
  await withMockChromeStorage(
    {
      [REQUIREMENTS_KEY]: { operation: 'buy', zones: ['Bilbao'] },
      [PROFILE_KEY]: { name: 'Christian', updatedAt: 1 },
    },
    async (localStore, emitExternalChange) => {
      const userData = new EngineUserDataUca();
      const events: UserDataEvent[] = [];
      const snapshots: UserDataSnapshot[] = [];

      userData.innervate();
      listenSignal<UserDataEvent>(userData, UserDataSignalType.EVENT, (evt) => events.push(evt));
      listenSignal<UserDataSnapshot>(userData, UserDataSignalType.SNAPSHOT, (snap) =>
        snapshots.push(snap),
      );
      await flushAsync();

      assert.equal(snapshots.length, 1);
      assert.deepEqual(snapshots[0].requirements?.zones, ['Bilbao']);
      assert.equal(snapshots[0].profile?.name, 'Christian');

      // 1) External modification of requirements
      const prevReqs = localStore[REQUIREMENTS_KEY];
      localStore[REQUIREMENTS_KEY] = { operation: 'buy', zones: ['Portugalete'], minRooms: 3 };
      emitExternalChange(REQUIREMENTS_KEY, prevReqs, localStore[REQUIREMENTS_KEY]);
      await flushAsync();

      assert.equal(events.length, 1);
      assert.equal(events[0].origin, 'user');
      assert.equal(events[0].collection, USER_DATA_REQUIREMENTS_COLLECTION);
      assert.equal(snapshots.length, 2);
      assert.deepEqual(snapshots[1].requirements?.zones, ['Portugalete']);
      assert.equal(snapshots[1].requirements?.minRooms, 3);
      assert.equal(snapshots[1].profile?.name, 'Christian');

      // 2) External removal of requirements & profile
      const removedReqs = localStore[REQUIREMENTS_KEY];
      delete localStore[REQUIREMENTS_KEY];
      emitExternalChange(REQUIREMENTS_KEY, removedReqs, undefined);
      await flushAsync();

      assert.equal(events.length, 2);
      assert.equal(events[1].origin, 'user');
      assert.equal(events[1].collection, USER_DATA_REQUIREMENTS_COLLECTION);
      assert.equal(snapshots.length, 3);
      assert.equal(snapshots[2].requirements, null);

      const removedProfile = localStore[PROFILE_KEY];
      delete localStore[PROFILE_KEY];
      emitExternalChange(PROFILE_KEY, removedProfile, undefined);
      await flushAsync();

      assert.equal(events.length, 3);
      assert.equal(events[2].origin, 'user');
      assert.equal(events[2].collection, USER_DATA_PROFILE_COLLECTION);
      assert.equal(snapshots.length, 4);
      assert.equal(snapshots[3].profile, null);

      userData.denervate();
    },
  );
});
