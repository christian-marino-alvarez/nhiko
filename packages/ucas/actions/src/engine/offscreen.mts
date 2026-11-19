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
import { OffscreenSummarizer } from '@nhiko/capability-summarizer/engine/offscreen';
import {
  SignalType as SummarizerSignalType,
  DataType as SummarizerDataType,
  SummarizerType,
  SummarizerFormat,
  SummarizerLength,
} from '@nhiko/capability-summarizer/constants';
import type {
  SummarizerSummarizedResult,
  SummarizerError,
} from '@nhiko/capability-summarizer/types';
import {
  SignalType as DomSignalType,
  type DomChangedPayload,
  type DomSession,
} from '@nhiko/capability-dom/types';
import {
  formatPageCatalogForPrompt,
  type PageActionCatalog,
} from '@nhiko/capability-dom/schema';
import {
  DEFAULT_NAVIGATION_TOOLS,
  KNOWN_REAL_ESTATE_PORTAL_URLS,
} from '@nhiko/uca-navigation/constants';
import {
  isConversationalNonNavigationIntent,
  isExplicitNewTabRequest,
  inferNavigationStatusFromUrl,
} from '@nhiko/uca-navigation/schema';
import {
  SignalType as NavigationSignalType,
  type NavigationSession,
  type NavigationChangedPayload,
  type NavigationGetDomPayload,
} from '@nhiko/uca-navigation/types';
import { DEFAULT_PAGE_INTERACTION_TOOLS } from '@nhiko/uca-page-interaction/constants';
import { SignalType as PageInteractionSignalType } from '@nhiko/uca-page-interaction/types';
import { OffscreenUserDataUca } from '@nhiko/uca-user-data/engine/offscreen';
import { DEFAULT_USER_DATA_TOOLS } from '@nhiko/uca-user-data/constants';
import {
  SignalType as UserDataSignalType,
  DataType as UserDataDataType,
  type UserDataResult,
  type UserDataSnapshot,
} from '@nhiko/uca-user-data/types';
import { BaseActionsUca } from '../base.mts';
import {
  DEFAULT_ACTIONS_BODY,
  DEFAULT_ACTIONS_LLM_TEMPERATURE,
  DEFAULT_ACTIONS_LLM_TOP_K,
  ACTIONS_DISPATCH_STAGGER_MS,
  SUMMARIZE_PAGE_TOOL_DESCRIPTOR,
  ACTIONS_PRE_INSPECT_TIMEOUT_MS,
  ACTIONS_DEFERRED_WARMUP_MS,
  PAGE_INTERACTION_TOOL_NAMES,
  USER_DATA_TOOL_NAMES,
  FULL_LOAD_NAVIGATION_TOOLS,
  ACTIONS_LLM_SYSTEM_PREAMBLE,
  VISUAL_EXTRACTION_SYSTEM_PROMPT,
  VISUAL_EXTRACTION_USER_PROMPT,
} from '../constants.mts';
import {
  buildActionsJsonSchema,
  classifyActionIntentDomains,
  USER_EXPLICIT_SAVE_REGEX,
} from '../schema.mts';
import {
  SignalType,
  type ActionsBody,
  type ActionIntentPayload,
  type DispatchedAction,
  type ActionExecutionResult,
} from '../types.mts';

export class OffscreenActionsUca extends BaseActionsUca {
  public static override readonly __ID__: string = 'offscreen-actions';
  public static readonly AIM =
    'Planificar y ejecutar en Offscreen las intenciones de Assistant sobre navigation, pageInteraction y userData mediante clones efímeros del LLM técnico';

