export const INTERACTION_PAGE_CAPABILITY_ID = 'interaction.page';
export const ENGINE_INTERACTION_PAGE_CAPABILITY_ID = 'engine-interaction-page';
export const OFFSCREEN_INTERACTION_PAGE_CAPABILITY_ID = 'offscreen-interaction-page';
export const PAGES_INTERACTION_PAGE_CAPABILITY_ID = 'pages-interaction-page';
export const SHARD_INTERACTION_PAGE_CAPABILITY_ID = 'shard-interaction-page';

export const INTERACTION_PAGE_DEFAULT_TIMEOUT_MS = 10_000;
export const INTERACTION_PAGE_MAX_TIMEOUT_MS = 30_000;
export const INTERACTION_PAGE_DEFAULT_SCROLL_AMOUNT = 600;
export const INTERACTION_PAGE_DEFAULT_LIST_LIMIT = 40;
export const INTERACTION_PAGE_DEFAULT_TEXT_MAX_LENGTH = 4_000;
export const INTERACTION_PAGE_MAPS_STORAGE_KEY = 'nhiko:interaction-page:maps';
export const MAX_STORED_PAGE_MAPS = 30;
export const INTERACTION_PAGE_TAB_ACTIVATION_DEBOUNCE_MS = 350;
export const INTERACTION_PAGE_MAP_COALESCE_MS = 250;
export const INTERACTION_PAGE_MAP_DEDUPE_WINDOW_MS = 600;
export const INTERACTION_PAGE_POST_ACTION_REFRESH_MS = 450;
export const INTERACTION_PAGE_SCREENSHOT_QUALITY = 55;
export const INTERACTION_PAGE_SCREENSHOT_MAX_DIMENSION = 1024;
export const INTERACTION_PAGE_SCREENSHOT_DOWNSCALE_QUALITY = 0.65;
export const INTERACTION_PAGE_SCREENSHOT_MIN_INTERVAL_MS = 1800;

export const SignalType = {
  CLICK: 'interaction.page.click',
  SCROLL: 'interaction.page.scroll',
  LISTEN_EVENT: 'interaction.page.listen-event',
  SELECT_DROPDOWN: 'interaction.page.select-dropdown',
  READ_TEXT: 'interaction.page.read-text',
  LIST_LINKS: 'interaction.page.list-links',
  LIST_MENU_ITEMS: 'interaction.page.list-menu-items',
  LIST_FORM_ITEMS: 'interaction.page.list-form-items',
  FILL_FORM: 'interaction.page.fill-form',
  FILL_FIELD: 'interaction.page.fill-field',
  GET_MAP: 'interaction.page.get-map',

  CLICKED: 'interaction.page.clicked',
  SCROLLED: 'interaction.page.scrolled',
  EVENT_CAPTURED: 'interaction.page.event-captured',
  DROPDOWN_SELECTED: 'interaction.page.dropdown-selected',
  TEXT_READ: 'interaction.page.text-read',
  LINKS_LISTED: 'interaction.page.links-listed',
  MENU_ITEMS_LISTED: 'interaction.page.menu-items-listed',
  FORM_ITEMS_LISTED: 'interaction.page.form-items-listed',
  FORM_FILLED: 'interaction.page.form-filled',
  FIELD_FILLED: 'interaction.page.field-filled',
  MAP_EXTRACTED: 'interaction.page.map-extracted',
  RESULT: 'interaction.page.result',
  ERROR: 'interaction.page.error',
} as const;

export const DataType = {
  CLICK_PAYLOAD: 'interaction.page.click.payload',
  SCROLL_PAYLOAD: 'interaction.page.scroll.payload',
  LISTEN_EVENT_PAYLOAD: 'interaction.page.listen-event.payload',
  SELECT_DROPDOWN_PAYLOAD: 'interaction.page.select-dropdown.payload',
  READ_TEXT_PAYLOAD: 'interaction.page.read-text.payload',
  LIST_LINKS_PAYLOAD: 'interaction.page.list-links.payload',
  LIST_MENU_ITEMS_PAYLOAD: 'interaction.page.list-menu-items.payload',
  LIST_FORM_ITEMS_PAYLOAD: 'interaction.page.list-form-items.payload',
  FILL_FORM_PAYLOAD: 'interaction.page.fill-form.payload',
  FILL_FIELD_PAYLOAD: 'interaction.page.fill-field.payload',
  GET_MAP_PAYLOAD: 'interaction.page.get-map.payload',

  CLICKED_RESULT: 'interaction.page.clicked.result',
  SCROLLED_RESULT: 'interaction.page.scrolled.result',
  EVENT_CAPTURED_RESULT: 'interaction.page.event-captured.result',
  DROPDOWN_SELECTED_RESULT: 'interaction.page.dropdown-selected.result',
  TEXT_READ_RESULT: 'interaction.page.text-read.result',
  LINKS_LISTED_RESULT: 'interaction.page.links-listed.result',
  MENU_ITEMS_LISTED_RESULT: 'interaction.page.menu-items-listed.result',
  FORM_ITEMS_LISTED_RESULT: 'interaction.page.form-items-listed.result',
  FORM_FILLED_RESULT: 'interaction.page.form-filled.result',
  FIELD_FILLED_RESULT: 'interaction.page.field-filled.result',
  MAP_EXTRACTED_RESULT: 'interaction.page.map-extracted.result',
  RESULT_PAYLOAD: 'interaction.page.result.payload',
  ERROR_RESULT: 'interaction.page.error.result',
} as const;

