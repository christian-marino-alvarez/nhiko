import type {
  UserDataBody,
  UserDataToolDefinition,
  AdvisorKnowledgeEntry,
} from './types.mts';

export const USER_DATA_UCA_ID = 'user-data';

export const SignalType = {
  SAVE_REQUIREMENTS: 'user-data.save-requirements',
  SAVE_USER_DATA: 'user-data.save-user-data',
  GET_REQUIREMENTS: 'user-data.get-requirements',
  SAVE_PROPERTY: 'user-data.save-property',
  INGEST_LISTINGS: 'user-data.ingest-listings',
  QUERY_PROPERTIES: 'user-data.query-properties',
  SAVE_APPOINTMENT: 'user-data.save-appointment',
  QUERY_APPOINTMENTS: 'user-data.query-appointments',
  SAVE_FAVORITE_PAGE: 'user-data.save-favorite-page',
  QUERY_FAVORITE_PAGES: 'user-data.query-favorite-pages',
  BUILD_REPORT: 'user-data.build-report',
  QUERY_ADVISOR_KNOWLEDGE: 'user-data.query-advisor-knowledge',
  SAVE_ADVISOR_KNOWLEDGE: 'user-data.save-advisor-knowledge',
  CALL: 'user-data.call',
  DISPATCH: 'user-data.dispatch',
  CANCEL: 'user-data.cancel',

  RESULT: 'user-data.result',
  SNAPSHOT: 'user-data.snapshot',
  COMPLETED: 'user-data.completed',
  FAILED: 'user-data.failed',
  ERROR: 'user-data.error',
} as const;

export const DataType = {
  BODY: 'user-data.body',
  SAVE_REQUIREMENTS_PAYLOAD: 'user-data.save-requirements.payload',
  SAVE_USER_DATA_PAYLOAD: 'user-data.save-user-data.payload',
  GET_REQUIREMENTS_PAYLOAD: 'user-data.get-requirements.payload',
  SAVE_PROPERTY_PAYLOAD: 'user-data.save-property.payload',
  INGEST_LISTINGS_PAYLOAD: 'user-data.ingest-listings.payload',
  QUERY_PROPERTIES_PAYLOAD: 'user-data.query-properties.payload',
  SAVE_APPOINTMENT_PAYLOAD: 'user-data.save-appointment.payload',
  QUERY_APPOINTMENTS_PAYLOAD: 'user-data.query-appointments.payload',
  SAVE_FAVORITE_PAGE_PAYLOAD: 'user-data.save-favorite-page.payload',
  QUERY_FAVORITE_PAGES_PAYLOAD: 'user-data.query-favorite-pages.payload',
  BUILD_REPORT_PAYLOAD: 'user-data.build-report.payload',
  QUERY_ADVISOR_KNOWLEDGE_PAYLOAD: 'user-data.query-advisor-knowledge.payload',
  SAVE_ADVISOR_KNOWLEDGE_PAYLOAD: 'user-data.save-advisor-knowledge.payload',
  CALL_PAYLOAD: 'user-data.call.payload',
  DISPATCH_PAYLOAD: 'user-data.dispatch.payload',
  CANCEL_PAYLOAD: 'user-data.cancel.payload',

  RESULT_PAYLOAD: 'user-data.result.payload',
  SNAPSHOT_PAYLOAD: 'user-data.snapshot.payload',
  COMPLETED_RESULT: 'user-data.completed.result',
  FAILED_RESULT: 'user-data.failed.result',
  ERROR_PAYLOAD: 'user-data.error.payload',
} as const;

export const DEFAULT_USER_DATA_LANGUAGE = 'es';
export const MAX_USER_DATA_DISPATCH_QUEUE = 6;

export const USER_DATA_TOOL_NAMES = [
  'save_requirements',
  'save_user_data',
  'get_requirements',
  'save_property',
  'query_properties',
  'save_appointment',
  'query_appointments',
  'save_favorite_page',
  'query_favorite_pages',
  'build_user_report',
  'query_advisor_knowledge',
  'save_advisor_knowledge',
] as const;

export const USER_DATA_ZERO_ARG_FAST_PATH_TOOLS = ['get_requirements'] as const;

export const MINIMUM_REQUIREMENT_DEFINITIONS: ReadonlyArray<{
  readonly key: string;
  readonly label: string;
  readonly storageKeys: readonly string[];
}> = [
  {
    key: 'operation',
    label: 'operation',
    storageKeys: ['operation'],
  },
  {
    key: 'building_type',
    label: 'building_type',
    storageKeys: ['buildingType'],
  },
  {
    key: 'min_square_meters',
    label: 'min_square_meters',
    storageKeys: ['minAreaM2'],
  },
  {
    key: 'min_rooms',
    label: 'min_rooms',
    storageKeys: ['minRooms'],
  },
  {
    key: 'zone',
    label: 'zone',
    storageKeys: ['zones'],
  },
  {
    key: 'max_price',
    label: 'max_price',
    storageKeys: ['maxPrice'],
  },
] as const;

export const USER_DATA_ENUMS = {
  UserDataToolName: USER_DATA_TOOL_NAMES,
} as const;

export const USER_DATA_STORAGE_EVENTS = {
  USER_DATA_CALL: 'user-data.call',
  USER_DATA_RESULT: 'user-data.result',
  USER_DATA_ERROR: 'user-data.error',
  TOOLS: 'user-data.tools',
} as const;

