import type { Signal } from '@christian-marino-alvarez/uca-core';
import { OffscreenStreamPipeline } from '@nhiko/capability-stream-pipeline/engine/offscreen';
import type { EmbeddingsEmbeddedResult } from '@nhiko/capability-embeddings/types';
import type {
  MemoryFeedbackItem,
  MemoryRecalledResult,
  ScoredMemoryHit,
} from '@nhiko/capability-embedding-search/types';
import { LlmIntent } from '@nhiko/uca-llm/constants';
import {
  HIPPOCAMPUS_DEFAULT_PERSONALITY_QUERY,
  HIPPOCAMPUS_MAX_DIRECTIVES,
  HIPPOCAMPUS_MAX_NANO_INPUT_CHARS,
  HIPPOCAMPUS_RECALL_MAX_TOKENS,
  HIPPOCAMPUS_SYNTHESIZER_JSON_SCHEMA,
  HIPPOCAMPUS_TIER1_DOMAINS,
} from './constants.mjs';
import { hippocampusSynthesizerOutputSchema } from './schema.mjs';
import type {
  HippocampusActivePipelineOp,
  HippocampusBody,
  HippocampusConsolidatePayload,
  HippocampusError,
  HippocampusQueuedOp,
  HippocampusReadyResult,
  HippocampusRecallPurpose,
  HippocampusRecalledResult,
  PersonalityProfile,
  StreamPipelineErrorEvent,
} from './types.mjs';

let hippocampusRequestSequence = 0;

export function nextHippocampusRequestId(prefix: string): string {
  return `${prefix}_${Date.now()}_${++hippocampusRequestSequence}`;
}

export function isOwnPipelineSignal(ownerId: string, signal?: Signal): boolean {
  const source = signal?.source;
  let isOwn = true;
  if (source && source.includes(`:${OffscreenStreamPipeline.__ID__}`)) {
    isOwn = source === `${ownerId}:${OffscreenStreamPipeline.__ID__}`;
  }
  return isOwn;
}

export function buildHippocampusError(
  operation: string,
  message: string,
  requestId?: string,
): HippocampusError {
  return { ...(requestId ? { requestId } : {}), operation, message, timestamp: Date.now() };
}

export function buildTier1RefreshEnqueuePayload(
  current: HippocampusBody,
): NonNullable<HippocampusBody['pendingPipelineEnqueuePayload']> {
  const requestId = nextHippocampusRequestId('hippo_tier1');
  const item: HippocampusQueuedOp = {
    kind: 'recall',
    requestId,
    purpose: 'personality',
    skipEmbed: true,
    recall: {
      requestId,
      query: HIPPOCAMPUS_DEFAULT_PERSONALITY_QUERY,
      sessionId: current.sessionId || undefined,
      maxTokens: HIPPOCAMPUS_RECALL_MAX_TOKENS,
      tier1Only: true,
    },
  };
  return { item };
}

export function collectConsolidateEmbedIndices(items: MemoryFeedbackItem[]): number[] {
  const indices: number[] = [];
  items.forEach((item, index) => {
    const needsVector =
      Boolean(item.content && item.content.trim().length > 0) &&
      (item.action === 'CREATE_MEMORY' || item.action === 'UPDATE_MEMORY' || item.action === 'MERGE');
    if (needsVector) {
      indices.push(index);
    }
  });
  return indices;
}

export function hasTier1FeedbackImpact(items: MemoryFeedbackItem[]): boolean {
  const tier1Set: readonly string[] = HIPPOCAMPUS_TIER1_DOMAINS;
  return items.some(
    (item) => (item.topic && tier1Set.includes(item.topic)) || item.action === 'FORGET' || item.action === 'WEAKEN',
  );
}

export function buildLlmAvailabilityPatch(current: HippocampusBody, isUsable: boolean): Partial<HippocampusBody> {
  let patch: Partial<HippocampusBody> = {};
  if (isUsable !== current.llmAvailable) {
    const readyPayload: HippocampusReadyResult = {
      embeddingsReady: current.embeddingsReady,
      llmAvailable: isUsable,
      embeddingsBackend: current.embeddingsBackend,
      timestamp: Date.now(),
    };
    patch = { llmAvailable: isUsable, lastReady: readyPayload };
  }
  return patch;
}

