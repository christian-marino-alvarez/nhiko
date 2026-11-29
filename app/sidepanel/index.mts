import {
  SIDE_PANEL_DEFAULT_LANGUAGE,
  SIDE_PANEL_RUNTIME_MESSAGE_TYPE,
  SIDE_PANEL_STATE_STORAGE_KEY,
  SIDE_PANEL_USER_PROPERTIES_INDEX_KEY,
  SIDE_PANEL_USER_PROPERTY_DETAIL_PREFIX,
  SIDE_PANEL_USER_REQUIREMENTS_KEY,
} from '@nhiko/capability-side-panel/constants';
import { renderNativeSidePanelHtml } from '@nhiko/capability-side-panel/renderer';
import {
  buildSidePanelPropertyItems,
  type RawStoredPropertyRecord,
  type RawStoredRequirements,
} from '@nhiko/capability-side-panel/scoring';

const rootEl = document.getElementById('sidepanel-root');

async function loadAndRender(): Promise<void> {
  if (rootEl && typeof chrome !== 'undefined' && chrome.storage?.local) {
    const stored = await chrome.storage.local.get([
      SIDE_PANEL_USER_PROPERTIES_INDEX_KEY,
      SIDE_PANEL_USER_REQUIREMENTS_KEY,
      SIDE_PANEL_STATE_STORAGE_KEY,
    ]);
    const rawProperties = Array.isArray(stored[SIDE_PANEL_USER_PROPERTIES_INDEX_KEY])
      ? (stored[SIDE_PANEL_USER_PROPERTIES_INDEX_KEY] as RawStoredPropertyRecord[])
      : [];
    const requirements =
      stored[SIDE_PANEL_USER_REQUIREMENTS_KEY] &&
      typeof stored[SIDE_PANEL_USER_REQUIREMENTS_KEY] === 'object'
        ? (stored[SIDE_PANEL_USER_REQUIREMENTS_KEY] as RawStoredRequirements)
        : null;
    const panelState = stored[SIDE_PANEL_STATE_STORAGE_KEY] as
      | { language?: string; highlightedPropertyId?: string | null }
      | undefined;
    const language = panelState?.language || SIDE_PANEL_DEFAULT_LANGUAGE;

    const detailKeys = rawProperties
      .slice(0, 30)
      .map((prop) => `${SIDE_PANEL_USER_PROPERTY_DETAIL_PREFIX}${prop.id}`);
    const detailsById: Record<
      string,
      { notes?: string; description?: string; pros?: string[]; cons?: string[] }
    > = {};
    if (detailKeys.length > 0) {
      const rawDetails = await chrome.storage.local.get(detailKeys);
      for (const prop of rawProperties.slice(0, 30)) {
        const detail = rawDetails[`${SIDE_PANEL_USER_PROPERTY_DETAIL_PREFIX}${prop.id}`] as
          | { notes?: string; description?: string; pros?: string[]; cons?: string[] }
          | undefined;
        if (detail && typeof detail === 'object') {
          detailsById[prop.id] = detail;
        }
      }
    }

    const items = buildSidePanelPropertyItems(rawProperties, requirements, language, detailsById);
    rootEl.innerHTML = renderNativeSidePanelHtml({
      items,
      requirements,
      highlightedPropertyId: panelState?.highlightedPropertyId ?? null,
      language,
    });
  }
}

rootEl?.addEventListener('click', (event: Event) => {
  const target = event.target as HTMLElement | null;
  const actionBtn = target?.closest<HTMLElement>('[data-action]');
  if (actionBtn && typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
    const action = actionBtn.getAttribute('data-action');
    const propertyId = actionBtn.getAttribute('data-id') ?? '';
    if (action === 'rate' && propertyId) {
      const rating = Number(actionBtn.getAttribute('data-rating') ?? '0');
      if (rating >= 1 && rating <= 5) {
        void chrome.runtime
          .sendMessage({
            type: SIDE_PANEL_RUNTIME_MESSAGE_TYPE,
            action: 'rate',
            propertyId,
            rating,
          })
          .catch(() => {});
      }
    } else if (action === 'reset-rate' && propertyId) {
      void chrome.runtime
        .sendMessage({
          type: SIDE_PANEL_RUNTIME_MESSAGE_TYPE,
          action: 'rate',
          propertyId,
          rating: null,
        })
        .catch(() => {});
    } else if (action === 'remove' && propertyId) {
      void chrome.runtime
        .sendMessage({
          type: SIDE_PANEL_RUNTIME_MESSAGE_TYPE,
          action: 'remove',
          propertyId,
        })
        .catch(() => {});
    }
  }
});

if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (
      areaName === 'local' &&
      (changes[SIDE_PANEL_USER_PROPERTIES_INDEX_KEY] ||
        changes[SIDE_PANEL_USER_REQUIREMENTS_KEY] ||
        changes[SIDE_PANEL_STATE_STORAGE_KEY])
    ) {
      void loadAndRender();
    }
  });
}

void loadAndRender();
