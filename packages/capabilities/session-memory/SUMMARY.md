# SessionMemory Capability (`@nhiko/capability-session-memory`)

- **Kind**: Capability (`Capability<SessionMemoryBody>`)
- **ID**: `session-memory`
- **Package**: `@nhiko/capability-session-memory`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/helpers.mts`, `src/engine/offscreen.mts`, `src/engine/index.mts`
- **Scopes**: Engine / Offscreen (`./engine`, `./engine/offscreen`, `./constants`, `./schema`, `./types`)
- **AIM**: Persist single-state conversational session memory (`nhiko.assistant.session.memory`, canonical status `'active'` with structured `activeContext: { pageTitle?, pageFacts?, openQuestion? }`, seamlessly migrating legacy persisted `'speech' | 'onboarding' | 'navigate' | 'interaction' | 'analyze' | 'results'` sessions via `normalizeLegacySessionMemoryPayload`) and orchestrate automatic context-quota summarization (`>= 75%` or `overflow`) over older turns (`turns.slice(0, -DEFAULT_EXPLORE_RETAINED_TURNS)`) via Chrome Built-in AI `Summarizer` with non-duplicating deterministic extractive fallback, injecting compact `[ACTIVE_SESSION_STATE]` (`goal`, `requirements`, `activePageTitle`, `latestPageFacts`, `openQuestion`) and continuity-specific `QUOTA_ROTATION_SEED_ACK` into rotation `seedPrompts`.

## Signal Contract (`SignalType`)
### Inputs:
- `session-memory.hydrate`, `session-memory.persist`, `session-memory.rotate-quota`, `session-memory.confirm-rotated`, `session-memory.reset-rotation`

### Outputs:
- `session-memory.hydrated`, `session-memory.persisted`, `session-memory.rotation-ready`, `session-memory.error`

## Invariants
- `session-memory.hydrate` ALWAYS emits `session-memory.hydrated` (returning `{ id: '', goal: '', status: 'active', dialogs: [], initialPrompts: [], timestamp }` when local storage is empty or unparseable) so fresh install, update, and reload follow the exact same signal flow; retained `initialPrompts` and rotation turn retention both use `DEFAULT_EXPLORE_RETAINED_TURNS`.
- Uses `@onDispositionPresent` on nullable `pendingHydratedResult`, `pendingPersistedResult`, `pendingRotationResult`, and `pendingError` (zero synthetic `*EventId` counters) with atomic `null` clearing of sibling `pending*` slots via `buildClearedOutputSlotsPatch()` and English structural keys (`Previous summary:`, `User:`, `Assistant:`) in `buildQuotaSummarizeTranscript`.
- Debounces `session-memory.persist` writes by `DEFAULT_PERSIST_DEBOUNCE_MS` (`900 ms`) using module-level `WeakMap` runtime state (`persistTimer`, `pendingPersist`, `persistInFlight`, zero class instance fields), coalescing rapid writes to the same key, immediately cancelling any pending timer and flushing pending/in-flight writes before `session-memory.hydrate` reads storage (read-after-write safety), and flushing pending writes synchronously into storage on `denervate()` so the latest turn is never lost on Offscreen teardown.
