import { z } from 'zod';
import {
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
  userDataBodySchema,
} from './schema.mts';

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

  RESULT: 'user-data.result',
  SNAPSHOT: 'user-data.snapshot',
  ERROR: 'user-data.error',
} as const;

export type UserDataSignalType = (typeof SignalType)[keyof typeof SignalType];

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

  RESULT_PAYLOAD: 'user-data.result.payload',
  SNAPSHOT_PAYLOAD: 'user-data.snapshot.payload',
  ERROR_PAYLOAD: 'user-data.error.payload',
} as const;

export type UserDataDataType = (typeof DataType)[keyof typeof DataType];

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
