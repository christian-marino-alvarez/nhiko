export const SIDE_PANEL_CAPABILITY_ID = 'side-panel';
export const ENGINE_SIDE_PANEL_CAPABILITY_ID = 'engine-side-panel';
export const OFFSCREEN_SIDE_PANEL_CAPABILITY_ID = 'offscreen-side-panel';
export const PAGES_SIDE_PANEL_CAPABILITY_ID = 'pages-side-panel';
export const PAGES_SIDE_PANEL_VIEW_CAPABILITY_ID = 'pages-side-panel-view';

export const SIDE_PANEL_DEFAULT_LANGUAGE = 'es';
export const SIDE_PANEL_STATE_STORAGE_KEY = 'nhiko:side-panel:state';
export const SIDE_PANEL_USER_PROPERTIES_KEY = 'nhiko:user-data:properties';
export const SIDE_PANEL_USER_PROPERTIES_INDEX_KEY = 'nhiko:user-data:properties:index';
export const SIDE_PANEL_USER_PROPERTY_DETAIL_PREFIX = 'nhiko:user-data:properties:detail:';
export const SIDE_PANEL_USER_REQUIREMENTS_KEY = 'nhiko:user-data:requirements';
export const SIDE_PANEL_HOST_ELEMENT_ID = 'nhiko-saved-properties-drawer-host';
export const SIDE_PANEL_RUNTIME_MESSAGE_TYPE = 'nhiko:side-panel:action';
export const SIDE_PANEL_OPEN_NATIVE_MESSAGE_TYPE = 'nhiko:side-panel:open-native';
export const SIDE_PANEL_WORKSPACE_OPEN_EVENT = 'workspace.open';
export const SIDE_PANEL_HTML_PATH = 'app/sidepanel/index.html';
export const SIDE_PANEL_CALL_DEDUPE_MS = 2000;
export const SIDE_PANEL_OPEN_DEDUPE_MS = 2000;
export const SIDE_PANEL_SNAPSHOT_DEDUPE_MS = 1000;
export const SIDE_PANEL_POST_OPEN_SYNC_COOLDOWN_MS = 500;

export const SignalType = {
  OPEN: 'side-panel.open',
  CLOSE: 'side-panel.close',
  SYNC: 'side-panel.sync',
  RATE: 'side-panel.rate',
  REMOVE: 'side-panel.remove',
  OPEN_WORKSPACE: 'side-panel.open-workspace',
  VIEW_RENDER: 'side-panel.view.render',
  VIEW_ACTION: 'side-panel.view.action',

  OPENED: 'side-panel.opened',
  CLOSED: 'side-panel.closed',
  SYNCED: 'side-panel.synced',
  RATED: 'side-panel.rated',
  REMOVED: 'side-panel.removed',
  RESULT: 'side-panel.result',
  ERROR: 'side-panel.error',
} as const;

export const DataType = {
  OPEN_PAYLOAD: 'side-panel.open.payload',
  CLOSE_PAYLOAD: 'side-panel.close.payload',
  SYNC_PAYLOAD: 'side-panel.sync.payload',
  RATE_PAYLOAD: 'side-panel.rate.payload',
  REMOVE_PAYLOAD: 'side-panel.remove.payload',
  OPEN_WORKSPACE_PAYLOAD: 'side-panel.open-workspace.payload',
  VIEW_RENDER_PAYLOAD: 'side-panel.view.render.payload',
  VIEW_ACTION_RESULT: 'side-panel.view.action.result',
  OPENED_RESULT: 'side-panel.opened.result',
  CLOSED_RESULT: 'side-panel.closed.result',
  SYNCED_RESULT: 'side-panel.synced.result',
  RATED_RESULT: 'side-panel.rated.result',
  REMOVED_RESULT: 'side-panel.removed.result',
  RESULT_PAYLOAD: 'side-panel.result.payload',
  ERROR_PAYLOAD: 'side-panel.error.payload',
} as const;

