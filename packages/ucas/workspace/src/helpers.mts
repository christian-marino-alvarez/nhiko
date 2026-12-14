import { resolvePortalMetadata } from '@nhiko/capability-side-panel/helpers';
import {
  buildSidePanelPropertyItems,
  normalizeStoredProperties,
  type RawStoredPropertyRecord,
  type RawStoredRequirements,
} from '@nhiko/capability-side-panel/scoring';
import type { SidePanelPropertyItem } from '@nhiko/capability-side-panel/types';
import {
  WORKSPACE_DEFAULT_LANGUAGE,
  WORKSPACE_LABELS_BY_LANGUAGE,
  WORKSPACE_STORAGE_KEYS,
  WORKSPACE_TABS,
  type WorkspaceLocaleLabels,
} from './constants.mts';
import { workspaceTabSchema, workspaceUiStateSchema } from './schema.mts';
import type {
  WorkspaceAppointmentItem,
  WorkspaceBookmarksState,
  WorkspaceEnginesStatus,
  WorkspaceHashChangedPayload,
  WorkspaceHistoryEntry,
  WorkspaceRenderPayload,
  WorkspaceStorageKeyEntry,
  WorkspaceTab,
  WorkspaceUiState,
} from './types.mts';

export interface WorkspaceRequirementChip {
  field: string;
  value: string;
  label: string;
}

export interface WorkspaceDataset {
  profileName: string;
  requirements: RawStoredRequirements | null;
  requirementChips: WorkspaceRequirementChip[];
  properties: SidePanelPropertyItem[];
  appointments: WorkspaceAppointmentItem[];
  history: WorkspaceHistoryEntry[];
  storageKeys: WorkspaceStorageKeyEntry[];
}

export function createDefaultUiState(): WorkspaceUiState {
  const parsed = workspaceUiStateSchema.parse({});
  return parsed;
}

export function createDefaultEnginesStatus(): WorkspaceEnginesStatus {
  const status: WorkspaceEnginesStatus = {
    indexedDbExists: false,
    pagesCount: 0,
    memoriesCount: 0,
    cacheModelsCount: 0,
    cacheModelNames: [],
    sessionKeysCount: 0,
    sessionBytes: 0,
    logsCount: 0,
    inspectedAt: 0,
  };
  return status;
}

export function createDefaultBookmarksState(): WorkspaceBookmarksState {
  const state: WorkspaceBookmarksState = {
    granted: false,
    syncedCount: 0,
  };
  return state;
}

export function resolveWorkspaceLabels(language?: string): WorkspaceLocaleLabels {
  const raw = language ?? WORKSPACE_DEFAULT_LANGUAGE;
  const segments = raw.split('-');
  const first = segments[0];
  const base = first ? first.toLowerCase() : WORKSPACE_DEFAULT_LANGUAGE;
  const labels = WORKSPACE_LABELS_BY_LANGUAGE[base] ?? WORKSPACE_LABELS_BY_LANGUAGE.es;
  return labels;
}

export function escapeHtml(raw: unknown): string {
  const text = String(raw ?? '');
  const escaped = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
  return escaped;
}

export function sanitizeHttpUrl(rawUrl?: string): string {
  const trimmed = typeof rawUrl === 'string' ? rawUrl.trim() : '';
  const valid = /^https?:\/\//i.test(trimmed);
  const result = valid ? trimmed : '';
  return result;
}

export function formatByteSize(bytes: number): string {
  const safe = Number.isFinite(bytes) && bytes >= 0 ? bytes : 0;
  let formatted = `${Math.round(safe)} B`;
  if (safe >= 1024 && safe < 1024 * 1024) {
    const kb = safe / 1024;
    formatted = `${kb.toFixed(1)} KB`;
  }
  if (safe >= 1024 * 1024) {
    const mb = safe / (1024 * 1024);
    formatted = `${mb.toFixed(2)} MB`;
  }
  return formatted;
}

export function maskSensitiveText(raw: string, visibleChars: number = 2): string {
  const trimmed = raw.trim();
  let masked = '••••••';
  if (trimmed.length > visibleChars && visibleChars > 0) {
    const head = trimmed.slice(0, visibleChars);
    const remaining = trimmed.length - visibleChars;
    const minDots = Math.max(4, remaining);
    const dotCount = Math.min(8, minDots);
    const dots = '•'.repeat(dotCount);
    masked = `${head}${dots}`;
  }
  return masked;
}

function parseUrlDomain(rawUrl: string): string {
  let domain = '';
  try {
    const parsed = new URL(rawUrl);
    domain = parsed.hostname;
  } catch {
    domain = '';
  }
  return domain;
}

