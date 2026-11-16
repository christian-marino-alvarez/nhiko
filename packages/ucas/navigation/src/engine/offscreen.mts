import {
  type Cooky,
  type Signal,
  onDispositionChanged,
} from '@christian-marino-alvarez/uca-core';
import {
  Communication,
  SignalType as CommunicationSignalType,
  DataType as CommunicationDataType,
} from '@nhiko/capability-communication/engine/offscreen';
import { onStorageChanged } from '@nhiko/capability-communication/decorators';
import { OffscreenLlmUca } from '@nhiko/uca-llm/engine/offscreen';
import {
  SignalType as LlmSignalType,
  DataType as LlmDataType,
  LlmIntent,
} from '@nhiko/uca-llm/constants';
import type {
  LlmResponseResult,
  LlmErrorDetail,
} from '@nhiko/uca-llm/types';
import { DEFAULT_DOM_TOOLS } from '@nhiko/capability-dom/constants';
import {
  formatPageCatalogForPrompt,
  type PageActionCatalog,
} from '@nhiko/capability-dom/schema';
import { BaseNavigationUca } from '../base.mts';
import {
  DEFAULT_NAVIGATION_BODY,
  DEFAULT_NAVIGATION_TOOLS,
  DEFAULT_NAVIGATION_LLM_TEMPERATURE,
  DEFAULT_NAVIGATION_LLM_TOP_K,
  NAVIGATION_ACTION_STAGGER_MS,
  NAVIGATION_PAGE_READY_TIMEOUT_MS,
  NAVIGATION_LLM_SYSTEM_PREAMBLE,
} from '../constants.mts';
import {
  buildNavigationActionsJsonSchema,
  isConversationalNonNavigationIntent,
  isExplicitNewTabRequest,
} from '../schema.mts';
import type {
  NavigationNavigatePayload,
  NavigationSearchPayload,
  NavigationBackPayload,
  NavigationForwardPayload,
  NavigationReloadPayload,
  NavigationOpenPayload,
  NavigationClosePayload,
  NavigationFocusPayload,
  NavigationGetSessionPayload,
  NavigationGetHistoryPayload,
  NavigationClearHistoryPayload,
  NavigationSession,
  NavigationIntentPayload,
  NavigationDispatchedAction,
  OffscreenNavigationBody,
} from '../types.mts';

const FULL_LOAD_ACTION_NAMES = new Set<string>([
  'navigate',
  'search',
  'open_tab',
  'back',
  'forward',
  'reload',
  'focus',
]);

const PASSIVE_TAB_ACTION_NAMES = new Set<string>([
  'close_tab',
  'get_history',
  'get_windows',
  'get_tabs',
]);

const IN_PAGE_FEEDBACK_WAIT_MS = 1200;

/**
 * Offscreen Navigation UCA (`@nhiko/uca-navigation/engine/offscreen`).
 * Orquestador técnico de navegación y DOM con su propia sesión aislada de `LanguageModel`
 * (clonada efímeramente por petición) para traducir intenciones en acciones ejecutables
 * e informar a `Assistant` cuando la página destino está cargada e inspeccionada.
 */
export class OffscreenNavigationUca extends BaseNavigationUca {
  static override readonly __ID__ = 'offscreen-navigation';
  static readonly AIM =
    'Traducir intenciones de navegación en acciones ejecutables de navegador y DOM desde Offscreen usando una sesión técnica aislada y notificar cuando la página está lista';

