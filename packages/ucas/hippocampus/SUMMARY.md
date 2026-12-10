# Hippocampus UCA (`@nhiko/uca-hippocampus`)

- **Kind**: UCA (`Uca<HippocampusBody>`)
- **ID**: `offscreen-hippocampus`
- **Package**: `@nhiko/uca-hippocampus`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/engine/offscreen.mts`
- **Scopes**: Offscreen (`./engine/offscreen`, `./constants`, `./schema`, `./types`)
- **Catalogs**: `OffscreenEmbeddings`, `OffscreenEmbeddingSearch`, `OffscreenLlmUca` (dedicated `local-only` / `prompt-api` synthesizer)
- **AIM**: Orchestrate 3-tier long-term cognitive memory (`tier1` identity/personality/preferences/constraints, `tier2` errors/learnings/lessons, `tier3` session/episodic context) over shared IndexedDB embeddings, and maintain an asynchronously synthesized Gemini Nano `PersonalityProfile` (`{ overridePersonality, overrideTone, overrideBehavior, activeDirectives }`) with deterministic fallback for 0ms turn injection into `Prefrontal`.

## Signal Contract (`SignalType`)
### Inputs:
- `hippocampus.hydrate`: `{ sessionId?, language?, query? }` — initializes shared embeddings worker, configures `local-only` PromptApi synthesizer, and recalls Tier-1 personality + Tier-3 episodic context immediately.
- `hippocampus.remember`: `{ requestId?, id?, content, topic, importance?, confidence?, tags?, isNorm?, canonicalName?, sessionId? }` — embeds and stores a memory record with cosine deduplication (`>= 0.88`).
- `hippocampus.consolidate`: `{ requestId?, sessionId?, items: MemoryFeedbackItem[] }` — embeds any text-bearing Cingulate actions (`CREATE_MEMORY`, `UPDATE_MEMORY`, `MERGE`) and executes atomic batch consolidation in IndexedDB.
- `hippocampus.recall`: `{ requestId?, query, sessionId?, maxTokens?, tier1Only? }` — embeds query and executes 3-tier isolated activation competition recall (`embedding-search.memory-recall`).

### Outputs:
- `hippocampus.ready`: `{ embeddingsReady, llmAvailable, embeddingsBackend, timestamp }`
- `hippocampus.recalled`: `{ requestId?, purpose? ('hydrate' | 'turn' | 'personality'), query, tier1, tier2, tier3, tier2Formatted, tier3Formatted, queryVector?, strategy?, estimatedTokens, timestamp }` — includes the computed query embedding vector/strategy and explicit `purpose` (`'hydrate'` on `hippocampus.hydrate`, `'turn'` on `hippocampus.recall`).
- `hippocampus.personality-updated`: `{ profile: PersonalityProfile, directivesCount, source: 'nano' | 'deterministic', timestamp }`
- `hippocampus.consolidated`: `{ requestId?, appliedCount, createdIds, updatedIds, forgottenIds, totalMemories, timestamp }`
- `hippocampus.error`: `{ requestId?, operation, message, timestamp }`

## Invariants
- Zero `helpers.mts`, zero `async`/`await`/timers (`UCA_NO_ASYNC_OR_TIMER`), zero `console.*` (`NO_DIRECT_CONSOLE`), zero class instance fields (`UCA_NO_INSTANCE_FIELDS`), child `body: {} as HippocampusBody` (`UCA_CHILD_NON_EMPTY_BODY`).
- Synthesizes Nhiko's personality strictly in the background via isolated local-only Gemini Nano (`LlmRoutingPolicy.LOCAL_ONLY`, `isolatedBridge: true` via atomic `llm.create-session`, `LlmIntent.FAST`, `useFreshClone: true`, marking `llmAvailable: true` on `llm.session-created` or `status === 'ready'`) ONLY when Tier-1 fingerprint changes, never adding latency on hot voice/explore turns and never touching Firebase AI cloud endpoints or `nhiko:hybrid:runtime-status`. `HIPPOCAMPUS_SYNTHESIZER_SYSTEM_PROMPT` restricts `overridePersonality`, `overrideTone`, `overrideBehavior`, and `activeDirectives` strictly to the assistant's own communication style/tone/behavioral rules (forbidding user descriptions, search criteria, or listing-search directives, returning `null` / `[]` when absent).
- Pure native decorators (`@onDispositionPresent` on semantic payloads, zero synthetic `*EventId` counters), `1 Handler = 1 Pulso`, `NO_MIX_UPDATE_AND_PULSE`, `SINGLE_RETURN`, `MAX_BRANCH_DEPTH <= 1`, `NO_NESTED_CALL_AS_ARG`, `SINGLE_CALL_SITE_AFTER_BRANCH`.
