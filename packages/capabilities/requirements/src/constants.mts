export const __ID__ = 'requirements';

export const AIM =
  'Normalize, reconcile session coherence, extract deal-breakers, and compute search signatures for housing requirements';

export const SignalType = {
  SYNC: 'requirements.sync',
  MARK_SEARCHED: 'requirements.mark-searched',
  RESET: 'requirements.reset',
  UPDATED: 'requirements.updated',
  SEARCH_MARKED: 'requirements.search-marked',
  ERROR: 'requirements.error',
} as const;

export const DataType = {
  BODY: 'requirements.body',
  SYNC_PAYLOAD: 'requirements.sync.payload',
  MARK_SEARCHED_PAYLOAD: 'requirements.mark-searched.payload',
  UPDATED_RESULT: 'requirements.updated.result',
  SEARCH_MARKED_RESULT: 'requirements.search-marked.result',
  ERROR_RESULT: 'requirements.error.result',
} as const;

export const REQUIREMENT_OPERATIONS = ['buy', 'rent', 'new_build', 'investment'] as const;
export const REQUIREMENT_BUILDING_TYPES = ['new_build', 'resale', 'indifferent'] as const;
export const REQUIREMENT_CONSTRUCTION_PHASES = [
  'off_plan',
  'under_construction',
  'key_ready',
] as const;
export const REQUIREMENT_CONDITIONS = ['renovated', 'good', 'needs_renovation'] as const;
export const ONPAGE_SEARCH_CHOICES = ['new_tab', 'replace', 'filter'] as const;

export const REQUIREMENT_POSITIVE_NUMERIC_KEYS: readonly string[] = [
  'minPrice',
  'maxPrice',
  'minRooms',
  'minBathrooms',
  'minAreaM2',
  'minFloor',
  'maxRenovationBudget',
];

export const REQUIREMENT_LOCALIZED_LIST_KEYS: readonly string[] = [
  'propertyTypes',
  'mustHave',
  'dealBreakers',
  'commonAmenities',
];

export const REQUIREMENT_SEARCH_SIGNATURE_KEYS: readonly string[] = [
  'operation',
  'buildingType',
  'propertyTypes',
  'zones',
  'minRooms',
  'minBathrooms',
  'minPrice',
  'maxPrice',
  'minAreaM2',
  'mustHave',
  'dealBreakers',
];

export const REQUIREMENT_TERM_NORMALIZATION_ES: Record<string, string> = {
  apartment: 'piso',
  apartments: 'piso',
  flat: 'piso',
  flats: 'piso',
  house: 'casa',
  houses: 'casa',
  villa: 'chalet',
  attic: 'ático',
  penthouse: 'ático',
  duplex: 'dúplex',
  studio: 'estudio',
  'ground floor': 'bajo',
  garage: 'garaje',
  garages: 'garaje',
  parking: 'garaje',
  'parking space': 'garaje',
  terrace: 'terraza',
  terraces: 'terraza',
  balcony: 'balcón',
  balconies: 'balcón',
  elevator: 'ascensor',
  lift: 'ascensor',
  bright: 'luminoso',
  pool: 'piscina',
  'swimming pool': 'piscina',
  gym: 'gimnasio',
  garden: 'jardín',
  storage: 'trastero',
  'storage room': 'trastero',
  store_room: 'trastero',
  'air conditioning': 'aire acondicionado',
  south: 'sur',
  north: 'norte',
  east: 'este',
  west: 'oeste',
  southeast: 'sureste',
  southwest: 'suroeste',
  northeast: 'noreste',
  northwest: 'noroeste',
};

export const DEFAULT_REQUIREMENTS_BODY = {
  lastExecutedSearchSignature: null as string | null,
  updatedEventId: 0,
  searchMarkedEventId: 0,
  errorEventId: 0,
};
