import type { EventContext, UpdatePayload } from '@nhiko/capability-web-component/types';
import {
  WORKSPACE_CONTENT_EVENTS,
  WORKSPACE_CONTENT_SLOT_ID,
  WORKSPACE_DEFAULT_LANGUAGE,
  WORKSPACE_NAV_EVENTS,
  WORKSPACE_NAV_SLOT_ID,
  WORKSPACE_SHELL_ELEMENT_ID,
  WORKSPACE_TOAST_DURATION_MS,
} from './constants.mts';
import { resolveWebComponentEvent } from './event-helpers.mts';
import {
  createDefaultBookmarksState,
  createDefaultEnginesStatus,
  createDefaultUiState,
  resolveUiStateFromHashChange,
  resolveUiStateFromRenderPayload,
  resolveWorkspaceLabels,
} from './helpers.mts';
import { renderWorkspaceContentHtml, renderWorkspaceNavHtml } from './renderer.mts';
import type {
  WorkspaceBody,
  WorkspaceHashChangedPayload,
  WorkspaceRenderedResult,
  WorkspaceRenderPayload,
  WorkspaceUiState,
} from './types.mts';

export function computeNextTimestamp(body: WorkspaceBody | undefined): number {
  const prev = body?.lastTimestamp ?? 0;
  const now = Date.now();
  const next = now > prev ? now : prev + 1;
  return next;
}

export function buildClearedPendingPatch(): Partial<WorkspaceBody> {
  const cleared: Partial<WorkspaceBody> = {
    pendingNavUpdate: null,
    pendingContentUpdate: null,
    pendingRendered: null,
    pendingPropertyAction: null,
    pendingAppointmentAction: null,
    pendingHistoryAction: null,
    pendingProfileAction: null,
    pendingStorageAction: null,
    pendingBookmarksAction: null,
    pendingUtilityAction: null,
  };
  return cleared;
}

export function buildNavUpdatePayload(
  payload: WorkspaceRenderPayload,
  uiState: WorkspaceUiState,
  seq: number,
): UpdatePayload {
  const content = renderWorkspaceNavHtml({
    storageEntries: payload.storageEntries,
    uiState,
    language: payload.language ?? WORKSPACE_DEFAULT_LANGUAGE,
  });
  const updatePayload: UpdatePayload = {
    elementId: WORKSPACE_NAV_SLOT_ID,
    content,
    events: WORKSPACE_NAV_EVENTS,
    delegate: true,
    context: { seq },
  };
  return updatePayload;
}

function resolveActiveToastState(
  body: WorkspaceBody | undefined,
  uiState: WorkspaceUiState,
  now: number,
): { uiState: WorkspaceUiState; toastExpiresAt: number | undefined } {
  const expiresAt = body?.toastExpiresAt;
  const isExpired = !uiState.toastMessage || typeof expiresAt !== 'number' || now >= expiresAt;
  let result = { uiState, toastExpiresAt: expiresAt };
  if (isExpired && (uiState.toastMessage || expiresAt !== undefined)) {
    result = {
      uiState: { ...uiState, toastMessage: null },
      toastExpiresAt: undefined,
    };
  }
  return result;
}

export function buildContentUpdatePayload(
  payload: WorkspaceRenderPayload,
  uiState: WorkspaceUiState,
  seq: number,
  toastId: number = 0,
  toastExpiresAt?: number,
): UpdatePayload {
  const bookmarksState = payload.bookmarksState ?? createDefaultBookmarksState();
  const enginesStatus = payload.enginesStatus ?? createDefaultEnginesStatus();
  const hasActiveToast = Boolean(
    uiState.toastMessage && typeof toastExpiresAt === 'number' && seq < toastExpiresAt,
  );
  const effectiveUiState: WorkspaceUiState = hasActiveToast
    ? uiState
    : { ...uiState, toastMessage: null };
  const rendered = renderWorkspaceContentHtml({
    storageEntries: payload.storageEntries,
    bookmarksState,
    enginesStatus,
    uiState: effectiveUiState,
    language: payload.language ?? WORKSPACE_DEFAULT_LANGUAGE,
    highlightedPropertyId: payload.initialPropertyId ?? effectiveUiState.notesPropertyId,
    toastId,
  });
  const updatePayload: UpdatePayload = {
    elementId: WORKSPACE_CONTENT_SLOT_ID,
    content: rendered.html,
    events: WORKSPACE_CONTENT_EVENTS,
    delegate: true,
    preserveFocus: true,
    context: { seq },
  };
  return updatePayload;
}

