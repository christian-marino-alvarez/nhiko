import { z } from 'zod';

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

export const bodySchema = z.object({
  context: browserContextSchema.optional(),
});

export type Body = z.infer<typeof bodySchema>;
export type UserAgentInfo = z.infer<typeof userAgentInfoSchema>;
export type BrowserContext = z.infer<typeof browserContextSchema>;
export type ConnectivityPayload = z.infer<typeof connectivityPayloadSchema>;