export const INTERACTION_PAGE_STORAGE_EVENTS = {
  CALL: 'interaction.page.call',
  RESULT: 'interaction.page.result',
  ERROR: 'interaction.page.error',
  MAP: 'interaction.page.map',
  TOOLS: 'interaction.page.tools',
} as const;

export const INTERACTION_PAGE_SCROLL_DIRECTIONS = ['up', 'down', 'top', 'bottom'] as const;
export const INTERACTION_PAGE_SCROLL_BEHAVIORS = ['smooth', 'instant', 'auto'] as const;

export const INTERACTION_PAGE_TOOL_NAMES = [
  'page_click',
  'page_scroll',
  'page_listen_event',
  'page_select_dropdown',
  'page_read_text',
  'page_list_links',
  'page_list_menu_items',
  'page_list_form_items',
  'page_fill_form',
  'page_fill_field',
] as const;

export const INTERACTION_PAGE_TOOL_TO_SIGNAL = {
  page_click: SignalType.CLICK,
  page_scroll: SignalType.SCROLL,
  page_listen_event: SignalType.LISTEN_EVENT,
  page_select_dropdown: SignalType.SELECT_DROPDOWN,
  page_read_text: SignalType.READ_TEXT,
  page_list_links: SignalType.LIST_LINKS,
  page_list_menu_items: SignalType.LIST_MENU_ITEMS,
  page_list_form_items: SignalType.LIST_FORM_ITEMS,
  page_fill_form: SignalType.FILL_FORM,
  page_fill_field: SignalType.FILL_FIELD,
} as const;

export const INTERACTION_PAGE_READ_ONLY_TOOLS = [
  'page_read_text',
  'page_list_links',
  'page_list_menu_items',
  'page_list_form_items',
] as const;

export const INTERACTION_PAGE_TOOL_METADATA: Record<
  string,
  { scopes: readonly ('initial' | 'active' | 'serp' | 'followup_nav' | 'followup_portal')[]; priority: number }
> = {
  page_click: { scopes: ['active', 'serp', 'followup_portal'], priority: 30 },
  page_read_text: { scopes: ['active', 'serp'], priority: 50 },
  page_list_links: { scopes: ['active', 'serp'], priority: 50 },
  page_scroll: { scopes: ['active', 'serp'], priority: 50 },
  page_select_dropdown: { scopes: ['active', 'followup_portal'], priority: 50 },
  page_fill_field: { scopes: ['active', 'followup_portal'], priority: 50 },
  page_fill_form: { scopes: ['active'], priority: 55 },
  page_list_form_items: { scopes: ['active'], priority: 55 },
} as const;

