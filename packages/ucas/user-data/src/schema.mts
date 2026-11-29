import { z } from 'zod';
import {
  formatEnumsForPrompt,
  formatJsonSchemaTemplateForPrompt,
  formatZodSchemaDescriptionsForPrompt,
  toolDescriptorSchema,
} from '@nhiko/uca-llm/schema';
import {
  DEFAULT_USER_DATA_LANGUAGE,
  DEFAULT_USER_DATA_TOOLS,
  MINIMUM_REQUIREMENT_DEFINITIONS,
  USER_DATA_ENUMS,
  USER_DATA_STORAGE_EVENTS,
  USER_DATA_TOOL_NAMES,
  USER_DATA_ZERO_ARG_FAST_PATH_TOOLS,
  USER_REQUIREMENTS_LABELS_BY_LANGUAGE,
} from './constants.mts';

export const userDataToolNameSchema = z
  .enum(USER_DATA_TOOL_NAMES)
  .describe('Canonical user-data tool from ENUMS.UserDataToolName.');

export const newBuildRequirementsSchema = z.object({
  constructionPhase: z.enum(['off_plan', 'under_construction', 'key_ready']).optional(),
  maxDeliveryYear: z.number().int().nonnegative().optional(),
  energyRating: z.string().optional(),
  includesGarageAndStorage: z.boolean().optional(),
  commonAmenities: z.array(z.string()).default([]),
});

export const resaleRequirementsSchema = z.object({
  condition: z.enum(['renovated', 'good', 'needs_renovation']).optional(),
  maxRenovationBudget: z.number().nonnegative().optional(),
  minYearBuilt: z.number().int().nonnegative().optional(),
  requiresElevator: z.boolean().optional(),
  iteAndDerramasClean: z.boolean().optional(),
  orientation: z.string().optional(),
});

export const userRequirementsSchema = z.object({
  operation: z.enum(['buy', 'rent', 'new_build', 'investment']).optional(),
  buildingType: z.enum(['new_build', 'resale', 'indifferent']).optional(),
  propertyTypes: z.array(z.string()).default([]),
  zones: z.array(z.string()).default([]),
  minPrice: z.number().nonnegative().optional(),
  maxPrice: z.number().nonnegative().optional(),
  minRooms: z.number().int().nonnegative().optional(),
  minBathrooms: z.number().int().nonnegative().optional(),
  minAreaM2: z.number().nonnegative().optional(),
  minFloor: z.number().int().optional(),
  mustHave: z.array(z.string()).default([]),
  dealBreakers: z.array(z.string()).default([]),
  lifestyleNotes: z.string().optional(),
  newBuild: newBuildRequirementsSchema.optional(),
  resale: resaleRequirementsSchema.optional(),
  updatedAt: z.number(),
});

export const saveRequirementsInputSchema = z.object({
  operation: z.enum(['buy', 'rent', 'new_build', 'investment']).optional(),
  buildingType: z.enum(['new_build', 'resale', 'indifferent']).optional(),
  propertyTypes: z.array(z.string()).optional(),
  zones: z.array(z.string()).optional(),
  minPrice: z.number().nonnegative().optional(),
  maxPrice: z.number().nonnegative().optional(),
  minRooms: z.number().int().nonnegative().optional(),
  minBathrooms: z.number().int().nonnegative().optional(),
  minAreaM2: z.number().nonnegative().optional(),
  minFloor: z.number().int().optional(),
  mustHave: z.array(z.string()).optional(),
  dealBreakers: z.array(z.string()).optional(),
  lifestyleNotes: z.string().optional(),
  newBuild: newBuildRequirementsSchema.partial().optional(),
  resale: resaleRequirementsSchema.partial().optional(),
  replace: z.boolean().optional(),
  language: z.string().optional(),
  callId: z.string().optional(),
});

export const userProfileSchema = z.object({
  name: z.string().optional(),
  phone: z.string().optional(),
  email: z.string().optional(),
  notes: z.string().optional(),
  updatedAt: z.number(),
});

export const saveUserProfileInputSchema = z.object({
  name: z.string().optional(),
  phone: z.string().optional(),
  email: z.string().optional(),
  notes: z.string().optional(),
  callId: z.string().optional(),
});

export const propertyStatusSchema = z.enum([
  'seen',
  'favorite',
  'comparing',
  'visited',
  'discarded',
]);

export const userPropertySummarySchema = z.object({
  id: z.string().min(1),
  url: z.string().optional(),
  title: z.string().min(1),
  portal: z.string().optional(),
  zone: z.string().optional(),
  price: z.number().nonnegative().optional(),
  rawPriceText: z.string().optional(),
  rooms: z.number().int().nonnegative().optional(),
  bathrooms: z.number().int().nonnegative().optional(),
  areaM2: z.number().nonnegative().optional(),
  floor: z.string().optional(),
  hasElevator: z.boolean().optional(),
  hasTerrace: z.boolean().optional(),
  hasGarage: z.boolean().optional(),
  isExterior: z.boolean().optional(),
  status: propertyStatusSchema.default('seen'),
  rating: z.number().int().min(1).max(5).optional(),
  matchScore: z.number().min(0).max(100).optional(),
  matchStars: z.number().int().min(1).max(5).optional(),
  notes: z.string().optional(),
  createdAt: z.number(),
  updatedAt: z.number(),
});

export const userPropertyDetailSchema = z.object({
  id: z.string().min(1),
  description: z.string().optional(),
  detailsText: z.string().optional(),
  pros: z.array(z.string()).default([]),
  cons: z.array(z.string()).default([]),
  notes: z.string().optional(),
  contactName: z.string().optional(),
  contactPhone: z.string().optional(),
  agency: z.string().optional(),
  updatedAt: z.number(),
});

export const savePropertyInputSchema = z.object({
  id: z.string().optional(),
  url: z.string().optional(),
  title: z.string().min(1),
  portal: z.string().optional(),
  zone: z.string().optional(),
  price: z.number().nonnegative().optional(),
  rawPriceText: z.string().optional(),
  rooms: z.number().int().nonnegative().optional(),
  bathrooms: z.number().int().nonnegative().optional(),
  areaM2: z.number().nonnegative().optional(),
  floor: z.string().optional(),
  hasElevator: z.boolean().optional(),
  hasTerrace: z.boolean().optional(),
  hasGarage: z.boolean().optional(),
  isExterior: z.boolean().optional(),
  status: propertyStatusSchema.optional(),
  rating: z.number().int().min(1).max(5).optional(),
  description: z.string().optional(),
  detailsText: z.string().optional(),
  pros: z.array(z.string()).optional(),
  cons: z.array(z.string()).optional(),
  notes: z.string().optional(),
  contactName: z.string().optional(),
  contactPhone: z.string().optional(),
  agency: z.string().optional(),
  callId: z.string().optional(),
});

