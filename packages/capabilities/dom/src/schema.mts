import { z } from 'zod';
import {
  TRACKING_OPAQUE_PARAM_MIN_LENGTH,
  TRACKING_QUERY_PARAM_NAMES,
  TRACKING_REDIRECT_PATH_PREFIXES,
  TRACKING_URL_HOSTS,
} from './constants.mts';

export const clickInputSchema = z.object({
  selector: z.string().optional().describe('Selector CSS del elemento a pulsar'),
  text: z.string().optional().describe('Texto visible del botón o enlace a pulsar'),
  role: z.string().optional().describe('Rol ARIA del elemento (ej. button, link, checkbox)'),
  tabId: z.number().optional().describe('ID de la pestaña sobre la que actuar'),
});

export const fillInputSchema = z.object({
  selector: z.string().optional().describe('Selector CSS del input o textarea'),
  label: z.string().optional().describe('Etiqueta asociada al campo de texto'),
  placeholder: z.string().optional().describe('Texto placeholder del campo'),
  name: z.string().optional().describe('Atributo name o id del campo'),
  value: z.string().describe('Texto o valor a escribir en el campo'),
  submit: z.boolean().optional().describe('Pulsar Enter al finalizar para enviar búsquedas'),
  tabId: z.number().optional().describe('ID de la pestaña sobre la que actuar'),
});

export const selectInputSchema = z.object({
  selector: z.string().optional().describe('Selector CSS del elemento select o menú'),
  label: z.string().optional().describe('Etiqueta o nombre del selector'),
  value: z.string().describe('Valor u opción a seleccionar'),
  tabId: z.number().optional().describe('ID de la pestaña sobre la que actuar'),
});

export const filterInputSchema = z.object({
  location: z.string().optional().describe('Localidad, barrio o municipio'),
  propertyType: z.string().optional().describe('Tipo de inmueble: piso, chalet, casa adosada, ático, etc.'),
  minPrice: z.number().optional().describe('Precio mínimo en euros'),
  maxPrice: z.number().optional().describe('Precio máximo en euros'),
  minRooms: z.number().optional().describe('Número mínimo de dormitorios/habitaciones'),
  minBathrooms: z.number().optional().describe('Número mínimo de baños'),
  features: z.array(z.string()).optional().describe('Extras deseados como terraza, garaje, ascensor, piscina o trastero'),
  tabId: z.number().optional().describe('ID de la pestaña sobre la que actuar'),
});

export const inspectInputSchema = z.object({
  tabId: z.number().optional().describe('ID de la pestaña a inspeccionar'),
  maxLength: z.number().optional().describe('Longitud máxima del resumen'),
  beforeUrl: z.string().optional(),
  delayMs: z.number().optional(),
  trigger: z.enum(['inspect', 'dom-action']).optional(),
});

export const scrollInputSchema = z.object({
  direction: z.enum(['up', 'down']).default('down'),
  amount: z.number().default(500),
  selector: z.string().optional(),
  tabId: z.number().optional(),
});

export const clickResultSchema = z.object({
  success: z.boolean(),
  text: z.string().optional(),
  tag: z.string().optional(),
  url: z.string().optional(),
});

export const fillResultSchema = z.object({
  success: z.boolean(),
  field: z.string().optional(),
  value: z.string(),
  url: z.string().optional(),
});

export const selectResultSchema = z.object({
  success: z.boolean(),
  option: z.string().optional(),
  url: z.string().optional(),
});

export const filterResultSchema = z.object({
  success: z.boolean(),
  applied: z.record(z.string(), z.unknown()),
  url: z.string().optional(),
});

export const inspectResultSchema = z.object({
  url: z.string(),
  title: z.string(),
  controls: z.array(
    z.object({
      tag: z.string(),
      text: z.string(),
      type: z.string().optional(),
      placeholder: z.string().optional(),
      id: z.string().optional(),
    })
  ).default([]),
  listings: z.array(
    z.object({
      title: z.string(),
      price: z.string().optional(),
      details: z.string().optional(),
      url: z.string().optional(),
    })
  ).default([]),
});

export const domErrorSchema = z.object({
  operation: z.string(),
  message: z.string(),
});

export const domToolAnnotationsSchema = z.object({
  readOnlyHint: z.boolean().optional(),
  consequentialHint: z.boolean().optional(),
  untrustedContentHint: z.boolean().optional(),
});

export const domToolDefinitionSchema = z.object({
  name: z.string().min(1).describe('WebMCP tool identifier in snake_case'),
  description: z.string().min(1).describe('Concise operational description for the agent'),
  inputSchema: z.record(z.string(), z.unknown()).describe('Strict JSON Schema of input parameters (WebMCP)'),
  annotations: domToolAnnotationsSchema.describe('WebMCP safety and side-effect hints'),
});

export type DomToolDefinition = z.infer<typeof domToolDefinitionSchema>;

/**
 * Esquema de una acción accionable individual identificada en la página actual.
 */
export const pageActionItemSchema = z.object({
  tool: z.enum(['click_element', 'fill_input', 'select_option', 'filter_page', 'open_listing', 'scroll']),
  label: z.string().describe('Descripción breve y legible de la acción'),
  target: z.string().describe('Texto visible del botón, etiqueta de campo o valor'),
  params: z.record(z.string(), z.unknown()).describe('Parámetros preparados para ejecutar la acción'),
});

export type PageActionItem = z.infer<typeof pageActionItemSchema>;

export const pageLinkItemSchema = z.object({
  text: z.string(),
});

export const pageFormFieldSchema = z.object({
  name: z.string().optional(),
  label: z.string().optional(),
  placeholder: z.string().optional(),
  type: z.string().optional(),
  value: z.string().optional(),
  options: z.array(z.string()).optional(),
});

export const pageFormItemSchema = z.object({
  id: z.string().optional(),
  action: z.string().optional(),
  fields: z.array(pageFormFieldSchema).default([]),
});

export const pageImageItemSchema = z.object({
  alt: z.string(),
  src: z.string().optional(),
});

export const pageClickableItemSchema = z.object({
  text: z.string().optional(),
  selector: z.string().optional(),
  role: z.string().optional(),
});

export const pageFillableItemSchema = z.object({
  label: z.string().optional(),
  placeholder: z.string().optional(),
  selector: z.string().optional(),
});

export const pageFilterItemSchema = z.object({
  label: z.string().optional(),
  type: z.string().optional(),
  options: z.array(z.string()).optional(),
});

