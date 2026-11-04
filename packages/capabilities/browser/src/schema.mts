import { z } from 'zod';

export const viewportContextSchema = z.object({
  width: z.number(),
  height: z.number(),
});

export const screenContextSchema = z.object({
  width: z.number(),
  height: z.number(),
  availWidth: z.number(),
  availHeight: z.number(),
  colorDepth: z.number(),
  pixelRatio: z.number(),
  orientation: z.string(),
});

export const navigatorContextSchema = z.object({
  type: z.string(),
  userAgent: z.string(),
  language: z.string(),
  locale: z.string(),
  languages: z.array(z.string()).readonly(),
  writingDirection: z.enum(['ltr', 'rtl']),
  platform: z.string(),
  touch: z.boolean(),
  maxTouchPoints: z.number(),
  colorScheme: z.enum(['dark', 'light']),
  reducedMotion: z.boolean(),
  online: z.boolean(),
});

export const browserContextSchema = z.object({
  viewport: viewportContextSchema,
  screen: screenContextSchema,
  browser: navigatorContextSchema,
});

export const detectPayloadSchema = z.object({}).passthrough().optional();

export const destroyPayloadSchema = z.object({}).passthrough().optional();

export const destroyedResultSchema = z.object({
  destroyed: z.boolean(),
});

export const bodySchema = z.object({
  id: z.string().optional(),
  context: browserContextSchema.optional(),
});

export type ViewportContext = z.infer<typeof viewportContextSchema>;
export type ScreenContext = z.infer<typeof screenContextSchema>;
export type NavigatorContext = z.infer<typeof navigatorContextSchema>;
export type BrowserContext = z.infer<typeof browserContextSchema>;
export type DetectPayload = z.infer<typeof detectPayloadSchema>;
export type DestroyPayload = z.infer<typeof destroyPayloadSchema>;
export type DestroyedResult = z.infer<typeof destroyedResultSchema>;
export type Body = z.infer<typeof bodySchema>;