export const ingestListingsInputSchema = z.object({
  url: z.string().optional(),
  portal: z.string().optional(),
  zone: z.string().optional(),
  listings: z.array(
    z.object({
      title: z.string(),
      price: z.string().optional(),
      details: z.string().optional(),
      href: z.string().optional(),
    }),
  ),
});

export const queryPropertiesInputSchema = z.object({
  status: z.enum(['seen', 'favorite', 'comparing', 'visited', 'discarded', 'all']).optional(),
  zone: z.string().optional(),
  maxPrice: z.number().nonnegative().optional(),
  minPrice: z.number().nonnegative().optional(),
  minRooms: z.number().int().nonnegative().optional(),
  minAreaM2: z.number().nonnegative().optional(),
  hasElevator: z.boolean().optional(),
  hasTerrace: z.boolean().optional(),
  portal: z.string().optional(),
  query: z.string().optional(),
  includeDetails: z.boolean().optional(),
  limit: z.number().int().positive().max(50).optional(),
  callId: z.string().optional(),
});

export const appointmentStatusSchema = z.enum([
  'scheduled',
  'completed',
  'cancelled',
]);

export const userAppointmentSchema = z.object({
  id: z.string().min(1),
  propertyId: z.string().optional(),
  propertyTitle: z.string().min(1),
  propertyUrl: z.string().optional(),
  address: z.string().optional(),
  zone: z.string().optional(),
  date: z.string().min(1),
  time: z.string().optional(),
  contactName: z.string().optional(),
  contactPhone: z.string().optional(),
  agency: z.string().optional(),
  status: appointmentStatusSchema.default('scheduled'),
  notes: z.string().optional(),
  createdAt: z.number(),
  updatedAt: z.number(),
});

export const saveAppointmentInputSchema = z.object({
  id: z.string().optional(),
  propertyId: z.string().optional(),
  propertyTitle: z.string().min(1),
  propertyUrl: z.string().optional(),
  address: z.string().optional(),
  zone: z.string().optional(),
  date: z.string().min(1),
  time: z.string().optional(),
  contactName: z.string().optional(),
  contactPhone: z.string().optional(),
  agency: z.string().optional(),
  status: appointmentStatusSchema.optional(),
  notes: z.string().optional(),
  callId: z.string().optional(),
});

export const queryAppointmentsInputSchema = z.object({
  status: z.enum(['scheduled', 'completed', 'cancelled', 'all']).optional(),
  date: z.string().optional(),
  zone: z.string().optional(),
  query: z.string().optional(),
  limit: z.number().int().positive().max(50).optional(),
  callId: z.string().optional(),
});

export const favoritePageCategorySchema = z.enum([
  'portal',
  'search',
  'listing',
  'guide',
  'other',
]);

export const userFavoritePageSchema = z.object({
  id: z.string().min(1),
  url: z.string().min(1),
  title: z.string().min(1),
  portal: z.string().optional(),
  category: favoritePageCategorySchema.default('other'),
  tags: z.array(z.string()).default([]),
  notes: z.string().optional(),
  savedAt: z.number(),
});

export const saveFavoritePageInputSchema = z.object({
  url: z.string().min(1),
  title: z.string().min(1),
  portal: z.string().optional(),
  category: favoritePageCategorySchema.optional(),
  tags: z.array(z.string()).optional(),
  notes: z.string().optional(),
  callId: z.string().optional(),
});

export const queryFavoritePagesInputSchema = z.object({
  category: z.enum(['portal', 'search', 'listing', 'guide', 'other', 'all']).optional(),
  portal: z.string().optional(),
  query: z.string().optional(),
  limit: z.number().int().positive().max(50).optional(),
  callId: z.string().optional(),
});

export const buildUserReportInputSchema = z.object({
  focus: z.enum(['full', 'comparison', 'appointments', 'criteria_fit']).optional(),
  zone: z.string().optional(),
  limit: z.number().int().positive().max(20).optional(),
  callId: z.string().optional(),
});

export const advisorKnowledgeCategorySchema = z.enum([
  'technical',
  'appraisal',
  'mortgage',
  'macro',
  'sources',
]);

export const advisorKnowledgeEntrySchema = z.object({
  id: z.string().min(1),
  category: advisorKnowledgeCategorySchema,
  title: z.string().min(1),
  summary: z.string().min(1),
  sourceName: z.string().optional(),
  sourceUrl: z.string().optional(),
  tags: z.array(z.string()).default([]),
  updatedAt: z.number(),
});

export const queryAdvisorKnowledgeInputSchema = z.object({
  category: z.enum(['technical', 'appraisal', 'mortgage', 'macro', 'sources', 'all']).optional(),
  query: z.string().optional(),
  limit: z.number().int().positive().max(20).optional(),
  callId: z.string().optional(),
});

export const saveAdvisorKnowledgeInputSchema = z.object({
  id: z.string().optional(),
  category: advisorKnowledgeCategorySchema,
  title: z.string().min(1),
  summary: z.string().min(1),
  sourceName: z.string().optional(),
  sourceUrl: z.string().optional(),
  tags: z.array(z.string()).optional(),
  callId: z.string().optional(),
});

export const userDataResultSchema = z.object({
  operation: z.string(),
  callId: z.string().optional(),
  isQuery: z.boolean(),
  count: z.number().int().nonnegative().optional(),
  summaryText: z.string(),
  data: z.record(z.string(), z.unknown()).optional(),
  timestamp: z.number(),
});

export const userDataErrorSchema = z.object({
  operation: z.string(),
  message: z.string(),
});

export const webMcpToolAnnotationsSchema = z.object({
  readOnlyHint: z.boolean().optional(),
  consequentialHint: z.boolean().optional(),
  untrustedContentHint: z.boolean().optional(),
});

export const userDataToolDefinitionSchema = z.object({
  name: z.string().min(1).describe('WebMCP tool identifier in snake_case'),
  description: z.string().min(1).describe('Concise operational description for the agent'),
  inputSchema: z.record(z.string(), z.unknown()).describe('Strict JSON Schema of input parameters (WebMCP)'),
  annotations: webMcpToolAnnotationsSchema.describe('WebMCP safety and side-effect hints'),
});

