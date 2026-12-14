import { updatePayloadSchema } from '@nhiko/capability-web-component/schema';
import { z } from 'zod';
import {
  WORKSPACE_BOOT_PHASES,
  WORKSPACE_NOTE_TAGS,
  WORKSPACE_OS_PLATFORMS,
  WORKSPACE_TABS,
} from './constants.mts';

export const workspaceTabSchema = z.enum(WORKSPACE_TABS);
export const workspaceNoteTagSchema = z.enum(WORKSPACE_NOTE_TAGS);
export const workspaceOsPlatformSchema = z.enum(WORKSPACE_OS_PLATFORMS);
export const workspaceBootPhaseSchema = z.enum(WORKSPACE_BOOT_PHASES);

export const workspaceBookmarksStateSchema = z.object({
  granted: z.boolean().default(false),
  folderId: z.string().nullable().optional(),
  syncedCount: z.number().int().nonnegative().default(0),
});

export const workspaceEnginesStatusSchema = z.object({
  indexedDbExists: z.boolean().default(false),
  pagesCount: z.number().int().nonnegative().default(0),
  memoriesCount: z.number().int().nonnegative().default(0),
  cacheModelsCount: z.number().int().nonnegative().default(0),
  cacheModelNames: z.array(z.string()).default([]),
  sessionKeysCount: z.number().int().nonnegative().default(0),
  sessionBytes: z.number().int().nonnegative().default(0),
  logsCount: z.number().int().nonnegative().default(0),
  inspectedAt: z.number().default(0),
});

export const workspaceRenderPayloadSchema = z.object({
  storageEntries: z.record(z.string(), z.unknown()).default({}),
  bookmarksState: workspaceBookmarksStateSchema.optional(),
  enginesStatus: workspaceEnginesStatusSchema.optional(),
  initialTab: workspaceTabSchema.optional(),
  initialPropertyId: z.string().optional(),
  language: z.string().optional(),
});

export const workspaceHashChangedPayloadSchema = z.object({
  tab: workspaceTabSchema.optional(),
  propertyId: z.string().optional(),
});

export const workspaceToastShowPayloadSchema = z.object({
  message: z.string(),
});

export const workspaceRenderedResultSchema = z.object({
  tab: workspaceTabSchema,
  propertyCount: z.number().int().nonnegative(),
  timestamp: z.number(),
});

export const workspacePropertyActionSchema = z.object({
  type: z.enum(['rate', 'remove', 'add-note', 'delete-note']),
  propertyId: z.string().min(1),
  rating: z.number().int().min(1).max(5).nullable().optional(),
  noteId: z.string().optional(),
  noteTag: workspaceNoteTagSchema.optional(),
  noteText: z.string().optional(),
  timestamp: z.number(),
});

export const workspaceAppointmentActionSchema = z.object({
  type: z.enum(['create', 'toggle-completed', 'delete']),
  appointmentId: z.string().optional(),
  propertyId: z.string().optional(),
  propertyTitle: z.string().optional(),
  date: z.string().optional(),
  time: z.string().optional(),
  contact: z.string().optional(),
  address: z.string().optional(),
  notes: z.string().optional(),
  completed: z.boolean().optional(),
  timestamp: z.number(),
});

export const workspaceHistoryActionSchema = z.object({
  type: z.enum(['delete-entry', 'clear-all']),
  entryId: z.string().optional(),
  url: z.string().optional(),
  timestamp: z.number(),
});

export const workspaceProfileActionSchema = z.object({
  type: z.enum(['update-name', 'remove-requirement-chip', 'clear-requirements']),
  name: z.string().optional(),
  requirementField: z.string().optional(),
  requirementValue: z.string().optional(),
  timestamp: z.number(),
});

export const workspaceStorageActionSchema = z.object({
  type: z.enum(['delete-key', 'wipe-all']),
  key: z.string().optional(),
  includeEmbeddings: z.boolean().optional(),
  includeCacheModels: z.boolean().optional(),
  includeBookmarks: z.boolean().optional(),
  timestamp: z.number(),
});

