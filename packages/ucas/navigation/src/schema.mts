import { z } from 'zod';
import {
  INVALID_SEARCH_PORTAL_PLACEHOLDERS,
  NAVIGATION_DEFAULT_FALLBACK_QUERY,
  NAVIGATION_PORTAL_BRAND_HOSTS,
} from './constants.mts';

export const navigationSessionStatusSchema = z.enum(['idle', 'onsearch', 'onpage']);

export const navigationHistoryEntrySchema = z.object({
  id: z.string().min(1),
  tabId: z.number().int(),
  windowId: z.number().int().optional(),
  url: z.string().min(1),
  title: z.string().optional(),
  timestamp: z.number(),
  transition: z.enum(['navigation', 'search', 'activation', 'restoration']).optional(),
});

export const navigationTabSummarySchema = z.object({
  tabId: z.number().int(),
  windowId: z.number().int(),
  url: z.string(),
  title: z.string().optional(),
  active: z.boolean(),
  pinned: z.boolean().optional(),
  groupId: z.number().int().optional(),
  status: z.string().optional(),
});

export const navigationSessionHistoryItemSchema = z.object({
  url: z.string(),
  title: z.string(),
  timestamp: z.number(),
});

export const navigationPendingLoadSchema = z.object({
  active: z.boolean(),
  tabId: z.number().int().optional(),
  url: z.string().optional(),
  previousUrl: z.string().optional(),
  tool: z.string().optional(),
  createdNewTab: z.boolean().optional(),
  startedAt: z.number(),
});

export const navigationSessionSchema = z.object({
  sessionId: z.string().nullable().optional(),
  status: navigationSessionStatusSchema,
  tabId: z.number().int().nullable().optional(),
  windowId: z.number().int().nullable().optional(),
  url: z.string().optional(),
  title: z.string().optional(),
  domSessionId: z.string().nullable().optional(),
  history: z.array(navigationSessionHistoryItemSchema).default([]),
  openTabs: z.array(navigationTabSummarySchema).optional(),
  activeTabId: z.number().int().optional(),
  workingTabId: z.number().int().optional(),
  activeWindowId: z.number().int().optional(),
  currentUrl: z.string().optional(),
  currentTitle: z.string().optional(),
  currentDomain: z.string().optional(),
  tabStatus: z.enum(['loading', 'complete']).optional(),
  pendingNavigation: navigationPendingLoadSchema.optional(),
  openTabsCount: z.number().int(),
  historyCount: z.number().int(),
  timestamp: z.number(),
});

export const navigationErrorSchema = z.object({
  operation: z.string().min(1),
  message: z.string(),
});

export const navigationOpenedSchema = z.object({
  tabId: z.number().int(),
  windowId: z.number().int().optional(),
  url: z.string().optional(),
});

export const navigationChangedSchema = z.object({
  url: z.string(),
  title: z.string(),
  timestamp: z.number(),
  tabId: z.number().int(),
  windowId: z.number().int(),
  status: z.enum(['complete', 'left', 'closed']),
  eventType: z
    .enum(['navigated', 'tab-switched', 'tab-left', 'tab-closed', 'pip-selected'])
    .optional(),
  previousTabId: z.number().int().optional(),
  previousUrl: z.string().optional(),
  programmatic: z.boolean().optional(),
});

export const navigationGetDomSchema = z.object({
  tabId: z.number().int().optional(),
  url: z.string().optional(),
  requestId: z.string().optional(),
});

export const navigationPendingCommandSchema = z.object({
  signal: z.string().min(1),
  payload: z.record(z.string(), z.unknown()),
  sequenceId: z.number().int(),
});

export const navigationTabsResultSchema = z.object({
  tabs: z.array(navigationTabSummarySchema),
  total: z.number().int(),
});

export const navigationHistorySchema = z.object({
  history: z.array(navigationHistoryEntrySchema),
  total: z.number().int(),
});