export const userDataContextBundleSchema = z.object({
  context: z.record(z.string(), z.unknown()),
  state: z.record(z.string(), z.unknown()).optional(),
  tools: z.array(toolDescriptorSchema),
});

export const userDataDispatchPayloadSchema = z.object({
  requestId: z.string().optional(),
  language: z.string().optional(),
  purpose: z.string().min(1),
  context: userDataContextBundleSchema,
});

export const userDataCancelPayloadSchema = z
  .object({
    reason: z.string().optional(),
  })
  .optional();

export const userDataActiveCallSchema = z.object({
  callId: z.string(),
  requestId: z.string().optional(),
  purpose: z.string(),
  tool: userDataToolNameSchema,
  targetEvent: z.string(),
  args: z.record(z.string(), z.unknown()),
  state: z.record(z.string(), z.unknown()).optional(),
  startedAt: z.number(),
});

export const userDataCompletedResultSchema = z.object({
  callId: z.string(),
  requestId: z.string().optional(),
  purpose: z.string(),
  tool: z.string(),
  targetEvent: z.string(),
  args: z.record(z.string(), z.unknown()),
  state: z.record(z.string(), z.unknown()).optional(),
  result: z.record(z.string(), z.unknown()),
  summary: z.string(),
  timestamp: z.number(),
});

export const userDataFailedResultSchema = z.object({
  callId: z.string().optional(),
  requestId: z.string().optional(),
  purpose: z.string().optional(),
  tool: z.string().optional(),
  state: z.record(z.string(), z.unknown()).optional(),
  operation: z.string(),
  message: z.string(),
  timestamp: z.number(),
});

export const userDataStoreCommandSchema = z.object({
  event: z.string(),
  value: z.record(z.string(), z.unknown()),
});

export const userDataSnapshotSchema = z.object({
  requirements: userRequirementsSchema.nullable(),
  propertiesCount: z.number().int().nonnegative(),
  favoritesCount: z.number().int().nonnegative(),
  appointmentsCount: z.number().int().nonnegative(),
  favoritePagesCount: z.number().int().nonnegative(),
  requirementsSummary: z.string(),
  updatedAt: z.number().int(),
});

export const userDataPendingStorageReadSchema = z.object({
  kind: z.enum(['hydrate', 'query-properties-details']),
  keys: z.array(z.string()),
  callId: z.string().optional(),
  filtered: z.array(userPropertySummarySchema).optional(),
  totalStored: z.number().int().optional(),
});

export const userDataBodySchema = z.object({
  hydrated: z.boolean(),
  requirements: userRequirementsSchema.nullable(),
  userProfile: userProfileSchema.nullable().default(null),
  propertiesIndex: z.array(userPropertySummarySchema),
  appointments: z.array(userAppointmentSchema),
  favoritePages: z.array(userFavoritePageSchema),
  advisorKnowledge: z.array(advisorKnowledgeEntrySchema),
  lastResult: userDataResultSchema.nullable(),
  resultEventId: z.number().int(),
  snapshotEventId: z.number().int(),
  lastError: userDataErrorSchema.optional(),
  errorEventId: z.number().int(),
  lastProcessedCallId: z.string().optional(),
  pendingStorageRead: userDataPendingStorageReadSchema.nullable().optional(),
  storageReadEventId: z.number().int().optional(),
  pendingStorageWrites: z.array(z.record(z.string(), z.unknown())).optional(),
  storageWriteEventId: z.number().int().optional(),
  llmSessionReady: z.boolean().optional(),
  llmInferEventId: z.number().int().optional(),
  llmCancelEventId: z.number().int().optional(),
  pendingLlmInferPayload: z.record(z.string(), z.unknown()).nullable().optional(),
  activeDispatch: userDataDispatchPayloadSchema.nullable().optional(),
  activeToolCall: userDataActiveCallSchema.nullable().optional(),
  pendingDispatchQueue: z.array(userDataDispatchPayloadSchema).optional(),
  storeDispatchEventId: z.number().int().optional(),
  pendingStoreDispatch: userDataStoreCommandSchema.nullable().optional(),
  completedEventId: z.number().int().optional(),
  pendingCompletedResult: userDataCompletedResultSchema.nullable().optional(),
  failedEventId: z.number().int().optional(),
  pendingFailedResult: userDataFailedResultSchema.nullable().optional(),
});

