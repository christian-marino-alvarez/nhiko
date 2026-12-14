import type { EventContext } from '@nhiko/capability-web-component/types';
import {
  WORKSPACE_NOTE_TAGS,
  WORKSPACE_OS_PLATFORMS,
  WORKSPACE_TABS,
  type WorkspaceLocaleLabels,
} from './constants.mts';
import type {
  WorkspaceAppointmentAction,
  WorkspaceBookmarksAction,
  WorkspaceConfirmModal,
  WorkspaceHistoryAction,
  WorkspaceNoteTag,
  WorkspaceOsPlatform,
  WorkspaceProfileAction,
  WorkspacePropertyAction,
  WorkspaceStorageAction,
  WorkspaceTab,
  WorkspaceUiState,
  WorkspaceUtilityAction,
} from './types.mts';

export interface WorkspaceEventResolution {
  handled: boolean;
  nextUiState?: WorkspaceUiState;
  renderNav?: boolean;
  renderContent?: boolean;
  pendingPropertyAction?: WorkspacePropertyAction;
  pendingAppointmentAction?: WorkspaceAppointmentAction;
  pendingHistoryAction?: WorkspaceHistoryAction;
  pendingProfileAction?: WorkspaceProfileAction;
  pendingStorageAction?: WorkspaceStorageAction;
  pendingBookmarksAction?: WorkspaceBookmarksAction;
  pendingUtilityAction?: WorkspaceUtilityAction;
}

function readDatasetField(dataset: Record<string, string> | undefined, key: string): string {
  const raw = dataset ? dataset[key] : undefined;
  const result = typeof raw === 'string' ? raw.trim() : '';
  return result;
}

function readFormField(
  formValues: Record<string, string> | undefined,
  primaryKey: string,
  fallbackKey: string,
): string {
  const rawPrimary = formValues ? formValues[primaryKey] : undefined;
  const rawFallback = formValues ? formValues[fallbackKey] : undefined;
  const raw = rawPrimary ?? rawFallback ?? '';
  const result = raw.trim();
  return result;
}

function resolveTabValue(raw: string): WorkspaceTab | null {
  const found = (WORKSPACE_TABS as readonly string[]).includes(raw)
    ? (raw as WorkspaceTab)
    : null;
  return found;
}

function resolveNoteTagValue(raw: string): WorkspaceNoteTag {
  const found = (WORKSPACE_NOTE_TAGS as readonly string[]).includes(raw)
    ? (raw as WorkspaceNoteTag)
    : 'general';
  return found;
}

function resolveOsPlatformValue(raw: string): WorkspaceOsPlatform {
  const found = (WORKSPACE_OS_PLATFORMS as readonly string[]).includes(raw)
    ? (raw as WorkspaceOsPlatform)
    : 'macos';
  return found;
}

function resolvePropertyFilterValue(raw: string): WorkspaceUiState['propertyFilter'] {
  let filter: WorkspaceUiState['propertyFilter'] = 'all';
  if (raw === 'with-notes' || raw === 'high-match' || raw === 'five-stars') {
    filter = raw;
  }
  return filter;
}

function resolvePropertySortValue(raw: string): WorkspaceUiState['propertySort'] {
  let sort: WorkspaceUiState['propertySort'] = 'rating';
  if (raw === 'match' || raw === 'recent' || raw === 'price-asc') {
    sort = raw;
  }
  return sort;
}

function resolveHistoryOriginValue(raw: string): WorkspaceUiState['historyOriginFilter'] {
  let origin: WorkspaceUiState['historyOriginFilter'] = 'all';
  if (raw === 'assisted' || raw === 'user') {
    origin = raw;
  }
  return origin;
}

function resolveConfirmKindValue(raw: string): WorkspaceConfirmModal['kind'] | null {
  let kind: WorkspaceConfirmModal['kind'] | null = null;
  if (raw === 'delete-key' || raw === 'clear-history' || raw === 'wipe-all') {
    kind = raw;
  }
  return kind;
}