export const navigationHistoryClearedSchema = z.object({
  cleared: z.boolean(),
  timestamp: z.number(),
});

export const navigationBodySchema = z.object({
  sessionId: z.string().nullable().optional(),
  activeTabId: z.number().int().optional(),
  activeWindowId: z.number().int().optional(),
  workingTabId: z.number().int().optional(),
  currentUrl: z.string().optional(),
  currentTitle: z.string().optional(),
  currentDomain: z.string().optional(),
  status: z.enum(['loading', 'complete']).optional(),
  history: z.array(navigationHistoryEntrySchema),
  openTabs: z.array(navigationTabSummarySchema),
  lastRecordedEntry: navigationHistoryEntrySchema.optional(),
  lastSessionSnapshot: navigationSessionSchema.optional(),
  lastNavigationChanged: navigationChangedSchema.optional(),
  lastNavigationChangedKey: z.string().optional(),
  lastTabsResult: navigationTabsResultSchema.optional(),
  tabsResultEventId: z.number().int().optional(),
  lastHistoryResult: navigationHistorySchema.optional(),
  historyResultEventId: z.number().int().optional(),
  historyClearedEventId: z.number().int().optional(),
  sessionResultEventId: z.number().int().optional(),
  pendingEngineCommand: navigationPendingCommandSchema.optional(),
  pendingWindowFocus: z
    .object({
      windowId: z.number().int(),
      sequenceId: z.number().int(),
    })
    .optional(),
  lastProcessedCallId: z.string().optional(),
  lastError: navigationErrorSchema.optional(),
  visualCaptureEventId: z.number().int().optional(),
  pendingVisualCapture: z.record(z.string(), z.unknown()).nullable().optional(),
  lastProgrammaticTabActionAt: z.number().optional(),
  lastProgrammaticTabId: z.number().int().optional(),
  isExploring: z.boolean().optional(),
  pipWindowId: z.number().int().optional(),
  pipTabId: z.number().int().optional(),
  pipWindowCreatedAt: z.number().optional(),
  lastNormalWindowId: z.number().int().optional(),
  lastFocusedWindowId: z.number().int().optional(),
  windowLifecycleSyncAt: z.number().optional(),
  windowLifecycleSyncId: z.number().optional(),
  pendingCreatedUrl: z.string().optional(),
  pendingNavigation: navigationPendingLoadSchema.optional(),
  cancelledNavigationAt: z.number().optional(),
  cancelledTabId: z.number().int().optional(),
  cancelledUrl: z.string().optional(),
  lastOpenedTab: navigationOpenedSchema.optional(),
  pendingTabAction: z
    .object({
      mode: z.enum(['create', 'update']),
      tabId: z.number().int().optional(),
      url: z.string().optional(),
      active: z.boolean(),
      pinned: z.boolean().optional(),
      sequenceId: z.number().int(),
    })
    .optional(),
});

export const navigationNavigateSchema = z.object({
  url: z.string().min(1),
  portal: z.string().optional(),
  tabId: z.number().int().optional(),
  newTab: z.boolean().optional(),
  active: z.boolean().optional(),
});

export const navigationSearchSchema = z.object({
  query: z.string().min(1),
  location: z.string().optional(),
  portal: z.string().optional(),
  engineUrl: z.string().url().optional(),
  newTab: z.boolean().optional(),
});

export const navigationBackSchema = z.object({
  tabId: z.number().int().optional(),
});

export const navigationForwardSchema = z.object({
  tabId: z.number().int().optional(),
});

export const navigationReloadSchema = z.object({
  tabId: z.number().int().optional(),
  bypassCache: z.boolean().optional(),
});

export const navigationOpenSchema = z.object({
  url: z.string().optional(),
  active: z.boolean().optional(),
  pinned: z.boolean().optional(),
});

export const navigationCloseSchema = z.object({
  tabId: z.number().int().optional(),
  query: z.string().optional(),
});