export const USER_DATA_REQUIREMENTS_KEY = 'nhiko:user-data:requirements';
export const USER_DATA_PROFILE_KEY = 'nhiko:user-data:profile';
export const USER_DATA_PROPERTIES_INDEX_KEY = 'nhiko:user-data:properties:index';
export const USER_DATA_PROPERTY_DETAIL_PREFIX = 'nhiko:user-data:properties:detail:';
export const USER_DATA_APPOINTMENTS_KEY = 'nhiko:user-data:appointments';
export const USER_DATA_FAVORITE_PAGES_KEY = 'nhiko:user-data:favorite-pages';
export const USER_DATA_ADVISOR_KNOWLEDGE_KEY = 'nhiko:user-data:advisor-knowledge';

export const MAX_STORED_PROPERTIES = 500;
export const MAX_STORED_APPOINTMENTS = 200;
export const MAX_STORED_FAVORITE_PAGES = 200;
export const MAX_STORED_KNOWLEDGE = 200;
export const DEFAULT_QUERY_LIMIT = 6;

export const DEFAULT_USER_DATA_BODY: UserDataBody = {
  hydrated: false,
  requirements: null,
  userProfile: null,
  propertiesIndex: [],
  appointments: [],
  favoritePages: [],
  advisorKnowledge: [],
  lastResult: null,
  resultEventId: 0,
  snapshotEventId: 0,
  lastError: undefined,
  errorEventId: 0,
  lastProcessedCallId: undefined,
  llmSessionReady: false,
  llmInferEventId: 0,
  llmCancelEventId: 0,
  pendingLlmInferPayload: null,
  activeDispatch: null,
  activeToolCall: null,
  pendingDispatchQueue: [],
  storeDispatchEventId: 0,
  pendingStoreDispatch: null,
  completedEventId: 0,
  pendingCompletedResult: null,
  failedEventId: 0,
  pendingFailedResult: null,
  toolsPublishId: 0,
};

