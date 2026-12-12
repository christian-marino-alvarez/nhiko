import type { SidePanelLocaleLabels } from './constants.mts';
import type { SidePanelPropertyItem } from './types.mts';

export interface DockedSidePanelScriptArgs {
  hostElementId: string;
  runtimeMessageType: string;
  highlightedPropertyId: string | null;
  labels: SidePanelLocaleLabels;
  items: SidePanelPropertyItem[];
  requirementChips: string[];
}

export function renderDockedSidePanelScript(args: DockedSidePanelScriptArgs): {
  rendered: boolean;
  count: number;
} {
  const esc = (raw: string | number | undefined | null): string =>
    String(raw ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const formatPrice = (item: SidePanelPropertyItem): string => {
    let label = args.labels.noPrice;
    if (typeof item.price === 'number' && item.price > 0) {
      label = `${Math.round(item.price).toLocaleString(args.labels.numberLocale)} €`;
    } else if (item.rawPriceText && item.rawPriceText.trim()) {
      label = item.rawPriceText.trim();
    }
    return label;
  };

  const sendAction = (payload: Record<string, unknown>): void => {
    try {
      if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
        void chrome.runtime
          .sendMessage({
            type: args.runtimeMessageType,
            ...payload,
          })
          .catch(() => {});
      }
    } catch {
      // Ignore invalidated extension context
    }
  };

  let host = document.getElementById(args.hostElementId);
  const isNewHost = !host;
  if (!host) {
    host = document.createElement('div');
    host.id = args.hostElementId;
    host.style.position = 'fixed';
    host.style.top = '0';
    host.style.right = '0';
    host.style.height = '100vh';
    host.style.width = 'min(392px, 92vw)';
    host.style.zIndex = '2147483646';
    host.style.pointerEvents = 'auto';
    host.style.boxSizing = 'border-box';
    (document.documentElement || document.body).appendChild(host);
  }

  const shadow = host.shadowRoot ?? host.attachShadow({ mode: 'open' });

  const reqChipsHtml =
    args.requirementChips.length > 0
      ? `<div class="req-strip">
          <div class="req-title">${esc(args.labels.requirementsTitle)}</div>
          <div class="req-chips">${args.requirementChips
            .map((chip) => `<span class="req-chip">${esc(chip)}</span>`)
            .join('')}</div>
        </div>`
      : '';

  const cardsHtml =
    args.items.length === 0
      ? `<div class="empty">
          <div class="empty-star">★</div>
          <div class="empty-title">${esc(args.labels.emptyTitle)}</div>
          <div class="empty-hint">${esc(args.labels.emptyHint)}</div>
        </div>`
      : args.items
          .map((item) => {
            const isHighlighted = Boolean(
              args.highlightedPropertyId && item.id === args.highlightedPropertyId,
            );
            const statusText = args.labels.statusLabels[item.status] ?? item.status;
            const safeUrl =
              item.url && /^https?:\/\//i.test(item.url) ? item.url : '';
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
            const notesUnit =
              notesCount === 1
                ? args.labels.notesUnitSingular
                : args.labels.notesUnitPlural;
            const originHtml =
              portalLabel && safePortalHomeUrl
                ? `<a class="origin-pill" href="${esc(safePortalHomeUrl)}" target="_blank" rel="noopener noreferrer">${esc(args.labels.originPrefix)}: ${esc(portalLabel)} ↗</a>`
                : portalLabel
                  ? `<span class="origin-pill">${esc(args.labels.originPrefix)}: ${esc(portalLabel)}</span>`
                  : '';
            const specs: string[] = [];
            if (typeof item.rooms === 'number') {
              specs.push(`${item.rooms} ${args.labels.roomsUnit}`);
            }
            if (typeof item.bathrooms === 'number') {
              specs.push(`${item.bathrooms} ${args.labels.bathroomsUnit}`);
            }
            if (typeof item.areaM2 === 'number') {
              specs.push(`${item.areaM2} m²`);
            }
            if (item.hasTerrace) specs.push(args.labels.terraceFeature);
            if (item.hasGarage) specs.push(args.labels.garageFeature);
            if (item.hasElevator) specs.push(args.labels.elevatorFeature);

            const starsHtml = [1, 2, 3, 4, 5]
              .map((star) => {
                const filled = star <= item.effectiveRating;
                return `<button type="button" class="star-btn ${filled ? 'filled' : ''}" data-action="rate" data-id="${esc(item.id)}" data-rating="${star}" title="${star}/5 ★" aria-label="${star}/5">★</button>`;
              })
              .join('');

            const criteriaHtml =
              item.criteria.length > 0
                ? `<div class="criteria-row">${item.criteria
                    .map((c) => {
                      const icon = c.status === 'match' ? '✓' : c.status === 'partial' ? '~' : '✕';
                      const detail = c.detail ? ` ${c.detail}` : '';
                      return `<span class="crit crit-${esc(c.status)}">${icon} ${esc(c.label)}${esc(detail)}</span>`;
                    })
                    .join('')}</div>`
                : '';

            const scoreClass =
              item.matchScore >= 75 ? 'high' : item.matchScore >= 50 ? 'mid' : 'low';

            return `<article class="card ${isHighlighted ? 'highlighted' : ''}" data-property-id="${esc(item.id)}">
              <div class="card-top">
                <div class="badges">
                  <span class="status-badge">${esc(statusText)}</span>
                  ${item.bookmarkId ? `<span class="bookmark-badge">★ ${esc(args.labels.bookmarkBadge)}</span>` : ''}
                  ${isHighlighted ? `<span class="new-badge">${esc(args.labels.newBadge)}</span>` : ''}
                </div>
                <span class="price-pill">${esc(formatPrice(item))}</span>
              </div>
              <h3 class="card-title">${
                safeUrl
                  ? `<a href="${esc(safeUrl)}" target="_blank" rel="noopener noreferrer">${esc(item.title)}</a>`
                  : esc(item.title)
              }</h3>
              ${
                item.zone || originHtml
                  ? `<div class="meta-row">${item.zone ? `<span class="meta">${esc(item.zone)}</span>` : ''}${originHtml}</div>`
                  : ''
              }
              ${
                specs.length > 0
                  ? `<div class="specs">${specs.map((s) => `<span class="spec-chip">${esc(s)}</span>`).join('')}</div>`
                  : ''
              }
              <div class="rating-row">
                <div class="stars" role="group" aria-label="${esc(args.labels.ratingAriaLabel)}">${starsHtml}</div>
                <div class="score-group">
                  <span class="match-pill match-${scoreClass}">${item.matchScore}${esc(args.labels.matchSuffix)}</span>
                  <span class="mode-tag ${item.isManualRating ? 'manual' : 'auto'}">${esc(
                    item.isManualRating ? args.labels.manualBadge : args.labels.autoBadge,
                  )}</span>
                  ${
                    item.isManualRating
                      ? `<button type="button" class="reset-btn" data-action="reset-rate" data-id="${esc(item.id)}" title="${esc(args.labels.resetRatingTitle)}">↺</button>`
                      : ''
                  }
                </div>
              </div>
              ${criteriaHtml}
              ${item.notes ? `<p class="notes">${esc(item.notes.slice(0, 180))}</p>` : ''}
              <div class="card-actions">
                <div class="card-actions-left">
                  ${
                    safeUrl
                      ? `<a class="link-btn" href="${esc(safeUrl)}" target="_blank" rel="noopener noreferrer">${esc(args.labels.openListing)} ↗</a>`
                      : ''
                  }
                  <button type="button" class="notes-btn" data-action="open-workspace" data-id="${esc(item.id)}">💬 ${notesCount} ${esc(notesUnit)}</button>
                </div>
                <button type="button" class="remove-btn" data-action="remove" data-id="${esc(item.id)}">${esc(args.labels.removeProperty)}</button>
              </div>
            </article>`;
          })
          .join('');

  shadow.innerHTML = `
    <style>
      :host {
        all: initial;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      }
      * {
        box-sizing: border-box;
      }
      .shell {
        height: 100vh;
        width: 100%;
        display: flex;
        flex-direction: column;
        background: #FAF8F5;
        color: #14213D;
        border-left: 1px solid rgba(20, 33, 61, 0.14);
        box-shadow: -10px 0 32px rgba(20, 33, 61, 0.16);
        animation: ${isNewHost ? 'nhikoSlideIn 0.22s ease-out' : 'none'};
      }
      @keyframes nhikoSlideIn {
        from { transform: translateX(100%); opacity: 0.7; }
        to { transform: translateX(0); opacity: 1; }
      }
      .header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 14px 16px;
        background: #14213D;
        color: #FAF8F5;
        flex-shrink: 0;
      }
      .brand {
        display: flex;
        align-items: center;
        gap: 10px;
        min-width: 0;
      }
      .logo {
        width: 30px;
        height: 30px;
        border-radius: 8px;
        background: #FAF8F5;
        color: #14213D;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        font-weight: 800;
        font-size: 13px;
        letter-spacing: -0.04em;
        flex-shrink: 0;
      }
      .logo span {
        color: #C89B5E;
      }
      .title-wrap {
        min-width: 0;
      }
      .title-row {
        display: flex;
        align-items: center;
        gap: 7px;
      }
      .title {
        font-size: 15px;
        font-weight: 700;
        margin: 0;
        line-height: 1.2;
      }
      .count-badge {
        background: #C89B5E;
        color: #14213D;
        font-size: 11px;
        font-weight: 800;
        padding: 2px 7px;
        border-radius: 999px;
      }
      .subtitle {
        font-size: 11px;
        color: rgba(250, 248, 245, 0.78);
        margin-top: 2px;
      }
      .header-actions {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-shrink: 0;
      }
      .workspace-btn {
        background: #FBF3E4;
        color: #14213D;
        border: 1px solid rgba(200, 155, 94, 0.5);
        border-radius: 999px;
        padding: 5px 10px;
        font-size: 11px;
        font-weight: 700;
        cursor: pointer;
        white-space: nowrap;
      }
      .workspace-btn:hover {
        background: #C89B5E;
        color: #14213D;
      }
      .close-btn {
        background: rgba(250, 248, 245, 0.12);
        color: #FAF8F5;
        border: none;
        width: 30px;
        height: 30px;
        border-radius: 999px;
        cursor: pointer;
        font-size: 14px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }
      .close-btn:hover {
        background: rgba(250, 248, 245, 0.24);
      }
      .req-strip {
        padding: 10px 14px;
        background: #F1ECE3;
        border-bottom: 1px solid rgba(20, 33, 61, 0.08);
        flex-shrink: 0;
      }
      .req-title {
        font-size: 10px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.06em;
        color: rgba(20, 33, 61, 0.65);
        margin-bottom: 6px;
      }
      .req-chips {
        display: flex;
        flex-wrap: wrap;
        gap: 5px;
      }
      .req-chip {
        font-size: 11px;
        font-weight: 600;
        padding: 3px 8px;
        border-radius: 999px;
        background: #FFFFFF;
        color: #14213D;
        border: 1px solid rgba(20, 33, 61, 0.12);
      }
      .list {
        flex: 1;
        overflow-y: auto;
        padding: 12px 14px 20px;
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .empty {
        margin: auto 8px;
        text-align: center;
        padding: 28px 18px;
        background: #FFFFFF;
        border-radius: 14px;
        border: 1px dashed rgba(20, 33, 61, 0.18);
      }
      .empty-star {
        font-size: 28px;
        color: #C89B5E;
        margin-bottom: 8px;
      }
      .empty-title {
        font-size: 14px;
        font-weight: 700;
        margin-bottom: 6px;
      }
      .empty-hint {
        font-size: 12px;
        line-height: 1.45;
        color: rgba(20, 33, 61, 0.7);
      }
      .card {
        background: #FFFFFF;
        border-radius: 14px;
        padding: 13px 14px;
        border: 1px solid rgba(20, 33, 61, 0.1);
        box-shadow: 0 2px 8px rgba(20, 33, 61, 0.05);
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .card.highlighted {
        border: 2px solid #C89B5E;
        box-shadow: 0 4px 16px rgba(200, 155, 94, 0.25);
      }
      .card-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .badges {
        display: flex;
        align-items: center;
        gap: 5px;
        flex-wrap: wrap;
      }
      .status-badge {
        font-size: 10px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        padding: 2px 7px;
        border-radius: 999px;
        background: rgba(20, 33, 61, 0.08);
        color: #14213D;
      }
      .new-badge {
        font-size: 10px;
        font-weight: 700;
        padding: 2px 7px;
        border-radius: 999px;
        background: #C89B5E;
        color: #14213D;
      }
      .bookmark-badge {
        font-size: 10px;
        font-weight: 700;
        padding: 2px 7px;
        border-radius: 999px;
        background: #FBF3E4;
        color: #7C5217;
        border: 1px solid rgba(200, 155, 94, 0.45);
      }
      .price-pill {
        font-size: 14px;
        font-weight: 800;
        color: #14213D;
        white-space: nowrap;
      }
      .card-title {
        margin: 0;
        font-size: 14px;
        font-weight: 700;
        line-height: 1.3;
      }
      .card-title a {
        color: #14213D;
        text-decoration: none;
      }
      .card-title a:hover {
        text-decoration: underline;
      }
      .meta-row {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 6px;
      }
      .meta {
        font-size: 12px;
        color: rgba(20, 33, 61, 0.68);
      }
      .origin-pill {
        font-size: 11px;
        font-weight: 600;
        padding: 2px 8px;
        border-radius: 999px;
        background: #FBF3E4;
        color: #14213D;
        border: 1px solid rgba(200, 155, 94, 0.4);
        text-decoration: none;
        display: inline-flex;
        align-items: center;
      }
      a.origin-pill:hover {
        background: #F3E5CA;
      }
      .specs {
        display: flex;
        flex-wrap: wrap;
        gap: 5px;
      }
      .spec-chip {
        font-size: 11px;
        padding: 2px 7px;
        border-radius: 6px;
        background: #F4F1EA;
        color: #14213D;
        font-weight: 500;
      }
      .rating-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 6px 8px;
        border-radius: 10px;
        background: #FAF8F5;
      }
      .stars {
        display: inline-flex;
        align-items: center;
        gap: 2px;
      }
      .star-btn {
        background: none;
        border: none;
        padding: 0 1px;
        font-size: 19px;
        line-height: 1;
        cursor: pointer;
        color: rgba(20, 33, 61, 0.22);
        transition: transform 0.1s ease, color 0.12s ease;
      }
      .star-btn.filled {
        color: #D49B35;
      }
      .star-btn:hover {
        transform: scale(1.16);
        color: #C89B5E;
      }
      .score-group {
        display: inline-flex;
        align-items: center;
        gap: 5px;
      }
      .match-pill {
        font-size: 11px;
        font-weight: 700;
        padding: 2px 7px;
        border-radius: 999px;
      }
      .match-high {
        background: #E4F5EA;
        color: #166534;
      }
      .match-mid {
        background: #FEF3C7;
        color: #92400E;
      }
      .match-low {
        background: #FEE2E2;
        color: #991B1B;
      }
      .mode-tag {
        font-size: 10px;
        font-weight: 700;
        padding: 2px 6px;
        border-radius: 6px;
      }
      .mode-tag.auto {
        background: rgba(20, 33, 61, 0.08);
        color: rgba(20, 33, 61, 0.78);
      }
      .mode-tag.manual {
        background: rgba(200, 155, 94, 0.24);
        color: #7C5217;
      }
      .reset-btn {
        border: none;
        background: none;
        cursor: pointer;
        color: rgba(20, 33, 61, 0.65);
        font-size: 13px;
        padding: 0 2px;
      }
      .reset-btn:hover {
        color: #14213D;
      }
      .criteria-row {
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
      }
      .crit {
        font-size: 10.5px;
        font-weight: 600;
        padding: 2px 6px;
        border-radius: 6px;
      }
      .crit-match {
        background: #ECFDF3;
        color: #166534;
      }
      .crit-partial {
        background: #FFFBEB;
        color: #92400E;
      }
      .crit-miss {
        background: #FEF2F2;
        color: #991B1B;
      }
      .notes {
        margin: 0;
        font-size: 12px;
        line-height: 1.4;
        color: rgba(20, 33, 61, 0.78);
      }
      .card-actions {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding-top: 4px;
        border-top: 1px solid rgba(20, 33, 61, 0.07);
      }
      .card-actions-left {
        display: flex;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;
      }
      .notes-btn {
        background: #F4F1EA;
        border: 1px solid rgba(20, 33, 61, 0.12);
        border-radius: 999px;
        font-size: 11px;
        font-weight: 600;
        color: #14213D;
        cursor: pointer;
        padding: 3px 9px;
      }
      .notes-btn:hover {
        background: #FBF3E4;
        border-color: rgba(200, 155, 94, 0.6);
      }
      .link-btn {
        font-size: 12px;
        font-weight: 700;
        color: #14213D;
        text-decoration: none;
      }
      .link-btn:hover {
        color: #9E7334;
        text-decoration: underline;
      }
      .remove-btn {
        background: none;
        border: none;
        font-size: 11.5px;
        font-weight: 600;
        color: rgba(153, 27, 27, 0.8);
        cursor: pointer;
        padding: 2px 6px;
        border-radius: 6px;
      }
      .remove-btn:hover {
        background: #FEF2F2;
        color: #991B1B;
      }
    </style>
    <aside class="shell" role="complementary" aria-label="${esc(args.labels.panelTitle)}">
      <header class="header">
        <div class="brand">
          <div class="logo">n<span>h</span></div>
          <div class="title-wrap">
            <div class="title-row">
              <h2 class="title">${esc(args.labels.panelTitle)}</h2>
              <span class="count-badge">${args.items.length}</span>
            </div>
            <div class="subtitle">${esc(args.labels.panelSubtitle)}</div>
          </div>
        </div>
        <div class="header-actions">
          <button type="button" class="workspace-btn" data-action="open-workspace" title="${esc(args.labels.openWorkspace)}">${esc(args.labels.openWorkspace)} ↗</button>
          <button type="button" class="close-btn" data-action="close" title="${esc(args.labels.closePanel)}" aria-label="${esc(args.labels.closePanel)}">✕</button>
        </div>
      </header>
      ${reqChipsHtml}
      <div class="list">${cardsHtml}</div>
    </aside>
  `;

  const shadowBound = shadow as ShadowRoot & { __nhikoSidePanelClickBound?: boolean };
  if (!shadowBound.__nhikoSidePanelClickBound) {
    shadowBound.__nhikoSidePanelClickBound = true;
    shadow.addEventListener('click', (event: Event) => {
      const target = event.target as HTMLElement | null;
      const actionBtn = target?.closest<HTMLElement>('[data-action]');
      if (actionBtn) {
        const action = actionBtn.getAttribute('data-action');
        const propertyId = actionBtn.getAttribute('data-id') ?? '';

        switch (action) {
          case 'close':
            host?.remove();
            sendAction({ action: 'close' });
            break;
          case 'rate': {
            const rating = Number(actionBtn.getAttribute('data-rating') ?? '0');
            if (propertyId && rating >= 1 && rating <= 5) {
              sendAction({ action: 'rate', propertyId, rating });
            }
            break;
          }
          case 'reset-rate':
            if (propertyId) {
              sendAction({ action: 'rate', propertyId, rating: null });
            }
            break;
          case 'remove':
            if (propertyId) {
              sendAction({ action: 'remove', propertyId });
            }
            break;
          case 'open-workspace':
            sendAction({
              action: 'open-workspace',
              ...(propertyId ? { propertyId } : {}),
              tab: 'properties',
            });
            break;
          default:
            break;
        }
      }
    });
  }

  return {
    rendered: true,
    count: args.items.length,
  };
}

export function closeDockedSidePanelScript(args: { hostElementId: string }): {
  closed: boolean;
} {
  const existing = document.getElementById(args.hostElementId);
  const closed = Boolean(existing);
  if (existing) {
    existing.remove();
  }
  return { closed };
}