export const navigationFocusSchema = z.object({
  tabId: z.number().int().optional(),
  windowId: z.number().int().optional(),
  query: z.string().optional(),
  url: z.string().optional(),
});

export const navigationDuplicateSchema = z.object({
  tabId: z.number().int().optional(),
});

export const navigationMoveSchema = z.object({
  tabId: z.number().int().optional(),
  index: z.number().int().default(-1),
  windowId: z.number().int().optional(),
});

export const navigationGroupSchema = z.object({
  tabIds: z.array(z.number().int()).optional(),
  query: z.string().optional(),
  groupId: z.number().int().optional(),
});

export const navigationUngroupSchema = z.object({
  tabIds: z.array(z.number().int()).optional(),
});

export const navigationDiscardSchema = z.object({
  tabId: z.number().int().optional(),
});

export const navigationGetSessionSchema = z
  .object({
    timestamp: z.number().optional(),
  })
  .optional();

export const navigationGetTabsSchema = z
  .object({
    query: z.string().optional(),
    domain: z.string().optional(),
  })
  .optional();

export const navigationGetWindowsSchema = z
  .object({
    populate: z.boolean().optional(),
  })
  .optional();

export const navigationGetHistorySchema = z
  .object({
    limit: z.number().int().positive().max(200).optional(),
    query: z.string().optional(),
  })
  .optional();

export const navigationClearHistorySchema = z
  .object({
    confirm: z.boolean().optional(),
  })
  .optional();

export const navigationNavigatedSchema = z.object({
  tabId: z.number().int().optional(),
  url: z.string(),
  newTab: z.boolean().optional(),
});

export const navigationLoadedSchema = z.object({
  tabId: z.number().int(),
  windowId: z.number().int().optional(),
  url: z.string().optional(),
  title: z.string().optional(),
});

export const navigationRecordedSchema = navigationHistoryEntrySchema;

export const navigationClosedSchema = z.object({
  tabId: z.number().int(),
  windowId: z.number().int().optional(),
});

export const navigationFocusedSchema = z.object({
  tabId: z.number().int(),
  windowId: z.number().int().optional(),
});

export const navigationReloadedSchema = z.object({
  tabId: z.number().int(),
});

export const webMcpToolAnnotationsSchema = z.object({
  readOnlyHint: z.boolean().optional(),
  consequentialHint: z.boolean().optional(),
  untrustedContentHint: z.boolean().optional(),
});

export const navigationToolDefinitionSchema = z.object({
  name: z.string().min(1).describe('WebMCP tool identifier in snake_case'),
  description: z.string().min(1).describe('Concise operational description for the agent'),
  inputSchema: z.record(z.string(), z.unknown()).describe('Strict JSON Schema of input parameters (WebMCP)'),
  annotations: webMcpToolAnnotationsSchema.describe('WebMCP safety and side-effect hints'),
});

export function inferNavigationStatusFromUrl(url?: string): 'idle' | 'onsearch' | 'onpage' {
  let status: 'idle' | 'onsearch' | 'onpage' = 'idle';
  if (url && (url.startsWith('http://') || url.startsWith('https://'))) {
    const isSearch = /https?:\/\/(?:www\.)?(?:google\.|bing\.|duckduckgo\.|search\.yahoo\.)/i.test(url);
    status = isSearch ? 'onsearch' : 'onpage';
  }
  return status;
}

export function extractDomainFromUrl(url?: string): string | undefined {
  let domain: string | undefined;
  if (url && (url.startsWith('http://') || url.startsWith('https://'))) {
    try {
      domain = new URL(url).hostname.replace(/^www\./i, '').toLowerCase();
    } catch {
      domain = undefined;
    }
  }
  return domain;
}

