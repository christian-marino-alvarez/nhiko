import { WORKSPACE_TABS, type WorkspaceLocaleLabels } from './constants.mts';
import {
  escapeHtml,
  extractWorkspaceDataset,
  resolveWorkspaceLabels,
  type WorkspaceDataset,
} from './helpers.mts';
import { renderAppointmentsTab } from './render-appointments.mts';
import { renderHistoryTab } from './render-history.mts';
import { renderPersonalDataTab, renderSensitiveDataTab } from './render-privacy.mts';
import { renderPropertiesTab } from './render-properties.mts';
import type {
  WorkspaceBookmarksState,
  WorkspaceConfirmModal,
  WorkspaceEnginesStatus,
  WorkspaceTab,
  WorkspaceUiState,
} from './types.mts';

function resolveTabBadgeCount(tab: WorkspaceTab, dataset: WorkspaceDataset): number | null {
  let count: number | null = null;
  switch (tab) {
    case 'properties':
      count = dataset.properties.length;
      break;
    case 'appointments':
      count = dataset.appointments.length;
      break;
    case 'history':
      count = dataset.history.length;
      break;
    default:
      break;
  }
  return count;
}

function renderWipeOptionsHtml(
  modal: WorkspaceConfirmModal,
  labels: WorkspaceLocaleLabels,
): string {
  const embChecked = modal.includeEmbeddings ? ' checked' : '';
  const cacheChecked = modal.includeCacheModels ? ' checked' : '';
  const bkmChecked = modal.includeBookmarks ? ' checked' : '';
  const safeEmbLabel = escapeHtml(labels.modal.wipeEmbeddingsLabel);
  const safeCacheLabel = escapeHtml(labels.modal.wipeCacheLabel);
  const safeBkmLabel = escapeHtml(labels.modal.wipeBookmarksLabel);

  const html = `<div class="nh-stack-sm">
    <label class="nh-check-row">
      <input type="checkbox" id="nh-wipe-embeddings"${embChecked} data-action="toggle-wipe-option" data-option="embeddings" />
      <span>${safeEmbLabel}</span>
    </label>
    <label class="nh-check-row">
      <input type="checkbox" id="nh-wipe-cache"${cacheChecked} data-action="toggle-wipe-option" data-option="cache" />
      <span>${safeCacheLabel}</span>
    </label>
    <label class="nh-check-row">
      <input type="checkbox" id="nh-wipe-bookmarks"${bkmChecked} data-action="toggle-wipe-option" data-option="bookmarks" />
      <span>${safeBkmLabel}</span>
    </label>
  </div>`;
  return html;
}

function renderConfirmModal(
  modal: WorkspaceConfirmModal | null,
  labels: WorkspaceLocaleLabels,
): string {
  let html = '';
  if (modal) {
    let title = labels.modal.deleteKeyTitle;
    let body = `${labels.modal.deleteKeyBody} (${modal.storageKey ?? ''})`;
    let extraCheckboxes = '';

    switch (modal.kind) {
      case 'clear-history':
        title = labels.modal.clearHistoryTitle;
        body = labels.modal.clearHistoryBody;
        break;
      case 'wipe-all':
        title = labels.modal.wipeAllTitle;
        body = labels.modal.wipeAllBody;
        extraCheckboxes = renderWipeOptionsHtml(modal, labels);
        break;
      case 'delete-key':
      default:
        break;
    }

    const safeTitle = escapeHtml(title);
    const safeBody = escapeHtml(body);
    const safeCancel = escapeHtml(labels.modal.cancel);
    const safeConfirm = escapeHtml(labels.modal.confirm);

    html = `<div class="nh-modal-backdrop" data-action="close-confirm-backdrop">
      <div class="nh-modal-card" role="alertdialog" aria-modal="true">
        <h3 class="nh-section-title nh-heading-sm">${safeTitle}</h3>
        <p class="nh-section-subtitle nh-text-flush">${safeBody}</p>
        ${extraCheckboxes}
        <div class="nh-card-top nh-modal-actions">
          <button type="button" class="nh-btn-secondary" data-action="close-confirm">${safeCancel}</button>
          <button type="button" class="nh-btn-danger" data-action="confirm-action">${safeConfirm}</button>
        </div>
      </div>
    </div>`;
  }
  return html;
}

