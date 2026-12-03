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