const EXPLICIT_NEW_TAB_REGEX =
  /\b(?:nueva\s+pesta[ñn]a|otra\s+pesta[ñn]a|otras\s+pesta[ñn]as|varias\s+pesta[ñn]as|en\s+pesta[ñn]as|dos\s+pesta[ñn]as|tres\s+pesta[ñn]as|otro\s+tab|otra\s+ventana|en\s+paralelo|sin\s+cerrar\s+esta|sin\s+perder\s+(?:esta|el\s+listado|los\s+resultados)|mant[eé]n\s+esta|deja\s+esta\s+abierta|abr(?:e|ir)\s+(?:ambas|las\s+dos|los\s+dos|varias|todas)|new\s+tab|separate\s+tab)\b/i;

export function isExplicitNewTabRequest(intent?: {
  purpose?: string;
  proposito?: string;
  intencion?: string;
  context?: string;
  assistantOffer?: string;
} | null): boolean {
  const userContextOnly = (intent?.context ?? '').split('| Oferta previa')[0] ?? '';
  const joined = `${intent?.purpose ?? ''} ${intent?.proposito ?? ''} ${intent?.intencion ?? ''} ${userContextOnly}`.trim();
  return Boolean(joined) && EXPLICIT_NEW_TAB_REGEX.test(joined);
}

const CONVERSATIONAL_INTENT_REGEX =
  /^(?:comunicar|conversar|saludar|dar\s+bienvenida|bienvenida|despedir(?:se)?|agradecer|charlar|asesorar|orientar|presentar(?:se)?|resultado[_ ]navegaci[oó]n|resumir|explicar|greet|welcome)$/i;

const VAGUE_CONSULT_INTENT_REGEX =
  /^(?:consulta|consultar|informaci[oó]n|informar|obtener[_ ]informaci[oó]n|ayuda|ayudar|explorar)$/i;

const GENERIC_NON_TARGET_CONTEXT_REGEX =
  /^(?:pisos(?:\s+y\s+viviendas)?|viviendas?(?:\s+y\s+pisos)?|inmuebles?|casas?|propiedades?|hogar|opciones|b[uú]squeda|navegar[_ ]internet|internet)?$/i;

export function isConversationalNonNavigationIntent(intent?: {
  purpose?: string;
  proposito?: string;
  intencion?: string;
  context?: string;
} | null): boolean {
  const normalizedIntent = (intent?.intencion ?? intent?.purpose ?? '').trim().toLowerCase();
  const normalizedContext = (intent?.context ?? '').trim().toLowerCase();
  const isWelcomeInternetEcho = normalizedContext === 'navegar_internet';
  const isVagueConsultWithoutTarget =
    VAGUE_CONSULT_INTENT_REGEX.test(normalizedIntent) &&
    GENERIC_NON_TARGET_CONTEXT_REGEX.test(normalizedContext);
  return (
    !normalizedIntent ||
    isWelcomeInternetEcho ||
    CONVERSATIONAL_INTENT_REGEX.test(normalizedIntent) ||
    isVagueConsultWithoutTarget
  );
}

export interface NavigationTurnGroundingContext {
  userText?: string;
  goal?: string;
  context?: string;
  requirements?: Record<string, unknown>;
  navigationStatus?: string;
  needsFreshSearch?: boolean;
  visibleLinks?: Array<{ text?: string; url: string }>;
  openTabsUrls?: string[];
}

