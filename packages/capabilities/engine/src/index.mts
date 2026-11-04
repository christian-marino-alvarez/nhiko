import { Capability, type Disposition, type Signal } from '@extensio/uca/core';
import {
  __ID__,
  AIM,
  DEFAULT_NAMESPACE,
  DEFAULT_STATUS,
  ONBOARDING_PAGE_PATH,
  SETUP_PAGE_PATH,
} from './constants.mts';
import {
  actionClickedPayloadSchema,
  installedPayloadSchema,
  openPayloadSchema,
} from './schema.mts';
import {
  DataType,
  SignalType,
  type Body,
  type OpenPayload,
} from './types.mts';

interface ExtensionTab {
  id?: number;
  url?: string;
  pendingUrl?: string;
}

interface InstalledDetails {
  reason: string;
}

const CHANNEL_LOAD_CONTEXT = 'channel::load-context';
const OFFSCREEN_REASONS = [
  'WORKERS',
  'AUDIO_PLAYBACK',
  'USER_MEDIA',
  'WEB_RTC',
] as const;
const OFFSCREEN_JUSTIFICATION =
  'Ejecutar el contexto Offscreen del ámbito Engine para la aplicación NhikoUca';

function resolveExtensionApi(): {
  runtime?: {
    getURL?: (path: string) => string;
    getContexts?: (filter: { contextTypes: string[] }) => Promise<unknown[]>;
    ContextType?: { OFFSCREEN_DOCUMENT?: string };
    sendMessage?: (message: unknown) => Promise<unknown>;
    onMessage?: {
      addListener: (
        listener: (
          message: unknown,
          sender: unknown,
          sendResponse: (response: unknown) => void,
        ) => boolean | void,
      ) => void;
    };
    onInstalled?: {
      addListener: (listener: (details: InstalledDetails) => void) => void;
      removeListener: (listener: (details: InstalledDetails) => void) => void;
    };
  };
  action?: {
    onClicked?: {
      addListener: (listener: (tab: ExtensionTab) => void) => void;
      removeListener: (listener: (tab: ExtensionTab) => void) => void;
    };
  };
  offscreen?: {
    createDocument?: (options: {
      url: string;
      reasons: readonly string[];
      justification: string;
    }) => Promise<void>;
    closeDocument?: () => Promise<void>;
    hasDocument?: () => Promise<boolean>;
  };
  tabs?: {
    query?: (queryInfo: {
      url?: string;
      active?: boolean;
      lastFocusedWindow?: boolean;
    }) => Promise<ExtensionTab[]>;
    update?: (
      tabId: number,
      updateProperties: { active?: boolean; url?: string },
    ) => Promise<ExtensionTab | null>;
    create?: (createProperties: {
      url: string;
      active?: boolean;
    }) => Promise<ExtensionTab | null>;
  };
} {
  const scope = globalThis as unknown as {
    chrome?: unknown;
    browser?: unknown;
  };
  return (scope.chrome ?? scope.browser ?? {}) as ReturnType<
    typeof resolveExtensionApi
  >;
}

export class Engine extends Capability<Body> {
  public static readonly __ID__: string = __ID__;
  public static readonly AIM: string = AIM;

  private static readonly sharedContexts = new Set<string>();
  private static contextListenerRegistered = false;
  private static actionListenerRegistered = false;
  private static creatingOffscreen = false;
  private static activeServiceWorkerEngine?: Engine;