function resolveInputEvent(
  uiState: WorkspaceUiState,
  event: EventContext,
): WorkspaceEventResolution {
  const action = event.action ?? '';
  const textValue = typeof event.value === 'string' ? event.value : '';
  let resolution: WorkspaceEventResolution = { handled: false };

  switch (action) {
    case 'search-properties':
      resolution = {
        handled: true,
        nextUiState: { ...uiState, propertySearch: textValue },
        renderContent: true,
      };
      break;
    case 'search-history':
      resolution = {
        handled: true,
        nextUiState: { ...uiState, historySearch: textValue },
        renderContent: true,
      };
      break;
    default:
      break;
  }
  return resolution;
}

function buildUpdatedWipeModal(
  modal: WorkspaceConfirmModal,
  option: string,
  checked: boolean,
): WorkspaceConfirmModal {
  let updated: WorkspaceConfirmModal = modal;
  switch (option) {
    case 'embeddings':
      updated = { ...modal, includeEmbeddings: checked };
      break;
    case 'cache':
      updated = { ...modal, includeCacheModels: checked };
      break;
    case 'bookmarks':
      updated = { ...modal, includeBookmarks: checked };
      break;
    default:
      break;
  }
  return updated;
}

function resolveChangeEvent(
  uiState: WorkspaceUiState,
  event: EventContext,
): WorkspaceEventResolution {
  const action = event.action ?? '';
  const rawValue = typeof event.value === 'string' ? event.value : '';
  let resolution: WorkspaceEventResolution = { handled: false };

  switch (action) {
    case 'set-portal-filter':
      resolution = {
        handled: true,
        nextUiState: { ...uiState, portalFilter: rawValue || 'all' },
        renderContent: true,
      };
      break;
    case 'set-sort': {
      const propertySort = resolvePropertySortValue(rawValue);
      resolution = {
        handled: true,
        nextUiState: { ...uiState, propertySort },
        renderContent: true,
      };
      break;
    }
    case 'toggle-wipe-option': {
      const modal = uiState.confirmModal;
      if (modal) {
        const option = readDatasetField(event.dataset, 'option');
        const checked = Boolean(event.checked);
        const nextModal = buildUpdatedWipeModal(modal, option, checked);
        resolution = {
          handled: true,
          nextUiState: { ...uiState, confirmModal: nextModal },
        };
      }
      break;
    }
    default:
      break;
  }
  return resolution;
}

function resolvePrimaryUiClick(
  uiState: WorkspaceUiState,
  event: EventContext,
  ts: number,
): WorkspaceEventResolution {
  const action = event.action ?? '';
  const dataset = event.dataset;
  let resolution: WorkspaceEventResolution = { handled: false };

  switch (action) {
    case 'switch-tab': {
      const rawTab = readDatasetField(dataset, 'tab');
      const tab = resolveTabValue(rawTab);
      if (tab) {
        resolution = {
          handled: true,
          nextUiState: { ...uiState, activeTab: tab, notesPropertyId: null },
          renderNav: true,
          renderContent: true,
          pendingUtilityAction: { type: 'replace-hash', hash: `#${tab}`, timestamp: ts },
        };
      }
      break;
    }
    case 'set-filter': {
      const rawFilter = readDatasetField(dataset, 'filter');
      const propertyFilter = resolvePropertyFilterValue(rawFilter);
      resolution = {
        handled: true,
        nextUiState: { ...uiState, propertyFilter },
        renderContent: true,
      };
      break;
    }
    case 'open-notes-drawer': {
      const propId = readDatasetField(dataset, 'id');
      resolution = {
        handled: true,
        nextUiState: { ...uiState, notesPropertyId: propId || null },
        renderContent: true,
      };
      break;
    }
    case 'close-notes-drawer':
      resolution = {
        handled: true,
        nextUiState: { ...uiState, notesPropertyId: null },
        renderContent: true,
        pendingUtilityAction: {
          type: 'replace-hash',
          hash: `#${uiState.activeTab}`,
          timestamp: ts,
        },
      };
      break;
    case 'close-notes-backdrop':
      if (event.isSelfTarget === true) {
        resolution = {
          handled: true,
          nextUiState: { ...uiState, notesPropertyId: null },
          renderContent: true,
          pendingUtilityAction: {
            type: 'replace-hash',
            hash: `#${uiState.activeTab}`,
            timestamp: ts,
          },
        };
      }
      break;
    case 'select-note-tag': {
      const rawTag = readDatasetField(dataset, 'tag');
      const selectedNoteTag = resolveNoteTagValue(rawTag);
      resolution = {
        handled: true,
        nextUiState: { ...uiState, selectedNoteTag },
        renderContent: true,
      };
      break;
    }
    case 'schedule-from-property': {
      const propId = readDatasetField(dataset, 'id');
      resolution = {
        handled: true,
        nextUiState: {
          ...uiState,
          activeTab: 'appointments',
          showNewAppointmentForm: true,
          newAppointmentPropertyId: propId,
        },
        renderNav: true,
        renderContent: true,
      };
      break;
    }
    case 'toggle-new-appointment':
      resolution = {
        handled: true,
        nextUiState: { ...uiState, showNewAppointmentForm: !uiState.showNewAppointmentForm },
        renderContent: true,
      };
      break;
    default:
      break;
  }
  return resolution;
}

