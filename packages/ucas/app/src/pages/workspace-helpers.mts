import { SIDE_PANEL_USER_PROPERTIES_KEY } from '@nhiko/capability-side-panel/constants';
import { normalizePropertyNoteItems } from '@nhiko/capability-side-panel/helpers';
import { workspaceTabSchema } from '@nhiko/uca-workspace/schema';
import type {
  WorkspaceAppointmentAction,
  WorkspaceBookmarksAction,
  WorkspaceHistoryAction,
  WorkspaceProfileAction,
  WorkspacePropertyAction,
  WorkspaceTab,
} from '@nhiko/uca-workspace/types';
import { WORKSPACE_VALID_TABS } from '../constants.mjs';
import type {
  WorkspaceAppBody,
  WorkspaceBookmarksState,
  WorkspaceEnginesStatus,
  WorkspacePendingViewRender,
} from '../types.mjs';

export const WORKSPACE_PROPERTIES_KEY = SIDE_PANEL_USER_PROPERTIES_KEY;
export const WORKSPACE_APPOINTMENTS_KEY = 'nhiko:user-data:appointments';
export const WORKSPACE_PROFILE_KEY = 'nhiko:user-data:profile';
export const WORKSPACE_REQUIREMENTS_KEY = 'nhiko:user-data:requirements';
export const WORKSPACE_NAVIGATION_SESSION_KEY = 'nhiko:navigation:session';
export const WORKSPACE_SIDE_PANEL_STATE_KEY = 'nhiko:side-panel:state';
export const WORKSPACE_SESSION_MEMORY_KEY = 'nhiko.assistant.session.memory';
export const WORKSPACE_DEFAULT_LANGUAGE = 'es';

type CollectionShape = 'array' | 'items' | 'map';

interface CollectionData {
  shape: CollectionShape;
  records: Array<Record<string, unknown>>;
}

export interface PropertyMutationResult {
  entries: Record<string, unknown>;
  removedPropertyUrl?: string;
}

export type ProfileMutationResult =
  | { kind: 'set'; entries: Record<string, unknown> }
  | { kind: 'remove'; keys: string[] };

export function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function readCollectionData(raw: unknown): CollectionData {
  let shape: CollectionShape = 'array';
  let records: Array<Record<string, unknown>> = [];
  if (Array.isArray(raw)) {
    shape = 'array';
    records = raw.filter(isPlainRecord);
  }
  if (isPlainRecord(raw) && Array.isArray(raw.items)) {
    shape = 'items';
    records = raw.items.filter(isPlainRecord);
  }
  if (isPlainRecord(raw) && !Array.isArray(raw.items)) {
    shape = 'map';
    records = Object.entries(raw)
      .filter(([, entry]) => isPlainRecord(entry))
      .map(([id, entry]) => ({
        id,
        ...(entry as Record<string, unknown>),
      }));
  }
  return { shape, records };
}

function packCollectionData(
  shape: CollectionShape,
  records: Array<Record<string, unknown>>,
  existingRaw: unknown,
): unknown {
  let packed: unknown = records;
  switch (shape) {
    case 'items': {
      const base = isPlainRecord(existingRaw) ? existingRaw : {};
      packed = { ...base, items: records };
      break;
    }
    case 'map': {
      const map: Record<string, Record<string, unknown>> = {};
      for (const record of records) {
        const key = typeof record.id === 'string' && record.id ? record.id : `item_${Date.now()}`;
        map[key] = record;
      }
      packed = map;
      break;
    }
    default: {
      packed = records;
      break;
    }
  }
  return packed;
}

function formatNotesPreview(noteItems: Array<{ text: string }>): string {
  return noteItems
    .map((item) => item.text.trim())
    .filter((text) => text.length > 0)
    .join(' · ');
}

function applyPropertyRate(
  record: Record<string, unknown>,
  action: WorkspacePropertyAction,
  now: number,
): Record<string, unknown> {
  let nextRecord = record;
  if (record.id === action.propertyId) {
    nextRecord = {
      ...record,
      rating: action.rating ?? null,
      updatedAt: now,
    };
  }
  return nextRecord;
}

