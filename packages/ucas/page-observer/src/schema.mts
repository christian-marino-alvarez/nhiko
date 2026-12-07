import { z } from 'zod';
import {
  embeddingSearchHitSchema,
  embeddingSearchQueryPayloadSchema,
} from '@nhiko/capability-embedding-search/schema';
import {
  embeddingsEmbedPayloadSchema,
  embeddingsIndexPayloadSchema,
} from '@nhiko/capability-embeddings/schema';
import { interactionPageEventSchema } from '@nhiko/capability-interaction-page/schema';
import {
  navigationPageChangedResultSchema,
  navigationSessionDataSchema,
} from '@nhiko/uca-navigation/schema';
import { PAGE_OBSERVER_DEFAULT_LANGUAGE } from './constants.mjs';

export const pageObserverVisualElementSchema = z.object({
  label: z.string(),
  kind: z.string(),
  x: z.number().min(0).max(1000),
  y: z.number().min(0).max(1000),
});

export const pageObserverContextSchema = z.object({
  url: z.string(),
  title: z.string(),
  facts: z.string(),
  updatedAt: z.number(),
});

export const pageObserverSyncPayloadSchema = z.object({
  isSuspended: z.boolean().optional(),
  language: z.string().optional(),
  requirements: z.record(z.string(), z.unknown()).optional(),
  navigationSession: navigationSessionDataSchema.nullable().optional(),
  awaitingSearchPageLoad: z.boolean().optional(),
  observeOpenTab: z.boolean().optional(),
  timestamp: z.number().optional(),
});

export const pageObserverCancelPayloadSchema = z
  .object({
    reason: z.string().optional(),
    isSuspended: z.boolean().optional(),
  })
  .optional();

export const pageObserverPageChangedPayloadSchema = z.object({
  event: navigationPageChangedResultSchema,
  isTurnBusy: z.boolean().default(false),
});

export const pageObserverPageEventPayloadSchema = z.object({
  event: interactionPageEventSchema,
  isTurnBusy: z.boolean().default(false),
});

export const pageObserverCaptureAfterActionPayloadSchema = z.object({
  tool: z.string().min(1),
});

export const pageObserverVisualCapturedPayloadSchema = z.object({
  callId: z.string().min(1),
  imageDataUrl: z.string(),
  url: z.string().optional(),
  title: z.string().optional(),
  timestamp: z.number(),
});

export const pageObserverVisualCaptureFailedPayloadSchema = z.object({
  callId: z.string().min(1),
  message: z.string(),
});

export const pageObserverPageTextReadPayloadSchema = z.object({
  callId: z.string().min(1),
  ok: z.boolean(),
  text: z.string(),
  summary: z.string(),
});

export const pageObserverAnalysisParsedPayloadSchema = z.object({
  callId: z.string().min(1),
  facts: z.string(),
  elements: z.array(pageObserverVisualElementSchema).max(24).default([]),
  needsFullText: z.boolean().default(false),
  hasQueuedTurn: z.boolean().default(false),
  willTriggerAutoFilter: z.boolean().default(false),
});

export const pageObserverInferFailedPayloadSchema = z.object({
  callId: z.string().optional(),
});

export const pageObserverRecallPagesPayloadSchema = z.object({
  requestId: z.string().min(1),
  query: z.string(),
});

export const pageObserverObserveNeededSchema = z.object({
  tabId: z.number().int().positive().nullable().optional(),
  timestamp: z.number(),
});

export const pageObserverCaptureNeededSchema = z.object({
  callId: z.string().min(1),
  timestamp: z.number(),
});

export const pageObserverReadTextNeededSchema = z.object({
  callId: z.string().min(1),
  tabId: z.number().int().positive().nullable().optional(),
  timestamp: z.number(),
});

export const pageObserverInferNeededSchema = z.object({
  callId: z.string().min(1),
  prompt: z.string(),
  systemInstruction: z.string(),
  language: z.string(),
  imageDataUrl: z.string().optional(),
  timestamp: z.number(),
});