export function buildNavigationFallbackSearchQuery(
  turnContext?: NavigationTurnGroundingContext,
  droppedUrl?: string,
): string {
  const req = (turnContext?.requirements ?? {}) as {
    propertyTypes?: unknown;
    buildingType?: unknown;
    operation?: unknown;
    zones?: unknown;
    mustHave?: unknown;
  };
  const parts: string[] = [];
  if (Array.isArray(req.propertyTypes)) {
    parts.push(...req.propertyTypes.filter((v): v is string => typeof v === 'string' && v.trim().length > 0));
  }
  if (
    (req.buildingType === 'new_build' || req.operation === 'new_build') &&
    !parts.some((p) => p.toLowerCase().includes('obra nueva'))
  ) {
    parts.push('obra nueva');
  }
  if (Array.isArray(req.zones)) {
    parts.push(...req.zones.filter((v): v is string => typeof v === 'string' && v.trim().length > 0));
  }
  if (Array.isArray(req.mustHave)) {
    parts.push(...req.mustHave.slice(0, 2).filter((v): v is string => typeof v === 'string' && v.trim().length > 0));
  }

  const fromRequirements = parts.join(' ').trim();
  const fromUser = (turnContext?.userText ?? turnContext?.goal ?? '').trim();
  const fromSlug = (droppedUrl ?? '')
    .replace(/^https?:\/\/[^/]+/i, '')
    .replace(/[^a-zA-Z0-9áéíóúÁÉÍÓÚñÑüÜ]+/g, ' ')
    .trim();

  return fromRequirements || fromUser || fromSlug || NAVIGATION_DEFAULT_FALLBACK_QUERY.es;
}

export function resolvePortalLinkFromSerp(
  args: Record<string, unknown>,
  turnContext?: NavigationTurnGroundingContext,
): { text?: string; url: string } | undefined {
  let selected: { text?: string; url: string } | undefined;

  if (!turnContext?.needsFreshSearch) {
    const visibleLinks = turnContext?.visibleLinks ?? [];
    const blockedHosts = /(?:^|\.)(?:google|youtube|youtu\.be|instagram|tiktok|facebook|fb|twitter|x)\./i;
    const portalCandidates = visibleLinks.filter((link) => {
      let matched = false;
      try {
        const parsed = new URL(link.url);
        const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
        matched =
          !blockedHosts.test(host) &&
          NAVIGATION_PORTAL_BRAND_HOSTS.some((portal) => host.includes(portal)) &&
          parsed.pathname.length > 1;
      } catch {
        matched = false;
      }
      return matched;
    });

    const requestedPortal =
      typeof args.portal === 'string' ? args.portal.trim().toLowerCase() : '';

    if (requestedPortal.length >= 2) {
      selected = portalCandidates.find((link) => link.url.toLowerCase().includes(requestedPortal));
    }

    if (!selected && portalCandidates.length > 0) {
      const req = (turnContext?.requirements ?? {}) as { zones?: unknown };
      const zones = Array.isArray(req.zones)
        ? req.zones.filter((z): z is string => typeof z === 'string' && z.trim().length >= 3)
        : [];
      const normalizeZone = (z: string): string =>
        z.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      if (zones.length > 0) {
        selected = portalCandidates.find((link) => {
          const hay = normalizeZone(`${link.text ?? ''} ${link.url}`);
          return zones.some((z) => hay.includes(normalizeZone(z)));
        });
      }
    }
  }

  return selected;
}

