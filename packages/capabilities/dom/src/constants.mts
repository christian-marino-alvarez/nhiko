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
      parameters: { text: 'string (texto visible del botón o enlace a pulsar)', selector: 'string (selector CSS opcional)' },
      context: 'Página web activa con botones, formularios o enlaces interactivos',
      intention: 'El usuario pide pulsar un botón, hacer clic en un enlace o abrir una sección interactiva',
      proposito: 'Ejecutar un clic real en el elemento del DOM de la página',
    },
    {
      name: 'fill_input',
      description: 'Escribir o rellenar un campo de texto en la página web (como la localidad deseada, precio máximo o número de habitaciones)',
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
      parameters: {
        value: 'string (texto o valor a introducir)',
        placeholder: 'string (opcional)',
        label: 'string (opcional)',
        selector: 'string (opcional)',
        submit: 'boolean (opcional, pulsar Enter al escribir)',
      },
      context: 'Página web con campos de búsqueda o formulario',
      intention: 'El usuario quiere rellenar o cambiar un dato en un campo de texto de la página',
      proposito: 'Asignar el valor en el input y disparar los eventos nativos del navegador',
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
      parameters: { value: 'string (opción o texto a seleccionar)', selector: 'string (opcional)' },
      context: 'Página con menús de selección o filtros de opciones',
      intention: 'El usuario pide elegir una opción en un selector',
      proposito: 'Cambiar la selección del desplegable en la página',
    },
    {
      name: 'filter_page',
      description: 'Aplicar criterios de filtrado inmobiliario (tipo de vivienda, precio máximo o mínimo, habitaciones, localidad) en la página o portal activo',
      inputSchema: {
        type: 'object',
        properties: {
          propertyType: { type: 'string' },
          location: { type: 'string' },
          maxPrice: { type: 'number' },
          minRooms: { type: 'number' },
        },
        additionalProperties: false,
      },
      parameters: { propertyType: 'string (tipo de inmueble, opcional)', location: 'string (opcional)', maxPrice: 'number (opcional)', minRooms: 'number (opcional)' },
      context: 'Portal inmobiliario activo o listado de viviendas',
      intention: 'El usuario pide filtrar las viviendas por tipo, precio, habitaciones o zona',
      proposito: 'Aplicar los filtros en los controles de la página o navegar a la vista filtrada correspondiente',
    },
    {
      name: 'inspect_page',
      description: 'Consultar un snapshot estructurado de la página web activa (formularios, links, imágenes, textos, botones y viviendas visibles) para saber qué elementos se pueden usar o resumir',
      inputSchema: {
        type: 'object',
        properties: {},
        additionalProperties: false,
      },
      parameters: {},
      context: 'Página cargada donde se necesita conocer los formularios, links, imágenes, textos y viviendas visibles',
      intention: 'Leer la página activa antes de interactuar o informar al usuario qué contiene',
      proposito: 'Consultar mediante DOM los formularios, links, imágenes, textos y controles visibles en la página',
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
      parameters: { text: 'string (visible text of button/link)', selector: 'string (optional CSS selector)' },
      context: 'Active webpage with buttons, forms, or links',
      intention: 'User asks to click a button, link, or open a section',
      proposito: 'Dispatch native click on the target DOM element',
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
        },
        required: ['value'],
        additionalProperties: false,
      },
      parameters: { value: 'string (text to type)', placeholder: 'string (optional)', label: 'string (optional)', selector: 'string (opcional)' },
      context: 'Webpage with search inputs or form fields',
      intention: 'User wants to fill or enter text into an input field',
      proposito: 'Set value and dispatch browser input/change events',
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
      parameters: { value: 'string (option value or text)', selector: 'string (optional)' },
      context: 'Page with dropdown menus or filter options',
      intention: 'User asks to choose an option in a selector',
      proposito: 'Change the dropdown selection in the DOM',
    },
    {
      name: 'filter_page',
      description: 'Apply property filter criteria (property type, price, rooms, location) on the active real estate page',
      inputSchema: {
        type: 'object',
        properties: {
          propertyType: { type: 'string' },
          location: { type: 'string' },
          maxPrice: { type: 'number' },
          minRooms: { type: 'number' },
        },
        additionalProperties: false,
      },
      parameters: { propertyType: 'string (property type, optional)', location: 'string (optional)', maxPrice: 'number (optional)', minRooms: 'number (optional)' },
      context: 'Active real estate portal or listing page',
      intention: 'User asks to filter properties by type, price, rooms, or area',
      proposito: 'Apply filters on page controls or navigate to filtered results',
    },
    {
      name: 'inspect_page',
      description: 'Inspect and read active webpage content: visible buttons, filter inputs, and property cards',
      inputSchema: {
        type: 'object',
        properties: {},
        additionalProperties: false,
      },
      parameters: {},
      context: 'Active loaded page where assistant needs awareness of visible elements',
      intention: 'Understand what is currently on screen',
      proposito: 'Extract structured summary of visible elements to ground the assistant in reality',
    },
  ],
};

