import type { SidePanelPropertyItem } from '@nhiko/capability-side-panel/types';
import { WORKSPACE_NOTE_TAGS, type WorkspaceLocaleLabels } from './constants.mts';
import {
  collectAvailablePortals,
  escapeHtml,
  filterAndSortProperties,
  sanitizeHttpUrl,
} from './helpers.mts';
import type { WorkspaceBookmarksState, WorkspaceUiState } from './types.mts';

function formatPropertyPrice(item: SidePanelPropertyItem, labels: WorkspaceLocaleLabels): string {
  let priceLabel = labels.properties.noPrice;
  const hasNumericPrice = typeof item.price === 'number' && item.price > 0;
  if (hasNumericPrice) {
    const rounded = Math.round(item.price as number);
    const formatted = rounded.toLocaleString(labels.numberLocale);
    priceLabel = `${formatted} €`;
  }
  const hasRawPrice = !hasNumericPrice && (item.rawPriceText?.trim().length ?? 0) > 0;
  if (hasRawPrice) {
    priceLabel = item.rawPriceText?.trim() ?? labels.properties.noPrice;
  }
  return priceLabel;
}

function buildPropertySpecsHtml(item: SidePanelPropertyItem, labels: WorkspaceLocaleLabels): string {
  const specs: string[] = [];
  if (typeof item.rooms === 'number') {
    specs.push(`${item.rooms} ${labels.properties.roomsUnit}`);
  }
  if (typeof item.bathrooms === 'number') {
    specs.push(`${item.bathrooms} ${labels.properties.bathroomsUnit}`);
  }
  if (typeof item.areaM2 === 'number') {
    specs.push(`${item.areaM2} m²`);
  }
  if (item.hasTerrace) {
    specs.push(labels.properties.terraceFeature);
  }
  if (item.hasGarage) {
    specs.push(labels.properties.garageFeature);
  }
  if (item.hasElevator) {
    specs.push(labels.properties.elevatorFeature);
  }
  const chips = specs
    .map((s) => {
      const safeSpec = escapeHtml(s);
      return `<span class="nh-badge">${safeSpec}</span>`;
    })
    .join('');
  const result = specs.length > 0 ? `<div class="nh-badge-row">${chips}</div>` : '';
  return result;
}

function buildOriginPillHtml(item: SidePanelPropertyItem, labels: WorkspaceLocaleLabels): string {
  const portalLabel = item.portal?.trim() ?? '';
  const safeHomeUrl = sanitizeHttpUrl(item.portalHomeUrl);
  const safePrefix = escapeHtml(labels.properties.originPrefix);
  const safePortal = escapeHtml(portalLabel);
  let html = '';
  if (portalLabel && safeHomeUrl) {
    const safeHref = escapeHtml(safeHomeUrl);
    html = `<a class="nh-badge nh-badge-gold" href="${safeHref}" target="_blank" rel="noopener noreferrer">${safePrefix}: ${safePortal} ↗</a>`;
  }
  if (portalLabel && !safeHomeUrl) {
    html = `<span class="nh-badge nh-badge-gold">${safePrefix}: ${safePortal}</span>`;
  }
  return html;
}

function resolveCriterionIcon(status: string): string {
  let icon = '✕';
  switch (status) {
    case 'match':
      icon = '✓';
      break;
    case 'partial':
      icon = '~';
      break;
    default:
      break;
  }
  return icon;
}

function buildCriteriaHtml(item: SidePanelPropertyItem): string {
  let html = '';
  if (item.criteria.length > 0) {
    const chips = item.criteria
      .map((c) => {
        const icon = resolveCriterionIcon(c.status);
        const detailText = c.detail ? ` ${c.detail}` : '';
        const safeStatus = escapeHtml(c.status);
        const safeLabel = escapeHtml(c.label);
        const safeDetail = escapeHtml(detailText);
        return `<span class="nh-crit nh-crit-${safeStatus}">${icon} ${safeLabel}${safeDetail}</span>`;
      })
      .join('');
    html = `<div class="nh-criteria">${chips}</div>`;
  }
  return html;
}