  public static override disposition = {
    ...BaseActionsUca.disposition,
    aim: {
      ...BaseActionsUca.disposition.aim,
      description: OffscreenActionsUca.AIM,
      body: DEFAULT_ACTIONS_BODY,
    },
    reactTo: [
      ...((BaseActionsUca.disposition.reactTo as string[]) ?? []),
      CommunicationSignalType.CHANGED,
      LlmSignalType.SESSION_CREATED,
      LlmSignalType.RESPONSE,
      LlmSignalType.ERROR,
      SummarizerSignalType.SUMMARIZED,
      SummarizerSignalType.ERROR,
      UserDataSignalType.RESULT,
      UserDataSignalType.SNAPSHOT,
    ],
    inputs: [
      ...((BaseActionsUca.disposition.inputs as any[]) ?? []),
      {
        signal: CommunicationSignalType.CHANGED,
        type: CommunicationDataType.CHANGED_PAYLOAD,
        description: 'Escuchar intenciones, aborts, sesión de navegación y catálogos DOM desde Session Storage',
        handler: OffscreenActionsUca.prototype.handleCommunicationChanged,
      },
      {
        signal: LlmSignalType.SESSION_CREATED,
        type: LlmDataType.SESSION_CREATED_RESULT,
        description: 'Confirmar creación de sesión base técnica de Actions LLM',
        handler: OffscreenActionsUca.prototype.handleLlmSessionCreated,
      },
      {
        signal: LlmSignalType.RESPONSE,
        type: LlmDataType.RESPONSE_RESULT,
        description: 'Recibir JSON de herramientas inferido por el clon efímero de Actions LLM',
        handler: OffscreenActionsUca.prototype.handleLlmResponse,
      },
      {
        signal: LlmSignalType.ERROR,
        type: LlmDataType.ERROR_RESULT,
        description: 'Recuperar ante fallos puntuales de Actions LLM',
        handler: OffscreenActionsUca.prototype.handleLlmError,
      },
      {
        signal: SummarizerSignalType.SUMMARIZED,
        type: SummarizerDataType.SUMMARIZED_RESULT,
        description: 'Recibir contexto DOM resumido por Summarizer API para emitir dom.changed',
        handler: OffscreenActionsUca.prototype.handleSummarizerSummarized,
      },
      {
        signal: SummarizerSignalType.ERROR,
        type: SummarizerDataType.ERROR_RESULT,
        description: 'Aplicar fallback determinista si Summarizer API falla en dom.changed',
        handler: OffscreenActionsUca.prototype.handleSummarizerError,
      },
      {
        signal: UserDataSignalType.RESULT,
        type: UserDataDataType.RESULT_PAYLOAD,
        description: 'Recibir resultado de operación o consulta RAG desde OffscreenUserDataUca',
        handler: OffscreenActionsUca.prototype.handleUserDataResult,
      },
      {
        signal: UserDataSignalType.SNAPSHOT,
        type: UserDataDataType.SNAPSHOT_PAYLOAD,
        description: 'Sincronizar resumen ligero de requisitos activos del usuario',
        handler: OffscreenActionsUca.prototype.handleUserDataSnapshot,
      },
    ],
    outputs: [
      ...((BaseActionsUca.disposition.outputs as any[]) ?? []),
      {
        signal: LlmSignalType.CREATE_SESSION,
        type: LlmDataType.CREATE_SESSION_PAYLOAD,
        description: 'Crear sesión base técnica aislada para Actions LLM',
      },
      {
        signal: LlmSignalType.INFER,
        type: LlmDataType.INFER_PAYLOAD,
        description: 'Ejecutar inferencia puntual efímera (useFreshClone: true)',
      },
      {
        signal: LlmSignalType.CANCEL,
        type: LlmDataType.CANCEL_PAYLOAD,
        description: 'Cancelar inferencia técnica en curso ante barge-in',
      },
      {
        signal: SummarizerSignalType.SUMMARIZE,
        type: SummarizerDataType.SUMMARIZE_PAYLOAD,
        description: 'Resumir contenido extenso de portales inmobiliarios',
      },
      {
        signal: UserDataSignalType.CALL,
        type: UserDataDataType.CALL_PAYLOAD,
        description: 'Invocar herramienta estructurada sobre OffscreenUserDataUca',
      },
      {
        signal: UserDataSignalType.INGEST_LISTINGS,
        type: UserDataDataType.INGEST_LISTINGS_PAYLOAD,
        description: 'Ingerir anuncios visibles de portales en userData con 0ms de GPU',
      },
      {
        signal: CommunicationSignalType.SET,
        type: CommunicationDataType.SET_PAYLOAD,
        description: 'Publicar actions.call, actions.result y dom.changed en Session Storage',
      },
    ],
  };

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Communication, { source: `${this.id}:${Communication.__ID__}` }),
      this.addToCatalog(OffscreenLlmUca, { source: `${this.id}:${OffscreenLlmUca.__ID__}` }),
      this.addToCatalog(OffscreenSummarizer, { source: `${this.id}:${OffscreenSummarizer.__ID__}` }),
      this.addToCatalog(OffscreenUserDataUca, { source: `${this.id}:${OffscreenUserDataUca.__ID__}` }),
    ];
  }

  public constructor(id: string = OffscreenActionsUca.__ID__) {
    super(id);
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

  private resolveToolDomain(toolName: string): 'navigation' | 'page_interaction' | 'user_data' {
    let domain: 'navigation' | 'page_interaction' | 'user_data' = 'navigation';
    if (USER_DATA_TOOL_NAMES.includes(toolName)) {
      domain = 'user_data';
    } else if (PAGE_INTERACTION_TOOL_NAMES.includes(toolName)) {
      domain = 'page_interaction';
    }
    return domain;
  }

  private buildActionsSystemInstruction(): string {
    const navTools = DEFAULT_NAVIGATION_TOOLS.es ?? [];
    const domTools = DEFAULT_PAGE_INTERACTION_TOOLS.es ?? [];
    const userTools = DEFAULT_USER_DATA_TOOLS.es ?? [];
    const formatBlock = (label: string, list: readonly { name: string; description: string; parameters: Record<string, string> }[]): string =>
      `[${label}]:\n` +
      list.map((t) => `- ${t.name}: ${t.description} | args=${JSON.stringify(t.parameters)}`).join('\n');

    return [
      ACTIONS_LLM_SYSTEM_PREAMBLE,
      formatBlock('navigation', navTools),
      formatBlock('pageInteraction', domTools),
      formatBlock('userData', userTools),
    ].join('\n\n');
  }

  private resolvePhaseDescription(currentUrl?: string): string {
    let statusDesc: string;
    if (!this.isHttpUrl(currentUrl)) {
      statusDesc = 'idle (usa navigate, search u open_tab para abrir 1 o N pestañas web si aplica navegación)';
    } else if (this.isSearchEngineUrl(currentUrl)) {
      statusDesc =
        'onsearch (usa click_element en un resultado visible, open_tab para abrir 1 o varias opciones en pestañas de comparación, focus para cambiar de pestaña, o search solo si cambia la consulta)';
    } else {
      statusDesc =
        'onpage (usa pageInteraction sobre controles reales del DOM, open_tab para comparar en nueva pestaña, focus para volver a otra pestaña abierta o back)';
    }
    return statusDesc;
  }

  private buildActionsInferConstraint(
    intent: ActionIntentPayload,
    allowNewTab: boolean,
    effectiveUrlOverride?: string,
    hasCatalogOverride?: boolean,
  ): Record<string, unknown> {
    const domains = classifyActionIntentDomains(intent);
    const userPurposeOnly = intent.purpose ?? '';
    const wantsExplicitSave = USER_EXPLICIT_SAVE_REGEX.test(userPurposeOnly);
    const resolvedUrl =
      effectiveUrlOverride !== undefined ? effectiveUrlOverride : this.body?.currentUrl;
    const hasWebPage = this.isHttpUrl(resolvedUrl);
    const hasCatalog =
      hasCatalogOverride !== undefined
        ? hasCatalogOverride
        : Boolean((this.body?.pageCatalog as PageActionCatalog | undefined)?.url);

    const rawNavTools = DEFAULT_NAVIGATION_TOOLS.es ?? [];
    const rawDomTools = DEFAULT_PAGE_INTERACTION_TOOLS.es ?? [];
    const rawUserTools = DEFAULT_USER_DATA_TOOLS.es ?? [];
    const safeUserTools = wantsExplicitSave
      ? rawUserTools
      : rawUserTools.filter(
          (t) =>
            t.name !== 'save_property' &&
            t.name !== 'save_appointment' &&
            t.name !== 'save_favorite_page',
        );

    let selectedTools: Array<{ name: string; inputSchema: Record<string, unknown> }> = [];
    let maxItems = allowNewTab ? 3 : 2;

    if (intent.workflowState === 'analize') {
      const domAnalyzeTools =
        hasWebPage && hasCatalog
          ? [
              ...rawDomTools.filter((t) => t.name === 'inspect_page'),
              SUMMARIZE_PAGE_TOOL_DESCRIPTOR,
            ]
          : [];
      selectedTools = [...safeUserTools, ...domAnalyzeTools];
      maxItems = 2;
    } else if (intent.workflowState === 'navigate') {
      const portalTools =
        hasWebPage && hasCatalog
          ? rawDomTools.filter((t) => t.name === 'click_element' || t.name === 'filter_page')
          : [];
      const criteriaHint = /\b(compr|alquil|piso|vivienda|obra nueva|euro|precio|habitac|dorm|zona)\b/i.test(
        `${intent.purpose ?? ''} ${(intent.context ?? '').split('| Oferta previa')[0] ?? ''}`,
      );
      const reqTools =
        domains.includeUserData || criteriaHint
          ? rawUserTools.filter((t) => t.name === 'save_requirements')
          : [];
      selectedTools = [...rawNavTools, ...portalTools, ...reqTools];
      maxItems = allowNewTab ? 3 : 2;
    } else if (intent.workflowState === 'interaction') {
      const domInteractionTools =
        hasWebPage && hasCatalog
          ? [...rawDomTools, SUMMARIZE_PAGE_TOOL_DESCRIPTOR]
          : [];
      const tabTools = rawNavTools.filter(
        (t) =>
          t.name === 'open_tab' ||
          t.name === 'focus' ||
          t.name === 'back' ||
          t.name === 'close_tab',
      );
      const saveTools = wantsExplicitSave
        ? rawUserTools.filter(
            (t) =>
              t.name === 'save_property' ||
              t.name === 'save_appointment' ||
              t.name === 'save_favorite_page',
          )
        : [];
      selectedTools = [...domInteractionTools, ...tabTools, ...saveTools];
      maxItems = allowNewTab ? 3 : 2;
    } else {
      const navTools = domains.includeNavigation ? rawNavTools : [];
      const domTools =
        domains.includePageInteraction && hasWebPage && hasCatalog
          ? [...rawDomTools, SUMMARIZE_PAGE_TOOL_DESCRIPTOR]
          : [];
      const userTools = domains.includeUserData ? safeUserTools : [];
      selectedTools = [...userTools, ...navTools, ...domTools];
      maxItems = allowNewTab
        ? 3
        : domains.isPureUserDataOrReport
          ? 2
          : !hasWebPage && !domains.includeUserData
            ? 1
            : 2;
    }

    const fallbackTools =
      selectedTools.length > 0 ? selectedTools : [...safeUserTools, ...rawNavTools];

    return buildActionsJsonSchema(fallbackTools, { maxItems });
  }

  private buildActionsInferPrompt(
    intent: ActionIntentPayload,
    effectiveUrlOverride?: string,
  ): string {
    const rawUrl =
      effectiveUrlOverride !== undefined ? effectiveUrlOverride : this.body?.currentUrl;
    const currentUrl = rawUrl || 'ninguna (sin página web abierta)';
    const currentTitle = rawUrl ? (this.body?.currentTitle || '') : '';
    const workingTab = rawUrl
      ? (this.body?.workingTabId ?? this.body?.activeTabId)
      : undefined;
    const phaseDesc = this.resolvePhaseDescription(rawUrl);
    const catalog = rawUrl
      ? (this.body?.pageCatalog as PageActionCatalog | undefined)
      : undefined;
    const navSession = this.body?.navigationSession as NavigationSession | null | undefined;
    const openTabs = Array.isArray(navSession?.openTabs) ? navSession.openTabs : [];
    const domSession = this.body?.domSession as DomSession | null | undefined;
    const reqSummary = this.body?.userRequirementsSummary || 'Sin requisitos guardados aún';

    const lines: string[] = [
      `INTENCIÓN RECIBIDA DE ASSISTANT:`,
      ...(intent.workflowState ? [`- Estado del workflow (Assistant): ${intent.workflowState}`] : []),
      ...(intent.domain ? [`- Dominio sugerido: ${intent.domain}`] : []),
      `- Propósito: ${intent.purpose}`,
      ...(intent.assistantOffer ? [`- Oferta previa de Assistant: ${intent.assistantOffer}`] : []),
      `- Contexto: ${intent.context}`,
      ``,
      `PERFIL / REQUISITOS ACTIVOS DEL USUARIO (userData):`,
      `- ${reqSummary}`,
      ``,
      `SESIÓN DE NAVEGACIÓN (RAG):`,
      `- Estado: ${navSession?.status ?? (rawUrl ? (this.isSearchEngineUrl(rawUrl) ? 'onsearch' : 'onpage') : 'idle')} (${phaseDesc}) | Fase de escaneo: ${this.body?.scanPhase ?? 'orient'}`,
      `- Pestaña de trabajo: ${typeof workingTab === 'number' ? workingTab : 'se creará si navegas'}${typeof navSession?.windowId === 'number' ? ` | Ventana: ${navSession.windowId}` : ''}`,
      `- URL activa: ${currentUrl}`,
      ...(currentTitle ? [`- Título activo: ${currentTitle}`] : []),
      ...(openTabs.length > 0
        ? [
            `- Pestañas web abiertas (${openTabs.length}): ${openTabs
              .slice(0, 8)
              .map(
                (t) =>
                  `[tabId=${t.tabId}]${t.active ? ' [ACTIVA]' : ''} "${t.title || t.url}" (${t.url})`,
              )
              .join(' | ')}`,
          ]
        : []),
      ...(navSession?.domSessionId ? [`- domSessionId: ${navSession.domSessionId}`] : []),
      ...(navSession?.history && navSession.history.length > 0
        ? [
            `- Historial reciente: ${navSession.history
              .slice(0, 5)
              .map((h) => `"${h.title || h.url}" (${h.url})`)
              .join(' -> ')}`,
          ]
        : []),
    ];

    if (domSession && rawUrl && domSession.url === rawUrl) {
      const menuTxt = (domSession.menu ?? [])
        .slice(0, 8)
        .map((m) => `"${m.text}"`)
        .join(', ');
      const historyTxt = (domSession.historyActions ?? [])
        .slice(-5)
        .map((a) => `${a.tool}(${JSON.stringify(a.args ?? {})})=${a.success ? 'ok' : 'fail'}`)
        .join(' | ');
      lines.push(
        ``,
        `SESIÓN DOM ACTIVA (RAG id=${domSession.id}):`,
        ...(menuTxt ? [`- Menú de navegación: ${menuTxt}`] : []),
        ...(historyTxt ? [`- Acciones ya ejecutadas en esta página (NO repetir): ${historyTxt}`] : []),
      );
    }

    if (catalog?.url && this.isHttpUrl(catalog.url)) {
      lines.push('', formatPageCatalogForPrompt(catalog));
    }

    lines.push('', 'Devuelve únicamente el objeto JSON {"actions": [...]} más adecuado.');
    return lines.join('\n');
  }

  private normalizeMatchText(value?: string): string {
    return (value ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  private isSearchResultLink(href?: string, text?: string): boolean {
    const h = this.extractHost(href);
    const t = (text ?? '').trim();
    return (
      Boolean(h) &&
      !h.includes('google.') &&
      !h.includes('bing.') &&
      !h.includes('duckduckgo.') &&
      t.length >= 6
    );
  }

  private collectCatalogTargets(catalog?: PageActionCatalog): Array<{ text: string; href: string }> {
    const seen = new Set<string>();
    const targets: Array<{ text: string; href: string }> = [];
    const currentUrl = catalog?.url ?? this.body?.currentUrl ?? '';
    const isSerp = this.isSearchEngineUrl(currentUrl);
    const pushTarget = (text?: string, href?: string) => {
      const cleanHref = (href ?? '').trim();
      const cleanText = (text ?? '').trim();
      const validLink = isSerp
        ? this.isSearchResultLink(cleanHref, cleanText)
        : this.isHttpUrl(cleanHref) && cleanText.length >= 3;
      if (validLink && !seen.has(cleanHref)) {
        seen.add(cleanHref);
        targets.push({ text: cleanText, href: cleanHref });
      }
    };
    for (const l of catalog?.links ?? []) {
      pushTarget(l.text, l.href);
    }
    for (const item of catalog?.listings ?? []) {
      pushTarget(item.title, item.url);
    }
    return targets;
  }

  private findMatchedCatalogTarget(
    phrase: string,
    targets: Array<{ text: string; href: string }>,
  ): { text: string; href: string } | undefined {
    const normPhrase = this.normalizeMatchText(phrase);
    let matched: { text: string; href: string } | undefined;
    if (normPhrase && targets.length > 0) {
      matched = targets.find((t) => {
        const host = this.extractHost(t.href).replace(/^www\./, '');
        const brand = host.split('.')[0] ?? '';
        const textNorm = this.normalizeMatchText(t.text);
        return (
          (brand.length >= 3 && normPhrase.includes(brand)) ||
          textNorm.includes(normPhrase) ||
          (normPhrase.length >= 4 && textNorm.length >= 4 && normPhrase.includes(textNorm))
        );
      });
      if (!matched) {
        const phraseWords = normPhrase
          .split(/[^a-z0-9]+/)
          .filter((w) => w.length >= 4 && !/^(otra|pestana|abrir|abre|entra|entrar|primera|segunda|portal|pisos|obra|nueva|vivienda|viviendas)$/.test(w));
        if (phraseWords.length > 0) {
          matched = targets.find((t) => {
            const targetHaystack = `${this.normalizeMatchText(t.text)} ${this.extractHost(t.href)}`;
            return phraseWords.some((w) => targetHaystack.includes(w));
          });
        }
      }
    }
    return matched;
  }

  private resolveChoiceTargetsFromIntent(
    intent: ActionIntentPayload,
    targets: Array<{ text: string; href: string }>,
    allowSearchFallback: boolean,
  ): Array<{ text: string; href: string }> {
    const resolved: Array<{ text: string; href: string }> = [];
    if (targets.length > 0) {
      const purposeNorm = this.normalizeMatchText(intent.purpose);
      const offerNorm = this.normalizeMatchText(intent.assistantOffer);
      const wantsMultiple = /\b(ambas|ambos|las\s+dos|los\s+dos|esas\s+dos|esos\s+dos|las\s+tres|varias|todas)\b/i.test(
        purposeNorm,
      );

      if (wantsMultiple) {
        const offerMatches = targets.filter((t) => {
          const brand = this.extractHost(t.href).replace(/^www\./, '').split('.')[0] ?? '';
          const tNorm = this.normalizeMatchText(t.text);
          return (
            Boolean(offerNorm) &&
            ((brand.length >= 3 && offerNorm.includes(brand)) ||
              (tNorm.length >= 5 && offerNorm.includes(tNorm.slice(0, 18))))
          );
        });
        resolved.push(...(offerMatches.length >= 2 ? offerMatches : targets).slice(0, 2));
      } else {
        const directMatch = this.findMatchedCatalogTarget(purposeNorm, targets);
        if (directMatch) {
          resolved.push(directMatch);
        } else {
          const ordinalIdx = /\b(tercera?|tercero|numero\s+3|la\s+3|el\s+3)\b/i.test(purposeNorm)
            ? 2
            : /\b(segunda?|segundo|numero\s+2|la\s+2|el\s+2)\b/i.test(purposeNorm)
              ? 1
              : /\b(primera?|primero|numero\s+1|la\s+1|el\s+1)\b/i.test(purposeNorm)
                ? 0
                : -1;
          if (ordinalIdx >= 0 && targets[ordinalIdx]) {
            resolved.push(targets[ordinalIdx]);
          } else {
            const isShortConfirmation =
              /^(?:si|asi|vale|venga|dale|esa|ese|esta|este|abre|abrel[ao]s?|entra(?:mos)?|vamos|ok|claro|por\s+supuesto|adelante|quiero|perfecto)(?:\s+(?:en\s+otra\s+pestana|por\s+favor|venga|ahora|si))*$/i.test(
                purposeNorm,
              ) ||
              /\b(?:abrel[ao]|entramos|entra\s+ahi|en\s+otra\s+pestana)\b/i.test(purposeNorm);
            if (isShortConfirmation) {
              const offerMatch = offerNorm ? this.findMatchedCatalogTarget(offerNorm, targets) : undefined;
              if (offerMatch) {
                resolved.push(offerMatch);
              } else if (allowSearchFallback) {
                resolved.push(targets[0]);
              }
            }
          }
        }
      }
    }
    return resolved;
  }

  private parseInferredActions(
    rawText: string,
    allowNewTab: boolean,
  ): DispatchedAction[] {
    let parsedActions: DispatchedAction[] = [];
    try {
      const cleaned = rawText
        .trim()
        .replace(/^```json\s*/i, '')
        .replace(/```$/i, '')
        .trim();
      const parsed = JSON.parse(cleaned) as { actions?: Array<{ name?: unknown; args?: unknown }> };
      const list = Array.isArray(parsed?.actions) ? parsed.actions.slice(0, 3) : [];
      const seenUrls = new Set<string>();
      let fullLoadCount = 0;
      let openTabCount = 0;
      let clickCount = 0;

      parsedActions = list
        .map((item, idx): DispatchedAction | null => {
          let mapped: DispatchedAction | null = null;
          let name = typeof item?.name === 'string' ? item.name.trim() : '';
          if (name) {
            const rawArgs =
              item?.args && typeof item.args === 'object' && !Array.isArray(item.args)
                ? { ...(item.args as Record<string, unknown>) }
                : {};

            if (name === 'click_element') {
              clickCount += 1;
              if (
                typeof rawArgs.selector === 'string' &&
                rawArgs.selector.trim().startsWith('#')
              ) {
                delete rawArgs.selector;
              }
            }

            let skip = name === 'click_element' && clickCount > 1;
            const domain = this.resolveToolDomain(name);

            if (!skip && domain === 'navigation') {
              const isTabOpenTool = name === 'open_tab' || name === 'new_tab' || name === 'open';
              if (isTabOpenTool && !allowNewTab) {
                if (typeof rawArgs.url === 'string' && rawArgs.url.trim() && fullLoadCount === 0) {
                  name = 'navigate';
                } else {
                  skip = true;
                }
              }
              if (!allowNewTab && 'newTab' in rawArgs) {
                rawArgs.newTab = false;
              }
              if (name === 'open_tab') {
                openTabCount += 1;
                if (typeof rawArgs.active !== 'boolean') {
                  rawArgs.active = openTabCount === 1;
                }
              }
              if (!allowNewTab && FULL_LOAD_NAVIGATION_TOOLS.includes(name)) {
                fullLoadCount += 1;
                if (fullLoadCount > 1) {
                  skip = true;
                }
              }
              if ((name === 'open_tab' || name === 'navigate') && typeof rawArgs.url === 'string') {
                const normUrl = rawArgs.url.trim().replace(/\/+$/, '').toLowerCase();
                if (normUrl && seenUrls.has(normUrl)) {
                  skip = true;
                } else if (normUrl) {
                  seenUrls.add(normUrl);
                }
              }
            }

            if (!skip) {
              mapped = {
                callId: `act_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
                domain: this.resolveToolDomain(name),
                name,
                args: rawArgs,
              };
            }
          }
          return mapped;
        })
        .filter((item): item is DispatchedAction => item !== null);
    } catch (err) {
      console.warn('[OffscreenActions] ⚠️ No se pudo parsear JSON de Actions LLM:', err);
    }
    return parsedActions;
  }

  private guardActionsAgainstPhase(
    actions: DispatchedAction[],
    intent: ActionIntentPayload,
  ): DispatchedAction[] {
    const userPurpose = intent.purpose ?? '';
    const allowExplicitSave = USER_EXPLICIT_SAVE_REGEX.test(userPurpose);
    const userDataActions = actions.filter(
      (a) =>
        a.domain === 'user_data' &&
        (allowExplicitSave ||
          (a.name !== 'save_property' &&
            a.name !== 'save_favorite_page' &&
            a.name !== 'save_appointment')),
    );
    let webActions = actions.filter((a) => a.domain !== 'user_data');
    const currentUrl = this.body?.currentUrl ?? '';
    const allowNewTab = Boolean(this.body?.allowNewTab) || isExplicitNewTabRequest(intent);
    const joinedIntent = `${userPurpose} ${intent.context ?? ''}`;
    const isInSearchEngine = this.isSearchEngineUrl(currentUrl);
    const isInPortal = this.isHttpUrl(currentUrl) && !isInSearchEngine;
    const catalog = this.body?.pageCatalog as PageActionCatalog | undefined;
    const targets = this.collectCatalogTargets(catalog);
    const navSession = this.body?.navigationSession as NavigationSession | null | undefined;
    const openTabs = Array.isArray(navSession?.openTabs) ? navSession.openTabs : [];

    // Guard 2: Reutilización inteligente de pestañas abiertas mediante `focus`
    const wantsTabSwitch =
      /\b(pesta[ñn]a|tab|vuelve\s+a|volver\s+a|cambia(?:r)?\s+a|pasa(?:r)?\s+a|mu[eé]strame\s+la\s+de|regresa(?:r)?\s+a)\b/i.test(
        userPurpose,
      ) && !allowNewTab;
    let handledByTabFocus = false;
    if (wantsTabSwitch && openTabs.length > 0) {
      const purposeNorm = this.normalizeMatchText(userPurpose);
      const currentTabId = this.body?.workingTabId ?? this.body?.activeTabId;
      const tokens = purposeNorm
        .split(/[^a-z0-9]+/)
        .filter(
          (w) =>
            w.length >= 4 &&
            !/^(vuelve|volver|cambia|cambiar|pasa|pasar|regresa|regresar|pestana|pestanas|tab|tabs|mostrar|muestrame|pagina|portal|ahora|otra|abrir|abre)$/.test(
              w,
            ),
        );
      const candidateTabs = openTabs.filter((t) => {
        const haystack = `${this.normalizeMatchText(t.title)} ${this.normalizeMatchText(t.url)}`;
        return tokens.some((tok) => haystack.includes(tok));
      });
      const matchedTab =
        candidateTabs.find((t) => t.tabId !== currentTabId) ?? candidateTabs[0];
      if (
        matchedTab &&
        (webActions.length === 0 ||
          webActions.some((a) => a.name === 'navigate' || a.name === 'search' || a.name === 'open_tab'))
      ) {
        webActions = [
          {
            callId: webActions[0]?.callId ?? `act_${Date.now()}_focus`,
            domain: 'navigation',
            name: 'focus',
            args: { tabId: matchedTab.tabId },
          },
        ];
        handledByTabFocus = true;
      }
    }

    // Guard 4: Enriquecimiento de `open_tab` cuando falta una URL completa
    if (!handledByTabFocus && webActions.some((a) => a.name === 'open_tab')) {
      webActions = webActions
        .map((action) => {
          let nextAction: DispatchedAction | null = action;
          if (action.name === 'open_tab') {
            const rawUrl = String(action.args?.url ?? '').trim();
            if (!this.isHttpUrl(rawUrl)) {
              const portalUrl = KNOWN_REAL_ESTATE_PORTAL_URLS[rawUrl.toLowerCase()];
              const catalogMatch = portalUrl ? undefined : this.findMatchedCatalogTarget(rawUrl, targets);
              const resolvedUrl = portalUrl ?? catalogMatch?.href;
              if (resolvedUrl) {
                nextAction = {
                  ...action,
                  args: { ...action.args, url: resolvedUrl },
                };
              } else if (!rawUrl.includes('.')) {
                nextAction = null;
              }
            }
          }
          return nextAction;
        })
        .filter((a): a is DispatchedAction => a !== null);
    }

    if (!handledByTabFocus && isInPortal) {
      const hasInteractiveCatalog = Boolean(
        catalog &&
          ((catalog.clickable?.length ?? 0) > 0 ||
            (catalog.links?.length ?? 0) > 0 ||
            (catalog.actions?.length ?? 0) > 0 ||
            (catalog.listings?.length ?? 0) > 0),
      );
      const wantsBack = /\b(volver|vuelve|atrás|anterior|regresar)\b/i.test(joinedIntent);
      const hasExplicitUrlOrDomain = /(?:https?:\/\/|\.(?:es|com|org|net)\b)/i.test(intent.context ?? '');
      if (wantsBack && !hasExplicitUrlOrDomain) {
        webActions = webActions.map((action) =>
          action.name === 'navigate'
            ? { ...action, domain: 'navigation', name: 'back', args: {} }
            : action,
        );
      }

      const currentHost = this.extractHost(currentUrl).replace(/^www\./, '');
      const currentBrand = currentHost.split('.')[0] ?? '';
      const wantsSearchEngine = /\b(google|buscador)\b/i.test(userPurpose);

      webActions = webActions.map((action) => {
        if (action.name === 'search' && hasInteractiveCatalog && !wantsSearchEngine) {
          const portalArg = String(action.args?.portal ?? '').trim().toLowerCase().replace(/^www\./, '');
          const isSamePortalOrEmpty =
            !portalArg ||
            (currentBrand.length >= 3 && (portalArg.includes(currentBrand) || currentHost.includes(portalArg)));
          if (isSamePortalOrEmpty) {
            const clickableMatch = catalog?.clickable?.find((c) => {
              const t = (c ?? '').trim().toLowerCase();
              return (
                t.length >= 3 &&
                !/^(denegar|permitir|consentimiento|detalles|acerca|cookie|es|en)$/i.test(t) &&
                /\b(ver viviendas|viviendas|promociones|buscar|pisos|ofertas|casas|hogares)\b/i.test(t)
              );
            });
            const linkMatch = catalog?.links?.find((l) => {
              const t = (l.text ?? '').trim();
              const lower = t.toLowerCase();
              return (
                t.length >= 5 &&
                !/^(cookie|es|en|corporate|noticias|contactar|aviso|privacidad)/i.test(lower) &&
                (/\b(homes|promocion|vivienda|piso|obra nueva)\b/i.test(lower) ||
                  (l.href && this.extractHost(l.href).includes(currentBrand)))
              );
            });
            if (clickableMatch?.trim()) {
              return {
                callId: action.callId,
                domain: 'page_interaction',
                name: 'click_element',
                args: {
                  text: clickableMatch.trim(),
                },
              };
            }
            if (linkMatch?.text) {
              return {
                callId: action.callId,
                domain: 'page_interaction',
                name: 'click_element',
                args: {
                  text: linkMatch.text.trim(),
                  ...(linkMatch.href ? { selector: linkMatch.href } : {}),
                },
              };
            }
            return {
              callId: action.callId,
              domain: 'page_interaction',
              name: 'scroll_page',
              args: { direction: 'down' },
            };
          }
        }
        return action;
      });

      webActions = webActions
        .filter((action) => {
          let allowed = true;
          if (action.name === 'click_element') {
            const targetTxt = String(action.args?.text ?? '').trim().toLowerCase();
            const isCommercialHeader =
              targetTxt === 'propietarios' ||
              targetTxt === 'hipotecas' ||
              targetTxt === 'buscas casa' ||
              targetTxt === 'pon tu anuncio';
            if (
              !hasInteractiveCatalog ||
              !targetTxt ||
              (isCommercialHeader && !joinedIntent.toLowerCase().includes(targetTxt))
            ) {
              allowed = false;
            }
          }
          return allowed;
        })
        .map((action) => {
          let nextAction = action;
          if (action.name === 'click_element' && !action.args?.selector && targets.length > 0) {
            const matched = this.findMatchedCatalogTarget(String(action.args?.text ?? ''), targets);
            if (matched?.href) {
              nextAction = {
                ...action,
                args: { ...action.args, selector: matched.href },
              };
            }
          }
          return nextAction;
        });

      // Guard 3 & 5 en portal: resolver apertura en otra pestaña o petición de bajar / calidades / más detalles
      if (webActions.length === 0) {
        const chosenPortalTargets = this.resolveChoiceTargetsFromIntent(intent, targets, false);
        if (allowNewTab && chosenPortalTargets.length > 0) {
          webActions = chosenPortalTargets.slice(0, 2).map((target, idx) => ({
            callId: `act_${Date.now()}_portal_open_${idx}`,
            domain: 'navigation',
            name: 'open_tab',
            args: { url: target.href, active: idx === 0 },
          }));
        } else if (
          /\b(baja|bajar|abajo|scroll|m[aá]s\s+(?:abajo|ofertas|pisos|info|detalles|informaci[oó]n|promociones|viviendas)|sigue\s+bajando|calidades|caracter[ií]sticas)\b/i.test(
            userPurpose,
          ) &&
          hasInteractiveCatalog
        ) {
          webActions = [
            {
              callId: `act_${Date.now()}_scroll`,
              domain: 'page_interaction',
              name: 'scroll_page',
              args: { direction: 'down' },
            },
          ];
        }
      }
    } else if (!handledByTabFocus && isInSearchEngine && targets.length > 0) {
      const chosenTargets = this.resolveChoiceTargetsFromIntent(intent, targets, true);
      const hasExplicitNewQuerySearch =
        webActions.some((a) => a.name === 'search') &&
        /\b(busca(?:r)?\s+(?:en\s+google|otros?|ahora|otra\s+cosa)|cambia\s+la\s+b[uú]squeda)\b/i.test(
          userPurpose,
        );
      const shouldResolveChoice =
        chosenTargets.length > 0 &&
        !hasExplicitNewQuerySearch &&
        (webActions.length === 0 ||
          webActions.some(
            (a) => a.name === 'search' || a.name === 'navigate' || a.name === 'filter_page',
          ));

      if (shouldResolveChoice) {
        if (allowNewTab || chosenTargets.length > 1) {
          webActions = chosenTargets.slice(0, 2).map((target, idx) => ({
            callId: `act_${Date.now()}_open_${idx}`,
            domain: 'navigation',
            name: 'open_tab',
            args: {
              url: target.href,
              active: idx === 0,
            },
          }));
        } else {
          webActions = [
            {
              callId: webActions[0]?.callId ?? `act_${Date.now()}_click`,
              domain: 'page_interaction',
              name: 'click_element',
              args: {
                text: chosenTargets[0].text,
                selector: chosenTargets[0].href,
              },
            },
          ];
        }
      } else {
        webActions = webActions.map((action) => {
          let nextAction = action;
          if (action.name === 'click_element') {
            const rawTextArg = typeof action.args?.text === 'string' ? action.args.text : '';
            const matchedLink =
              (rawTextArg ? this.findMatchedCatalogTarget(rawTextArg, targets) : undefined) ??
              chosenTargets[0] ??
              targets[0];
            if (matchedLink?.href) {
              nextAction = {
                ...action,
                args: {
                  ...action.args,
                  text: matchedLink.text || rawTextArg,
                  selector: matchedLink.href,
                },
              };
            }
          }
          return nextAction;
        });
      }
    }

    return [...userDataActions, ...webActions];
  }

  private dedupeListingLines(
    listings: PageActionCatalog['listings'],
    maxCount: number,
  ): string[] {
    const seen = new Set<string>();
    const result: string[] = [];
    for (const l of listings ?? []) {
      const key = `${l.title ?? ''}|${l.price ?? ''}|${l.details ?? ''}`.trim().toLowerCase();
      if (key && !seen.has(key)) {
        seen.add(key);
        result.push(
          `${result.length + 1}. ${l.title}${l.price ? ` (${l.price})` : ''}${l.details ? ` - ${l.details}` : ''}`,
        );
        if (result.length >= maxCount) {
          break;
        }
      }
    }
    return result;
  }

  private buildRawDomTextForSummarizer(catalog: PageActionCatalog): string {
    const parts: string[] = [];
    if (catalog.title) {
      parts.push(`Título: ${catalog.title}`);
    }
    const listingLines = this.dedupeListingLines(catalog.listings, 6);
    if (listingLines.length > 0) {
      parts.push(`Anuncios destacados:\n${listingLines.join('\n')}`);
    }
    if (catalog.filters?.length) {
      parts.push(`Filtros disponibles: ${catalog.filters.slice(0, 8).join(', ')}`);
    }
    if (catalog.specs?.length && catalog.listings.length < 2) {
      parts.push(
        `Especificaciones y calidades:\n${catalog.specs
          .slice(0, 10)
          .map((s) => `- ${s}`)
          .join('\n')}`,
      );
    }
    if (catalog.texts?.length) {
      parts.push(`Textos visibles: ${catalog.texts.slice(0, 6).join(' | ')}`);
    }
    if (catalog.clickable?.length) {
      parts.push(`Controles interactivos: ${catalog.clickable.slice(0, 8).join(' | ')}`);
    }
    return parts.join('\n');
  }

  private buildFinalDomContext(catalog: PageActionCatalog, summarizedText?: string): string {
    const cleanSummary = (summarizedText ?? '').trim();
    const hasListingsInSummary = /Anuncios destacados:/i.test(cleanSummary);
    const hasControlsInSummary = /Controles interactivos:/i.test(cleanSummary);
    const hasSpecsInSummary = /Especificaciones y calidades:/i.test(cleanSummary);
    const preservedListings = hasListingsInSummary
      ? []
      : this.dedupeListingLines(catalog.listings, 5);
    const specsNote =
      !hasSpecsInSummary && catalog.specs && catalog.specs.length > 0
        ? `Datos técnicos extraídos:\n${catalog.specs
            .slice(0, 10)
            .map((s) => `- ${s}`)
            .join('\n')}`
        : '';
    const controlsNote =
      !hasControlsInSummary && catalog.clickable && catalog.clickable.length > 0
        ? `Controles disponibles: ${catalog.clickable.slice(0, 6).join(' | ')}`
        : '';

    const blocks = [
      cleanSummary || (catalog.texts ?? []).slice(0, 4).join(' | ') || catalog.title || '',
      ...(specsNote ? [specsNote] : []),
      ...(preservedListings.length > 0
        ? [`Listados exactos en pantalla:\n${preservedListings.join('\n')}`]
        : []),
      ...(controlsNote ? [controlsNote] : []),
    ].filter(Boolean);

    return blocks.join('\n\n');
  }

  private buildDomChangedPayload(
    catalog: PageActionCatalog,
    context: string,
    source?: 'assistant-request' | 'dom-action',
  ): DomChangedPayload {
    const url = catalog.url || this.body?.currentUrl || '';
    const title = catalog.title || this.body?.currentTitle || '';
    const flatForms = (catalog.forms ?? []).flatMap((form) =>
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
      tabId: catalog.tabId ?? this.body?.activeTabId,
      timestamp: Date.now(),
      forms: flatForms.slice(0, 10),
      links: (catalog.links ?? []).slice(0, 12),
      images: (catalog.images ?? []).slice(0, 8),
      context,
      ...(source ? { source } : {}),
    };
  }

  private handleCommunicationChanged(signal: Signal): void {
    this.handleExploringStorageChanged(signal as any);
    this.handleActionsIntentStorageChanged(signal as any);
    this.handleLegacyNavigationIntentStorageChanged(signal as any);
    this.handleActionsAbortStorageChanged(signal as any);
    this.handleLegacyNavigationAbortStorageChanged(signal as any);
    this.handleNavigationSessionStorageChanged(signal as any);
    this.handleNavigationChangedStorageChanged(signal as any);
    this.handleActionsGetDomStorageChanged(signal as any);
    this.handleLegacyNavigationGetDomStorageChanged(signal as any);
    this.handlePageInteractionCatalogStorageChanged(signal as any);
    this.handleDomActionsStorageChanged(signal as any);
    this.handleDomSessionStorageChanged(signal as any);
    this.handleNavigationVisualCaptureStorageChanged(signal as any);
  }

  @onStorageChanged<{
    tabId?: number;
    windowId?: number;
    url?: string;
    requestId?: string;
    dataUrl?: string;
  }>('navigation.visual-capture')
  private handleNavigationVisualCaptureStorageChanged(
    signal: Signal<{
      tabId?: number;
      windowId?: number;
      url?: string;
      requestId?: string;
      dataUrl?: string;
    }>,
  ): void {
    const payload = signal?.value;
    if (payload?.dataUrl && payload?.requestId) {
      const targetUrl = payload.url ?? this.body?.currentUrl ?? '';
      this.updateDisposition({
        pendingVisualRequestId: payload.requestId,
        pendingVisualUrl: targetUrl,
        pendingVisualInferPayload: {
          prompt: VISUAL_EXTRACTION_USER_PROMPT.replace('{url}', targetUrl),
          systemInstruction: VISUAL_EXTRACTION_SYSTEM_PROMPT,
          imageDataUrl: payload.dataUrl,
          language: 'es',
          temperature: 0.2,
          topK: 10,
        },
        visualExtractRequestId: (this.body?.visualExtractRequestId ?? 0) + 1,
      });
    }
  }

  @onStorageChanged<boolean | { exploring?: boolean }>('navigation.exploring')
  private handleExploringStorageChanged(signal: Signal<boolean | { exploring?: boolean }>): void {
    const raw = signal?.value;
    const isExploring = typeof raw === 'object' && raw !== null ? Boolean(raw.exploring) : Boolean(raw);
    const shouldScheduleWarmup =
      isExploring &&
      !this.body?.llmSessionReady &&
      (this.body?.llmCreateSessionId ?? 0) === 0;

    if (Boolean(this.body?.isExploring) !== isExploring) {
      this.updateDisposition({ isExploring });
    }
    if (shouldScheduleWarmup) {
      setTimeout(() => {
        this.triggerDeferredSessionWarmup();
      }, ACTIONS_DEFERRED_WARMUP_MS);
    }
  }

  private triggerDeferredSessionWarmup(): void {
    const shouldCreate =
      Boolean(this.body?.isExploring) &&
      !this.body?.llmSessionReady &&
      (this.body?.llmCreateSessionId ?? 0) === 0;
    if (shouldCreate) {
      console.log('[OffscreenActions] 🧠 Precalentando sesión técnica aislada de Actions LLM en diferido...');
      this.updateDisposition({
        llmCreateSessionId: (this.body?.llmCreateSessionId ?? 0) + 1,
      });
    }
  }

  @onStorageChanged<ActionIntentPayload>(SignalType.INTENT)
  private handleActionsIntentStorageChanged(signal: Signal<ActionIntentPayload>): void {
    if (signal?.value) {
      this.handleIntent(signal);
    }
  }

  @onStorageChanged<ActionIntentPayload>('navigation.intent')
  private handleLegacyNavigationIntentStorageChanged(signal: Signal<ActionIntentPayload>): void {
    if (signal?.value) {
      this.handleIntent(signal);
    }
  }

  private resolveWorkflowStatus(
    intent: ActionIntentPayload,
    domains: ReturnType<typeof classifyActionIntentDomains>,
  ): ActionIntentPayload['workflowState'] {
    let resolved = intent.workflowState;
    if (resolved === 'analize') {
      const text = `${intent.purpose ?? ''} ${intent.context ?? ''}`;
      const isOnPortalPage = this.body?.currentStatus === 'onpage';
      const asksForBroadSearch = /\b(busc\w*|encontr\w*)\s+(pisos|viviendas|promociones|obra nueva|casas)\b/i.test(
        text,
      );
      const asksForVisibleItemDetails =
        /\b(detalle|habitaciones|ba[ñn]os|metros|superficie|m[aá]s\s+info|informaci[oó]n|oferta|promoci[oó]n|propiedad|anuncio|ficha|abrir|ver|confirmar|mapa|ubicaci[oó]n|property_details|confirm_property)\b/i.test(
          text,
        );

      if (isOnPortalPage && asksForVisibleItemDetails && !asksForBroadSearch) {
        resolved = 'interaction';
      } else {
        const asksToSearchHousing =
          domains.includeNavigation ||
          /\b(busc\w*|encontr\w*|ver|mostr\w*|abr\w*)\b.*\b(piso|pisos|vivienda|viviendas|casa|casas|chalet|[aá]tico|obra nueva|alquiler|compra|portal|idealista|fotocasa|habitaclia|web|mapa|google maps)\b/i.test(
            text,
          );
        if (asksToSearchHousing) {
          resolved = 'navigate';
        }
      }
    }
    return resolved;
  }

  public override handleIntent(signal: Signal<ActionIntentPayload>): void {
    const rawIntent = this.extractPayload<ActionIntentPayload>(signal?.value);
    const resolvedPurpose = (rawIntent?.purpose ?? '').trim();
    const baseIntent: ActionIntentPayload | undefined = rawIntent
      ? {
          ...rawIntent,
          purpose: resolvedPurpose,
          context: rawIntent.context ?? '',
        }
      : undefined;
    let patch: Partial<ActionsBody> | undefined;
    let preInspectSig: string | undefined;

    if (baseIntent && resolvedPurpose) {
      const domains = classifyActionIntentDomains(baseIntent);
      const effectiveState = this.resolveWorkflowStatus(baseIntent, domains);
      const intent: ActionIntentPayload = {
        ...baseIntent,
        ...(effectiveState ? { workflowState: effectiveState } : {}),
      };
      if (rawIntent?.workflowState === 'analize' && effectiveState && effectiveState !== 'analize') {
        console.log(`[ActionsWorkflow] 🔄 Transición automática analize -> ${effectiveState}.`);
      }
      const isConversationalOnly =
        !domains.includeUserData && isConversationalNonNavigationIntent(intent);

      if (!isConversationalOnly) {
        const signature = `${intent.domain ?? ''}|${resolvedPurpose}|${intent.context}|${intent.timestamp ?? 0}`;
        const resolvedSessionId = intent.sessionId ?? this.body?.activeSessionId ?? null;
        const resolvedNavigationId =
          intent.navigationId ??
          (this.body?.navigationSession as { domSessionId?: string | null } | null)?.domSessionId ??
          this.body?.activeNavigationId ??
          null;
        if (signature !== this.body?.lastProcessedIntentSignature) {
          const allowNewTab = isExplicitNewTabRequest(intent);
          const currentUrl = this.body?.currentUrl ?? '';
          const cachedCatalog = this.body?.pageCatalog as PageActionCatalog | undefined;
          const needsInitialDomForPage =
            (intent.workflowState === 'interaction' ||
              (domains.includePageInteraction && !domains.isPureUserDataOrReport)) &&
            this.isHttpUrl(currentUrl) &&
            (!cachedCatalog || cachedCatalog.url !== currentUrl);

          const workingTab = this.body?.workingTabId ?? this.body?.activeTabId ?? 'new';
          const navSess = this.body?.navigationSession as NavigationSession | null | undefined;
          const openTabsCount = Array.isArray(navSess?.openTabs) ? navSess.openTabs.length : 0;
          console.log(
            `[ActionsWorkflow] 1. INTENT | status=${this.body?.currentStatus ?? 'idle'} | state=${intent.workflowState ?? 'none'} | tab=${workingTab} | openTabs=${openTabsCount} | allowNewTab=${allowNewTab} | sessionId=${resolvedSessionId ?? 'none'} | navId=${resolvedNavigationId ?? 'none'} | purpose="${resolvedPurpose}" | offer="${(intent.assistantOffer ?? '').slice(0, 70)}"`,
          );

          if (needsInitialDomForPage) {
            const nextRefreshId = (this.body?.domRefreshCallId ?? 0) + 1;
            const targetTabId = typeof workingTab === 'number' ? workingTab : this.body?.activeTabId;
            preInspectSig = signature;
            patch = {
              lastProcessedIntentSignature: signature,
              activeIntent: intent,
              activeSessionId: resolvedSessionId,
              activeNavigationId: resolvedNavigationId,
              allowNewTab,
              preInferInspectPending: true,
              pendingInferConstraint: this.buildActionsInferConstraint(intent, allowNewTab),
              domRefreshCallId: nextRefreshId,
              pendingDomRefreshPayload: {
                callId: `act_pre_inspect_${Date.now()}_${nextRefreshId}`,
                sessionId: resolvedSessionId,
                navigationId: resolvedNavigationId,
                name: 'inspect_page',
                args: typeof targetTabId === 'number' ? { tabId: targetTabId } : {},
                tool: 'inspect_page',
                arguments: typeof targetTabId === 'number' ? { tabId: targetTabId } : {},
              },
            };
          } else {
            const prompt = this.buildActionsInferPrompt(intent);
            const constraint = this.buildActionsInferConstraint(intent, allowNewTab);
            const isReady = Boolean(this.body?.llmSessionReady);
            patch = {
              lastProcessedIntentSignature: signature,
              activeIntent: intent,
              activeSessionId: resolvedSessionId,
              activeNavigationId: resolvedNavigationId,
              allowNewTab,
              preInferInspectPending: false,
              queuedIntent: isReady ? null : intent,
              pendingInferPrompt: prompt,
              pendingInferConstraint: constraint,
              ...(isReady
                ? { llmInferRequestId: (this.body?.llmInferRequestId ?? 0) + 1 }
                : { llmCreateSessionId: (this.body?.llmCreateSessionId ?? 0) + 1 }),
            };
          }
        }
      }
    }

    if (patch) {
      this.updateDisposition(patch);
      if (preInspectSig) {
        const sigToWatch = preInspectSig;
        setTimeout(() => {
          this.handlePreInferInspectTimeout(sigToWatch);
        }, ACTIONS_PRE_INSPECT_TIMEOUT_MS);
      }
    }
  }

  private handlePreInferInspectTimeout(expectedSignature: string): void {
    const activeIntent = this.body?.activeIntent;
    if (
      this.body?.preInferInspectPending &&
      this.body?.lastProcessedIntentSignature === expectedSignature &&
      activeIntent
    ) {
      const allowNewTab = Boolean(this.body?.allowNewTab);
      const isReady = Boolean(this.body?.llmSessionReady);
      const prompt = this.buildActionsInferPrompt(activeIntent, '');
      const constraint = this.buildActionsInferConstraint(activeIntent, allowNewTab, '', false);
      this.updateDisposition({
        activeTabId: undefined,
        workingTabId: undefined,
        currentUrl: undefined,
        currentTitle: undefined,
        currentStatus: 'idle',
        pageCatalog: null,
        preInferInspectPending: false,
        queuedIntent: isReady ? null : activeIntent,
        pendingInferPrompt: prompt,
        pendingInferConstraint: constraint,
        ...(isReady
          ? { llmInferRequestId: (this.body?.llmInferRequestId ?? 0) + 1 }
          : { llmCreateSessionId: (this.body?.llmCreateSessionId ?? 0) + 1 }),
      });
    }
  }

  @onStorageChanged<{ reason?: string }>(SignalType.ABORT)
  private handleActionsAbortStorageChanged(signal: Signal): void {
    if (signal?.value) {
      this.handleAbort(signal);
    }
  }

  @onStorageChanged<{ reason?: string }>('navigation.abort')
  private handleLegacyNavigationAbortStorageChanged(signal: Signal): void {
    if (signal?.value) {
      this.handleAbort(signal);
    }
  }

  public override handleAbort(_signal: Signal): void {
    console.log('[OffscreenActions] 🛑 Abort recibido (barge-in). Cancelando inferencia y acciones pendientes...');
    this.updateDisposition({
      activeIntent: null,
      queuedIntent: null,
      pendingInferPrompt: undefined,
      pendingActions: [],
      currentDispatchedAction: null,
      preInferInspectPending: false,
      pendingDomRequest: null,
      pendingSummarizePayload: null,
      pendingSummarizeCatalog: null,
      cancelLlmEventId: (this.body?.cancelLlmEventId ?? 0) + 1,
    });
  }

  @onStorageChanged<NavigationSession>(NavigationSignalType.SESSION)
  private handleNavigationSessionStorageChanged(signal: Signal<NavigationSession>): void {
    const session = signal?.value;
    let patch: Partial<ActionsBody> | undefined;

    if (session && typeof session === 'object') {
      const hasActiveWebPage =
        Boolean(session.currentUrl && this.isHttpUrl(session.currentUrl)) &&
        (session.openTabsCount ?? 0) > 0;

      if (!hasActiveWebPage) {
        const hadCachedWeb = Boolean(
          this.body?.currentUrl ||
            typeof this.body?.activeTabId === 'number' ||
            typeof this.body?.workingTabId === 'number' ||
            this.body?.pageCatalog,
        );
        if (hadCachedWeb) {
          patch = {
            activeTabId: undefined,
            workingTabId: undefined,
            currentUrl: undefined,
            currentTitle: undefined,
            currentStatus: 'idle',
            pageCatalog: null,
            navigationSession: session as Record<string, unknown>,
            domSession: null,
          };
        }
      } else if (!this.body?.currentUrl && session.currentUrl) {
        patch = {
          activeTabId: session.activeTabId,
          activeWindowId: session.activeWindowId,
          workingTabId: session.workingTabId ?? session.activeTabId,
          currentUrl: session.currentUrl,
          currentTitle: session.currentTitle,
          currentStatus: session.status ?? inferNavigationStatusFromUrl(session.currentUrl),
          navigationSession: session as Record<string, unknown>,
          pageCatalog: null,
        };
      } else {
        patch = {
          navigationSession: session as Record<string, unknown>,
        };
      }
    }

    if (patch) {
      this.updateDisposition(patch);
    }
  }

  @onStorageChanged<NavigationChangedPayload>(NavigationSignalType.CHANGED)
  private handleNavigationChangedStorageChanged(signal: Signal<NavigationChangedPayload>): void {
    const changed = signal?.value;
    if (changed?.url && changed.status === 'complete') {
      const urlChanged = changed.url !== (this.body?.currentUrl ?? '');
      this.updateDisposition({
        activeTabId: changed.tabId,
        workingTabId: changed.tabId,
        activeWindowId: changed.windowId,
        currentUrl: changed.url,
        currentTitle: changed.title,
        currentStatus: inferNavigationStatusFromUrl(changed.url),
        ...(urlChanged ? { pageCatalog: null } : {}),
      });
    }
  }

  @onStorageChanged<NavigationGetDomPayload>(SignalType.GET_DOM)
  private handleActionsGetDomStorageChanged(signal: Signal<NavigationGetDomPayload>): void {
    if (signal?.value) {
      this.handleGetDom(signal);
    }
  }

  @onStorageChanged<NavigationGetDomPayload>(NavigationSignalType.GET_DOM)
  private handleLegacyNavigationGetDomStorageChanged(signal: Signal<NavigationGetDomPayload>): void {
    if (signal?.value) {
      this.handleGetDom(signal);
    }
  }

  public override handleGetDom(signal: Signal): void {
    const req = (this.extractPayload<NavigationGetDomPayload>(signal?.value) ?? {}) as NavigationGetDomPayload;
    const targetTabId = req.tabId ?? this.body?.workingTabId ?? this.body?.activeTabId;
    const nextRefreshId = (this.body?.domRefreshCallId ?? 0) + 1;

    this.updateDisposition({
      pendingDomRequest: {
        tabId: targetTabId,
        url: req.url ?? this.body?.currentUrl,
        requestId: req.requestId,
        source: 'assistant-request',
      },
      domRefreshCallId: nextRefreshId,
      pendingDomRefreshPayload: {
        callId: `act_get_dom_${Date.now()}_${nextRefreshId}`,
        name: 'inspect_page',
        args: typeof targetTabId === 'number' ? { tabId: targetTabId } : {},
        tool: 'inspect_page',
        arguments: typeof targetTabId === 'number' ? { tabId: targetTabId } : {},
      },
    });
  }

  @onStorageChanged<PageActionCatalog>(PageInteractionSignalType.CATALOG)
  private handlePageInteractionCatalogStorageChanged(signal: Signal<PageActionCatalog>): void {
    if (signal?.value) {
      this.processIncomingDomCatalog(signal.value);
    }
  }

  @onStorageChanged<DomSession>(DomSignalType.SESSION)
  private handleDomSessionStorageChanged(signal: Signal<DomSession>): void {
    const session = signal?.value;
    if (session && typeof session === 'object') {
      this.updateDisposition({
        domSession: session as Record<string, unknown>,
      });
    }
  }

  @onStorageChanged<PageActionCatalog>(DomSignalType.ACTIONS)
  private handleDomActionsStorageChanged(signal: Signal<PageActionCatalog>): void {
    if (signal?.value) {
      this.processIncomingDomCatalog(signal.value);
    }
  }

  private processIncomingDomCatalog(catalog: PageActionCatalog): void {
    let patch: Partial<ActionsBody> | undefined;

    if (catalog?.url && this.isHttpUrl(catalog.url)) {
      const wasPreInfer = Boolean(this.body?.preInferInspectPending);
      const activeIntent = this.body?.activeIntent;
      const pendingDomReq = this.body?.pendingDomRequest;
      const isDomActionTrigger = catalog.trigger === 'dom-action';
      const isPortalPage = !this.isSearchEngineUrl(catalog.url);
      const shouldIngestListings =
        isPortalPage &&
        Boolean(catalog.listings && catalog.listings.length > 0) &&
        catalog.url !== this.body?.lastIngestedCatalogUrl;

      const ingestPatch: Partial<ActionsBody> = shouldIngestListings
        ? {
            lastIngestedCatalogUrl: catalog.url,
            pendingIngestPayload: {
              url: catalog.url,
              portal: this.extractHost(catalog.url),
              listings: catalog.listings ?? [],
            },
            ingestListingsEventId: (this.body?.ingestListingsEventId ?? 0) + 1,
          }
        : {};

      if (wasPreInfer && activeIntent) {
        const isReady = Boolean(this.body?.llmSessionReady);
        const prompt = [
          this.buildActionsInferPrompt(activeIntent, catalog.url),
          formatPageCatalogForPrompt(catalog),
          'Devuelve únicamente el objeto JSON {"actions": [...]} más adecuado.',
        ].join('\n\n');

        patch = {
          ...ingestPatch,
          currentUrl: catalog.url,
          currentTitle: catalog.title ?? this.body?.currentTitle,
          currentStatus: inferNavigationStatusFromUrl(catalog.url),
          ...(typeof catalog.tabId === 'number'
            ? { activeTabId: catalog.tabId, workingTabId: catalog.tabId }
            : {}),
          pageCatalog: catalog as unknown as Record<string, unknown>,
          preInferInspectPending: false,
          queuedIntent: isReady ? null : activeIntent,
          pendingInferPrompt: prompt,
          pendingInferConstraint: this.buildActionsInferConstraint(
            activeIntent,
            Boolean(this.body?.allowNewTab),
            catalog.url,
            true,
          ),
          ...(isReady
            ? { llmInferRequestId: (this.body?.llmInferRequestId ?? 0) + 1 }
            : { llmCreateSessionId: (this.body?.llmCreateSessionId ?? 0) + 1 }),
        };
      } else if (pendingDomReq || isDomActionTrigger) {
        const source: 'assistant-request' | 'dom-action' = pendingDomReq
          ? pendingDomReq.source
          : 'dom-action';
        const rawText = this.buildRawDomTextForSummarizer(catalog).trim();
        const directContext = this.buildFinalDomContext(catalog, rawText.slice(0, 1200));
        const domChanged = this.buildDomChangedPayload(catalog, directContext, source);
        const shouldCaptureVisualFallback =
          !this.isSearchEngineUrl(catalog.url) &&
          catalog.listings.length === 0 &&
          (catalog.texts?.length ?? 0) <= 1 &&
          (catalog.specs?.length ?? 0) === 0;
        patch = {
          ...ingestPatch,
          scanPhase: source === 'dom-action' ? 'present' : 'orient',
          currentUrl: catalog.url,
          currentTitle: catalog.title ?? this.body?.currentTitle,
          currentStatus: inferNavigationStatusFromUrl(catalog.url),
          pageCatalog: catalog as unknown as Record<string, unknown>,
          pendingDomRequest: null,
          pendingDomChangedPayload: domChanged as unknown as Record<string, unknown>,
          domChangedEventId: (this.body?.domChangedEventId ?? 0) + 1,
          ...(shouldCaptureVisualFallback
            ? {
                pendingVisualCaptureRequest: {
                  tabId: catalog.tabId ?? this.body?.workingTabId ?? this.body?.activeTabId,
                  windowId: this.body?.activeWindowId,
                  url: catalog.url,
                  requestId: `vis_${Date.now()}`,
                },
                visualCaptureRequestId: (this.body?.visualCaptureRequestId ?? 0) + 1,
              }
            : {}),
        };
      } else {
        patch = {
          ...ingestPatch,
          currentUrl: catalog.url,
          currentTitle: catalog.title ?? this.body?.currentTitle,
          currentStatus: inferNavigationStatusFromUrl(catalog.url),
          pageCatalog: catalog as unknown as Record<string, unknown>,
        };
      }
    }

    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private handleSummarizerSummarized(signal: Signal): void {
    const result = signal?.value as SummarizerSummarizedResult | undefined;
    const catalog = this.body?.pendingSummarizeCatalog as PageActionCatalog | undefined;
    if (result?.requestId?.startsWith('tool-summarize-')) {
      const executionResult: ActionExecutionResult = {
        operation: 'summarize_page',
        domain: 'page_interaction',
        requiresFeedback: true,
        summaryText: result.summary,
        timestamp: Date.now(),
      };
      this.updateDisposition({
        pendingSummarizePayload: null,
        pendingSummarizeCatalog: null,
        pendingActionResult: executionResult,
        actionResultEventId: (this.body?.actionResultEventId ?? 0) + 1,
      });
    } else if (result?.requestId?.startsWith('dom-context-') && catalog) {
      const source = this.body?.pendingSummarizeSource ?? 'assistant-request';
      const context = this.buildFinalDomContext(catalog, result.summary);
      const domChanged = this.buildDomChangedPayload(catalog, context, source);
      this.updateDisposition({
        pendingSummarizePayload: null,
        pendingSummarizeCatalog: null,
        pendingDomChangedPayload: domChanged as unknown as Record<string, unknown>,
        domChangedEventId: (this.body?.domChangedEventId ?? 0) + 1,
      });
    }
  }

  private handleSummarizerError(signal: Signal): void {
    const error = signal?.value as SummarizerError | undefined;
    const catalog = this.body?.pendingSummarizeCatalog as PageActionCatalog | undefined;
    if (error?.requestId?.startsWith('tool-summarize-')) {
      const activeCatalog = this.body?.pageCatalog as PageActionCatalog | undefined;
      const fallbackText = activeCatalog
        ? this.buildRawDomTextForSummarizer(activeCatalog).slice(0, 1200)
        : 'No se pudo resumir la página activa.';
      const executionResult: ActionExecutionResult = {
        operation: 'summarize_page',
        domain: 'page_interaction',
        requiresFeedback: true,
        summaryText: fallbackText,
        timestamp: Date.now(),
      };
      this.updateDisposition({
        pendingSummarizePayload: null,
        pendingSummarizeCatalog: null,
        pendingActionResult: executionResult,
        actionResultEventId: (this.body?.actionResultEventId ?? 0) + 1,
      });
    } else if (catalog && (!error?.requestId || error.requestId.startsWith('dom-context-'))) {
      const source = this.body?.pendingSummarizeSource ?? 'assistant-request';
      const context = this.buildFinalDomContext(catalog, '');
      const domChanged = this.buildDomChangedPayload(catalog, context, source);
      this.updateDisposition({
        pendingSummarizePayload: null,
        pendingSummarizeCatalog: null,
        pendingDomChangedPayload: domChanged as unknown as Record<string, unknown>,
        domChangedEventId: (this.body?.domChangedEventId ?? 0) + 1,
      });
    }
  }

  private handleUserDataSnapshot(signal: Signal): void {
    const snapshot = this.extractPayload<UserDataSnapshot>(signal?.value);
    if (snapshot && snapshot.requirementsSummary !== this.body?.userRequirementsSummary) {
      this.updateDisposition({
        userRequirementsSummary: snapshot.requirementsSummary,
      });
    }
  }

  private handleUserDataResult(signal: Signal): void {
    const result = this.extractPayload<UserDataResult>(signal?.value);
    if (result) {
      const activeIntent = this.body?.activeIntent;
      const shouldTransitionToNavigation =
        result.operation === 'save_requirements' &&
        activeIntent?.workflowState === 'analize' &&
        (this.body?.pendingActions?.length ?? 0) === 0 &&
        Boolean(result.summaryText?.trim());

      if (shouldTransitionToNavigation && activeIntent) {
        const nextIntent: ActionIntentPayload = {
          ...activeIntent,
          workflowState: 'navigate',
          purpose: 'buscar vivienda según requisitos',
          context: `${activeIntent.context} | Requisitos definidos: ${result.summaryText}`.trim(),
        };
        const allowNewTab = isExplicitNewTabRequest(nextIntent);
        const prompt = this.buildActionsInferPrompt(nextIntent);
        const constraint = this.buildActionsInferConstraint(nextIntent, allowNewTab);
        const isReady = Boolean(this.body?.llmSessionReady);
        console.log(
          '[ActionsWorkflow] 🔄 Requisitos guardados en analize -> pasando a navigate para buscar resultados...',
        );
        this.updateDisposition({
          userRequirementsSummary: result.summaryText,
          activeIntent: nextIntent,
          allowNewTab,
          queuedIntent: isReady ? null : nextIntent,
          pendingInferPrompt: prompt,
          pendingInferConstraint: constraint,
          ...(isReady
            ? { llmInferRequestId: (this.body?.llmInferRequestId ?? 0) + 1 }
            : { llmCreateSessionId: (this.body?.llmCreateSessionId ?? 0) + 1 }),
        });
      } else {
        const isReport = result.operation === 'build_user_report';
        const executionResult: ActionExecutionResult = {
          operation: result.operation,
          domain: isReport ? 'report' : 'user_data',
          requiresFeedback: result.isQuery,
          summaryText: result.summaryText,
          data: result.data,
          timestamp: result.timestamp,
        };
        this.updateDisposition({
          pendingActionResult: executionResult,
          actionResultEventId: (this.body?.actionResultEventId ?? 0) + 1,
        });
      }
    }
  }

  private handleLlmSessionCreated(_signal: Signal): void {
    const hasQueued = Boolean(this.body?.queuedIntent && this.body?.pendingInferPrompt);
    console.log('[OffscreenActions] ✅ Sesión técnica base de Actions LLM creada y lista.', { hasQueued });
    this.updateDisposition({
      llmSessionReady: true,
      queuedIntent: null,
      ...(hasQueued
        ? { llmInferRequestId: (this.body?.llmInferRequestId ?? 0) + 1 }
        : {}),
    });
  }

  private ensureRequirementsSaved(
    actions: DispatchedAction[],
    intent: ActionIntentPayload,
  ): DispatchedAction[] {
    let result = actions;
    const alreadySaving = actions.some((a) => a.name === 'save_requirements');
    if (!alreadySaving) {
      const userContextPart = (intent.context ?? '')
        .split('| Oferta previa')[0]
        ?.replace(/^Decisi[oó]n del usuario:\s*/i, '') ?? '';
      const text = `${intent.purpose ?? ''} ${userContextPart}`;
      const args: Record<string, unknown> = {};

      if (/\b(alquiler|alquilar)\b/i.test(text)) {
        args.operation = 'alquiler';
      } else if (/\b(compra|comprar|venta)\b/i.test(text)) {
        args.operation = 'compra';
      }

      const types: string[] = [];
      if (/\bobra nueva\b/i.test(text)) types.push('Obra nueva');
      if (/\bpisos?\b/i.test(text)) types.push('Piso');
      if (/\b[aá]ticos?\b/i.test(text)) types.push('Ático');
      if (/\bchalets?\b/i.test(text)) types.push('Chalet');
      if (/\bcasas?\b/i.test(text)) types.push('Casa');
      if (/\bestudios?\b/i.test(text)) types.push('Estudio');
      if (types.length > 0) args.propertyTypes = types;

      const parseNum = (raw: string): number => Number(raw.replace(/\./g, '').replace(/,/g, ''));
      const rangeMatch = text.match(/(\d{2,3}(?:\.\d{3})+|\d{5,7})\s*(?:[-–a]|y)\s*(\d{2,3}(?:\.\d{3})+|\d{5,7})/i);
      if (rangeMatch) {
        args.minPrice = parseNum(rangeMatch[1]);
        args.maxPrice = parseNum(rangeMatch[2]);
      } else {
        const maxMatch = text.match(/(?:hasta|m[aá]ximo|l[ií]mite|tope|menos de)\s*(?:de\s*)?(\d{2,3}(?:\.\d{3})+|\d{5,7})/i);
        const minMatch = text.match(/(?:desde|m[ií]nimo|sobre|a partir de)\s*(?:de\s*)?(\d{2,3}(?:\.\d{3})+|\d{5,7})/i);
        if (maxMatch) args.maxPrice = parseNum(maxMatch[1]);
        if (minMatch) args.minPrice = parseNum(minMatch[1]);
      }

      const roomsMatch = text.match(/(\d+|dos|tres|cuatro|cinco)\s*(?:habitaciones|dormitorios|hab\.?)/i);
      const wordToNum: Record<string, number> = { dos: 2, tres: 3, cuatro: 4, cinco: 5 };
      if (roomsMatch) {
        const val = wordToNum[roomsMatch[1].toLowerCase()] ?? Number(roomsMatch[1]);
        if (val > 0) args.minRooms = val;
      }

      const bathMatch = text.match(/(\d+|un|uno|dos|tres|cuatro)\s*(?:ba[ñn]os?|aseos?)/i);
      if (bathMatch) {
        const val = wordToNum[bathMatch[1].toLowerCase()] ?? (bathMatch[1].toLowerCase().startsWith('un') ? 1 : Number(bathMatch[1]));
        if (val > 0) args.minBathrooms = val;
      }

      const areaMatch = text.match(/(\d{2,4})\s*(?:m2|m²|metros)/i);
      if (areaMatch) {
        args.minAreaM2 = Number(areaMatch[1]);
      }

      const mustHave: string[] = [];
      const extraChecks: Array<[RegExp, string]> = [
        [/\bterraza\b/i, 'Terraza'],
        [/\bgaraje|plaza de garaje\b/i, 'Garaje'],
        [/\bascensor\b/i, 'Ascensor'],
        [/\bpiscina\b/i, 'Piscina'],
        [/\btrastero\b/i, 'Trastero'],
        [/\bluminoso|vistas al sur|sur\b/i, 'Luminoso / Sur'],
        [/\bpiso alto|sin bajos\b/i, 'Piso alto'],
      ];
      for (const [rx, label] of extraChecks) {
        if (rx.test(text)) mustHave.push(label);
      }
      if (mustHave.length > 0) args.mustHave = mustHave;

      const zoneTokens = userContextPart
        .split(/[,;]/)
        .map((s) => s.trim())
        .filter((s) => /^[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+(?:\s+[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+)*$/.test(s));
      if (zoneTokens.length > 0) args.zones = zoneTokens.slice(0, 5);

      if (Object.keys(args).length > 0) {
        result = [
          {
            callId: `act_req_${Date.now()}`,
            domain: 'user_data',
            name: 'save_requirements',
            args,
          },
          ...actions,
        ];
      }
    }
    return result;
  }

  private handleLlmResponse(signal: Signal): void {
    const payload = this.extractPayload<LlmResponseResult>(signal.value);
    const activeIntent = this.body?.activeIntent;
    const pendingVisualId = this.body?.pendingVisualRequestId;
    let patch: Partial<ActionsBody> | undefined;

    const looksLikeActionPlan = /^\s*\{[\s\S]*"actions"\s*:/.test(payload?.text ?? '');
    if (pendingVisualId && payload?.text && (!activeIntent || !looksLikeActionPlan)) {
      patch = {
        pendingVisualRequestId: null,
        pendingVisualInferPayload: null,
        pendingVisualContextPayload: {
          url: this.body?.pendingVisualUrl ?? this.body?.currentUrl ?? '',
          summary: payload.text.trim(),
          timestamp: Date.now(),
        },
        visualContextEventId: (this.body?.visualContextEventId ?? 0) + 1,
      };
    } else if (activeIntent && payload?.text) {
      const rawActions = this.parseInferredActions(
        payload.text,
        Boolean(this.body?.allowNewTab),
      );
      const guardedActions = this.guardActionsAgainstPhase(rawActions, activeIntent);
      const actions = this.ensureRequirementsSaved(guardedActions, activeIntent);
      console.log(
        `[ActionsWorkflow] 2. PLAN | allowNewTab=${Boolean(this.body?.allowNewTab)} | actions=${actions.map((a) => `${a.domain}:${a.name}(${JSON.stringify(a.args)})`).join(', ') || '[]'}`,
      );

      if (actions.length > 0) {
        const hasExplicitInspect = actions.some((a) => a.name === 'inspect_page');
        const hasPageInteraction = actions.some((a) => a.domain === 'page_interaction');
        patch = {
          activeIntent: null,
          ...(hasPageInteraction ? { scanPhase: 'focus' as const } : {}),
          currentDispatchedAction: actions[0],
          pendingActions: actions.slice(1),
          actionDispatchId: (this.body?.actionDispatchId ?? 0) + 1,
          ...(hasExplicitInspect
            ? {
                pendingDomRequest: {
                  tabId: this.body?.workingTabId ?? this.body?.activeTabId,
                  url: this.body?.currentUrl,
                  source: 'assistant-request' as const,
                },
              }
            : {}),
        };
      } else {
        patch = {
          activeIntent: null,
          currentDispatchedAction: null,
          pendingActions: [],
        };
      }
    }

    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private handleLlmError(signal: Signal): void {
    const payload = this.extractPayload<LlmErrorDetail>(signal.value);
    console.warn('[OffscreenActions] ⚠️ Error en Actions LLM:', payload?.message ?? payload);
    this.updateDisposition({
      activeIntent: null,
      queuedIntent: null,
      preInferInspectPending: false,
      lastError: {
        operation: 'actions.llm',
        message: payload?.message ?? 'Error en inferencia técnica de Actions',
      },
      errorEventId: (this.body?.errorEventId ?? 0) + 1,
    });
  }

  @onDispositionChanged<number>('llmCreateSessionId')
  private onLlmCreateSessionIdChanged(creationId?: number): void {
    if (creationId) {
      this.pulse(LlmSignalType.CREATE_SESSION, {
        systemInstruction: this.buildActionsSystemInstruction(),
        language: 'es',
        temperature: DEFAULT_ACTIONS_LLM_TEMPERATURE,
        topK: DEFAULT_ACTIONS_LLM_TOP_K,
        isolatedBridge: true,
        resetBase: true,
      });
    }
  }

  @onDispositionChanged<number>('llmInferRequestId')
  private onLlmInferRequestIdChanged(requestId?: number): void {
    const prompt = this.body?.pendingInferPrompt;
    if (requestId && prompt) {
      this.pulse(LlmSignalType.INFER, {
        prompt,
        intent: LlmIntent.TOOLING,
        responseConstraint: this.body?.pendingInferConstraint,
        omitResponseConstraintInput: true,
        useFreshClone: true,
      });
    }
  }

  @onDispositionChanged<number>('cancelLlmEventId')
  private onCancelLlmEventIdChanged(cancelId?: number): void {
    if (cancelId) {
      this.pulse(LlmSignalType.CANCEL, { reason: 'actions-abort' });
    }
  }

  @onDispositionChanged<DispatchedAction | null>('currentDispatchedAction')
  private onCurrentDispatchedActionChanged(action?: DispatchedAction | null): void {
    if (action) {
      const dispatchId = this.body?.actionDispatchId ?? 0;
      const hasRemaining = (this.body?.pendingActions?.length ?? 0) > 0;
      let outSignal: string;
      let outPayload: Record<string, unknown>;

      if (action.name === 'summarize_page') {
        const catalog = this.body?.pageCatalog as PageActionCatalog | undefined;
        const rawText = catalog ? this.buildRawDomTextForSummarizer(catalog).trim() : '';
        const focus = typeof action.args?.focus === 'string' ? action.args.focus.trim() : '';
        outSignal = SummarizerSignalType.SUMMARIZE;
        outPayload = {
          text: rawText || this.body?.currentTitle || this.body?.currentUrl || '',
          context: focus
            ? `Página web inmobiliaria. Resume priorizando: ${focus}`
            : 'Página web inmobiliaria. Resume lo más relevante conservando precios, ubicaciones y datos técnicos.',
          type: SummarizerType.KEY_POINTS,
          format: SummarizerFormat.PLAIN_TEXT,
          length: SummarizerLength.MEDIUM,
          language: 'es',
          requestId: `tool-summarize-${Date.now()}`,
        };
      } else if (action.domain === 'user_data') {
        const enrichedArgs = { ...action.args };
        if (action.name === 'save_favorite_page' && !enrichedArgs.url && this.body?.currentUrl) {
          enrichedArgs.url = this.body.currentUrl;
          if (!enrichedArgs.title && this.body?.currentTitle) {
            enrichedArgs.title = this.body.currentTitle;
          }
        }
        if (action.name === 'save_property' && !enrichedArgs.url && this.body?.currentUrl) {
          enrichedArgs.url = this.body.currentUrl;
        }
        outSignal = UserDataSignalType.CALL;
        outPayload = {
          callId: action.callId,
          sessionId: action.sessionId ?? this.body?.activeSessionId ?? null,
          navigationId: action.navigationId ?? this.body?.activeNavigationId ?? null,
          name: action.name,
          args: enrichedArgs,
        };
      } else {
        const tabScopedTools = new Set([
          'click_element',
          'fill_input',
          'select_option',
          'filter_page',
          'scroll_page',
          'inspect_page',
          'back',
          'forward',
          'reload',
          'duplicate_tab',
          'move_tab',
        ]);
        const targetTabId = this.body?.workingTabId ?? this.body?.activeTabId;
        const shouldInjectTabId =
          tabScopedTools.has(action.name) &&
          typeof targetTabId === 'number' &&
          typeof action.args?.tabId !== 'number';
        const effectiveArgs = shouldInjectTabId
          ? { ...action.args, tabId: targetTabId }
          : action.args;
        outSignal = CommunicationSignalType.SET;
        outPayload = {
          event: SignalType.CALL,
          value: {
            callId: action.callId,
            sessionId: action.sessionId ?? this.body?.activeSessionId ?? null,
            navigationId: action.navigationId ?? this.body?.activeNavigationId ?? null,
            domain: action.domain,
            name: action.name,
            args: effectiveArgs,
            tool: action.name,
            arguments: effectiveArgs,
          },
        };
      }

      console.log(`[OffscreenActions] 📡 Despachando (${action.domain}):`, action.name);
      this.pulse(outSignal, outPayload);

      if (hasRemaining) {
        setTimeout(() => {
          this.advanceActionQueue(dispatchId);
        }, ACTIONS_DISPATCH_STAGGER_MS);
      }
    }
  }

  private advanceActionQueue(expectedDispatchId: number): void {
    const queue = this.body?.pendingActions ?? [];
    if (this.body?.actionDispatchId === expectedDispatchId && queue.length > 0) {
      this.updateDisposition({
        currentDispatchedAction: queue[0],
        pendingActions: queue.slice(1),
      });
    }
  }

  @onDispositionChanged<number>('ingestListingsEventId')
  private onIngestListingsEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingIngestPayload;
    if (eventId && payload) {
      this.pulse(UserDataSignalType.INGEST_LISTINGS, payload);
    }
  }

  @onDispositionChanged<number>('actionResultEventId')
  private onActionResultEmit(eventId?: number): void {
    const res = this.body?.pendingActionResult;
    if (eventId && res) {
      this.pulse(SignalType.RESULT, res);
    }
  }

  @onDispositionChanged<number>('actionResultEventId')
  private onActionResultSyncStorage(eventId?: number): void {
    const res = this.body?.pendingActionResult;
    if (eventId && res) {
      this.pulse(CommunicationSignalType.SET, {
        event: SignalType.RESULT,
        value: res,
      });
    }
  }

  @onDispositionChanged<number>('summarizerRequestId')
  private onSummarizerRequestIdChanged(sumId?: number): void {
    const payload = this.body?.pendingSummarizePayload;
    if (sumId && payload) {
      this.pulse(SummarizerSignalType.SUMMARIZE, payload);
    }
  }

  @onDispositionChanged<number>('domChangedEventId')
  private onDomChangedEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingDomChangedPayload;
    if (eventId && payload) {
      this.pulse(CommunicationSignalType.SET, {
        event: DomSignalType.CHANGED,
        value: payload,
      });
    }
  }

  @onDispositionChanged<number>('domRefreshCallId')
  private onDomRefreshCallIdChanged(refreshId?: number): void {
    const payload = this.body?.pendingDomRefreshPayload;
    if (refreshId && payload) {
      this.pulse(CommunicationSignalType.SET, {
        event: SignalType.CALL,
        value: payload,
      });
    }
  }

  @onDispositionChanged<number>('errorEventId')
  private onErrorEventIdChanged(eventId?: number): void {
    const err = this.body?.lastError;
    if (eventId && err) {
      this.pulse(SignalType.ERROR, err);
    }
  }

  @onDispositionChanged<number>('visualCaptureRequestId')
  private onVisualCaptureRequestIdChanged(reqId?: number): void {
    const payload = this.body?.pendingVisualCaptureRequest;
    if (reqId && payload) {
      this.pulse(CommunicationSignalType.SET, {
        event: 'navigation.capture-tab',
        value: payload,
      });
    }
  }

  @onDispositionChanged<number>('visualExtractRequestId')
  private onVisualExtractRequestIdChanged(reqId?: number): void {
    const payload = this.body?.pendingVisualInferPayload;
    if (reqId && payload) {
      this.pulse(LlmSignalType.INFER, payload as any);
    }
  }

  @onDispositionChanged<number>('visualContextEventId')
  private onVisualContextEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingVisualContextPayload;
    if (eventId && payload) {
      this.pulse(CommunicationSignalType.SET, {
        event: 'actions.visual-context',
        value: payload,
      });
    }
  }
}

export { OffscreenActionsUca as ActionsUca };
export default OffscreenActionsUca;