export const DEFAULT_ADVISOR_KNOWLEDGE: readonly AdvisorKnowledgeEntry[] = [
  {
    id: 'tech_plumbing',
    category: 'technical',
    title: 'Fontanería y bajantes en vivienda usada',
    summary:
      'Comprobar material de tuberías (cobre, PEX o multicapa son buenas; plomo o hierro galvanizado en fincas previas a 1980 exigen reforma integral de 3.000-6.000 €), presión abriendo dos grifos a la vez, manchas de humedad en techos de baños y estado de bajantes comunitarias.',
    tags: ['fontaneria', 'tuberias', 'plomo', 'bajantes', 'humedades', 'reforma'],
    updatedAt: 1700000000000,
  },
  {
    id: 'tech_electrical',
    category: 'technical',
    title: 'Instalación eléctrica, cuadro y boletín CIE',
    summary:
      'Verificar cuadro eléctrico moderno con diferencial de 30 mA y magnetotérmicos independientes (cocina/horno, lavadora, climatización, alumbrado), existencia de toma de tierra y cableado libre de tela/trenzados antiguos; sin toma de tierra ni boletín CIE vigente la reforma eléctrica ronda 3.500-7.000 €.',
    tags: ['electricidad', 'instalacion electrica', 'cuadro', 'boletin', 'toma de tierra', 'reforma'],
    updatedAt: 1700000000000,
  },
  {
    id: 'tech_facade_elevator',
    category: 'technical',
    title: 'Fachada, ITE/IEE, ascensor y derramas',
    summary:
      'Revisar grietas estructurales, estado de fachada, cubierta y si el edificio tiene ITE/IEE favorable. Comprobar presencia de ascensor y si baja a cota cero: instalar ascensor en finca sin él puede suponer derramas de 10.000-20.000 € por vecino y reduce mucho la liquidez y tasación.',
    tags: ['fachada', 'ite', 'ascensor', 'cota cero', 'derrama', 'estructura', 'comunidad'],
    updatedAt: 1700000000000,
  },
  {
    id: 'appraisal_floor_height',
    category: 'appraisal',
    title: 'Altura de planta, luz, ruido y valor de tasación',
    summary:
      'Los pisos altos (3ª-4ª planta en adelante y áticos) tienen más luz natural, menos ruido callejero y mayor intimidad, por lo que cotizan y tasan un 8%-18% más caros por m² que bajos o primeros interiores. Un bajo o primero sin ascensor o interior sufre fuerte descuento en tasación ECO.',
    tags: ['altura', 'planta', 'pisos altos', 'bajo', 'luz', 'tasacion', 'precio'],
    updatedAt: 1700000000000,
  },
  {
    id: 'appraisal_mortgage_rule',
    category: 'appraisal',
    title: 'Tasación bancaria (Orden ECO/805/2003) e hipoteca',
    summary:
      'El banco financia normalmente hasta el 80% del MENOR valor entre precio de compraventa y tasación homologada. Si pides 300.000 € por un piso que tasa en 270.000 €, el banco solo presta el 80% de 270.000 € (216.000 €) y el comprador debe aportar la diferencia más un 10%-12% de impuestos y gastos.',
    tags: ['tasacion', 'tasador', 'hipoteca', 'entrada', 'testigos', 'banco', 'financiacion'],
    updatedAt: 1700000000000,
  },
  {
    id: 'appraisal_surroundings',
    category: 'appraisal',
    title: 'Servicios del entorno y liquidez de reventa',
    summary:
      'El tasador y la demanda real ponderan transporte público cercano (metro/tren/bus a < 8 min), supermercados, centros de salud, colegios, zonas verdes y ausencia de locales ruidosos o tráfico pesado. Buenos servicios sostienen el valor de tasación incluso en ciclos bajistas.',
    tags: ['servicios', 'entorno', 'transporte', 'colegios', 'ruido', 'barrio', 'reventa'],
    updatedAt: 1700000000000,
  },
  {
    id: 'mortgage_effort_costs',
    category: 'mortgage',
    title: 'Hipotecas, tasa de esfuerzo y gastos de compraventa',
    summary:
      'La cuota hipotecaria no debería superar el 30%-35% de los ingresos netos mensuales del hogar. Hay que sumar un 10%-12% adicional al precio en gastos (ITP según CCAA en segunda mano o 10% IVA + AJD en obra nueva, más notaría, registro y gestoría) y vigilar comisiones por bonificaciones vinculadas.',
    tags: ['hipoteca', 'cuota', 'esfuerzo', 'gastos', 'itp', 'iva', 'fija', 'mixta', 'variable'],
    updatedAt: 1700000000000,
  },
  {
    id: 'macro_euribor',
    category: 'macro',
    title: 'Euríbor a 12 meses y sensibilidad macroeconómica',
    summary:
      'El Euríbor a 12 meses (publicado mensualmente por EMMI y el Banco de España) marca el coste de las hipotecas variables y la fijación de ofertas fijas/mixtas según las decisiones de tipos del BCE. Cada subida de 1 punto porcentual encarece unos 50-55 € al mes por cada 100.000 € financiados a 25-30 años.',
    tags: ['euribor', 'bce', 'tipos de interes', 'macroeconomia', 'inflacion', 'cuota'],
    updatedAt: 1700000000000,
  },
  {
    id: 'source_bde_euribor',
    category: 'sources',
    title: 'Banco de España — Euríbor oficial y tipos de interés',
    summary:
      'Fuente oficial en España para consultar el Euríbor a 12 meses publicado en el BOE y estadísticas de tipos medios hipotecarios.',
    sourceName: 'Banco de España',
    sourceUrl: 'https://www.bde.es/wbe/es/estadisticas/temas/tipos-interes/',
    tags: ['fuente', 'euribor', 'banco de espana', 'boe', 'hipotecas', 'macroeconomia'],
    updatedAt: 1700000000000,
  },
  {
    id: 'source_ine_ipv',
    category: 'sources',
    title: 'INE — Índice de Precios de Vivienda (IPV) y compraventas',
    summary:
      'Fuente estadística oficial del Instituto Nacional de Estadística para verificar la evolución real de precios de vivienda nueva y usada por comunidad autónoma.',
    sourceName: 'INE',
    sourceUrl: 'https://www.ine.es/dyngs/INEbase/es/operacion.htm?c=Estadistica_C&cid=1254736152838&menu=ultiDatos&idp=1254735576757',
    tags: ['fuente', 'ine', 'ipv', 'precios', 'macroeconomia', 'estadisticas'],
    updatedAt: 1700000000000,
  },
  {
    id: 'source_catastro',
    category: 'sources',
    title: 'Sede Electrónica del Catastro — Superficie real y año',
    summary:
      'Permite comprobar de forma gratuita la superficie construida real, año de construcción, uso y división horizontal de un inmueble antes de ofertar.',
    sourceName: 'Catastro',
    sourceUrl: 'https://www.sedecatastro.gob.es/',
    tags: ['fuente', 'catastro', 'metros', 'superficie', 'ano construccion', 'tasacion'],
    updatedAt: 1700000000000,
  },
  {
    id: 'source_registradores',
    category: 'sources',
    title: 'Colegio de Registradores — Nota Simple y cargas',
    summary:
      'Fuente oficial para solicitar Nota Simple y comprobar titularidad, cargas, embargos, hipotecas previas y metros registrales.',
    sourceName: 'Registradores de España',
    sourceUrl: 'https://sede.registradores.org/',
    tags: ['fuente', 'nota simple', 'registro', 'cargas', 'embargos', 'compraventa'],
    updatedAt: 1700000000000,
  },
  {
    id: 'source_mivau_tasaciones_ccaa',
    category: 'sources',
    title: 'MIVAU — Valor tasado oficial de la vivienda por Comunidades Autónomas',
    summary:
      'Estadística oficial del Ministerio de Vivienda y Agenda Urbana sobre el valor tasado €/m² de vivienda libre desglosado por comunidades autónomas y provincias.',
    sourceName: 'Ministerio de Vivienda (MIVAU)',
    sourceUrl: 'https://mitma.mivau.gob.es/vivienda/observatorios-y-estadisticas/vivienda-libre/valor-tasado-de-la-vivienda',
    tags: ['fuente', 'tasacion', 'comunidades autonomas', 'mivau', 'valor tasado', 'provincia'],
    updatedAt: 1700000000000,
  },
  {
    id: 'source_tinsa_imie',
    category: 'sources',
    title: 'Tinsa IMIE — Tasación y precios de vivienda por Comunidades Autónomas',
    summary:
      'Mapa interactivo e informes periódicos del Índice IMIE de Tinsa con evolución de valores de tasación por comunidades autónomas, provincias y municipios.',
    sourceName: 'Tinsa',
    sourceUrl: 'https://www.tinsa.es/precio-vivienda/',
    tags: ['fuente', 'tinsa', 'imie', 'tasacion', 'comunidades autonomas', 'municipios'],
    updatedAt: 1700000000000,
  },
  {
    id: 'tech_renovation_benchmarks',
    category: 'technical',
    title: 'Precios medios de reforma integral, fontanería y electricidad',
    summary:
      'Horquillas orientativas en España: reforma básica 350-500 €/m², media/estándar 550-900 €/m² (piso 80 m² ~32.000-44.000 €) y alta >1.000-1.200 €/m², sumando 5%-15% de imprevistos. Fontanería completa 2.000-4.500 € y electricidad completa con cuadro y boletín 3.000-6.000 €.',
    tags: ['reforma', 'reforma integral', 'precios medios', 'fontaneria', 'electricidad', 'presupuesto'],
    updatedAt: 1700000000000,
  },
  {
    id: 'source_cype_precios',
    category: 'sources',
    title: 'CYPE — Generador de Precios de la Construcción',
    summary:
      'Referencia técnica profesional de costes unitarios reales de obra, albañilería, fontanería, electricidad y rehabilitación para validar presupuestos de reforma.',
    sourceName: 'CYPE',
    sourceUrl: 'https://www.generadordeprecios.info/',
    tags: ['fuente', 'reforma', 'cype', 'presupuesto', 'obra', 'precios'],
    updatedAt: 1700000000000,
  },
  {
    id: 'source_cronoshare_reformas',
    category: 'sources',
    title: 'Cronoshare — Guía de precios medios de reforma integral',
    summary:
      'Guía práctica de costes medios de reforma por metros cuadrados y calidades en España, incluyendo desglose orientativo con IVA.',
    sourceName: 'Cronoshare',
    sourceUrl: 'https://www.cronoshare.com/cuanto-cuesta-reforma-integral',
    tags: ['fuente', 'reforma', 'precios medios', 'cronoshare', 'm2'],
    updatedAt: 1700000000000,
  },
  {
    id: 'source_habitissimo_reformas',
    category: 'sources',
    title: 'Habitissimo — Presupuestos y precios de reformas por gremios',
    summary:
      'Portal de referencia para contrastar precios medios de reformas por provincia, fontanería, electricidad, baños y cocinas.',
    sourceName: 'Habitissimo',
    sourceUrl: 'https://www.habitissimo.es',
    tags: ['fuente', 'reforma', 'habitissimo', 'fontaneria', 'electricidad', 'presupuesto'],
    updatedAt: 1700000000000,
  },
  {
    id: 'source_bde_hipotecario',
    category: 'sources',
    title: 'Banco de España — Tipos oficiales del mercado hipotecario y Euríbor',
    summary:
      'Portal oficial del Banco de España con los tipos de referencia oficiales del mercado hipotecario (Euríbor a 12 meses, IRPH y deuda pública).',
    sourceName: 'Banco de España',
    sourceUrl: 'https://www.bde.es/webbe/es/estadisticas/configuracion/tipos-interes-referencia-oficiales-mercado-hipotecario.html',
    tags: ['fuente', 'euribor', 'banco de espana', 'hipoteca', 'tipos oficiales'],
    updatedAt: 1700000000000,
  },
  {
    id: 'source_ecb_rates',
    category: 'sources',
    title: 'Banco Central Europeo (BCE) — Tipos de interés oficiales',
    summary:
      'Tipos oficiales de referencia del BCE que determinan el coste del dinero, la evolución del Euríbor y las condiciones de financiación bancaria.',
    sourceName: 'BCE / ECB',
    sourceUrl: 'https://www.ecb.europa.eu/stats/policy_and_exchange_rates/key_interest_rates/html/index.es.html',
    tags: ['fuente', 'bce', 'ecb', 'tipos de interes', 'macroeconomia', 'euribor'],
    updatedAt: 1700000000000,
  },
  {
    id: 'source_ahe_hipotecas',
    category: 'sources',
    title: 'Asociación Hipotecaria Española (AHE) — Estadísticas e índices',
    summary:
      'Datos sectoriales sobre concesión de préstamos hipotecarios, saldos vivos, morosidad e índices de referencia en España.',
    sourceName: 'AHE',
    sourceUrl: 'https://www.ahe.es/estadisticas/indices-referencia/',
    tags: ['fuente', 'ahe', 'hipotecas', 'prestamos', 'bancos', 'indices'],
    updatedAt: 1700000000000,
  },
  {
    id: 'source_idealista_news_euribor',
    category: 'sources',
    title: 'idealista/news y seguimiento diario del Euríbor',
    summary:
      'Actualidad inmobiliaria, análisis de mercado, tendencias de oferta/demanda y seguimiento actualizado del Euríbor diario y mensual.',
    sourceName: 'idealista/news',
    sourceUrl: 'https://www.idealista.com/news/',
    tags: ['fuente', 'idealista', 'tendencias', 'real estate', 'hipotecas', 'euribor'],
    updatedAt: 1700000000000,
  },
  {
    id: 'source_idealista_euribor',
    category: 'sources',
    title: 'idealista — Evolución e histórico del Euríbor',
    summary:
      'Página específica de seguimiento diario e histórico mensual del Euríbor a 12 meses para cálculo de cuotas hipotecarias.',
    sourceName: 'idealista Hipotecas',
    sourceUrl: 'https://www.idealista.com/hipotecas/euribor/',
    tags: ['fuente', 'euribor', 'historico', 'hipotecas', 'cuota'],
    updatedAt: 1700000000000,
  },
  {
    id: 'source_cincodias_inmobiliario',
    category: 'sources',
    title: 'Cinco Días — Mercado Inmobiliario y Economía Real Estate',
    summary:
      'Prensa económica especializada con análisis de tendencias inmobiliarias, tipos bancarios, inversión y regulación de vivienda en España.',
    sourceName: 'Cinco Días',
    sourceUrl: 'https://cincodias.elpais.com/noticias/mercado-inmobiliario/',
    tags: ['fuente', 'cinco dias', 'economia', 'real estate', 'tendencias', 'bancos'],
    updatedAt: 1700000000000,
  },
  {
    id: 'source_expansion_inmobiliario',
    category: 'sources',
    title: 'Expansión — Inmobiliario y Finanzas Residenciales',
    summary:
      'Medio financiero de referencia sobre mercado residencial, financiación hipotecaria, socimis, promotoras y datos macroeconómicos del sector.',
    sourceName: 'Expansión',
    sourceUrl: 'https://www.expansion.com/mercados/inmobiliario.html',
    tags: ['fuente', 'expansion', 'economia', 'real estate', 'tendencias', 'finanzas'],
    updatedAt: 1700000000000,
  },
];

