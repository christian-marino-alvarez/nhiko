import { z } from 'zod';

export const navigateInputSchema = z.object({
  url: z.string().min(1),
  tabId: z.number().optional(),
  newTab: z.boolean().optional(),
});

export const getCurrentInputSchema = z.object({
  tabId: z.number().optional(),
});

export const backInputSchema = z.object({
  tabId: z.number().optional(),
});

export const nextInputSchema = z.object({
  tabId: z.number().optional(),
});

export const searchInputSchema = z.object({
  query: z.string().min(1),
  engine: z.string().optional(),
  tabId: z.number().optional(),
});

export const openInputSchema = z.object({
  url: z.string().optional(),
  active: z.boolean().optional().default(true),
});

export const closeInputSchema = z.object({
  tabId: z.number().optional(),
});

export const snapshotInputSchema = z.object({
  type: z.enum(['dom', 'visual', 'all']).optional().default('dom'),
  tabId: z.number().optional(),
  maxLength: z.number().optional(),
});

export const reloadInputSchema = z.object({
  tabId: z.number().optional(),
  bypassCache: z.boolean().optional().default(false),
});

export const scrollInputSchema = z.object({
  direction: z.enum(['up', 'down']).optional().default('down'),
  amount: z.number().optional().default(500),
  tabId: z.number().optional(),
});

export const focusInputSchema = z.object({
  tabId: z.number().optional(),
  windowId: z.number().optional(),
  query: z.string().optional(),
  url: z.string().optional(),
  title: z.string().optional(),
});

export const getTabsInputSchema = z.object({
  query: z.record(z.string(), z.unknown()).optional(),
}).optional();

export const getWindowsInputSchema = z.object({
  populate: z.boolean().optional().default(true),
}).optional();

export const openWindowInputSchema = z.object({
  url: z.string().optional(),
  focused: z.boolean().optional().default(true),
  type: z.enum(['normal', 'popup', 'panel']).optional().default('normal'),
  width: z.number().optional(),
  height: z.number().optional(),
});

export const navigationWindowInfoSchema = z.object({
  windowId: z.number(),
  tabId: z.number().optional(),
  url: z.string().optional(),
  title: z.string().optional(),
  focused: z.boolean().optional(),
});

export type NavigationWindowInfo = z.infer<typeof navigationWindowInfoSchema>;

export const instructInputSchema = z.object({
  instruction: z.string().min(1),
  context: z.record(z.string(), z.unknown()).optional(),
});

export const navigationStatusSchema = z.enum([
  'idle',
  'navigating',
  'loading',
  'ready',
  'analyzing',
  'error',
]);

export const navigationStateSchema = z.object({
  url: z.string(),
  title: z.string(),
  tabId: z.number().optional(),
  status: navigationStatusSchema,
  history: z.array(z.string()),
});

export const navigationGeolocationSchema = z.object({
  city: z.string().optional(),
  region: z.string().optional(),
  country: z.string().optional(),
  latitude: z.number().optional(),
  longitude: z.number().optional(),
  timezone: z.string().optional(),
  source: z.enum(['gps', 'browser-locale', 'portal-url', 'inferred']).optional(),
});

export type NavigationGeolocation = z.infer<typeof navigationGeolocationSchema>;

export const navigationOpenTabSchema = z.object({
  id: z.number().optional().describe('Identificador de la pestaña'),
  windowId: z.number().optional().describe('Identificador de la ventana contenedora'),
  url: z.string().optional().describe('URL de la pestaña'),
  title: z.string().optional().describe('Título de la página'),
  active: z.boolean().optional().describe('Si la pestaña está activa en su ventana'),
  status: z.string().optional().describe('Estado de carga de la pestaña'),
});

export const navigationTabsResultSchema = z.object({
  tabs: z.array(navigationOpenTabSchema),
});

export type NavigationTabsResult = z.infer<typeof navigationTabsResultSchema>;

export const navigationWindowsResultSchema = z.object({
  windows: z.array(navigationWindowInfoSchema),
  tabs: z.array(navigationOpenTabSchema).optional(),
});

export type NavigationWindowsResult = z.infer<typeof navigationWindowsResultSchema>;

export type NavigationOpenTab = z.infer<typeof navigationOpenTabSchema>;

export const navigationSessionSchema = z.object({
  sessionId: z.string(),
  urlsVisited: z.array(z.string()).default([]),
  currentUrl: z.string(),
  title: z.string().optional(),
  status: navigationStatusSchema.optional(),
  tabId: z.number().optional(),
  windowId: z.number().optional(),
  lastSnapshot: z.lazy(() => navigationSnapshotResultSchema).optional(),
  geolocation: navigationGeolocationSchema.optional(),
  managedWindows: z.array(navigationWindowInfoSchema).optional(),
  openTabs: z.array(navigationOpenTabSchema).optional().describe('Pestañas actualmente abiertas en el navegador'),
  isExploring: z.boolean().optional().describe('Indica si el usuario ha iniciado la exploración de vivienda'),
});

export type NavigationSession = z.infer<typeof navigationSessionSchema>;

export const navigationSnapshotResultSchema = z.object({
  tabId: z.number().optional(),
  url: z.string(),
  title: z.string(),
  dom: z
    .object({
      text: z.string(),
      links: z.array(
        z.object({
          text: z.string(),
          href: z.string(),
        })
      ),
      headings: z.array(z.string()),
    })
    .optional(),
  visual: z
    .object({
      dataUrl: z.string(),
      format: z.string(),
    })
    .optional(),
});

export const navigationInstructionResultSchema = z.object({
  instruction: z.string(),
  thought: z.string().optional(),
  action: z
    .object({
      tool: z.string(),
      params: z.record(z.string(), z.unknown()),
    })
    .optional(),
  answer: z.string().optional(),
});

export const navigationErrorSchema = z.object({
  operation: z.string(),
  message: z.string(),
});

/**
 * Esquema formal de definición de herramientas de navegación suministrado por NavigationUca.
 * Navigation es el owner único de las herramientas operativas de navegación web y control de navegador.
 */
export const navigationToolDefinitionSchema = z.object({
  name: z.string().describe('Identificador de la capacidad operativa (ej. search, navigate, snapshot...)'),
  description: z.string().describe('Propósito pragmático de la herramienta'),
  parameters: z.record(z.string(), z.unknown()).describe('Parámetros constitutivos esperados'),
  context: z.string().optional().describe('Contexto del navegador o portal donde aplica la herramienta'),
  intention: z.string().optional().describe('Intención del usuario que desencadena la acción'),
  proposito: z.string().optional().describe('Propósito u objetivo de la herramienta'),
});

export type NavigationToolDefinition = z.infer<typeof navigationToolDefinitionSchema>;

/**
 * Esquema formal de definición de acciones de navegación suministrado por NavigationUca.
 * Estructura solicitada: { url, parametros, context, intention, proposito }
 */
export const navigationActionDefinitionSchema = z.object({
  tool: z.string().describe('Identificador de la acción operativa (ej. navigate, search, snapshot, scroll, back, reload)'),
  url: z.string().optional().describe('URL de destino o patrón de motor de búsqueda si aplica'),
  parametros: z.record(z.string(), z.unknown()).describe('Parámetros esperados para invocar la acción'),
  context: z.string().describe('Contexto del navegador o portal donde aplica la acción'),
  intention: z.string().describe('Intención del usuario que desencadena la acción'),
  proposito: z.string().describe('Propósito u objetivo de la acción en la experiencia de búsqueda de vivienda'),
});

export type NavigationActionDefinition = z.infer<typeof navigationActionDefinitionSchema>;

