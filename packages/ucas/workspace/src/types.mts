import type { z } from 'zod';
import type {
  workspaceAppointmentActionSchema,
  workspaceAppointmentItemSchema,
  workspaceBodySchema,
  workspaceBookmarksActionSchema,
  workspaceBookmarksStateSchema,
  workspaceBootPhaseSchema,
  workspaceConfirmModalSchema,
  workspaceEnginesStatusSchema,
  workspaceHashChangedPayloadSchema,
  workspaceHistoryActionSchema,
  workspaceHistoryEntrySchema,
  workspaceNoteTagSchema,
  workspaceOsPlatformSchema,
  workspaceProfileActionSchema,
  workspacePropertyActionSchema,
  workspaceRenderedResultSchema,
  workspaceRenderPayloadSchema,
  workspaceStorageActionSchema,
  workspaceStorageKeyEntrySchema,
  workspaceTabSchema,
  workspaceToastShowPayloadSchema,
  workspaceUiStateSchema,
  workspaceUtilityActionSchema,
} from './schema.mts';

export type WorkspaceTab = z.infer<typeof workspaceTabSchema>;
export type WorkspaceNoteTag = z.infer<typeof workspaceNoteTagSchema>;
export type WorkspaceOsPlatform = z.infer<typeof workspaceOsPlatformSchema>;
export type WorkspaceBootPhase = z.infer<typeof workspaceBootPhaseSchema>;
export type WorkspaceBookmarksState = z.infer<typeof workspaceBookmarksStateSchema>;
export type WorkspaceEnginesStatus = z.infer<typeof workspaceEnginesStatusSchema>;
export type WorkspaceRenderPayload = z.infer<typeof workspaceRenderPayloadSchema>;
export type WorkspaceHashChangedPayload = z.infer<typeof workspaceHashChangedPayloadSchema>;
export type WorkspaceToastShowPayload = z.infer<typeof workspaceToastShowPayloadSchema>;
export type WorkspaceRenderedResult = z.infer<typeof workspaceRenderedResultSchema>;
export type WorkspacePropertyAction = z.infer<typeof workspacePropertyActionSchema>;
export type WorkspaceAppointmentAction = z.infer<typeof workspaceAppointmentActionSchema>;
export type WorkspaceHistoryAction = z.infer<typeof workspaceHistoryActionSchema>;
export type WorkspaceProfileAction = z.infer<typeof workspaceProfileActionSchema>;
export type WorkspaceStorageAction = z.infer<typeof workspaceStorageActionSchema>;
export type WorkspaceBookmarksAction = z.infer<typeof workspaceBookmarksActionSchema>;
export type WorkspaceUtilityAction = z.infer<typeof workspaceUtilityActionSchema>;
export type WorkspaceAppointmentItem = z.infer<typeof workspaceAppointmentItemSchema>;
export type WorkspaceHistoryEntry = z.infer<typeof workspaceHistoryEntrySchema>;
export type WorkspaceStorageKeyEntry = z.infer<typeof workspaceStorageKeyEntrySchema>;
export type WorkspaceConfirmModal = z.infer<typeof workspaceConfirmModalSchema>;
export type WorkspaceUiState = z.infer<typeof workspaceUiStateSchema>;
export type WorkspaceBody = z.infer<typeof workspaceBodySchema>;