export const DEFAULT_USER_DATA_TOOLS: Record<string, readonly UserDataToolDefinition[]> = {
  es: [
    {
      name: 'save_requirements',
      description: 'Guardar o actualizar requisitos inmobiliarios del usuario (operación, tipo de obra, zonas, presupuesto, habitaciones, baños, superficie, planta, imprescindibles, descartes y notas)',
      inputSchema: {
        type: 'object',
        properties: {
          operation: {
            type: 'string',
            enum: ['buy', 'rent', 'new_build', 'investment'],
            description:
              'Transaction type (buy or rent; when user seeks obra nueva to buy, set operation="buy" AND buildingType="new_build")',
          },
          buildingType: {
            type: 'string',
            enum: ['new_build', 'resale', 'indifferent'],
            description:
              'Property market segment: ALWAYS set "new_build" for obra nueva / new build, "resale" for segunda mano / resale, or "indifferent"',
          },
          zones: { type: 'array', items: { type: 'string' } },
          propertyTypes: { type: 'array', items: { type: 'string' } },
          minPrice: {
            type: 'number',
            description: 'Minimum price in EUR (ONLY if user explicitly gave a lower bound)',
          },
          maxPrice: {
            type: 'number',
            description: 'Maximum price / budget ceiling in EUR',
          },
          minRooms: {
            type: 'number',
            description: 'Minimum number of bedrooms / rooms (habitaciones / dormitorios)',
          },
          minBathrooms: { type: 'number', description: 'Minimum number of bathrooms' },
          minAreaM2: { type: 'number', description: 'Minimum surface area in square meters (m²)' },
          minFloor: {
            type: 'number',
            description: 'Minimum building floor / story level (planta); ONLY if floor level is explicitly stated, never for bedrooms',
          },
          mustHave: { type: 'array', items: { type: 'string' } },
          dealBreakers: { type: 'array', items: { type: 'string' } },
          lifestyleNotes: { type: 'string' },
          replace: { type: 'boolean' },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, consequentialHint: false },
    },
    {
      name: 'save_user_data',
      description: 'Guardar datos de contacto o notas personales del usuario (nombre, teléfono, correo electrónico y notas generales) en almacenamiento local',
      inputSchema: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          phone: { type: 'string' },
          email: { type: 'string' },
          notes: { type: 'string' },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, consequentialHint: false },
    },
    {
      name: 'get_requirements',
      description: 'Consultar los requisitos y preferencias inmobiliarias actuales guardadas del usuario',
      inputSchema: {
        type: 'object',
        properties: {},
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
    },
    {
      name: 'save_property',
      description: 'Guardar o actualizar un piso seleccionado en la colección del usuario y abrir automáticamente el panel lateral con su valoración por estrellas y ajuste a requisitos',
      inputSchema: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          url: { type: 'string' },
          title: { type: 'string' },
          portal: { type: 'string' },
          zone: { type: 'string' },
          price: { type: 'number' },
          rooms: { type: 'number' },
          bathrooms: { type: 'number' },
          areaM2: { type: 'number' },
          floor: { type: 'string' },
          hasElevator: { type: 'boolean' },
          hasTerrace: { type: 'boolean' },
          hasGarage: { type: 'boolean' },
          isExterior: { type: 'boolean' },
          status: { type: 'string', enum: ['seen', 'favorite', 'comparing', 'visited', 'discarded'] },
          rating: { type: 'number', description: 'Valoración manual opcional de 1 a 5 estrellas si el usuario la indica explícitamente' },
          pros: { type: 'array', items: { type: 'string' } },
          cons: { type: 'array', items: { type: 'string' } },
          notes: { type: 'string' },
        },
        required: ['title'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, consequentialHint: false },
    },
    {
      name: 'query_properties',
      description: 'Buscar y filtrar en modo RAG determinista los pisos guardados o vistos del usuario por estado, precio, habitaciones o zona',
      inputSchema: {
        type: 'object',
        properties: {
          status: { type: 'string', enum: ['seen', 'favorite', 'comparing', 'visited', 'discarded', 'all'] },
          zone: { type: 'string' },
          maxPrice: { type: 'number' },
          minPrice: { type: 'number' },
          minRooms: { type: 'number' },
          minAreaM2: { type: 'number' },
          hasElevator: { type: 'boolean' },
          hasTerrace: { type: 'boolean' },
          portal: { type: 'string' },
          query: { type: 'string' },
          includeDetails: { type: 'boolean' },
          limit: { type: 'number' },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
    },
    {
      name: 'save_appointment',
      description: 'Registrar, reprogramar o cancelar una cita o visita a un piso con fecha, hora, dirección y contacto',
      inputSchema: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          propertyId: { type: 'string' },
          propertyTitle: { type: 'string' },
          propertyUrl: { type: 'string' },
          address: { type: 'string' },
          zone: { type: 'string' },
          date: { type: 'string' },
          time: { type: 'string' },
          contactName: { type: 'string' },
          contactPhone: { type: 'string' },
          agency: { type: 'string' },
          status: { type: 'string', enum: ['scheduled', 'completed', 'cancelled'] },
          notes: { type: 'string' },
        },
        required: ['propertyTitle', 'date'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, consequentialHint: false },
    },
    {
      name: 'query_appointments',
      description: 'Consultar las citas y visitas a pisos agendadas por el usuario filtrando por estado, fecha o zona',
      inputSchema: {
        type: 'object',
        properties: {
          status: { type: 'string', enum: ['scheduled', 'completed', 'cancelled', 'all'] },
          date: { type: 'string' },
          zone: { type: 'string' },
          query: { type: 'string' },
          limit: { type: 'number' },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
    },
    {
      name: 'save_favorite_page',
      description: 'Guardar una página web, portal inmobiliario o búsqueda filtrada en las páginas favoritas del usuario',
      inputSchema: {
        type: 'object',
        properties: {
          url: { type: 'string' },
          title: { type: 'string' },
          portal: { type: 'string' },
          category: { type: 'string', enum: ['portal', 'search', 'listing', 'guide', 'other'] },
          tags: { type: 'array', items: { type: 'string' } },
          notes: { type: 'string' },
        },
        required: ['url', 'title'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, consequentialHint: false },
    },
    {
      name: 'query_favorite_pages',
      description: 'Consultar las páginas web, búsquedas o portales guardados en favoritos por el usuario',
      inputSchema: {
        type: 'object',
        properties: {
          category: { type: 'string', enum: ['portal', 'search', 'listing', 'guide', 'other', 'all'] },
          portal: { type: 'string' },
          query: { type: 'string' },
          limit: { type: 'number' },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
    },
    {
      name: 'build_user_report',
      description: 'Generar un informe consolidado cruzando requisitos del usuario, mejores pisos candidatos/favoritos, citas y páginas favoritas',
      inputSchema: {
        type: 'object',
        properties: {
          focus: { type: 'string', enum: ['full', 'comparison', 'appointments', 'criteria_fit'] },
          zone: { type: 'string' },
          limit: { type: 'number' },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
    },
    {
      name: 'query_advisor_knowledge',
      description: 'Consultar en modo RAG la base técnica de tasación, hipotecas, Euríbor, macroeconomía y fuentes oficiales',
      inputSchema: {
        type: 'object',
        properties: {
          category: { type: 'string', enum: ['technical', 'appraisal', 'mortgage', 'macro', 'sources', 'all'] },
          query: { type: 'string' },
          limit: { type: 'number' },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
    },
    {
      name: 'save_advisor_knowledge',
      description: 'Guardar o actualizar un dato macroeconómico, valor del Euríbor o nota técnica verificada desde fuente oficial en RAG local',
      inputSchema: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          category: { type: 'string', enum: ['technical', 'appraisal', 'mortgage', 'macro', 'sources'] },
          title: { type: 'string' },
          summary: { type: 'string' },
          sourceName: { type: 'string' },
          sourceUrl: { type: 'string' },
          tags: { type: 'array', items: { type: 'string' } },
        },
        required: ['category', 'title', 'summary'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, consequentialHint: false },
    },
  ],
  en: [
    {
      name: 'save_requirements',
      description: 'Save or update user real-estate requirements (operation, buildingType, zones, budget, rooms, bathrooms, area, floor, must-haves, deal-breakers)',
      inputSchema: {
        type: 'object',
        properties: {
          operation: {
            type: 'string',
            enum: ['buy', 'rent', 'new_build', 'investment'],
            description:
              'Transaction type (buy or rent; when user seeks obra nueva to buy, set operation="buy" AND buildingType="new_build")',
          },
          buildingType: {
            type: 'string',
            enum: ['new_build', 'resale', 'indifferent'],
            description:
              'Property market segment: ALWAYS set "new_build" for obra nueva / new build, "resale" for segunda mano / resale, or "indifferent"',
          },
          zones: { type: 'array', items: { type: 'string' } },
          propertyTypes: { type: 'array', items: { type: 'string' } },
          minPrice: {
            type: 'number',
            description: 'Minimum price in EUR (ONLY if user explicitly gave a lower bound)',
          },
          maxPrice: {
            type: 'number',
            description: 'Maximum price / budget ceiling in EUR',
          },
          minRooms: {
            type: 'number',
            description: 'Minimum number of bedrooms / rooms (habitaciones / dormitorios)',
          },
          minBathrooms: { type: 'number', description: 'Minimum number of bathrooms' },
          minAreaM2: { type: 'number', description: 'Minimum surface area in square meters (m²)' },
          minFloor: {
            type: 'number',
            description: 'Minimum building floor / story level (planta); ONLY if floor level is explicitly stated, never for bedrooms',
          },
          mustHave: { type: 'array', items: { type: 'string' } },
          dealBreakers: { type: 'array', items: { type: 'string' } },
          lifestyleNotes: { type: 'string' },
          replace: { type: 'boolean' },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, consequentialHint: false },
    },
    {
      name: 'save_user_data',
      description: 'Save user contact details or general personal notes (name, phone, email, notes) into local storage',
      inputSchema: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          phone: { type: 'string' },
          email: { type: 'string' },
          notes: { type: 'string' },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, consequentialHint: false },
    },
    {
      name: 'get_requirements',
      description: 'Read current saved user housing requirements',
      inputSchema: {
        type: 'object',
        properties: {},
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
    },
    {
      name: 'save_property',
      description: 'Save or update a selected property listing in the user collection and automatically open the saved properties side panel with its star rating and requirement match score',
      inputSchema: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          url: { type: 'string' },
          title: { type: 'string' },
          portal: { type: 'string' },
          zone: { type: 'string' },
          price: { type: 'number' },
          rooms: { type: 'number' },
          bathrooms: { type: 'number' },
          areaM2: { type: 'number' },
          floor: { type: 'string' },
          hasElevator: { type: 'boolean' },
          hasTerrace: { type: 'boolean' },
          hasGarage: { type: 'boolean' },
          isExterior: { type: 'boolean' },
          status: { type: 'string', enum: ['seen', 'favorite', 'comparing', 'visited', 'discarded'] },
          rating: { type: 'number', description: 'Optional manual 1 to 5 star rating explicitly provided by the user' },
          pros: { type: 'array', items: { type: 'string' } },
          cons: { type: 'array', items: { type: 'string' } },
          notes: { type: 'string' },
        },
        required: ['title'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, consequentialHint: false },
    },
    {
      name: 'query_properties',
      description: 'Filter and retrieve saved or seen properties in deterministic RAG mode',
      inputSchema: {
        type: 'object',
        properties: {
          status: { type: 'string', enum: ['seen', 'favorite', 'comparing', 'visited', 'discarded', 'all'] },
          zone: { type: 'string' },
          maxPrice: { type: 'number' },
          minPrice: { type: 'number' },
          minRooms: { type: 'number' },
          minAreaM2: { type: 'number' },
          hasElevator: { type: 'boolean' },
          hasTerrace: { type: 'boolean' },
          portal: { type: 'string' },
          query: { type: 'string' },
          includeDetails: { type: 'boolean' },
          limit: { type: 'number' },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
    },
    {
      name: 'save_appointment',
      description: 'Schedule, update, or cancel a property visit appointment',
      inputSchema: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          propertyId: { type: 'string' },
          propertyTitle: { type: 'string' },
          propertyUrl: { type: 'string' },
          address: { type: 'string' },
          zone: { type: 'string' },
          date: { type: 'string' },
          time: { type: 'string' },
          contactName: { type: 'string' },
          contactPhone: { type: 'string' },
          agency: { type: 'string' },
          status: { type: 'string', enum: ['scheduled', 'completed', 'cancelled'] },
          notes: { type: 'string' },
        },
        required: ['propertyTitle', 'date'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, consequentialHint: false },
    },
    {
      name: 'query_appointments',
      description: 'Query scheduled or past property visit appointments',
      inputSchema: {
        type: 'object',
        properties: {
          status: { type: 'string', enum: ['scheduled', 'completed', 'cancelled', 'all'] },
          date: { type: 'string' },
          zone: { type: 'string' },
          query: { type: 'string' },
          limit: { type: 'number' },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
    },
    {
      name: 'save_favorite_page',
      description: 'Save a webpage, portal, or filtered search to favorite pages',
      inputSchema: {
        type: 'object',
        properties: {
          url: { type: 'string' },
          title: { type: 'string' },
          portal: { type: 'string' },
          category: { type: 'string', enum: ['portal', 'search', 'listing', 'guide', 'other'] },
          tags: { type: 'array', items: { type: 'string' } },
          notes: { type: 'string' },
        },
        required: ['url', 'title'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, consequentialHint: false },
    },
    {
      name: 'query_favorite_pages',
      description: 'Query saved favorite webpages and searches',
      inputSchema: {
        type: 'object',
        properties: {
          category: { type: 'string', enum: ['portal', 'search', 'listing', 'guide', 'other', 'all'] },
          portal: { type: 'string' },
          query: { type: 'string' },
          limit: { type: 'number' },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
    },
    {
      name: 'build_user_report',
      description: 'Generate a consolidated report across requirements, candidate properties, appointments, and favorite pages',
      inputSchema: {
        type: 'object',
        properties: {
          focus: { type: 'string', enum: ['full', 'comparison', 'appointments', 'criteria_fit'] },
          zone: { type: 'string' },
          limit: { type: 'number' },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
    },
    {
      name: 'query_advisor_knowledge',
      description: 'Query appraisal, technical inspection, mortgage, Euribor, and official sources RAG knowledge base',
      inputSchema: {
        type: 'object',
        properties: {
          category: { type: 'string', enum: ['technical', 'appraisal', 'mortgage', 'macro', 'sources', 'all'] },
          query: { type: 'string' },
          limit: { type: 'number' },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
    },
    {
      name: 'save_advisor_knowledge',
      description: 'Save or update verified technical, macro, or Euribor knowledge in local RAG storage',
      inputSchema: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          category: { type: 'string', enum: ['technical', 'appraisal', 'mortgage', 'macro', 'sources'] },
          title: { type: 'string' },
          summary: { type: 'string' },
          sourceName: { type: 'string' },
          sourceUrl: { type: 'string' },
          tags: { type: 'array', items: { type: 'string' } },
        },
        required: ['category', 'title', 'summary'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, consequentialHint: false },
    },
  ],
};

export const USER_REQUIREMENTS_LABELS_BY_LANGUAGE: Record<
  string,
  {
    readonly empty: string;
    readonly operationLabel: string;
    readonly buildingTypeLabel: string;
    readonly propertyTypesLabel: string;
    readonly zonesLabel: string;
    readonly maxBudgetLabel: string;
    readonly minRoomsLabel: string;
    readonly minAreaLabel: string;
    readonly minFloorLabel: string;
    readonly mustHaveLabel: string;
    readonly dealBreakersLabel: string;
    readonly lifestyleNotesLabel: string;
    readonly locale: string;
    readonly currency: string;
    readonly areaUnit: string;
    readonly operations: Record<string, string>;
    readonly buildingTypes: Record<string, string>;
    readonly constructionPhases: Record<string, string>;
    readonly conditions: Record<string, string>;
  }
> = {
  es: {
    empty: 'Sin requisitos registrados todavía.',
    operationLabel: 'Operación',
    buildingTypeLabel: 'Mercado',
    propertyTypesLabel: 'Tipo',
    zonesLabel: 'Zonas',
    maxBudgetLabel: 'Presupuesto máx',
    minRoomsLabel: 'Habitaciones mín',
    minAreaLabel: 'Superficie mín',
    minFloorLabel: 'Planta mín',
    mustHaveLabel: 'Imprescindibles',
    dealBreakersLabel: 'Descartes',
    lifestyleNotesLabel: 'Notas vitales',
    locale: 'es-ES',
    currency: '€',
    areaUnit: 'm²',
    operations: {
      buy: 'compra',
      rent: 'alquiler',
      new_build: 'obra nueva',
      investment: 'inversión',
    },
    buildingTypes: {
      new_build: 'obra nueva',
      resale: 'segunda mano',
      indifferent: 'indiferente',
    },
    constructionPhases: {
      off_plan: 'sobre plano',
      under_construction: 'en construcción',
      key_ready: 'llave en mano',
    },
    conditions: {
      renovated: 'reformado',
      good: 'buen estado',
      needs_renovation: 'a reformar',
    },
  },
  en: {
    empty: 'No requirements saved yet.',
    operationLabel: 'Operation',
    buildingTypeLabel: 'Market',
    propertyTypesLabel: 'Type',
    zonesLabel: 'Areas',
    maxBudgetLabel: 'Max budget',
    minRoomsLabel: 'Min beds',
    minAreaLabel: 'Min area',
    minFloorLabel: 'Min floor',
    mustHaveLabel: 'Must-haves',
    dealBreakersLabel: 'Deal-breakers',
    lifestyleNotesLabel: 'Lifestyle notes',
    locale: 'en-US',
    currency: '€',
    areaUnit: 'm²',
    operations: {
      buy: 'buy',
      rent: 'rent',
      new_build: 'new build',
      investment: 'investment',
    },
    buildingTypes: {
      new_build: 'new build',
      resale: 'resale',
      indifferent: 'indifferent',
    },
    constructionPhases: {
      off_plan: 'off-plan',
      under_construction: 'under construction',
      key_ready: 'key ready',
    },
    conditions: {
      renovated: 'renovated',
      good: 'good condition',
      needs_renovation: 'needs renovation',
    },
  },
  de: {
    empty: 'Noch keine Anforderungen gespeichert.',
    operationLabel: 'Vorhaben',
    buildingTypeLabel: 'Markt',
    propertyTypesLabel: 'Typ',
    zonesLabel: 'Gebiete',
    maxBudgetLabel: 'Max. Budget',
    minRoomsLabel: 'Min. Zimmer',
    minAreaLabel: 'Min. Fläche',
    minFloorLabel: 'Min. Etage',
    mustHaveLabel: 'Muss-Kriterien',
    dealBreakersLabel: 'Ausschlusskriterien',
    lifestyleNotesLabel: 'Lebensstil',
    locale: 'de-DE',
    currency: '€',
    areaUnit: 'm²',
    operations: {
      buy: 'Kaufen',
      rent: 'Mieten',
      new_build: 'Neubau',
      investment: 'Investment',
    },
    buildingTypes: {
      new_build: 'Neubau',
      resale: 'Bestand',
      indifferent: 'Egal',
    },
    constructionPhases: {
      off_plan: 'Vom Plan',
      under_construction: 'Im Bau',
      key_ready: 'Schlüsselfertig',
    },
    conditions: {
      renovated: 'Renoviert',
      good: 'Guter Zustand',
      needs_renovation: 'Renovierungsbedürftig',
    },
  },
  fr: {
    empty: 'Aucun critère enregistré pour le moment.',
    operationLabel: 'Opération',
    buildingTypeLabel: 'Marché',
    propertyTypesLabel: 'Type',
    zonesLabel: 'Secteurs',
    maxBudgetLabel: 'Budget max',
    minRoomsLabel: 'Pièces min',
    minAreaLabel: 'Surface min',
    minFloorLabel: 'Étage min',
    mustHaveLabel: 'Indispensables',
    dealBreakersLabel: 'Exclusions',
    lifestyleNotesLabel: 'Style de vie',
    locale: 'fr-FR',
    currency: '€',
    areaUnit: 'm²',
    operations: {
      buy: 'achat',
      rent: 'location',
      new_build: 'neuf',
      investment: 'investissement',
    },
    buildingTypes: {
      new_build: 'neuf',
      resale: 'ancien',
      indifferent: 'indifférent',
    },
    constructionPhases: {
      off_plan: 'sur plan',
      under_construction: 'en construction',
      key_ready: 'clés en main',
    },
    conditions: {
      renovated: 'rénové',
      good: 'bon état',
      needs_renovation: 'à rénover',
    },
  },
  ja: {
    empty: 'まだ希望条件が登録されていません。',
    operationLabel: '取引種別',
    buildingTypeLabel: '物件種別',
    propertyTypesLabel: 'タイプ',
    zonesLabel: 'エリア',
    maxBudgetLabel: '上限予算',
    minRoomsLabel: '最低部屋数',
    minAreaLabel: '最低面積',
    minFloorLabel: '最低階数',
    mustHaveLabel: '必須条件',
    dealBreakersLabel: '除外条件',
    lifestyleNotesLabel: 'ライフスタイル',
    locale: 'ja-JP',
    currency: '€',
    areaUnit: 'm²',
    operations: {
      buy: '購入',
      rent: '賃貸',
      new_build: '新築',
      investment: '投資',
    },
    buildingTypes: {
      new_build: '新築',
      resale: '中古',
      indifferent: '問わない',
    },
    constructionPhases: {
      off_plan: '未着工',
      under_construction: '建築中',
      key_ready: '即入居可',
    },
    conditions: {
      renovated: 'リフォーム済',
      good: '良好',
      needs_renovation: '要リフォーム',
    },
  },
};

