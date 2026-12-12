import type { SidePanelLocaleLabels } from './constants.mts';
import { resolveSidePanelLabels, type RawStoredRequirements } from './scoring.mts';
import type { SidePanelPropertyItem } from './types.mts';

function escapeHtml(raw: string | number | undefined | null): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildRequirementChips(
  requirements?: RawStoredRequirements | null,
  language?: string,
): string[] {
  const chips: string[] = [];
  if (requirements) {
    const labels = resolveSidePanelLabels(language);
    if (Array.isArray(requirements.zones) && requirements.zones.length > 0) {
      chips.push(requirements.zones.slice(0, 3).join(', '));
    }
    if (typeof requirements.maxPrice === 'number' && requirements.maxPrice > 0) {
      chips.push(`≤ ${Math.round(requirements.maxPrice).toLocaleString(labels.numberLocale)} €`);
    }
    if (typeof requirements.minRooms === 'number' && requirements.minRooms > 0) {
      chips.push(`${requirements.minRooms}+ ${labels.roomsUnit}`);
    }
    if (typeof requirements.minBathrooms === 'number' && requirements.minBathrooms > 0) {
      chips.push(`${requirements.minBathrooms}+ ${labels.bathroomsUnit}`);
    }
    if (typeof requirements.minAreaM2 === 'number' && requirements.minAreaM2 > 0) {
      chips.push(`${requirements.minAreaM2}+ m²`);
    }
    if (Array.isArray(requirements.mustHave) && requirements.mustHave.length > 0) {
      for (const feat of requirements.mustHave.slice(0, 3)) {
        if (typeof feat === 'string' && feat.trim()) {
          chips.push(feat.trim());
        }
      }
    }
  }
  return chips.slice(0, 8);
}