export function sanitizeNavigationToolCall(
  tool: string,
  args: Record<string, unknown>,
  turnContext?: NavigationTurnGroundingContext,
): { tool: string; args: Record<string, unknown> } {
  let resolved = { tool, args };
  const visibleLinks = turnContext?.visibleLinks ?? [];
  const groundingText = [
    turnContext?.userText ?? '',
    turnContext?.goal ?? '',
    turnContext?.context ?? '',
    ...visibleLinks.map((link) => `${link.text ?? ''} ${link.url}`),
    ...(turnContext?.openTabsUrls ?? []),
  ]
    .join(' ')
    .toLowerCase();

  if (tool === 'search') {
    const serpPortalLink =
      turnContext?.navigationStatus === 'onsearch'
        ? resolvePortalLinkFromSerp(args, turnContext)
        : undefined;
    if (serpPortalLink) {
      resolved = { tool: 'navigate', args: { url: serpPortalLink.url } };
    } else {
      const rawPortal = typeof args.portal === 'string' ? args.portal.trim() : '';
      const lowerPortal = rawPortal.toLowerCase();
      const isValidPortal =
        rawPortal.length >= 2 &&
        !INVALID_SEARCH_PORTAL_PLACEHOLDERS.includes(lowerPortal) &&
        groundingText.includes(lowerPortal);
      if ('portal' in args && !isValidPortal) {
        const { portal: _droppedPortal, ...cleanArgs } = args;
        resolved = { tool: 'search', args: cleanArgs };
      }
    }
  } else if (tool === 'navigate' || tool === 'open_tab') {
    const candidateRaw = String(
      args.url ??
        args.targetUrl ??
        args.link ??
        args.site ??
        args.website ??
        args.portal ??
        '',
    ).trim();

    if (candidateRaw) {
      let parsedHost = '';
      let parsedBrand = '';
      let parsedPath = '';
      let parsedOrigin = '';

      try {
        const normalizedUrl = /^https?:\/\//i.test(candidateRaw)
          ? candidateRaw
          : `https://${candidateRaw}`;
        const parsedUrl = new URL(normalizedUrl);
        parsedOrigin = parsedUrl.origin;
        parsedHost = parsedUrl.hostname.replace(/^www\./i, '').toLowerCase();
        parsedBrand = parsedHost.split('.')[0] ?? '';
        parsedPath =
          parsedUrl.pathname && parsedUrl.pathname !== '/'
            ? parsedUrl.pathname.replace(/\/+$/, '').toLowerCase()
            : '';
      } catch {
        parsedHost = candidateRaw.toLowerCase();
        parsedBrand = parsedHost;
      }

      const isHostOrBrandGrounded = Boolean(
        (parsedHost && groundingText.includes(parsedHost)) ||
          (parsedBrand.length >= 3 && groundingText.includes(parsedBrand)) ||
          groundingText.includes(candidateRaw.toLowerCase()),
      );
      const isPathGrounded = !parsedPath || groundingText.includes(parsedPath);

      if (!isHostOrBrandGrounded) {
        const fallbackQuery = buildNavigationFallbackSearchQuery(turnContext, candidateRaw);
        resolved = {
          tool: 'search',
          args: {
            query: fallbackQuery,
            ...(typeof args.location === 'string' && args.location.trim()
              ? { location: args.location }
              : {}),
          },
        };
      } else if (!isPathGrounded && parsedOrigin) {
        const fallbackQuery = buildNavigationFallbackSearchQuery(turnContext, candidateRaw);
        resolved = {
          tool: 'search',
          args: {
            query: fallbackQuery,
            ...(parsedBrand.length >= 3 &&
            !INVALID_SEARCH_PORTAL_PLACEHOLDERS.includes(parsedBrand)
              ? { portal: parsedBrand }
              : {}),
          },
        };
      } else if (!parsedPath && parsedBrand.length >= 3 && visibleLinks.length > 0) {
        const exactRootMatched = visibleLinks.some(
          (link) => link.url.replace(/\/+$/, '').toLowerCase() === parsedOrigin.toLowerCase(),
        );
        const deepMatch = visibleLinks.find((link) => {
          let matchesBrand = false;
          try {
            const linkUrl = new URL(link.url);
            const linkHost = linkUrl.hostname.replace(/^www\./i, '').toLowerCase();
            matchesBrand =
              linkHost.includes(parsedBrand) &&
              Boolean(linkUrl.pathname && linkUrl.pathname !== '/');
          } catch {
            matchesBrand = false;
          }
          return matchesBrand;
        });
        if (!exactRootMatched && deepMatch) {
          resolved = {
            tool,
            args: { ...args, url: deepMatch.url },
          };
        }
      }
    } else {
      const fallbackQuery = buildNavigationFallbackSearchQuery(turnContext);
      resolved = { tool: 'search', args: { query: fallbackQuery } };
    }
  }

  return resolved;
}