export function normalizeTextForMatch(text?: string): string {
  const raw = (text ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return raw;
}

export function buildStableEntityId(prefix: string, seed: string): string {
  const clean = normalizeTextForMatch(seed).replace(/[^a-z0-9]+/g, '_').slice(0, 48);
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const suffix = (hash >>> 0).toString(36);
  return `${prefix}_${clean || 'item'}_${suffix}`;
}

export function parseNumericFromText(raw?: string, pattern?: RegExp): number | undefined {
  let result: number | undefined;
  if (raw) {
    const targetMatch = pattern ? raw.match(pattern) : raw.match(/(\d[\d.,]*)/);
    const digits = targetMatch?.[1]?.replace(/\./g, '').replace(',', '.');
    const parsed = digits ? Number(digits) : NaN;
    if (Number.isFinite(parsed) && parsed > 0) {
      result = parsed;
    }
  }
  return result;
}

export function extractListingMetricsFromText(
  rawPrice?: string,
  rawDetails?: string,
): {
  price?: number;
  rooms?: number;
  bathrooms?: number;
  areaM2?: number;
  hasElevator?: boolean;
  hasTerrace?: boolean;
  isExterior?: boolean;
  floor?: string;
} {
  const combined = `${rawPrice ?? ''} ${rawDetails ?? ''}`;
  const normalized = normalizeTextForMatch(combined);
  const price = parseNumericFromText(rawPrice, /(\d[\d.]{2,})/);
  const rooms = parseNumericFromText(normalized, /(\d+)\s*(?:hab|dorm|cuarto)/);
  const bathrooms = parseNumericFromText(normalized, /(\d+)\s*(?:bano|aseo)/);
  const areaM2 = parseNumericFromText(normalized, /(\d+)\s*m(?:2|²)/);
  const hasElevator = normalized.includes('sin ascensor')
    ? false
    : normalized.includes('ascensor')
      ? true
      : undefined;
  const hasTerrace = normalized.includes('terraza') || normalized.includes('balcon')
    ? true
    : undefined;
  const isExterior = normalized.includes('interior')
    ? false
    : normalized.includes('exterior')
      ? true
      : undefined;
  const floorMatch = combined.match(/\b(bajo|entreplanta|[aá]tico|\d+[ºª]?\s*planta|planta\s*\d+)\b/i);

  return {
    ...(typeof price === 'number' ? { price } : {}),
    ...(typeof rooms === 'number' ? { rooms: Math.round(rooms) } : {}),
    ...(typeof bathrooms === 'number' ? { bathrooms: Math.round(bathrooms) } : {}),
    ...(typeof areaM2 === 'number' ? { areaM2 } : {}),
    ...(typeof hasElevator === 'boolean' ? { hasElevator } : {}),
    ...(typeof hasTerrace === 'boolean' ? { hasTerrace } : {}),
    ...(typeof isExterior === 'boolean' ? { isExterior } : {}),
    ...(floorMatch?.[1] ? { floor: floorMatch[1].trim() } : {}),
  };
}

export function mergeUniqueStrings(
  existing: readonly string[],
  incoming?: readonly string[],
  replace?: boolean,
): string[] {
  let result: string[];
  if (!incoming || incoming.length === 0) {
    result = replace ? [] : [...existing];
  } else {
    const base = replace ? [] : [...existing];
    const seen = new Set(base.map((item) => normalizeTextForMatch(item)));
    for (const raw of incoming) {
      const trimmed = raw.trim();
      const norm = normalizeTextForMatch(trimmed);
      if (trimmed && !seen.has(norm)) {
        seen.add(norm);
        base.push(trimmed);
      }
    }
    result = base;
  }
  return result;
}

export function formatRequirementsSummary(
  req: z.infer<typeof userRequirementsSchema> | null | undefined,
  language = 'es',
): string {
  const normalizedLang = (language || 'es').split('-')[0].toLowerCase();
  const labels =
    USER_REQUIREMENTS_LABELS_BY_LANGUAGE[normalizedLang] ??
    USER_REQUIREMENTS_LABELS_BY_LANGUAGE.es;
  let text = labels.empty;
  if (req) {
    const parts: string[] = [];
    if (req.operation) {
      const opLabel = labels.operations[req.operation] ?? req.operation;
      parts.push(`${labels.operationLabel}: ${opLabel}`);
    }
    if (req.buildingType) {
      const buildingLabel = labels.buildingTypes[req.buildingType] ?? req.buildingType;
      parts.push(`${labels.buildingTypeLabel}: ${buildingLabel}`);
    }
    if (Array.isArray(req.propertyTypes) && req.propertyTypes.length > 0) {
      parts.push(`${labels.propertyTypesLabel}: ${req.propertyTypes.join(', ')}`);
    }
    if (Array.isArray(req.zones) && req.zones.length > 0) {
      parts.push(`${labels.zonesLabel}: ${req.zones.join(', ')}`);
    }
    if (typeof req.maxPrice === 'number') {
      parts.push(
        `${labels.maxBudgetLabel}: ${req.maxPrice.toLocaleString(labels.locale)} ${labels.currency}`,
      );
    }
    if (typeof req.minRooms === 'number') {
      parts.push(`${labels.minRoomsLabel}: ${req.minRooms}`);
    }
    if (typeof req.minAreaM2 === 'number') {
      parts.push(`${labels.minAreaLabel}: ${req.minAreaM2} ${labels.areaUnit}`);
    }
    if (typeof req.minFloor === 'number') {
      parts.push(`${labels.minFloorLabel}: ${req.minFloor}`);
    }
    if (Array.isArray(req.mustHave) && req.mustHave.length > 0) {
      parts.push(`${labels.mustHaveLabel}: ${req.mustHave.join(', ')}`);
    }
    if (Array.isArray(req.dealBreakers) && req.dealBreakers.length > 0) {
      parts.push(`${labels.dealBreakersLabel}: ${req.dealBreakers.join(', ')}`);
    }
    if (req.lifestyleNotes) {
      parts.push(`${labels.lifestyleNotesLabel}: ${req.lifestyleNotes}`);
    }
    if (parts.length > 0) {
      text = parts.join(' | ');
    }
  }
  return text;
}

export const userDataToolCallResponseSchema = z
  .object({
    tool: userDataToolNameSchema,
    args: z
      .record(z.string(), z.unknown())
      .describe(
        'Arguments matching TOOLS[tool].args grounded strictly in [USER_DATA_REQUEST]; omit unstated optional fields.',
      ),
  })
  .describe('Raw JSON object matching RESPONSE_SCHEMA.');

export const userDataRulesSchema = z
  .object({
    role: z
      .string()
      .describe(
        'Real-estate user-data and RAG storage controller structuring user criteria, properties, appointments, favorite pages, and advisor knowledge calls.',
      ),
    objective: z
      .string()
      .describe(
        'Select the single best tool in RESPONSE_SCHEMA from ENUMS.UserDataToolName and TOOLS to satisfy [USER_DATA_REQUEST].',
      ),
    rules: z
      .string()
      .describe(
        '1. Return ONLY a raw JSON object matching RESPONSE_SCHEMA. 2. Select ONLY keys from ENUMS.UserDataToolName matching their TOOLS args template. 3. Include ONLY literal values explicitly present in [USER_DATA_REQUEST]; map upper-bound budget to maxPrice and lower-bound budget to minPrice; keep canonical English enums where defined in TOOLS; omit unstated optional fields. 4. Never save negative, declining, or empty replies into lifestyleNotes, mustHave, or dealBreakers.',
      ),
    grounding: z
      .string()
      .describe(
        'Extract criteria, contact details, property fields, appointments, or RAG query terms strictly from [USER_DATA_REQUEST] without altering cities, zones, or numbers.',
      ),
    limits: z
      .string()
      .describe(
        'User-data storage and RAG domain only. Never emit browser navigation or page DOM actions, and never invent unstated values, URLs, or numeric defaults.',
      ),
  })
  .describe('UserData controller role, grounding, and execution constraints.');

export const userDataInputPromptSchema = z
  .object({
    purpose: z.string().describe('Requested user-data tool hint or persistence/query goal.'),
    userMessage: z
      .string()
      .optional()
      .describe('Literal user utterance driving this user-data operation.'),
    input: z
      .record(z.string(), z.unknown())
      .optional()
      .describe('Inherited phase context relevant to this operation.'),
    output: z
      .record(z.string(), z.unknown())
      .optional()
      .describe('Latest turn output delta relevant to this operation.'),
  })
  .describe('[USER_DATA_REQUEST] runtime payload for user-data tool selection.');

export const USER_DATA_RULES_PROMPT_BLOCK: string = formatZodSchemaDescriptionsForPrompt(
  userDataRulesSchema,
  'USER_DATA_RULES',
  USER_DATA_ENUMS,
);

export const USER_DATA_ENUMS_PROMPT_BLOCK: string = formatEnumsForPrompt(
  USER_DATA_ENUMS,
  'ENUMS',
);

export const USER_DATA_INPUT_SCHEMA_PROMPT_BLOCK: string = formatZodSchemaDescriptionsForPrompt(
  userDataInputPromptSchema,
  'USER_DATA_INPUT_SCHEMA',
  USER_DATA_ENUMS,
);

export const USER_DATA_RESPONSE_SCHEMA_PROMPT_BLOCK: string = formatZodSchemaDescriptionsForPrompt(
  userDataToolCallResponseSchema,
  'RESPONSE_SCHEMA',
  USER_DATA_ENUMS,
);

function resolveUserDataLanguageKey(language?: string): 'es' | 'en' {
  const base = (language ?? DEFAULT_USER_DATA_LANGUAGE).split('-')[0]?.toLowerCase() ?? 'es';
  return base === 'en' ? 'en' : 'es';
}

export function resolveUserDataTools(
  incomingTools?: ReadonlyArray<z.infer<typeof toolDescriptorSchema>>,
  language?: string,
): Array<z.infer<typeof toolDescriptorSchema>> {
  const allowedSet = new Set<string>(USER_DATA_TOOL_NAMES);
  const filtered = (incomingTools ?? []).filter(
    (tool) =>
      allowedSet.has(tool.name) && tool.targetEvent === USER_DATA_STORAGE_EVENTS.USER_DATA_CALL,
  );
  let resolved = filtered;

  if (resolved.length === 0) {
    const lang = resolveUserDataLanguageKey(language);
    const catalog = DEFAULT_USER_DATA_TOOLS[lang] ?? DEFAULT_USER_DATA_TOOLS.es ?? [];
    resolved = catalog
      .filter((tool) => allowedSet.has(tool.name))
      .map((tool) => ({
        name: tool.name,
        targetEvent: USER_DATA_STORAGE_EVENTS.USER_DATA_CALL,
        description: tool.description,
        inputSchema: { ...(tool.inputSchema as Record<string, unknown>) },
      }));
  }

  return resolved;
}

export function buildUserDataToolsPromptBlock(language?: string): string {
  const tools = resolveUserDataTools(undefined, language);
  const catalog: Record<string, { description: string; args: unknown }> = {};
  for (const tool of tools) {
    const rawSchema = (tool.inputSchema ?? {}) as Record<string, unknown>;
    const hasProps =
      rawSchema.properties &&
      typeof rawSchema.properties === 'object' &&
      Object.keys(rawSchema.properties as Record<string, unknown>).length > 0;
    catalog[tool.name] = {
      description: tool.description,
      args: hasProps ? formatJsonSchemaTemplateForPrompt(rawSchema, USER_DATA_ENUMS) : {},
    };
  }
  return `TOOLS (Catalog of ENUMS.UserDataToolName definitions and args):\n${JSON.stringify(catalog, null, 2)}`;
}

export function buildUserDataSystemInstruction(language?: string): string {
  const sections = [
    USER_DATA_RULES_PROMPT_BLOCK,
    USER_DATA_ENUMS_PROMPT_BLOCK,
    buildUserDataToolsPromptBlock(language),
    USER_DATA_INPUT_SCHEMA_PROMPT_BLOCK,
    USER_DATA_RESPONSE_SCHEMA_PROMPT_BLOCK,
  ];
  return sections.join('\n\n');
}

export function resolveScopedUserDataTools(
  tools: ReadonlyArray<z.infer<typeof toolDescriptorSchema>>,
  purpose?: string,
): ReadonlyArray<z.infer<typeof toolDescriptorSchema>> {
  const normalizedPurpose = (purpose ?? '').trim();
  const exactMatch = normalizedPurpose
    ? tools.find((tool) => tool.name === normalizedPurpose)
    : undefined;
  return exactMatch ? [exactMatch] : tools;
}

export function isZeroArgFastPathUserDataTool(purpose?: string): boolean {
  const normalized = (purpose ?? '').trim();
  return (USER_DATA_ZERO_ARG_FAST_PATH_TOOLS as readonly string[]).includes(normalized);
}

export function buildUserDataToolCallJsonSchema(
  tools: ReadonlyArray<z.infer<typeof toolDescriptorSchema>>,
  purpose?: string,
): Record<string, unknown> {
  const scopedTools = resolveScopedUserDataTools(tools, purpose);
  const toolNames = scopedTools.map((tool) => tool.name);
  const mergedProperties: Record<string, unknown> = {};

  for (const tool of scopedTools) {
    const props = (tool.inputSchema?.properties ?? {}) as Record<string, unknown>;
    for (const [key, schemaDef] of Object.entries(props)) {
      if (!(key in mergedProperties)) {
        mergedProperties[key] = schemaDef;
      }
    }
  }

  return {
    type: 'object',
    properties: {
      tool: {
        type: 'string',
        enum: toolNames,
      },
      args: {
        type: 'object',
        properties: mergedProperties,
        additionalProperties: false,
      },
    },
    required: ['tool', 'args'],
    additionalProperties: false,
  };
}

const USER_DATA_OMITTED_INPUT_KEYS = new Set([
  'savedStorageAvailable',
  'savedStorageHint',
  'savedRequirements',
  'requirements',
]);

export function buildUserDataTurnPrompt(
  payload: z.infer<typeof userDataDispatchPayloadSchema>,
): string {
  const state = payload.context.state;
  const rawInput =
    state && typeof state.input === 'object' && state.input !== null && !Array.isArray(state.input)
      ? (state.input as Record<string, unknown>)
      : {};
  const rawOutput =
    state && typeof state.output === 'object' && state.output !== null && !Array.isArray(state.output)
      ? (state.output as Record<string, unknown>)
      : {};
  const filteredInput: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(rawInput)) {
    if (!USER_DATA_OMITTED_INPUT_KEYS.has(key) && value !== undefined && value !== null) {
      filteredInput[key] = value;
    }
  }
  const extraContext: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(payload.context.context)) {
    if (
      key !== 'input' &&
      key !== 'output' &&
      key !== 'state' &&
      !USER_DATA_OMITTED_INPUT_KEYS.has(key) &&
      value !== undefined &&
      value !== null &&
      (typeof value !== 'object' || Object.keys(value as Record<string, unknown>).length > 0)
    ) {
      extraContext[key] = value;
    }
  }

  const compactRequest: Record<string, unknown> = {
    purpose: payload.purpose,
    ...extraContext,
    ...(Object.keys(filteredInput).length > 0 ? { input: filteredInput } : {}),
    ...(Object.keys(rawOutput).length > 0 ? { output: rawOutput } : {}),
  };

  return `[USER_DATA_REQUEST]: ${JSON.stringify(compactRequest)}`;
}