export function buildRenderedResultFromBody(
  body: WorkspaceBody | undefined,
  timestamp: number,
): WorkspaceRenderedResult {
  const payload = body?.latestRenderPayload;
  const uiState = body?.uiState ?? createDefaultUiState();
  const bookmarksState = payload?.bookmarksState ?? createDefaultBookmarksState();
  const enginesStatus = payload?.enginesStatus ?? createDefaultEnginesStatus();
  const rendered = renderWorkspaceContentHtml({
    storageEntries: payload?.storageEntries ?? {},
    bookmarksState,
    enginesStatus,
    uiState,
    language: payload?.language ?? WORKSPACE_DEFAULT_LANGUAGE,
    highlightedPropertyId: payload?.initialPropertyId ?? uiState.notesPropertyId,
  });
  const result: WorkspaceRenderedResult = {
    tab: uiState.activeTab,
    propertyCount: rendered.propertyCount,
    timestamp,
  };
  return result;
}

export function buildRenderDispositionPatch(
  body: WorkspaceBody | undefined,
  payload: WorkspaceRenderPayload,
): Partial<WorkspaceBody> {
  const isInitialMount = !body?.latestRenderPayload;
  const rawUiState = resolveUiStateFromRenderPayload(body?.uiState, payload, isInitialMount);
  const nextTs = computeNextTimestamp(body);
  const toastState = resolveActiveToastState(body, rawUiState, nextTs);
  const cleared = buildClearedPendingPatch();
  const isBootReady = Boolean(body?.shellMounted);
  const currentBoot = body?.bootPhase ?? 'idle';

  let patch: Partial<WorkspaceBody> = {
    ...cleared,
    lastTimestamp: nextTs,
    toastExpiresAt: toastState.toastExpiresAt,
    latestRenderPayload: payload,
    uiState: toastState.uiState,
    awaitingRenderedEmit: true,
  };

  if (!isBootReady && currentBoot === 'idle') {
    patch = { ...patch, bootPhase: 'css-mount' };
  }
  if (isBootReady) {
    const pendingNavUpdate = buildNavUpdatePayload(payload, toastState.uiState, nextTs);
    patch = { ...patch, pendingNavUpdate };
  }
  return patch;
}

export function buildHashChangedPatch(
  body: WorkspaceBody | undefined,
  payload: WorkspaceHashChangedPayload,
): Partial<WorkspaceBody> {
  const rawUiState = resolveUiStateFromHashChange(body?.uiState, payload);
  const nextTs = computeNextTimestamp(body);
  const toastState = resolveActiveToastState(body, rawUiState, nextTs);
  const cleared = buildClearedPendingPatch();
  const renderPayload = body?.latestRenderPayload;
  let patch: Partial<WorkspaceBody> = {
    ...cleared,
    lastTimestamp: nextTs,
    toastExpiresAt: toastState.toastExpiresAt,
    uiState: toastState.uiState,
  };

  if (body?.shellMounted && renderPayload) {
    const pendingNavUpdate = buildNavUpdatePayload(renderPayload, toastState.uiState, nextTs);
    patch = { ...patch, pendingNavUpdate };
  }
  return patch;
}

export function buildToastPatch(
  body: WorkspaceBody | undefined,
  message: string,
): Partial<WorkspaceBody> {
  const baseUiState = body?.uiState ?? createDefaultUiState();
  const nextToastId = (body?.toastId ?? 0) + 1;
  const uiState: WorkspaceUiState = { ...baseUiState, toastMessage: message };
  const nextTs = computeNextTimestamp(body);
  const nextToastExpiresAt = nextTs + WORKSPACE_TOAST_DURATION_MS;
  const cleared = buildClearedPendingPatch();
  const renderPayload = body?.latestRenderPayload;
  let patch: Partial<WorkspaceBody> = {
    ...cleared,
    lastTimestamp: nextTs,
    toastId: nextToastId,
    toastExpiresAt: nextToastExpiresAt,
    uiState,
  };

  if (body?.shellMounted && renderPayload) {
    const pendingContentUpdate = buildContentUpdatePayload(
      renderPayload,
      uiState,
      nextTs,
      nextToastId,
      nextToastExpiresAt,
    );
    patch = { ...patch, pendingContentUpdate };
  }
  return patch;
}

export function buildComponentRenderedPatch(
  body: WorkspaceBody | undefined,
  elementId: string,
): Partial<WorkspaceBody> | null {
  const cleared = buildClearedPendingPatch();
  const bootPhase = body?.bootPhase ?? 'idle';
  let patch: Partial<WorkspaceBody> | null = null;

  switch (elementId) {
    case WORKSPACE_SHELL_ELEMENT_ID:
      if (bootPhase === 'shell-render') {
        patch = { ...cleared, bootPhase: 'logo-render' };
      }
      break;
    case WORKSPACE_NAV_SLOT_ID:
      if (bootPhase === 'nav-render') {
        patch = { ...cleared, bootPhase: 'content-render' };
      }
      break;
    case WORKSPACE_CONTENT_SLOT_ID:
      if (bootPhase === 'content-render') {
        const nextTs = computeNextTimestamp(body);
        const pendingRendered = buildRenderedResultFromBody(body, nextTs);
        patch = {
          ...cleared,
          lastTimestamp: nextTs,
          bootPhase: 'ready',
          shellMounted: true,
          awaitingRenderedEmit: false,
          pendingRendered,
        };
      }
      break;
    default:
      break;
  }
  return patch;
}

