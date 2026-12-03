import { z } from 'zod';
import { toolDescriptorSchema } from '@nhiko/uca-llm/schema';
import { USER_DATA_TOOL_NAMES } from './constants.mts';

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
  toolsPublishId: z.number().int().optional(),
});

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
