import { z } from 'zod';

export const voiceDescriptorSchema = z.object({
  name: z.string(),
  lang: z.string(),
  default: z.boolean(),
  localService: z.boolean(),
  voiceURI: z.string(),
  score: z.number(),
  isEnhanced: z.boolean(),
});

