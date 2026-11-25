# NavigationSession UCA (`@nhiko/uca-navigation-session`)

- **Kind**: UCA (`Uca<NavigationSessionBody>`)
- **ID**: `navigation-session` (Engine) / `offscreen-navigation-session` (Offscreen)
- **Package**: `@nhiko/uca-navigation-session`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/engine/index.mts`, `src/engine/offscreen.mts`
- **Scopes**: Engine / Offscreen (`./engine`, `./engine/offscreen`, `./constants`, `./schema`, `./types`)
- **Catalogs**:
  - In Engine (`NavigationSessionUca`): `EngineStorage` (`@nhiko/capability-storage/engine`)
  - In Offscreen (`OffscreenNavigationSessionUca`): `OffscreenStorage` (`@nhiko/capability-storage/engine/offscreen`)
- **AIM**: Orchestrate persistence and hydration of the contextual `NavigationSession` (`nhiko:navigation:session`: `{ id, currentTabId, currentWindowId, history: [{ url, title, query, context }] }`, flat `key: describe value` Zod schema matching Assistant) and the Assistant non-interrupting sync flag (`nhiko:navigation:sync`: `{ pendingAssistantInference, revision, reason, updatedAt }`) purely through reactive `@nhiko/capability-storage` signals (`storage.get` / `storage.set` -> `storage.got` / `storage.set-completed` / `storage.error`) with FIFO queue serialization, zero direct `StorageFacade` / `chrome.storage` calls, zero `Promise`/`async`/`await`, and zero LLM overhead.

## Signal Contract (`SignalType`)
### Inputs:
- `navigation-session.hydrate`, `navigation-session.record-visit`, `navigation-session.update-active-ref`, `navigation-session.set-sync`, `navigation-session.get-history`, `navigation-session.clear`
- Child reactions: `storage.got`, `storage.set-completed`, `storage.error`

### Outputs:
- `navigation-session.hydrated`, `navigation-session.saved`, `navigation-session.sync-updated`, `navigation-session.history`, `navigation-session.error`
- Child commands: `storage.get`, `storage.set`

## Invariants
- Pure UCA cataloging terminal `Storage` capability (zero direct `StorageFacade` or `chrome.storage` access), zero class fields (`UCA_NO_INSTANCE_FIELDS`), zero `async`/`await`/`Promise`, `Single Return`, `1 Handler = 1 Pulso`, zero functions in `constants.mts` (`CONSTANTS_NO_LOGIC`), `types.mts` derived strictly via `z.infer`, and 100% English source code (`CODE_IN_ENGLISH`).