export const workspaceBookmarksActionSchema = z.object({
  type: z.enum(['request-permission', 'sync-all']),
  timestamp: z.number(),
});

export const workspaceUtilityActionSchema = z.object({
  type: z.enum([
    'copy-text',
    'download-json',
    'inspect-engines',
    'replace-hash',
    'download-logs',
    'clear-logs',
  ]),
  text: z.string().optional(),
  filename: z.string().optional(),
  rawJson: z.string().optional(),
  hash: z.string().optional(),
  toastMessage: z.string().optional(),
  timestamp: z.number(),
});

export const workspaceAppointmentItemSchema = z.object({
  id: z.string().min(1),
  propertyId: z.string().optional(),
  propertyTitle: z.string().optional(),
  date: z.string(),
  time: z.string().optional(),
  contact: z.string().optional(),
  address: z.string().optional(),
  notes: z.string().optional(),
  completed: z.boolean().default(false),
  createdAt: z.number(),
  updatedAt: z.number(),
});

export const workspaceHistoryEntrySchema = z.object({
  id: z.string().min(1),
  url: z.string().min(1),
  title: z.string(),
  domain: z.string(),
  origin: z.enum(['assisted', 'user']),
  timestamp: z.number(),
});

export const workspaceStorageKeyEntrySchema = z.object({
  key: z.string().min(1),
  bytes: z.number().int().nonnegative(),
  rawJson: z.string(),
  preview: z.string(),
});

export const workspaceConfirmModalSchema = z.object({
  kind: z.enum(['delete-key', 'clear-history', 'wipe-all']),
  storageKey: z.string().optional(),
  includeEmbeddings: z.boolean().default(false),
  includeCacheModels: z.boolean().default(false),
  includeBookmarks: z.boolean().default(false),
});

export const workspaceUiStateSchema = z.object({
  activeTab: workspaceTabSchema.default('properties'),
  propertySearch: z.string().default(''),
  propertyFilter: z.enum(['all', 'with-notes', 'high-match', 'five-stars']).default('all'),
  portalFilter: z.string().default('all'),
  propertySort: z.enum(['rating', 'match', 'recent', 'price-asc']).default('rating'),
  notesPropertyId: z.string().nullable().default(null),
  selectedNoteTag: workspaceNoteTagSchema.default('visit'),
  showNewAppointmentForm: z.boolean().default(false),
  newAppointmentPropertyId: z.string().default(''),
  historySearch: z.string().default(''),
  historyOriginFilter: z.enum(['all', 'assisted', 'user']).default('all'),
  expandedStorageKey: z.string().nullable().default(null),
  revealSensitive: z.boolean().default(false),
  osTab: workspaceOsPlatformSchema.default('macos'),
  confirmModal: workspaceConfirmModalSchema.nullable().default(null),
  toastMessage: z.string().nullable().optional(),
});

export const workspaceBodySchema = z.object({
  shellMounted: z.boolean().optional(),
  bootPhase: workspaceBootPhaseSchema.optional(),
  awaitingRenderedEmit: z.boolean().optional(),
  lastTimestamp: z.number().optional(),
  toastId: z.number().int().nonnegative().optional(),
  toastExpiresAt: z.number().optional(),
  latestRenderPayload: workspaceRenderPayloadSchema.nullable().optional(),
  uiState: workspaceUiStateSchema.optional(),
  pendingNavUpdate: updatePayloadSchema.nullable().optional(),
  pendingContentUpdate: updatePayloadSchema.nullable().optional(),
  pendingRendered: workspaceRenderedResultSchema.nullable().optional(),
  pendingPropertyAction: workspacePropertyActionSchema.nullable().optional(),
  pendingAppointmentAction: workspaceAppointmentActionSchema.nullable().optional(),
  pendingHistoryAction: workspaceHistoryActionSchema.nullable().optional(),
  pendingProfileAction: workspaceProfileActionSchema.nullable().optional(),
  pendingStorageAction: workspaceStorageActionSchema.nullable().optional(),
  pendingBookmarksAction: workspaceBookmarksActionSchema.nullable().optional(),
  pendingUtilityAction: workspaceUtilityActionSchema.nullable().optional(),
});
