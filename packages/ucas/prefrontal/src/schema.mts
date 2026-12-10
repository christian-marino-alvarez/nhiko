import { z } from 'zod';
import {
  sessionActiveContextSchema,
  sessionMemoryRotationReadyResultSchema,
  sessionTurnSchema,
} from '@nhiko/capability-session-memory/schema';
import { brainActionProgressResultSchema } from '@nhiko/uca-brain/schema';
import { LlmIntent, LlmRoutingPolicy } from '@nhiko/uca-llm/constants';

export const prefrontalStatusSchema = z.enum([
  'downloading',
  'downloaded',
  'preparing',
  'ready',
  'speaking',
  'thinking',
  'waiting',
  'listening',
]);

export const prefrontalInitialPromptMessageSchema = z.object({
  role: z.enum(['system', 'user', 'assistant']),
  content: z.string(),
});

export const prefrontalSetupResponseSchema = z.object({
  speech: z
    .string()
    .describe('Natural, warm spoken reply in active language without markdown or symbols.'),
});

export const prefrontalTaskAimSchema = z.object({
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

export const prefrontalAimUpdatedResultSchema = z.object({
  aim: prefrontalTaskAimSchema.nullable(),
  timestamp: z.number(),
});

export const prefrontalTurnResponseSchema = z.object({
  brain: z
    .boolean()
    .describe(
      'Set true ONLY when user requests a concrete browser action, navigation, search, page inspection, or saving/updating real-estate criteria; false for pure chitchat or general advice.',
    ),
  speech: z
    .string()
    .describe('Natural, warm 1 to 2 sentence spoken reply in active language without markdown or symbols.'),
  brainAim: z
    .string()
    .nullable()
    .optional()
    .describe(
      'Self-contained task objective and relevant context for the page/tool analyzer in session language whenever starting or updating a task; omit to keep current activeTaskAim; set null when the task is resolved or dropped.',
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
  kind: z.enum(['page_loaded_summary', 'tool_result', 'reasoning_analysis', 'visual_event']),
  source: z.enum(['page_load', 'visual_event', 'error', 'action_pending']).optional(),
  content: z.string(),
  pageTitle: z.string().optional(),
  timestamp: z.number(),
});

export const prefrontalConfigurePayloadSchema = z.object({
  language: z.string().optional(),
  systemInstruction: z.string().optional(),
  policy: z.nativeEnum(LlmRoutingPolicy).optional(),
  intent: z.nativeEnum(LlmIntent).optional(),
  isExploring: z.boolean().optional(),
  requirements: z.record(z.string(), z.unknown()).optional(),
});

export const prefrontalCheckSuitabilityPayloadSchema = z.object({
  language: z.string().optional(),
});

export const prefrontalDownloadPayloadSchema = z.object({
  language: z.string().optional(),
});

export const prefrontalPreparePayloadSchema = z.object({
  language: z.string().optional(),
  systemInstruction: z.string().optional(),
  isExploring: z.boolean().optional(),
  initialPrompts: z.array(prefrontalInitialPromptMessageSchema).optional(),
});

export const prefrontalThinkPayloadSchema = z.object({
  prompt: z.string(),
  priorSpoken: z.string().optional(),
  expectIntent: z.boolean().optional(),
});

export const prefrontalAppendPayloadSchema = z.object({
  content: z.string(),
  role: z.enum(['user', 'assistant']).optional(),
});

export const prefrontalUserStreamPayloadSchema = z.object({
  stream: z.unknown(),
  lang: z.string().optional(),
});

export const prefrontalUserSpeechEventSchema = z.object({
  timestamp: z.number().optional(),
});

export const prefrontalSpeechEventPayloadSchema = z.object({
  text: z.string().optional(),
  reason: z.string().optional(),
  error: z.string().optional(),
  timestamp: z.number().optional(),
});

export const prefrontalRequirementsSyncedPayloadSchema = z.object({
  requirements: z.record(z.string(), z.unknown()).optional(),
  hasSavedUserData: z.boolean().optional(),
  userName: z.string().optional(),
});

export const prefrontalPersonalityProfileSchema = z.object({
  overridePersonality: z.string().nullable().optional(),
  overrideTone: z.string().nullable().optional(),
  overrideBehavior: z.string().nullable().optional(),
  activeDirectives: z.array(z.string()).optional(),
  source: z.enum(['nano', 'deterministic']).optional(),
  updatedAt: z.number().optional(),
});

export const prefrontalPersonalitySyncedPayloadSchema = z.object({
  profile: prefrontalPersonalityProfileSchema.optional(),
  episodicMemory: z.string().optional(),
  learnedMemory: z.string().optional(),
  timestamp: z.number().optional(),
});

export const prefrontalLifecyclePayloadSchema = z.object({
  muted: z.boolean().optional(),
  language: z.string().optional(),
  timestamp: z.number().optional(),
});

export const prefrontalCancelPayloadSchema = z.object({
  reason: z.string().optional(),
  clearBrainQueue: z.boolean().optional(),
  includeBargeInDirective: z.boolean().optional(),
});

export const prefrontalStatusChangedResultSchema = z.object({
  status: prefrontalStatusSchema,
  timestamp: z.number(),
});

export const prefrontalSpeechStreamResultSchema = z.object({
  stream: z.unknown(),
  timestamp: z.number(),
});

export const prefrontalSpeakResultSchema = z.object({
  text: z.string(),
  reason: z.string().optional(),
  timestamp: z.number(),
});

export const prefrontalErrorResultSchema = z.object({
  operation: z.string(),
  message: z.string(),
  timestamp: z.number(),
});

export const prefrontalPipModeResultSchema = z.object({
  mode: z.enum(['compact', 'expand']),
  reason: z.enum(['voice', 'navigation']).optional(),
  timestamp: z.number(),
});

export const prefrontalSignalCommandSchema = z.object({
  signal: z.string().min(1),
  payload: z.record(z.string(), z.unknown()),
});

export const prefrontalCreateSessionCommandSchema = z.object({
  policy: z.nativeEnum(LlmRoutingPolicy).optional(),
  recreateMode: z.enum(['reset', 'clone']).optional(),
  seedPrompts: z.array(prefrontalInitialPromptMessageSchema).optional(),
  timestamp: z.number(),
});

export const prefrontalActionProgressPayloadSchema = brainActionProgressResultSchema;

export const prefrontalConfirmationRequiredSchema = z.object({
  taskId: z.string().min(1),
  confirmationId: z.string().min(1),
  title: z.string().min(1),
  summary: z.string(),
  voiceCommand: z.string().min(1),
  expiresAt: z.number(),
  timestamp: z.number(),
});

export const prefrontalConfirmationResolvedSchema = z.object({
  taskId: z.string().min(1),
  confirmationId: z.string().min(1),
  status: z.enum(['approved', 'rejected', 'expired', 'cancelled']),
  reason: z.string().optional(),
  timestamp: z.number(),
});

export const prefrontalConfirmationDecisionSchema = z.object({
  taskId: z.string().min(1),
  confirmationId: z.string().min(1),
  approved: z.boolean(),
  source: z.enum(['voice', 'pip']),
  timestamp: z.number(),
});

export const prefrontalBodySchema = z.object({
  status: prefrontalStatusSchema.optional(),
  listenLanguage: z.string().optional(),
  systemInstruction: z.string().optional(),
  initialPrompts: z.array(prefrontalInitialPromptMessageSchema).optional(),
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
  hasSavedUserData: z.boolean().optional(),
  userName: z.string().optional(),
  personalityProfile: prefrontalPersonalityProfileSchema.optional(),
  episodicMemory: z.string().optional(),
  learnedMemory: z.string().optional(),
  activePageTitle: z.string().optional(),
  activeExpectIntent: z.boolean().optional(),
  activeTaskAim: prefrontalTaskAimSchema.nullable().optional(),
  activePendingConfirmation: prefrontalConfirmationRequiredSchema.nullable().default(null).optional(),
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
  thoughtPrompt: z.string().optional(),
  speechText: z.string().optional(),
  lastAssistantSpeech: z.string().optional(),
  lastAssistantQuestion: z.string().optional(),
  lastSessionAt: z.number().nullable().optional(),
  lastActionProgressAt: z.number().nonnegative().optional(),
  lastUserVoiceAt: z.number().optional(),
  lastFinalizedUserText: z.string().optional(),
  lastFinalizedUserAt: z.number().optional(),
  lastAppendedNavigationSignature: z.string().nullable().optional(),
  pendingBrainQueue: z.array(pendingBrainReactionItemSchema).optional(),
  pendingBargeInAppendContent: z.string().nullable().optional(),
  pendingThinkAfterSession: z
    .object({
      prompt: z.string(),
      priorSpoken: z.string().optional(),
      expectIntent: z.boolean().optional(),
    })
    .nullable()
    .optional(),
  pendingQuotaRotation: sessionMemoryRotationReadyResultSchema.nullable().optional(),
  pendingQuotaRotationOverflow: z.boolean().optional(),
  pendingSeedPrompts: z.array(prefrontalInitialPromptMessageSchema).optional(),
  pendingAppendPayload: prefrontalAppendPayloadSchema.nullable().optional(),
  pendingLlmStream: z.object({ stream: z.unknown(), token: z.string() }).nullable().optional(),
  pendingSpeechStream: z.object({ stream: z.unknown(), token: z.string() }).nullable().optional(),
  pendingBrainTurnPayload: z.unknown().nullable().optional(),
  stagedBrainTurnPayload: z.unknown().nullable().optional(),
  sessionRequested: z.boolean().optional(),
  sessionRecreateMode: z.enum(['reset', 'clone']).optional(),
  hearingTurnResetToken: z.number().optional(),
  brainPendingCount: z.number().optional(),
  availableResult: z.unknown().nullable().optional(),
  lastAvailableSignature: z.string().nullable().default(null).optional(),
  progressResult: z.unknown().nullable().optional(),
  lastError: z.object({ operation: z.string(), message: z.string() }).nullable().optional(),
  ready: z.boolean().optional(),
  pendingLlmControlCommand: prefrontalSignalCommandSchema.nullable().optional(),
  pendingLlmSessionPayload: prefrontalCreateSessionCommandSchema.nullable().optional(),
  pendingSessionMemoryCommand: prefrontalSignalCommandSchema.nullable().optional(),
  pendingThinkPromptPayload: z
    .object({
      prompt: z.string(),
      priorSpoken: z.string().optional(),
      expectIntent: z.boolean().optional(),
      timestamp: z.number(),
    })
    .nullable()
    .optional(),
  pendingSpeakPayload: z.object({ text: z.string(), timestamp: z.number() }).nullable().optional(),
  pendingPipModePayload: prefrontalPipModeResultSchema.nullable().optional(),
  pendingConfirmationDecision: prefrontalConfirmationDecisionSchema.nullable().default(null).optional(),
  pendingReadyPayload: z.object({ timestamp: z.number() }).nullable().optional(),
});