  public static override disposition: Disposition<Body> = {
    aim: {
      description: Engine.AIM,
      body: {
        namespace: DEFAULT_NAMESPACE,
        status: DEFAULT_STATUS,
      },
    },
    reactTo: Engine.resolveReactTo(),
    inputs: [
      {
        signal: SignalType.INSTALL,
        type: DataType.OPEN_PAYLOAD,
        schema: openPayloadSchema,
        description:
          'Abrir la página inicial (Setup o Onboarding si el modelo local ya está disponible) tras la instalación de la extensión',
        handler: Engine.prototype.handleInstall,
      },
      {
        signal: SignalType.UPGRADE,
        type: DataType.OPEN_PAYLOAD,
        schema: openPayloadSchema,
        description:
          'Abrir la página inicial (Setup o Onboarding si el modelo local ya está disponible) tras la actualización de la extensión',
        handler: Engine.prototype.handleUpgrade,
      },
    ],
    outputs: [
      {
        signal: SignalType.INSTALLED,
        type: DataType.INSTALLED_PAYLOAD,
        schema: installedPayloadSchema,
        description:
          'Señal emitida cuando la extensión se instala o actualiza en el navegador (Runtime.onInstalled)',
      },
      {
        signal: SignalType.OPENED,
        type: DataType.OPEN_PAYLOAD,
        schema: openPayloadSchema,
        description:
          'Confirmación de la apertura o enfoque de la página de Setup o de Onboarding en el ámbito Engine',
      },
      {
        signal: SignalType.ACTION_CLICKED,
        type: DataType.ACTION_CLICKED_PAYLOAD,
        schema: actionClickedPayloadSchema,
        description:
          'Señal emitida cuando el usuario hace clic en el icono de la extensión en la barra de herramientas',
      },
    ],
  };

  private onInstalledListener?: (details: InstalledDetails) => void;

  private static isServiceWorker(): boolean {
    return typeof document === 'undefined';
  }

  private static resolveReactTo(): string[] {
    return Engine.isServiceWorker()
      ? [
          SignalType.INSTALL,
          SignalType.UPGRADE,
        ]
      : [];
  }

  public constructor(id: string = __ID__) {
    super(id);
  }

  protected override onInnervated(): void {
    if (Engine.isServiceWorker()) {
      this.startServiceWorkerLifecycle();
    }
  }

  public override denervate(): void {
    const api = resolveExtensionApi();
    if (this.onInstalledListener) {
      try {
        api.runtime?.onInstalled?.removeListener(this.onInstalledListener);
      } catch {
        // Ignore in non-extension environments
      }
      this.onInstalledListener = undefined;
    }
    if (Engine.activeServiceWorkerEngine === this) {
      Engine.activeServiceWorkerEngine = undefined;
    }
    super.denervate();
  }

  private startServiceWorkerLifecycle(): void {
    Engine.activeServiceWorkerEngine = this;
    Engine.registerContextLoaderListener();
    Engine.registerServiceWorkerActionListener();
    this.registerInstalledListener();
    void this.createContext('./context.mts', {
      justification: OFFSCREEN_JUSTIFICATION,
      reasons: OFFSCREEN_REASONS,
    });
  }

  private registerInstalledListener(): void {
    if (!this.onInstalledListener) {
      const api = resolveExtensionApi();
      this.onInstalledListener = (details: InstalledDetails) => {
        if (details?.reason) {
          this.emitInstalled(details.reason);
        }
      };
      try {
        api.runtime?.onInstalled?.addListener(this.onInstalledListener);
      } catch {
        // Ignore in non-extension environments
      }
    }
  }

  private static registerContextLoaderListener(): void {
    if (!Engine.contextListenerRegistered) {
      Engine.contextListenerRegistered = true;
      const api = resolveExtensionApi();
      try {
        api.runtime?.onMessage?.addListener((rawMessage, _sender, sendResponse) => {
          const message = rawMessage as
            | {
                channel?: string;
                data?: { command?: string };
              }
            | undefined;
          const command = message?.data?.command;
          const isLoadRequest =
            Boolean(message && message.channel === CHANNEL_LOAD_CONTEXT) &&
            (command === 'ready' || command === 'load-context');
          if (isLoadRequest) {
            sendResponse({
              channel: CHANNEL_LOAD_CONTEXT,
              data: {
                command: 'load-context',
                payload: {
                  paths: Array.from(Engine.sharedContexts),
                },
              },
            });
          }
          return false;
        });
      } catch {
        // Ignore in non-extension environments
      }
    }
  }