export const DEFAULT_INTERACTION_PAGE_TOOLS = {
  es: [
    {
      name: 'page_click',
      description: 'Hacer clic en un botón, enlace, pestaña o elemento interactivo de la página web activa.',
      inputSchema: {
        type: 'object',
        properties: {
          selector: { type: 'string', description: 'Selector CSS del elemento a pulsar.' },
          text: { type: 'string', description: 'Texto visible del elemento a pulsar.' },
          role: { type: 'string', description: 'Rol ARIA o etiqueta HTML del elemento.' },
          index: { type: 'number', description: 'Índice base cero si hay múltiples coincidencias.' },
          tabId: { type: 'number', description: 'ID opcional de la pestaña destino.' },
        },
        additionalProperties: false,
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: true,
        consequentialHint: true,
      },
    },
    {
      name: 'page_scroll',
      description: 'Desplazar la página web activa o un contenedor desplazable en una dirección.',
      inputSchema: {
        type: 'object',
        properties: {
          direction: {
            type: 'string',
            enum: ['up', 'down', 'top', 'bottom'],
            description: 'Dirección del desplazamiento.',
          },
          amount: { type: 'number', description: 'Cantidad en píxeles a desplazar.' },
          selector: { type: 'string', description: 'Selector CSS de un elemento o contenedor desplazable.' },
          behavior: {
            type: 'string',
            enum: ['smooth', 'instant', 'auto'],
            description: 'Comportamiento del scroll.',
          },
          tabId: { type: 'number', description: 'ID opcional de la pestaña destino.' },
        },
        additionalProperties: false,
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
        consequentialHint: false,
      },
    },
    {
      name: 'page_listen_event',
      description: 'Escuchar y capturar un evento del DOM en la página activa o en un elemento concreto.',
      inputSchema: {
        type: 'object',
        properties: {
          eventName: { type: 'string', description: 'Nombre del evento DOM a escuchar.' },
          selector: { type: 'string', description: 'Selector CSS del elemento objetivo; por defecto document.' },
          timeoutMs: { type: 'number', description: 'Tiempo máximo de espera en milisegundos.' },
          tabId: { type: 'number', description: 'ID opcional de la pestaña destino.' },
        },
        required: ['eventName'],
        additionalProperties: false,
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
        consequentialHint: false,
      },
    },
    {
      name: 'page_select_dropdown',
      description: 'Seleccionar una opción en un desplegable select nativo o menú desplegable ARIA.',
      inputSchema: {
        type: 'object',
        properties: {
          selector: { type: 'string', description: 'Selector CSS del desplegable.' },
          label: { type: 'string', description: 'Etiqueta visible asociada al desplegable.' },
          value: { type: 'string', description: 'Valor interno de la opción a seleccionar.' },
          optionText: { type: 'string', description: 'Texto visible de la opción a seleccionar.' },
          optionIndex: { type: 'number', description: 'Índice base cero de la opción.' },
          tabId: { type: 'number', description: 'ID opcional de la pestaña destino.' },
        },
        additionalProperties: false,
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
        consequentialHint: true,
      },
    },
    {
      name: 'page_read_text',
      description: 'Leer el texto visible de la página web activa o de un elemento concreto.',
      inputSchema: {
        type: 'object',
        properties: {
          selector: { type: 'string', description: 'Selector CSS opcional para leer solo un bloque concreto.' },
          maxLength: { type: 'number', description: 'Longitud máxima de caracteres a devolver.' },
          tabId: { type: 'number', description: 'ID opcional de la pestaña destino.' },
        },
        additionalProperties: false,
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
        consequentialHint: false,
      },
    },
    {
      name: 'page_list_links',
      description: 'Listar los enlaces visibles de la página web activa o dentro de un contenedor.',
      inputSchema: {
        type: 'object',
        properties: {
          selector: { type: 'string', description: 'Selector CSS de contenedor opcional.' },
          filterText: { type: 'string', description: 'Texto opcional para filtrar enlaces.' },
          limit: { type: 'number', description: 'Número máximo de enlaces a devolver.' },
          includeHref: { type: 'boolean', description: 'Incluir la URL limpia de destino.' },
          tabId: { type: 'number', description: 'ID opcional de la pestaña destino.' },
        },
        additionalProperties: false,
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
        consequentialHint: false,
      },
    },
    {
      name: 'page_list_menu_items',
      description: 'Listar los elementos de menús y barras de navegación visibles en la página.',
      inputSchema: {
        type: 'object',
        properties: {
          selector: { type: 'string', description: 'Selector CSS opcional del menú concreto.' },
          limit: { type: 'number', description: 'Número máximo de ítems a devolver.' },
          tabId: { type: 'number', description: 'ID opcional de la pestaña destino.' },
        },
        additionalProperties: false,
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
        consequentialHint: false,
      },
    },
    {
      name: 'page_list_form_items',
      description: 'Listar los formularios y sus campos interactivos visibles en la página.',
      inputSchema: {
        type: 'object',
        properties: {
          selector: { type: 'string', description: 'Selector CSS opcional de un formulario concreto.' },
          limit: { type: 'number', description: 'Número máximo de campos a devolver.' },
          tabId: { type: 'number', description: 'ID opcional de la pestaña destino.' },
        },
        additionalProperties: false,
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
        consequentialHint: false,
      },
    },
    {
      name: 'page_fill_form',
      description: 'Rellenar múltiples campos de un formulario de la página web activa y opcionalmente enviarlo.',
      inputSchema: {
        type: 'object',
        properties: {
          formSelector: { type: 'string', description: 'Selector CSS opcional del formulario.' },
          fields: {
            type: 'array',
            description: 'Lista de campos a rellenar con su valor.',
            items: {
              type: 'object',
              properties: {
                selector: { type: 'string' },
                label: { type: 'string' },
                name: { type: 'string' },
                placeholder: { type: 'string' },
                value: { type: 'string' },
                checked: { type: 'boolean' },
              },
              additionalProperties: false,
            },
          },
          submit: { type: 'boolean', description: 'Enviar el formulario tras rellenar los campos.' },
          tabId: { type: 'number', description: 'ID opcional de la pestaña destino.' },
        },
        required: ['fields'],
        additionalProperties: false,
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: true,
        consequentialHint: true,
      },
    },
    {
      name: 'page_fill_field',
      description: 'Rellenar un campo de texto o textarea de la página web activa.',
      inputSchema: {
        type: 'object',
        properties: {
          selector: { type: 'string', description: 'Selector CSS del input o textarea.' },
          label: { type: 'string', description: 'Etiqueta visible asociada al campo.' },
          placeholder: { type: 'string', description: 'Placeholder del campo.' },
          value: { type: 'string', description: 'Texto a introducir en el campo.' },
          clearFirst: { type: 'boolean', description: 'Limpiar el valor previo antes de escribir.' },
          submit: { type: 'boolean', description: 'Pulsar Enter tras escribir.' },
          tabId: { type: 'number', description: 'ID opcional de la pestaña destino.' },
        },
        required: ['value'],
        additionalProperties: false,
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
        consequentialHint: true,
      },
    },
  ],
  en: [
    {
      name: 'page_click',
      description: 'Click a button, link, tab, or interactive element on the active web page.',
      inputSchema: {
        type: 'object',
        properties: {
          selector: { type: 'string', description: 'CSS selector of the target element.' },
          text: { type: 'string', description: 'Visible text of the target element.' },
          role: { type: 'string', description: 'ARIA role or HTML tag of the target element.' },
          index: { type: 'number', description: 'Zero-based match index when multiple elements match.' },
          tabId: { type: 'number', description: 'Optional target browser tab ID.' },
        },
        additionalProperties: false,
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: true,
        consequentialHint: true,
      },
    },
    {
      name: 'page_scroll',
      description: 'Scroll the active web page or a scrollable container in a given direction.',
      inputSchema: {
        type: 'object',
        properties: {
          direction: {
            type: 'string',
            enum: ['up', 'down', 'top', 'bottom'],
            description: 'Scroll direction.',
          },
          amount: { type: 'number', description: 'Scroll distance in pixels.' },
          selector: { type: 'string', description: 'Optional CSS selector of a scrollable container.' },
          behavior: {
            type: 'string',
            enum: ['smooth', 'instant', 'auto'],
            description: 'Scroll behavior.',
          },
          tabId: { type: 'number', description: 'Optional target browser tab ID.' },
        },
        additionalProperties: false,
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
        consequentialHint: false,
      },
    },
    {
      name: 'page_listen_event',
      description: 'Listen for and capture a DOM event on the active page or a target element.',
      inputSchema: {
        type: 'object',
        properties: {
          eventName: { type: 'string', description: 'DOM event name to listen for.' },
          selector: { type: 'string', description: 'Optional CSS selector; defaults to document.' },
          timeoutMs: { type: 'number', description: 'Maximum wait time in milliseconds.' },
          tabId: { type: 'number', description: 'Optional target browser tab ID.' },
        },
        required: ['eventName'],
        additionalProperties: false,
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
        consequentialHint: false,
      },
    },
    {
      name: 'page_select_dropdown',
      description: 'Select an option in a native select dropdown or ARIA listbox/combobox.',
      inputSchema: {
        type: 'object',
        properties: {
          selector: { type: 'string', description: 'CSS selector of the dropdown.' },
          label: { type: 'string', description: 'Visible label associated with the dropdown.' },
          value: { type: 'string', description: 'Option value to select.' },
          optionText: { type: 'string', description: 'Visible option label to select.' },
          optionIndex: { type: 'number', description: 'Zero-based option index.' },
          tabId: { type: 'number', description: 'Optional target browser tab ID.' },
        },
        additionalProperties: false,
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
        consequentialHint: true,
      },
    },
    {
      name: 'page_read_text',
      description: 'Read visible text from the active web page or a specific element.',
      inputSchema: {
        type: 'object',
        properties: {
          selector: { type: 'string', description: 'Optional CSS selector to scope text extraction.' },
          maxLength: { type: 'number', description: 'Maximum character length to return.' },
          tabId: { type: 'number', description: 'Optional target browser tab ID.' },
        },
        additionalProperties: false,
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
        consequentialHint: false,
      },
    },
    {
      name: 'page_list_links',
      description: 'List visible links on the active web page or within a container.',
      inputSchema: {
        type: 'object',
        properties: {
          selector: { type: 'string', description: 'Optional container CSS selector.' },
          filterText: { type: 'string', description: 'Optional substring filter for link text.' },
          limit: { type: 'number', description: 'Maximum number of links to return.' },
          includeHref: { type: 'boolean', description: 'Include destination URL in results.' },
          tabId: { type: 'number', description: 'Optional target browser tab ID.' },
        },
        additionalProperties: false,
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
        consequentialHint: false,
      },
    },
    {
      name: 'page_list_menu_items',
      description: 'List visible navigation and menu items on the active web page.',
      inputSchema: {
        type: 'object',
        properties: {
          selector: { type: 'string', description: 'Optional menu container CSS selector.' },
          limit: { type: 'number', description: 'Maximum number of menu items to return.' },
          tabId: { type: 'number', description: 'Optional target browser tab ID.' },
        },
        additionalProperties: false,
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
        consequentialHint: false,
      },
    },
    {
      name: 'page_list_form_items',
      description: 'List visible forms and their interactive fields on the active web page.',
      inputSchema: {
        type: 'object',
        properties: {
          selector: { type: 'string', description: 'Optional form CSS selector.' },
          limit: { type: 'number', description: 'Maximum number of form fields to return.' },
          tabId: { type: 'number', description: 'Optional target browser tab ID.' },
        },
        additionalProperties: false,
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
        consequentialHint: false,
      },
    },
    {
      name: 'page_fill_form',
      description: 'Fill multiple fields of a form on the active web page and optionally submit it.',
      inputSchema: {
        type: 'object',
        properties: {
          formSelector: { type: 'string', description: 'Optional form CSS selector.' },
          fields: {
            type: 'array',
            description: 'List of fields to populate.',
            items: {
              type: 'object',
              properties: {
                selector: { type: 'string' },
                label: { type: 'string' },
                name: { type: 'string' },
                placeholder: { type: 'string' },
                value: { type: 'string' },
                checked: { type: 'boolean' },
              },
              additionalProperties: false,
            },
          },
          submit: { type: 'boolean', description: 'Submit the form after filling fields.' },
          tabId: { type: 'number', description: 'Optional target browser tab ID.' },
        },
        required: ['fields'],
        additionalProperties: false,
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: true,
        consequentialHint: true,
      },
    },
    {
      name: 'page_fill_field',
      description: 'Fill a text input or textarea field on the active web page.',
      inputSchema: {
        type: 'object',
        properties: {
          selector: { type: 'string', description: 'CSS selector of the input or textarea.' },
          label: { type: 'string', description: 'Visible label associated with the field.' },
          placeholder: { type: 'string', description: 'Placeholder text of the field.' },
          value: { type: 'string', description: 'Text value to enter.' },
          clearFirst: { type: 'boolean', description: 'Clear existing value before typing.' },
          submit: { type: 'boolean', description: 'Press Enter after filling the field.' },
          tabId: { type: 'number', description: 'Optional target browser tab ID.' },
        },
        required: ['value'],
        additionalProperties: false,
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
        consequentialHint: true,
      },
    },
  ],
} as const;