function applyPropertyAddNote(
  record: Record<string, unknown>,
  action: WorkspacePropertyAction,
  now: number,
): Record<string, unknown> {
  let nextRecord = record;
  const noteText = typeof action.noteText === 'string' ? action.noteText.trim() : '';
  if (record.id === action.propertyId && noteText.length > 0) {
    const legacyNotes = typeof record.notes === 'string' ? record.notes : undefined;
    const existing = normalizePropertyNoteItems(legacyNotes, record.noteItems);
    const noteId = action.noteId || `note_${now}`;
    const noteTag = action.noteTag || 'general';
    const nextNotes = [
      ...existing,
      {
        id: noteId,
        tag: noteTag,
        origin: 'user' as const,
        text: noteText,
        createdAt: now,
      },
    ];
    const preview = formatNotesPreview(nextNotes);
    nextRecord = {
      ...record,
      noteItems: nextNotes,
      notes: preview,
      updatedAt: now,
    };
  }
  return nextRecord;
}

function applyPropertyDeleteNote(
  record: Record<string, unknown>,
  action: WorkspacePropertyAction,
  now: number,
): Record<string, unknown> {
  let nextRecord = record;
  if (record.id === action.propertyId && action.noteId) {
    const legacyNotes = typeof record.notes === 'string' ? record.notes : undefined;
    const existing = normalizePropertyNoteItems(legacyNotes, record.noteItems);
    const nextNotes = existing.filter((item) => item.id !== action.noteId);
    const preview = formatNotesPreview(nextNotes);
    nextRecord = {
      ...record,
      noteItems: nextNotes,
      notes: preview,
      updatedAt: now,
    };
  }
  return nextRecord;
}

function findRemovedPropertyUrl(
  records: Array<Record<string, unknown>>,
  propertyId: string,
): string | undefined {
  const target = records.find((record) => record.id === propertyId);
  let url: string | undefined;
  if (target && typeof target.url === 'string' && target.url) {
    url = target.url;
  }
  return url;
}

export function resolveWorkspaceLanguage(storageEntries?: Record<string, unknown>): string {
  let language = WORKSPACE_DEFAULT_LANGUAGE;
  const panelState = storageEntries?.[WORKSPACE_SIDE_PANEL_STATE_KEY];
  if (isPlainRecord(panelState) && typeof panelState.language === 'string' && panelState.language) {
    language = panelState.language;
  }
  return language;
}

export function extractStorageEntriesFromGot(raw: unknown): Record<string, unknown> | null {
  let entries: Record<string, unknown> | null = null;
  const payload = isPlainRecord(raw) ? raw : null;
  if (payload && isPlainRecord(payload.entries)) {
    entries = payload.entries;
  }
  if (!entries && payload && typeof payload.key === 'string') {
    entries = { [payload.key]: payload.value };
  }
  return entries;
}

export function extractBookmarksSyncProperties(
  storageEntries: Record<string, unknown> | undefined,
): Array<{
  id: string;
  title: string;
  url: string;
  portal?: string;
  zone?: string;
  price?: number;
}> {
  const raw = storageEntries?.[WORKSPACE_PROPERTIES_KEY];
  const collection = readCollectionData(raw);
  const properties: Array<{
    id: string;
    title: string;
    url: string;
    portal?: string;
    zone?: string;
    price?: number;
  }> = [];
  for (const record of collection.records) {
    const id = typeof record.id === 'string' ? record.id : '';
    const url = typeof record.url === 'string' ? record.url : '';
    if (id && url) {
      const title =
        typeof record.title === 'string' && record.title.trim() ? record.title.trim() : url;
      properties.push({
        id,
        title,
        url,
        ...(typeof record.portal === 'string' ? { portal: record.portal } : {}),
        ...(typeof record.zone === 'string' ? { zone: record.zone } : {}),
        ...(typeof record.price === 'number' ? { price: record.price } : {}),
      });
    }
  }
  return properties;
}

