import {
  type Cooky,
  type Disposition,
  type Signal,
  Uca,
  onDispositionPresent,
} from '@christian-marino-alvarez/uca-core';
import {
  Communication,
  DataType as CommunicationDataType,
  SignalType as CommunicationSignalType,
} from '@nhiko/capability-communication/pages';
import { setPayloadSchema as communicationSetSchema } from '@nhiko/capability-communication/schema';
import {
  DataType as SidePanelDataType,
  SIDE_PANEL_DEFAULT_LANGUAGE,
  SIDE_PANEL_INTERNAL_CALL_NAMES,
  SIDE_PANEL_STATE_STORAGE_KEY,
  SIDE_PANEL_STORAGE_EVENTS,
  SIDE_PANEL_USER_PROPERTIES_INDEX_KEY,
  SIDE_PANEL_USER_PROPERTIES_KEY,
  SIDE_PANEL_USER_PROPERTY_DETAIL_PREFIX,
  SIDE_PANEL_USER_REQUIREMENTS_KEY,
  SIDE_PANEL_WORKSPACE_OPEN_EVENT,
  SignalType as SidePanelSignalType,
} from '@nhiko/capability-side-panel/constants';
import { PagesSidePanelView } from '@nhiko/capability-side-panel/pages';
import {
  sidePanelViewActionSchema,
  sidePanelViewRenderPayloadSchema,
} from '@nhiko/capability-side-panel/schema';
import {
  buildSidePanelPropertyItems,
  normalizeStoredProperties,
  type RawStoredPropertyRecord,
  type RawStoredRequirements,
} from '@nhiko/capability-side-panel/scoring';
import type { SidePanelViewAction } from '@nhiko/capability-side-panel/types';
import {
  DataType as StorageDataType,
  SignalType as StorageSignalType,
} from '@nhiko/capability-storage/constants';
import { PageStorage } from '@nhiko/capability-storage/pages';
import {
  changedPayloadSchema as storageChangedPayloadSchema,
  errorPayloadSchema as storageErrorPayloadSchema,
  getPayloadSchema as storageGetPayloadSchema,
  gotPayloadSchema as storageGotPayloadSchema,
} from '@nhiko/capability-storage/schema';
import type {
  SidePanelAppBody,
  SidePanelPendingCall,
  SidePanelPendingStorageGet,
  SidePanelPendingViewRender,
} from '../types.mjs';

const SIDE_PANEL_APP_UCA_ID = 'NhikoSidePanel';
const SIDE_PANEL_APP_AIM =
  'Coordinate the native Chrome Side Panel over PageStorage, Communication, and PagesSidePanelView.';

const SIDE_PANEL_DATASET_KEYS = [
  SIDE_PANEL_USER_PROPERTIES_KEY,
  SIDE_PANEL_USER_PROPERTIES_INDEX_KEY,
  SIDE_PANEL_USER_REQUIREMENTS_KEY,
  SIDE_PANEL_STATE_STORAGE_KEY,
] as const;

const SIDE_PANEL_WATCHED_KEYS = new Set<string>(SIDE_PANEL_DATASET_KEYS);

export class SidePanelAppUca extends Uca<SidePanelAppBody> {
  static readonly __ID__ = SIDE_PANEL_APP_UCA_ID;
  static readonly AIM = SIDE_PANEL_APP_AIM;

  static override disposition: Disposition<SidePanelAppBody> = {
    aim: {
      description: SidePanelAppUca.AIM,
      body: {} as SidePanelAppBody,
    },
    reactTo: [
      StorageSignalType.GOT,
      StorageSignalType.CHANGED,
      StorageSignalType.ERROR,
      SidePanelSignalType.VIEW_ACTION,
    ],
    inputs: [
      {
        signal: StorageSignalType.GOT,
        type: StorageDataType.GOT,
        schema: storageGotPayloadSchema,
        description: 'Hydrate saved properties, requirements, and panel state from PageStorage',
        handler: SidePanelAppUca.prototype.handleStorageGot,
      },
      {
        signal: StorageSignalType.CHANGED,
        type: StorageDataType.CHANGED,
        schema: storageChangedPayloadSchema,
        description: 'Refresh side panel dataset when watched local storage keys change',
        handler: SidePanelAppUca.prototype.handleStorageChanged,
      },
      {
        signal: StorageSignalType.ERROR,
        type: StorageDataType.ERROR,
        schema: storageErrorPayloadSchema,
        description: 'Clear pending storage hydration state on storage error',
        handler: SidePanelAppUca.prototype.handleStorageError,
      },
      {
        signal: SidePanelSignalType.VIEW_ACTION,
        type: SidePanelDataType.VIEW_ACTION_RESULT,
        schema: sidePanelViewActionSchema,
        description: 'Forward user rate/remove actions from PagesSidePanelView to EngineSidePanel',
        handler: SidePanelAppUca.prototype.handleViewAction,
      },
    ],
    outputs: [
      {
        signal: StorageSignalType.GET,
        type: StorageDataType.GET,
        schema: storageGetPayloadSchema,
        description: 'Read canonical properties, requirements, and side panel state from PageStorage',
      },
      {
        signal: SidePanelSignalType.VIEW_RENDER,
        type: SidePanelDataType.VIEW_RENDER_PAYLOAD,
        schema: sidePanelViewRenderPayloadSchema,
        description: 'Render scored saved properties in PagesSidePanelView',
      },
      {
        signal: CommunicationSignalType.SET,
        type: CommunicationDataType.SET_PAYLOAD,
        schema: communicationSetSchema,
        description: 'Dispatch internal rate/remove calls to EngineSidePanel over Communication',
      },
    ],
  };