function buildBookmarksControlHtml(
  bookmarksState: WorkspaceBookmarksState,
  labels: WorkspaceLocaleLabels,
): string {
  const safeTitle = escapeHtml(labels.filters.bookmarksPillTitle);
  const countText = `${bookmarksState.syncedCount} ${labels.filters.bookmarksSyncedSuffix}`;
  const safeCount = escapeHtml(countText);
  const countSpan = bookmarksState.granted ? `<span>· ${safeCount}</span>` : '';
  const syncLabel = escapeHtml(labels.filters.bookmarksSyncNow);
  const permLabel = escapeHtml(labels.filters.bookmarksRequestPermission);
  const actionBtn = bookmarksState.granted
    ? `<button type="button" class="nh-pill-btn active" data-action="bookmarks-sync">${syncLabel} (${bookmarksState.syncedCount})</button>`
    : `<button type="button" class="nh-pill-btn" data-action="bookmarks-permission">${permLabel}</button>`;
  const html = `<div class="nh-bookmark-pill"><span>★ ${safeTitle}</span>${countSpan}${actionBtn}</div>`;
  return html;
}

function buildPortalOptionHtml(portal: string, selectedPortal: string): string {
  const safePortal = escapeHtml(portal);
  const selectedAttr = selectedPortal === portal ? ' selected' : '';
  const html = `<option value="${safePortal}"${selectedAttr}>${safePortal}</option>`;
  return html;
}

function renderFilterBar(
  properties: SidePanelPropertyItem[],
  bookmarksState: WorkspaceBookmarksState,
  uiState: WorkspaceUiState,
  labels: WorkspaceLocaleLabels,
): string {
  const portals = collectAvailablePortals(properties);
  const portalOptions = portals.map((p) => buildPortalOptionHtml(p, uiState.portalFilter)).join('');

  const filterButtons: Array<{ id: WorkspaceUiState['propertyFilter']; label: string }> = [
    { id: 'all', label: labels.filters.all },
    { id: 'with-notes', label: labels.filters.withNotes },
    { id: 'high-match', label: labels.filters.highMatch },
    { id: 'five-stars', label: labels.filters.fiveStars },
  ];
  const pillsHtml = filterButtons
    .map((btn) => {
      const activeClass = uiState.propertyFilter === btn.id ? ' active' : '';
      const safeLabel = escapeHtml(btn.label);
      return `<button type="button" class="nh-pill-btn${activeClass}" data-action="set-filter" data-filter="${btn.id}">${safeLabel}</button>`;
    })
    .join('');

  const sortOptions: Array<{ id: WorkspaceUiState['propertySort']; label: string }> = [
    { id: 'rating', label: labels.filters.sortRating },
    { id: 'match', label: labels.filters.sortMatch },
    { id: 'recent', label: labels.filters.sortRecent },
    { id: 'price-asc', label: labels.filters.sortPriceAsc },
  ];
  const sortHtml = sortOptions
    .map((opt) => {
      const selectedAttr = uiState.propertySort === opt.id ? ' selected' : '';
      const safeLabel = escapeHtml(opt.label);
      return `<option value="${opt.id}"${selectedAttr}>${safeLabel}</option>`;
    })
    .join('');

  const bookmarksHtml = buildBookmarksControlHtml(bookmarksState, labels);
  const safeSearchVal = escapeHtml(uiState.propertySearch);
  const safeSearchPlaceholder = escapeHtml(labels.filters.searchPlaceholder);
  const safeAllPortals = escapeHtml(labels.filters.allPortals);

  const html = `<section class="nh-filterbar">
    <div class="nh-filter-group">
      <input type="search" id="nh-properties-search" class="nh-input nh-search-input" data-action="search-properties" value="${safeSearchVal}" placeholder="${safeSearchPlaceholder}" />
      ${pillsHtml}
    </div>
    <div class="nh-filter-group">
      <select id="nh-portal-filter" class="nh-select" data-action="set-portal-filter">
        <option value="all">${safeAllPortals}</option>
        ${portalOptions}
      </select>
      <select id="nh-property-sort" class="nh-select" data-action="set-sort">
        ${sortHtml}
      </select>
      ${bookmarksHtml}
    </div>
  </section>`;
  return html;
}