export function buildPropertyMutationEntries(
  storageEntries: Record<string, unknown> | undefined,
  action: WorkspacePropertyAction,
): PropertyMutationResult {
  const now = action.timestamp || Date.now();
  const existingRaw = storageEntries?.[WORKSPACE_PROPERTIES_KEY];
  const collection = readCollectionData(existingRaw);
  let nextRecords = collection.records;
  let removedPropertyUrl: string | undefined;

  switch (action.type) {
    case 'rate': {
      nextRecords = collection.records.map((record) => applyPropertyRate(record, action, now));
      break;
    }
    case 'add-note': {
      nextRecords = collection.records.map((record) => applyPropertyAddNote(record, action, now));
      break;
    }
    case 'delete-note': {
      nextRecords = collection.records.map((record) => applyPropertyDeleteNote(record, action, now));
      break;
    }
    case 'remove': {
      removedPropertyUrl = findRemovedPropertyUrl(collection.records, action.propertyId);
      nextRecords = collection.records.filter((record) => record.id !== action.propertyId);
      break;
    }
  }

  const packed = packCollectionData(collection.shape, nextRecords, existingRaw);
  return {
    entries: { [WORKSPACE_PROPERTIES_KEY]: packed },
    ...(removedPropertyUrl ? { removedPropertyUrl } : {}),
  };
}

function createAppointmentRecord(
  action: WorkspaceAppointmentAction,
  now: number,
): Record<string, unknown> {
  return {
    id: action.appointmentId || `apt_${now}`,
    ...(action.propertyId ? { propertyId: action.propertyId } : {}),
    ...(action.propertyTitle ? { propertyTitle: action.propertyTitle } : {}),
    ...(action.date ? { date: action.date } : {}),
    ...(action.time ? { time: action.time } : {}),
    ...(action.contact ? { contact: action.contact } : {}),
    ...(action.address ? { address: action.address } : {}),
    ...(action.notes ? { notes: action.notes } : {}),
    completed: Boolean(action.completed),
    createdAt: now,
    updatedAt: now,
  };
}

function toggleAppointmentRecord(
  record: Record<string, unknown>,
  action: WorkspaceAppointmentAction,
  now: number,
): Record<string, unknown> {
  let nextRecord = record;
  if (record.id === action.appointmentId) {
    const nextCompleted =
      typeof action.completed === 'boolean' ? action.completed : !Boolean(record.completed);
    nextRecord = {
      ...record,
      completed: nextCompleted,
      updatedAt: now,
    };
  }
  return nextRecord;
}

export function buildAppointmentMutationEntries(
  storageEntries: Record<string, unknown> | undefined,
  action: WorkspaceAppointmentAction,
): Record<string, unknown> {
  const now = action.timestamp || Date.now();
  const existingRaw = storageEntries?.[WORKSPACE_APPOINTMENTS_KEY];
  const collection = readCollectionData(existingRaw);
  let nextRecords = collection.records;

  switch (action.type) {
    case 'create': {
      const created = createAppointmentRecord(action, now);
      nextRecords = [created, ...collection.records];
      break;
    }
    case 'toggle-completed': {
      nextRecords = collection.records.map((record) =>
        toggleAppointmentRecord(record, action, now),
      );
      break;
    }
    case 'delete': {
      nextRecords = collection.records.filter((record) => record.id !== action.appointmentId);
      break;
    }
  }

  const packed = packCollectionData(collection.shape, nextRecords, existingRaw);
  return { [WORKSPACE_APPOINTMENTS_KEY]: packed };
}

function resolveNavigationSessionKey(storageEntries?: Record<string, unknown>): string {
  let sessionKey = WORKSPACE_NAVIGATION_SESSION_KEY;
  const hasCanonical = Boolean(
    storageEntries && isPlainRecord(storageEntries[WORKSPACE_NAVIGATION_SESSION_KEY]),
  );
  const matched =
    !hasCanonical && storageEntries
      ? Object.entries(storageEntries).find(
          ([, value]) => isPlainRecord(value) && Array.isArray(value.history),
        )
      : undefined;
  if (matched) {
    sessionKey = matched[0];
  }
  return sessionKey;
}

function matchesHistoryEntry(
  entry: unknown,
  index: number,
  action: WorkspaceHistoryAction,
): boolean {
  let matched = false;
  if (isPlainRecord(entry)) {
    const entryId = typeof entry.id === 'string' ? entry.id : '';
    const entryTs = typeof entry.timestamp === 'number' ? String(entry.timestamp) : '';
    const entryUrl = typeof entry.url === 'string' ? entry.url : '';
    const byId = Boolean(
      action.entryId &&
        (entryId === action.entryId ||
          entryTs === action.entryId ||
          String(index) === action.entryId ||
          `entry-${index}` === action.entryId),
    );
    const byUrl = Boolean(action.url && entryUrl === action.url);
    matched = byId || byUrl;
  }
  return matched;
}

