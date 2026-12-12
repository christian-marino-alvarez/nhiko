export const BOOKMARKS_CAPABILITY_ID = 'bookmarks';
export const ENGINE_BOOKMARKS_CAPABILITY_ID = 'engine-bookmarks';
export const PAGES_BOOKMARKS_CAPABILITY_ID = 'pages-bookmarks';

export const BOOKMARKS_PERMISSION_NAME = 'bookmarks';
export const BOOKMARKS_OTHER_FOLDER_ID = '2';
export const DEFAULT_BOOKMARKS_LANGUAGE = 'es';

export const BOOKMARKS_FOLDER_ID_STORAGE_KEY = 'nhiko:bookmarks:folder-id';
export const BOOKMARKS_USER_PROPERTIES_KEY = 'nhiko:user-data:properties';

export const BOOKMARKS_FOLDER_TITLES_BY_LANGUAGE = {
  es: 'Nhiko · Mis pisos',
  en: 'Nhiko · Saved Homes',
  fr: 'Nhiko · Mes biens',
  de: 'Nhiko · Gemerkte Wohnungen',
  ja: 'Nhiko · 保存済み物件',
} as const;

export const SignalType = {
  CHECK_PERMISSION: 'bookmarks.check-permission',
  REQUEST_PERMISSION: 'bookmarks.request-permission',
  LIST: 'bookmarks.list',
  SYNC_PROPERTIES: 'bookmarks.sync-properties',
  UPSERT: 'bookmarks.upsert',
  REMOVE: 'bookmarks.remove',
  PERMISSION: 'bookmarks.permission',
  LISTED: 'bookmarks.listed',
  SYNCED: 'bookmarks.synced',
  UPSERTED: 'bookmarks.upserted',
  REMOVED: 'bookmarks.removed',
  CHANGED: 'bookmarks.changed',
  ERROR: 'bookmarks.error',
} as const;

export const DataType = {
  BODY: 'bookmarks.body',
  CHECK_PERMISSION: 'bookmarks.check-permission.payload',
  REQUEST_PERMISSION: 'bookmarks.request-permission.payload',
  LIST: 'bookmarks.list.payload',
  SYNC_PROPERTIES: 'bookmarks.sync-properties.payload',
  UPSERT: 'bookmarks.upsert.payload',
  REMOVE: 'bookmarks.remove.payload',
  PERMISSION: 'bookmarks.permission.payload',
  LISTED: 'bookmarks.listed.payload',
  SYNCED: 'bookmarks.synced.payload',
  UPSERTED: 'bookmarks.upserted.payload',
  REMOVED: 'bookmarks.removed.payload',
  CHANGED: 'bookmarks.changed.payload',
  ERROR: 'bookmarks.error.payload',
} as const;

export const DEFAULT_BOOKMARKS_BODY = {
  granted: false,
  folderId: null,
  items: [],
  lastSyncedAt: null,
  pendingPermission: null,
  pendingListed: null,
  pendingSynced: null,
  pendingUpserted: null,
  pendingRemoved: null,
  pendingChanged: null,
  pendingError: null,
};
