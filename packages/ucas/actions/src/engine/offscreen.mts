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
import { DEFAULT_NAVIGATION_TOOLS } from '@nhiko/uca-navigation/constants';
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
} from '../constants.mts';
import {
  buildActionsJsonSchema,
  classifyActionIntentDomains,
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
      statusDesc = 'idle (abrir 1 pestaña única con navigate o search si aplica navegación)';
    } else if (this.isSearchEngineUrl(currentUrl)) {
      statusDesc = 'onsearch (usa click_element en resultado visible o search solo si cambia la consulta)';
    } else {
      statusDesc = 'onpage (usa pageInteraction sobre controles reales del DOM o back)';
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
    const resolvedUrl =
      effectiveUrlOverride !== undefined ? effectiveUrlOverride : this.body?.currentUrl;
    const hasWebPage = this.isHttpUrl(resolvedUrl);
    const hasCatalog =
      hasCatalogOverride !== undefined
        ? hasCatalogOverride
        : Boolean((this.body?.pageCatalog as PageActionCatalog | undefined)?.url);

    const rawNavTools = DEFAULT_NAVIGATION_TOOLS.es ?? [];
    const navTools = domains.includeNavigation
      ? allowNewTab
        ? rawNavTools
        : rawNavTools.filter((t) => t.name !== 'open_tab')
      : [];

    const domTools =
      domains.includePageInteraction && hasWebPage && hasCatalog
        ? [...(DEFAULT_PAGE_INTERACTION_TOOLS.es ?? []), SUMMARIZE_PAGE_TOOL_DESCRIPTOR]
        : [];

    const userTools = domains.includeUserData ? (DEFAULT_USER_DATA_TOOLS.es ?? []) : [];
    const combined = [...userTools, ...navTools, ...domTools];
    const fallbackTools = combined.length > 0 ? combined : [...(DEFAULT_USER_DATA_TOOLS.es ?? []), ...rawNavTools];
    const maxItems = domains.isPureUserDataOrReport ? 2 : !hasWebPage && !allowNewTab && !domains.includeUserData ? 1 : 3;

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
    const domSession = this.body?.domSession as DomSession | null | undefined;
    const reqSummary = this.body?.userRequirementsSummary || 'Sin requisitos guardados aún';

    const lines: string[] = [
      `INTENCIÓN RECIBIDA DE ASSISTANT:`,
      ...(intent.domain ? [`- Dominio sugerido: ${intent.domain}`] : []),
      `- Propósito: ${intent.proposito}`,
      `- Intención: ${intent.intencion}`,
      `- Contexto: ${intent.context}`,
      ``,
      `PERFIL / REQUISITOS ACTIVOS DEL USUARIO (userData):`,
      `- ${reqSummary}`,
      ``,
      `SESIÓN DE NAVEGACIÓN (RAG):`,
      `- Estado: ${navSession?.status ?? (rawUrl ? (this.isSearchEngineUrl(rawUrl) ? 'onsearch' : 'onpage') : 'idle')} (${phaseDesc})`,
      `- Pestaña de trabajo: ${typeof workingTab === 'number' ? workingTab : 'se creará si navegas'}${typeof navSession?.windowId === 'number' ? ` | Ventana: ${navSession.windowId}` : ''}`,
      `- URL activa: ${currentUrl}`,
      ...(currentTitle ? [`- Título activo: ${currentTitle}`] : []),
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
      let fullLoadCount = 0;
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

            if (!skip && domain === 'navigation' && !allowNewTab) {
              if (name === 'open_tab' || name === 'new_tab' || name === 'open') {
                if (typeof rawArgs.url === 'string' && rawArgs.url.trim()) {
                  name = 'navigate';
                } else {
                  skip = true;
                }
              }
              if ('newTab' in rawArgs) {
                rawArgs.newTab = false;
              }
              if (FULL_LOAD_NAVIGATION_TOOLS.includes(name)) {
                fullLoadCount += 1;
                if (fullLoadCount > 1) {
                  skip = true;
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
    const userDataActions = actions.filter((a) => a.domain === 'user_data');
    let webActions = actions.filter((a) => a.domain !== 'user_data');
    const currentUrl = this.body?.currentUrl ?? '';
    const joinedIntent = `${intent.proposito ?? ''} ${intent.intencion ?? ''} ${intent.context ?? ''}`;
    const isInSearchEngine = this.isSearchEngineUrl(currentUrl);
    const isInPortal = this.isHttpUrl(currentUrl) && !isInSearchEngine;

    if (isInPortal && webActions.length > 0) {
      const catalog = this.body?.pageCatalog as PageActionCatalog | undefined;
      const hasInteractiveCatalog = Boolean(
        catalog &&
          ((catalog.clickable?.length ?? 0) > 0 ||
            (catalog.links?.length ?? 0) > 0 ||
            (catalog.actions?.length ?? 0) > 0),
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
      const wantsSearchEngine = /\b(google|buscador)\b/i.test(joinedIntent);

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

      webActions = webActions.filter((action) => {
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
      });
    } else if (isInSearchEngine) {
      const catalog = this.body?.pageCatalog as PageActionCatalog | undefined;
      const lowerIntent = joinedIntent.toLowerCase();
      const wantsOpenVisibleResult =
        /\b(abrir|abre|ábrelo|ábrela|entrar|entra|mostrar|muestra|enseñar|enséñame|ver|clic|pulsar|primero|primera|alguna|alguno|dale|listar|páginas|paginas|enlace|acceder|profundizar|ofertas|promociones|servicios)\b/i.test(
          joinedIntent,
        );
      const hasSearchOrEmpty =
        (webActions.length === 0 && wantsOpenVisibleResult) ||
        webActions.some((a) => a.name === 'search' || a.name === 'navigate');

      if (catalog?.links?.length) {
        const isSearchResultLink = (href?: string, text?: string): boolean => {
          const h = this.extractHost(href);
          const t = (text ?? '').trim();
          return (
            Boolean(h) &&
            !h.includes('google.') &&
            !h.includes('bing.') &&
            !h.includes('duckduckgo.') &&
            t.length >= 6
          );
        };
        const matchedHostLink = catalog.links.find((l) => {
          const h = this.extractHost(l.href).replace(/^www\./, '');
          const brand = h.split('.')[0] ?? '';
          return (
            isSearchResultLink(l.href, l.text) &&
            brand.length >= 3 &&
            lowerIntent.includes(brand)
          );
        });
        const findMatchingLink = (hint?: string) => {
          const normHint = (hint ?? '').trim().toLowerCase();
          return matchedHostLink
            ? matchedHostLink
            : normHint
              ? catalog.links!.find((l) => {
                  const t = (l.text ?? '').toLowerCase();
                  return (
                    isSearchResultLink(l.href, l.text) &&
                    (t.includes(normHint) || (normHint.length > 4 && t.length > 4 && normHint.includes(t)))
                  );
                })
              : catalog.links!.find((l) => isSearchResultLink(l.href, l.text));
        };

        if (hasSearchOrEmpty) {
          const visibleLink = findMatchingLink();
          const clickText = visibleLink?.text?.trim() ?? '';
          if (clickText) {
            webActions = [
              {
                callId: webActions[0]?.callId ?? `act_${Date.now()}_click`,
                domain: 'page_interaction',
                name: 'click_element',
                args: {
                  text: clickText,
                  ...(visibleLink?.href ? { selector: visibleLink.href } : {}),
                },
              },
            ];
          }
        } else {
          webActions = webActions.map((action) => {
            let nextAction = action;
            if (action.name === 'click_element') {
              const rawTextArg = typeof action.args?.text === 'string' ? action.args.text : '';
              const matchedLink = findMatchingLink(rawTextArg);
              if (matchedLink?.href) {
                nextAction = {
                  ...action,
                  args: {
                    ...action.args,
                    text: matchedLink.text?.trim() || rawTextArg,
                    selector: matchedLink.href,
                  },
                };
              }
            }
            return nextAction;
          });
        }
      }
    }

    return [...userDataActions, ...webActions];
  }

  private buildRawDomTextForSummarizer(catalog: PageActionCatalog): string {
    const parts: string[] = [];
    if (catalog.title) {
      parts.push(`Título: ${catalog.title}`);
    }
    if (catalog.texts?.length) {
      parts.push(`Textos visibles: ${catalog.texts.slice(0, 8).join(' | ')}`);
    }
    if (catalog.listings?.length) {
      const listingLines = catalog.listings
        .slice(0, 6)
        .map(
          (l, i) =>
            `${i + 1}. ${l.title}${l.price ? ` (${l.price})` : ''}${l.details ? ` - ${l.details}` : ''}`,
        );
      parts.push(`Anuncios destacados:\n${listingLines.join('\n')}`);
    }
    if (catalog.filters?.length) {
      parts.push(`Filtros disponibles: ${catalog.filters.slice(0, 8).join(', ')}`);
    }
    if (catalog.clickable?.length) {
      parts.push(`Controles interactivos: ${catalog.clickable.slice(0, 8).join(' | ')}`);
    }
    return parts.join('\n');
  }

  private buildFinalDomContext(catalog: PageActionCatalog, summarizedText?: string): string {
    const cleanSummary = (summarizedText ?? '').trim();
    const preservedListings = (catalog.listings ?? [])
      .slice(0, 5)
      .map(
        (l, i) =>
          `${i + 1}. ${l.title}${l.price ? ` (${l.price})` : ''}${l.details ? ` - ${l.details}` : ''}`,
      );
    const controlsNote =
      catalog.clickable && catalog.clickable.length > 0
        ? `Controles disponibles: ${catalog.clickable.slice(0, 6).join(' | ')}`
        : '';

    const blocks = [
      cleanSummary || (catalog.texts ?? []).slice(0, 4).join(' | ') || catalog.title || '',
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

  public override handleIntent(signal: Signal<ActionIntentPayload>): void {
    const rawIntent = this.extractPayload<ActionIntentPayload>(signal?.value);
    const resolvedPurpose = (rawIntent?.purpose ?? rawIntent?.proposito ?? rawIntent?.intencion ?? '').trim();
    const intent: ActionIntentPayload | undefined = rawIntent
      ? {
          ...rawIntent,
          purpose: resolvedPurpose,
          proposito: rawIntent.proposito ?? resolvedPurpose,
          intencion: rawIntent.intencion ?? resolvedPurpose,
          context: rawIntent.context ?? '',
        }
      : undefined;
    let patch: Partial<ActionsBody> | undefined;
    let preInspectSig: string | undefined;

    if (intent && resolvedPurpose) {
      const domains = classifyActionIntentDomains(intent);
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
            domains.includePageInteraction &&
            !domains.isPureUserDataOrReport &&
            this.isHttpUrl(currentUrl) &&
            (!cachedCatalog || cachedCatalog.url !== currentUrl);

          const workingTab = this.body?.workingTabId ?? this.body?.activeTabId ?? 'new';
          console.log(
            `[ActionsWorkflow] 1. INTENT | status=${this.body?.currentStatus ?? 'idle'} | tab=${workingTab} | sessionId=${resolvedSessionId ?? 'none'} | navId=${resolvedNavigationId ?? 'none'} | purpose="${resolvedPurpose}"`,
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
        patch = {
          ...ingestPatch,
          currentUrl: catalog.url,
          currentTitle: catalog.title ?? this.body?.currentTitle,
          currentStatus: inferNavigationStatusFromUrl(catalog.url),
          pageCatalog: catalog as unknown as Record<string, unknown>,
          pendingDomRequest: null,
          pendingDomChangedPayload: domChanged as unknown as Record<string, unknown>,
          domChangedEventId: (this.body?.domChangedEventId ?? 0) + 1,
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
      const text = `${intent.intencion ?? ''} ${intent.context ?? ''}`;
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

      const zoneTokens = (intent.context ?? '')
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
    let patch: Partial<ActionsBody> | undefined;

    if (activeIntent && payload?.text) {
      const rawActions = this.parseInferredActions(
        payload.text,
        Boolean(this.body?.allowNewTab),
      );
      const guardedActions = this.guardActionsAgainstPhase(rawActions, activeIntent);
      const actions = this.ensureRequirementsSaved(guardedActions, activeIntent);
      console.log(
        `[ActionsWorkflow] 2. PLAN | actions=${actions.map((a) => `${a.domain}:${a.name}(${JSON.stringify(a.args)})`).join(', ') || '[]'}`,
      );

      if (actions.length > 0) {
        const hasExplicitInspect = actions.some((a) => a.name === 'inspect_page');
        patch = {
          activeIntent: null,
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
        const targetTabId = this.body?.workingTabId ?? this.body?.activeTabId;
        const effectiveArgs =
          typeof targetTabId === 'number' && typeof action.args?.tabId !== 'number'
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
}

export { OffscreenActionsUca as ActionsUca };
export default OffscreenActionsUca;