  public constructor(id: string = SidePanelAppUca.__ID__) {
    super(id);
  }

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(PageStorage),
      this.addToCatalog(Communication),
      this.addToCatalog(PagesSidePanelView, {
        source: `${this.id}:${PagesSidePanelView.__ID__}`,
      }),
    ];
  }

  protected override onReady(): void {
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      ready: true,
      pendingStorageGet: {
        keys: [...SIDE_PANEL_DATASET_KEYS],
        phase: 'dataset',
        timestamp: Date.now(),
      },
    });
  }

  private handleStorageGot(signal: Signal): void {
    const entries = this.extractStorageEntries(signal?.value);
    if (entries) {
      const patch = this.buildStorageGotPatch(entries);
      this.updateDisposition(patch);
    }
  }

  private handleStorageChanged(signal: Signal): void {
    const value = signal?.value as { key?: string; areaName?: string } | undefined;
    const isLocal = !value?.areaName || value.areaName === 'local';
    const isWatchedKey = Boolean(value?.key && SIDE_PANEL_WATCHED_KEYS.has(value.key));
    if (isLocal && isWatchedKey) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        pendingStorageGet: {
          keys: [...SIDE_PANEL_DATASET_KEYS],
          phase: 'dataset',
          timestamp: Date.now(),
        },
      });
    }
  }

  private handleStorageError(_signal: Signal): void {
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      pendingRawProperties: [],
      pendingRequirements: null,
    });
  }

  private handleViewAction(signal: Signal): void {
    const parsed = sidePanelViewActionSchema.safeParse(signal?.value);
    if (parsed.success) {
      const pendingCall = this.buildPendingSidePanelCall(parsed.data);
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        pendingSidePanelCall: pendingCall,
      });
    }
  }

  private buildClearedPendingSlotsPatch(): Partial<SidePanelAppBody> {
    return {
      pendingStorageGet: null,
      pendingViewRender: null,
      pendingSidePanelCall: null,
    };
  }

  private extractStorageEntries(raw: unknown): Record<string, unknown> | null {
    const payload = raw as {
      key?: string;
      value?: unknown;
      entries?: Record<string, unknown>;
    } | null;
    let entries: Record<string, unknown> | null = null;
    if (payload?.entries && typeof payload.entries === 'object') {
      entries = payload.entries;
    } else if (payload?.key) {
      entries = { [payload.key]: payload.value };
    }
    return entries;
  }

  private buildStorageGotPatch(entries: Record<string, unknown>): Partial<SidePanelAppBody> {
    const isDetailsBatch = Object.keys(entries).some((key) =>
      key.startsWith(SIDE_PANEL_USER_PROPERTY_DETAIL_PREFIX),
    );
    let patch: Partial<SidePanelAppBody>;
    if (isDetailsBatch) {
      patch = this.buildDetailsGotPatch(entries);
    } else {
      patch = this.buildDatasetGotPatch(entries);
    }
    return patch;
  }

  private buildDatasetGotPatch(entries: Record<string, unknown>): Partial<SidePanelAppBody> {
    const hasCanonical = entries[SIDE_PANEL_USER_PROPERTIES_KEY] !== undefined;
    const rawProperties = hasCanonical
      ? normalizeStoredProperties(entries[SIDE_PANEL_USER_PROPERTIES_KEY])
      : normalizeStoredProperties(entries[SIDE_PANEL_USER_PROPERTIES_INDEX_KEY]);
    const rawReq = entries[SIDE_PANEL_USER_REQUIREMENTS_KEY];
    const requirements =
      rawReq && typeof rawReq === 'object' ? (rawReq as Record<string, unknown>) : null;
    const panelState = entries[SIDE_PANEL_STATE_STORAGE_KEY] as
      | { language?: string; highlightedPropertyId?: string | null }
      | undefined;
    const language = panelState?.language || SIDE_PANEL_DEFAULT_LANGUAGE;
    const highlightedPropertyId = panelState?.highlightedPropertyId ?? null;
    const cleared = this.buildClearedPendingSlotsPatch();
    let patch: Partial<SidePanelAppBody>;

    if (!hasCanonical && rawProperties.length > 0) {
      const detailKeys = rawProperties
        .slice(0, 30)
        .map((prop) => `${SIDE_PANEL_USER_PROPERTY_DETAIL_PREFIX}${prop.id}`);
      patch = {
        ...cleared,
        language,
        highlightedPropertyId,
        pendingRawProperties: rawProperties as unknown as Array<Record<string, unknown>>,
        pendingRequirements: requirements,
        pendingStorageGet: {
          keys: detailKeys,
          phase: 'details',
          timestamp: Date.now(),
        },
      };
    } else {
      const items = buildSidePanelPropertyItems(
        rawProperties,
        requirements as RawStoredRequirements | null,
        language,
      );
      patch = {
        ...cleared,
        language,
        highlightedPropertyId,
        pendingRawProperties: [],
        pendingRequirements: null,
        pendingViewRender: {
          items,
          requirements,
          highlightedPropertyId,
          language,
          timestamp: Date.now(),
        },
      };
    }
    return patch;
  }

  private buildDetailsMap(
    rawProperties: RawStoredPropertyRecord[],
    entries: Record<string, unknown>,
  ): Record<string, { notes?: string; description?: string; pros?: string[]; cons?: string[] }> {
    const detailsById: Record<
      string,
      { notes?: string; description?: string; pros?: string[]; cons?: string[] }
    > = {};
    for (const prop of rawProperties.slice(0, 30)) {
      const detail = entries[`${SIDE_PANEL_USER_PROPERTY_DETAIL_PREFIX}${prop.id}`] as
        | { notes?: string; description?: string; pros?: string[]; cons?: string[] }
        | undefined;
      if (detail && typeof detail === 'object') {
        detailsById[prop.id] = detail;
      }
    }
    return detailsById;
  }

  private buildDetailsGotPatch(entries: Record<string, unknown>): Partial<SidePanelAppBody> {
    const rawProperties = (this.body?.pendingRawProperties ?? []) as unknown as RawStoredPropertyRecord[];
    const requirements = this.body?.pendingRequirements ?? null;
    const language = this.body?.language || SIDE_PANEL_DEFAULT_LANGUAGE;
    const highlightedPropertyId = this.body?.highlightedPropertyId ?? null;
    const detailsById = this.buildDetailsMap(rawProperties, entries);
    const items = buildSidePanelPropertyItems(
      rawProperties,
      requirements as RawStoredRequirements | null,
      language,
      detailsById,
    );
    const cleared = this.buildClearedPendingSlotsPatch();
    return {
      ...cleared,
      pendingRawProperties: [],
      pendingRequirements: null,
      pendingViewRender: {
        items,
        requirements,
        highlightedPropertyId,
        language,
        timestamp: Date.now(),
      },
    };
  }

  private buildPendingSidePanelCall(payload: SidePanelViewAction): SidePanelPendingCall {
    const now = Date.now();
    let pendingCall: SidePanelPendingCall;
    if (payload.action === 'open-workspace') {
      pendingCall = {
        event: SIDE_PANEL_WORKSPACE_OPEN_EVENT,
        value: {
          ...(payload.propertyId ? { propertyId: payload.propertyId } : {}),
          tab: payload.tab ?? 'properties',
          timestamp: now,
        },
        timestamp: now,
      };
    } else {
      const callEnvelope = this.buildViewActionCall(payload);
      pendingCall = {
        event: SIDE_PANEL_STORAGE_EVENTS.CALL,
        value: callEnvelope,
        timestamp: now,
      };
    }
    return pendingCall;
  }

  private buildViewActionCall(payload: SidePanelViewAction): Record<string, unknown> {
    const now = Date.now();
    const callId = `sidepanel_${payload.action}_${now}`;
    let tool: string = SIDE_PANEL_INTERNAL_CALL_NAMES.REMOVE;
    let args: Record<string, unknown> = { propertyId: payload.propertyId };
    if (payload.action === 'rate') {
      tool = SIDE_PANEL_INTERNAL_CALL_NAMES.RATE;
      args = {
        propertyId: payload.propertyId,
        rating: payload.rating ?? null,
      };
    }
    return {
      callId,
      tool,
      name: tool,
      args,
    };
  }

  @onDispositionPresent<SidePanelPendingStorageGet>('pendingStorageGet')
  private onPendingStorageGetPresent(payload: SidePanelPendingStorageGet): void {
    this.pulse(StorageSignalType.GET, { keys: payload.keys });
  }

  @onDispositionPresent<SidePanelPendingViewRender>('pendingViewRender')
  private onPendingViewRenderPresent(payload: SidePanelPendingViewRender): void {
    this.pulse(SidePanelSignalType.VIEW_RENDER, {
      items: payload.items,
      requirements: payload.requirements,
      highlightedPropertyId: payload.highlightedPropertyId,
      language: payload.language,
    });
  }

  @onDispositionPresent<SidePanelPendingCall>('pendingSidePanelCall')
  private onPendingSidePanelCallPresent(payload: SidePanelPendingCall): void {
    this.pulse(CommunicationSignalType.SET, {
      event: payload.event,
      value: payload.value,
    });
  }
}

export default SidePanelAppUca;