export const pageObserverInferCancelSchema = z.object({
  reason: z.string(),
  timestamp: z.number(),
});

export const pageObserverSettledSchema = z.object({
  callId: z.string().min(1),
  url: z.string(),
  title: z.string(),
  tool: z.string(),
  visualSource: z.enum(['page_load', 'assisted_visual', 'user_scroll']),
  facts: z.string(),
  elements: z.array(pageObserverVisualElementSchema),
  isFullTextPass: z.boolean(),
  pageContext: pageObserverContextSchema,
  timestamp: z.number(),
});

export const pageObserverIdleSchema = z.object({
  callId: z.string().optional(),
  reason: z.string(),
  timestamp: z.number(),
});

export const pageObserverPagesRecalledSchema = z.object({
  requestId: z.string().min(1),
  hits: z.array(embeddingSearchHitSchema),
  timestamp: z.number(),
});

export const pageObserverBodySchema = z.object({
  ready: z.boolean().default(false),
  isSuspended: z.boolean().default(true),
  language: z.string().default(PAGE_OBSERVER_DEFAULT_LANGUAGE),
  lastRequirements: z.record(z.string(), z.unknown()).nullable().default(null),
  navigationSession: navigationSessionDataSchema.nullable().default(null),
  lastPageContext: pageObserverContextSchema.nullable().default(null),
  awaitingSearchPageLoad: z.boolean().default(false),
  lastAutoSummarizedPageKey: z.string().nullable().default(null),
  recentAutoSummarizedPageKeys: z.array(z.string()).default([]),
  recentFullTextReadPageKeys: z.array(z.string()).default([]),
  lastVisualCaptureTimestamp: z.number().default(0),
  activeVisualCapture: z
    .object({
      callId: z.string(),
      url: z.string(),
      title: z.string(),
      tabId: z.number().nullable(),
      source: z.enum(['page_load', 'assisted_visual', 'user_scroll']),
      triggerKind: z.string().optional(),
      timestamp: z.number(),
    })
    .nullable()
    .default(null),
  pendingPageSummaryMeta: z
    .object({
      callId: z.string(),
      url: z.string(),
      title: z.string(),
      tool: z.string().optional(),
      source: z.enum(['page_load', 'assisted_visual', 'user_scroll']).optional(),
      isFullTextPass: z.boolean().optional(),
      preservedElements: z.array(pageObserverVisualElementSchema).optional(),
      timestamp: z.number(),
    })
    .nullable()
    .default(null),
  pendingPageTextRead: z
    .object({
      callId: z.string(),
      url: z.string(),
      title: z.string(),
      source: z.enum(['page_load', 'assisted_visual', 'user_scroll']),
      fallbackFacts: z.string(),
      elements: z.array(pageObserverVisualElementSchema),
      timestamp: z.number(),
    })
    .nullable()
    .default(null),
  activeRecallRequestId: z.string().nullable().default(null),
  activeRecallQuery: z.string().default(''),
  pendingEmbeddingsEmbed: embeddingsEmbedPayloadSchema.nullable().default(null),
  pendingEmbeddingsIndex: embeddingsIndexPayloadSchema.nullable().default(null),
  pendingEmbeddingSearchQuery: embeddingSearchQueryPayloadSchema.nullable().default(null),
  pendingObserveNeeded: pageObserverObserveNeededSchema.nullable().default(null),
  pendingCaptureNeeded: pageObserverCaptureNeededSchema.nullable().default(null),
  pendingReadTextNeeded: pageObserverReadTextNeededSchema.nullable().default(null),
  pendingInferNeeded: pageObserverInferNeededSchema.nullable().default(null),
  pendingInferCancel: pageObserverInferCancelSchema.nullable().default(null),
  pendingSettled: pageObserverSettledSchema.nullable().default(null),
  pendingIdle: pageObserverIdleSchema.nullable().default(null),
  pendingPagesRecalled: pageObserverPagesRecalledSchema.nullable().default(null),
});