function extractRecordProfileName(rawProfile: unknown): string {
  let name = '';
  if (rawProfile && typeof rawProfile === 'object') {
    const obj = rawProfile as Record<string, unknown>;
    const candidate = obj.name ?? obj.userName ?? obj.fullName ?? obj.firstName ?? obj.displayName;
    name = typeof candidate === 'string' ? candidate.trim() : '';
  }
  return name;
}

function appendStringListChips(
  chips: WorkspaceRequirementChip[],
  field: string,
  values: unknown,
): void {
  const list = Array.isArray(values) ? values : [];
  for (const rawItem of list) {
    const text = typeof rawItem === 'string' ? rawItem.trim() : '';
    if (text.length > 0) {
      chips.push({ field, value: text, label: text });
    }
  }
}

function appendNumericRequirementChip(
  chips: WorkspaceRequirementChip[],
  field: string,
  value: unknown,
  label: string,
): void {
  if (typeof value === 'number' && value > 0) {
    const strValue = String(value);
    chips.push({ field, value: strValue, label });
  }
}

function buildRequirementsChips(
  requirements: RawStoredRequirements | null,
  labels: WorkspaceLocaleLabels,
): WorkspaceRequirementChip[] {
  const chips: WorkspaceRequirementChip[] = [];
  if (requirements) {
    appendStringListChips(chips, 'zones', requirements.zones);
    const maxPrice = typeof requirements.maxPrice === 'number' ? requirements.maxPrice : 0;
    const roundedMax = Math.round(maxPrice);
    const formattedPrice = roundedMax.toLocaleString(labels.numberLocale);
    appendNumericRequirementChip(chips, 'maxPrice', requirements.maxPrice, `≤ ${formattedPrice} €`);
    appendNumericRequirementChip(
      chips,
      'minRooms',
      requirements.minRooms,
      `${requirements.minRooms ?? 0}+ ${labels.properties.roomsUnit}`,
    );
    appendNumericRequirementChip(
      chips,
      'minBathrooms',
      requirements.minBathrooms,
      `${requirements.minBathrooms ?? 0}+ ${labels.properties.bathroomsUnit}`,
    );
    appendNumericRequirementChip(
      chips,
      'minAreaM2',
      requirements.minAreaM2,
      `${requirements.minAreaM2 ?? 0}+ m²`,
    );
    appendStringListChips(chips, 'mustHave', requirements.mustHave);
  }
  return chips;
}

function isObjectRecord(item: unknown): item is Record<string, unknown> {
  const valid = item !== null && typeof item === 'object';
  return valid;
}

function collectRawEntries(raw: unknown): Array<Record<string, unknown>> {
  let entries: Array<Record<string, unknown>> = [];
  if (Array.isArray(raw)) {
    entries = raw.filter(isObjectRecord);
  }
  if (!Array.isArray(raw) && isObjectRecord(raw)) {
    const obj = raw as Record<string, unknown>;
    const rawItems = Array.isArray(obj.items) ? obj.items.filter(isObjectRecord) : null;
    const mapped = Object.entries(obj)
      .filter(([, item]) => isObjectRecord(item))
      .map(([key, item]) => ({ id: key, ...(item as Record<string, unknown>) }));
    entries = rawItems ?? mapped;
  }
  return entries;
}

function pickTrimmedString(value: unknown): string {
  const text = typeof value === 'string' ? value.trim() : '';
  return text;
}

function normalizeSingleAppointment(
  entry: Record<string, unknown>,
  index: number,
): WorkspaceAppointmentItem | null {
  const rawDate = pickTrimmedString(entry.date);
  let normalized: WorkspaceAppointmentItem | null = null;
  if (rawDate.length > 0) {
    const rawId = pickTrimmedString(entry.id);
    const propertyId = pickTrimmedString(entry.propertyId);
    const propertyTitle = pickTrimmedString(entry.propertyTitle);
    const time = pickTrimmedString(entry.time);
    const contact = pickTrimmedString(entry.contact);
    const address = pickTrimmedString(entry.address);
    const notes = pickTrimmedString(entry.notes);
    const now = Date.now();
    normalized = {
      id: rawId || `appt-${index + 1}`,
      ...(propertyId ? { propertyId } : {}),
      ...(propertyTitle ? { propertyTitle } : {}),
      date: rawDate,
      ...(time ? { time } : {}),
      ...(contact ? { contact } : {}),
      ...(address ? { address } : {}),
      ...(notes ? { notes } : {}),
      completed: Boolean(entry.completed),
      createdAt: typeof entry.createdAt === 'number' ? entry.createdAt : now,
      updatedAt: typeof entry.updatedAt === 'number' ? entry.updatedAt : now,
    };
  }
  return normalized;
}