  private static registerServiceWorkerActionListener(): void {
    if (!Engine.actionListenerRegistered) {
      Engine.actionListenerRegistered = true;
      const api = resolveExtensionApi();
      try {
        api.action?.onClicked?.addListener((tab: ExtensionTab) => {
          Engine.activeServiceWorkerEngine?.handleToolbarActionClicked(tab);
        });
      } catch {
        // Ignore in non-extension environments
      }
    }
  }

  private resolveContextUrl(path: string): string {
    const api = resolveExtensionApi();
    let resolvedUrl = path;
    const isAbsoluteProtocol =
      path.startsWith('chrome-extension://') ||
      path.startsWith('moz-extension://') ||
      path.startsWith('safari-web-extension://') ||
      path.startsWith('http://') ||
      path.startsWith('https://');
    if (!isAbsoluteProtocol) {
      let clean = path.trim().replace(/\.m?ts$/, '.mjs');
      if (clean.startsWith('src/')) {
        clean = clean.slice('src/'.length);
      } else if (clean.startsWith('./')) {
        clean = `engine/${clean.slice(2)}`;
      } else if (clean.startsWith('/')) {
        clean = clean.slice(1);
      }
      try {
        resolvedUrl = api.runtime?.getURL ? api.runtime.getURL(clean) : clean;
      } catch {
        resolvedUrl = clean;
      }
    }
    return resolvedUrl;
  }

  public async createContext(
    path: string,
    options: {
      reasons?: readonly string[];
      justification?: string;
    } = {},
  ): Promise<void> {
    Engine.registerContextLoaderListener();
    const resolvedPath = this.resolveContextUrl(path);
    Engine.sharedContexts.add(resolvedPath);

    const api = resolveExtensionApi();
    let offscreenUrl = 'engine/offscreen.html';
    try {
      if (api.runtime?.getURL) {
        offscreenUrl = api.runtime.getURL('engine/offscreen.html');
      }
    } catch {
      offscreenUrl = 'engine/offscreen.html';
    }

    await Engine.ensureOffscreenDocument({
      justification: options.justification ?? OFFSCREEN_JUSTIFICATION,
      reasons: options.reasons ?? OFFSCREEN_REASONS,
      url: offscreenUrl,
    });

    try {
      await api.runtime?.sendMessage?.({
        channel: CHANNEL_LOAD_CONTEXT,
        data: {
          command: 'load-context',
          payload: {
            path: resolvedPath,
            paths: Array.from(Engine.sharedContexts),
          },
        },
      });
    } catch {
      // Offscreen context-loader pulls Engine.sharedContexts on 'ready'
    }
  }

  private static async ensureOffscreenDocument(options: {
    url: string;
    reasons: readonly string[];
    justification: string;
  }): Promise<void> {
    const api = resolveExtensionApi();
    if (api.offscreen?.createDocument) {
      const offscreenContextType =
        api.runtime?.ContextType?.OFFSCREEN_DOCUMENT ?? 'OFFSCREEN_DOCUMENT';
      const existing = api.runtime?.getContexts
        ? await api.runtime.getContexts({
            contextTypes: [offscreenContextType],
          })
        : [];
      if (existing.length === 0 && !Engine.creatingOffscreen) {
        Engine.creatingOffscreen = true;
        try {
          const recheck = api.runtime?.getContexts
            ? await api.runtime.getContexts({
                contextTypes: [offscreenContextType],
              })
            : [];
          if (recheck.length === 0) {
            await api.offscreen.createDocument({
              justification: options.justification,
              reasons: options.reasons,
              url: options.url,
            });
          }
        } catch {
          // Ignore duplicate offscreen creation races
        } finally {
          Engine.creatingOffscreen = false;
        }
      }
    }
  }

  private handleToolbarActionClicked(tab: ExtensionTab): void {
    void this.openFromToolbarAction(tab);
  }

