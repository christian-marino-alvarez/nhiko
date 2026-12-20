import { z } from 'zod';
import {
  sessionActiveContextSchema,
  sessionMemoryRotationReadyResultSchema,
  sessionTurnSchema,
} from '@nhiko/capability-session-memory/schema';
import { brainActionProgressResultSchema } from '@nhiko/uca-brain/schema';
import { LlmIntent, LlmRoutingPolicy } from '@nhiko/uca-llm/constants';

export const thalamusStatusSchema = z.enum([
  'downloading',
  'downloaded',
  'preparing',
  'ready',
  'speaking',
  'thinking',
  'waiting',
  'listening',
]);

export const thalamusInitialPromptMessageSchema = z.object({
  role: z.enum(['system', 'user', 'assistant']),
  content: z.string(),
});

export const thalamusSetupResponseSchema = z.object({
  speech: z
    .string()
    .describe(
      'Clear, polite, natural spoken reply in active language using strict first-person singular without markdown, symbols, or trailing verbal fillers.',
    ),
});

export const thalamusTaskAimSchema = z.object({
  description: z.string().min(1),
  context: z.string().optional(),
  limits: z
    .object({
      maxAttempts: z.number().int().min(1).max(12).optional(),
      ttlMs: z.number().int().min(5000).max(120000).optional(),
    })
    .optional(),
  updatedAt: z.number(),
});

export const thalamusAimUpdatedResultSchema = z.object({
  aim: thalamusTaskAimSchema.nullable(),
  timestamp: z.number(),
});

export const thalamusTurnResponseSchema = z.object({
  brainAim: z
    .string()
    .nullable()
    .describe(
      'Self-contained task objective in active session language whenever ANY browser, search, page inspection, Workspace/app opening, or criteria/profile persistence action is needed (including confirming or accepting an offer to resume a search or return to a tab); set null ONLY when pure chitchat, advice, or questions require zero action.',
    ),
  speech: z
    .string()
    .describe(
      'Clear, polite, natural 1 to 2 sentence spoken reply in active language using strict first-person singular without markdown, symbols, or trailing verbal fillers; MUST strictly match brainAim and never claim or promise executing any unrequested action when brainAim is null.',
    ),
  pipMode: z
    .enum(['compact', 'expand'])
    .optional()
    .describe(
      'Set "compact" or "expand" ONLY when user explicitly asks to make the floating assistant window/player/PiP smaller or larger; omit otherwise.',
    ),
});

export const conversationSessionSchema = z.object({
  id: z.string(),
  goal: z.string().optional(),
  status: z.literal('active'),
  summary: z.string().optional(),
  activeContext: sessionActiveContextSchema.optional(),
  dialogs: z.array(sessionTurnSchema),
  timestamp: z.number(),
});

export const pendingBrainReactionItemSchema = z.object({
  kind: z.enum(['tool_result', 'reasoning_analysis', 'visual_event']),
  source: z.enum(['visual_event', 'error', 'action_pending']).optional(),
  content: z.string(),
  pageTitle: z.string().optional(),
  timestamp: z.number(),
});

export const thalamusConfigurePayloadSchema = z.object({
  language: z.string().optional(),
  systemInstruction: z.string().optional(),
  policy: z.nativeEnum(LlmRoutingPolicy).optional(),
  intent: z.nativeEnum(LlmIntent).optional(),
  isExploring: z.boolean().optional(),
  requirements: z.record(z.string(), z.unknown()).optional(),
});

export const thalamusCheckSuitabilityPayloadSchema = z.object({
  language: z.string().optional(),
});

export const thalamusDownloadPayloadSchema = z.object({
  language: z.string().optional(),
});

export const thalamusPreparePayloadSchema = z.object({
  language: z.string().optional(),
  systemInstruction: z.string().optional(),
  isExploring: z.boolean().optional(),
  initialPrompts: z.array(thalamusInitialPromptMessageSchema).optional(),
});

export const thalamusThinkPayloadSchema = z.object({
  prompt: z.string(),
  priorSpoken: z.string().optional(),
  emitFields: z.boolean().optional(),
});

export const thalamusAppendPayloadSchema = z.object({
  content: z.string(),
  role: z.enum(['user', 'assistant']).optional(),
});

export const thalamusUserStreamPayloadSchema = z.object({
  stream: z.unknown(),
  lang: z.string().optional(),
});

