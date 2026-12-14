import {
  Uca,
  onDispositionChanged,
  onDispositionPresent,
  type Cooky,
  type Signal,
} from '@christian-marino-alvarez/uca-core';

import {
  Browser,
  SignalType as BrowserSignalType,
  DataType as BrowserDataType,
  browserContextSchema,
  type BrowserContext,
} from '@nhiko/capability-browser/engine';

import {
  Communication,
  onStorageChanged,
} from '@nhiko/capability-communication/engine';

import {
  changedPayloadSchema,
} from '@nhiko/capability-communication/schema';

import {
  DataType as BookmarksDataType,
  SignalType as BookmarksSignalType,
} from '@nhiko/capability-bookmarks/constants';
import { EngineBookmarks } from '@nhiko/capability-bookmarks/engine';
import { EngineInteractionPage } from '@nhiko/capability-interaction-page/engine';
import { EngineRuntime } from '@nhiko/capability-runtime/engine';
import { SIDE_PANEL_WORKSPACE_OPEN_EVENT } from '@nhiko/capability-side-panel/constants';
import { EngineSidePanel } from '@nhiko/capability-side-panel/engine';
import {
  SignalType as NavigationSignalType,
  DataType as NavigationDataType,
} from '@nhiko/uca-navigation/constants';
import { EngineNavigationUca } from '@nhiko/uca-navigation/engine';
import { EngineUserDataUca } from '@nhiko/uca-user-data/engine';

import {
  CommunicationSignalType,
  CommunicationDataType,
  RuntimeSignalType,
  RuntimeDataType,
  type EngineBody,
  type LifecycleTrigger,
} from '../types.mjs';

import { installSchema } from '../schema.mjs';

import {
  DEFAULT_LANGUAGE,
  SUPPORTED_LANGUAGES,
  type SupportedLanguage,
} from '../constants.mjs';

export class AppUca extends Uca<EngineBody> {
  static readonly __ID__ = 'Nhiko';

  static readonly AIM =
    'Proporcionar las capacidades de Nhiko en el contexto engine';

  static override disposition = {
    aim: {
      description: AppUca.AIM,
      body: {},
    },
    reactTo: [
      BrowserSignalType.DETECTED,
      BrowserSignalType.ONLINE,
      BrowserSignalType.OFFLINE,
      CommunicationSignalType.CHANGED,
      RuntimeSignalType.INSTALLED,
      RuntimeSignalType.UPDATED,
      RuntimeSignalType.ICON_CLICKED,
    ],
    inputs: [
      {
        signal: BrowserSignalType.DETECTED,
        type: BrowserDataType.CONTEXT,
        schema: browserContextSchema,
        description: 'Recibir el snapshot inicial del entorno del Service Worker',
        handler: AppUca.prototype.handleBrowserDetected,
      },
      {
        signal: BrowserSignalType.ONLINE,
        type: BrowserDataType.CONNECTIVITY,
        description: 'Detectar conexión restablecida en el propio Service Worker',
        handler: AppUca.prototype.handleOnline,
      },
      {
        signal: BrowserSignalType.OFFLINE,
        type: BrowserDataType.CONNECTIVITY,
        description: 'Detectar pérdida de conexión en el propio Service Worker',
        handler: AppUca.prototype.handleOffline,
      },
      {
        signal: RuntimeSignalType.INSTALLED,
        type: RuntimeDataType.INSTALL,
        schema: installSchema,
        description: 'Reaccionar a la instalación de Nhiko',
        handler: AppUca.prototype.handleInstalled,
      },
      {
        signal: RuntimeSignalType.UPDATED,
        type: RuntimeDataType.INSTALL,
        schema: installSchema,
        description: 'Reaccionar a la actualización, arranque o recarga de Nhiko',
        handler: AppUca.prototype.handleRuntimeUpdated,
      },
      {
        signal: RuntimeSignalType.ICON_CLICKED,
        type: RuntimeDataType.CLICK,
        description: 'Reaccionar al clic en el icono de la extensión',
        handler: AppUca.prototype.handleIconClicked,
      },
      {
        signal: CommunicationSignalType.CHANGED,
        type: CommunicationDataType.CHANGED_PAYLOAD,
        schema: changedPayloadSchema,
        description:
          'Reaccionar a cambios sincronizados desde otros ámbitos (ej. browser.online emitido por Page)',
        handler: AppUca.prototype.handleCommunicationChanged,
      },
    ],
    outputs: [
      {
        signal: BrowserSignalType.DETECT,
        type: BrowserDataType.DETECT_PAYLOAD,
        description: 'Solicitar snapshot del navegador en el Service Worker',
      },
      {
        signal: RuntimeSignalType.OPEN_PAGE,
        type: RuntimeDataType.OPEN_PAGE,
        description: 'Abrir página principal de la extensión',
      },
      {
        signal: NavigationSignalType.SYNC_BROWSER_STATE,
        type: NavigationDataType.SYNC_BROWSER_STATE_PAYLOAD,
        description:
          'Sincronizar estado vivo de ventanas y pestañas en Navigation tras arranque, instalación, actualización o clic de icono',
      },
      {
        signal: CommunicationSignalType.GET,
        type: CommunicationDataType.GET_PAYLOAD,
        description:
          'Consultar estado persistido en Session Storage al arrancar Engine',
      },
      {
        signal: CommunicationSignalType.SET,
        type: CommunicationDataType.SET_PAYLOAD,
        description: 'Persistir estado de conectividad detectado por el Service Worker',
      },
      {
        signal: BookmarksSignalType.SYNC_PROPERTIES,
        type: BookmarksDataType.SYNC_PROPERTIES,
        description: 'Synchronize saved properties with Chrome Bookmarks on user-data changes',
      },
    ],
  };

