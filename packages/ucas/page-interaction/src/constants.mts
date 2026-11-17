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
      parameters: {
        text: 'string (texto visible real del botón, enlace o anuncio del catálogo DOM)',
        selector: 'string (opcional, URL exacta del enlace o selector CSS válido)',
        role: 'string (opcional, button | link | tab)',
      },
      context: 'Página web cargada con controles, enlaces o tarjetas de pisos interactivas',
      intention: 'El usuario pide entrar en un resultado, abrir un anuncio o pulsar un botón de la página',
      proposito: 'Ejecutar un clic nativo en el DOM de la pestaña activa',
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
      parameters: {
        value: 'string (texto o cifra a escribir)',
        placeholder: 'string (opcional, placeholder del campo)',
        label: 'string (opcional, etiqueta visible del campo)',
        submit: 'boolean (opcional, true para enviar formulario o pulsar Enter tras rellenar)',
      },
      context: 'Página activa con campos de formulario o caja de búsqueda',
      intention: 'El usuario desea introducir un criterio o texto en un input de la página',
      proposito: 'Rellenar el input disparando eventos nativos compatibles con SPAs',
    },
    {
      name: 'select_option',
      description: 'Seleccionar una opción dentro de un menú desplegable (<select>) de la página activa (ordenar por precio, tipo de operación, planta)',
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
      parameters: {
        value: 'string (texto u opción a elegir en el desplegable)',
        selector: 'string (opcional, selector del elemento select)',
      },
      context: 'Portal activo con selectores de ordenación o filtros desplegables',
      intention: 'El usuario pide ordenar o cambiar una opción en un desplegable',
      proposito: 'Seleccionar la opción solicitada en el DOM',
    },
    {
      name: 'filter_page',
      description: 'Aplicar directamente criterios de filtrado inmobiliario (tipo de inmueble, localidad, precio máximo/mínimo, habitaciones) sobre los controles del portal activo',
      inputSchema: {
        type: 'object',
        properties: {
          propertyType: { type: 'string' },
          location: { type: 'string' },
          minPrice: { type: 'number' },
          maxPrice: { type: 'number' },
          minRooms: { type: 'number' },
          tabId: { type: 'number' },
        },
        additionalProperties: false,
      },
      parameters: {
        propertyType: 'string (opcional, piso, ático, casa...)',
        location: 'string (opcional, barrio o ciudad)',
        minPrice: 'number (opcional)',
        maxPrice: 'number (opcional, precio tope)',
        minRooms: 'number (opcional, habitaciones mínimas)',
      },
      context: 'Listado de viviendas en un portal inmobiliario',
      intention: 'El usuario quiere acotar o filtrar los resultados visibles en el portal',
      proposito: 'Aplicar filtros sobre los controles interactivos del portal',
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
      parameters: {
        direction: 'down | up',
        amount: 'number (opcional, píxeles a desplazar, por defecto 550)',
      },
      context: 'Página larga de listados o ficha de vivienda',
      intention: 'El usuario pide bajar, subir o ver más anuncios en la misma página',
      proposito: 'Hacer scroll suave y re-inspeccionar los elementos visibles',
    },
    {
      name: 'inspect_page',
      description: 'Inspeccionar el DOM de la página activa bajo demanda para obtener sus formularios, enlaces, controles interactivos y listados de pisos visibles',
      inputSchema: {
        type: 'object',
        properties: {
          tabId: { type: 'number' },
        },
        additionalProperties: false,
      },
      parameters: {
        tabId: 'number (opcional, pestaña web objetivo)',
      },
      context: 'Página web cargada cuyo contenido o controles aún no han sido leídos',
      intention: 'Leer qué muestra la página activa para actuar o informar al usuario',
      proposito: 'Extraer el catálogo estructurado del DOM activo',
    },
  ],
  en: [
    {
      name: 'click_element',
      description: 'Click a button, link, or listing card in the active page by visible text or selector',
      inputSchema: {
        type: 'object',
        properties: {
          text: { type: 'string' },
          selector: { type: 'string' },
          role: { type: 'string' },
        },
        required: ['text'],
        additionalProperties: false,
      },
      parameters: {
        text: 'string (visible text)',
        selector: 'string (optional)',
      },
      context: 'Active webpage with interactive elements',
      intention: 'Click an element on the page',
      proposito: 'Execute native click in active DOM',
    },
    {
      name: 'inspect_page',
      description: 'Extract structured catalog of visible controls, links, forms, and property listings on the active page',
      inputSchema: {
        type: 'object',
        properties: {},
        additionalProperties: false,
      },
      parameters: {},
      context: 'Loaded webpage',
      intention: 'Read visible DOM elements and listings',
      proposito: 'Provide structured page catalog',
    },
  ],
};