function buildRememberProcessPatch(pipelineId: string, op: HippocampusQueuedOp): Partial<HippocampusBody> {
  let patch: Partial<HippocampusBody>;
  if (op.remember) {
    const activeEmbedRequestId = nextHippocampusRequestId('hippo_embed');
    const tier1Set: readonly string[] = HIPPOCAMPUS_TIER1_DOMAINS;
    const tier1Impacted = tier1Set.includes(op.remember.topic);
    const activeOp: HippocampusActivePipelineOp = {
      pipelineId,
      kind: 'remember',
      requestId: op.requestId,
      remember: op.remember,
      activeEmbedRequestId,
      tier1Impacted,
    };
    patch = {
      activePipelineOp: activeOp,
      pendingEmbedPayload: { requestId: activeEmbedRequestId, text: op.remember.content, role: 'document' },
    };
  } else {
    patch = {
      activePipelineOp: null,
      pendingPipelineFailPayload: { id: pipelineId, stage: 'transform', reason: 'Missing remember payload' },
    };
  }
  return patch;
}

function buildRecallProcessPatch(pipelineId: string, op: HippocampusQueuedOp): Partial<HippocampusBody> {
  let patch: Partial<HippocampusBody>;
  if (!op.recall) {
    patch = {
      activePipelineOp: null,
      pendingPipelineFailPayload: { id: pipelineId, stage: 'transform', reason: 'Missing recall payload' },
    };
  } else if (op.skipEmbed) {
    const activeOp: HippocampusActivePipelineOp = {
      pipelineId,
      kind: 'recall',
      requestId: op.requestId,
      purpose: op.purpose,
      recall: op.recall,
      skipEmbed: true,
    };
    patch = {
      activePipelineOp: activeOp,
      pendingPipelineTransformedPayload: { id: pipelineId, output: { op: activeOp } },
    };
  } else {
    const activeEmbedRequestId = nextHippocampusRequestId('hippo_embed');
    const activeOp: HippocampusActivePipelineOp = {
      pipelineId,
      kind: 'recall',
      requestId: op.requestId,
      purpose: op.purpose,
      recall: op.recall,
      activeEmbedRequestId,
      skipEmbed: false,
    };
    patch = {
      activePipelineOp: activeOp,
      pendingEmbedPayload: { requestId: activeEmbedRequestId, text: op.recall.query, role: 'query' },
    };
  }
  return patch;
}

function buildConsolidateStartPatch(
  pipelineId: string,
  op: HippocampusQueuedOp,
  consolidate: HippocampusConsolidatePayload,
): Partial<HippocampusBody> {
  const indicesNeedingVectors = collectConsolidateEmbedIndices(consolidate.items);
  const tier1Impacted = hasTier1FeedbackImpact(consolidate.items);
  let patch: Partial<HippocampusBody>;
  if (indicesNeedingVectors.length === 0) {
    const activeOp: HippocampusActivePipelineOp = {
      pipelineId,
      kind: 'consolidate',
      requestId: op.requestId,
      consolidate,
      remainingIndices: [],
      tier1Impacted,
    };
    patch = {
      activePipelineOp: activeOp,
      pendingPipelineTransformedPayload: { id: pipelineId, output: { op: activeOp } },
    };
  } else {
    const firstIndex = indicesNeedingVectors[0] as number;
    const targetItem = consolidate.items[firstIndex] as MemoryFeedbackItem;
    const activeEmbedRequestId = nextHippocampusRequestId('hippo_embed');
    const activeOp: HippocampusActivePipelineOp = {
      pipelineId,
      kind: 'consolidate',
      requestId: op.requestId,
      consolidate,
      remainingIndices: indicesNeedingVectors,
      activeEmbedRequestId,
      tier1Impacted,
    };
    patch = {
      activePipelineOp: activeOp,
      pendingEmbedPayload: { requestId: activeEmbedRequestId, text: targetItem.content ?? '', role: 'document' },
    };
  }
  return patch;
}

function buildConsolidateProcessPatch(pipelineId: string, op: HippocampusQueuedOp): Partial<HippocampusBody> {
  let patch: Partial<HippocampusBody>;
  if (op.consolidate) {
    patch = buildConsolidateStartPatch(pipelineId, op, op.consolidate);
  } else {
    patch = {
      activePipelineOp: null,
      pendingPipelineFailPayload: { id: pipelineId, stage: 'transform', reason: 'Missing consolidate payload' },
    };
  }
  return patch;
}

export function buildPipelineProcessPatch(pipelineId: string, op: HippocampusQueuedOp): Partial<HippocampusBody> {
  let patch: Partial<HippocampusBody>;
  switch (op.kind) {
    case 'remember':
      patch = buildRememberProcessPatch(pipelineId, op);
      break;
    case 'recall':
      patch = buildRecallProcessPatch(pipelineId, op);
      break;
    case 'consolidate':
      patch = buildConsolidateProcessPatch(pipelineId, op);
      break;
    default:
      patch = {
        activePipelineOp: null,
        pendingPipelineFailPayload: { id: pipelineId, stage: 'transform', reason: 'Unsupported pipeline operation' },
      };
      break;
  }
  return patch;
}