  constructor(id: string = AppUca.__ID__) {
    super(id);
  }

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Browser),
      this.addToCatalog(Communication),
      this.addToCatalog(EngineRuntime),
      this.addToCatalog(EngineInteractionPage),
      this.addToCatalog(EngineSidePanel),
      this.addToCatalog(EngineBookmarks),
      this.addToCatalog(EngineNavigationUca),
      this.addToCatalog(EngineUserDataUca),
    ];
  }

  protected override onReady(): void {
    this.pulse(BrowserSignalType.DETECT, {});
  }

  private buildClearedPendingSlotsPatch(): Partial<EngineBody> {
    return {
      pendingLifecycleSync: null,
      pendingOpenPage: null,
      pendingBookmarksSync: null,
    };
  }

  private buildLifecycleSyncPatch(trigger: LifecycleTrigger): Partial<EngineBody> {
    const now = Date.now();
    const shouldOpenPage =
      trigger === 'install' || trigger === 'update' || trigger === 'icon';
    return {
      pendingLifecycleSync: { trigger, timestamp: now },
      pendingOpenPage: shouldOpenPage
        ? { path: 'app/pages/index.html', timestamp: now }
        : null,
    };
  }

  private handleBrowserDetected(signal: Signal): void {
    const context = this.extractPayload<BrowserContext>(signal.value);
    if (context) {
      const rawLanguage = context.navigator?.language;
      const language = this.resolveSupportedLanguage(rawLanguage);
      const isInitialDetection = !this.body?.browser;
      const syncPatch = isInitialDetection
        ? this.buildLifecycleSyncPatch('startup')
        : this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...syncPatch,
        online: context.online,
        browser: context,
        language,
      });
    }
  }

  private handleOnline(): void {
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      online: true,
    });
  }

  private handleOffline(): void {
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      online: false,
    });
  }

  private handleInstalled(signal: Signal): void {
    const rawPayload = this.extractPayload(signal.value);
    const payload = installSchema.parse(rawPayload);
    const patch = this.buildLifecycleSyncPatch(payload.reason);
    this.updateDisposition(patch);
  }

  private handleRuntimeUpdated(signal: Signal): void {
    const rawPayload = this.extractPayload(signal.value);
    const payload = installSchema.parse(rawPayload);
    const patch = this.buildLifecycleSyncPatch(payload.reason);
    this.updateDisposition(patch);
  }

  private handleIconClicked(_signal: Signal): void {
    const patch = this.buildLifecycleSyncPatch('icon');
    this.updateDisposition(patch);
  }

  private handleCommunicationChanged(signal: Signal<any>): void {
    this.handleBrowserOnlineStorageChanged(signal);
    this.handleSetupCompletedChanged(signal);
    this.handleWorkspaceOpenChanged(signal);
    this.handleUserDataEventChanged(signal);
  }

  private buildWorkspacePath(tab?: string, propertyId?: string): string {
    const params = new URLSearchParams();
    if (tab) {
      params.set('tab', tab);
    }
    if (propertyId) {
      params.set('property', propertyId);
    }
    const hash = params.toString();
    let path = 'app/workspace/index.html';
    if (hash) {
      path = `${path}#${hash}`;
    }
    return path;
  }

  private resolveSupportedLanguage(rawLanguage?: string): SupportedLanguage {
    const primary = rawLanguage
      ? (rawLanguage.split('-')[0].toLowerCase() as SupportedLanguage)
      : undefined;
    return primary && (SUPPORTED_LANGUAGES as readonly string[]).includes(primary)
      ? primary
      : DEFAULT_LANGUAGE;
  }

  @onDispositionChanged<boolean>('online')
  private onOnlineChanged(online: boolean): void {
    this.pulse(CommunicationSignalType.SET, {
      event: BrowserSignalType.ONLINE,
      value: { online },
    });
  }

  @onDispositionPresent<{ trigger: LifecycleTrigger; timestamp: number }>('pendingLifecycleSync')
  private onLifecycleSyncRequested(payload: { trigger: LifecycleTrigger }): void {
    this.pulse(NavigationSignalType.SYNC_BROWSER_STATE, {
      trigger: payload.trigger,
    });
  }

  @onDispositionPresent<{ path: string; timestamp: number }>('pendingOpenPage')
  private onOpenPageRequested(payload: { path: string }): void {
    this.pulse(RuntimeSignalType.OPEN_PAGE, {
      path: payload.path,
    });
  }

  @onDispositionPresent<{ timestamp: number }>('pendingBookmarksSync')
  private onBookmarksSyncRequested(_payload: { timestamp: number }): void {
    this.pulse(BookmarksSignalType.SYNC_PROPERTIES, {});
  }

  @onStorageChanged<{ online?: boolean }>(BrowserSignalType.ONLINE)
  private handleBrowserOnlineStorageChanged(signal: Signal<any>): void {
    const value = signal?.value as { online?: boolean } | undefined;
    if (typeof value?.online === 'boolean') {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        online: value.online,
      });
    }
  }

  @onStorageChanged<{ setupCompleted?: boolean }>('nhiko.setup.completed')
  private handleSetupCompletedChanged(signal: Signal<any>): void {
    const value = signal?.value as { setupCompleted?: boolean } | undefined;
    if (value?.setupCompleted) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        setupCompleted: true,
      });
    }
  }

  @onStorageChanged<{ tab?: string; propertyId?: string; timestamp?: number }>(
    SIDE_PANEL_WORKSPACE_OPEN_EVENT,
  )
  private handleWorkspaceOpenChanged(signal: Signal<any>): void {
    const value = signal?.value as
      | { tab?: string; propertyId?: string; timestamp?: number }
      | undefined;
    const isObjectPayload = Boolean(value && typeof value === 'object');
    const eventTimestamp =
      isObjectPayload && typeof value?.timestamp === 'number' ? value.timestamp : null;
    const isDuplicate =
      eventTimestamp !== null && eventTimestamp === this.body?.lastWorkspaceOpenTimestamp;
    if (isObjectPayload && !isDuplicate) {
      const path = this.buildWorkspacePath(value?.tab, value?.propertyId);
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        lastWorkspaceOpenTimestamp: eventTimestamp ?? Date.now(),
        pendingOpenPage: {
          path,
          timestamp: Date.now(),
        },
      });
    }
  }

  @onStorageChanged<{ collection?: string; timestamp?: number }>('user-data.event')
  private handleUserDataEventChanged(signal: Signal<any>): void {
    const value = signal?.value as { collection?: string; timestamp?: number } | undefined;
    if (value?.collection === 'properties') {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        pendingBookmarksSync: {
          timestamp: Date.now(),
        },
      });
    }
  }
}

export default AppUca;