const GROUNDING_NUMBER_WORDS: Record<string, number> = {
  cero: 0,
  zero: 0,
  un: 1,
  uno: 1,
  una: 1,
  primer: 1,
  primero: 1,
  primera: 1,
  one: 1,
  first: 1,
  dos: 2,
  segundo: 2,
  segunda: 2,
  two: 2,
  second: 2,
  tres: 3,
  tercer: 3,
  tercero: 3,
  tercera: 3,
  three: 3,
  third: 3,
  cuatro: 4,
  cuarto: 4,
  cuarta: 4,
  four: 4,
  fourth: 4,
  cinco: 5,
  quinto: 5,
  quinta: 5,
  five: 5,
  fifth: 5,
  seis: 6,
  sexto: 6,
  sexta: 6,
  six: 6,
  sixth: 6,
  siete: 7,
  septimo: 7,
  septima: 7,
  seven: 7,
  ocho: 8,
  octavo: 8,
  octava: 8,
  eight: 8,
  nueve: 9,
  noveno: 9,
  novena: 9,
  nine: 9,
  diez: 10,
  decimo: 10,
  decima: 10,
  ten: 10,
  once: 11,
  eleven: 11,
  doce: 12,
  twelve: 12,
  trece: 13,
  thirteen: 13,
  catorce: 14,
  fourteen: 14,
  quince: 15,
  fifteen: 15,
  dieciseis: 16,
  sixteen: 16,
  diecisiete: 17,
  seventeen: 17,
  dieciocho: 18,
  eighteen: 18,
  diecinueve: 19,
  nineteen: 19,
  veinte: 20,
  twenty: 20,
  veintiuno: 21,
  veintiun: 21,
  veintidos: 22,
  veintitres: 23,
  veinticuatro: 24,
  veinticinco: 25,
  veintiseis: 26,
  veintisiete: 27,
  veintiocho: 28,
  veintinueve: 29,
  treinta: 30,
  thirty: 30,
  cuarenta: 40,
  forty: 40,
  cincuenta: 50,
  fifty: 50,
  sesenta: 60,
  sixty: 60,
  setenta: 70,
  seventy: 70,
  ochenta: 80,
  eighty: 80,
  noventa: 90,
  ninety: 90,
  cien: 100,
  ciento: 100,
  hundred: 100,
  doscientos: 200,
  doscientas: 200,
  trescientos: 300,
  trescientas: 300,
  cuatrocientos: 400,
  cuatrocientas: 400,
  quinientos: 500,
  quinientas: 500,
  seiscientos: 600,
  seiscientas: 600,
  setecientos: 700,
  setecientas: 700,
  ochocientos: 800,
  ochocientas: 800,
  novecientos: 900,
  novecientas: 900,
};

