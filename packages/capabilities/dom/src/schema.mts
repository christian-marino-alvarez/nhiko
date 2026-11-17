import { z } from 'zod';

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

export const domToolDefinitionSchema = z.object({
  name: z.string().describe('Identificador de la acción DOM'),
  description: z.string().describe('Descripción del propósito operativo'),
  inputSchema: z.record(z.string(), z.unknown()).describe('Esquema JSON estricto de parámetros de entrada (WebMCP / Prompt API)'),
  parameters: z.record(z.string(), z.unknown()).describe('Parámetros esperados'),
  context: z.string().optional().describe('Contexto de la página donde aplica'),
  intention: z.string().optional().describe('Intención del usuario'),
  proposito: z.string().optional().describe('Propósito de la interacción en la página'),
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
  href: z.string(),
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

/**
 * Catálogo completo de acciones y elementos accionables descubiertos en la página web activa.
 * Este catálogo es emitido por Dom y consumido reactivamente para instruir al navegador autónomo y al asistente.
 */
export const pageActionCatalogSchema = z.object({
  url: z.string(),
  title: z.string(),
  tabId: z.number().optional(),
  summary: z.string().optional().describe('Resumen de situación de la página'),
  clickable: z.array(z.string()).default([]).describe('Botones, enlaces o chips disponibles para pulsar'),
  fillable: z.array(z.string()).default([]).describe('Campos de texto o búsqueda disponibles para rellenar'),
  filters: z.array(z.string()).default([]).describe('Filtros inmobiliarios detectados en la página'),
  links: z.array(pageLinkItemSchema).default([]).describe('Enlaces navegables visibles con su URL destino'),
  menu: z.array(pageLinkItemSchema).default([]).describe('Elementos de menú de navegación visibles'),
  forms: z.array(pageFormItemSchema).default([]).describe('Formularios y sus campos visibles'),
  images: z.array(pageImageItemSchema).default([]).describe('Imágenes visibles relevantes con descripción'),
  texts: z.array(z.string()).default([]).describe('Encabezados y textos visibles principales en la página'),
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
      lower === 'privacidad' ||
      lower === 'condiciones' ||
      lower === 'términos' ||
      lower === 'más' ||
      lowerHref.startsWith('https://accounts.google.com/') ||
      lowerHref.startsWith('https://support.google.com/') ||
      lowerHref.startsWith('https://policies.google.com/')
    );
  };

  // 1. Botones y controles pulsables
  const clickableSet = new Set<string>();
  document
    .querySelectorAll<HTMLElement>(
      'button, [role="button"], [role="tab"], input[type="button"], input[type="submit"], a.btn, a.chip, [class*="chip"], [class*="tag"], [data-testid*="filter"]',
    )
    .forEach((el) => {
      if (!isVisible(el)) return;
      const rawText =
        el instanceof HTMLInputElement
          ? el.value || el.getAttribute('aria-label') || ''
          : el.innerText || el.textContent || el.getAttribute('aria-label') || '';
      const txt = cleanText(rawText, 50);
      if (txt.length >= 2 && !isChromeNoiseLabel(txt) && !clickableSet.has(txt)) {
        clickableSet.add(txt);
      }
    });

  // 2. Enlaces visibles reales (<a href>) priorizando contenido principal antes que cabeceras/menús
  const links: Array<{ text: string; href: string }> = [];
  const seenHrefs = new Set<string>();
  const collectLinksFromSelector = (selector: string) => {
    document.querySelectorAll<HTMLAnchorElement>(selector).forEach((a) => {
      if (links.length >= 15 || !isVisible(a)) return;
      const href = a.href || '';
      if (!href.startsWith('http://') && !href.startsWith('https://')) return;
      if (href === url || href.startsWith(`${url}#`) || seenHrefs.has(href)) return;
      const heading = a.querySelector('h1, h2, h3, h4');
      const txt = cleanText(heading?.textContent || a.innerText || a.textContent || a.getAttribute('aria-label') || a.title, 90);
      if (txt.length >= 2 && !isChromeNoiseLabel(txt, href)) {
        seenHrefs.add(href);
        links.push({ text: txt, href });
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
      const lbl = document.querySelector(`label[for="${CSS.escape(id)}"]`);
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

  const fillableSet = new Set<string>();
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
      if (fields.length >= 8) return;
      if (el instanceof HTMLInputElement && el.type === 'hidden') return;
      if (!isVisible(el)) return;
      const label = resolveLabel(el) || undefined;
      const placeholder = el instanceof HTMLSelectElement ? undefined : cleanText(el.placeholder, 50) || undefined;
      const name = cleanText(el.name || el.id, 40) || undefined;
      const type = el instanceof HTMLSelectElement ? 'select' : el instanceof HTMLTextAreaElement ? 'textarea' : el.type || 'text';
      const val = cleanText(el.value, 60) || undefined;
      const options =
        el instanceof HTMLSelectElement
          ? Array.from(el.options).slice(0, 8).map((o) => cleanText(o.text, 40)).filter(Boolean)
          : undefined;
      fields.push({ name, label, placeholder, type, value: val, options });

      if (type !== 'submit' && type !== 'button' && type !== 'checkbox' && type !== 'radio') {
        const key = placeholder || label || name || 'campo de texto';
        if (key && fillableSet.size < 8) {
          fillableSet.add(key);
        }
      }
    });
    return fields;
  };

  document.querySelectorAll<HTMLFormElement>('form, [role="search"]').forEach((formEl) => {
    if (forms.length >= 5 || !isVisible(formEl)) return;
    const fields = extractFieldsFromRoot(formEl);
    if (fields.length > 0) {
      forms.push({
        id: cleanText(formEl.id || formEl.getAttribute('name'), 40) || undefined,
        action: formEl instanceof HTMLFormElement && formEl.action ? formEl.action : undefined,
        fields,
      });
    }
  });

  if (forms.length === 0) {
    const standaloneFields = extractFieldsFromRoot(document);
    if (standaloneFields.length > 0) {
      forms.push({ fields: standaloneFields });
    }
  } else if (fillableSet.size === 0) {
    extractFieldsFromRoot(document);
  }

  // 4. Imágenes visibles relevantes
  const images: Array<{ alt: string; src?: string }> = [];
  document.querySelectorAll<HTMLImageElement>('img').forEach((img) => {
    if (images.length >= 6 || !isVisible(img)) return;
    const rect = img.getBoundingClientRect();
    if (rect.width < 40 && rect.height < 40) return;
    const alt = cleanText(img.alt || img.title || img.getAttribute('aria-label'), 90);
    if (alt.length >= 3) {
      images.push({ alt, src: img.currentSrc || img.src || undefined });
    }
  });

  // 5. Textos y encabezados visibles principales
  const texts: string[] = [];
  const seenTexts = new Set<string>();
  document.querySelectorAll<HTMLElement>('h1, h2, h3, main p, article p, [role="main"] p, p').forEach((el) => {
    if (texts.length >= 10 || !isVisible(el)) return;
    const txt = cleanText(el.innerText || el.textContent, 160);
    if (txt.length >= 8 && !seenTexts.has(txt)) {
      seenTexts.add(txt);
      texts.push(txt);
    }
  });

  // 6. Filtros inmobiliarios detectados
  const clickable = Array.from(clickableSet).slice(0, 15);
  const filters: string[] = [];
  for (const text of clickable) {
    const lower = text.toLowerCase();
    if (
      lower.includes('chalet') ||
      lower.includes('piso') ||
      lower.includes('casa') ||
      lower.includes('ático') ||
      lower.includes('duplex') ||
      lower.includes('habitaci') ||
      lower.includes('dormitori') ||
      lower.includes('precio') ||
      lower.includes('filtro') ||
      lower.includes('barat') ||
      lower.includes('reciente') ||
      lower.includes('comprar') ||
      lower.includes('alquilar')
    ) {
      if (filters.length < 10) filters.push(text);
    }
  }

  // 7. Tarjetas de viviendas si existen
  const listings: Array<{ title: string; price?: string; details?: string; url?: string }> = [];
  document
    .querySelectorAll<HTMLElement>(
      '[data-testid*="card"], [data-testid*="listing"], article, [class*="item-card"], [class*="item-info"], [class*="property-card"], [class*="list-item"]',
    )
    .forEach((card) => {
      if (listings.length >= 8 || !isVisible(card)) return;
      const cardTitle = cleanText(
        card.querySelector('h2, h3, [class*="title"], a[title], a.item-link')?.textContent,
        100,
      );
      const price = cleanText(card.querySelector('[class*="price"], [class*="Price"]')?.textContent, 40) || undefined;
      const details =
        cleanText(card.querySelector('[class*="details"], [class*="features"], [class*="description"]')?.textContent, 120) ||
        undefined;
      const link = (card.querySelector('a[href]') as HTMLAnchorElement | null)?.href;
      if (cardTitle || price) {
        listings.push({ title: cardTitle || 'Inmueble', price, details, url: link });
      }
    });

  const fillable = Array.from(fillableSet).slice(0, 8);
  const actions: PageActionItem[] = [];
  clickable.slice(0, 8).forEach((btn) => {
    actions.push({
      tool: 'click_element',
      label: `Pulsar "${btn}"`,
      target: btn,
      params: { text: btn },
    });
  });
  fillable.slice(0, 4).forEach((field) => {
    actions.push({
      tool: 'fill_input',
      label: `Escribir en "${field}"`,
      target: field,
      params: { placeholder: field, value: '' },
    });
  });

  const menu: Array<{ text: string; href: string }> = [];
  const menuSeen = new Set<string>();
  document
    .querySelectorAll<HTMLElement>(
      'nav a[href], header a[href], [role="navigation"] a[href], [role="menubar"] a[href], [role="menuitem"]',
    )
    .forEach((el) => {
      if (menu.length >= 12 || !isVisible(el)) return;
      const text = cleanText(el.textContent || el.getAttribute('aria-label'), 60);
      const href = el instanceof HTMLAnchorElement ? el.href : el.getAttribute('href') || '';
      if (text && !isChromeNoiseLabel(text, href)) {
        const key = `${text}|${href}`;
        if (!menuSeen.has(key)) {
          menuSeen.add(key);
          menu.push({ text, href });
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
    .map((l) => `${l.text}|${l.href}`)
    .join(';');
  const textsKey = (catalog.texts ?? []).slice(0, 4).join('|');
  return [
    catalog.url,
    catalog.title,
    (catalog.clickable ?? []).slice(0, 12).join(','),
    (catalog.fillable ?? []).slice(0, 6).join(','),
    (catalog.filters ?? []).slice(0, 10).join(','),
    linksKey,
    textsKey,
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
      const rawSelector =
        typeof args.selector === 'string'
          ? args.selector
          : typeof args.href === 'string'
            ? args.href
            : typeof args.url === 'string'
              ? args.url
              : undefined;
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
      result = {
        callId,
        toolName: tool,
        verb: 'filter',
        payload: {
          ...tabPatch,
          propertyType: typeof args.propertyType === 'string' ? args.propertyType : (typeof args.tipo === 'string' ? args.tipo : undefined),
          location: typeof args.location === 'string' ? args.location : (typeof args.zona === 'string' ? args.zona : undefined),
          maxPrice: typeof args.maxPrice === 'number' ? args.maxPrice : (typeof args.precioMaximo === 'number' ? args.precioMaximo : undefined),
          minRooms: typeof args.minRooms === 'number' ? args.minRooms : (typeof args.habitaciones === 'number' ? args.habitaciones : undefined),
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
 * Formatea el catálogo completo de la página (textos, formularios, enlaces, imágenes, controles y viviendas)
 * para inyectarlo en el contexto del navegador autónomo y del asistente.
 */
export function formatPageCatalogForPrompt(catalog: PageActionCatalog): string {
  const parts: string[] = [
    `[Página web activa: "${catalog.title}" (${catalog.url})]`,
  ];
  if (catalog.texts && catalog.texts.length > 0) {
    parts.push(`- Textos visibles: ${catalog.texts.slice(0, 6).map((t) => `"${t}"`).join(' | ')}`);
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
  if (catalog.links && catalog.links.length > 0) {
    const linkList = catalog.links
      .slice(0, 10)
      .map((l) => `"${l.text}" -> ${l.href}`)
      .join(' | ');
    parts.push(`- Enlaces visibles (click_element / navigate): ${linkList}`);
  }
  if (catalog.clickable.length > 0) {
    const clickList = catalog.clickable.slice(0, 12).map((c) => `"${c}"`).join(', ');
    parts.push(`- Botones y controles pulsables (click_element): ${clickList}`);
  }
  if (catalog.fillable.length > 0) {
    const fillList = catalog.fillable.slice(0, 6).map((f) => `"${f}"`).join(', ');
    parts.push(`- Campos de entrada rápida (fill_input): ${fillList}`);
  }
  if (catalog.images && catalog.images.length > 0) {
    const imgList = catalog.images.slice(0, 5).map((img) => `"${img.alt}"`).join(', ');
    parts.push(`- Imágenes visibles: ${imgList}`);
  }
  if (catalog.filters.length > 0) {
    parts.push(`- Filtros disponibles (filter_page): ${catalog.filters.join(', ')}`);
  }
  if (catalog.listings.length > 0) {
    const listSummary = catalog.listings
      .slice(0, 5)
      .map((l, i) => `${i + 1}. ${l.title}${l.price ? ` - ${l.price}` : ''}${l.details ? ` (${l.details})` : ''}${l.url ? ` [${l.url}]` : ''}`)
      .join('\n  • ');
    parts.push(`- Viviendas visibles en pantalla:\n  • ${listSummary}`);
  }
  return parts.join('\n');
}