function extractAppointments(raw: unknown): WorkspaceAppointmentItem[] {
  const candidates = collectRawEntries(raw);
  const items: WorkspaceAppointmentItem[] = [];
  for (let i = 0; i < candidates.length; i += 1) {
    const normalized = normalizeSingleAppointment(candidates[i], i);
    if (normalized) {
      items.push(normalized);
    }
  }
  items.sort((a, b) => {
    const left = `${a.date} ${a.time ?? ''}`;
    const right = `${b.date} ${b.time ?? ''}`;
    const cmp = left.localeCompare(right);
    return cmp;
  });
  return items;
}

function resolveNumericTimestamp(obj: Record<string, unknown>): number {
  let ts = 0;
  if (typeof obj.timestamp === 'number' && Number.isFinite(obj.timestamp)) {
    ts = obj.timestamp;
  }
  if (ts === 0 && typeof obj.visitedAt === 'number' && Number.isFinite(obj.visitedAt)) {
    ts = obj.visitedAt;
  }
  return ts;
}

function normalizeHistoryItem(entry: unknown, index: number): WorkspaceHistoryEntry | null {
  const obj = isObjectRecord(entry) ? entry : null;
  const rawUrl = pickTrimmedString(obj?.url);
  let result: WorkspaceHistoryEntry | null = null;
  if (obj && /^https?:\/\//i.test(rawUrl)) {
    const rawId = pickTrimmedString(obj.id);
    const rawTitle = pickTrimmedString(obj.title);
    const portalMeta = resolvePortalMetadata(rawUrl);
    const parsedDomain = parseUrlDomain(rawUrl);
    const domain = parsedDomain || portalMeta.portalLabel || rawUrl;
    const rawOrigin = obj.origin === 'assisted' ? 'assisted' : 'user';
    const rawTs = resolveNumericTimestamp(obj);
    result = {
      id: rawId || `hist-${index}-${rawTs}`,
      url: rawUrl,
      title: rawTitle || domain,
      domain,
      origin: rawOrigin,
      timestamp: rawTs,
    };
  }
  return result;
}

function addNormalizedHistoryEntry(
  rawEntry: unknown,
  index: number,
  seenKeys: Set<string>,
  collected: WorkspaceHistoryEntry[],
): void {
  const item = normalizeHistoryItem(rawEntry, index);
  const dedupeKey = item ? `${item.url}::${item.timestamp}` : '';
  if (item && !seenKeys.has(dedupeKey)) {
    seenKeys.add(dedupeKey);
    collected.push(item);
  }
}

function collectHistoryFromCandidate(
  candidate: unknown,
  seenKeys: Set<string>,
  collected: WorkspaceHistoryEntry[],
): void {
  const historyList =
    isObjectRecord(candidate) && Array.isArray(candidate.history) ? candidate.history : [];
  for (let i = 0; i < historyList.length; i += 1) {
    addNormalizedHistoryEntry(historyList[i], i, seenKeys, collected);
  }
}

export function extractNavigationHistoryEntries(
  storageEntries: Record<string, unknown>,
): WorkspaceHistoryEntry[] {
  const seenKeys = new Set<string>();
  const collected: WorkspaceHistoryEntry[] = [];
  const otherKeys = Object.keys(storageEntries).filter(
    (k) => k !== WORKSPACE_STORAGE_KEYS.NAVIGATION_SESSION,
  );
  const prioritizedKeys = [WORKSPACE_STORAGE_KEYS.NAVIGATION_SESSION, ...otherKeys];

  for (const key of prioritizedKeys) {
    collectHistoryFromCandidate(storageEntries[key], seenKeys, collected);
  }

  collected.sort((a, b) => b.timestamp - a.timestamp);
  return collected;
}

function buildLegacyDetailsMap(
  storageEntries: Record<string, unknown>,
  rawProperties: RawStoredPropertyRecord[],
): Record<string, Record<string, unknown>> {
  const detailsById: Record<string, Record<string, unknown>> = {};
  for (const prop of rawProperties) {
    const detailKey = `${WORKSPACE_STORAGE_KEYS.PROPERTY_DETAIL_PREFIX}${prop.id}`;
    const detail = storageEntries[detailKey];
    if (isObjectRecord(detail)) {
      detailsById[prop.id] = detail;
    }
  }
  return detailsById;
}

