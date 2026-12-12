import {
  BOOKMARKS_FOLDER_TITLES_BY_LANGUAGE,
  BOOKMARKS_OTHER_FOLDER_ID,
  DEFAULT_BOOKMARKS_LANGUAGE,
} from './constants.mts';
import type { BookmarkItem, BookmarkPropertyInput, BookmarksBody } from './types.mts';

export function resolveErrorMessage(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err);
  return message;
}

export function canonicalizeBookmarkUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  let canonical = trimmed;
  if (trimmed.length > 0) {
    try {
      const parsed = new URL(trimmed);
      parsed.hash = '';
      const normalizedPath =
        parsed.pathname.length > 1 && parsed.pathname.endsWith('/')
          ? parsed.pathname.slice(0, -1)
          : parsed.pathname;
      const protocol = parsed.protocol.toLowerCase();
      const host = parsed.host.toLowerCase();
      canonical = `${protocol}//${host}${normalizedPath}${parsed.search}`;
    } catch {
      canonical = trimmed;
    }
  }
  return canonical;
}

export function urlsMatchForBookmark(firstUrl: string, secondUrl: string): boolean {
  const firstCanonical = canonicalizeBookmarkUrl(firstUrl);
  const secondCanonical = canonicalizeBookmarkUrl(secondUrl);
  const matches = firstCanonical.length > 0 && firstCanonical === secondCanonical;
  return matches;
}

export function resolveBookmarksFolderTitle(language?: string): string {
  const baseLang = (language ?? DEFAULT_BOOKMARKS_LANGUAGE).trim().toLowerCase().slice(0, 2);
  const titles = BOOKMARKS_FOLDER_TITLES_BY_LANGUAGE as Record<string, string>;
  const resolved = titles[baseLang] ?? BOOKMARKS_FOLDER_TITLES_BY_LANGUAGE.es;
  return resolved;
}

export function isNhikoBookmarksFolderTitle(title: string | undefined): boolean {
  const normalized = (title ?? '').trim().toLowerCase();
  const knownTitles = Object.values(BOOKMARKS_FOLDER_TITLES_BY_LANGUAGE).map((entry) =>
    entry.trim().toLowerCase(),
  );
  const matches = normalized.length > 0 && knownTitles.includes(normalized);
  return matches;
}

export function formatBookmarkTitle(property: BookmarkPropertyInput): string {
  const formatted = property.title.trim();
  return formatted;
}

export function findNhikoFolderInTree(
  nodes: readonly chrome.bookmarks.BookmarkTreeNode[],
): chrome.bookmarks.BookmarkTreeNode | null {
  let found: chrome.bookmarks.BookmarkTreeNode | null = null;
  for (const node of nodes) {
    const isFolder = !node.url;
    if (found === null && isFolder && isNhikoBookmarksFolderTitle(node.title)) {
      found = node;
    }
    if (found === null && Array.isArray(node.children)) {
      found = findNhikoFolderInTree(node.children);
    }
  }
  return found;
}

export function resolveOtherBookmarksParentId(
  tree: readonly chrome.bookmarks.BookmarkTreeNode[],
): string {
  const rootChildren = tree[0]?.children ?? [];
  const otherFolder = rootChildren.find(
    (child) => child.id === BOOKMARKS_OTHER_FOLDER_ID || child.folderType === 'other',
  );
  const firstChildId = rootChildren[0]?.id;
  const resolvedId = otherFolder?.id ?? firstChildId ?? BOOKMARKS_OTHER_FOLDER_ID;
  return resolvedId;
}

export function mapChromeBookmarkNodeToItem(
  node: chrome.bookmarks.BookmarkTreeNode,
): BookmarkItem | null {
  let item: BookmarkItem | null = null;
  if (typeof node.url === 'string' && node.url.trim().length > 0) {
    item = {
      id: node.id,
      title: node.title,
      url: node.url,
      parentId: node.parentId,
      dateAdded: node.dateAdded,
    };
  }
  return item;
}

