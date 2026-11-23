import type { PageInteractionBody, PageInteractionToolDefinition } from './types.mts';

export const PAGE_INTERACTION_UCA_ID = 'page-interaction';

export const DEFAULT_PAGE_INTERACTION_BODY: PageInteractionBody = {
  status: 'idle',
  lastCatalog: undefined,
  catalogEventId: 0,
  lastDomSession: null,
  domSessionEventId: 0,
  lastActionResult: undefined,
  resultEventId: 0,
  pendingDomCommand: undefined,
  commandSequenceId: 0,
  lastProcessedCallId: undefined,
  lastError: undefined,
  errorEventId: 0,
};

export const DEFAULT_PAGE_INTERACTION_TOOLS: Record<string, readonly PageInteractionToolDefinition[]> = {
  es: [
    {
      name: 'click_element',
      description: 'Hacer clic en un botón, enlace, tarjeta de vivienda, pestaña interna o filtro visible de la página activa por texto visible, rol o selector',
      inputSchema: {
        type: 'object',
        properties: {
          text: { type: 'string' },
          selector: { type: 'string' },
          role: { type: 'string' },
          tabId: { type: 'number' },
        },
        required: ['text'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, untrustedContentHint: true },
    },
    {
      name: 'fill_input',
      description: 'Escribir o rellenar un campo de texto o búsqueda dentro de la página activa (localidad, precio, habitaciones, buscador interno)',
      inputSchema: {
        type: 'object',
        properties: {
          value: { type: 'string' },
          placeholder: { type: 'string' },
          label: { type: 'string' },
          name: { type: 'string' },
          selector: { type: 'string' },
          submit: { type: 'boolean' },
          tabId: { type: 'number' },
        },
        required: ['value'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, untrustedContentHint: true },
    },
    {
      name: 'select_option',
      description: 'Seleccionar una opción dentro de un menú desplegable (<select>) de la página activa (ordenar por precio, operación, planta)',
      inputSchema: {
        type: 'object',
        properties: {
          value: { type: 'string' },
          selector: { type: 'string' },
          tabId: { type: 'number' },
        },
        required: ['value'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, untrustedContentHint: true },
    },
    {
      name: 'filter_page',
      description: 'Aplicar criterios de filtrado inmobiliario (tipo de inmueble, localidad, precio máximo/mínimo, habitaciones, baños, extras como terraza/garaje) sobre los controles del portal activo',
      inputSchema: {
        type: 'object',
        properties: {
          propertyType: { type: 'string' },
          location: { type: 'string' },
          minPrice: { type: 'number' },
          maxPrice: { type: 'number' },
          minRooms: { type: 'number' },
          minBathrooms: { type: 'number' },
          features: { type: 'array', items: { type: 'string' } },
          tabId: { type: 'number' },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, untrustedContentHint: true },
    },
    {
      name: 'scroll_page',
      description: 'Desplazar verticalmente la página activa hacia abajo o hacia arriba para descubrir más pisos o detalles del anuncio',
      inputSchema: {
        type: 'object',
        properties: {
          direction: { type: 'string', enum: ['down', 'up'] },
          amount: { type: 'number' },
          tabId: { type: 'number' },
        },
        required: ['direction'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true, untrustedContentHint: true },
    },
    {
      name: 'inspect_page',
      description: 'Inspeccionar el DOM de la página activa bajo demanda para obtener formularios, enlaces, controles interactivos y listados visibles',
      inputSchema: {
        type: 'object',
        properties: {
          tabId: { type: 'number' },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true, untrustedContentHint: true },
    },
  ],
  en: [
    {
      name: 'click_element',
      description: 'Click a button, link, or listing card in the active page by visible text, role, or selector',
      inputSchema: {
        type: 'object',
        properties: {
          text: { type: 'string' },
          selector: { type: 'string' },
          role: { type: 'string' },
          tabId: { type: 'number' },
        },
        required: ['text'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, untrustedContentHint: true },
    },
    {
      name: 'fill_input',
      description: 'Type text or criteria into an input or search box in the active page',
      inputSchema: {
        type: 'object',
        properties: {
          value: { type: 'string' },
          placeholder: { type: 'string' },
          label: { type: 'string' },
          name: { type: 'string' },
          selector: { type: 'string' },
          submit: { type: 'boolean' },
          tabId: { type: 'number' },
        },
        required: ['value'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, untrustedContentHint: true },
    },
    {
      name: 'select_option',
      description: 'Select an option in a dropdown (<select>) element on the active page',
      inputSchema: {
        type: 'object',
        properties: {
          value: { type: 'string' },
          selector: { type: 'string' },
          tabId: { type: 'number' },
        },
        required: ['value'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, untrustedContentHint: true },
    },
    {
      name: 'filter_page',
      description: 'Apply real-estate filters (propertyType, location, minPrice, maxPrice, minRooms, minBathrooms, features) on active portal controls',
      inputSchema: {
        type: 'object',
        properties: {
          propertyType: { type: 'string' },
          location: { type: 'string' },
          minPrice: { type: 'number' },
          maxPrice: { type: 'number' },
          minRooms: { type: 'number' },
          minBathrooms: { type: 'number' },
          features: { type: 'array', items: { type: 'string' } },
          tabId: { type: 'number' },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, untrustedContentHint: true },
    },
    {
      name: 'scroll_page',
      description: 'Scroll vertically up or down on the active page to inspect more listings or property details',
      inputSchema: {
        type: 'object',
        properties: {
          direction: { type: 'string', enum: ['down', 'up'] },
          amount: { type: 'number' },
          tabId: { type: 'number' },
        },
        required: ['direction'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true, untrustedContentHint: true },
    },
    {
      name: 'inspect_page',
      description: 'Extract structured catalog of visible controls, links, forms, and property listings on the active page',
      inputSchema: {
        type: 'object',
        properties: {
          tabId: { type: 'number' },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true, untrustedContentHint: true },
    },
  ],
};