export const thalamusUserSpeechEventSchema = z.object({
  timestamp: z.number().optional(),
});

export const thalamusSpeechEventPayloadSchema = z.object({
  text: z.string().optional(),
  reason: z.string().optional(),
  error: z.string().optional(),
  timestamp: z.number().optional(),
});

export const thalamusRequirementsSyncedPayloadSchema = z.object({
  requirements: z.record(z.string(), z.unknown()).nullable().optional(),
  userName: z.string().optional(),
});

export const thalamusPersonalityProfileSchema = z.object({
  overridePersonality: z.string().nullable().optional(),
  overrideTone: z.string().nullable().optional(),
  overrideBehavior: z.string().nullable().optional(),
  activeDirectives: z.array(z.string()).optional(),
  source: z.enum(['nano', 'deterministic']).optional(),
  updatedAt: z.number().optional(),
});

export const thalamusPersonalitySyncedPayloadSchema = z.object({
  profile: thalamusPersonalityProfileSchema.optional(),
  episodicMemory: z.string().optional(),
  learnedMemory: z.string().optional(),
  timestamp: z.number().optional(),
});

export const thalamusLifecyclePayloadSchema = z.object({
  muted: z.boolean().optional(),
  language: z.string().optional(),
  timestamp: z.number().optional(),
});

export const thalamusCancelPayloadSchema = z.object({
  reason: z.string().optional(),
  clearBrainQueue: z.boolean().optional(),
  includeBargeInDirective: z.boolean().optional(),
});

export const thalamusStatusChangedResultSchema = z.object({
  status: thalamusStatusSchema,
  timestamp: z.number(),
});

export const thalamusSpeechStreamResultSchema = z.object({
  stream: z.unknown(),
  timestamp: z.number(),
});

export const thalamusSpeakResultSchema = z.object({
  text: z.string(),
  reason: z.string().optional(),
  timestamp: z.number(),
});

export const thalamusErrorResultSchema = z.object({
  operation: z.string(),
  message: z.string(),
  timestamp: z.number(),
});

export const thalamusPipModeResultSchema = z.object({
  mode: z.enum(['compact', 'expand']),
  reason: z.enum(['voice', 'navigation']).optional(),
  timestamp: z.number(),
});

export const thalamusSignalCommandSchema = z.object({
  signal: z.string().min(1),
  payload: z.record(z.string(), z.unknown()),
});

export const thalamusCreateSessionCommandSchema = z.object({
  policy: z.nativeEnum(LlmRoutingPolicy).optional(),
  recreateMode: z.enum(['reset', 'clone']).optional(),
  seedPrompts: z.array(thalamusInitialPromptMessageSchema).optional(),
  timestamp: z.number(),
});

export const thalamusActionProgressPayloadSchema = brainActionProgressResultSchema;

export const thalamusConfirmationRequiredSchema = z.object({
  taskId: z.string().min(1),
  confirmationId: z.string().min(1),
  title: z.string().min(1),
  summary: z.string(),
  summaries: z.array(z.string()).optional(),
  category: z
    .enum(['site_access', 'page_interaction', 'filters', 'form_fill', 'form_submit'])
    .optional(),
  origin: z.string().optional(),
  rememberable: z.boolean().optional(),
  voiceCommand: z.string().min(1),
  rememberVoiceCommand: z.string().optional(),
  expiresAt: z.number(),
  timestamp: z.number(),
});

export const thalamusConfirmationResolvedSchema = z.object({
  taskId: z.string().min(1),
  confirmationId: z.string().min(1),
  status: z.enum(['approved', 'rejected', 'expired', 'cancelled']),
  reason: z.string().optional(),
  timestamp: z.number(),
});

export const thalamusConfirmationDecisionSchema = z.object({
  taskId: z.string().min(1),
  confirmationId: z.string().min(1),
  approved: z.boolean(),
  source: z.enum(['voice', 'pip']),
  rememberForSite: z.boolean().optional(),
  timestamp: z.number(),
});

