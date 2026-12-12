import type { z } from 'zod';
import type {
  bodySchema,
  browserContextSchema,
  browserSuitabilityResultSchema,
  browserSuitabilityTierSchema,
  checkSuitabilityPayloadSchema,
  connectivityPayloadSchema,
  copyTextPayloadSchema,
  detectPayloadSchema,
  downloadFilePayloadSchema,
  fileDownloadedPayloadSchema,
  hashChangedPayloadSchema,
  readHashPayloadSchema,
  replaceHashPayloadSchema,
  textCopiedPayloadSchema,
  userAgentInfoSchema,
} from './schema.mts';

export { DataType, SignalType } from './constants.mts';

export type Body = z.infer<typeof bodySchema>;
export type UserAgentInfo = z.infer<typeof userAgentInfoSchema>;
export type BrowserContext = z.infer<typeof browserContextSchema>;
export type DetectPayload = z.infer<typeof detectPayloadSchema>;
export type ConnectivityPayload = z.infer<typeof connectivityPayloadSchema>;
export type CheckSuitabilityPayload = z.infer<typeof checkSuitabilityPayloadSchema>;
export type BrowserSuitabilityTier = z.infer<typeof browserSuitabilityTierSchema>;
export type BrowserSuitabilityResult = z.infer<typeof browserSuitabilityResultSchema>;
export type ReadHashPayload = z.infer<typeof readHashPayloadSchema>;
export type ReplaceHashPayload = z.infer<typeof replaceHashPayloadSchema>;
export type CopyTextPayload = z.infer<typeof copyTextPayloadSchema>;
export type DownloadFilePayload = z.infer<typeof downloadFilePayloadSchema>;
export type HashChangedPayload = z.infer<typeof hashChangedPayloadSchema>;
export type TextCopiedPayload = z.infer<typeof textCopiedPayloadSchema>;
export type FileDownloadedPayload = z.infer<typeof fileDownloadedPayloadSchema>;