function buildEmbeddedConsolidateNextPatch(
  activeOp: HippocampusActivePipelineOp,
  consolidate: HippocampusConsolidatePayload,
  currentIndex: number,
  indices: number[],
  embedded: EmbeddingsEmbeddedResult,
): Partial<HippocampusBody> {
  const updatedItems = [...consolidate.items];
  const item = updatedItems[currentIndex];
  if (item) {
    updatedItems[currentIndex] = { ...item, vector: embedded.vector, strategy: embedded.strategy };
  }
  const nextIndices = indices.slice(1);
  const updatedConsolidate: HippocampusConsolidatePayload = { ...consolidate, items: updatedItems };
  let patch: Partial<HippocampusBody>;
  if (nextIndices.length === 0) {
    const updatedOp: HippocampusActivePipelineOp = {
      ...activeOp,
      activeEmbedRequestId: undefined,
      consolidate: updatedConsolidate,
      remainingIndices: [],
    };
    patch = {
      activePipelineOp: updatedOp,
      pendingPipelineTransformedPayload: { id: activeOp.pipelineId, output: { op: updatedOp } },
    };
  } else {
    const nextIndex = nextIndices[0] as number;
    const nextItem = updatedItems[nextIndex] as MemoryFeedbackItem;
    const nextEmbedId = nextHippocampusRequestId('hippo_embed');
    const updatedOp: HippocampusActivePipelineOp = {
      ...activeOp,
      activeEmbedRequestId: nextEmbedId,
      consolidate: updatedConsolidate,
      remainingIndices: nextIndices,
    };
    patch = {
      activePipelineOp: updatedOp,
      pendingEmbedPayload: { requestId: nextEmbedId, text: nextItem.content ?? '', role: 'document' },
    };
  }
  return patch;
}

function buildEmbeddedConsolidatePatch(
  activeOp: HippocampusActivePipelineOp,
  embedded: EmbeddingsEmbeddedResult,
): Partial<HippocampusBody> {
  const consolidate = activeOp.consolidate;
  const indices = activeOp.remainingIndices ?? [];
  const currentIndex = indices[0];
  let patch: Partial<HippocampusBody>;
  if (consolidate && typeof currentIndex === 'number') {
    patch = buildEmbeddedConsolidateNextPatch(activeOp, consolidate, currentIndex, indices, embedded);
  } else {
    patch = {
      activePipelineOp: { ...activeOp, activeEmbedRequestId: undefined },
      pendingPipelineFailPayload: { id: activeOp.pipelineId, stage: 'transform', reason: 'Invalid consolidation state' },
    };
  }
  return patch;
}

export function buildEmbeddedMatchPatch(
  activeOp: HippocampusActivePipelineOp,
  embedded: EmbeddingsEmbeddedResult,
): Partial<HippocampusBody> {
  let patch: Partial<HippocampusBody>;
  switch (activeOp.kind) {
    case 'remember': {
      const updatedOp: HippocampusActivePipelineOp = {
        ...activeOp,
        activeEmbedRequestId: undefined,
        rememberVector: embedded.vector,
        rememberStrategy: embedded.strategy,
      };
      patch = {
        activePipelineOp: updatedOp,
        pendingPipelineTransformedPayload: { id: activeOp.pipelineId, output: { op: updatedOp } },
      };
      break;
    }
    case 'recall': {
      const updatedOp: HippocampusActivePipelineOp = {
        ...activeOp,
        activeEmbedRequestId: undefined,
        queryVector: embedded.vector,
        strategy: embedded.strategy,
      };
      patch = {
        activePipelineOp: updatedOp,
        pendingPipelineTransformedPayload: { id: activeOp.pipelineId, output: { op: updatedOp } },
      };
      break;
    }
    case 'consolidate':
      patch = buildEmbeddedConsolidatePatch(activeOp, embedded);
      break;
    default:
      patch = {};
      break;
  }
  return patch;
}

function buildRememberWritePatch(current: HippocampusBody, op: HippocampusActivePipelineOp): Partial<HippocampusBody> {
  const remember = op.remember;
  let patch: Partial<HippocampusBody>;
  if (remember) {
    patch = {
      pendingUpsertPayload: {
        requestId: op.requestId,
        id: remember.id,
        content: remember.content,
        topic: remember.topic,
        importance: remember.importance,
        confidence: remember.confidence,
        vector: op.rememberVector,
        strategy: op.rememberStrategy,
        tags: remember.tags,
        isNorm: remember.isNorm,
        canonicalName: remember.canonicalName,
        sessionId: remember.sessionId ?? (current.sessionId || undefined),
      },
    };
  } else {
    patch = {
      pendingPipelineFailPayload: { id: op.pipelineId, stage: 'write', reason: 'Missing remember payload' },
    };
  }
  return patch;
}