function resolveMatchBadgeClass(score: number): string {
  let cls = 'low';
  if (score >= 50 && score < 75) {
    cls = 'mid';
  }
  if (score >= 75) {
    cls = 'high';
  }
  return cls;
}

function buildStarsRowHtml(
  item: SidePanelPropertyItem,
  safePropId: string,
  labels: WorkspaceLocaleLabels,
): string {
  const starsHtml = [1, 2, 3, 4, 5]
    .map((star) => {
      const filledClass = star <= item.effectiveRating ? ' filled' : '';
      return `<button type="button" class="nh-star-btn${filledClass}" data-action="rate-property" data-id="${safePropId}" data-rating="${star}" title="${star}/5 ★">★</button>`;
    })
    .join('');

  const matchClass = resolveMatchBadgeClass(item.matchScore);
  const safeMatchSuffix = escapeHtml(labels.properties.matchSuffix);
  const ratingBadge = item.isManualRating
    ? labels.properties.manualBadge
    : labels.properties.autoBadge;
  const safeRatingBadge = escapeHtml(ratingBadge);
  const safeResetTitle = escapeHtml(labels.properties.resetRatingTitle);
  const resetButtonHtml = item.isManualRating
    ? `<button type="button" class="nh-pill-btn" data-action="reset-rate-property" data-id="${safePropId}" title="${safeResetTitle}">↺</button>`
    : '';

  const html = `<div class="nh-stars-row">
    <div class="nh-stars">${starsHtml}</div>
    <div class="nh-badge-row">
      <span class="nh-badge nh-badge-match-${matchClass}">${item.matchScore}${safeMatchSuffix}</span>
      <span class="nh-badge">${safeRatingBadge}</span>
      ${resetButtonHtml}
    </div>
  </div>`;
  return html;
}