function serializeStorageValue(rawValue: unknown): string {
  let rawJson = '';
  try {
    rawJson = JSON.stringify(rawValue, null, 2) ?? 'null';
  } catch {
    rawJson = '"[unserializable]"';
  }
  return rawJson;
}

function buildStorageKeyEntries(storageEntries: Record<string, unknown>): WorkspaceStorageKeyEntry[] {
  const keys = Object.keys(storageEntries).sort();
  const entries: WorkspaceStorageKeyEntry[] = [];
  const encoder = new TextEncoder();
  for (const key of keys) {
    const rawJson = serializeStorageValue(storageEntries[key]);
    const encoded = encoder.encode(rawJson);
    const bytes = encoded.length;
    const compact = rawJson.replace(/\s+/g, ' ').trim();
    const preview = compact.length > 96 ? `${compact.slice(0, 96)}…` : compact;
    entries.push({ key, bytes, rawJson, preview });
  }
  return entries;
}

export function extractWorkspaceDataset(
  storageEntries: Record<string, unknown>,
  language?: string,
): WorkspaceDataset {
  const labels = resolveWorkspaceLabels(language);
  const profileName = extractRecordProfileName(storageEntries[WORKSPACE_STORAGE_KEYS.PROFILE]);
  const rawReq = storageEntries[WORKSPACE_STORAGE_KEYS.REQUIREMENTS];
  const requirements = isObjectRecord(rawReq) ? (rawReq as RawStoredRequirements) : null;
  const requirementChips = buildRequirementsChips(requirements, labels);

  const canonicalProps = storageEntries[WORKSPACE_STORAGE_KEYS.PROPERTIES];
  const legacyProps = storageEntries[WORKSPACE_STORAGE_KEYS.PROPERTIES_INDEX];
  const rawProperties = normalizeStoredProperties(canonicalProps ?? legacyProps);
  const detailsById = buildLegacyDetailsMap(storageEntries, rawProperties);
  const properties = buildSidePanelPropertyItems(
    rawProperties,
    requirements,
    language,
    detailsById,
    true,
  );
  const appointments = extractAppointments(storageEntries[WORKSPACE_STORAGE_KEYS.APPOINTMENTS]);
  const history = extractNavigationHistoryEntries(storageEntries);
  const storageKeys = buildStorageKeyEntries(storageEntries);

  const dataset: WorkspaceDataset = {
    profileName,
    requirements,
    requirementChips,
    properties,
    appointments,
    history,
    storageKeys,
  };
  return dataset;
}

function resolveTabCandidate(rawTab?: string): WorkspaceTab | undefined {
  const trimmed = typeof rawTab === 'string' ? rawTab.trim() : '';
  const parsed = workspaceTabSchema.safeParse(trimmed);
  const tab = parsed.success ? parsed.data : undefined;
  return tab;
}

function parseKeyValueHash(clean: string): { tab?: WorkspaceTab; propertyId?: string } {
  const params = new URLSearchParams(clean);
  const tabParam = params.get('tab') ?? undefined;
  const tab = resolveTabCandidate(tabParam);
  const rawPid = (params.get('property') ?? params.get('propertyId'))?.trim() ?? '';
  const propertyId = rawPid || undefined;
  const parsed = {
    ...(tab ? { tab } : {}),
    ...(propertyId ? { propertyId } : {}),
  };
  return parsed;
}

function parsePathHash(clean: string): { tab?: WorkspaceTab; propertyId?: string } {
  const queryIdx = clean.indexOf('?');
  const pathPart = queryIdx >= 0 ? clean.slice(0, queryIdx) : clean;
  const queryPart = queryIdx >= 0 ? clean.slice(queryIdx + 1) : '';
  const segments = pathPart.split('/').filter(Boolean);
  const firstSeg = segments[0] ?? '';
  let tab = resolveTabCandidate(firstSeg);
  if (!tab && WORKSPACE_TABS.includes(firstSeg as WorkspaceTab)) {
    tab = firstSeg as WorkspaceTab;
  }
  const pathProp = segments[1]?.trim() ?? '';
  const params = new URLSearchParams(queryPart);
  const queryProp = (params.get('property') ?? params.get('propertyId'))?.trim() ?? '';
  const propertyId = pathProp || queryProp || undefined;
  const parsed = {
    ...(tab ? { tab } : {}),
    ...(propertyId ? { propertyId } : {}),
  };
  return parsed;
}