export function buildHistoryMutationEntries(
  storageEntries: Record<string, unknown> | undefined,
  action: WorkspaceHistoryAction,
): Record<string, unknown> {
  const now = action.timestamp || Date.now();
  const sessionKey = resolveNavigationSessionKey(storageEntries);
  const existingSession = storageEntries?.[sessionKey];
  const sessionRecord = isPlainRecord(existingSession) ? existingSession : {};
  const existingHistory = Array.isArray(sessionRecord.history) ? sessionRecord.history : [];
  let nextHistory: unknown[] = existingHistory;

  switch (action.type) {
    case 'delete-entry': {
      nextHistory = existingHistory.filter(
        (entry, index) => !matchesHistoryEntry(entry, index, action),
      );
      break;
    }
    case 'clear-all': {
      nextHistory = [];
      break;
    }
  }

  return {
    [sessionKey]: {
      ...sessionRecord,
      history: nextHistory,
      updatedAt: now,
    },
  };
}

function removeRequirementChip(
  requirements: Record<string, unknown>,
  field: string | undefined,
  value: string | undefined,
): Record<string, unknown> {
  const nextRequirements = { ...requirements };
  const hasField = Boolean(field && Object.prototype.hasOwnProperty.call(nextRequirements, field));
  const current = hasField && field ? nextRequirements[field] : undefined;
  if (hasField && field && Array.isArray(current)) {
    nextRequirements[field] = current.filter((item) => String(item) !== String(value ?? ''));
  }
  if (hasField && field && !Array.isArray(current)) {
    delete nextRequirements[field];
  }
  return nextRequirements;
}

export function buildProfileMutationResult(
  storageEntries: Record<string, unknown> | undefined,
  action: WorkspaceProfileAction,
): ProfileMutationResult {
  const now = action.timestamp || Date.now();
  let result: ProfileMutationResult = {
    kind: 'remove',
    keys: [WORKSPACE_REQUIREMENTS_KEY],
  };

  switch (action.type) {
    case 'update-name': {
      const rawProfile = storageEntries?.[WORKSPACE_PROFILE_KEY];
      const existingProfile = isPlainRecord(rawProfile) ? rawProfile : {};
      const nextName = typeof action.name === 'string' ? action.name.trim() : '';
      result = {
        kind: 'set',
        entries: {
          [WORKSPACE_PROFILE_KEY]: {
            ...existingProfile,
            name: nextName,
            updatedAt: now,
          },
        },
      };
      break;
    }
    case 'remove-requirement-chip': {
      const rawReq = storageEntries?.[WORKSPACE_REQUIREMENTS_KEY];
      const existingReq = isPlainRecord(rawReq) ? rawReq : {};
      const nextReq = removeRequirementChip(
        existingReq,
        action.requirementField,
        action.requirementValue,
      );
      result = {
        kind: 'set',
        entries: {
          [WORKSPACE_REQUIREMENTS_KEY]: {
            ...nextReq,
            updatedAt: now,
          },
        },
      };
      break;
    }
    case 'clear-requirements': {
      result = {
        kind: 'remove',
        keys: [WORKSPACE_REQUIREMENTS_KEY],
      };
      break;
    }
  }

  return result;
}

export function buildClearedWorkspacePendingSlotsPatch(): Partial<WorkspaceAppBody> {
  return {
    pendingStorageGet: null,
    pendingSessionStorageGet: null,
    pendingStorageSet: null,
    pendingStorageRemove: null,
    pendingStorageClear: null,
    pendingBookmarksCheck: null,
    pendingBookmarksRequest: null,
    pendingBookmarksList: null,
    pendingBookmarksSync: null,
    pendingBookmarksRemove: null,
    pendingIndexedDbCommand: null,
    pendingCacheCommand: null,
    pendingBrowserReadHash: null,
    pendingBrowserReplaceHash: null,
    pendingBrowserCopyText: null,
    pendingBrowserDownloadFile: null,
    pendingToastShow: null,
    pendingHashChanged: null,
    pendingViewRender: null,
  };
}