  static override disposition = {
    ...BaseNavigationUca.disposition,
    aim: {
      ...BaseNavigationUca.disposition.aim,
      description: OffscreenNavigationUca.AIM,
      body: {
        ...DEFAULT_NAVIGATION_BODY,
        llmSessionReady: false,
        llmCreateSessionId: 0,
        llmInferRequestId: 0,
        cancelLlmEventId: 0,
        actionDispatchId: 0,
        pageReadyEventId: 0,
        domRefreshCallId: 0,
        awaitingPageFeedback: false,
        allowNewTab: false,
        needsDomRefresh: false,
      } satisfies OffscreenNavigationBody,
    },
    reactTo: [
      ...((BaseNavigationUca.disposition.reactTo as string[]) ?? []),
      CommunicationSignalType.CHANGED,
      LlmSignalType.SESSION_CREATED,
      LlmSignalType.RESPONSE,
      LlmSignalType.ERROR,
    ],
    inputs: [
      ...((BaseNavigationUca.disposition.inputs as any[]) ?? []),
      {
        signal: CommunicationSignalType.CHANGED,
        type: CommunicationDataType.CHANGED_PAYLOAD,
        description: 'Escuchar navigation.intent, navigation.abort, navigation.session y dom.actions en Session Storage',
        handler: OffscreenNavigationUca.prototype.handleCommunicationChanged,
      },
      {
        signal: LlmSignalType.SESSION_CREATED,
        type: LlmDataType.SESSION_CREATED_RESULT,
        description: 'Confirmar creación de sesión base técnica de Navigation LLM',
        handler: OffscreenNavigationUca.prototype.handleLlmSessionCreated,
      },
      {
        signal: LlmSignalType.RESPONSE,
        type: LlmDataType.RESPONSE_RESULT,
        description: 'Recibir JSON de acciones inferido por Navigation LLM',
        handler: OffscreenNavigationUca.prototype.handleLlmResponse,
      },
      {
        signal: LlmSignalType.ERROR,
        type: LlmDataType.ERROR_RESULT,
        description: 'Manejar errores puntuales del LLM técnico de navegación',
        handler: OffscreenNavigationUca.prototype.handleLlmError,
      },
    ],
    outputs: [
      ...((BaseNavigationUca.disposition.outputs as any[]) ?? []),
      {
        signal: LlmSignalType.CREATE_SESSION,
        type: LlmDataType.CREATE_SESSION_PAYLOAD,
        description: 'Crear sesión base técnica aislada para Navigation LLM',
      },
      {
        signal: LlmSignalType.INFER,
        type: LlmDataType.INFER_PAYLOAD,
        description: 'Ejecutar inferencia puntual efímera sobre clon de Navigation LLM',
      },
      {
        signal: LlmSignalType.CANCEL,
        type: LlmDataType.CANCEL_PAYLOAD,
        description: 'Abortar inferencia técnica activa ante barge-in',
      },
      {
        signal: CommunicationSignalType.SET,
        type: CommunicationDataType.SET_PAYLOAD,
        description: 'Publicar acciones (assistant.call) y notificación de página lista (navigation.page-ready)',
      },
    ],
  };

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Communication, { source: `${this.id}:${Communication.__ID__}` }),
      this.addToCatalog(OffscreenLlmUca, { source: `${this.id}:${OffscreenLlmUca.__ID__}` }),
    ];
  }

  public constructor(id: string = OffscreenNavigationUca.__ID__) {
    super(id);
  }

  private get offscreenBody(): OffscreenNavigationBody | undefined {
    return this.body as OffscreenNavigationBody | undefined;
  }

  private isHttpUrl(url?: string): boolean {
    return Boolean(url && (url.startsWith('http://') || url.startsWith('https://')));
  }

  private isSearchEngineUrl(url?: string): boolean {
    return /https?:\/\/(?:www\.)?(?:google\.|bing\.|duckduckgo\.|search\.yahoo\.)/i.test(url ?? '');
  }

  private extractHost(url?: string): string {
    let host = '';
    if (url && this.isHttpUrl(url)) {
      try {
        host = new URL(url).hostname.replace(/^www\./i, '').toLowerCase();
      } catch {
        host = '';
      }
    }
    return host;
  }

  private hostsMatch(actualHost: string, expectedHost: string): boolean {
    if (!actualHost || !expectedHost) return false;
    return (
      actualHost === expectedHost ||
      actualHost.endsWith(`.${expectedHost}`) ||
      expectedHost.endsWith(`.${actualHost}`)
    );
  }

  private resolveExpectedNavigationTarget(actions: readonly NavigationDispatchedAction[]): {
    kind: 'search' | 'navigate' | 'back' | 'any';
    host?: string;
  } {
    const loadAction = actions.find((a) => FULL_LOAD_ACTION_NAMES.has(a.name));
    if (!loadAction) return { kind: 'any' };
    if (loadAction.name === 'search') return { kind: 'search' };
    if (loadAction.name === 'navigate') {
      const targetUrl = typeof loadAction.args?.url === 'string' ? loadAction.args.url : '';
      const host = this.extractHost(targetUrl);
      return { kind: 'navigate', ...(host ? { host } : {}) };
    }
    if (loadAction.name === 'back') return { kind: 'back' };
    return { kind: 'any' };
  }

  private guardActionsAgainstPhase(
    actions: NavigationDispatchedAction[],
    intent: NavigationIntentPayload,
  ): NavigationDispatchedAction[] {
    const currentUrl = this.offscreenBody?.currentUrl ?? '';
    const joinedIntent = `${intent.proposito ?? ''} ${intent.intencion ?? ''} ${intent.context ?? ''}`;
    const isInSearchEngine = this.isSearchEngineUrl(currentUrl);
    const isInPortal = this.isHttpUrl(currentUrl) && !isInSearchEngine;

    if (isInPortal) {
      const wantsBack = /\b(volver|vuelve|atrás|anterior|regresar)\b/i.test(joinedIntent);
      const hasExplicitUrlOrDomain = /(?:https?:\/\/|\.(?:es|com|org|net)\b)/i.test(intent.context ?? '');
      if (wantsBack && !hasExplicitUrlOrDomain) {
        return actions.map((action) =>
          action.name === 'navigate'
            ? { ...action, name: 'back', args: {} }
            : action,
        );
      }

      const vagueExplore = /^(?:explorar(?:\s+resultados)?|obtener\s+informaci[oó]n.*)$/i.test(
        (intent.intencion ?? '').trim(),
      );
      const explicitSearchVerb = /\b(busca|buscar|google|buscador)\b/i.test(
        `${intent.proposito ?? ''} ${intent.intencion ?? ''}`,
      );
      if (vagueExplore && !explicitSearchVerb) {
        const filtered = actions.filter((action) => action.name !== 'search');
        if (filtered.length !== actions.length) {
          console.warn(
            '[OffscreenNavigation] 🛡️ Bloqueado search regresivo desde EN_PORTAL para intención vaga:',
            intent.intencion,
          );
        }
        return filtered;
      }
    }

    if (isInSearchEngine) {
      const catalog = this.offscreenBody?.pageCatalog as PageActionCatalog | undefined;
      const portalMatch = joinedIntent.match(
        /\b(idealista|fotocasa|pisos\.com|pisos|yaencontre|habitaclia|tucasa|waa2)\b/i,
      );
      const portalToken = portalMatch?.[1]?.toLowerCase().replace(/\.com$/, '');
      if (portalToken && catalog?.links?.length) {
        const hasSearchAction = actions.some((a) => a.name === 'search' || a.name === 'navigate');
        const visibleLink = catalog.links.find((l) => {
          const hrefHost = this.extractHost(l.href);
          const linkText = (l.text ?? '').toLowerCase();
          return hrefHost.includes(portalToken) || linkText.includes(portalToken);
        });
        if (hasSearchAction && visibleLink) {
          const clickText = visibleLink.text?.trim() ?? '';
          if (clickText) {
            console.log(
              `[OffscreenNavigation] 🎯 Sustituyendo acción de buscador por click_element en portal "${portalToken}":`,
              clickText,
            );
            return [
              {
                callId: actions[0]?.callId ?? `nav_${Date.now()}_click`,
                name: 'click_element',
                args: { text: clickText },
              },
            ];
          }
        }
      }
    }

    return actions;
  }

  private buildNavigationSystemInstruction(): string {
    const navTools = DEFAULT_NAVIGATION_TOOLS.es ?? [];
    const domTools = DEFAULT_DOM_TOOLS.es ?? [];
    const toolLines = [...navTools, ...domTools].map(
      (tool) => `- ${tool.name}: ${tool.description} | args=${JSON.stringify(tool.parameters)}`,
    );
    return `${NAVIGATION_LLM_SYSTEM_PREAMBLE}\n\nHERRAMIENTAS PERMITIDAS:\n${toolLines.join('\n')}`;
  }

  private resolveNavigationPhase(currentUrl?: string): string {
    let phase: string;
    if (!this.isHttpUrl(currentUrl)) {
      phase = 'SIN_WEB (abrir 1 pestaña única con 1 acción navigate o search)';
    } else if (this.isSearchEngineUrl(currentUrl)) {
      phase = 'EN_BUSCADOR (usa click_element en resultado visible o search solo si cambia la búsqueda)';
    } else {
      phase = 'EN_PORTAL (usa controles visibles del DOM o back; prohibido volver a Google con search salvo petición explícita)';
    }
    return phase;
  }

  private buildNavigationInferConstraint(allowNewTab: boolean): Record<string, unknown> {
    const rawNavTools = DEFAULT_NAVIGATION_TOOLS.es ?? [];
    const navTools = allowNewTab
      ? rawNavTools
      : rawNavTools.filter((tool) => tool.name !== 'open_tab');
    const hasWebPage = this.isHttpUrl(this.offscreenBody?.currentUrl);
    const domTools = hasWebPage ? (DEFAULT_DOM_TOOLS.es ?? []) : [];
    const maxItems = !hasWebPage && !allowNewTab ? 1 : 3;
    return buildNavigationActionsJsonSchema([...navTools, ...domTools], { maxItems });
  }

  private buildNavigationInferPrompt(intent: NavigationIntentPayload): string {
    const currentUrl = this.offscreenBody?.currentUrl || 'desconocida (sin página web cargada)';
    const currentTitle = this.offscreenBody?.currentTitle || '';
    const workingTab = this.offscreenBody?.workingTabId ?? this.offscreenBody?.activeTabId;
    const phase = this.resolveNavigationPhase(this.offscreenBody?.currentUrl);
    const catalog = this.offscreenBody?.pageCatalog as PageActionCatalog | undefined;

    const lines: string[] = [
      `INTENCIÓN DEL USUARIO:`,
      `- Propósito: ${intent.proposito}`,
      `- Intención: ${intent.intencion}`,
      `- Contexto: ${intent.context}`,
      ``,
      `ESTADO DEL NAVEGADOR:`,
      `- Fase actual: ${phase}`,
      `- Pestaña única de trabajo: ${typeof workingTab === 'number' ? workingTab : 'se creará una única pestaña nueva'}`,
      `- URL activa: ${currentUrl}`,
      ...(currentTitle ? [`- Título activo: ${currentTitle}`] : []),
    ];

    if (catalog?.url && this.isHttpUrl(catalog.url)) {
      lines.push('', formatPageCatalogForPrompt(catalog));
    }

    lines.push('', 'Devuelve únicamente el objeto JSON {"actions": [...]} más adecuado.');
    return lines.join('\n');
  }

  private buildPageReadyPayload(
    catalog: PageActionCatalog | null | undefined,
    intent: NavigationIntentPayload | null | undefined,
    actionCount: number,
  ): Record<string, unknown> {
    const url = catalog?.url || this.offscreenBody?.currentUrl || '';
    const title = catalog?.title || this.offscreenBody?.currentTitle || '';
    const flatForms = (catalog?.forms ?? []).flatMap((form) =>
      (form.fields ?? []).map((field) => ({
        id: form.id,
        name: field.name,
        type: field.type,
        label: field.label,
        placeholder: field.placeholder,
        value: field.value,
        options: field.options,
      })),
    );
    return {
      url,
      title,
      intent: intent
        ? {
            proposito: intent.proposito,
            intencion: intent.intencion,
            context: intent.context,
          }
        : null,
      actionCount,
      forms: flatForms.slice(0, 10),
      links: (catalog?.links ?? []).slice(0, 15),
      images: (catalog?.images ?? []).slice(0, 8),
      texts: (catalog?.texts ?? []).slice(0, 10),
      clickable: (catalog?.clickable ?? []).slice(0, 10),
      listings: (catalog?.listings ?? []).slice(0, 8),
      timestamp: Date.now(),
    };
  }

  private parseInferredActions(
    rawText: string,
    allowNewTab: boolean,
  ): NavigationDispatchedAction[] {
    let parsedActions: NavigationDispatchedAction[] = [];
    try {
      const cleaned = rawText
        .trim()
        .replace(/^```json\s*/i, '')
        .replace(/```$/i, '')
        .trim();
      const parsed = JSON.parse(cleaned) as { actions?: Array<{ name?: unknown; args?: unknown }> };
      const list = Array.isArray(parsed?.actions) ? parsed.actions.slice(0, 3) : [];
      let fullLoadCount = 0;
      parsedActions = list
        .map((item, idx): NavigationDispatchedAction | null => {
          let name = typeof item?.name === 'string' ? item.name.trim() : '';
          if (!name) {
            return null;
          }
          const rawArgs =
            item?.args && typeof item.args === 'object' && !Array.isArray(item.args)
              ? { ...(item.args as Record<string, unknown>) }
              : {};

          if (!allowNewTab) {
            if (name === 'open_tab' || name === 'new_tab' || name === 'open') {
              if (typeof rawArgs.url === 'string' && rawArgs.url.trim()) {
                name = 'navigate';
              } else {
                return null;
              }
            }
            if ('newTab' in rawArgs) {
              rawArgs.newTab = false;
            }
            if (FULL_LOAD_ACTION_NAMES.has(name)) {
              fullLoadCount += 1;
              if (fullLoadCount > 1) {
                return null;
              }
            }
          }

          return {
            callId: `nav_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
            name,
            args: rawArgs,
          };
        })
        .filter((item): item is NavigationDispatchedAction => item !== null);
    } catch (err) {
      console.warn('[OffscreenNavigation] ⚠️ No se pudo parsear JSON de acciones de Navigation LLM:', err);
    }
    return parsedActions;
  }

  private handleCommunicationChanged(signal: Signal): void {
    this.handleExploringStorageChanged(signal as any);
    this.handleNavigationIntentStorageChanged(signal as any);
    this.handleNavigationAbortStorageChanged(signal as any);
    this.handleNavigationSessionStorageChanged(signal as any);
    this.handleDomActionsStorageChanged(signal as any);
  }

  @onStorageChanged<boolean | { exploring?: boolean }>('navigation.exploring')
  private handleExploringStorageChanged(signal: Signal<boolean | { exploring?: boolean }>): void {
    const raw = signal?.value;
    const isExploring = typeof raw === 'object' && raw !== null ? Boolean(raw.exploring) : Boolean(raw);
    const shouldCreateSession =
      isExploring &&
      !this.offscreenBody?.llmSessionReady &&
      (this.offscreenBody?.llmCreateSessionId ?? 0) === 0;

    if (shouldCreateSession) {
      console.log('[OffscreenNavigation] 🧠 Precalentando sesión técnica aislada de Navigation LLM...');
      this.updateDisposition({
        isExploring: true,
        llmCreateSessionId: (this.offscreenBody?.llmCreateSessionId ?? 0) + 1,
      });
    } else if (Boolean(this.offscreenBody?.isExploring) !== isExploring) {
      this.updateDisposition({ isExploring });
    }
  }

  @onStorageChanged<NavigationIntentPayload>('navigation.intent')
  private handleNavigationIntentStorageChanged(signal: Signal<NavigationIntentPayload>): void {
    const intent = signal?.value;
    if (intent?.intencion?.trim()) {
      if (isConversationalNonNavigationIntent(intent)) {
        console.warn('[OffscreenNavigation] 🛡️ Intención no navegacional descartada:', intent);
      } else {
        const signature = `${intent.proposito}|${intent.intencion}|${intent.context}|${intent.timestamp ?? 0}`;
        if (signature !== this.offscreenBody?.lastProcessedIntentSignature) {
          const allowNewTab = isExplicitNewTabRequest(intent);
          const prompt = this.buildNavigationInferPrompt(intent);
          const constraint = this.buildNavigationInferConstraint(allowNewTab);
          const isReady = Boolean(this.offscreenBody?.llmSessionReady);

          const phase = this.resolveNavigationPhase(this.offscreenBody?.currentUrl);
          const workingTab =
            this.offscreenBody?.workingTabId ?? this.offscreenBody?.activeTabId ?? 'new';
          console.log(
            `[NavWorkflow] 1. INTENT | fase=${phase.split(' ')[0]} | tab=${workingTab} | url=${this.offscreenBody?.currentUrl || 'none'} | allowNewTab=${allowNewTab} | intencion="${intent.intencion}"`,
          );
          console.log('[OffscreenNavigation] 🧭 Intención recibida en Offscreen. Infiriendo acciones técnicas...', {
            intent,
            sessionReady: isReady,
            allowNewTab,
          });

          this.updateDisposition({
            lastProcessedIntentSignature: signature,
            activeIntent: intent,
            allowNewTab,
            queuedIntent: isReady ? null : intent,
            pendingInferPrompt: prompt,
            pendingInferConstraint: constraint,
            ...(isReady
              ? { llmInferRequestId: (this.offscreenBody?.llmInferRequestId ?? 0) + 1 }
              : { llmCreateSessionId: (this.offscreenBody?.llmCreateSessionId ?? 0) + 1 }),
          });
        }
      }
    }
  }

  @onStorageChanged<{ reason?: string; timestamp?: number }>('navigation.abort')
  private handleNavigationAbortStorageChanged(_signal: Signal): void {
    console.log('[OffscreenNavigation] 🛑 navigation.abort recibido (barge-in). Limpiando inferencia/espera activa...');
    this.updateDisposition({
      activeIntent: null,
      queuedIntent: null,
      pendingInferPrompt: undefined,
      pendingActions: [],
      awaitingPageFeedback: false,
      needsDomRefresh: false,
      expectedNavigationKind: undefined,
      expectedTargetHost: undefined,
      pendingPageReadyPayload: null,
      cancelLlmEventId: (this.offscreenBody?.cancelLlmEventId ?? 0) + 1,
    });
  }

  @onStorageChanged<NavigationSession>('navigation.session')
  private handleNavigationSessionStorageChanged(signal: Signal<NavigationSession>): void {
    const session = signal?.value;
    if (session) {
      const urlChanged =
        Boolean(session.currentUrl) &&
        session.currentUrl !== (this.offscreenBody?.currentUrl ?? '');
      this.updateDisposition({
        activeTabId: session.activeTabId,
        activeWindowId: session.activeWindowId,
        currentUrl: session.currentUrl,
        currentTitle: session.currentTitle,
        status: session.status,
        ...(urlChanged ? { pageCatalog: null } : {}),
      });
    }
  }

  @onStorageChanged<PageActionCatalog>('dom.actions')
  private handleDomActionsStorageChanged(signal: Signal<PageActionCatalog>): void {
    const catalog = signal?.value;
    if (catalog?.url) {
      const requiresLoad = Boolean(this.offscreenBody?.requiresNavigationLoad);
      const expectedKind = this.offscreenBody?.expectedNavigationKind;
      const expectedHost = this.offscreenBody?.expectedTargetHost ?? '';
      const startedUrl = this.offscreenBody?.actionStartedUrl ?? '';

      const matchesExpectedTarget =
        !requiresLoad ||
        (expectedKind === 'search'
          ? this.isSearchEngineUrl(catalog.url)
          : expectedKind === 'navigate' && expectedHost
            ? this.hostsMatch(this.extractHost(catalog.url), expectedHost) ||
              (this.offscreenBody?.status === 'complete' &&
                catalog.url === this.offscreenBody?.currentUrl)
            : true);

      const progressedFromStart =
        !requiresLoad ||
        (startedUrl
          ? catalog.url !== startedUrl
          : expectedKind === 'search'
            ? this.isSearchEngineUrl(catalog.url)
            : this.offscreenBody?.status === 'complete' ||
              catalog.url === this.offscreenBody?.currentUrl);

      const canPublishFeedback =
        Boolean(this.offscreenBody?.awaitingPageFeedback) &&
        this.isHttpUrl(catalog.url) &&
        matchesExpectedTarget &&
        progressedFromStart;

      if (canPublishFeedback) {
        const readyPayload = this.buildPageReadyPayload(
          catalog,
          this.offscreenBody?.activeIntent,
          this.offscreenBody?.dispatchedActionCount ?? 1,
        );
        const isSearchEngine = this.isSearchEngineUrl(catalog.url);
        console.log(
          `[NavWorkflow] 4. DOM | url=${catalog.url} | links=${catalog.links?.length ?? 0} | forms=${catalog.forms?.length ?? 0} | listings=${catalog.listings?.length ?? 0}`,
        );
        console.log(
          `[NavWorkflow] 5. FEEDBACK | page-ready emitido (${isSearchEngine ? 'EN_BUSCADOR' : 'EN_PORTAL'})`,
        );
        console.log('[OffscreenNavigation] ✅ Página inspeccionada lista. Notificando a Assistant (navigation.page-ready):', catalog.url);
        this.updateDisposition({
          currentUrl: catalog.url,
          currentTitle: catalog.title ?? this.offscreenBody?.currentTitle,
          pageCatalog: catalog as unknown as Record<string, unknown>,
          awaitingPageFeedback: false,
          needsDomRefresh: false,
          expectedNavigationKind: undefined,
          expectedTargetHost: undefined,
          activeIntent: null,
          pendingPageReadyPayload: readyPayload,
          pageReadyEventId: (this.offscreenBody?.pageReadyEventId ?? 0) + 1,
        });
      } else if (!this.offscreenBody?.awaitingPageFeedback) {
        this.updateDisposition({
          currentUrl: catalog.url,
          currentTitle: catalog.title ?? this.offscreenBody?.currentTitle,
          pageCatalog: catalog as unknown as Record<string, unknown>,
        });
      }
    }
  }

  private handleLlmSessionCreated(_signal: Signal): void {
    const hasQueued = Boolean(this.offscreenBody?.queuedIntent && this.offscreenBody?.pendingInferPrompt);
    console.log('[OffscreenNavigation] ✅ Sesión técnica base de Navigation LLM creada y lista.', {
      hasQueued,
    });
    this.updateDisposition({
      llmSessionReady: true,
      queuedIntent: null,
      ...(hasQueued
        ? { llmInferRequestId: (this.offscreenBody?.llmInferRequestId ?? 0) + 1 }
        : {}),
    });
  }

  private handleLlmResponse(signal: Signal): void {
    const payload = this.extractPayload<LlmResponseResult>(signal.value);
    const activeIntent = this.offscreenBody?.activeIntent;
    if (activeIntent && payload?.text) {
      const rawActions = this.parseInferredActions(
        payload.text,
        Boolean(this.offscreenBody?.allowNewTab),
      );
      const actions = this.guardActionsAgainstPhase(rawActions, activeIntent);
      const needsDomRefreshPreview =
        !actions.some((a) => FULL_LOAD_ACTION_NAMES.has(a.name)) &&
        actions.some((a) => !PASSIVE_TAB_ACTION_NAMES.has(a.name));
      console.log(
        `[NavWorkflow] 2. PLAN | actions=${actions.map((a) => `${a.name}(${JSON.stringify(a.args)})`).join(', ') || '[]'} | needsDomRefresh=${needsDomRefreshPreview}`,
      );
      console.log(
        `[OffscreenNavigation] 🎯 Acciones decididas por Navigation LLM (${actions.length}): ${JSON.stringify(actions)}`,
      );

      if (actions.length > 0) {
        const requiresNavigationLoad = actions.some((a) => FULL_LOAD_ACTION_NAMES.has(a.name));
        const expectedTarget = this.resolveExpectedNavigationTarget(actions);
        const needsDomRefresh =
          !requiresNavigationLoad && actions.some((a) => !PASSIVE_TAB_ACTION_NAMES.has(a.name));
        this.updateDisposition({
          pendingActions: actions,
          actionDispatchId: (this.offscreenBody?.actionDispatchId ?? 0) + 1,
          awaitingPageFeedback: true,
          actionStartedUrl: this.offscreenBody?.currentUrl ?? '',
          requiresNavigationLoad,
          expectedNavigationKind: expectedTarget.kind,
          expectedTargetHost: expectedTarget.host,
          needsDomRefresh,
          dispatchedActionCount: actions.length,
        });
      } else {
        this.updateDisposition({
          activeIntent: null,
          awaitingPageFeedback: false,
          needsDomRefresh: false,
          expectedNavigationKind: undefined,
          expectedTargetHost: undefined,
          pendingActions: [],
        });
      }
    }
  }

  private handleLlmError(signal: Signal): void {
    const payload = this.extractPayload<LlmErrorDetail>(signal.value);
    console.warn('[OffscreenNavigation] ⚠️ Error en Navigation LLM:', payload?.message ?? payload);
    this.updateDisposition({
      activeIntent: null,
      queuedIntent: null,
      awaitingPageFeedback: false,
      needsDomRefresh: false,
    });
  }

  @onDispositionChanged<number>('llmCreateSessionId')
  private onLlmCreateSessionIdChanged(creationId?: number): void {
    if (creationId) {
      this.pulse(LlmSignalType.CREATE_SESSION, {
        systemInstruction: this.buildNavigationSystemInstruction(),
        language: 'es',
        temperature: DEFAULT_NAVIGATION_LLM_TEMPERATURE,
        topK: DEFAULT_NAVIGATION_LLM_TOP_K,
        isolatedBridge: true,
        resetBase: true,
      });
    }
  }

  @onDispositionChanged<number>('llmInferRequestId')
  private onLlmInferRequestIdChanged(requestId?: number): void {
    const prompt = this.offscreenBody?.pendingInferPrompt;
    if (requestId && prompt) {
      this.pulse(LlmSignalType.INFER, {
        prompt,
        intent: LlmIntent.TOOLING,
        responseConstraint: this.offscreenBody?.pendingInferConstraint,
        omitResponseConstraintInput: true,
        useFreshClone: true,
      });
    }
  }

  @onDispositionChanged<number>('cancelLlmEventId')
  private onCancelLlmEventIdChanged(cancelId?: number): void {
    if (cancelId) {
      this.pulse(LlmSignalType.CANCEL, { reason: 'navigation-abort' });
    }
  }

  @onDispositionChanged<number>('actionDispatchId')
  private onActionDispatchIdChanged(dispatchId?: number): void {
    const actions = this.offscreenBody?.pendingActions ?? [];
    if (dispatchId && actions.length > 0) {
      void this.dispatchActionSequence(dispatchId, actions);
    }
  }

  @onDispositionChanged<number>('pageReadyEventId')
  private onPageReadyEventIdChanged(eventId?: number): void {
    const payload = this.offscreenBody?.pendingPageReadyPayload;
    if (eventId && payload) {
      this.pulse(CommunicationSignalType.SET, {
        event: 'navigation.page-ready',
        value: payload,
      });
    }
  }

  @onDispositionChanged<number>('domRefreshCallId')
  private onDomRefreshCallIdChanged(refreshId?: number): void {
    const payload = this.offscreenBody?.pendingDomRefreshPayload;
    if (refreshId && payload) {
      this.pulse(CommunicationSignalType.SET, {
        event: 'assistant.call',
        value: payload,
      });
    }
  }

  private async dispatchActionSequence(
    dispatchId: number,
    actions: readonly NavigationDispatchedAction[],
  ): Promise<void> {
    for (let i = 0; i < actions.length; i++) {
      if (i > 0) {
        await new Promise((resolve) => setTimeout(resolve, NAVIGATION_ACTION_STAGGER_MS));
      }
      if (this.offscreenBody?.actionDispatchId !== dispatchId) {
        break;
      }
      const action = actions[i];
      console.log(`[OffscreenNavigation] 📡 Ejecutando acción #${i + 1}:`, action.name, action.args);
      this.pulse(CommunicationSignalType.SET, {
        event: 'assistant.call',
        value: {
          callId: action.callId,
          name: action.name,
          args: action.args,
          tool: action.name,
          arguments: action.args,
        },
      });
    }

    const hasNavLoad = actions.some((a) => FULL_LOAD_ACTION_NAMES.has(a.name));
    const onlyPassive = actions.every((a) => PASSIVE_TAB_ACTION_NAMES.has(a.name));
    const waitMs = onlyPassive
      ? 250
      : hasNavLoad
        ? NAVIGATION_PAGE_READY_TIMEOUT_MS
        : IN_PAGE_FEEDBACK_WAIT_MS;

    setTimeout(() => {
      this.handleFeedbackTimeout(dispatchId, actions.length);
    }, waitMs);
  }

  private handleFeedbackTimeout(dispatchId: number, actionCount: number): void {
    if (
      this.offscreenBody?.awaitingPageFeedback &&
      this.offscreenBody?.actionDispatchId === dispatchId
    ) {
      const url = this.offscreenBody?.currentUrl ?? '';
      if (this.offscreenBody?.needsDomRefresh && this.isHttpUrl(url)) {
        const nextRefreshId = (this.offscreenBody?.domRefreshCallId ?? 0) + 1;
        console.log('[OffscreenNavigation] 🔍 Re-inspeccionando DOM actualizado tras acción in-page:', url);
        this.updateDisposition({
          needsDomRefresh: false,
          domRefreshCallId: nextRefreshId,
          pendingDomRefreshPayload: {
            callId: `nav_inspect_${Date.now()}_${nextRefreshId}`,
            name: 'inspect_page',
            args: {},
            tool: 'inspect_page',
            arguments: {},
          },
        });
        setTimeout(() => {
          this.handleFeedbackTimeout(dispatchId, actionCount);
        }, 1500);
      } else if (this.isHttpUrl(url)) {
        const catalog = this.offscreenBody?.pageCatalog as PageActionCatalog | undefined;
        const fallbackPayload = this.buildPageReadyPayload(
          catalog?.url === url ? catalog : null,
          this.offscreenBody?.activeIntent,
          actionCount,
        );
        console.log('[OffscreenNavigation] ⏱️ Timeout de cortesía alcanzado. Emitiendo navigation.page-ready:', url);
        this.updateDisposition({
          awaitingPageFeedback: false,
          needsDomRefresh: false,
          expectedNavigationKind: undefined,
          expectedTargetHost: undefined,
          activeIntent: null,
          pendingPageReadyPayload: fallbackPayload,
          pageReadyEventId: (this.offscreenBody?.pageReadyEventId ?? 0) + 1,
        });
      } else {
        this.updateDisposition({
          awaitingPageFeedback: false,
          needsDomRefresh: false,
          expectedNavigationKind: undefined,
          expectedTargetHost: undefined,
          activeIntent: null,
        });
      }
    }
  }

  public override async handleNavigate(_signal: Signal<NavigationNavigatePayload>): Promise<void> {}
  public override async handleSearch(_signal: Signal<NavigationSearchPayload>): Promise<void> {}
  public override async handleBack(_signal: Signal<NavigationBackPayload>): Promise<void> {}
  public override async handleForward(_signal: Signal<NavigationForwardPayload>): Promise<void> {}
  public override async handleReload(_signal: Signal<NavigationReloadPayload>): Promise<void> {}
  public override async handleOpen(_signal: Signal<NavigationOpenPayload>): Promise<void> {}
  public override async handleClose(_signal: Signal<NavigationClosePayload>): Promise<void> {}
  public override async handleFocus(_signal: Signal<NavigationFocusPayload>): Promise<void> {}
  public override async handleGetSession(_signal: Signal<NavigationGetSessionPayload>): Promise<void> {}
  public override async handleGetHistory(_signal: Signal<NavigationGetHistoryPayload>): Promise<void> {}
  public override async handleClearHistory(_signal: Signal<NavigationClearHistoryPayload>): Promise<void> {}
}

export { OffscreenNavigationUca as NavigationUca };
export default OffscreenNavigationUca;