export const SIDE_PANEL_STORAGE_EVENTS = {
  CALL: 'side-panel.call',
  RESULT: 'side-panel.result',
  ERROR: 'side-panel.error',
  STATE: 'side-panel.state',
  TOOLS: 'side-panel.tools',
  USER_DATA_RESULT: 'user-data.result',
  USER_DATA_SNAPSHOT: 'user-data.snapshot',
} as const;

export const SIDE_PANEL_WORKSPACE_TABS = [
  'properties',
  'appointments',
  'history',
  'personal-data',
  'sensitive-data',
] as const;

export const SIDE_PANEL_TOOL_NAMES = [
  'open_saved_properties',
  'close_saved_properties',
  'open_workspace',
] as const;

export const SIDE_PANEL_TOOL_TO_SIGNAL = {
  open_saved_properties: SignalType.OPEN,
  close_saved_properties: SignalType.CLOSE,
  open_workspace: SignalType.OPEN_WORKSPACE,
} as const;

export const SIDE_PANEL_INTERNAL_CALL_NAMES = {
  RATE: 'rate_saved_property',
  REMOVE: 'remove_saved_property',
} as const;

export const SIDE_PANEL_CALL_TO_SIGNAL = {
  ...SIDE_PANEL_TOOL_TO_SIGNAL,
  [SIDE_PANEL_INTERNAL_CALL_NAMES.RATE]: SignalType.RATE,
  [SIDE_PANEL_INTERNAL_CALL_NAMES.REMOVE]: SignalType.REMOVE,
} as const;