const GROUNDING_SYNONYM_GROUPS: readonly (readonly string[])[] = [
  ['garaje', 'parking', 'cochera', 'aparcamiento', 'plaza'],
  ['terraza', 'balcon', 'patio', 'solarium'],
  ['ascensor', 'elevador'],
  ['piscina', 'alberca'],
  ['trastero', 'bodega'],
  ['luminos', 'solead', 'luz', 'claridad'],
  ['exterior', 'afuera'],
  ['interior'],
  ['reform', 'rehabilit', 'estrenar'],
  ['jardin', 'parque', 'verde'],
  ['tranquil', 'silenci', 'residencial'],
  ['metro', 'transporte', 'autobus', 'tren', 'cercanias'],
  ['aire', 'climatiz', 'acondicionado'],
  ['calefaccion', 'radiador', 'suelo radiante'],
  ['amueblad', 'mueble'],
  ['orienta', 'sur', 'norte', 'este', 'oeste'],
  ['atico', 'bajo', 'duplex', 'chalet'],
];

const GROUNDING_STOPWORDS = new Set([
  'busco',
  'busca',
  'buscar',
  'zona',
  'zonas',
  'piso',
  'pisos',
  'casa',
  'casas',
  'vivienda',
  'viviendas',
  'quiero',
  'quiere',
  'necesito',
  'para',
  'como',
  'cerca',
  'sobre',
  'tiene',
  'tenga',
  'esta',
  'este',
  'unos',
  'unas',
  'pero',
  'algo',
  'mejor',
  'nueva',
  'nuevo',
  'obra',
  'urbana',
  'alrededores',
  'area',
  'busqueda',
  'tipo',
  'presupuesto',
  'maximo',
  'minimo',
  'looking',
  'want',
  'need',
  'with',
  'near',
  'flat',
  'home',
  'house',
  'property',
]);

function extractGroundedNumbers(normalizedText: string): Set<number> {
  const numbers = new Set<number>();
  const spacedThousandsRegex = /\b(\d{1,3}(?:\s\d{3})+)\b/g;
  let spacedMatch: RegExpExecArray | null = spacedThousandsRegex.exec(normalizedText);
  while (spacedMatch !== null) {
    const merged = Number((spacedMatch[1] ?? '').replace(/\s+/g, ''));
    if (Number.isFinite(merged) && merged > 0) {
      numbers.add(Math.round(merged));
    }
    spacedMatch = spacedThousandsRegex.exec(normalizedText);
  }

  const digitRegex = /(\d+(?:[.,]\d+)*)(?:\s*(k|mil|millon(?:es)?|m))?\b/gi;
  let match: RegExpExecArray | null = digitRegex.exec(normalizedText);
  while (match !== null) {
    const rawNum = match[1] ?? '';
    const unit = (match[2] ?? '').toLowerCase();
    const cleaned = /^\d{1,3}(?:\.\d{3})+$/.test(rawNum)
      ? rawNum.replace(/\./g, '')
      : rawNum.replace(',', '.');
    const baseVal = Number(cleaned);
    if (Number.isFinite(baseVal)) {
      numbers.add(Math.round(baseVal));
      if (unit === 'k' || unit === 'mil') {
        numbers.add(Math.round(baseVal * 1000));
      } else if (unit === 'm' || unit.startsWith('millon')) {
        numbers.add(Math.round(baseVal * 1000000));
      }
    }
    match = digitRegex.exec(normalizedText);
  }

  const tokens = normalizedText.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
  let total = 0;
  let current = 0;
  let active = false;

  const commitAccumulator = () => {
    if (active) {
      const value = total + current;
      if (value > 0) {
        numbers.add(Math.round(value));
      }
      total = 0;
      current = 0;
      active = false;
    }
  };

  for (const token of tokens) {
    if (token === 'y' || token === 'and') {
      continue;
    }
    if (token === 'mil' || token === 'thousand') {
      const factor = active && current > 0 ? current : 1;
      total += factor * 1000;
      current = 0;
      active = true;
      numbers.add(Math.round(total));
    } else if (token === 'millon' || token === 'millones' || token === 'million') {
      const factor = active && current > 0 ? current : 1;
      total += factor * 1000000;
      current = 0;
      active = true;
      numbers.add(Math.round(total));
    } else if (token === 'medio' || token === 'media') {
      current += 0.5;
      active = true;
    } else if (token in GROUNDING_NUMBER_WORDS) {
      const val = GROUNDING_NUMBER_WORDS[token];
      if (val === 100 && active && current > 0 && current < 10) {
        current *= 100;
      } else {
        current += val;
      }
      active = true;
      numbers.add(val);
    } else {
      commitAccumulator();
    }
  }
  commitAccumulator();

  return numbers;
}

