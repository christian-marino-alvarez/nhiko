import type { DomBody, DomToolDefinition } from './types.mts';

export const DEFAULT_DOM_BODY: DomBody = {
  status: 'idle',
};

/**
 * Catálogo canónico de herramientas y capacidades de interacción en página
 * de las que DOM Capability es OWNER único.
 * Assistant UCA consume este catálogo para inyectarlo en su systemPrompt.
 */
export const DEFAULT_DOM_TOOLS: Record<string, readonly DomToolDefinition[]> = {
  es: [
    {
      name: 'click_element',
      description: 'Hacer clic en un botón, enlace, pestaña o control interactivo de la página activa por su texto visible o selector',
      inputSchema: {
        type: 'object',
        properties: {
          text: { type: 'string' },
          selector: { type: 'string' },
        },
        required: ['text'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, untrustedContentHint: true },
    },
    {
      name: 'fill_input',
      description: 'Escribir o rellenar un campo de texto en la página web (como localidad, precio máximo o habitaciones)',
      inputSchema: {
        type: 'object',
        properties: {
          value: { type: 'string' },
          placeholder: { type: 'string' },
          label: { type: 'string' },
          selector: { type: 'string' },
          submit: { type: 'boolean' },
        },
        required: ['value'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, untrustedContentHint: true },
    },
    {
      name: 'select_option',
      description: 'Seleccionar una opción en un menú desplegable o selector de la página',
      inputSchema: {
        type: 'object',
        properties: {
          value: { type: 'string' },
          selector: { type: 'string' },
        },
        required: ['value'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, untrustedContentHint: true },
    },
    {
      name: 'filter_page',
      description: 'Aplicar criterios de filtrado inmobiliario (tipo de vivienda, precio máximo, habitaciones, baños, extras como terraza o garaje, localidad) en la página activa',
      inputSchema: {
        type: 'object',
        properties: {
          propertyType: { type: 'string' },
          location: { type: 'string' },
          maxPrice: { type: 'number' },
          minRooms: { type: 'number' },
          minBathrooms: { type: 'number' },
          features: { type: 'array', items: { type: 'string' } },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, untrustedContentHint: true },
    },
    {
      name: 'inspect_page',
      description: 'Consultar un snapshot estructurado de la página web activa (formularios, enlaces, textos, botones y viviendas visibles)',
      inputSchema: {
        type: 'object',
        properties: {},
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true, untrustedContentHint: true },
    },
  ],
  en: [
    {
      name: 'click_element',
      description: 'Click on a button, link, tab, or interactive element in the active page by visible text or selector',
      inputSchema: {
        type: 'object',
        properties: {
          text: { type: 'string' },
          selector: { type: 'string' },
        },
        required: ['text'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, untrustedContentHint: true },
    },
    {
      name: 'fill_input',
      description: 'Type or fill an input field in the webpage (e.g. location, maximum price, rooms)',
      inputSchema: {
        type: 'object',
        properties: {
          value: { type: 'string' },
          placeholder: { type: 'string' },
          label: { type: 'string' },
          selector: { type: 'string' },
          submit: { type: 'boolean' },
        },
        required: ['value'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, untrustedContentHint: true },
    },
    {
      name: 'select_option',
      description: 'Select an option in a dropdown or selector on the page',
      inputSchema: {
        type: 'object',
        properties: {
          value: { type: 'string' },
          selector: { type: 'string' },
        },
        required: ['value'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, untrustedContentHint: true },
    },
    {
      name: 'filter_page',
      description: 'Apply property filter criteria (property type, price, rooms, bathrooms, features like terrace or garage, location) on the active real estate page',
      inputSchema: {
        type: 'object',
        properties: {
          propertyType: { type: 'string' },
          location: { type: 'string' },
          maxPrice: { type: 'number' },
          minRooms: { type: 'number' },
          minBathrooms: { type: 'number' },
          features: { type: 'array', items: { type: 'string' } },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, untrustedContentHint: true },
    },
    {
      name: 'inspect_page',
      description: 'Inspect active webpage content: visible controls, forms, links, and property cards',
      inputSchema: {
        type: 'object',
        properties: {},
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true, untrustedContentHint: true },
    },
  ],
};

/**
 * Hostnames of pure ad-network and click-tracking endpoints to discard from LLM context.
 */
export const TRACKING_URL_HOSTS: readonly string[] = [
  'googleadservices.com',
  'doubleclick.net',
  'googlesyndication.com',
  'clickserve.dartsearch.net',
  'adservice.google.',
];

/**
 * Path prefixes on search/social domains used exclusively for ad or outbound click tracking.
 */
export const TRACKING_REDIRECT_PATH_PREFIXES: readonly string[] = [
  '/aclk',
  '/aclick',
  '/pagead/',
  '/l.php',
];

/**
 * Query parameter names stripped from extracted links before feeding LLMs.
 */
export const TRACKING_QUERY_PARAM_NAMES: readonly string[] = [
  'gclid',
  'gbraid',
  'wbraid',
  'dclid',
  'fbclid',
  'msclkid',
  'yclid',
  'mc_cid',
  'mc_eid',
  '_ga',
  '_gl',
  'ved',
  'ei',
  'sa',
  'sxsrf',
  'sca_esv',
  'gs_lcrp',
  'oq',
  'uact',
  'usg',
  'sig',
  'cid',
  'ai',
  'ae',
  'co',
  'ase',
  'cce',
  'category',
  'adurl',
];

export const TRACKING_OPAQUE_PARAM_MIN_LENGTH = 48;