  private async openFromToolbarAction(tab: ExtensionTab): Promise<void> {
    const modelReady = await Engine.isLocalModelAlreadyDownloaded();
    const targetPath = modelReady ? ONBOARDING_PAGE_PATH : SETUP_PAGE_PATH;
    const status = modelReady ? 'ready' : 'loading';
    await this.openOrRedirectExtensionPage(targetPath);
    this.pulse(SignalType.ACTION_CLICKED, {
      path: targetPath,
      status,
      tabId: tab.id,
      url: tab.url,
    });
  }

  private handleInstall(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      path = SETUP_PAGE_PATH,
      status,
    } = this.extractPayload<OpenPayload>(value) ?? {};
    if (Engine.isServiceWorker()) {
      void this.resolveAndOpenExtensionPage(path, status);
    }
  }

  private handleUpgrade(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      path = SETUP_PAGE_PATH,
      status,
    } = this.extractPayload<OpenPayload>(value) ?? {};
    if (Engine.isServiceWorker()) {
      void this.resolveAndOpenExtensionPage(path, status);
    }
  }

  private async resolveAndOpenExtensionPage(
    requestedPath: string,
    requestedStatus?: string,
  ): Promise<void> {
    let targetPath = requestedPath;
    let resolvedStatus = requestedStatus ?? DEFAULT_STATUS;
    if (requestedPath === SETUP_PAGE_PATH) {
      const modelReady = await Engine.isLocalModelAlreadyDownloaded();
      resolvedStatus = modelReady ? 'ready' : 'loading';
      if (modelReady) {
        targetPath = ONBOARDING_PAGE_PATH;
      }
    }
    await this.openOrRedirectExtensionPage(targetPath);
    this.pulse(SignalType.OPENED, {
      path: targetPath,
      status: resolvedStatus,
    });
  }

  private static async isLocalModelAlreadyDownloaded(): Promise<boolean> {
    let isAvailable = false;
    try {
      const lm = (
        globalThis as unknown as {
          LanguageModel?: {
            availability?: () => Promise<string>;
          };
        }
      ).LanguageModel;
      if (lm && typeof lm.availability === 'function') {
        const availability = await lm.availability();
        isAvailable = availability === 'available';
      }
    } catch {
      isAvailable = false;
    }
    return isAvailable;
  }

  private async openOrRedirectExtensionPage(path: string): Promise<void> {
    const api = resolveExtensionApi();
    const cleanPath = path.startsWith('/') ? path.slice(1) : path;
    let targetUrl = cleanPath;
    let baseExtensionUrl = '';
    try {
      if (api.runtime?.getURL) {
        targetUrl = api.runtime.getURL(cleanPath);
        baseExtensionUrl = api.runtime.getURL('surface/pages/');
      }
    } catch {
      targetUrl = cleanPath;
    }

    if (api.tabs?.query) {
      const existingTarget = await api.tabs.query({ url: targetUrl });
      const exactMatch = existingTarget.find((tab) => typeof tab.id === 'number');
      if (exactMatch && typeof exactMatch.id === 'number' && api.tabs.update) {
        await api.tabs.update(exactMatch.id, { active: true });
      } else {
        const allTabs = baseExtensionUrl ? await api.tabs.query({}) : [];
        const openSurfaceTab = baseExtensionUrl
          ? allTabs.find((tab) => {
              const candidate = tab.url ?? tab.pendingUrl ?? '';
              return (
                typeof tab.id === 'number' &&
                candidate.startsWith(baseExtensionUrl)
              );
            })
          : undefined;
        if (
          openSurfaceTab &&
          typeof openSurfaceTab.id === 'number' &&
          api.tabs.update
        ) {
          await api.tabs.update(openSurfaceTab.id, {
            active: true,
            url: targetUrl,
          });
        } else if (api.tabs.create) {
          await api.tabs.create({ active: true, url: targetUrl });
        }
      }
    }
  }

  private emitInstalled(reason: string): void {
    this.pulse(SignalType.INSTALLED, {
      reason,
    });
  }
}