function resolveSecondaryUiClick(
  uiState: WorkspaceUiState,
  event: EventContext,
): WorkspaceEventResolution {
  const action = event.action ?? '';
  const dataset = event.dataset;
  let resolution: WorkspaceEventResolution = { handled: false };

  switch (action) {
    case 'set-history-origin': {
      const rawOrigin = readDatasetField(dataset, 'origin');
      const historyOriginFilter = resolveHistoryOriginValue(rawOrigin);
      resolution = {
        handled: true,
        nextUiState: { ...uiState, historyOriginFilter },
        renderContent: true,
      };
      break;
    }
    case 'jump-property-notes': {
      const propId = readDatasetField(dataset, 'id');
      resolution = {
        handled: true,
        nextUiState: { ...uiState, activeTab: 'properties', notesPropertyId: propId || null },
        renderNav: true,
        renderContent: true,
      };
      break;
    }
    case 'toggle-storage-key': {
      const key = readDatasetField(dataset, 'key');
      const nextKey = uiState.expandedStorageKey === key ? null : key || null;
      resolution = {
        handled: true,
        nextUiState: { ...uiState, expandedStorageKey: nextKey },
        renderContent: true,
      };
      break;
    }
    case 'toggle-reveal':
      resolution = {
        handled: true,
        nextUiState: { ...uiState, revealSensitive: !uiState.revealSensitive },
        renderContent: true,
      };
      break;
    case 'set-os-tab': {
      const rawOs = readDatasetField(dataset, 'os');
      const osTab = resolveOsPlatformValue(rawOs);
      resolution = {
        handled: true,
        nextUiState: { ...uiState, osTab },
        renderContent: true,
      };
      break;
    }
    case 'open-confirm': {
      const rawConfirm = readDatasetField(dataset, 'confirm');
      const kind = resolveConfirmKindValue(rawConfirm);
      if (kind) {
        const storageKey = readDatasetField(dataset, 'key');
        resolution = {
          handled: true,
          nextUiState: {
            ...uiState,
            confirmModal: {
              kind,
              ...(storageKey ? { storageKey } : {}),
              includeEmbeddings: false,
              includeCacheModels: false,
              includeBookmarks: false,
            },
          },
          renderContent: true,
        };
      }
      break;
    }
    case 'close-confirm':
      resolution = {
        handled: true,
        nextUiState: { ...uiState, confirmModal: null },
        renderContent: true,
      };
      break;
    case 'close-confirm-backdrop':
      if (event.isSelfTarget === true) {
        resolution = {
          handled: true,
          nextUiState: { ...uiState, confirmModal: null },
          renderContent: true,
        };
      }
      break;
    case 'dismiss-toast':
      resolution = {
        handled: true,
        nextUiState: { ...uiState, toastMessage: null },
        renderContent: true,
      };
      break;
    default:
      break;
  }
  return resolution;
}

