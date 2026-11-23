import { z } from 'zod';
import { USER_REQUIREMENTS_LABELS_BY_LANGUAGE } from './constants.mts';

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
  isExterior: z.boolean().optional(),
  status: propertyStatusSchema.default('seen'),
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
  isExterior: z.boolean().optional(),
  status: propertyStatusSchema.optional(),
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
    if (req.propertyTypes.length > 0) {
      parts.push(`${labels.propertyTypesLabel}: ${req.propertyTypes.join(', ')}`);
    }
    if (req.zones.length > 0) {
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
    if (req.mustHave.length > 0) {
      parts.push(`${labels.mustHaveLabel}: ${req.mustHave.join(', ')}`);
    }
    if (req.dealBreakers.length > 0) {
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