export type PageClickableItem = z.infer<typeof pageClickableItemSchema>;
export type PageFillableItem = z.infer<typeof pageFillableItemSchema>;
export type PageFilterItem = z.infer<typeof pageFilterItemSchema>;

/**
 * Catálogo completo de acciones y elementos accionables descubiertos en la página web activa.
 * Este catálogo es emitido por Dom y consumido reactivamente para instruir al navegador autónomo y al asistente.
 */
export const pageActionCatalogSchema = z.object({
  url: z.string(),
  title: z.string(),
  tabId: z.number().optional(),
  summary: z.string().optional().describe('Resumen de situación de la página'),
  clickable: z.array(pageClickableItemSchema).default([]).describe('Botones, enlaces o chips disponibles para pulsar'),
  fillable: z.array(pageFillableItemSchema).default([]).describe('Campos de texto o búsqueda disponibles para rellenar'),
  filters: z.array(pageFilterItemSchema).default([]).describe('Filtros inmobiliarios detectados en la página'),
  links: z.array(pageLinkItemSchema).default([]).describe('Enlaces navegables visibles por su texto limpio'),
  menu: z.array(pageLinkItemSchema).default([]).describe('Elementos de menú de navegación visibles'),
  forms: z.array(pageFormItemSchema).default([]).describe('Formularios y sus campos visibles'),
  images: z.array(pageImageItemSchema).default([]).describe('Imágenes visibles relevantes con descripción'),
  texts: z.array(z.string()).default([]).describe('Encabezados y textos visibles principales en la página'),
  specs: z
    .array(z.string())
    .optional()
    .describe('Características técnicas, precios, superficies, dormitorios y calidades estructuradas detectadas en la página'),
  listings: z.array(
    z.object({
      title: z.string(),
      price: z.string().optional(),
      details: z.string().optional(),
      url: z.string().optional(),
    })
  ).default([]).describe('Viviendas listadas en pantalla'),
  actions: z.array(pageActionItemSchema).default([]),
  trigger: z.enum(['inspect', 'dom-action']).optional(),
  timestamp: z.number().default(() => Date.now()),
});

export type PageActionCatalog = z.infer<typeof pageActionCatalogSchema>;

export const domHistoryActionSchema = z.object({
  callId: z.string().optional(),
  tool: z.string(),
  args: z.record(z.string(), z.unknown()).optional(),
  success: z.boolean(),
  url: z.string().optional(),
  timestamp: z.number(),
});

export const domSessionSchema = z.object({
  id: z.string(),
  tabId: z.number().int().nullable().optional(),
  url: z.string(),
  title: z.string(),
  links: z.array(pageLinkItemSchema).default([]),
  menu: z.array(pageLinkItemSchema).default([]),
  buttons: z.array(z.string()).default([]),
  forms: z.array(pageFormItemSchema).default([]),
  filters: z.array(z.string()).default([]),
  listings: z
    .array(
      z.object({
        title: z.string(),
        price: z.string().optional(),
        details: z.string().optional(),
        url: z.string().optional(),
      }),
    )
    .default([]),
  historyActions: z.array(domHistoryActionSchema).default([]),
  timestamp: z.number(),
});

export type DomHistoryAction = z.infer<typeof domHistoryActionSchema>;
export type DomSession = z.infer<typeof domSessionSchema>;

export const domChangedSchema = z.object({
  url: z.string(),
  title: z.string(),
  tabId: z.number().int().optional(),
  timestamp: z.number(),
  forms: z
    .array(
      z.object({
        id: z.string().optional(),
        name: z.string().optional(),
        type: z.string().optional(),
        label: z.string().optional(),
        placeholder: z.string().optional(),
        value: z.string().optional(),
        options: z.array(z.string()).optional(),
      }),
    )
    .default([]),
  links: z.array(pageLinkItemSchema).default([]),
  images: z.array(pageImageItemSchema).default([]),
  context: z.string(),
  source: z.enum(['assistant-request', 'dom-action']).optional(),
});

export type DomChangedPayload = z.infer<typeof domChangedSchema>;

export type DomCanonicalVerb = 'click' | 'fill' | 'select' | 'filter' | 'inspect' | 'scroll';

export interface ParsedDomAssistantCall {
  callId?: string;
  toolName: string;
  verb: DomCanonicalVerb;
  payload: Record<string, unknown>;
}

/**
 * Función autocontenida (apta para chrome.scripting.executeScript y Content Script)
 * que extrae en vivo enlaces, formularios, imágenes, textos, botones, filtros y viviendas visibles.
 */