function serializeKeyForExport(
  storageEntries: Record<string, unknown>,
  key: string,
): string {
  const hasKey = Boolean(key && key in storageEntries);
  const rawJson = hasKey ? (JSON.stringify(storageEntries[key], null, 2) ?? 'null') : '';
  return rawJson;
}

function resolveUtilityClick(
  event: EventContext,
  storageEntries: Record<string, unknown>,
  labels: WorkspaceLocaleLabels,
  ts: number,
): WorkspaceEventResolution {
  const action = event.action ?? '';
  const dataset = event.dataset;
  let resolution: WorkspaceEventResolution = { handled: false };

  switch (action) {
    case 'copy-json': {
      const key = readDatasetField(dataset, 'key');
      const text = serializeKeyForExport(storageEntries, key);
      if (text) {
        resolution = {
          handled: true,
          pendingUtilityAction: {
            type: 'copy-text',
            text,
            toastMessage: labels.toasts.copied,
            timestamp: ts,
          },
        };
      }
      break;
    }
    case 'copy-text': {
      const text = readDatasetField(dataset, 'copy');
      if (text) {
        resolution = {
          handled: true,
          pendingUtilityAction: {
            type: 'copy-text',
            text,
            toastMessage: labels.toasts.copied,
            timestamp: ts,
          },
        };
      }
      break;
    }
    case 'download-json': {
      const key = readDatasetField(dataset, 'key');
      const rawJson = serializeKeyForExport(storageEntries, key);
      if (rawJson) {
        const safeName = key.replace(/[^a-z0-9._-]+/gi, '_');
        resolution = {
          handled: true,
          pendingUtilityAction: {
            type: 'download-json',
            filename: `${safeName}.json`,
            rawJson,
            toastMessage: labels.toasts.downloaded,
            timestamp: ts,
          },
        };
      }
      break;
    }
    case 'download-all-json': {
      const rawJson = JSON.stringify(storageEntries, null, 2) ?? '{}';
      resolution = {
        handled: true,
        pendingUtilityAction: {
          type: 'download-json',
          filename: 'nhiko-local-backup.json',
          rawJson,
          toastMessage: labels.toasts.downloaded,
          timestamp: ts,
        },
      };
      break;
    }
    case 'inspect-engines':
      resolution = {
        handled: true,
        pendingUtilityAction: { type: 'inspect-engines', timestamp: ts },
      };
      break;
    case 'download-logs':
      resolution = {
        handled: true,
        pendingUtilityAction: {
          type: 'download-logs',
          filename: 'logs.txt',
          toastMessage: labels.personalData.logsDownloadedToast,
          timestamp: ts,
        },
      };
      break;
    case 'clear-logs':
      resolution = {
        handled: true,
        pendingUtilityAction: {
          type: 'clear-logs',
          toastMessage: labels.personalData.logsClearedToast,
          timestamp: ts,
        },
      };
      break;
    default:
      break;
  }
  return resolution;
}