function isNumericRequirementGrounded(
  field: string,
  value: number,
  groundedNumbers: Set<number>,
  normalizedText: string,
): boolean {
  const rounded = Math.round(value);
  const hasPriceCue = /\b(?:euro|euros|presupuesto|precio|budget|price|maximo|minimo|hasta|mil|millon|k)\b|€/.test(
    normalizedText,
  );
  const hasMinPriceCue = /\b(?:minimo|desde|a partir|al menos|entre|minimum|from|at least|between)\b/.test(
    normalizedText,
  );
  const hasGreaterThanCue =
    /\b(?:mas de|superior(?:es)? a|por encima de|mayor(?:es)? (?:de|que)|more than|over|above)\b/.test(
      normalizedText,
    );
  const hasLessThanCue =
    /\b(?:menos de|inferior(?:es)? a|por debajo de|menor(?:es)? (?:de|que)|less than|under|below)\b/.test(
      normalizedText,
    );
  const isLowerBoundField =
    field === 'minRooms' ||
    field === 'minBathrooms' ||
    field === 'minFloor' ||
    field === 'minAreaM2';
  const hasComparatorOffset =
    (isLowerBoundField && hasGreaterThanCue && rounded > 1 && groundedNumbers.has(rounded - 1)) ||
    (field === 'maxPrice' && hasLessThanCue && groundedNumbers.has(rounded + 1));
  const hasExact =
    groundedNumbers.has(rounded) ||
    hasComparatorOffset ||
    ((field === 'maxPrice' || field === 'minPrice') &&
      rounded >= 1000 &&
      hasPriceCue &&
      groundedNumbers.has(Math.round(rounded / 1000)));

  let grounded = hasExact;
  if (field === 'minPrice' && !hasMinPriceCue) {
    grounded = false;
  } else if (grounded && rounded === 1) {
    if (field === 'minRooms') {
      grounded = /\b(?:hab\w*|dorm\w*|cuarto\w*|room\w*|bed\w*|estudio|studio)\b/.test(normalizedText);
    } else if (field === 'minBathrooms') {
      grounded = /\b(?:bano\w*|aseo\w*|bath\w*)\b/.test(normalizedText);
    } else if (field === 'minFloor') {
      grounded = /\b(?:planta|primer\w*|1o|1a|floor)\b/.test(normalizedText);
    } else if (field === 'minAreaM2') {
      grounded = /\b(?:metro\w*|m2|superficie|tamano|area|sqm)\b/.test(normalizedText);
    }
  }

  return grounded;
}

function isPhraseGroundedInText(phrase: string, normalizedText: string): boolean {
  const normPhrase = normalizeTextForMatch(phrase);
  let grounded = false;

  for (const group of GROUNDING_SYNONYM_GROUPS) {
    const inPhrase = group.some((stem) => normPhrase.includes(stem));
    if (inPhrase && group.some((stem) => normalizedText.includes(stem))) {
      grounded = true;
      break;
    }
  }

  if (!grounded) {
    const words = normPhrase
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((word) => word.length >= 4 && !GROUNDING_STOPWORDS.has(word));
    grounded = words.some((word) => {
      const stem = word.length >= 6 ? word.slice(0, 5) : word;
      return normalizedText.includes(stem);
    });
  }

  return grounded;
}

export function buildUserDataGroundingText(
  payload?: z.infer<typeof userDataDispatchPayloadSchema> | null,
): string {
  const parts: string[] = [];
  if (payload) {
    const rawUserMessage = payload.context.context.userMessage;
    if (typeof rawUserMessage === 'string' && rawUserMessage.trim()) {
      parts.push(rawUserMessage.trim());
    }
    const rawState = payload.context.state;
    const output =
      rawState &&
      typeof rawState.output === 'object' &&
      rawState.output !== null &&
      !Array.isArray(rawState.output)
        ? (rawState.output as Record<string, unknown>)
        : {};
    for (const val of Object.values(output)) {
      if (typeof val === 'string' && val.trim()) {
        parts.push(val.trim());
      }
    }
  }
  return parts.join(' ').trim();
}

const NEGATIVE_ONLY_REQUIREMENT_PHRASES = new Set([
  'no',
  'nada',
  'nada mas',
  'ninguna',
  'ninguno',
  'ningunas',
  'ningunos',
  'ninguna preferencia',
  'sin preferencia',
  'sin preferencias',
  'no tengo',
  'no gracias',
  'no hace falta',
  'da igual',
  'me da igual',
  'cualquiera',
  'indiferente',
  'none',
  'nothing',
  'no preference',
  'no preferences',
  'any',
  'nope',
]);

function isNegativeOnlyRequirementPhrase(phrase: string): boolean {
  const normalized = normalizeTextForMatch(phrase).replace(/[^a-z0-9\s]/g, '').trim();
  return normalized.length === 0 || NEGATIVE_ONLY_REQUIREMENT_PHRASES.has(normalized);
}