export const SIDE_PANEL_DEFAULT_TOOL_DESCRIPTORS_ES = [
  {
    name: 'open_saved_properties',
    description:
      'Open the lateral saved-properties side panel showing the user selected homes with star ratings and requirement match scores. Call whenever the user asks to see their saved properties or confirms opening the list.',
    inputSchema: {
      type: 'object',
      properties: {
        highlightPropertyId: {
          type: 'string',
          description: 'Optional property id to highlight inside the side panel',
        },
        reason: {
          type: 'string',
          description: 'Short reason why the side panel is being opened',
        },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, consequentialHint: false },
  },
  {
    name: 'close_saved_properties',
    description: 'Close or hide the lateral saved-properties side panel when the user asks to close it',
    inputSchema: {
      type: 'object',
      properties: {
        reason: {
          type: 'string',
          description: 'Optional reason for closing the panel',
        },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, consequentialHint: false },
  },
  {
    name: 'open_workspace',
    description:
      'Open or focus Nhiko full-tab Workspace app at a specific section: properties (saved homes, personal notes, portal links, and browser bookmarks sync), appointments (scheduled property visits), history (browsing history), personal-data (saved name and search requirements), or sensitive-data (local storage transparency, JSON inspection/export, and selective or full deletion). Call whenever the user asks to open the full app or any of these sections.',
    inputSchema: {
      type: 'object',
      properties: {
        tab: {
          type: 'string',
          enum: ['properties', 'appointments', 'history', 'personal-data', 'sensitive-data'],
          description: 'Workspace section tab to open (defaults to properties)',
        },
        propertyId: {
          type: 'string',
          description: 'Optional saved property id to focus inside the properties tab',
        },
        reason: {
          type: 'string',
          description: 'Short reason why the workspace is being opened',
        },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, consequentialHint: false },
  },
] as const;

export const SIDE_PANEL_DEFAULT_TOOL_DESCRIPTORS_EN = [
  {
    name: 'open_saved_properties',
    description:
      'Open the lateral saved-properties side panel showing saved homes with 1 to 5 star ratings and requirement match scores. Call when the user asks to view saved listings or confirms opening the panel.',
    inputSchema: {
      type: 'object',
      properties: {
        highlightPropertyId: {
          type: 'string',
          description: 'Optional property id to highlight inside the side panel',
        },
        reason: {
          type: 'string',
          description: 'Short reason why the side panel is being opened',
        },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, consequentialHint: false },
  },
  {
    name: 'close_saved_properties',
    description: 'Close or hide the lateral saved-properties side panel',
    inputSchema: {
      type: 'object',
      properties: {
        reason: {
          type: 'string',
          description: 'Optional reason for closing the panel',
        },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, consequentialHint: false },
  },
  {
    name: 'open_workspace',
    description:
      'Open or focus Nhiko full-tab Workspace app at a specific section: properties (saved homes, personal notes, portal links, and browser bookmarks sync), appointments (scheduled property visits), history (browsing history), personal-data (saved name and search requirements), or sensitive-data (local storage transparency, JSON inspection/export, and selective or full deletion). Call whenever the user asks to open the full app or any of these sections.',
    inputSchema: {
      type: 'object',
      properties: {
        tab: {
          type: 'string',
          enum: ['properties', 'appointments', 'history', 'personal-data', 'sensitive-data'],
          description: 'Workspace section tab to open (defaults to properties)',
        },
        propertyId: {
          type: 'string',
          description: 'Optional saved property id to focus inside the properties tab',
        },
        reason: {
          type: 'string',
          description: 'Short reason why the workspace is being opened',
        },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, consequentialHint: false },
  },
] as const;

export const DEFAULT_SIDE_PANEL_TOOLS: Record<
  'es' | 'en',
  readonly {
    readonly name: string;
    readonly description: string;
    readonly inputSchema: Record<string, unknown>;
    readonly annotations?: Record<string, unknown>;
  }[]
> = {
  es: SIDE_PANEL_DEFAULT_TOOL_DESCRIPTORS_ES,
  en: SIDE_PANEL_DEFAULT_TOOL_DESCRIPTORS_EN,
};

export interface SidePanelLocaleLabels {
  numberLocale: string;
  ratingAriaLabel: string;
  panelTitle: string;
  panelSubtitle: string;
  emptyTitle: string;
  emptyHint: string;
  matchSuffix: string;
  autoBadge: string;
  manualBadge: string;
  resetRatingTitle: string;
  openWorkspace: string;
  openListing: string;
  originPrefix: string;
  notesUnitSingular: string;
  notesUnitPlural: string;
  bookmarkBadge: string;
  removeProperty: string;
  closePanel: string;
  newBadge: string;
  requirementsTitle: string;
  noPrice: string;
  roomsUnit: string;
  bathroomsUnit: string;
  terraceFeature: string;
  garageFeature: string;
  elevatorFeature: string;
  priceLabel: string;
  zoneLabel: string;
  roomsLabel: string;
  bathroomsLabel: string;
  areaLabel: string;
  mustHaveLabel: string;
  dealBreakersLabel: string;
  statusLabels: Record<string, string>;
}

export const SIDE_PANEL_LABELS_BY_LANGUAGE: Record<string, SidePanelLocaleLabels> = {
  es: {
    numberLocale: 'es-ES',
    ratingAriaLabel: 'Valoración',
    panelTitle: 'Pisos guardados',
    panelSubtitle: 'Ajuste a tus requisitos y valoración',
    emptyTitle: 'Todavía no has guardado ningún piso',
    emptyHint: 'Dile a Nhiko que guarde una vivienda mientras navegas y aparecerá aquí con su puntuación.',
    matchSuffix: '% ajuste',
    autoBadge: 'Auto',
    manualBadge: 'Tu nota',
    resetRatingTitle: 'Restaurar estrellas automáticas',
    openWorkspace: 'Abrir aplicación completa',
    openListing: 'Ver ficha',
    originPrefix: 'Origen',
    notesUnitSingular: 'nota',
    notesUnitPlural: 'notas',
    bookmarkBadge: 'Favorito',
    removeProperty: 'Quitar',
    closePanel: 'Cerrar panel',
    newBadge: 'Recién guardado',
    requirementsTitle: 'Tus requisitos activos',
    noPrice: 'Precio sin indicar',
    roomsUnit: 'habs',
    bathroomsUnit: 'baños',
    terraceFeature: 'Terraza',
    garageFeature: 'Garaje',
    elevatorFeature: 'Ascensor',
    priceLabel: 'Precio',
    zoneLabel: 'Zona',
    roomsLabel: 'Habitaciones',
    bathroomsLabel: 'Baños',
    areaLabel: 'Superficie',
    mustHaveLabel: 'Extras',
    dealBreakersLabel: 'Descartes',
    statusLabels: {
      favorite: 'Favorito',
      comparing: 'Comparando',
      visited: 'Visitado',
      seen: 'Visto',
      discarded: 'Descartado',
    },
  },
  en: {
    numberLocale: 'en-US',
    ratingAriaLabel: 'Rating',
    panelTitle: 'Saved homes',
    panelSubtitle: 'Requirement match and star ratings',
    emptyTitle: 'No saved homes yet',
    emptyHint: 'Ask Nhiko to save a listing while browsing and it will appear here with its match score.',
    matchSuffix: '% match',
    autoBadge: 'Auto',
    manualBadge: 'Your rating',
    resetRatingTitle: 'Reset to automatic stars',
    openWorkspace: 'Open full workspace',
    openListing: 'View listing',
    originPrefix: 'Source',
    notesUnitSingular: 'note',
    notesUnitPlural: 'notes',
    bookmarkBadge: 'Bookmark',
    removeProperty: 'Remove',
    closePanel: 'Close panel',
    newBadge: 'Just saved',
    requirementsTitle: 'Active requirements',
    noPrice: 'Price not listed',
    roomsUnit: 'beds',
    bathroomsUnit: 'baths',
    terraceFeature: 'Terrace',
    garageFeature: 'Garage',
    elevatorFeature: 'Elevator',
    priceLabel: 'Budget',
    zoneLabel: 'Area',
    roomsLabel: 'Bedrooms',
    bathroomsLabel: 'Bathrooms',
    areaLabel: 'Area m²',
    mustHaveLabel: 'Must-haves',
    dealBreakersLabel: 'Deal-breakers',
    statusLabels: {
      favorite: 'Favorite',
      comparing: 'Comparing',
      visited: 'Visited',
      seen: 'Seen',
      discarded: 'Discarded',
    },
  },
  fr: {
    numberLocale: 'fr-FR',
    ratingAriaLabel: 'Note',
    panelTitle: 'Biens enregistrés',
    panelSubtitle: 'Adéquation aux critères et étoiles',
    emptyTitle: 'Aucun bien enregistré',
    emptyHint: 'Demandez à Nhiko de sauvegarder un bien pour le voir ici avec sa note.',
    matchSuffix: '% accord',
    autoBadge: 'Auto',
    manualBadge: 'Votre note',
    resetRatingTitle: 'Rétablir les étoiles automatiques',
    openWorkspace: 'Ouvrir l’espace complet',
    openListing: 'Voir la fiche',
    originPrefix: 'Source',
    notesUnitSingular: 'note',
    notesUnitPlural: 'notes',
    bookmarkBadge: 'Favori',
    removeProperty: 'Retirer',
    closePanel: 'Fermer',
    newBadge: 'Nouveau',
    requirementsTitle: 'Critères actifs',
    noPrice: 'Prix non précisé',
    roomsUnit: 'ch.',
    bathroomsUnit: 'sdb',
    terraceFeature: 'Terrasse',
    garageFeature: 'Garage',
    elevatorFeature: 'Ascenseur',
    priceLabel: 'Budget',
    zoneLabel: 'Quartier',
    roomsLabel: 'Chambres',
    bathroomsLabel: 'Salles de bain',
    areaLabel: 'Surface',
    mustHaveLabel: 'Atouts',
    dealBreakersLabel: 'Exclusions',
    statusLabels: {
      favorite: 'Favori',
      comparing: 'Comparé',
      visited: 'Visité',
      seen: 'Vu',
      discarded: 'Écarté',
    },
  },
  de: {
    numberLocale: 'de-DE',
    ratingAriaLabel: 'Bewertung',
    panelTitle: 'Gespeicherte Immobilien',
    panelSubtitle: 'Trefferquote und Sternebewertung',
    emptyTitle: 'Noch keine Immobilien gespeichert',
    emptyHint: 'Bitte Nhiko beim Stöbern eine Wohnung zu speichern, um sie hier zu vergleichen.',
    matchSuffix: '% Treffer',
    autoBadge: 'Auto',
    manualBadge: 'Deine Note',
    resetRatingTitle: 'Automatische Sterne wiederherstellen',
    openWorkspace: 'Vollansicht öffnen',
    openListing: 'Exposé ansehen',
    originPrefix: 'Quelle',
    notesUnitSingular: 'Notiz',
    notesUnitPlural: 'Notizen',
    bookmarkBadge: 'Lesezeichen',
    removeProperty: 'Entfernen',
    closePanel: 'Schließen',
    newBadge: 'Neu gespeichert',
    requirementsTitle: 'Aktive Suchkriterien',
    noPrice: 'Preis offen',
    roomsUnit: 'Zi.',
    bathroomsUnit: 'Bäder',
    terraceFeature: 'Terrasse',
    garageFeature: 'Garage',
    elevatorFeature: 'Aufzug',
    priceLabel: 'Budget',
    zoneLabel: 'Lage',
    roomsLabel: 'Zimmer',
    bathroomsLabel: 'Bäder',
    areaLabel: 'Fläche',
    mustHaveLabel: 'Extras',
    dealBreakersLabel: 'Ausschluss',
    statusLabels: {
      favorite: 'Favorit',
      comparing: 'Vergleich',
      visited: 'Besichtigt',
      seen: 'Gesehen',
      discarded: 'Verworfen',
    },
  },
  ja: {
    numberLocale: 'ja-JP',
    ratingAriaLabel: '評価',
    panelTitle: '保存済み物件',
    panelSubtitle: '条件一致度と星評価',
    emptyTitle: 'まだ保存された物件はありません',
    emptyHint: '閲覧中にNhikoへ保存を頼むと、条件一致度付きでここに表示されます。',
    matchSuffix: '% 一致',
    autoBadge: '自動',
    manualBadge: '手動評価',
    resetRatingTitle: '自動評価に戻す',
    openWorkspace: 'フルワークスペースを開く',
    openListing: '物件詳細を見る',
    originPrefix: '掲載元',
    notesUnitSingular: '件のメモ',
    notesUnitPlural: '件のメモ',
    bookmarkBadge: 'ブックマーク',
    removeProperty: '削除',
    closePanel: '閉じる',
    newBadge: '新着保存',
    requirementsTitle: '現在の希望条件',
    noPrice: '価格未設定',
    roomsUnit: '部屋',
    bathroomsUnit: '浴室',
    terraceFeature: 'テラス',
    garageFeature: 'ガレージ',
    elevatorFeature: 'エレベーター',
    priceLabel: '予算',
    zoneLabel: 'エリア',
    roomsLabel: '部屋数',
    bathroomsLabel: '浴室',
    areaLabel: '面積',
    mustHaveLabel: '希望設備',
    dealBreakersLabel: 'NG条件',
    statusLabels: {
      favorite: 'お気に入り',
      comparing: '比較中',
      visited: '内見済み',
      seen: '閲覧済み',
      discarded: '除外',
    },
  },
};

export const DEFAULT_SIDE_PANEL_BODY = {
  isOpen: false,
  language: SIDE_PANEL_DEFAULT_LANGUAGE,
  highlightedPropertyId: null,
  items: [],
  requirements: null,
  lastAction: null,
  lastCallId: null,
  pendingOpened: null,
  pendingClosed: null,
  pendingSynced: null,
  pendingRated: null,
  pendingRemoved: null,
  pendingResult: null,
  pendingError: null,
  pendingStorePublish: null,
  pendingCallDispatch: null,
  pendingToolsPublish: null,
  pendingWorkspaceOpen: null,
} as const;

export const DEFAULT_SIDE_PANEL_VIEW_BODY = {
  ready: false,
} as const;