function resolvePropertyMutationClick(
  uiState: WorkspaceUiState,
  event: EventContext,
  ts: number,
): WorkspaceEventResolution {
  const action = event.action ?? '';
  const propertyId = readDatasetField(event.dataset, 'id');
  let pendingPropertyAction: WorkspacePropertyAction | undefined;

  switch (action) {
    case 'rate-property': {
      const rawRating = readDatasetField(event.dataset, 'rating');
      const rating = Number(rawRating);
      if (propertyId && Number.isInteger(rating) && rating >= 1 && rating <= 5) {
        pendingPropertyAction = { type: 'rate', propertyId, rating, timestamp: ts };
      }
      break;
    }
    case 'reset-rate-property':
      if (propertyId) {
        pendingPropertyAction = { type: 'rate', propertyId, rating: null, timestamp: ts };
      }
      break;
    case 'remove-property':
      if (propertyId) {
        pendingPropertyAction = { type: 'remove', propertyId, timestamp: ts };
      }
      break;
    case 'add-note': {
      const noteText = readFormField(event.formValues, 'noteText', 'nh-note-input');
      if (propertyId && noteText.length > 0) {
        pendingPropertyAction = {
          type: 'add-note',
          propertyId,
          noteTag: uiState.selectedNoteTag,
          noteText,
          timestamp: ts,
        };
      }
      break;
    }
    case 'delete-note': {
      const noteId = readDatasetField(event.dataset, 'noteId');
      if (propertyId && noteId) {
        pendingPropertyAction = { type: 'delete-note', propertyId, noteId, timestamp: ts };
      }
      break;
    }
    default:
      break;
  }

  const resolution: WorkspaceEventResolution = pendingPropertyAction
    ? { handled: true, pendingPropertyAction }
    : { handled: false };
  return resolution;
}

function resolveAppointmentMutationClick(
  uiState: WorkspaceUiState,
  event: EventContext,
  ts: number,
): WorkspaceEventResolution {
  const action = event.action ?? '';
  let resolution: WorkspaceEventResolution = { handled: false };

  switch (action) {
    case 'create-appointment': {
      const date = readFormField(event.formValues, 'date', 'nh-appt-date');
      if (date.length > 0) {
        const propertyId = readFormField(event.formValues, 'propertyId', 'nh-appt-property');
        const time = readFormField(event.formValues, 'time', 'nh-appt-time');
        const contact = readFormField(event.formValues, 'contact', 'nh-appt-contact');
        const address = readFormField(event.formValues, 'address', 'nh-appt-address');
        const notes = readFormField(event.formValues, 'notes', 'nh-appt-notes');
        resolution = {
          handled: true,
          nextUiState: { ...uiState, showNewAppointmentForm: false },
          renderContent: true,
          pendingAppointmentAction: {
            type: 'create',
            ...(propertyId ? { propertyId } : {}),
            date,
            ...(time ? { time } : {}),
            ...(contact ? { contact } : {}),
            ...(address ? { address } : {}),
            ...(notes ? { notes } : {}),
            timestamp: ts,
          },
        };
      }
      break;
    }
    case 'toggle-appointment': {
      const appointmentId = readDatasetField(event.dataset, 'id');
      const completed = readDatasetField(event.dataset, 'completed') === 'true';
      if (appointmentId) {
        resolution = {
          handled: true,
          pendingAppointmentAction: {
            type: 'toggle-completed',
            appointmentId,
            completed,
            timestamp: ts,
          },
        };
      }
      break;
    }
    case 'delete-appointment': {
      const appointmentId = readDatasetField(event.dataset, 'id');
      if (appointmentId) {
        resolution = {
          handled: true,
          pendingAppointmentAction: { type: 'delete', appointmentId, timestamp: ts },
        };
      }
      break;
    }
    default:
      break;
  }
  return resolution;
}

function resolveConfirmedModalResolution(
  uiState: WorkspaceUiState,
  ts: number,
): WorkspaceEventResolution {
  const modal = uiState.confirmModal;
  let resolution: WorkspaceEventResolution = { handled: false };

  if (modal) {
    const nextUiState: WorkspaceUiState = { ...uiState, confirmModal: null };
    switch (modal.kind) {
      case 'clear-history':
        resolution = {
          handled: true,
          nextUiState,
          renderContent: true,
          pendingHistoryAction: { type: 'clear-all', timestamp: ts },
        };
        break;
      case 'delete-key':
        resolution = {
          handled: true,
          nextUiState,
          renderContent: true,
          pendingStorageAction: {
            type: 'delete-key',
            key: modal.storageKey,
            timestamp: ts,
          },
        };
        break;
      case 'wipe-all':
        resolution = {
          handled: true,
          nextUiState,
          renderContent: true,
          pendingStorageAction: {
            type: 'wipe-all',
            includeEmbeddings: modal.includeEmbeddings,
            includeCacheModels: modal.includeCacheModels,
            includeBookmarks: modal.includeBookmarks,
            timestamp: ts,
          },
        };
        break;
      default:
        break;
    }
  }
  return resolution;
}

