import { z } from 'zod';
import {
  ACTION_RESULT_FEEDBACK_INSTRUCTION,
  DOM_ACTION_FEEDBACK_INSTRUCTION,
  DOM_DUPLICATE_WINDOW_MS,
  DOM_ORIENT_FEEDBACK_INSTRUCTION,
  NAVIGATION_MIN_PROGRESSION_MS,
  NAVIGATION_WAIT_TIMEOUT_MS,
  PAGE_LOADING_TOOL_NAMES,
  PENDING_NAVIGATION_WAIT_INSTRUCTION,
  PIP_SELECTED_FEEDBACK_INSTRUCTION,
  RECENT_DOM_TOOL_FAILURE_WINDOW_MS,
  RECENT_DOM_TOOL_SUCCESS_WINDOW_MS,
  SERP_FEEDBACK_INSTRUCTION,
  SERP_UI_NOISE_PATTERNS,
  TAB_EVENT_FEEDBACK_INSTRUCTION,
  TOOL_FAILURE_FEEDBACK_INSTRUCTION,
  USER_ACTIVE_SPEAKING_WINDOW_MS,
  USER_RECENT_VOICE_WINDOW_MS,
} from './constants.mjs';

export const turnContextSyncPayloadSchema = z.object({
  url: z.string().optional(),
  title: z.string().optional(),
  openTabsCount: z.number().int().nonnegative().optional(),
});

export const turnContextSyncedResultSchema = z.object({
  url: z.string().optional(),
  navigationStatus: z.enum(['idle', 'onsearch', 'onpage']),
  isSearchEngine: z.boolean(),
  timestamp: z.number(),
});

export const turnContextErrorSchema = z.object({
  operation: z.string(),
  message: z.string(),
});

export const turnContextBodySchema = z.object({
  navigationUrl: z.string().optional(),
  navigationStatus: z.enum(['idle', 'onsearch', 'onpage']),
  openTabsCount: z.number().int().nonnegative().optional(),
  syncedEventId: z.number().int(),
  lastError: turnContextErrorSchema.optional(),
  errorEventId: z.number().int(),
});

export interface TurnContextLinkItem {
  text?: string;
}

export interface TurnContextFormField {
  id?: string;
  name?: string;
  type?: string;
  label?: string;
  placeholder?: string;
  value?: string;
  options?: string[];
}

export interface TurnContextImageItem {
  alt?: string;
  src?: string;
}

export interface TurnContextDomSnapshot {
  url: string;
  title?: string;
  tabId?: number;
  timestamp: number;
  forms?: TurnContextFormField[];
  links?: TurnContextLinkItem[];
  images?: TurnContextImageItem[];
  context?: string;
  source?: string;
}

export interface TurnContextCatalogSnapshot {
  url?: string;
  title?: string;
  tabId?: number;
  timestamp?: number;
  trigger?: string;
  forms?: Array<{
    id?: string;
    fields?: Array<{
      name?: string;
      type?: string;
      label?: string;
      placeholder?: string;
      value?: string;
      options?: string[];
    }>;
  }>;
  links?: Array<{ text: string }>;
  images?: Array<{ alt: string; src?: string }>;
  listings?: unknown[];
}

export interface TurnContextOpenTabItem {
  tabId?: number;
  url?: string;
  title?: string;
  active?: boolean;
}

export interface TurnContextNavigationChangedInput {
  url?: string;
  previousUrl?: string;
  title?: string;
  timestamp: number;
  tabId?: number;
  windowId?: number;
  status?: string;
  eventType?: string;
  programmatic?: boolean;
}

export interface TurnContextDomToolResultSnapshot {
  verb: string;
  success: boolean;
  detail?: Record<string, unknown>;
  timestamp: number;
}

export function isHttpUrl(url?: string): boolean {
  return Boolean(url && (url.startsWith('http://') || url.startsWith('https://')));
}

export function isSearchEngineUrl(url?: string): boolean {
  return /https?:\/\/(?:www\.)?(?:google\.|bing\.|duckduckgo\.|search\.yahoo\.)/i.test(url ?? '');
}

export function resolveNavigationStatus(url?: string): 'idle' | 'onsearch' | 'onpage' {
  let status: 'idle' | 'onsearch' | 'onpage' = 'idle';
  if (url && isHttpUrl(url)) {
    status = isSearchEngineUrl(url) ? 'onsearch' : 'onpage';
  }
  return status;
}

export function isPageLoadingTool(toolName: string): boolean {
  return PAGE_LOADING_TOOL_NAMES.includes(toolName);
}

export function formatLinkHost(href?: string): string {
  let host = '';
  if (href && isHttpUrl(href)) {
    try {
      host = new URL(href).hostname.replace(/^www\./i, '');
    } catch {
      host = '';
    }
  }
  return host;
}

