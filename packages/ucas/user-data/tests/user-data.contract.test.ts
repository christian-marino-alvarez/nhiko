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
import type { UserDataSnapshot } from '../src/types.mts';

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
  run: (store: Record<string, unknown>) => Promise<void>,
): Promise<void> {
  const localStore: Record<string, unknown> = { ...initialLocal };
  const sessionStore: Record<string, unknown> = {};
  const previousChrome = (globalThis as { chrome?: unknown }).chrome;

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
        addListener: () => {},
        removeListener: () => {},
      },
    },
  };

  return run(localStore).finally(() => {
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

test('userDataSaveInputSchema documents singleton profile and canonical English name key', () => {
  const idDesc = userDataSaveInputSchema.shape.id.description ?? '';
  const dataJsonDesc = userDataSaveInputSchema.shape.dataJson.description ?? '';

  assert.ok(idDesc.includes('requirements and profile'));
  assert.ok(dataJsonDesc.includes('collection "profile"'));
  assert.ok(dataJsonDesc.includes('canonical English key "name"'));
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