function buildConsolidateWritePatch(
  current: HippocampusBody,
  op: HippocampusActivePipelineOp,
): Partial<HippocampusBody> {
  const consolidate = op.consolidate;
  let patch: Partial<HippocampusBody>;
  if (consolidate) {
    patch = {
      pendingFeedbackPayload: {
        requestId: op.requestId,
        sessionId: consolidate.sessionId ?? (current.sessionId || undefined),
        items: consolidate.items,
      },
    };
  } else {
    patch = {
      pendingPipelineFailPayload: { id: op.pipelineId, stage: 'write', reason: 'Missing consolidate payload' },
    };
  }
  return patch;
}

function buildRecallWritePatch(current: HippocampusBody, op: HippocampusActivePipelineOp): Partial<HippocampusBody> {
  const recall = op.recall;
  let patch: Partial<HippocampusBody>;
  if (recall) {
    patch = {
      pendingRecallDispatchPayload: {
        requestId: op.requestId,
        query: recall.query,
        ...(op.queryVector ? { queryVector: op.queryVector } : {}),
        ...(op.strategy ? { strategy: op.strategy } : {}),
        sessionId: recall.sessionId ?? (current.sessionId || undefined),
        maxTokens: recall.maxTokens,
        tier1Only: recall.tier1Only,
      },
    };
  } else {
    patch = {
      pendingPipelineFailPayload: { id: op.pipelineId, stage: 'write', reason: 'Missing recall payload' },
    };
  }
  return patch;
}

export function buildPipelineWritePatch(
  current: HippocampusBody,
  op: HippocampusActivePipelineOp,
): Partial<HippocampusBody> {
  let patch: Partial<HippocampusBody>;
  switch (op.kind) {
    case 'remember':
      patch = buildRememberWritePatch(current, op);
      break;
    case 'consolidate':
      patch = buildConsolidateWritePatch(current, op);
      break;
    case 'recall':
      patch = buildRecallWritePatch(current, op);
      break;
    default:
      patch = {
        pendingPipelineFailPayload: { id: op.pipelineId, stage: 'write', reason: 'Unsupported pipeline operation' },
      };
      break;
  }
  return patch;
}

export function buildPipelineErrorPatch(
  current: HippocampusBody,
  payload: StreamPipelineErrorEvent,
): Partial<HippocampusBody> {
  const activeOp = current.activePipelineOp;
  let patch: Partial<HippocampusBody>;
  if (activeOp && payload.id === activeOp.pipelineId) {
    patch = {
      activePipelineOp: null,
      lastError: {
        requestId: activeOp.requestId,
        operation: payload.operation,
        message: payload.message,
        timestamp: payload.timestamp,
      },
    };
  } else {
    patch = {
      lastError: {
        operation: payload.operation,
        message: payload.message,
        timestamp: payload.timestamp,
      },
    };
  }
  return patch;
}

export function resolveRecallPurpose(
  result: MemoryRecalledResult,
  activeOp: HippocampusActivePipelineOp | null,
  matchesActive: boolean,
): HippocampusRecallPurpose {
  let purpose: HippocampusRecallPurpose = 'turn';
  if (matchesActive && activeOp?.purpose) {
    purpose = activeOp.purpose;
  } else if ((matchesActive && activeOp?.recall?.tier1Only) || result.requestId?.startsWith('hippo_tier1_')) {
    purpose = 'personality';
  }
  return purpose;
}

export function buildRecalledOutputPayload(
  result: MemoryRecalledResult,
  purpose: HippocampusRecallPurpose,
  activeOp: HippocampusActivePipelineOp | null,
  matchesActive: boolean,
): HippocampusRecalledResult {
  const tier2Formatted = result.tier2.map((hit) => `- [${hit.topic}] ${hit.content}`).join('\n');
  const tier3Formatted = result.tier3.map((hit) => `- [${hit.topic}] ${hit.content}`).join('\n');
  const queryVector = matchesActive ? activeOp?.queryVector : undefined;
  const strategy = matchesActive ? activeOp?.strategy : undefined;
  return {
    requestId: result.requestId,
    purpose,
    query: result.query,
    tier1: result.tier1,
    tier2: result.tier2,
    tier3: result.tier3,
    tier2Formatted,
    tier3Formatted,
    ...(queryVector ? { queryVector } : {}),
    ...(strategy ? { strategy } : {}),
    estimatedTokens: result.estimatedTokens,
    timestamp: result.timestamp,
  };
}