export function extractDomCatalogInPage(): PageActionCatalog {
  const url = window.location.href;
  const title = document.title || '';

  const isVisible = (el: HTMLElement | null): boolean => {
    if (!el) return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
      return false;
    }
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  };

  const cleanText = (raw: string | null | undefined, maxLen = 120): string =>
    (raw || '').replace(/\s+/g, ' ').trim().slice(0, maxLen);

  const isCookieConsentNode = (el: HTMLElement | null): boolean =>
    Boolean(
      el?.closest(
        '#CybotCookiebotDialog, #onetrust-consent-sdk, #didomi-host, [id*="cookie" i], [class*="cookie" i], [id*="consent" i], [class*="consent" i], [aria-label*="cookie" i]',
      ),
    );

  const isChromeNoiseLabel = (txt: string, href = ''): boolean => {
    const lower = txt.toLowerCase();
    const lowerHref = href.toLowerCase();
    return (
      lower.includes('ayuda sobre la accesibilidad') ||
      lower.includes('página principal de google') ||
      lower.includes('aplicaciones de google') ||
      lower.includes('cuenta de google') ||
      lower.includes('búsqueda por voz') ||
      lower.includes('búsqueda por imágenes') ||
      lower.includes('saltar al contenido') ||
      lower.includes('skip to') ||
      lower.includes('pon tu anuncio') ||
      lower.includes('publicar anuncio') ||
      lower.includes('descarga la app') ||
      lower.includes('cookiebot') ||
      lower.includes('usercentrics') ||
      lower.includes('acerca de las cookies') ||
      lower.includes('permitir la selección') ||
      lower.includes('permitir todas') ||
      lower === 'consentimiento' ||
      lower === 'propietarios' ||
      lower === 'hipotecas' ||
      lower === 'buscas casa' ||
      lower === 'acceso usuarios' ||
      lower === 'iniciar sesión' ||
      lower === 'acceder' ||
      lower === 'español' ||
      lower === 'català' ||
      lower === 'english' ||
      lower === 'euskera' ||
      lower === 'galego' ||
      lower === 'es' ||
      lower === 'en' ||
      lower === 'fr' ||
      lower === 'de' ||
      lower === 'eu' ||
      lower === 'ca' ||
      lower === 'gl' ||
      lower === 'privacidad' ||
      lower === 'condiciones' ||
      lower === 'términos' ||
      lower === 'más' ||
      lowerHref.startsWith('https://accounts.google.com/') ||
      lowerHref.startsWith('https://support.google.com/') ||
      lowerHref.startsWith('https://policies.google.com/') ||
      lowerHref.includes('cookiebot.com') ||
      lowerHref.includes('usercentrics.')
    );
  };

  const isScrolled = window.scrollY > 120;
  const isNearViewport = (el: HTMLElement): boolean => {
    const rect = el.getBoundingClientRect();
    return rect.bottom >= -80 && rect.top <= window.innerHeight + 350;
  };
  const prioritizeViewport = <T extends HTMLElement>(nodes: T[]): T[] => {
    if (!isScrolled) return nodes;
    const near: T[] = [];
    const far: T[] = [];
    nodes.forEach((n) => (isNearViewport(n) ? near : far).push(n));
    return [...near, ...far];
  };

  const safeCssEscape = (value: string): string =>
    typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
      ? CSS.escape(value)
      : value.replace(/["\\#.:[\]()>+~=\s]/g, '\\$&');

  const buildElementSelector = (el: HTMLElement): string | undefined => {
    let selector: string | undefined;
    const tag = el.tagName.toLowerCase();
    const id = el.id?.trim();
    const nameAttr = el.getAttribute('name')?.trim();
    const testId = el.getAttribute('data-testid')?.trim();
    const ariaLabel = cleanText(el.getAttribute('aria-label'), 60);

    if (id) {
      selector = `#${safeCssEscape(id)}`;
    } else if (nameAttr) {
      selector = `${tag}[name="${safeCssEscape(nameAttr)}"]`;
    } else if (testId) {
      selector = `[data-testid="${safeCssEscape(testId)}"]`;
    } else if (ariaLabel) {
      selector = `${tag}[aria-label="${safeCssEscape(ariaLabel)}"]`;
    }
    return selector;
  };

  // 1. Botones y controles pulsables
  const clickable: PageClickableItem[] = [];
  const seenClickable = new Set<string>();
  prioritizeViewport(
    Array.from(
      document.querySelectorAll<HTMLElement>(
        'button, [role="button"], [role="tab"], input[type="button"], input[type="submit"], details > summary, [aria-expanded], a.btn, a.chip, [class*="chip"], [class*="tag"], [data-testid*="filter"]',
      ),
    ),
  ).forEach((el) => {
    if (clickable.length >= 15 || !isVisible(el) || isCookieConsentNode(el)) return;
    const rawText =
      el instanceof HTMLInputElement
        ? el.value || el.getAttribute('aria-label') || ''
        : el.innerText || el.textContent || el.getAttribute('aria-label') || '';
    const txt = cleanText(rawText, 50);
    const key = txt.toLowerCase();
    if (txt.length >= 2 && !isChromeNoiseLabel(txt) && !seenClickable.has(key)) {
      seenClickable.add(key);
      const selector = buildElementSelector(el);
      const role = cleanText(el.getAttribute('role') || el.tagName.toLowerCase(), 24) || undefined;
      clickable.push({
        text: txt,
        ...(selector ? { selector } : {}),
        ...(role ? { role } : {}),
      });
    }
  });

  // 2. Enlaces visibles reales (<a href>) priorizando contenido principal antes que cabeceras/menús
  const sanitizeExtractedHref = (rawHref: string): string | null => {
    let resolved: string | null = null;
    try {
      let candidate = new URL(rawHref);
      const host = candidate.hostname.toLowerCase();
      const path = candidate.pathname.toLowerCase();
      if (/(?:^|\.)google\./i.test(host) && path === '/url') {
        const target = candidate.searchParams.get('q') || candidate.searchParams.get('url');
        if (target && /^https?:\/\//i.test(target)) {
          candidate = new URL(target);
        }
      }
      const finalHost = candidate.hostname.toLowerCase();
      const finalPath = candidate.pathname.toLowerCase();
      const isAdHost = [
        'googleadservices.com',
        'doubleclick.net',
        'googlesyndication.com',
        'clickserve.dartsearch.net',
        'adservice.google.',
      ].some((pattern) => finalHost.includes(pattern));
      const isTrackingPath = ['/aclk', '/aclick', '/pagead/', '/l.php'].some((prefix) =>
        finalPath.startsWith(prefix),
      );
      if (!isAdHost && !isTrackingPath) {
        const trackingKeys = new Set([
          'gclid', 'gbraid', 'wbraid', 'dclid', 'fbclid', 'msclkid', 'yclid',
          'mc_cid', 'mc_eid', '_ga', '_gl', 'ved', 'ei', 'sa', 'sxsrf',
          'sca_esv', 'gs_lcrp', 'oq', 'uact', 'usg', 'sig', 'cid', 'ai',
          'ae', 'co', 'ase', 'cce', 'category', 'adurl',
        ]);
        for (const [key, value] of Array.from(candidate.searchParams.entries())) {
          const lowerKey = key.toLowerCase();
          const isOpaqueToken = value.length >= 48 && /^[A-Za-z0-9_=-]+$/.test(value);
          if (lowerKey.startsWith('utm_') || trackingKeys.has(lowerKey) || isOpaqueToken) {
            candidate.searchParams.delete(key);
          }
        }
        resolved = candidate.toString();
      }
    } catch {
      resolved = null;
    }
    return resolved;
  };

  const stripEmbeddedUrls = (raw: string | null | undefined, maxLen = 90): string =>
    cleanText(
      (raw || '')
        .replace(/https?:\/\/\S+/gi, ' ')
        .replace(/\bwww\.\S+/gi, ' ')
        .replace(/\s*›\s*\S+/g, ' '),
      maxLen,
    );

  const extractAnchorLabel = (a: HTMLAnchorElement, maxLen = 90): string => {
    const heading = a.querySelector('h1, h2, h3, h4');
    const headingTxt = stripEmbeddedUrls(heading?.textContent, maxLen);
    let label = headingTxt;
    if (!label) {
      const clone = a.cloneNode(true) as HTMLElement;
      clone.querySelectorAll('cite, script, style, svg, noscript').forEach((n) => n.remove());
      clone.querySelectorAll('div, span, p, br').forEach((n) => {
        n.prepend(' ');
      });
      label = stripEmbeddedUrls(
        clone.textContent || a.getAttribute('aria-label') || a.title,
        maxLen,
      );
    }
    return label;
  };

  const links: Array<{ text: string }> = [];
  const seenLinkTexts = new Set<string>();
  const seenHrefs = new Set<string>();
  const collectLinksFromSelector = (selector: string) => {
    prioritizeViewport(Array.from(document.querySelectorAll<HTMLAnchorElement>(selector))).forEach((a) => {
      const rawHref = a.href || '';
      const isHttpLink = rawHref.startsWith('http://') || rawHref.startsWith('https://');
      if (links.length < 15 && isHttpLink && isVisible(a) && !isCookieConsentNode(a)) {
        const cleanHref = sanitizeExtractedHref(rawHref);
        if (cleanHref && cleanHref !== url && !cleanHref.startsWith(`${url}#`) && !seenHrefs.has(cleanHref)) {
          const txt = extractAnchorLabel(a, 90);
          const normKey = txt.toLowerCase();
          if (
            txt.length >= 2 &&
            !/^(?:https?:\/\/|www\.)/i.test(txt) &&
            !isChromeNoiseLabel(txt, cleanHref) &&
            !seenLinkTexts.has(normKey)
          ) {
            seenHrefs.add(cleanHref);
            seenLinkTexts.add(normKey);
            links.push({ text: txt });
          }
        }
      }
    });
  };
  collectLinksFromSelector('main a[href], [role="main"] a[href], article a[href]');
  if (links.length < 15) {
    collectLinksFromSelector('a[href]');
  }

  // 3. Formularios, inputs y selects con labels reales
  const resolveLabel = (el: HTMLElement): string => {
    const id = el.id;
    if (id) {
      const lbl = document.querySelector(`label[for="${safeCssEscape(id)}"]`);
      const lblTxt = cleanText(lbl?.textContent, 50);
      if (lblTxt) return lblTxt;
    }
    const parentLabel = el.closest('label');
    if (parentLabel) {
      const parentTxt = cleanText(parentLabel.textContent, 50);
      if (parentTxt) return parentTxt;
    }
    return cleanText(el.getAttribute('aria-label'), 50);
  };

  const fillable: PageFillableItem[] = [];
  const seenFillable = new Set<string>();
  const forms: Array<{
    id?: string;
    action?: string;
    fields: Array<{
      name?: string;
      label?: string;
      placeholder?: string;
      type?: string;
      value?: string;
      options?: string[];
    }>;
  }> = [];

  const extractFieldsFromRoot = (root: ParentNode) => {
    const fields: Array<{
      name?: string;
      label?: string;
      placeholder?: string;
      type?: string;
      value?: string;
      options?: string[];
    }> = [];
    root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('input, textarea, select').forEach((el) => {
      const isHiddenInput = el instanceof HTMLInputElement && el.type === 'hidden';
      if (isVisible(el) && !isHiddenInput) {
        const type = el instanceof HTMLSelectElement ? 'select' : el instanceof HTMLTextAreaElement ? 'textarea' : el.type || 'text';
        const isBooleanOption = type === 'checkbox' || type === 'radio';
        const label = resolveLabel(el) || undefined;
        const placeholder = el instanceof HTMLSelectElement ? undefined : cleanText(el.placeholder, 50) || undefined;
        const name = cleanText(el.name || el.id, 40) || undefined;
        const val = cleanText(el.value, 60) || undefined;
        const options =
          el instanceof HTMLSelectElement
            ? Array.from(el.options).slice(0, 8).map((o) => cleanText(o.text, 40)).filter(Boolean)
            : undefined;
        if (!isBooleanOption && fields.length < 8) {
          fields.push({ name, label, placeholder, type, value: val, options });
        } else if (isBooleanOption && type === 'radio' && fields.length < 4) {
          fields.push({ name, label, placeholder, type, value: val, options });
        }

        if (
          (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) &&
          type !== 'submit' &&
          type !== 'button' &&
          type !== 'checkbox' &&
          type !== 'radio' &&
          fillable.length < 8
        ) {
          const legendTxt = cleanText(el.closest('fieldset')?.querySelector('legend')?.textContent, 40) || undefined;
          const fieldLabel = label || legendTxt || name;
          const fieldSelector = buildElementSelector(el);
          const dedupeKey = `${fieldSelector ?? ''}|${fieldLabel ?? ''}|${placeholder ?? ''}`;
          if ((fieldLabel || placeholder || fieldSelector) && !seenFillable.has(dedupeKey)) {
            seenFillable.add(dedupeKey);
            fillable.push({
              ...(fieldLabel ? { label: fieldLabel } : {}),
              ...(placeholder ? { placeholder } : {}),
              ...(fieldSelector ? { selector: fieldSelector } : {}),
            });
          }
        }
      }
    });
    return fields;
  };

  document.querySelectorAll<HTMLFormElement>('form, [role="search"]').forEach((formEl) => {
    if (forms.length < 5 && isVisible(formEl)) {
      const fields = extractFieldsFromRoot(formEl);
      if (fields.length > 0) {
        forms.push({
          id: cleanText(formEl.id || formEl.getAttribute('name'), 40) || undefined,
          action: formEl instanceof HTMLFormElement && formEl.action ? formEl.action : undefined,
          fields,
        });
      }
    }
  });

  if (forms.length === 0) {
    const standaloneFields = extractFieldsFromRoot(document);
    if (standaloneFields.length > 0) {
      forms.push({ fields: standaloneFields });
    }
  } else if (fillable.length === 0) {
    extractFieldsFromRoot(document);
  }

  // 4. Imágenes visibles relevantes
  const images: Array<{ alt: string; src?: string }> = [];
  document.querySelectorAll<HTMLImageElement>('img').forEach((img) => {
    if (images.length < 6 && isVisible(img)) {
      const rect = img.getBoundingClientRect();
      if (rect.width >= 40 || rect.height >= 40) {
        const alt = cleanText(img.alt || img.title || img.getAttribute('aria-label'), 90);
        if (alt.length >= 3) {
          images.push({ alt, src: img.currentSrc || img.src || undefined });
        }
      }
    }
  });

  // 5. Textos y encabezados visibles principales (manteniendo h1 primero, priorizando viewport al hacer scroll)
  const texts: string[] = [];
  const seenTexts = new Set<string>();
  const h1Nodes = Array.from(document.querySelectorAll<HTMLElement>('h1'));
  const bodyTextNodes = prioritizeViewport(
    Array.from(
      document.querySelectorAll<HTMLElement>('h2, h3, main p, article p, [role="main"] p, p'),
    ),
  );
  [...h1Nodes, ...bodyTextNodes].forEach((el) => {
    if (texts.length < 12 && isVisible(el)) {
      const txt = cleanText(el.innerText || el.textContent, 160);
      if (txt.length >= 8 && !isChromeNoiseLabel(txt) && !seenTexts.has(txt)) {
        seenTexts.add(txt);
        texts.push(txt);
      }
    }
  });

  // 6. Filtros inmobiliarios HTML5 acotados (agrupados por fieldset/grupo; omitidos en SERP de buscadores)
  const isSearchEnginePage =
    /(?:^|\.)(?:google|bing|duckduckgo)\./i.test(url) && /[?&]q=/i.test(url);
  const filters: PageFilterItem[] = [];
  const seenFilterLabels = new Set<string>();
  const pushFilterItem = (item: PageFilterItem) => {
    const labelKey = (item.label || item.type || '').trim().toLowerCase();
    if (filters.length < 14 && labelKey && !seenFilterLabels.has(labelKey)) {
      seenFilterLabels.add(labelKey);
      filters.push(item);
    }
  };
  if (!isSearchEnginePage) {
    for (const form of forms) {
      for (const fld of form.fields) {
        if (fld.type === 'select' && fld.options?.length) {
          const fldLabel = fld.label || fld.placeholder || fld.name;
          if (fldLabel) {
            pushFilterItem({
              label: fldLabel,
              type: 'select',
              options: fld.options.slice(0, 8),
            });
          }
        }
      }
    }

    const groupedControls = new Map<string, { type: string; options: string[] }>();
    const filterRoots = Array.from(
      document.querySelectorAll<HTMLElement>(
        'form, aside, [role="complementary"], [class*="filter" i], [id*="filter" i]',
      ),
    );
    const controlNodes =
      filterRoots.length > 0
        ? filterRoots.flatMap((root) =>
            Array.from(root.querySelectorAll<HTMLInputElement>('input[type="checkbox"], input[type="radio"]')),
          )
        : Array.from(document.querySelectorAll<HTMLInputElement>('input[type="checkbox"], input[type="radio"]'));
    const seenInputNodes = new Set<HTMLInputElement>();

    controlNodes.forEach((input) => {
      if (!seenInputNodes.has(input) && isVisible(input)) {
        seenInputNodes.add(input);
        const optionLabel = resolveLabel(input);
        if (optionLabel && !isChromeNoiseLabel(optionLabel)) {
          const groupContainer = input.closest('fieldset, [role="group"], [class*="filter" i], section');
          const headingEl = groupContainer?.querySelector(
            'legend, h2, h3, h4, h5, [class*="title" i], [class*="heading" i], [class*="label" i]',
          );
          const rawGroupLabel =
            cleanText(headingEl?.textContent, 40) ||
            cleanText(input.getAttribute('name'), 32) ||
            'Opciones';
          const groupLabel = rawGroupLabel.toLowerCase() === optionLabel.toLowerCase()
            ? optionLabel
            : rawGroupLabel;
          const groupType = input.type === 'radio' ? 'radio-group' : 'checkbox-group';
          const groupKey = `${groupType}:${groupLabel.toLowerCase()}`;
          const existing = groupedControls.get(groupKey);
          if (existing) {
            if (existing.options.length < 10 && !existing.options.includes(optionLabel)) {
              existing.options.push(optionLabel);
            }
          } else if (groupedControls.size < 10) {
            groupedControls.set(groupKey, { type: groupType, options: [optionLabel] });
          }
        }
      }
    });

    for (const [groupKey, groupData] of groupedControls.entries()) {
      const displayLabel = groupKey.split(':').slice(1).join(':');
      if (groupData.options.length === 1 && groupData.options[0].toLowerCase() === displayLabel) {
        pushFilterItem({ label: groupData.options[0], type: groupData.type.replace('-group', '') });
      } else {
        pushFilterItem({
          label: displayLabel.charAt(0).toUpperCase() + displayLabel.slice(1),
          type: groupData.type,
          options: groupData.options,
        });
      }
    }

    for (const item of clickable) {
      const labelText = item.text || '';
      const lower = labelText.toLowerCase();
      if (
        lower.includes('chalet') ||
        lower.includes('piso') ||
        lower.includes('casa') ||
        lower.includes('ático') ||
        lower.includes('duplex') ||
        lower.includes('obra nueva') ||
        lower.includes('habitaci') ||
        lower.includes('dormitori') ||
        lower.includes('baño') ||
        lower.includes('terraza') ||
        lower.includes('garaje') ||
        lower.includes('ascensor') ||
        lower.includes('piscina') ||
        lower.includes('precio') ||
        lower.includes('filtro') ||
        lower.includes('barat') ||
        lower.includes('reciente') ||
        lower.includes('comprar') ||
        lower.includes('alquilar')
      ) {
        pushFilterItem({
          label: labelText,
          ...(item.role ? { type: item.role } : {}),
        });
      }
    }
  }

  // 7. Tarjetas de viviendas y promociones/tipologías visibles
  const listings: Array<{ title: string; price?: string; details?: string; url?: string }> = [];
  const seenListings = new Set<string>();
  prioritizeViewport(
    Array.from(
      document.querySelectorAll<HTMLElement>(
        '[data-testid*="card"], [data-testid*="listing"], article, [class*="item-card"], [class*="item-info"], [class*="property-card"], [class*="list-item"], [class*="promocion"], [class*="promotion"], [class*="vivienda"], [class*="typolog"], [class*="tipolog"], [class*="inmueble"], [class*="estate"], table tbody tr',
      ),
    ),
  ).forEach((card) => {
    const isEligibleCard = listings.length < 8 && isVisible(card) && !isCookieConsentNode(card);
    if (isEligibleCard) {
      const isTableRow = card.tagName === 'TR';
      const rawRowText = cleanText(card.innerText || card.textContent, 140);
      const tableRowValid = !isTableRow || /(?:€|\bm²|\bm2|\bdorm|\bhab)/i.test(rawRowText);
      if (tableRowValid) {
        const cardTitle = cleanText(
          card.querySelector('h2, h3, [class*="title"], a[title], a.item-link, td')?.textContent,
          100,
        );
        const price =
          cleanText(card.querySelector('[class*="price"], [class*="Price"]')?.textContent, 40) ||
          undefined;
        const details =
          cleanText(
            card.querySelector('[class*="details"], [class*="features"], [class*="description"]')
              ?.textContent || (isTableRow ? rawRowText : ''),
            120,
          ) || undefined;
        const link = (card.querySelector('a[href]') as HTMLAnchorElement | null)?.href;
        const resolvedTitle = cardTitle || (isTableRow ? rawRowText.slice(0, 80) : '');
        const combinedSignal = `${resolvedTitle} ${price ?? ''} ${details ?? ''}`;
        const hasPropertySignal =
          Boolean(price && /\d/.test(price)) ||
          /(?:€|\bm²|\bm2|\bdorm|\bhab|\bvivienda|\bpiso|\bobra\s+nueva|\bpromoci[oó]n|\bchalet|\b[aá]tico|\bresidencial|\bhomes)/i.test(
            combinedSignal,
          );
        const isValidListing =
          hasPropertySignal &&
          resolvedTitle.length > 3 &&
          !isChromeNoiseLabel(resolvedTitle) &&
          !/info@|\b900\s+\d{2}/i.test(combinedSignal);
        if (isValidListing) {
          const dedupeKey = `${resolvedTitle.toLowerCase()}|${(price ?? '').toLowerCase()}|${link ?? ''}`;
          if (!seenListings.has(dedupeKey)) {
            seenListings.add(dedupeKey);
            listings.push({ title: resolvedTitle || 'Inmueble', price, details, url: link });
          }
        }
      }
    }
  });

  // 8. Especificaciones técnicas y calidades inmobiliarias (dt/dd, listas de calidades y resúmenes)
  const specs: string[] = [];
  const seenSpecs = new Set<string>();
  const REAL_ESTATE_SPEC_REGEX =
    /(?:€|m²|m2|\bdorm|\bhab|\bba[ñn]|\bplanta|\bgaraje|\btrastero|\bterraza|\bascensor|\bcalef|\bradiante|\baerotermia|\benerg|\bentrega|\bfinanci|\bhipoteca|\bpiscina)/i;
  const pushSpec = (rawSpec: string) => {
    if (specs.length >= 12) return;
    const cleaned = cleanText(rawSpec, 140);
    if (cleaned.length >= 10 && !isChromeNoiseLabel(cleaned) && !seenSpecs.has(cleaned.toLowerCase())) {
      seenSpecs.add(cleaned.toLowerCase());
      specs.push(cleaned);
    }
  };

  prioritizeViewport(Array.from(document.querySelectorAll<HTMLElement>('dl'))).forEach((dl) => {
    if (specs.length >= 12 || !isVisible(dl)) return;
    dl.querySelectorAll<HTMLElement>('dt').forEach((dt) => {
      if (specs.length >= 12 || !isVisible(dt)) return;
      const dd = dt.nextElementSibling;
      const k = cleanText(dt.textContent, 45);
      const v = dd && dd.tagName === 'DD' ? cleanText(dd.textContent, 85) : '';
      if (k && v) {
        pushSpec(`${k}: ${v}`);
      }
    });
  });

  prioritizeViewport(
    Array.from(
      document.querySelectorAll<HTMLElement>(
        '[class*="feature"] li, [class*="detail"] li, [class*="spec"] li, [class*="calidad"] li, [class*="equip"] li, [class*="charact"] li',
      ),
    ),
  ).forEach((li) => {
    if (specs.length >= 12 || !isVisible(li)) return;
    pushSpec(li.innerText || li.textContent || '');
  });

  prioritizeViewport(
    Array.from(document.querySelectorAll<HTMLElement>('main ul li, article ul li')),
  ).forEach((li) => {
    if (specs.length >= 12 || !isVisible(li)) return;
    const raw = cleanText(li.innerText || li.textContent, 140);
    if (REAL_ESTATE_SPEC_REGEX.test(raw)) {
      pushSpec(raw);
    }
  });

  prioritizeViewport(
    Array.from(
      document.querySelectorAll<HTMLElement>(
        '[class*="summary"], [class*="highlight"], [class*="price"], [class*="Price"], [class*="feat"], [class*="data"]',
      ),
    ),
  ).forEach((block) => {
    if (specs.length >= 12 || !isVisible(block)) return;
    const raw = cleanText(block.innerText || block.textContent, 140);
    if (raw.length <= 140 && REAL_ESTATE_SPEC_REGEX.test(raw)) {
      pushSpec(raw);
    }
  });

  const actions: PageActionItem[] = [];
  clickable.slice(0, 8).forEach((btn) => {
    const labelTarget = btn.text || btn.selector || 'botón';
    actions.push({
      tool: 'click_element',
      label: `Pulsar "${labelTarget}"`,
      target: labelTarget,
      params: {
        ...(btn.text ? { text: btn.text } : {}),
        ...(btn.selector ? { selector: btn.selector } : {}),
        ...(btn.role ? { role: btn.role } : {}),
      },
    });
  });
  fillable.slice(0, 4).forEach((field) => {
    const labelTarget = field.placeholder || field.label || field.selector || 'campo';
    actions.push({
      tool: 'fill_input',
      label: `Escribir en "${labelTarget}"`,
      target: labelTarget,
      params: {
        ...(field.placeholder ? { placeholder: field.placeholder } : {}),
        ...(field.label ? { label: field.label } : {}),
        ...(field.selector ? { selector: field.selector } : {}),
        value: '',
      },
    });
  });

  const menu: Array<{ text: string }> = [];
  const menuSeen = new Set<string>();
  document
    .querySelectorAll<HTMLElement>(
      'nav a[href], header a[href], [role="navigation"] a[href], [role="menubar"] a[href], [role="menuitem"]',
    )
    .forEach((el) => {
      if (menu.length < 12 && isVisible(el)) {
        const text = stripEmbeddedUrls(el.textContent || el.getAttribute('aria-label'), 60);
        const rawHref = el instanceof HTMLAnchorElement ? el.href : el.getAttribute('href') || '';
        const key = text.toLowerCase();
        if (text && !isChromeNoiseLabel(text, rawHref) && !menuSeen.has(key)) {
          menuSeen.add(key);
          menu.push({ text });
        }
      }
    });

  return {
    url,
    title,
    clickable,
    fillable,
    filters,
    links,
    menu,
    forms,
    images,
    texts,
    specs,
    listings,
    actions,
    timestamp: Date.now(),
  };
}

/**
 * Genera una firma estructural estable del catálogo de página (excluyendo `timestamp`)
 * para evitar publicaciones e inyecciones redundantes en Session Storage o LLM.
 */
export function buildDomCatalogSignature(catalog: PageActionCatalog): string {
  const listingsKey = (catalog.listings ?? [])
    .slice(0, 5)
    .map((l) => `${l.title}|${l.price ?? ''}|${l.url ?? ''}`)
    .join(';');
  const linksKey = (catalog.links ?? [])
    .slice(0, 6)
    .map((l) => l.text)
    .join(';');
  const textsKey = (catalog.texts ?? []).slice(0, 4).join('|');
  const specsKey = (catalog.specs ?? []).slice(0, 4).join('|');
  return [
    catalog.url,
    catalog.title,
    (catalog.clickable ?? [])
      .slice(0, 12)
      .map((c) => `${c.text ?? ''}|${c.selector ?? ''}`)
      .join(','),
    (catalog.fillable ?? [])
      .slice(0, 6)
      .map((f) => `${f.label ?? ''}|${f.placeholder ?? ''}|${f.selector ?? ''}`)
      .join(','),
    (catalog.filters ?? [])
      .slice(0, 10)
      .map((f) => `${f.label ?? ''}|${f.type ?? ''}`)
      .join(','),
    linksKey,
    textsKey,
    specsKey,
    String(catalog.forms?.length ?? 0),
    String(catalog.images?.length ?? 0),
    listingsKey,
  ].join('||');
}

/**
 * Decodifica y valida que una llamada `assistant.call` pertenezca al dominio DOM.
 * Ignora herramientas ajenas (como `search` o `navigate`) para evitar evaluaciones duplicadas o ruido.
 */
export function parseDomAssistantCall(rawPayload: unknown): ParsedDomAssistantCall | undefined {
  let result: ParsedDomAssistantCall | undefined;

  if (rawPayload && typeof rawPayload === 'object') {
    const payload = rawPayload as Record<string, unknown>;
    const tool = String(payload.name || payload.tool || '').toLowerCase().trim();
    const args = ((payload.args || payload.arguments || payload.params || {}) as Record<string, unknown>);
    const callId = typeof payload.callId === 'string' && payload.callId.trim() ? payload.callId.trim() : undefined;
    const tabId = typeof args.tabId === 'number' && args.tabId > 0 ? args.tabId : undefined;
    const tabPatch = tabId ? { tabId } : {};

    if (tool === 'click_element' || tool === 'click' || tool === 'press') {
      const rawSelector = typeof args.selector === 'string' ? args.selector : undefined;
      result = {
        callId,
        toolName: tool,
        verb: 'click',
        payload: {
          ...tabPatch,
          selector: rawSelector,
          text: typeof args.text === 'string' ? args.text : (typeof args.element === 'string' ? args.element : undefined),
          role: typeof args.role === 'string' ? args.role : undefined,
        },
      };
    } else if (tool === 'fill_input' || tool === 'fill' || tool === 'type_text' || tool === 'enter_text') {
      result = {
        callId,
        toolName: tool,
        verb: 'fill',
        payload: {
          ...tabPatch,
          value: String(args.value || args.text || ''),
          selector: typeof args.selector === 'string' ? args.selector : undefined,
          placeholder: typeof args.placeholder === 'string' ? args.placeholder : undefined,
          label: typeof args.label === 'string' ? args.label : undefined,
          name: typeof args.name === 'string' ? args.name : undefined,
          submit: typeof args.submit === 'boolean' ? args.submit : undefined,
        },
      };
    } else if (tool === 'select_option' || tool === 'select') {
      result = {
        callId,
        toolName: tool,
        verb: 'select',
        payload: {
          ...tabPatch,
          value: String(args.value || args.option || ''),
          selector: typeof args.selector === 'string' ? args.selector : undefined,
        },
      };
    } else if (tool === 'filter_page' || tool === 'filter_properties' || tool === 'filter') {
      const rawFeatures = Array.isArray(args.features)
        ? args.features
        : Array.isArray(args.mustHave)
          ? args.mustHave
          : Array.isArray(args.extras)
            ? args.extras
            : undefined;
      result = {
        callId,
        toolName: tool,
        verb: 'filter',
        payload: {
          ...tabPatch,
          propertyType: typeof args.propertyType === 'string' ? args.propertyType : (typeof args.tipo === 'string' ? args.tipo : undefined),
          location: typeof args.location === 'string' ? args.location : (typeof args.zona === 'string' ? args.zona : undefined),
          minPrice: typeof args.minPrice === 'number' ? args.minPrice : (typeof args.precioMinimo === 'number' ? args.precioMinimo : undefined),
          maxPrice: typeof args.maxPrice === 'number' ? args.maxPrice : (typeof args.precioMaximo === 'number' ? args.precioMaximo : undefined),
          minRooms: typeof args.minRooms === 'number' ? args.minRooms : (typeof args.habitaciones === 'number' ? args.habitaciones : undefined),
          minBathrooms: typeof args.minBathrooms === 'number' ? args.minBathrooms : (typeof args.banos === 'number' ? args.banos : undefined),
          ...(rawFeatures
            ? { features: rawFeatures.filter((v): v is string => typeof v === 'string' && v.trim().length > 0) }
            : {}),
        },
      };
    } else if (tool === 'inspect_page' || tool === 'inspect_dom' || tool === 'read_page') {
      result = {
        callId,
        toolName: tool,
        verb: 'inspect',
        payload: {
          ...tabPatch,
        },
      };
    } else if (tool === 'scroll_page' || tool === 'scroll') {
      result = {
        callId,
        toolName: tool,
        verb: 'scroll',
        payload: {
          ...tabPatch,
          direction: args.direction === 'up' ? 'up' : 'down',
          amount: typeof args.amount === 'number' ? args.amount : 500,
        },
      };
    }
  }

  return result;
}

/**
 * Descarta URLs de tracking publicitario/redirección pura y elimina parámetros de
 * atribución o tokens opacos largos antes de inyectar enlaces al contexto del LLM.
 */
export function sanitizeNonTrackingUrl(rawHref: string): string | null {
  let sanitized: string | null = null;
  if (rawHref && /^https?:\/\//i.test(rawHref)) {
    try {
      let candidate = new URL(rawHref);
      const host = candidate.hostname.toLowerCase();
      const path = candidate.pathname.toLowerCase();
      if (/(?:^|\.)google\./i.test(host) && path === '/url') {
        const target = candidate.searchParams.get('q') || candidate.searchParams.get('url');
        if (target && /^https?:\/\//i.test(target)) {
          candidate = new URL(target);
        }
      }
      const finalHost = candidate.hostname.toLowerCase();
      const finalPath = candidate.pathname.toLowerCase();
      const isTrackingHost = TRACKING_URL_HOSTS.some((pattern) => finalHost.includes(pattern));
      const isTrackingPath = TRACKING_REDIRECT_PATH_PREFIXES.some((prefix) =>
        finalPath.startsWith(prefix),
      );
      if (!isTrackingHost && !isTrackingPath) {
        const trackingKeys = new Set(TRACKING_QUERY_PARAM_NAMES);
        for (const [key, value] of Array.from(candidate.searchParams.entries())) {
          const lowerKey = key.toLowerCase();
          const isOpaqueToken =
            value.length >= TRACKING_OPAQUE_PARAM_MIN_LENGTH &&
            /^[A-Za-z0-9_=-]+$/.test(value);
          if (lowerKey.startsWith('utm_') || trackingKeys.has(lowerKey) || isOpaqueToken) {
            candidate.searchParams.delete(key);
          }
        }
        sanitized = candidate.toString();
      }
    } catch {
      sanitized = null;
    }
  }
  return sanitized;
}

function extractUrlHost(rawHref?: string): string {
  let host = '';
  if (rawHref && /^https?:\/\//i.test(rawHref)) {
    try {
      host = new URL(rawHref).hostname.replace(/^www\./i, '');
    } catch {
      host = '';
    }
  }
  return host;
}

/**
 * Formatea el catálogo completo de la página (textos, formularios, enlaces, imágenes, controles y viviendas)
 * para inyectarlo en el contexto del navegador autónomo y del asistente sin exponer URLs crudas al LLM.
 */
export function formatPageCatalogForPrompt(catalog: PageActionCatalog): string {
  const isSearchEngine =
    /(?:^|\.)(?:google|bing|duckduckgo)\./i.test(catalog.url) &&
    /[?&]q=/i.test(catalog.url);
  let isRootHome = false;
  try {
    const parsedCatalogUrl = new URL(catalog.url);
    isRootHome = !parsedCatalogUrl.pathname || parsedCatalogUrl.pathname === '/';
  } catch {
    isRootHome = false;
  }
  const hasPricedListing = catalog.listings.some(
    (item) => Boolean(item.price && /\d/.test(item.price)),
  );
  const pageKind = isSearchEngine
    ? 'search-results (buscador)'
    : isRootHome && !hasPricedListing
      ? 'portal-home (portada con buscador y filtros, aún sin listado de viviendas)'
      : catalog.listings.length >= 2
        ? 'listing-grid (listado de resultados)'
        : (catalog.specs?.length ?? 0) > 0
          ? 'property-detail (ficha o detalle)'
          : 'generic (página general)';

  const activeHost = extractUrlHost(catalog.url);
  const parts: string[] = [
    `[Página web activa: "${catalog.title}"${activeHost ? ` (${activeHost})` : ''}]`,
    `- Tipo de página HTML5: ${pageKind}`,
  ];
  if (catalog.filters.length > 0) {
    const filterList = catalog.filters
      .map((f) => {
        const name = f.label || f.type || 'filtro';
        const opts = f.options && f.options.length > 0 ? ` [${f.options.slice(0, 8).join(', ')}]` : '';
        return `${name}${opts}`;
      })
      .filter(Boolean);
    if (filterList.length > 0) {
      parts.push(`- Filtros disponibles (filter_page): ${filterList.join(', ')}`);
    }
  }
  if (catalog.forms && catalog.forms.length > 0) {
    const formDesc = catalog.forms
      .slice(0, 3)
      .map((f, idx) => {
        const fieldsDesc = f.fields
          .slice(0, 6)
          .map((fld) => {
            const label = fld.placeholder || fld.label || fld.name || fld.type || 'campo';
            const opts = fld.options && fld.options.length > 0 ? ` [${fld.options.slice(0, 5).join(', ')}]` : '';
            return `${label} (${fld.type ?? 'text'})${opts}`;
          })
          .join(', ');
        return `Form ${idx + 1}: ${fieldsDesc}`;
      })
      .join(' ; ');
    parts.push(`- Formularios (fill_input / select_option): ${formDesc}`);
  }
  if (catalog.listings.length > 0) {
    const listSummary = catalog.listings
      .slice(0, 6)
      .map(
        (l, i) =>
          `#${i + 1}. ${l.title}${l.price ? ` | Precio: ${l.price}` : ''}${l.details ? ` | Detalles: ${l.details}` : ''}`,
      )
      .join('\n  • ');
    parts.push(`- Entidades agrupadas (NO mezclar atributos entre números):\n  • ${listSummary}`);
  }
  if (catalog.texts && catalog.texts.length > 0) {
    parts.push(`- Encabezados y textos visibles: ${catalog.texts.slice(0, 5).map((t) => `"${t}"`).join(' | ')}`);
  }
  if (catalog.specs && catalog.specs.length > 0 && catalog.listings.length < 2) {
    parts.push(`- Datos técnicos y calidades visibles: ${catalog.specs.slice(0, 10).join(' | ')}`);
  }
  const listingTitles = new Set(
    catalog.listings
      .map((l) => l.title.trim().toLowerCase())
      .filter(Boolean),
  );
  const extraLinks = (catalog.links ?? [])
    .map((l) => l.text.trim())
    .filter((txt) => txt.length > 0 && !listingTitles.has(txt.toLowerCase()));
  if (extraLinks.length > 0) {
    const linkList = extraLinks
      .slice(0, 8)
      .map((txt) => `"${txt}"`)
      .join(' | ');
    parts.push(`- Enlaces visibles (click_element): ${linkList}`);
  }
  if (catalog.clickable.length > 0) {
    const clickList = catalog.clickable
      .slice(0, 10)
      .map((c) => c.text || c.selector)
      .filter(Boolean)
      .map((c) => `"${c}"`)
      .join(', ');
    if (clickList) {
      parts.push(`- Botones y controles pulsables (click_element): ${clickList}`);
    }
  }
  if (catalog.fillable.length > 0) {
    const fillList = catalog.fillable
      .slice(0, 6)
      .map((f) => {
        const desc = f.label && f.placeholder && f.label !== f.placeholder
          ? `${f.label} (${f.placeholder})`
          : f.placeholder || f.label || f.selector || '';
        return desc ? `"${desc}"` : '';
      })
      .filter(Boolean)
      .join(', ');
    if (fillList) {
      parts.push(`- Campos de entrada rápida (fill_input): ${fillList}`);
    }
  }
  return parts.join('\n');
}