function renderPropertyCard(
  item: SidePanelPropertyItem,
  bookmarksState: WorkspaceBookmarksState,
  highlightedId: string | null,
  labels: WorkspaceLocaleLabels,
): string {
  const safeUrl = sanitizeHttpUrl(item.url);
  const safePropId = escapeHtml(item.id);
  const priceLabel = formatPropertyPrice(item, labels);
  const safePrice = escapeHtml(priceLabel);
  const originHtml = buildOriginPillHtml(item, labels);
  const specsHtml = buildPropertySpecsHtml(item, labels);
  const criteriaHtml = buildCriteriaHtml(item);
  const starsRowHtml = buildStarsRowHtml(item, safePropId, labels);

  const rawStatus = labels.properties.statusLabels[item.status] ?? item.status;
  const safeStatus = escapeHtml(rawStatus);
  const safeBookmarkLabel = escapeHtml(labels.properties.bookmarkBadge);
  const showBookmarkBadge = Boolean(item.bookmarkId || bookmarksState.granted);
  const bookmarkBadgeHtml = showBookmarkBadge
    ? `<span class="nh-badge nh-badge-gold">★ ${safeBookmarkLabel}</span>`
    : '';

  const notesCount =
    item.noteItems.length > 0 ? item.noteItems.length : item.notes?.trim() ? 1 : 0;
  const latestNote =
    item.noteItems.length > 0
      ? item.noteItems[item.noteItems.length - 1].text
      : (item.notes?.trim() ?? '');
  const latestExcerpt = latestNote.slice(0, 200);
  const safeLatestNote = escapeHtml(latestExcerpt);
  const notePreviewHtml = latestNote ? `<p class="nh-note-preview">${safeLatestNote}</p>` : '';

  const safeTitle = escapeHtml(item.title);
  const safeHref = escapeHtml(safeUrl);
  const titleHtml = safeUrl
    ? `<a href="${safeHref}" target="_blank" rel="noopener noreferrer">${safeTitle}</a>`
    : safeTitle;
  const safeZone = escapeHtml(item.zone);
  const zoneHtml = item.zone ? `<div class="nh-brand-subtitle">${safeZone}</div>` : '';

  const safeNotesAction = escapeHtml(labels.properties.notesAction);
  const safeViewListing = escapeHtml(labels.properties.viewListing);
  const safeScheduleVisit = escapeHtml(labels.properties.scheduleVisit);
  const safeRemoveLabel = escapeHtml(labels.properties.removeProperty);
  const viewLinkHtml = safeUrl
    ? `<a class="nh-btn-secondary" href="${safeHref}" target="_blank" rel="noopener noreferrer">${safeViewListing} ↗</a>`
    : '';
  const highlightedClass = highlightedId && highlightedId === item.id ? ' highlighted' : '';

  const html = `<article class="nh-card${highlightedClass}" data-property-id="${safePropId}">
    <div class="nh-card-top">
      <div class="nh-badge-row">
        <span class="nh-badge">${safeStatus}</span>
        ${originHtml}
        ${bookmarkBadgeHtml}
      </div>
      <span class="nh-price">${safePrice}</span>
    </div>
    <h3 class="nh-card-title">${titleHtml}</h3>
    ${zoneHtml}
    ${specsHtml}
    ${starsRowHtml}
    ${criteriaHtml}
    ${notePreviewHtml}
    <div class="nh-card-actions">
      <div class="nh-badge-row">
        <button type="button" class="nh-btn-secondary" data-action="open-notes-drawer" data-id="${safePropId}">💬 ${safeNotesAction} (${notesCount})</button>
        ${viewLinkHtml}
        <button type="button" class="nh-btn-secondary" data-action="schedule-from-property" data-id="${safePropId}">📅 ${safeScheduleVisit}</button>
      </div>
      <button type="button" class="nh-btn-danger" data-action="remove-property" data-id="${safePropId}">${safeRemoveLabel}</button>
    </div>
  </article>`;
  return html;
}

function renderDrawerNoteItem(
  propertyId: string,
  note: SidePanelPropertyItem['noteItems'][number],
  labels: WorkspaceLocaleLabels,
): string {
  const originLabel =
    note.origin === 'assistant' ? labels.properties.originAssistant : labels.properties.originUser;
  const dateLabel =
    note.createdAt > 0 ? new Date(note.createdAt).toLocaleString(labels.numberLocale) : '';
  const safeTag = escapeHtml(labels.properties.noteTags[note.tag]);
  const safeOrigin = escapeHtml(originLabel);
  const safeDate = escapeHtml(dateLabel);
  const dateSpanHtml = dateLabel ? `<span class="nh-brand-subtitle">${safeDate}</span>` : '';
  const safePropId = escapeHtml(propertyId);
  const safeNoteId = escapeHtml(note.id);
  const safeDeleteLabel = escapeHtml(labels.properties.deleteNoteBtn);
  const safeText = escapeHtml(note.text);

  const html = `<div class="nh-note-item">
    <div class="nh-card-top">
      <div class="nh-badge-row">
        <span class="nh-badge nh-badge-gold">${safeTag}</span>
        <span class="nh-badge">${safeOrigin}</span>
        ${dateSpanHtml}
      </div>
      <button type="button" class="nh-btn-danger" data-action="delete-note" data-id="${safePropId}" data-note-id="${safeNoteId}">${safeDeleteLabel}</button>
    </div>
    <div>${safeText}</div>
  </div>`;
  return html;
}