export function renderNativeSidePanelHtml(params: {
  items: SidePanelPropertyItem[];
  requirements?: RawStoredRequirements | null;
  highlightedPropertyId?: string | null;
  language?: string;
}): string {
  const labels: SidePanelLocaleLabels = resolveSidePanelLabels(params.language);
  const reqChips = buildRequirementChips(params.requirements, params.language);

  const reqStrip =
    reqChips.length > 0
      ? `<section class="req-strip">
          <div class="req-title">${escapeHtml(labels.requirementsTitle)}</div>
          <div class="req-chips">${reqChips
            .map((chip) => `<span class="req-chip">${escapeHtml(chip)}</span>`)
            .join('')}</div>
        </section>`
      : '';

  const listBody =
    params.items.length === 0
      ? `<div class="empty">
          <div class="empty-star">★</div>
          <div class="empty-title">${escapeHtml(labels.emptyTitle)}</div>
          <div class="empty-hint">${escapeHtml(labels.emptyHint)}</div>
        </div>`
      : params.items
          .map((item) => {
            const isHighlighted = Boolean(
              params.highlightedPropertyId && item.id === params.highlightedPropertyId,
            );
            const statusText = labels.statusLabels[item.status] ?? item.status;
            const safeUrl = item.url && /^https?:\/\//i.test(item.url) ? item.url : '';
            const safePortalHomeUrl =
              item.portalHomeUrl && /^https?:\/\//i.test(item.portalHomeUrl)
                ? item.portalHomeUrl
                : '';
            const portalLabel = item.portal?.trim() ?? '';
            const notesCount =
              Array.isArray(item.noteItems) && item.noteItems.length > 0
                ? item.noteItems.length
                : item.notes?.trim()
                  ? 1
                  : 0;
            const notesUnit = notesCount === 1 ? labels.notesUnitSingular : labels.notesUnitPlural;
            const originHtml =
              portalLabel && safePortalHomeUrl
                ? `<a class="origin-pill" href="${escapeHtml(safePortalHomeUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(labels.originPrefix)}: ${escapeHtml(portalLabel)} ↗</a>`
                : portalLabel
                  ? `<span class="origin-pill">${escapeHtml(labels.originPrefix)}: ${escapeHtml(portalLabel)}</span>`
                  : '';
            const priceLabel =
              typeof item.price === 'number' && item.price > 0
                ? `${Math.round(item.price).toLocaleString(labels.numberLocale)} €`
                : item.rawPriceText?.trim() || labels.noPrice;

            const specs: string[] = [];
            if (typeof item.rooms === 'number') specs.push(`${item.rooms} ${labels.roomsUnit}`);
            if (typeof item.bathrooms === 'number')
              specs.push(`${item.bathrooms} ${labels.bathroomsUnit}`);
            if (typeof item.areaM2 === 'number') specs.push(`${item.areaM2} m²`);
            if (item.hasTerrace) specs.push(labels.terraceFeature);
            if (item.hasGarage) specs.push(labels.garageFeature);
            if (item.hasElevator) specs.push(labels.elevatorFeature);

            const starsHtml = [1, 2, 3, 4, 5]
              .map((star) => {
                const filled = star <= item.effectiveRating;
                return `<button type="button" class="star-btn ${filled ? 'filled' : ''}" data-action="rate" data-id="${escapeHtml(item.id)}" data-rating="${star}" title="${star}/5 ★">★</button>`;
              })
              .join('');

            const criteriaHtml =
              item.criteria.length > 0
                ? `<div class="criteria-row">${item.criteria
                    .map((c) => {
                      const icon = c.status === 'match' ? '✓' : c.status === 'partial' ? '~' : '✕';
                      const detail = c.detail ? ` ${c.detail}` : '';
                      return `<span class="crit crit-${escapeHtml(c.status)}">${icon} ${escapeHtml(c.label)}${escapeHtml(detail)}</span>`;
                    })
                    .join('')}</div>`
                : '';

            const scoreClass =
              item.matchScore >= 75 ? 'high' : item.matchScore >= 50 ? 'mid' : 'low';

            return `<article class="card ${isHighlighted ? 'highlighted' : ''}" data-property-id="${escapeHtml(item.id)}">
              <div class="card-top">
                <div class="badges">
                  <span class="status-badge">${escapeHtml(statusText)}</span>
                  ${item.bookmarkId ? `<span class="bookmark-badge">★ ${escapeHtml(labels.bookmarkBadge)}</span>` : ''}
                  ${isHighlighted ? `<span class="new-badge">${escapeHtml(labels.newBadge)}</span>` : ''}
                </div>
                <span class="price-pill">${escapeHtml(priceLabel)}</span>
              </div>
              <h3 class="card-title">${
                safeUrl
                  ? `<a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.title)}</a>`
                  : escapeHtml(item.title)
              }</h3>
              ${
                item.zone || originHtml
                  ? `<div class="meta-row">${item.zone ? `<span class="meta">${escapeHtml(item.zone)}</span>` : ''}${originHtml}</div>`
                  : ''
              }
              ${
                specs.length > 0
                  ? `<div class="specs">${specs.map((s) => `<span class="spec-chip">${escapeHtml(s)}</span>`).join('')}</div>`
                  : ''
              }
              <div class="rating-row">
                <div class="stars">${starsHtml}</div>
                <div class="score-group">
                  <span class="match-pill match-${scoreClass}">${item.matchScore}${escapeHtml(labels.matchSuffix)}</span>
                  <span class="mode-tag ${item.isManualRating ? 'manual' : 'auto'}">${escapeHtml(
                    item.isManualRating ? labels.manualBadge : labels.autoBadge,
                  )}</span>
                  ${
                    item.isManualRating
                      ? `<button type="button" class="reset-btn" data-action="reset-rate" data-id="${escapeHtml(item.id)}" title="${escapeHtml(labels.resetRatingTitle)}">↺</button>`
                      : ''
                  }
                </div>
              </div>
              ${criteriaHtml}
              ${item.notes ? `<p class="notes">${escapeHtml(item.notes.slice(0, 180))}</p>` : ''}
              <div class="card-actions">
                <div class="card-actions-left">
                  ${
                    safeUrl
                      ? `<a class="link-btn" href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(labels.openListing)} ↗</a>`
                      : ''
                  }
                  <button type="button" class="notes-btn" data-action="open-workspace" data-id="${escapeHtml(item.id)}">💬 ${notesCount} ${escapeHtml(notesUnit)}</button>
                </div>
                <button type="button" class="remove-btn" data-action="remove" data-id="${escapeHtml(item.id)}">${escapeHtml(labels.removeProperty)}</button>
              </div>
            </article>`;
          })
          .join('');

  return `<div class="shell">
    <header class="header">
      <div class="brand">
        <div class="logo">n<span>h</span></div>
        <div class="title-wrap">
          <div class="title-row">
            <h1 class="title">${escapeHtml(labels.panelTitle)}</h1>
            <span class="count-badge">${params.items.length}</span>
          </div>
          <div class="subtitle">${escapeHtml(labels.panelSubtitle)}</div>
        </div>
      </div>
      <button type="button" class="workspace-btn" data-action="open-workspace">${escapeHtml(labels.openWorkspace)} ↗</button>
    </header>
    ${reqStrip}
    <main class="list">${listBody}</main>
  </div>`;
}