export function mapChromeBookmarkNodesToItems(
  nodes: readonly chrome.bookmarks.BookmarkTreeNode[],
): BookmarkItem[] {
  const items: BookmarkItem[] = [];
  for (const node of nodes) {
    const mapped = mapChromeBookmarkNodeToItem(node);
    if (mapped !== null) {
      items.push(mapped);
    }
  }
  return items;
}

function readOptionalString(record: Record<string, unknown>, keys: readonly string[]): string | undefined {
  let resolved: string | undefined;
  for (const key of keys) {
    const candidate = record[key];
    if (resolved === undefined && typeof candidate === 'string' && candidate.trim().length > 0) {
      resolved = candidate.trim();
    }
  }
  return resolved;
}

function readOptionalPrice(value: unknown): number | string | undefined {
  let resolved: number | string | undefined;
  if (typeof value === 'number' && Number.isFinite(value)) {
    resolved = value;
  } else if (typeof value === 'string' && value.trim().length > 0) {
    resolved = value.trim();
  }
  return resolved;
}

function extractPropertyEntries(raw: unknown): Array<[string, unknown]> {
  let entries: Array<[string, unknown]> = [];
  if (Array.isArray(raw)) {
    entries = raw.map((item, idx) => [String(idx), item]);
  } else if (raw !== null && typeof raw === 'object') {
    const record = raw as Record<string, unknown>;
    if (Array.isArray(record.items)) {
      entries = record.items.map((item, idx) => [String(idx), item]);
    }
    if (entries.length === 0 && Array.isArray(record.records)) {
      entries = record.records.map((item, idx) => [String(idx), item]);
    }
    if (entries.length === 0 && record.entries !== null && typeof record.entries === 'object') {
      entries = Object.entries(record.entries as Record<string, unknown>);
    }
    if (entries.length === 0 && !Array.isArray(record.items) && !Array.isArray(record.records)) {
      entries = Object.entries(record);
    }
  }
  return entries;
}

function normalizeSinglePropertyRecord(
  fallbackId: string,
  value: unknown,
): BookmarkPropertyInput | null {
  let normalized: BookmarkPropertyInput | null = null;
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const url = readOptionalString(record, ['url', 'link', 'href']);
    const id = readOptionalString(record, ['id']) ?? fallbackId;
    if (url !== undefined && id.length > 0) {
      const portal = readOptionalString(record, ['portal']);
      const zone = readOptionalString(record, ['zone', 'location', 'neighborhood']);
      const title = readOptionalString(record, ['title', 'name']) ?? zone ?? url;
      const price = readOptionalPrice(record.price);
      normalized = {
        id,
        title,
        url,
        ...(portal !== undefined ? { portal } : {}),
        ...(zone !== undefined ? { zone } : {}),
        ...(price !== undefined ? { price } : {}),
      };
    }
  }
  return normalized;
}

export function normalizeStoredPropertiesForBookmarks(raw: unknown): BookmarkPropertyInput[] {
  const entries = extractPropertyEntries(raw);
  const seenUrls = new Set<string>();
  const result: BookmarkPropertyInput[] = [];
  for (const [fallbackId, value] of entries) {
    const item = normalizeSinglePropertyRecord(fallbackId, value);
    if (item !== null) {
      const canonical = canonicalizeBookmarkUrl(item.url);
      if (canonical.length > 0 && !seenUrls.has(canonical)) {
        seenUrls.add(canonical);
        result.push(item);
      }
    }
  }
  return result;
}

export function buildClearedBookmarksPendingSlotsPatch(): Partial<BookmarksBody> {
  const patch: Partial<BookmarksBody> = {
    pendingPermission: null,
    pendingListed: null,
    pendingSynced: null,
    pendingUpserted: null,
    pendingRemoved: null,
    pendingChanged: null,
    pendingError: null,
  };
  return patch;
}
