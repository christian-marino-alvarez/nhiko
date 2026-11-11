import { z } from 'zod';

export const openTabSchema = z.object({
  url: z.string().optional(),
  active: z.boolean().optional().default(true),
});

export const navigateTabSchema = z.object({
  url: z.string().min(1),
  tabId: z.number().optional(),
});

export const getCurrentTabSchema = z.object({
  tabId: z.number().optional(),
});

export const goBackTabSchema = z.object({
  tabId: z.number().optional(),
});

export const goForwardTabSchema = z.object({
  tabId: z.number().optional(),
});

export const reloadTabSchema = z.object({
  tabId: z.number().optional(),
  bypassCache: z.boolean().optional().default(false),
});

export const closeTabSchema = z.object({
  tabId: z.number().optional(),
});

export const captureTabSchema = z.object({
  format: z.enum(['jpeg', 'png']).optional().default('jpeg'),
  quality: z.number().min(1).max(100).optional().default(80),
  tabId: z.number().optional(),
});

export const extractDomSchema = z.object({
  tabId: z.number().optional(),
  maxLength: z.number().optional().default(8000),
});

export const scrollTabSchema = z.object({
  direction: z.enum(['up', 'down']).optional().default('down'),
  amount: z.number().optional().default(500),
  tabId: z.number().optional(),
});

export const focusTabSchema = z.object({
  tabId: z.number().optional(),
  windowId: z.number().optional(),
  query: z.string().optional(),
  url: z.string().optional(),
});

export const openWindowSchema = z.object({
  url: z.string().optional(),
  focused: z.boolean().optional().default(true),
  type: z.enum(['normal', 'popup', 'panel']).optional().default('normal'),
  width: z.number().optional(),
  height: z.number().optional(),
  top: z.number().optional(),
  left: z.number().optional(),
});

export const windowInfoSchema = z.object({
  windowId: z.number(),
  tabId: z.number().optional(),
  url: z.string().optional(),
  focused: z.boolean().optional(),
  type: z.string().optional(),
});

export const tabFocusedSchema = z.object({
  tabId: z.number().optional(),
  windowId: z.number().optional(),
  focused: z.boolean(),
});

export const tabInfoSchema = z.object({
  tabId: z.number(),
  url: z.string(),
  title: z.string().optional(),
  status: z.enum(['loading', 'complete']).optional(),
  active: z.boolean().optional(),
  windowId: z.number().optional(),
});

export const tabCapturedSchema = z.object({
  tabId: z.number().optional(),
  dataUrl: z.string(),
  format: z.string(),
});

export const domLinkSchema = z.object({
  text: z.string(),
  href: z.string(),
});

export const tabDomExtractedSchema = z.object({
  tabId: z.number(),
  url: z.string(),
  title: z.string(),
  text: z.string(),
  links: z.array(domLinkSchema),
  headings: z.array(z.string()),
});

export const tabClosedSchema = z.object({
  tabId: z.number(),
});

export const errorSchema = z.object({
  operation: z.string(),
  message: z.string(),
});

export const queryTabSchema = z
  .object({
    currentWindow: z.boolean().optional(),
    active: z.boolean().optional(),
  })
  .optional();

export const tabsQueriedSchema = z.array(tabInfoSchema);

export const queryWindowsSchema = z
  .object({
    populate: z.boolean().optional().default(true),
  })
  .optional();

export const browserWindowDetailSchema = z.object({
  windowId: z.number(),
  focused: z.boolean(),
  state: z.string().optional(),
  type: z.string().optional(),
  tabs: z.array(tabInfoSchema).default([]),
});

export const windowsQueriedSchema = z.array(browserWindowDetailSchema);

export type BrowserWindowDetail = z.infer<typeof browserWindowDetailSchema>;

