import { z } from 'zod';
import { SignalType, DataType } from './constants.mts';
import {
  userDataToolNameSchema,
  userRequirementsSchema,
  saveRequirementsInputSchema,
  userProfileSchema,
  saveUserProfileInputSchema,
  propertyStatusSchema,
  userPropertySummarySchema,
  userPropertyDetailSchema,
  savePropertyInputSchema,
  ingestListingsInputSchema,
  queryPropertiesInputSchema,
  appointmentStatusSchema,
  userAppointmentSchema,
  saveAppointmentInputSchema,
  queryAppointmentsInputSchema,
  favoritePageCategorySchema,
  userFavoritePageSchema,
  saveFavoritePageInputSchema,
  queryFavoritePagesInputSchema,
  buildUserReportInputSchema,
  advisorKnowledgeCategorySchema,
  advisorKnowledgeEntrySchema,
  queryAdvisorKnowledgeInputSchema,
  saveAdvisorKnowledgeInputSchema,
  userDataResultSchema,
  userDataErrorSchema,
  userDataToolDefinitionSchema,
  userDataContextBundleSchema,
  userDataDispatchPayloadSchema,
  userDataCancelPayloadSchema,
  userDataActiveCallSchema,
  userDataCompletedResultSchema,
  userDataFailedResultSchema,
  userDataStoreCommandSchema,
  userDataBodySchema,
} from './schema.mts';

export { SignalType, DataType };

export type UserDataSignalType = (typeof SignalType)[keyof typeof SignalType];
export type UserDataDataType = (typeof DataType)[keyof typeof DataType];

export type UserDataToolName = z.infer<typeof userDataToolNameSchema>;
export type UserRequirements = z.infer<typeof userRequirementsSchema>;
export type SaveRequirementsInput = z.infer<typeof saveRequirementsInputSchema>;
export type UserProfile = z.infer<typeof userProfileSchema>;
export type SaveUserProfileInput = z.infer<typeof saveUserProfileInputSchema>;
export type PropertyStatus = z.infer<typeof propertyStatusSchema>;
export type UserPropertySummary = z.infer<typeof userPropertySummarySchema>;
export type UserPropertyDetail = z.infer<typeof userPropertyDetailSchema>;
export type SavePropertyInput = z.infer<typeof savePropertyInputSchema>;
export type IngestListingsInput = z.infer<typeof ingestListingsInputSchema>;
export type QueryPropertiesInput = z.infer<typeof queryPropertiesInputSchema>;
export type AppointmentStatus = z.infer<typeof appointmentStatusSchema>;
export type UserAppointment = z.infer<typeof userAppointmentSchema>;
export type SaveAppointmentInput = z.infer<typeof saveAppointmentInputSchema>;
export type QueryAppointmentsInput = z.infer<typeof queryAppointmentsInputSchema>;
export type FavoritePageCategory = z.infer<typeof favoritePageCategorySchema>;
export type UserFavoritePage = z.infer<typeof userFavoritePageSchema>;
export type SaveFavoritePageInput = z.infer<typeof saveFavoritePageInputSchema>;
export type QueryFavoritePagesInput = z.infer<typeof queryFavoritePagesInputSchema>;
export type BuildUserReportInput = z.infer<typeof buildUserReportInputSchema>;
export type AdvisorKnowledgeCategory = z.infer<typeof advisorKnowledgeCategorySchema>;
export type AdvisorKnowledgeEntry = z.infer<typeof advisorKnowledgeEntrySchema>;
export type QueryAdvisorKnowledgeInput = z.infer<typeof queryAdvisorKnowledgeInputSchema>;
export type SaveAdvisorKnowledgeInput = z.infer<typeof saveAdvisorKnowledgeInputSchema>;
export type UserDataResult = z.infer<typeof userDataResultSchema>;
export type UserDataError = z.infer<typeof userDataErrorSchema>;
export type UserDataToolDefinition = z.infer<typeof userDataToolDefinitionSchema>;
export type UserDataContextBundle = z.infer<typeof userDataContextBundleSchema>;
export type UserDataDispatchPayload = z.infer<typeof userDataDispatchPayloadSchema>;
export type UserDataCancelPayload = z.infer<typeof userDataCancelPayloadSchema>;
export type UserDataActiveCall = z.infer<typeof userDataActiveCallSchema>;
export type UserDataCompletedResult = z.infer<typeof userDataCompletedResultSchema>;
export type UserDataFailedResult = z.infer<typeof userDataFailedResultSchema>;
export type UserDataStoreCommand = z.infer<typeof userDataStoreCommandSchema>;
export type UserDataBody = z.infer<typeof userDataBodySchema>;

export interface UserDataSnapshot {
  requirements: UserRequirements | null;
  propertiesCount: number;
  favoritesCount: number;
  appointmentsCount: number;
  favoritePagesCount: number;
  requirementsSummary: string;
  updatedAt: number;
}