export function sanitizeGroundedSaveRequirementsArgs(
  args: Record<string, unknown>,
  groundingText?: string,
): Record<string, unknown> {
  const normalizedText = normalizeTextForMatch(groundingText);
  let sanitized = args;

  if (normalizedText.length > 0) {
    const groundedNumbers = extractGroundedNumbers(normalizedText);
    const numericFields = new Set([
      'minRooms',
      'minBathrooms',
      'minAreaM2',
      'minPrice',
      'maxPrice',
      'minFloor',
    ]);
    const next: Record<string, unknown> = {};

    for (const [key, val] of Object.entries(args)) {
      if (numericFields.has(key) && typeof val === 'number') {
        if (isNumericRequirementGrounded(key, val, groundedNumbers, normalizedText)) {
          next[key] = val;
        }
      } else if (key === 'zones' && Array.isArray(val)) {
        const filtered = val.filter(
          (item): item is string =>
            typeof item === 'string' &&
            item.trim().length > 0 &&
            !isNegativeOnlyRequirementPhrase(item) &&
            isPhraseGroundedInText(item, normalizedText),
        );
        if (filtered.length > 0) {
          next[key] = filtered;
        }
      } else if ((key === 'mustHave' || key === 'dealBreakers') && Array.isArray(val)) {
        const filtered = val.filter(
          (item): item is string =>
            typeof item === 'string' &&
            item.trim().length > 0 &&
            !isNegativeOnlyRequirementPhrase(item) &&
            isPhraseGroundedInText(item, normalizedText),
        );
        if (filtered.length > 0) {
          next[key] = filtered;
        }
      } else if (key === 'lifestyleNotes' && typeof val === 'string') {
        if (!isNegativeOnlyRequirementPhrase(val) && isPhraseGroundedInText(val, normalizedText)) {
          next[key] = val;
        }
      } else {
        next[key] = val;
      }
    }
    if (next.replace !== undefined && !Array.isArray(next.zones)) {
      delete next.replace;
    }
    const nonMetaKeys = Object.keys(next).filter((k) => k !== 'operation' && k !== 'replace');
    const hasExplicitOperationCue = /\b(compr|alquil|rent|buy|invers|invest|venta|vender)\b/i.test(
      normalizedText,
    );
    if (nonMetaKeys.length === 0 && !hasExplicitOperationCue) {
      delete next.operation;
      delete next.replace;
    }
    sanitized = next;
  }

  return sanitized;
}

export function parseSelectedUserDataToolCall(
  rawText: string,
  tools: ReadonlyArray<z.infer<typeof toolDescriptorSchema>>,
  groundingText?: string,
): {
  descriptor: z.infer<typeof toolDescriptorSchema>;
  toolName: z.infer<typeof userDataToolNameSchema>;
  args: Record<string, unknown>;
} | null {
  let resolved: {
    descriptor: z.infer<typeof toolDescriptorSchema>;
    toolName: z.infer<typeof userDataToolNameSchema>;
    args: Record<string, unknown>;
  } | null = null;

  try {
    const trimmed = rawText.trim();
    const jsonStart = trimmed.indexOf('{');
    const jsonEnd = trimmed.lastIndexOf('}');
    if (jsonStart >= 0 && jsonEnd > jsonStart) {
      const parsed = JSON.parse(trimmed.slice(jsonStart, jsonEnd + 1)) as {
        tool?: string;
        name?: string;
        args?: Record<string, unknown>;
        arguments?: Record<string, unknown>;
        parameters?: Record<string, unknown>;
      };
      const candidateName = (parsed.tool ?? parsed.name ?? '').trim();
      const validatedToolName = userDataToolNameSchema.safeParse(candidateName);
      const descriptor = validatedToolName.success
        ? tools.find((item) => item.name === validatedToolName.data)
        : undefined;
      if (descriptor && validatedToolName.success) {
        const fallbackParams = parsed.parameters;
        const unwrappedParams =
          fallbackParams &&
          typeof fallbackParams.properties === 'object' &&
          fallbackParams.properties !== null &&
          !Array.isArray(fallbackParams.properties)
            ? (fallbackParams.properties as Record<string, unknown>)
            : fallbackParams;
        const rawArgs = (parsed.args ?? parsed.arguments ?? unwrappedParams ?? {}) as Record<
          string,
          unknown
        >;
        const allowedProps = new Set(
          Object.keys((descriptor.inputSchema?.properties ?? {}) as Record<string, unknown>),
        );
        const prunedArgs: Record<string, unknown> = {};
        for (const [key, val] of Object.entries(rawArgs)) {
          if (
            (allowedProps.size === 0 || allowedProps.has(key)) &&
            val !== undefined &&
            val !== null
          ) {
            prunedArgs[key] = val;
          }
        }
        const groundedArgs =
          validatedToolName.data === 'save_requirements'
            ? sanitizeGroundedSaveRequirementsArgs(prunedArgs, groundingText)
            : prunedArgs;
        resolved = { descriptor, toolName: validatedToolName.data, args: groundedArgs };
      }
    }
  } catch {
    resolved = null;
  }

  return resolved;
}

export function summarizeUserDataResultPayload(
  tool: string,
  rawPayload: Record<string, unknown>,
): string {
  const summaryField =
    typeof rawPayload.summaryText === 'string'
      ? rawPayload.summaryText.trim()
      : typeof rawPayload.summary === 'string'
        ? rawPayload.summary.trim()
        : typeof rawPayload.message === 'string'
          ? rawPayload.message.trim()
          : '';
  const parts: string[] = [`Tool "${tool}" completed.`];
  if (summaryField) {
    parts.push(`Summary: ${summaryField}`);
  } else {
    parts.push(`Data: ${JSON.stringify(rawPayload).slice(0, 900)}`);
  }
  return parts.join('\n');
}

function hasPopulatedRequirementValue(value: unknown): boolean {
  let populated = false;
  if (typeof value === 'number') {
    populated = Number.isFinite(value) && value > 0;
  } else if (typeof value === 'string') {
    populated = value.trim().length > 0;
  } else if (Array.isArray(value)) {
    populated = value.some((item) => hasPopulatedRequirementValue(item));
  } else if (typeof value === 'boolean') {
    populated = true;
  }
  return populated;
}

export function evaluateMinimumRequirements(savedRequirements: unknown): {
  complete: boolean;
  missing: string[];
  metKeys: string[];
} {
  const req =
    savedRequirements &&
    typeof savedRequirements === 'object' &&
    !Array.isArray(savedRequirements)
      ? (savedRequirements as Record<string, unknown>)
      : {};
  const metKeys: string[] = [];
  const missing: string[] = [];

  for (const def of MINIMUM_REQUIREMENT_DEFINITIONS) {
    const isMet = def.storageKeys.some((storageKey) =>
      hasPopulatedRequirementValue(req[storageKey]),
    );
    if (isMet) {
      metKeys.push(def.key);
    } else {
      missing.push(def.label);
    }
  }

  return {
    complete: missing.length === 0,
    missing,
    metKeys,
  };
}