export function resolveWorkspaceTab(rawTab?: string): WorkspaceTab | undefined {
  let tab: WorkspaceTab | undefined;
  const isKnownTab = Boolean(
    rawTab && (WORKSPACE_VALID_TABS as readonly string[]).includes(rawTab),
  );
  if (isKnownTab) {
    const parsed = workspaceTabSchema.safeParse(rawTab);
    if (parsed.success) {
      tab = parsed.data;
    }
  }
  return tab;
}

export function buildPendingWorkspaceViewRender(
  storageEntries: Record<string, unknown>,
  bookmarksState: WorkspaceBookmarksState | undefined,
  enginesStatus: WorkspaceEnginesStatus | undefined,
  bodyInitialTab: string | undefined,
  bodyInitialPropertyId: string | null | undefined,
  language: string,
  timestamp: number,
): WorkspacePendingViewRender {
  const initialTab = resolveWorkspaceTab(bodyInitialTab);
  return {
    storageEntries,
    ...(bookmarksState ? { bookmarksState } : {}),
    ...(enginesStatus ? { enginesStatus } : {}),
    ...(initialTab ? { initialTab } : {}),
    ...(bodyInitialPropertyId ? { initialPropertyId: bodyInitialPropertyId } : {}),
    language,
    timestamp,
  };
}

export function buildWorkspaceBookmarksStateRenderPatch(
  nextState: WorkspaceBookmarksState,
  body: WorkspaceAppBody | undefined,
  now: number,
): Partial<WorkspaceAppBody> {
  const language = body?.language || resolveWorkspaceLanguage(body?.storageEntries);
  const cleared = buildClearedWorkspacePendingSlotsPatch();
  const pendingViewRender = buildPendingWorkspaceViewRender(
    body?.storageEntries ?? {},
    nextState,
    body?.enginesStatus,
    body?.initialTab,
    body?.initialPropertyId,
    language,
    now,
  );
  return {
    ...cleared,
    bookmarksState: nextState,
    pendingViewRender,
  };
}

export function buildWorkspaceBookmarksDatasetPatch(
  raw: unknown,
  body: WorkspaceAppBody | undefined,
): Partial<WorkspaceAppBody> {
  const payload = raw as
    | { granted?: boolean; folderId?: string | null; items?: Array<Record<string, unknown>> }
    | undefined;
  const now = Date.now();
  const nextState: WorkspaceBookmarksState = {
    granted: Boolean(payload?.granted),
    folderId: payload?.folderId ?? null,
    items: Array.isArray(payload?.items) ? payload.items : [],
    lastSyncedAt: now,
  };
  return buildWorkspaceBookmarksStateRenderPatch(nextState, body, now);
}

export function buildWorkspaceProfileActionPatch(
  mutation: ProfileMutationResult,
): Partial<WorkspaceAppBody> {
  const now = Date.now();
  const cleared = buildClearedWorkspacePendingSlotsPatch();
  let patch: Partial<WorkspaceAppBody>;
  if (mutation.kind === 'set') {
    patch = {
      ...cleared,
      pendingStorageSet: { entries: mutation.entries, timestamp: now },
    };
  } else {
    patch = {
      ...cleared,
      pendingStorageRemove: { keys: mutation.keys, timestamp: now },
    };
  }
  return patch;
}

export function buildWorkspaceBookmarksActionPatch(
  action: WorkspaceBookmarksAction,
  body: WorkspaceAppBody | undefined,
): Partial<WorkspaceAppBody> {
  const now = Date.now();
  const cleared = buildClearedWorkspacePendingSlotsPatch();
  let patch: Partial<WorkspaceAppBody> = cleared;

  switch (action.type) {
    case 'request-permission': {
      patch = {
        ...cleared,
        pendingBookmarksRequest: { timestamp: now },
      };
      break;
    }
    case 'sync-all': {
      const properties = extractBookmarksSyncProperties(body?.storageEntries);
      const language = body?.language || resolveWorkspaceLanguage(body?.storageEntries);
      patch = {
        ...cleared,
        pendingBookmarksSync: {
          properties,
          pruneOrphans: true,
          language,
          timestamp: now,
        },
      };
      break;
    }
  }

  return patch;
}