export function stripRawHttpUrls(text: string): string {
  return text.replace(/https?:\/\/(?:www\.)?([^\s/"')]+)\S*/gi, '$1');
}

export function formatPageLabel(
  url?: string,
  title?: string,
  fallback: string = 'la página',
): string {
  const cleanTitle = stripRawHttpUrls(title ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 64);
  let label = cleanTitle || fallback;

  if (url && isHttpUrl(url)) {
    const host = formatLinkHost(url);
    if (isSearchEngineUrl(url)) {
      label = cleanTitle
        ? `búsqueda "${cleanTitle}" (${host || 'buscador'})`
        : `resultados de búsqueda (${host || 'buscador'})`;
    } else if (cleanTitle && host) {
      label = `"${cleanTitle}" (${host})`;
    } else {
      label = cleanTitle || host || fallback;
    }
  }

  return label;
}

export function formatActivePageSummary(
  navUrl: string,
  lastDom?: { url?: string; title?: string; links?: ReadonlyArray<{ text?: string }> },
): string {
  let summary = '';
  if (lastDom?.url && navUrl && lastDom.url === navUrl) {
    const activePageLinks = (lastDom.links ?? [])
      .map((link) => (link.text ?? '').replace(/\s+/g, ' ').trim())
      .filter(Boolean)
      .slice(0, 6);
    const cleanTitle = (lastDom.title || navUrl).replace(/\s+/g, ' ').trim().slice(0, 64);
    if (cleanTitle || activePageLinks.length > 0) {
      const linksPart =
        activePageLinks.length > 0 ? ` | Enlaces visibles: ${activePageLinks.join(' | ')}` : '';
      summary = `[PÁGINA ACTIVA]: "${cleanTitle}"${linksPart}`;
    }
  }
  return summary;
}

export function formatOpenTabsSummary(
  rawTabs: readonly TurnContextOpenTabItem[],
  activeUrl?: string,
  activeTabId?: number,
): string {
  const webTabs = rawTabs.filter((t) => isHttpUrl(t.url));
  let summary = '';
  if (webTabs.length > 0) {
    const formatted = webTabs
      .slice(0, 6)
      .map((t, idx) => {
        const tabUrl = t.url ?? '';
        const isCurrent =
          typeof activeTabId === 'number'
            ? t.tabId === activeTabId
            : Boolean(t.active || (activeUrl && tabUrl === activeUrl));
        const label = (t.title || tabUrl).replace(/\s+/g, ' ').trim().slice(0, 48);
        const host = formatLinkHost(tabUrl) || tabUrl;
        return `${isCurrent ? '[ACTIVA] ' : ''}#${idx + 1} "${label}" (${host})`;
      })
      .join(' | ');
    summary = `[PESTAÑAS ABIERTAS (${webTabs.length})]: ${formatted}`;
  }
  return summary;
}

export function extractVisibleLinkLabels(
  rawLinks: ReadonlyArray<{ text?: string }>,
  limit = 12,
): string[] {
  const seen = new Set<string>();
  const labels: string[] = [];

  for (const link of rawLinks) {
    const clean = (link?.text ?? '')
      .replace(/https?:\/\/\S+/gi, ' ')
      .replace(/\bwww\.\S+/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 90);
    const key = clean.toLowerCase();
    if (clean.length >= 2 && !seen.has(key)) {
      seen.add(key);
      labels.push(clean);
      if (labels.length >= limit) {
        break;
      }
    }
  }

  return labels;
}

export interface NavigationWaitEvaluationInput {
  pendingNavigation?: { active?: boolean; startedAt?: number; url?: string } | null;
  awaitingNavigationResult?: boolean;
  awaitingNavigationSince?: number;
  navigationUrl?: string;
}

export interface NavigationWaitState {
  waiting: boolean;
  targetLabel: string;
  url?: string;
}

export function evaluateNavigationWaitState(
  input: NavigationWaitEvaluationInput,
): NavigationWaitState {
  const now = Date.now();
  const pendingNav = input.pendingNavigation;
  const navPendingActive = Boolean(
    pendingNav?.active && now - (pendingNav.startedAt ?? 0) < NAVIGATION_WAIT_TIMEOUT_MS,
  );
  const assistantAwaiting = Boolean(
    input.awaitingNavigationResult &&
      now - (input.awaitingNavigationSince ?? 0) < NAVIGATION_WAIT_TIMEOUT_MS,
  );
  const rawUrl = pendingNav?.url ?? input.navigationUrl ?? '';
  let targetLabel = 'la página';
  if (rawUrl) {
    try {
      const parsed = new URL(rawUrl);
      targetLabel = isSearchEngineUrl(rawUrl)
        ? 'los resultados de búsqueda'
        : parsed.hostname.replace(/^www\./i, '') || 'la página';
    } catch {
      targetLabel = 'la página';
    }
  }
  return {
    waiting: navPendingActive || assistantAwaiting,
    targetLabel,
    ...(rawUrl ? { url: rawUrl } : {}),
  };
}

export function buildPendingNavigationWaitPrompt(params: {
  sessionId: string;
  userText: string;
  waitInfo: { targetLabel: string; url?: string };
}): string {
  const trimmed = stripRawHttpUrls(params.userText.trim());
  const targetHost = formatLinkHost(params.waitInfo.url);
  const instruction = PENDING_NAVIGATION_WAIT_INSTRUCTION
    .replace('{target}', params.waitInfo.targetLabel)
    .replace('{userText}', trimmed || 'intervención breve');
  return [
    `[ESPERA ACTIVA]: ${JSON.stringify({
      waitingFor: params.waitInfo.targetLabel,
      ...(targetHost ? { targetHost } : {}),
    })}`,
    `[ENTRADA DEL USUARIO DURANTE ESPERA DE CARGA]: ${trimmed}`,
    instruction,
  ].join('\n\n');
}

export interface FeedbackPromptHeaderParams {
  sessionId: string;
  goal: string;
  requirements?: Record<string, unknown>;
  navigationStatus: 'idle' | 'onsearch' | 'onpage';
  status: string;
  timestamp: number;
  compactWorkflowState?: Record<string, unknown>;
  tabsSummary?: string;
  activePageSummary?: string;
}

export function buildFeedbackContextHeader(params: FeedbackPromptHeaderParams): string {
  return [
    `[SESIÓN DE ASISTENTE]: ${JSON.stringify({
      goal: params.goal,
      ...(params.requirements && Object.keys(params.requirements).length > 0
        ? { requirements: params.requirements }
        : {}),
      navigationStatus: params.navigationStatus,
      status: params.status,
    })}`,
    ...(params.tabsSummary ? [params.tabsSummary] : []),
    ...(params.activePageSummary ? [params.activePageSummary] : []),
  ].join('\n');
}

export interface BuildDomFeedbackPromptParams {
  payload: TurnContextDomSnapshot;
  header: FeedbackPromptHeaderParams;
  openTabsCount: number;
  lastDomToolResult?: TurnContextDomToolResultSnapshot | null;
  pendingNavigationNotes?: readonly string[];
}

export function filterSearchEngineResultLabels(
  rawLinks: ReadonlyArray<{ text?: string }>,
  limit = 8,
): string[] {
  const candidates = extractVisibleLinkLabels(rawLinks, limit + 10);
  const filtered: string[] = [];

  for (const label of candidates) {
    const lower = label.toLowerCase();
    const isNoise = SERP_UI_NOISE_PATTERNS.some((noise) => lower.includes(noise));
    if (!isNoise && label.length >= 4) {
      filtered.push(label);
      if (filtered.length >= limit) {
        break;
      }
    }
  }

  return filtered;
}

export function sanitizePageContextText(rawContext: string): string {
  const cleaned = stripRawHttpUrls(rawContext)
    .replace(/^\[Página web activa:[^\n]*\n?/im, '')
    .replace(/\s*\((?:click_element|fill_input\s*\/\s*select_option|fill_input|select_option)\)/g, '')
    .trim();
  return cleaned;
}

export function buildDomFeedbackPrompt(params: BuildDomFeedbackPromptParams): string {
  const { payload, header, openTabsCount, lastDomToolResult } = params;
  const isSearchEngine = isSearchEngineUrl(payload.url);
  const contextHeader = buildFeedbackContextHeader(header);
  const hasRecentDomToolSuccess = Boolean(
    lastDomToolResult &&
      lastDomToolResult.success &&
      Date.now() - lastDomToolResult.timestamp < RECENT_DOM_TOOL_SUCCESS_WINDOW_MS,
  );
  const activeHost = formatLinkHost(payload.url);
  const sections: string[] = [
    contextHeader,
    `[RESULTADO DE NAVEGACIÓN COMPLETADO]: Se ha cargado la página "${payload.title || 'Sin título'}"${activeHost ? ` (${activeHost})` : ''}.`,
    ...(hasRecentDomToolSuccess && lastDomToolResult
      ? [
          `[RESULTADO DE HERRAMIENTA EJECUTADA]: "${lastDomToolResult.verb}" completada con éxito (${JSON.stringify(lastDomToolResult.detail ?? {})}).`,
        ]
      : []),
  ];

  if (isSearchEngine) {
    const serpResults = filterSearchEngineResultLabels(payload.links ?? [], 8);
    if (serpResults.length > 0) {
      sections.push(`Resultados reales visibles en el buscador:\n- ${serpResults.join('\n- ')}`);
    }
  } else {
    const cleanPageContext = payload.context ? sanitizePageContextText(payload.context) : '';
    if (cleanPageContext) {
      sections.push(`Contexto resumido de la página:\n${cleanPageContext}`);
    }

    if (
      payload.forms &&
      payload.forms.length > 0 &&
      !cleanPageContext.includes('- Formularios')
    ) {
      const formsList = payload.forms.slice(0, 6).map((f) => {
        const desc = f.label || f.placeholder || f.name || f.id || 'campo';
        const opts =
          f.options && f.options.length > 0 ? ` [opciones: ${f.options.slice(0, 5).join(', ')}]` : '';
        return `${desc} (${f.type ?? 'text'})${opts}`;
      });
      sections.push(`Formularios y campos disponibles:\n- ${formsList.join('\n- ')}`);
    }

    const contextAlreadyListsLinks = Boolean(
      cleanPageContext.includes('Enlaces visibles') ||
        cleanPageContext.includes('Anuncios destacados:'),
    );
    if (payload.links && payload.links.length > 0 && !contextAlreadyListsLinks) {
      const linksList = extractVisibleLinkLabels(payload.links, 8);
      if (linksList.length > 0) {
        sections.push(`Enlaces visibles destacados: ${linksList.join(' | ')}`);
      }
    }

    if (payload.images && payload.images.length > 0) {
      const imagesList = payload.images
        .slice(0, 4)
        .map((img) => img.alt ?? '')
        .filter(Boolean);
      if (imagesList.length > 0) {
        sections.push(`Imágenes visibles: ${imagesList.join(' | ')}`);
      }
    }
  }

  const waitNotes = params.pendingNavigationNotes ?? [];
  if (waitNotes.length > 0) {
    sections.push(`[NOTAS DEL USUARIO ANOTADAS DURANTE LA CARGA]: ${waitNotes.join(' | ')}`);
  }

  const multiTabHint =
    openTabsCount > 1
      ? ` Tienes ${openTabsCount} pestañas abiertas en [PESTAÑAS ABIERTAS]; si aporta valor comparar, recuérdalo brevemente o propón cambiar de pestaña.`
      : '';

  const isActionResultDom = payload.source === 'dom-action';
  const pageInstruction = isSearchEngine
    ? SERP_FEEDBACK_INSTRUCTION
    : isActionResultDom
      ? DOM_ACTION_FEEDBACK_INSTRUCTION.replace('{multiTabHint}', multiTabHint)
      : DOM_ORIENT_FEEDBACK_INSTRUCTION.replace('{multiTabHint}', multiTabHint);
  sections.push(pageInstruction);

  return sections.join('\n\n');
}

export function buildTabFocusOrClosePrompt(
  payload: TurnContextNavigationChangedInput,
  header?: FeedbackPromptHeaderParams,
): string {
  const prevLabel = formatPageLabel(payload.previousUrl, undefined, 'la pestaña anterior');
  const nextLabel = formatPageLabel(payload.url, payload.title, 'otra pestaña del navegador');
  let situation = '';
  let instruction = TAB_EVENT_FEEDBACK_INSTRUCTION;

  if (payload.eventType === 'pip-selected') {
    situation = isHttpUrl(payload.previousUrl)
      ? `El usuario ha seleccionado y enfocado la ventana flotante PiP de Nhiko mientras tenía abierta ${prevLabel}.`
      : 'El usuario ha seleccionado y enfocado la ventana flotante PiP de Nhiko.';
    instruction = PIP_SELECTED_FEEDBACK_INSTRUCTION;
  } else if (payload.status === 'closed') {
    situation = `El usuario acaba de cerrar la pestaña activa (${prevLabel}) y no queda ninguna página web abierta.`;
  } else if (payload.eventType === 'tab-closed') {
    situation = `El usuario acaba de cerrar la pestaña anterior (${prevLabel}) y el foco ha pasado a ${nextLabel}.`;
  } else if (payload.status === 'left') {
    situation = `El usuario ha salido de la pestaña activa (${prevLabel}) hacia otra pestaña del navegador.`;
  } else {
    situation = `El usuario ha cambiado manualmente el foco desde (${prevLabel}) a la pestaña ${nextLabel}.`;
  }

  return [
    ...(header ? [buildFeedbackContextHeader(header)] : []),
    `[EVENTO DE NAVEGADOR EN TIEMPO REAL]: ${situation}`,
    instruction,
  ].join('\n\n');
}

export function convertCatalogToDomPayload(
  catalog: TurnContextCatalogSnapshot,
  formattedContext: string,
): TurnContextDomSnapshot {
  return {
    url: catalog.url ?? '',
    title: catalog.title ?? '',
    tabId: catalog.tabId,
    timestamp: catalog.timestamp ?? Date.now(),
    forms: (catalog.forms ?? []).flatMap((form) =>
      (form.fields ?? []).map((f) => ({
        id: form.id,
        name: f.name,
        type: f.type,
        label: f.label,
        placeholder: f.placeholder,
        value: f.value,
        options: f.options,
      })),
    ),
    links: (catalog.links ?? []).map((l) => ({
      text: l.text,
    })),
    images: (catalog.images ?? []).map((img) => ({
      alt: img.alt,
      src: img.src,
    })),
    context: formattedContext,
    source: catalog.trigger === 'dom-action' ? 'dom-action' : 'assistant-request',
  };
}

export function buildToolOutcomeFeedbackPrompt(params: {
  header: FeedbackPromptHeaderParams;
  headerLabel: string;
  summaryText: string;
  isFailure: boolean;
}): string {
  const contextHeader = buildFeedbackContextHeader(params.header);
  return [
    contextHeader,
    `[${params.headerLabel}]: ${params.summaryText}`,
    params.isFailure ? TOOL_FAILURE_FEEDBACK_INSTRUCTION : ACTION_RESULT_FEEDBACK_INSTRUCTION,
  ].join('\n\n');
}

export function isUserVoiceRecentlyActive(
  isUserSpeaking?: boolean,
  lastUserVoiceAt?: number,
  strictSpeakingWindow: boolean = false,
): boolean {
  const now = Date.now();
  const speakingActive = strictSpeakingWindow
    ? Boolean(isUserSpeaking) && now - (lastUserVoiceAt ?? 0) < USER_ACTIVE_SPEAKING_WINDOW_MS
    : Boolean(isUserSpeaking);
  return speakingActive || now - (lastUserVoiceAt ?? 0) < USER_RECENT_VOICE_WINDOW_MS;
}

export interface EvaluateNavigationChangedParams {
  payload?: TurnContextNavigationChangedInput;
  header?: FeedbackPromptHeaderParams;
  lastSignature?: string;
  prevNavigationChanged?: TurnContextNavigationChangedInput;
  isExploring?: boolean;
  isPipClosed?: boolean;
  isSpeakingOrThinking: boolean;
  userIsActive: boolean;
  awaitingNavigationResult?: boolean;
  awaitingNavigationSince?: number;
  awaitingNavigationStartedUrl?: string;
  pendingDomRequest?: { url?: string; tabId?: number } | null;
}

export interface NavigationChangedEvaluation {
  kind: 'ignore' | 'left-or-closed' | 'complete';
  signature?: string;
  navigationUrl?: string;
  clearNavigationUrl?: boolean;
  clearCatalog?: boolean;
  appendContent?: string;
  tabPrompt?: string | null;
  queueTabPrompt?: boolean;
  domRequestPayload?: { tabId?: number; url: string; requestId: string };
}

export function evaluateNavigationChangedEvent(
  params: EvaluateNavigationChangedParams,
): NavigationChangedEvaluation {
  const payload = params.payload;
  let result: NavigationChangedEvaluation = { kind: 'ignore' };

  if (
    payload &&
    (payload.status === 'left' || payload.status === 'closed') &&
    !isHttpUrl(payload.url)
  ) {
    const signature = `${payload.tabId}|${payload.eventType ?? payload.status}|${payload.timestamp}`;
    if (signature !== params.lastSignature) {
      const isPipSelected = payload.eventType === 'pip-selected';
      const hasActivePreviousWebPage = isHttpUrl(payload.previousUrl);
      const shouldNotifyTabEvent =
        Boolean(params.isExploring) &&
        !payload.programmatic &&
        (!isPipSelected || hasActivePreviousWebPage);
      const prevLabel = formatPageLabel(payload.previousUrl, undefined, 'la pestaña web anterior');
      const exitDesc = isPipSelected
        ? `[EVENTO DE INTERFAZ: El usuario acaba de seleccionar y enfocar la ventana flotante PiP de Nhiko${hasActivePreviousWebPage ? ` mientras veía ${prevLabel}` : ''}.]`
        : payload.status === 'closed'
          ? `[EVENTO DE NAVEGADOR: El usuario ha cerrado la pestaña web activa (${prevLabel}) y no queda ninguna pestaña web activa.]`
          : `[EVENTO DE NAVEGADOR: El usuario ha salido de la pestaña activa (${prevLabel}) hacia otra pestaña interna o nueva del navegador.]`;
      const tabPrompt =
        shouldNotifyTabEvent && !params.userIsActive && !params.isPipClosed
          ? buildTabFocusOrClosePrompt(payload, params.header)
          : null;
      result = {
        kind: 'left-or-closed',
        signature,
        clearNavigationUrl: payload.status === 'closed',
        clearCatalog: !isPipSelected,
        ...(shouldNotifyTabEvent && !tabPrompt ? { appendContent: exitDesc } : {}),
        tabPrompt,
        queueTabPrompt: Boolean(tabPrompt && params.isSpeakingOrThinking),
      };
    }
  } else if (payload?.url && payload.status === 'complete' && isHttpUrl(payload.url)) {
    const signature = `${payload.tabId}|${payload.url}|${payload.timestamp}`;
    if (signature !== params.lastSignature) {
      const prev = params.prevNavigationChanged;
      const tabIdChanged = typeof prev?.tabId === 'number' && payload.tabId !== prev.tabId;
      const urlOrTabChanged =
        payload.url !== (prev?.url ?? '') || payload.tabId !== prev?.tabId;
      const elapsedSinceIntent = Date.now() - (params.awaitingNavigationSince ?? 0);
      const isAwaitingActive =
        Boolean(params.awaitingNavigationResult) && elapsedSinceIntent < NAVIGATION_WAIT_TIMEOUT_MS;
      const startedUrl = params.awaitingNavigationStartedUrl ?? '';
      const progressedFromStart =
        tabIdChanged ||
        !startedUrl ||
        payload.url !== startedUrl ||
        elapsedSinceIntent > NAVIGATION_MIN_PROGRESSION_MS;
      const alreadyRequestedForUrl =
        payload.url === (params.pendingDomRequest?.url ?? '') &&
        payload.tabId === params.pendingDomRequest?.tabId;
      const shouldRequestDom =
        isAwaitingActive && progressedFromStart && !alreadyRequestedForUrl;
      const isManualFocusOrClose =
        Boolean(params.isExploring) &&
        !shouldRequestDom &&
        !payload.programmatic &&
        (payload.eventType === 'tab-switched' || payload.eventType === 'tab-closed');
      const tabPrompt =
        isManualFocusOrClose && !params.userIsActive && !params.isPipClosed
          ? buildTabFocusOrClosePrompt(payload, params.header)
          : null;
      const shouldAppend =
        Boolean(params.isExploring) && urlOrTabChanged && !shouldRequestDom && !tabPrompt;
      const switchPrefix =
        payload.eventType === 'tab-switched'
          ? 'El usuario ha cambiado manualmente a la pestaña: '
          : payload.eventType === 'tab-closed'
            ? 'El usuario cerró la pestaña anterior; ahora está activa la pestaña: '
            : '';
      const pageLabel = formatPageLabel(payload.url, payload.title, 'página web');

      result = {
        kind: 'complete',
        signature,
        navigationUrl: payload.url,
        clearCatalog: urlOrTabChanged,
        ...(shouldAppend
          ? {
              appendContent: `[CONTEXTO DE NAVEGACIÓN ACTIVO: ${switchPrefix}${pageLabel} | tabId=${payload.tabId} | windowId=${payload.windowId} | status="complete"]`,
            }
          : {}),
        ...(shouldRequestDom
          ? {
              domRequestPayload: {
                tabId: payload.tabId,
                url: payload.url,
                requestId: `dom_req_${Date.now()}`,
              },
            }
          : {}),
        tabPrompt,
        queueTabPrompt: Boolean(tabPrompt && params.isSpeakingOrThinking),
      };
    }
  }

  return result;
}

export interface EvaluateDomUpdateParams {
  payload?: TurnContextDomSnapshot;
  lastDomSignature?: string;
  lastDomContentKey?: string;
  lastDomAt?: number;
  lastDomToolResult?: TurnContextDomToolResultSnapshot | null;
  awaitingNavigationResult?: boolean;
  assistantStatus?: string;
  isPendingNavigationTurn?: boolean;
  isUserSpeaking?: boolean;
  lastUserVoiceAt?: number;
}

export interface DomUpdateEvaluation {
  accepted: boolean;
  signature?: string;
  contentKey?: string;
  now?: number;
  syncPayload?: {
    url: string;
    markNavigateDone: boolean;
    isSearchEngine: boolean;
  };
  action?: 'append-user-active' | 'abort-wait-and-think' | 'queue-dom' | 'think-now' | 'sync-only';
  appendContent?: string;
}

export function evaluateDomUpdateEvent(params: EvaluateDomUpdateParams): DomUpdateEvaluation {
  const payload = params.payload;
  let result: DomUpdateEvaluation = { accepted: false };

  if (payload?.url && isHttpUrl(payload.url)) {
    const signature = `${payload.url}|${payload.timestamp}|${payload.context?.length ?? 0}`;
    const contentKey = `${payload.url}|${payload.context ?? ''}`;
    const now = Date.now();
    const isRecentDuplicateContent =
      contentKey === params.lastDomContentKey &&
      now - (params.lastDomAt ?? 0) < DOM_DUPLICATE_WINDOW_MS;

    if (signature !== params.lastDomSignature && !isRecentDuplicateContent) {
      const recentFailedDomTool = Boolean(
        payload.source === 'dom-action' &&
          params.lastDomToolResult &&
          !params.lastDomToolResult.success &&
          now - params.lastDomToolResult.timestamp < RECENT_DOM_TOOL_FAILURE_WINDOW_MS,
      );
      const shouldInfer =
        !recentFailedDomTool &&
        (Boolean(params.awaitingNavigationResult) ||
          payload.source === 'assistant-request' ||
          payload.source === 'dom-action');
      const isSpeakingOrThinking =
        params.assistantStatus === 'speaking' || params.assistantStatus === 'thinking';
      const userIsActive = isUserVoiceRecentlyActive(
        params.isUserSpeaking,
        params.lastUserVoiceAt,
        true,
      );
      const syncPayload = {
        url: payload.url,
        markNavigateDone: true,
        isSearchEngine: isSearchEngineUrl(payload.url),
      };

      if (shouldInfer && userIsActive) {
        const compactContext = stripRawHttpUrls(
          payload.context || payload.title || formatLinkHost(payload.url) || 'página',
        ).slice(0, 1000);
        const pageLabel = formatPageLabel(payload.url, payload.title, 'página activa');
        result = {
          accepted: true,
          signature,
          contentKey,
          now,
          syncPayload,
          action: 'append-user-active',
          appendContent: `[NUEVOS DATOS EN PÁGINA (${pageLabel})]: ${compactContext}`,
        };
      } else if (shouldInfer && isSpeakingOrThinking) {
        const isObsoletePendingWait =
          params.assistantStatus === 'thinking' && Boolean(params.isPendingNavigationTurn);
        result = {
          accepted: true,
          signature,
          contentKey,
          now,
          syncPayload,
          action: isObsoletePendingWait ? 'abort-wait-and-think' : 'queue-dom',
        };
      } else if (shouldInfer) {
        result = {
          accepted: true,
          signature,
          contentKey,
          now,
          syncPayload,
          action: 'think-now',
        };
      } else {
        result = {
          accepted: true,
          signature,
          contentKey,
          now,
          syncPayload,
          action: 'sync-only',
        };
      }
    }
  }

  return result;
}

export interface ParsedToolOutcomeDescriptor {
  accepted: boolean;
  signature?: string;
  isUserDataSignature?: boolean;
  isSilentSuccess?: boolean;
  clearPendingDispatcherCall?: boolean;
  domToolSnapshot?: TurnContextDomToolResultSnapshot;
  domain?: 'navigate' | 'interact' | 'analyze';
  tool?: string;
  success?: boolean;
  headerLabel?: string;
  summaryText?: string;
  appendContent?: string;
  clearAwaitingNav?: boolean;
}

export function evaluateMissingFiltersOutcome(params: {
  missingFilters: string[];
  availableFilters?: string[];
  navUrl?: string;
  partialApplied?: boolean;
  timestamp?: number;
}): ParsedToolOutcomeDescriptor {
  const hostLabel = formatLinkHost(params.navUrl) || 'portal';
  const missingText = params.missingFilters.join(', ');
  const availableText =
    params.availableFilters && params.availableFilters.length > 0
      ? params.availableFilters.join(', ')
      : 'ninguno específico';
  const summaryText = params.partialApplied
    ? `En ${hostLabel} se aplicaron los filtros compatibles (${availableText}), pero la página NO dispone de filtros para: ${missingText}. Explica brevemente esta limitación de la web y pregunta al usuario si prefiere revisar los resultados actuales o buscar en otra web con más filtros.`
    : `La página activa (${hostLabel}) NO dispone de filtros para: ${missingText} (solo tiene: ${availableText}). Explica brevemente al usuario que esta web no permite filtrar por esos criterios y pregúntale si prefiere aplicar solo alguno de los filtros disponibles, revisar lo que hay en pantalla o buscar en otro portal o Google.`;

  return {
    accepted: true,
    signature: `pi:missing_filters|${params.timestamp ?? Date.now()}|${missingText}`,
    domain: 'interact',
    tool: 'report_missing_filters',
    success: false,
    headerLabel: 'LÍMITE DE FILTROS EN PÁGINA',
    summaryText,
    appendContent: `[LÍMITE DE FILTROS EN PÁGINA]: ${summaryText}`,
    clearAwaitingNav: true,
  };
}

export function evaluatePageInteractionResultSignal(params: {
  payload?: {
    verb?: string;
    success?: boolean;
    detail?: Record<string, unknown>;
    timestamp?: number;
  };
  lastToolResultSignature?: string;
  navUrl?: string;
  missingFilters?: string[];
  availableFilters?: string[];
}): ParsedToolOutcomeDescriptor {
  const payload = params.payload;
  const verb = String(payload?.verb ?? '').trim();
  const ts = payload?.timestamp ?? 0;
  const success = Boolean(payload?.success);
  const signature = `pi:${verb}|${ts}|${String(success)}`;
  let result: ParsedToolOutcomeDescriptor = { accepted: false };

  if (payload && verb && verb !== 'inspect' && signature !== params.lastToolResultSignature) {
    const domToolSnapshot: TurnContextDomToolResultSnapshot = {
      verb,
      success,
      detail: payload.detail,
      timestamp: ts || Date.now(),
    };
    if (success && params.missingFilters && params.missingFilters.length > 0) {
      const missingOutcome = evaluateMissingFiltersOutcome({
        missingFilters: params.missingFilters,
        availableFilters: params.availableFilters,
        navUrl: params.navUrl,
        partialApplied: true,
        timestamp: ts || Date.now(),
      });
      result = {
        ...missingOutcome,
        signature,
        domToolSnapshot,
      };
    } else if (success) {
      result = {
        accepted: true,
        isSilentSuccess: true,
        signature,
        domToolSnapshot,
      };
    } else {
      const hostLabel = formatLinkHost(params.navUrl) || 'portal';
      const detailText = stripRawHttpUrls(JSON.stringify(payload.detail ?? {}));
      const summaryText = `La herramienta "${verb}" en la página activa (${hostLabel}) devolvió success=false sin encontrar controles compatibles para esos criterios (${detailText}).`;
      result = {
        accepted: true,
        signature,
        domToolSnapshot,
        domain: 'interact',
        tool: verb,
        success: false,
        headerLabel: `RESULTADO DE HERRAMIENTA (${verb})`,
        summaryText,
        appendContent: `[RESULTADO DE HERRAMIENTA FALLIDO (${verb})]: ${summaryText}`,
        clearAwaitingNav: true,
      };
    }
  }

  return result;
}

export function evaluateDomainErrorSignal(params: {
  error?: { operation?: string; message?: string };
  defaultOperation: string;
  signaturePrefix: string;
  domain: 'navigate' | 'interact' | 'analyze';
  headerPrefix: string;
  appendPrefix: string;
  clearAwaitingNav?: boolean;
  lastToolResultSignature?: string;
}): ParsedToolOutcomeDescriptor {
  const op = String(params.error?.operation ?? params.defaultOperation).trim();
  const msg = String(params.error?.message ?? '').trim();
  const signature = `${params.signaturePrefix}:${op}|${msg}`;
  let result: ParsedToolOutcomeDescriptor = { accepted: false };

  if (msg && signature !== params.lastToolResultSignature) {
    result = {
      accepted: true,
      signature,
      domain: params.domain,
      tool: op,
      success: false,
      headerLabel: `${params.headerPrefix} (${op})`,
      summaryText: msg,
      appendContent: `[${params.appendPrefix} (${op})]: ${msg}`,
      clearAwaitingNav: params.clearAwaitingNav,
    };
  }

  return result;
}

export function evaluateNavigationQuerySignal(params: {
  expectedTool: 'get_tabs' | 'get_history';
  activeTool?: string;
  activeCallId?: string;
  rawValue: unknown;
  signaturePrefix: string;
  headerLabel: string;
  appendPrefix: string;
  lastToolResultSignature?: string;
}): ParsedToolOutcomeDescriptor {
  let result: ParsedToolOutcomeDescriptor = { accepted: false };
  if (params.activeTool === params.expectedTool && params.rawValue) {
    const compact = stripRawHttpUrls(JSON.stringify(params.rawValue)).slice(0, 900);
    const signature = `${params.signaturePrefix}:${params.activeCallId ?? compact.length}`;
    if (signature !== params.lastToolResultSignature) {
      result = {
        accepted: true,
        clearPendingDispatcherCall: true,
        signature,
        domain: 'navigate',
        tool: params.expectedTool,
        success: true,
        headerLabel: params.headerLabel,
        summaryText: compact,
        appendContent: `[${params.appendPrefix} (${params.expectedTool})]: ${compact}`,
        clearAwaitingNav: true,
      };
    }
  }
  return result;
}

export function evaluateUserDataResultSignal(params: {
  payload?: Record<string, unknown>;
  currentWorkflowState: string;
  lastUserDataResultSignature?: string;
}): ParsedToolOutcomeDescriptor {
  const payload = params.payload;
  let result: ParsedToolOutcomeDescriptor = { accepted: false };

  if (payload && typeof payload === 'object') {
    const operation = String(
      payload.operation ?? payload.tool ?? payload.action ?? 'user_data',
    ).trim();
    const signature = `${operation}|${String(payload.callId ?? payload.timestamp ?? '')}`;
    const isBackgroundStoreTool =
      (operation === 'save_requirements' || operation === 'save_user_data') &&
      params.currentWorkflowState !== 'analize';

    if (!isBackgroundStoreTool && signature !== params.lastUserDataResultSignature) {
      const rawSummary =
        payload.summaryText ?? payload.summary ?? payload.result ?? payload.data ?? payload;
      const formatted = typeof rawSummary === 'string' ? rawSummary : JSON.stringify(rawSummary);
      const compact = stripRawHttpUrls(formatted).slice(0, 1200);
      const domain = params.currentWorkflowState === 'analize' ? 'analyze' : 'interact';
      result = {
        accepted: true,
        signature,
        isUserDataSignature: true,
        domain,
        tool: operation,
        success: true,
        headerLabel: `RESULTADO DE DATOS / RAG (${operation})`,
        summaryText: compact,
        appendContent: `[RESULTADO DE DATOS / RAG (${operation})]: ${compact}`,
      };
    }
  }

  return result;
}