function renderNotesDrawer(
  property: SidePanelPropertyItem | undefined,
  uiState: WorkspaceUiState,
  labels: WorkspaceLocaleLabels,
): string {
  let drawerHtml = '';
  if (property) {
    const tagPills = WORKSPACE_NOTE_TAGS.map((tag) => {
      const activeClass = uiState.selectedNoteTag === tag ? ' active' : '';
      const safeTagLabel = escapeHtml(labels.properties.noteTags[tag]);
      return `<button type="button" class="nh-pill-btn${activeClass}" data-action="select-note-tag" data-tag="${tag}">${safeTagLabel}</button>`;
    }).join('');

    const safeNoNotes = escapeHtml(labels.properties.noNotesYet);
    const notesListHtml =
      property.noteItems.length === 0
        ? `<div class="nh-empty"><p class="nh-empty-hint">${safeNoNotes}</p></div>`
        : property.noteItems.map((note) => renderDrawerNoteItem(property.id, note, labels)).join('');

    const safeDrawerTitle = escapeHtml(labels.properties.drawerTitle);
    const safePropTitle = escapeHtml(property.title);
    const safeCloseLabel = escapeHtml(labels.properties.closeDrawer);
    const safeTagHeading = escapeHtml(labels.properties.noteTagLabel);
    const safePlaceholder = escapeHtml(labels.properties.notePlaceholder);
    const safePropId = escapeHtml(property.id);
    const safeAddBtn = escapeHtml(labels.properties.addNoteBtn);

    drawerHtml = `<div class="nh-drawer-backdrop" data-action="close-notes-backdrop">
      <aside class="nh-drawer-panel" role="dialog" aria-label="${safeDrawerTitle}">
        <div class="nh-card-top">
          <div>
            <h2 class="nh-section-title">${safeDrawerTitle}</h2>
            <p class="nh-section-subtitle">${safePropTitle}</p>
          </div>
          <button type="button" class="nh-btn-secondary" data-action="close-notes-drawer" aria-label="${safeCloseLabel}">✕</button>
        </div>
        <div class="nh-field">
          <span class="nh-field-label">${safeTagHeading}</span>
          <div class="nh-badge-row">${tagPills}</div>
        </div>
        <div class="nh-stack-sm" data-form-scope="note">
          <textarea id="nh-note-input" name="noteText" class="nh-textarea" rows="3" placeholder="${safePlaceholder}"></textarea>
          <div class="nh-row-end">
            <button type="button" class="nh-btn-primary" data-action="add-note" data-id="${safePropId}">${safeAddBtn}</button>
          </div>
        </div>
        <div class="nh-notes-list">${notesListHtml}</div>
      </aside>
    </div>`;
  }
  return drawerHtml;
}

export function renderPropertiesTab(params: {
  properties: SidePanelPropertyItem[];
  bookmarksState: WorkspaceBookmarksState;
  uiState: WorkspaceUiState;
  labels: WorkspaceLocaleLabels;
  highlightedPropertyId?: string | null;
}): string {
  const filterBar = renderFilterBar(
    params.properties,
    params.bookmarksState,
    params.uiState,
    params.labels,
  );
  const visible = filterAndSortProperties(params.properties, params.uiState);
  const safeEmptyTitle = escapeHtml(params.labels.properties.emptyTitle);
  const safeEmptyHint = escapeHtml(params.labels.properties.emptyHint);
  const cardsJoined = visible
    .map((item) =>
      renderPropertyCard(
        item,
        params.bookmarksState,
        params.highlightedPropertyId ?? null,
        params.labels,
      ),
    )
    .join('');

  const cardsHtml =
    visible.length === 0
      ? `<div class="nh-empty">
          <h3 class="nh-empty-title">${safeEmptyTitle}</h3>
          <p class="nh-empty-hint">${safeEmptyHint}</p>
        </div>`
      : `<div class="nh-grid-2">${cardsJoined}</div>`;

  const drawerProperty = params.uiState.notesPropertyId
    ? params.properties.find((p) => p.id === params.uiState.notesPropertyId)
    : undefined;
  const drawerHtml = renderNotesDrawer(drawerProperty, params.uiState, params.labels);

  const html = `${filterBar}${cardsHtml}${drawerHtml}`;
  return html;
}