function renderActiveTabContent(params: {
  dataset: WorkspaceDataset;
  storageEntries: Record<string, unknown>;
  bookmarksState: WorkspaceBookmarksState;
  enginesStatus: WorkspaceEnginesStatus;
  uiState: WorkspaceUiState;
  labels: WorkspaceLocaleLabels;
  highlightedPropertyId?: string | null;
}): string {
  const {
    dataset,
    storageEntries,
    bookmarksState,
    enginesStatus,
    uiState,
    labels,
    highlightedPropertyId,
  } = params;
  let content = '';

  switch (uiState.activeTab) {
    case 'appointments':
      content = renderAppointmentsTab({
        appointments: dataset.appointments,
        properties: dataset.properties,
        uiState,
        labels,
      });
      break;
    case 'history':
      content = renderHistoryTab({
        history: dataset.history,
        properties: dataset.properties,
        uiState,
        labels,
      });
      break;
    case 'personal-data':
      content = renderPersonalDataTab({
        dataset,
        bookmarksState,
        enginesStatus,
        uiState,
        labels,
      });
      break;
    case 'sensitive-data':
      content = renderSensitiveDataTab({
        dataset,
        storageEntries,
        enginesStatus,
        uiState,
        labels,
      });
      break;
    case 'properties':
    default:
      content = renderPropertiesTab({
        properties: dataset.properties,
        bookmarksState,
        uiState,
        labels,
        highlightedPropertyId,
      });
      break;
  }
  return content;
}

export function renderWorkspaceNavHtml(params: {
  storageEntries: Record<string, unknown>;
  uiState: WorkspaceUiState;
  language?: string;
}): string {
  const labels = resolveWorkspaceLabels(params.language);
  const dataset = extractWorkspaceDataset(params.storageEntries, params.language);
  const tabsHtml = WORKSPACE_TABS.map((tab) => {
    const activeClass = params.uiState.activeTab === tab ? ' active' : '';
    const count = resolveTabBadgeCount(tab, dataset);
    const countHtml = count !== null ? `<span class="nh-tab-count">${count}</span>` : '';
    const safeLabel = escapeHtml(labels.tabs[tab]);
    return `<button type="button" class="nh-tab-btn${activeClass}" data-action="switch-tab" data-tab="${tab}">${safeLabel}${countHtml}</button>`;
  }).join('');

  const safeBadge = escapeHtml(labels.localOnlyBadge);
  const html = `<nav class="nh-nav-tabs" aria-label="Workspace">${tabsHtml}</nav><span class="nh-local-badge">${safeBadge}</span>`;
  return html;
}

function renderToastHtml(
  toastMessage: string | null | undefined,
  toastId: number,
  dismissLabel: string,
): string {
  let html = '';
  if (toastMessage) {
    const safeToast = escapeHtml(toastMessage);
    const safeDismiss = escapeHtml(dismissLabel);
    const animClass = toastId % 2 === 0 ? 'nh-toast-anim-a' : 'nh-toast-anim-b';
    html = `<div class="nh-toast ${animClass}" role="status"><span>${safeToast}</span><button type="button" class="nh-toast-close" data-action="dismiss-toast" aria-label="${safeDismiss}" title="${safeDismiss}">×</button></div>`;
  }
  return html;
}

export function renderWorkspaceContentHtml(params: {
  storageEntries: Record<string, unknown>;
  bookmarksState: WorkspaceBookmarksState;
  enginesStatus: WorkspaceEnginesStatus;
  uiState: WorkspaceUiState;
  language?: string;
  highlightedPropertyId?: string | null;
  toastId?: number;
}): { html: string; propertyCount: number } {
  const labels = resolveWorkspaceLabels(params.language);
  const dataset = extractWorkspaceDataset(params.storageEntries, params.language);
  const tabContent = renderActiveTabContent({
    dataset,
    storageEntries: params.storageEntries,
    bookmarksState: params.bookmarksState,
    enginesStatus: params.enginesStatus,
    uiState: params.uiState,
    labels,
    highlightedPropertyId: params.highlightedPropertyId,
  });
  const modalHtml = renderConfirmModal(params.uiState.confirmModal, labels);
  const toastId = params.toastId ?? 0;
  const toastHtml = renderToastHtml(params.uiState.toastMessage, toastId, labels.toasts.dismiss);

  const html = `<main class="nh-main">${tabContent}</main>${modalHtml}${toastHtml}`;
  return {
    html,
    propertyCount: dataset.properties.length,
  };
}
