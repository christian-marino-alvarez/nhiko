import { z } from 'zod';
import { BROWSER_SUITABILITY_TIERS } from './constants.mjs';

export const userAgentInfoSchema = z.object({
  raw: z.string(),
  browser: z.object({
    name: z.string(),
    version: z.string(),
    major: z.string(),
  }),
  os: z.object({
    name: z.string(),
    version: z.string().optional(),
  }),
  device: z.object({
    type: z.enum(['desktop', 'mobile', 'tablet']),
    mobile: z.boolean(),
  }),
  engine: z.object({
    name: z.string(),
    version: z.string().optional(),
  }),
  brands: z
    .array(
      z.object({
        brand: z.string(),
        version: z.string(),
      }),
    )
    .optional(),
});

export const detectPayloadSchema = z.object({}).passthrough();

export const browserContextSchema = z.object({
  online: z.boolean(),
  userAgent: userAgentInfoSchema,
  navigator: z.object({
    language: z.string(),
    languages: z.array(z.string()),
    online: z.boolean(),
    userAgent: z.string(),
    platform: z.string(),
    cookieEnabled: z.boolean(),
    hardwareConcurrency: z.number().optional(),
    maxTouchPoints: z.number(),
  }),
  window: z.object({
    innerWidth: z.number(),
    innerHeight: z.number(),
    outerWidth: z.number(),
    outerHeight: z.number(),
    devicePixelRatio: z.number(),
    scrollX: z.number(),
    scrollY: z.number(),
  }),
  viewport: z.object({
    width: z.number(),
    height: z.number(),
    scale: z.number(),
  }),
  location: z.object({
    href: z.string(),
    origin: z.string(),
    pathname: z.string(),
    hostname: z.string(),
  }),
});

export const connectivityPayloadSchema = z.object({
  online: z.boolean(),
  timestamp: z.number(),
});

export const checkSuitabilityPayloadSchema = z
  .object({
    includeDocumentPip: z.boolean().optional(),
    requestId: z.string().optional(),
  })
  .optional();

export const browserSuitabilityTierSchema = z.enum(BROWSER_SUITABILITY_TIERS);

export const browserSuitabilityResultSchema = z.object({
  compatible: z.boolean(),
  tier: browserSuitabilityTierSchema,
  missingRequired: z.array(z.string()),
  degradedFeatures: z.array(z.string()),
  chromeMajor: z.number(),
  online: z.boolean(),
  ramGb: z.number(),
  cpuCores: z.number(),
  freeStorageMb: z.number(),
  hasWebGpu: z.boolean(),
  hasWasmSimd: z.boolean(),
  hasAudioWorklet: z.boolean(),
  hasMediaDevices: z.boolean(),
  hasSpeechRecognition: z.boolean(),
  hasDocumentPip: z.boolean(),
  hasIndexedDb: z.boolean(),
  hasCacheApi: z.boolean(),
  promptApiStatus: z.enum(['readily', 'after-download', 'no']),
  requestId: z.string().optional(),
  timestamp: z.number(),
});

export const bodySchema = z.object({
  context: browserContextSchema.optional(),
  lastSuitability: browserSuitabilityResultSchema.optional(),
});

export type Body = z.infer<typeof bodySchema>;
export type UserAgentInfo = z.infer<typeof userAgentInfoSchema>;
export type BrowserContext = z.infer<typeof browserContextSchema>;
export type CheckSuitabilityPayload = z.infer<typeof checkSuitabilityPayloadSchema>;
export type BrowserSuitabilityTier = z.infer<typeof browserSuitabilityTierSchema>;
export type BrowserSuitabilityResult = z.infer<typeof browserSuitabilityResultSchema>;