function resolveDataMutationClick(
  uiState: WorkspaceUiState,
  event: EventContext,
  ts: number,
): WorkspaceEventResolution {
  const action = event.action ?? '';
  let resolution: WorkspaceEventResolution = { handled: false };

  switch (action) {
    case 'delete-history-entry': {
      const entryId = readDatasetField(event.dataset, 'id');
      const url = readDatasetField(event.dataset, 'url');
      if (entryId || url) {
        resolution = {
          handled: true,
          pendingHistoryAction: {
            type: 'delete-entry',
            ...(entryId ? { entryId } : {}),
            ...(url ? { url } : {}),
            timestamp: ts,
          },
        };
      }
      break;
    }
    case 'save-profile-name': {
      const name = readFormField(event.formValues, 'profileName', 'nh-profile-name-input');
      resolution = {
        handled: true,
        pendingProfileAction: { type: 'update-name', name, timestamp: ts },
      };
      break;
    }
    case 'remove-requirement-chip': {
      const requirementField = readDatasetField(event.dataset, 'field');
      const requirementValue = readDatasetField(event.dataset, 'value');
      if (requirementField) {
        resolution = {
          handled: true,
          pendingProfileAction: {
            type: 'remove-requirement-chip',
            requirementField,
            requirementValue,
            timestamp: ts,
          },
        };
      }
      break;
    }
    case 'clear-requirements':
      resolution = {
        handled: true,
        pendingProfileAction: { type: 'clear-requirements', timestamp: ts },
      };
      break;
    case 'bookmarks-permission':
      resolution = {
        handled: true,
        pendingBookmarksAction: { type: 'request-permission', timestamp: ts },
      };
      break;
    case 'bookmarks-sync':
      resolution = {
        handled: true,
        pendingBookmarksAction: { type: 'sync-all', timestamp: ts },
      };
      break;
    case 'confirm-action':
      resolution = resolveConfirmedModalResolution(uiState, ts);
      break;
    default:
      break;
  }
  return resolution;
}

function resolveClickEvent(params: {
  uiState: WorkspaceUiState;
  event: EventContext;
  storageEntries: Record<string, unknown>;
  labels: WorkspaceLocaleLabels;
  ts: number;
}): WorkspaceEventResolution {
  const { uiState, event, storageEntries, labels, ts } = params;
  let resolution = resolvePrimaryUiClick(uiState, event, ts);
  if (!resolution.handled) {
    resolution = resolveSecondaryUiClick(uiState, event);
  }
  if (!resolution.handled) {
    resolution = resolveUtilityClick(event, storageEntries, labels, ts);
  }
  if (!resolution.handled) {
    resolution = resolvePropertyMutationClick(uiState, event, ts);
  }
  if (!resolution.handled) {
    resolution = resolveAppointmentMutationClick(uiState, event, ts);
  }
  if (!resolution.handled) {
    resolution = resolveDataMutationClick(uiState, event, ts);
  }
  return resolution;
}

export function resolveWebComponentEvent(params: {
  uiState: WorkspaceUiState;
  event: EventContext;
  storageEntries: Record<string, unknown>;
  labels: WorkspaceLocaleLabels;
  ts: number;
}): WorkspaceEventResolution {
  const { uiState, event, storageEntries, labels, ts } = params;
  let resolution: WorkspaceEventResolution = { handled: false };

  switch (event.event) {
    case 'input':
      resolution = resolveInputEvent(uiState, event);
      break;
    case 'change':
      resolution = resolveChangeEvent(uiState, event);
      break;
    case 'click':
      resolution = resolveClickEvent({ uiState, event, storageEntries, labels, ts });
      break;
    default:
      break;
  }
  return resolution;
}
