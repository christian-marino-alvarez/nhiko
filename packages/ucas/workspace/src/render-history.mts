import type { SidePanelPropertyItem } from '@nhiko/capability-side-panel/types';
import type { WorkspaceLocaleLabels } from './constants.mts';
import { escapeHtml, sanitizeHttpUrl } from './helpers.mts';
import type { WorkspaceHistoryEntry, WorkspaceUiState } from './types.mts';

function toDateKey(date: Date): string {
  const key = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
  return key;
}

function formatNonZeroDayLabel(timestamp: number, labels: WorkspaceLocaleLabels): string {
  const target = new Date(timestamp);
  const now = new Date();
  const yesterday = new Date(now.getTime() - 86_400_000);
  const targetKey = toDateKey(target);
  const todayKey = toDateKey(now);
  const yesterdayKey = toDateKey(yesterday);
  let label = target.toLocaleDateString(labels.numberLocale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  if (targetKey === yesterdayKey) {
    label = labels.history.yesterdayLabel;
  }
  if (targetKey === todayKey) {
    label = labels.history.todayLabel;
  }
  return label;
}

function formatDayGroupLabel(timestamp: number, labels: WorkspaceLocaleLabels): string {
  const label =
    timestamp > 0 ? formatNonZeroDayLabel(timestamp, labels) : labels.history.todayLabel;
  return label;
}

function groupHistoryByDay(
  entries: WorkspaceHistoryEntry[],
  labels: WorkspaceLocaleLabels,
): Array<{ label: string; items: WorkspaceHistoryEntry[] }> {
  const groups = new Map<string, WorkspaceHistoryEntry[]>();
  for (const item of entries) {
    const label = formatDayGroupLabel(item.timestamp, labels);
    const bucket = groups.get(label) ?? [];
    bucket.push(item);
    groups.set(label, bucket);
  }
  const entriesList = [...groups.entries()];
  const grouped = entriesList.map(([label, items]) => ({ label, items }));
  return grouped;
}

function filterHistoryEntries(
  entries: WorkspaceHistoryEntry[],
  uiState: WorkspaceUiState,
): WorkspaceHistoryEntry[] {
  const query = uiState.historySearch.trim().toLowerCase();
  const filtered = entries.filter((entry) => {
    const originOk =
      uiState.historyOriginFilter === 'all' || entry.origin === uiState.historyOriginFilter;
    const textOk =
      query.length === 0 ||
      entry.title.toLowerCase().includes(query) ||
      entry.domain.toLowerCase().includes(query) ||
      entry.url.toLowerCase().includes(query);
    const ok = originOk && textOk;
    return ok;
  });
  return filtered;
}

function findLinkedProperty(
  url: string,
  properties: SidePanelPropertyItem[],
): SidePanelPropertyItem | undefined {
  const normalized = url.replace(/\/$/, '').toLowerCase();
  const match = properties.find((prop) => {
    const propUrl = (prop.url ?? '').replace(/\/$/, '').toLowerCase();
    const equals = propUrl.length > 0 && propUrl === normalized;
    return equals;
  });
  return match;
}

function renderHistoryRow(
  entry: WorkspaceHistoryEntry,
  properties: SidePanelPropertyItem[],
  labels: WorkspaceLocaleLabels,
): string {
  const safeUrl = sanitizeHttpUrl(entry.url);
  const linkedProp = findLinkedProperty(entry.url, properties);
  const timeText =
    entry.timestamp > 0
      ? new Date(entry.timestamp).toLocaleTimeString(labels.numberLocale, {
          hour: '2-digit',
          minute: '2-digit',
        })
      : '';
  const safeAssisted = escapeHtml(labels.history.assistedBadge);
  const safeManual = escapeHtml(labels.history.manualBadge);
  const originBadge =
    entry.origin === 'assisted'
      ? `<span class="nh-badge nh-badge-gold">${safeAssisted}</span>`
      : `<span class="nh-badge">${safeManual}</span>`;

  const safeSavedProp = escapeHtml(labels.history.savedPropertyBadge);
  const linkedPropId = linkedProp ? escapeHtml(linkedProp.id) : '';
  const linkedPill = linkedProp
    ? `<button type="button" class="nh-pill-btn active" data-action="jump-property-notes" data-id="${linkedPropId}">★ ${safeSavedProp}</button>`
    : '';

  const safeDomain = escapeHtml(entry.domain);
  const safeTime = escapeHtml(timeText);
  const timeSpan = timeText ? `<span class="nh-brand-subtitle">${safeTime}</span>` : '';
  const safeTitle = escapeHtml(entry.title);
  const safeRawUrl = escapeHtml(entry.url);
  const safeOpenLink = escapeHtml(labels.history.openLink);
  const safeHref = escapeHtml(safeUrl);
  const openLinkHtml = safeUrl
    ? `<a class="nh-btn-secondary" href="${safeHref}" target="_blank" rel="noopener noreferrer">${safeOpenLink} ↗</a>`
    : '';
  const safeEntryId = escapeHtml(entry.id);
  const safeDelete = escapeHtml(labels.history.deleteEntry);

  const html = `<div class="nh-history-row">
    <div class="nh-history-main">
      <div class="nh-badge-row nh-row-gap-sm">
        ${originBadge}
        <span class="nh-badge">${safeDomain}</span>
        ${timeSpan}
        ${linkedPill}
      </div>
      <div class="nh-history-title">${safeTitle}</div>
      <div class="nh-brand-subtitle nh-history-url">${safeRawUrl}</div>
    </div>
    <div class="nh-badge-row">
      ${openLinkHtml}
      <button type="button" class="nh-btn-danger" data-action="delete-history-entry" data-id="${safeEntryId}" data-url="${safeRawUrl}">${safeDelete}</button>
    </div>
  </div>`;
  return html;
}

export function renderHistoryTab(params: {
  history: WorkspaceHistoryEntry[];
  properties: SidePanelPropertyItem[];
  uiState: WorkspaceUiState;
  labels: WorkspaceLocaleLabels;
}): string {
  const { history, properties, uiState, labels } = params;
  const safeTitle = escapeHtml(labels.history.title);
  const safeSubtitle = escapeHtml(labels.history.subtitle);
  const safeClearBtn = escapeHtml(labels.history.clearHistoryBtn);
  const disabledClass = history.length === 0 ? ' nh-disabled' : '';
  const disabledAttr = history.length === 0 ? ' disabled' : '';

  const headerHtml = `<div class="nh-section-header">
    <div>
      <h2 class="nh-section-title">${safeTitle}</h2>
      <p class="nh-section-subtitle">${safeSubtitle}</p>
    </div>
    <button type="button" class="nh-btn-danger${disabledClass}" data-action="open-confirm" data-confirm="clear-history"${disabledAttr}>${safeClearBtn}</button>
  </div>`;

  const originButtons: Array<{ id: WorkspaceUiState['historyOriginFilter']; label: string }> = [
    { id: 'all', label: labels.history.originAll },
    { id: 'assisted', label: labels.history.originAssisted },
    { id: 'user', label: labels.history.originUser },
  ];
  const originPills = originButtons
    .map((btn) => {
      const activeClass = uiState.historyOriginFilter === btn.id ? ' active' : '';
      const safeLabel = escapeHtml(btn.label);
      return `<button type="button" class="nh-pill-btn${activeClass}" data-action="set-history-origin" data-origin="${btn.id}">${safeLabel}</button>`;
    })
    .join('');

  const safeSearchVal = escapeHtml(uiState.historySearch);
  const safePlaceholder = escapeHtml(labels.history.searchPlaceholder);
  const filterBar = `<section class="nh-filterbar">
    <div class="nh-filter-group">
      <input type="search" id="nh-history-search" class="nh-input nh-search-input" data-action="search-history" value="${safeSearchVal}" placeholder="${safePlaceholder}" />
      ${originPills}
    </div>
  </section>`;

  const filtered = filterHistoryEntries(history, uiState);
  const grouped = groupHistoryByDay(filtered, labels);
  const safeEmptyTitle = escapeHtml(labels.history.emptyTitle);
  const safeEmptyHint = escapeHtml(labels.history.emptyHint);

  const groupsHtml = grouped
    .map((group) => {
      const rowsHtml = group.items.map((entry) => renderHistoryRow(entry, properties, labels)).join('');
      const safeGroupLabel = escapeHtml(group.label);
      return `<section class="nh-day-group">
        <h3 class="nh-day-heading">${safeGroupLabel} (${group.items.length})</h3>
        ${rowsHtml}
      </section>`;
    })
    .join('');

  const listHtml =
    grouped.length === 0
      ? `<div class="nh-empty">
          <h3 class="nh-empty-title">${safeEmptyTitle}</h3>
          <p class="nh-empty-hint">${safeEmptyHint}</p>
        </div>`
      : groupsHtml;

  const html = `${headerHtml}${filterBar}${listHtml}`;
  return html;
}
