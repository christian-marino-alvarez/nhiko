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
});

export const fillResultSchema = z.object({
  success: z.boolean(),
  field: z.string().optional(),
  value: z.string(),
});

export const selectResultSchema = z.object({
  success: z.boolean(),
  option: z.string().optional(),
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

/**
 * Catálogo completo de acciones y elementos accionables descubiertos en la página web activa.
 * Este catálogo es emitido por Dom y consumido reactivamente por Assistant para instruir a Gemini Nano.
 */
export const pageActionCatalogSchema = z.object({
  url: z.string(),
  title: z.string(),
  tabId: z.number().optional(),
  summary: z.string().optional().describe('Resumen de situación de la página'),
  clickable: z.array(z.string()).default([]).describe('Botones, enlaces o chips disponibles para pulsar'),
  fillable: z.array(z.string()).default([]).describe('Campos de texto o búsqueda disponibles para rellenar'),
  filters: z.array(z.string()).default([]).describe('Filtros inmobiliarios detectados en la página'),
  listings: z.array(
    z.object({
      title: z.string(),
      price: z.string().optional(),
      details: z.string().optional(),
      url: z.string().optional(),
    })
  ).default([]).describe('Viviendas listadas en pantalla'),
  actions: z.array(pageActionItemSchema).default([]),
  timestamp: z.number().default(() => Date.now()),
});

export type PageActionCatalog = z.infer<typeof pageActionCatalogSchema>;

export type DomCanonicalVerb = 'click' | 'fill' | 'select' | 'filter' | 'inspect' | 'scroll';

export interface ParsedDomAssistantCall {
  callId?: string;
  toolName: string;
  verb: DomCanonicalVerb;
  payload: Record<string, unknown>;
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
  return [
    catalog.url,
    catalog.title,
    (catalog.clickable ?? []).slice(0, 12).join(','),
    (catalog.fillable ?? []).slice(0, 6).join(','),
    (catalog.filters ?? []).slice(0, 10).join(','),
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

    if (tool === 'click_element' || tool === 'click' || tool === 'press') {
      result = {
        callId,
        toolName: tool,
        verb: 'click',
        payload: {
          selector: typeof args.selector === 'string' ? args.selector : undefined,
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
          value: String(args.value || args.text || ''),
          selector: typeof args.selector === 'string' ? args.selector : undefined,
          placeholder: typeof args.placeholder === 'string' ? args.placeholder : undefined,
          label: typeof args.label === 'string' ? args.label : undefined,
          name: typeof args.name === 'string' ? args.name : undefined,
        },
      };
    } else if (tool === 'select_option' || tool === 'select') {
      result = {
        callId,
        toolName: tool,
        verb: 'select',
        payload: {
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
        payload: {},
      };
    } else if (tool === 'scroll_page' || tool === 'scroll') {
      result = {
        callId,
        toolName: tool,
        verb: 'scroll',
        payload: {
          direction: args.direction === 'up' ? 'up' : 'down',
          amount: typeof args.amount === 'number' ? args.amount : 500,
        },
      };
    }
  }

  return result;
}

/**
 * Formatea el catálogo de acciones de la página para inyectarlo en el contexto cognitivo del LLM.
 */
export function formatPageCatalogForPrompt(catalog: PageActionCatalog): string {
  const parts: string[] = [
    `[Página web activa: "${catalog.title}" (${catalog.url})]`,
  ];
  if (catalog.clickable.length > 0) {
    const clickList = catalog.clickable.slice(0, 12).map((c) => `"${c}"`).join(', ');
    parts.push(`- Botones y controles pulsables (click_element): ${clickList}`);
  }
  if (catalog.fillable.length > 0) {
    const fillList = catalog.fillable.slice(0, 6).map((f) => `"${f}"`).join(', ');
    parts.push(`- Campos para escribir (fill_input): ${fillList}`);
  }
  if (catalog.filters.length > 0) {
    parts.push(`- Filtros disponibles (filter_page): ${catalog.filters.join(', ')}`);
  }
  if (catalog.listings.length > 0) {
    const listSummary = catalog.listings
      .slice(0, 5)
      .map((l, i) => `${i + 1}. ${l.title}${l.price ? ` - ${l.price}` : ''}${l.details ? ` (${l.details})` : ''}`)
      .join('\n  • ');
    parts.push(`- Viviendas visibles en pantalla:\n  • ${listSummary}`);
  }
  return parts.join('\n');
}