export const DEFAULT_INTERACTION_PAGE_BODY = {
  lastAction: null,
  lastCallId: null,
  lastProcessedCallId: null,
  pendingCallDispatch: null,
  callDispatchEventId: 0,
  pendingClicked: null,
  clickedEventId: 0,
  pendingScrolled: null,
  scrolledEventId: 0,
  pendingEventCaptured: null,
  eventCapturedEventId: 0,
  pendingDropdownSelected: null,
  dropdownSelectedEventId: 0,
  pendingTextRead: null,
  textReadEventId: 0,
  pendingLinksListed: null,
  linksListedEventId: 0,
  pendingMenuItemsListed: null,
  menuItemsListedEventId: 0,
  pendingFormItemsListed: null,
  formItemsListedEventId: 0,
  pendingFormFilled: null,
  formFilledEventId: 0,
  pendingFieldFilled: null,
  fieldFilledEventId: 0,
  pendingPageMap: null,
  pageMapEventId: 0,
  pendingPostActionMapTabId: null,
  postActionMapEventId: 0,
  lastMappedTabUrlKey: null,
  lastMappedAt: 0,
  pendingResult: null,
  resultEventId: 0,
  pendingError: null,
  errorEventId: 0,
  pendingStorePublish: null,
  storePublishEventId: 0,
  toolsPublishEventId: 0,
} as const;
