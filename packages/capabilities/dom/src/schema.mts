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