export function parseWorkspaceHash(hash: string): { tab?: WorkspaceTab; propertyId?: string } {
  const clean = hash.replace(/^#/, '').trim();
  let result: { tab?: WorkspaceTab; propertyId?: string } = {};
  if (clean.length > 0) {
    const queryIdx = clean.indexOf('?');
    const pathPart = queryIdx >= 0 ? clean.slice(0, queryIdx) : clean;
    const segments = pathPart.split('/').filter(Boolean);
    const firstSeg = segments[0] ?? '';
    result = firstSeg.includes('=') ? parseKeyValueHash(clean) : parsePathHash(clean);
  }
  return result;
}

function matchesPropertyFilterKind(
  item: SidePanelPropertyItem,
  filter: WorkspaceUiState['propertyFilter'],
): boolean {
  let matches = true;
  switch (filter) {
    case 'with-notes': {
      const hasNotesText = (item.notes?.trim().length ?? 0) > 0;
      matches = item.noteItems.length > 0 || hasNotesText;
      break;
    }
    case 'high-match':
      matches = item.matchScore >= 85;
      break;
    case 'five-stars':
      matches = item.effectiveRating === 5;
      break;
    case 'all':
    default:
      matches = true;
      break;
  }
  return matches;
}

function matchesPropertySearch(item: SidePanelPropertyItem, search: string): boolean {
  let matches = true;
  if (search.length > 0) {
    const noteTexts = item.noteItems.map((n) => n.text);
    const parts = [item.title, item.zone, item.portal, item.notes, ...noteTexts].filter(Boolean);
    const haystack = parts.join(' ').toLowerCase();
    matches = haystack.includes(search);
  }
  return matches;
}

function comparePropertiesBySort(
  a: SidePanelPropertyItem,
  b: SidePanelPropertyItem,
  sortMode: WorkspaceUiState['propertySort'],
): number {
  let order = 0;
  switch (sortMode) {
    case 'match':
      order = b.matchScore - a.matchScore || b.effectiveRating - a.effectiveRating;
      break;
    case 'recent':
      order = b.updatedAt - a.updatedAt;
      break;
    case 'price-asc': {
      const pa = typeof a.price === 'number' && a.price > 0 ? a.price : Number.MAX_SAFE_INTEGER;
      const pb = typeof b.price === 'number' && b.price > 0 ? b.price : Number.MAX_SAFE_INTEGER;
      order = pa - pb;
      break;
    }
    case 'rating':
    default:
      order =
        b.effectiveRating - a.effectiveRating ||
        b.matchScore - a.matchScore ||
        b.updatedAt - a.updatedAt;
      break;
  }
  return order;
}

export function filterAndSortProperties(
  properties: SidePanelPropertyItem[],
  uiState: WorkspaceUiState,
): SidePanelPropertyItem[] {
  const search = uiState.propertySearch.trim().toLowerCase();
  const filtered = properties.filter((item) => {
    const filterOk = matchesPropertyFilterKind(item, uiState.propertyFilter);
    const portalOk = uiState.portalFilter === 'all' || (item.portal ?? '') === uiState.portalFilter;
    const searchOk = matchesPropertySearch(item, search);
    const matches = filterOk && portalOk && searchOk;
    return matches;
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => comparePropertiesBySort(a, b, uiState.propertySort));
  return sorted;
}

export function collectAvailablePortals(properties: SidePanelPropertyItem[]): string[] {
  const set = new Set<string>();
  for (const item of properties) {
    const label = item.portal?.trim() ?? '';
    if (label.length > 0) {
      set.add(label);
    }
  }
  const sorted = Array.from(set).sort((a, b) => a.localeCompare(b));
  return sorted;
}

export function resolveUiStateFromRenderPayload(
  existing: WorkspaceUiState | undefined,
  payload: WorkspaceRenderPayload,
  isInitialMount: boolean,
): WorkspaceUiState {
  const base = existing ?? createDefaultUiState();
  const nextTab = isInitialMount && payload.initialTab ? payload.initialTab : base.activeTab;
  const nextPropId =
    isInitialMount && payload.initialPropertyId ? payload.initialPropertyId : base.notesPropertyId;
  const nextState: WorkspaceUiState = {
    ...base,
    activeTab: nextTab,
    notesPropertyId: nextPropId,
  };
  return nextState;
}

export function resolveUiStateFromHashChange(
  existing: WorkspaceUiState | undefined,
  payload: WorkspaceHashChangedPayload,
): WorkspaceUiState {
  const base = existing ?? createDefaultUiState();
  const nextTab = payload.tab ?? base.activeTab;
  const nextPropId = payload.propertyId ?? null;
  const nextState: WorkspaceUiState = {
    ...base,
    activeTab: nextTab,
    notesPropertyId: nextPropId,
  };
  return nextState;
}