export function buildComponentUpdatedPatch(
  body: WorkspaceBody | undefined,
  elementId: string,
): Partial<WorkspaceBody> | null {
  const cleared = buildClearedPendingPatch();
  const renderPayload = body?.latestRenderPayload;
  const uiState = body?.uiState ?? createDefaultUiState();
  let patch: Partial<WorkspaceBody> | null = null;

  switch (elementId) {
    case WORKSPACE_NAV_SLOT_ID:
      if (renderPayload) {
        const nextTs = computeNextTimestamp(body);
        const toastState = resolveActiveToastState(body, uiState, nextTs);
        const toastId = body?.toastId ?? 0;
        const pendingContentUpdate = buildContentUpdatePayload(
          renderPayload,
          toastState.uiState,
          nextTs,
          toastId,
          toastState.toastExpiresAt,
        );
        patch = {
          ...cleared,
          lastTimestamp: nextTs,
          toastExpiresAt: toastState.toastExpiresAt,
          uiState: toastState.uiState,
          pendingContentUpdate,
        };
      }
      break;
    case WORKSPACE_CONTENT_SLOT_ID:
      if (body?.awaitingRenderedEmit) {
        const nextTs = computeNextTimestamp(body);
        const toastState = resolveActiveToastState(body, uiState, nextTs);
        const pendingRendered = buildRenderedResultFromBody(body, nextTs);
        patch = {
          ...cleared,
          lastTimestamp: nextTs,
          toastExpiresAt: toastState.toastExpiresAt,
          uiState: toastState.uiState,
          awaitingRenderedEmit: false,
          pendingRendered,
        };
      }
      break;
    default:
      break;
  }
  return patch;
}

export function buildEventDispositionPatch(
  body: WorkspaceBody | undefined,
  event: EventContext,
): Partial<WorkspaceBody> | null {
  const renderPayload = body?.latestRenderPayload;
  const currentUiState = body?.uiState ?? createDefaultUiState();
  const storageEntries = renderPayload?.storageEntries ?? {};
  const labels = resolveWorkspaceLabels(renderPayload?.language);
  const nextTs = computeNextTimestamp(body);

  const resolution = resolveWebComponentEvent({
    uiState: currentUiState,
    event,
    storageEntries,
    labels,
    ts: nextTs,
  });

  let patch: Partial<WorkspaceBody> | null = null;
  if (resolution.handled) {
    const cleared = buildClearedPendingPatch();
    const rawNextUiState = resolution.nextUiState ?? currentUiState;
    const toastState = resolveActiveToastState(body, rawNextUiState, nextTs);
    const toastId = body?.toastId ?? 0;
    const navPayload =
      resolution.renderNav && renderPayload
        ? buildNavUpdatePayload(renderPayload, toastState.uiState, nextTs)
        : null;
    const contentPayload =
      !navPayload && resolution.renderContent && renderPayload
        ? buildContentUpdatePayload(
            renderPayload,
            toastState.uiState,
            nextTs,
            toastId,
            toastState.toastExpiresAt,
          )
        : null;

    patch = {
      ...cleared,
      lastTimestamp: nextTs,
      toastExpiresAt: toastState.toastExpiresAt,
      uiState: toastState.uiState,
      ...(navPayload ? { pendingNavUpdate: navPayload } : {}),
      ...(contentPayload ? { pendingContentUpdate: contentPayload } : {}),
      ...(resolution.pendingPropertyAction
        ? { pendingPropertyAction: resolution.pendingPropertyAction }
        : {}),
      ...(resolution.pendingAppointmentAction
        ? { pendingAppointmentAction: resolution.pendingAppointmentAction }
        : {}),
      ...(resolution.pendingHistoryAction
        ? { pendingHistoryAction: resolution.pendingHistoryAction }
        : {}),
      ...(resolution.pendingProfileAction
        ? { pendingProfileAction: resolution.pendingProfileAction }
        : {}),
      ...(resolution.pendingStorageAction
        ? { pendingStorageAction: resolution.pendingStorageAction }
        : {}),
      ...(resolution.pendingBookmarksAction
        ? { pendingBookmarksAction: resolution.pendingBookmarksAction }
        : {}),
      ...(resolution.pendingUtilityAction
        ? { pendingUtilityAction: resolution.pendingUtilityAction }
        : {}),
    };
  }
  return patch;
}