export function buildDeterministicProfile(tier1Hits: ScoredMemoryHit[]): PersonalityProfile {
  const identityHit = tier1Hits.find((item) => item.topic === 'identity' || item.topic === 'self');
  const prefHit = tier1Hits.find((item) => item.topic === 'preferences');
  const directives = tier1Hits
    .filter((item) => item.isNorm || item.topic === 'constraint')
    .map((item) => item.content.trim())
    .filter((text) => text.length > 0)
    .slice(0, HIPPOCAMPUS_MAX_DIRECTIVES);
  return {
    overridePersonality: identityHit ? identityHit.content : null,
    overrideTone: prefHit ? prefHit.content : null,
    overrideBehavior: directives[0] ?? null,
    activeDirectives: directives,
    source: 'deterministic',
    updatedAt: Date.now(),
  };
}

function createSynthesisTransitionPatch(
  current: HippocampusBody,
  tier1Hits: ScoredMemoryHit[],
  fingerprint: string,
): Partial<HippocampusBody> {
  let patch: Partial<HippocampusBody>;
  if (tier1Hits.length === 0) {
    const emptyProfile: PersonalityProfile = {
      overridePersonality: null,
      overrideTone: null,
      overrideBehavior: null,
      activeDirectives: [],
      source: 'deterministic',
      updatedAt: Date.now(),
    };
    patch = {
      lastTier1Hits: tier1Hits,
      lastTier1Fingerprint: fingerprint,
      lastPersonalityUpdate: {
        profile: emptyProfile,
        directivesCount: 0,
        source: 'deterministic',
        timestamp: emptyProfile.updatedAt,
      },
    };
  } else if (current.llmAvailable && !current.isSynthesizing) {
    const promptLines = tier1Hits
      .map((hit) => `- [${hit.topic}${hit.isNorm ? '|norm' : ''}] ${hit.content}`)
      .join('\n')
      .slice(0, HIPPOCAMPUS_MAX_NANO_INPUT_CHARS);
    patch = {
      lastTier1Hits: tier1Hits,
      lastTier1Fingerprint: fingerprint,
      isSynthesizing: true,
      pendingSynthInferPayload: {
        prompt: `SessionLanguage: ${current.language}\nTier1Memories:\n${promptLines}`,
        intent: LlmIntent.FAST,
        language: current.language,
        responseConstraint: HIPPOCAMPUS_SYNTHESIZER_JSON_SCHEMA,
        useFreshClone: true,
        isolatedBridge: true,
      },
    };
  } else {
    const detProfile = buildDeterministicProfile(tier1Hits);
    patch = {
      lastTier1Hits: tier1Hits,
      lastTier1Fingerprint: fingerprint,
      lastPersonalityUpdate: {
        profile: detProfile,
        directivesCount: detProfile.activeDirectives.length,
        source: 'deterministic',
        timestamp: detProfile.updatedAt,
      },
    };
  }
  return patch;
}

export function buildTier1SynthesisPatch(
  current: HippocampusBody,
  tier1Hits: ScoredMemoryHit[],
): Partial<HippocampusBody> {
  const fingerprint = tier1Hits.map((hit) => `${hit.id}:${hit.updatedAt}`).join('|');
  const patch =
    fingerprint !== current.lastTier1Fingerprint
      ? createSynthesisTransitionPatch(current, tier1Hits, fingerprint)
      : { lastTier1Hits: tier1Hits };
  return patch;
}

export function parseSynthesizedProfile(rawText: string, fallbackHits: ScoredMemoryHit[]): PersonalityProfile {
  let profile: PersonalityProfile | null = null;
  try {
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    const parsedJson: unknown = jsonMatch ? JSON.parse(jsonMatch[0]) : null;
    const validated = parsedJson ? hippocampusSynthesizerOutputSchema.safeParse(parsedJson) : null;
    if (validated?.success) {
      profile = {
        overridePersonality: validated.data.overridePersonality,
        overrideTone: validated.data.overrideTone,
        overrideBehavior: validated.data.overrideBehavior,
        activeDirectives: validated.data.activeDirectives.slice(0, HIPPOCAMPUS_MAX_DIRECTIVES),
        source: 'nano',
        updatedAt: Date.now(),
      };
    }
  } catch {
    profile = null;
  }
  return profile ?? buildDeterministicProfile(fallbackHits);
}