export const thalamusBodySchema = z.object({
  status: thalamusStatusSchema.optional(),
  listenLanguage: z.string().optional(),
  systemInstruction: z.string().optional(),
  initialPrompts: z.array(thalamusInitialPromptMessageSchema).optional(),
  configuredPolicy: z.nativeEnum(LlmRoutingPolicy).optional(),
  configuredIntent: z.nativeEnum(LlmIntent).optional(),
  isExploring: z.boolean().optional(),
  isPipClosed: z.boolean().optional(),
  isMuted: z.boolean().optional(),
  isUserSpeaking: z.boolean().optional(),
  isAmbientNarrationInFlight: z.boolean().optional(),
  interrupted: z.boolean().optional(),
  hasIntroduced: z.boolean().optional(),
  hasInitializedExploreSession: z.boolean().optional(),
  hasNavigated: z.boolean().optional(),
  userName: z.string().optional(),
  personalityProfile: thalamusPersonalityProfileSchema.optional(),
  episodicMemory: z.string().optional(),
  learnedMemory: z.string().optional(),
  activePageTitle: z.string().optional(),
  activeEmitFields: z.boolean().optional(),
  activeTaskAim: thalamusTaskAimSchema.nullable().optional(),
  activePendingConfirmation: thalamusConfirmationRequiredSchema.nullable().default(null).optional(),
  needsConfirmationAnnouncement: z.boolean().default(false).optional(),
  pausedFlowGoal: z.string().nullable().optional(),
  requirements: z.record(z.string(), z.unknown()).optional(),
  navigationSession: z.unknown().optional(),
  assistantSession: conversationSessionSchema.optional(),
  conversationTurns: z.array(sessionTurnSchema).optional(),
  sessionSummary: z.string().optional(),
  pendingSummaryInject: z.boolean().optional(),
  pendingPriorSpokenText: z.string().optional(),
  thoughtPriorSpokenText: z.string().optional(),
  lastAssistantSpeech: z.string().optional(),
  lastAssistantSpeechAt: z.number().nullable().optional(),
  lastAssistantQuestion: z.string().optional(),
  lastSessionAt: z.number().nullable().optional(),
  lastActionProgressAt: z.number().nonnegative().optional(),
  lastFinalizedUserText: z.string().optional(),
  lastFinalizedUserAt: z.number().optional(),
  pendingBrainQueue: z.array(pendingBrainReactionItemSchema).optional(),
  pendingThinkAfterSession: z
    .object({
      prompt: z.string(),
      priorSpoken: z.string().optional(),
      emitFields: z.boolean().optional(),
      historyContent: z.string().optional(),
    })
    .nullable()
    .optional(),
  pendingQuotaRotation: sessionMemoryRotationReadyResultSchema.nullable().optional(),
  pendingQuotaRotationOverflow: z.boolean().optional(),
  pendingSeedPrompts: z.array(thalamusInitialPromptMessageSchema).optional(),
  pendingAppendPayload: thalamusAppendPayloadSchema.nullable().optional(),
  pendingLlmStream: z.object({ stream: z.unknown(), token: z.string() }).nullable().optional(),
  pendingSpeechStream: z.object({ stream: z.custom<unknown>(), streamId: z.string() }).nullable().optional(),
  pendingBrainTurnPayload: z.unknown().nullable().optional(),
  stagedBrainTurnPayload: z.unknown().nullable().optional(),
  sessionRequested: z.boolean().optional(),
  hearingTurnResetToken: z.number().optional(),
  brainPendingCount: z.number().optional(),
  availableResult: z.unknown().nullable().optional(),
  lastAvailableSignature: z.string().nullable().default(null).optional(),
  progressResult: z.unknown().nullable().optional(),
  lastError: z.object({ operation: z.string(), message: z.string() }).nullable().optional(),
  ready: z.boolean().optional(),
  pendingLlmControlCommand: thalamusSignalCommandSchema.nullable().optional(),
  pendingStreamGateCommand: thalamusSignalCommandSchema.nullable().optional(),
  pendingLlmSessionPayload: thalamusCreateSessionCommandSchema.nullable().optional(),
  pendingSessionMemoryCommand: thalamusSignalCommandSchema.nullable().optional(),
  pendingThinkPromptPayload: z
    .object({
      prompt: z.string(),
      priorSpoken: z.string().optional(),
      emitFields: z.boolean().optional(),
      historyContent: z.string().optional(),
      timestamp: z.number(),
    })
    .nullable()
    .optional(),
  pendingSpeakPayload: z.object({ text: z.string(), timestamp: z.number() }).nullable().optional(),
  pendingPipModePayload: thalamusPipModeResultSchema.nullable().optional(),
  pendingConfirmationDecision: thalamusConfirmationDecisionSchema.nullable().default(null).optional(),
  pendingReadyPayload: z.object({ timestamp: z.number() }).nullable().optional(),
});
