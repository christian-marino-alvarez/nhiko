# UserData UCA (`@nhiko/uca-user-data`)

- **Kind**: UCA (`Uca<UserDataBody>`, Deterministic 0-LLM Executor / UCA-como-Capability)
- **ID**: `engine-user-data`
- **Package**: `@nhiko/uca-user-data`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/engine/index.mts`
- **Scopes**: Engine (`./engine`, `./constants`, `./schema`, `./types`)
- **Catalogs**: `Communication` (`@nhiko/capability-communication/engine`), `EngineStorage` (`@nhiko/capability-storage/engine`)
- **AIM**: Deterministic CRUD persistence of user data collections over `Storage` (`nhiko:user-data:<collection>`), zero LLM, zero NLP grounding, and zero cross-domain side effects.

## Self-Description Contract (`uca-core` Native)
- **Intra-domain**: `DispositionSignal.GET` -> `DispositionSignal.PROVIDE` exposes `purpose` (`aim.description`) and each `inputs[]` port (`signal`, `description`, `schema` Zod).
- **Cross-domain (`user-data.tools`)**: On `onReady()`, `EngineUserDataUca` projects the 4 Zod input schemas directly from `disposition.inputs` via `z.toJSONSchema(...)` into `{ id, aim, domain, executor, resource, tools[] }` (including declarative `persistOnCancel`, `dedupeInPlan`, and `requiresConfirmation` flags) and publishes over `Communication` without duplicating tool schemas in `constants.mts`.

## Signal Contract (`SignalType`)
- **Inputs** (1 handler = 1 pulse / update):
  - `user-data.get` (`get_user_data`): `{ collection, id? }` (resolves singleton `id = undefined` consistently for `requirements` and `profile`)
  - `user-data.query` (`query_user_data`): `{ collection, filters?, limit? }`
  - `user-data.save` (`save_user_data`): `{ collection, id?, dataJson?, data?, merge? }` (merges `JSON.parse(dataJson)` + `data`; documents singleton `requirements` and `profile` with canonical English key `name`; forces flat singleton `id = undefined` for `requirements` and `profile`, deterministically promoting English alias keys in `USER_DATA_PROFILE_NAME_ALIAS_KEYS` and unwrapping legacy nested records so `user-data.snapshot` hydrates and updates both cleanly)
  - `user-data.delete` (`delete_user_data`): `{ collection, id? }` (resolves singleton `id = undefined` consistently for `requirements` and `profile`)
  - `storage.got`, `storage.set-completed`, `storage.changed` (external `nhiko:user-data:*` writes when `!pendingStorageWrite` and not a self-write echo), `storage.error`, `communication.changed` (`user-data.call`)
- **Outputs**:
  - `user-data.result`, `user-data.snapshot` (published for `requirements` and `profile` singleton hydration/updates), `user-data.event` (`{ eventId, collection, action: 'saved' | 'deleted' | 'changed', origin: 'assisted' | 'user', summary, timestamp }` emitted uniformly across ALL collections on assisted writes and external user storage mutations), `user-data.error`
  - `storage.get`, `storage.set`, `communication.set` (`user-data.tools`, `user-data.result`, `user-data.snapshot`, `user-data.event`, `user-data.error`)

## Invariants
- **Deterministic singleton `profile.name` normalization**: `normalizeProfileRecord` / `resolveProfileName` / `extractProfileNameFromRecord` deterministically normalize `profile` records both on boot hydration (`buildSnapshot`) and on `save_user_data` (`buildWritePlan`), prioritizing top-level canonical `name` and English alias keys (`USER_DATA_PROFILE_NAME_ALIAS_KEYS`: `name`, `userName`, `fullName`, `firstName`, `displayName`) and falling back to nested legacy plain-record values (e.g., pre-singleton `{ user_profile: { name } }`) so flat `profile.name` is always surfaced and preserved on `merge: true`.
- **0-LLM security guards & self-write echo suppression**: closed collection allowlist (`USER_DATA_ALLOWED_COLLECTIONS`: `requirements`, `properties`, `appointments`, `developments`, `profile`, `favorite-pages`) enforced by Zod; `delete_user_data` requires internal `confirmed: true` (stripped from LLM-facing `user-data.tools`). `buildStorageWriteCompletedPatch` records `lastSelfWrite` (`{ collection, timestamp }`) so `handleStorageChanged` suppresses Chrome's next-tick `chrome.storage.onChanged` echo within `USER_DATA_SELF_WRITE_ECHO_TTL_MS` (`1500 ms`), preventing duplicate `'user'` events after assisted writes.
- Pure CRUD FIFO queue over `Storage` (`pendingOperations`), bounded `recentCallIds` (16) deduplication on `user-data.call`, `disposition.aim.body: {} as UserDataBody`, zero class fields (`UCA_NO_INSTANCE_FIELDS`), zero `async`/`await`/`timers` (`UCA_NO_ASYNC_OR_TIMER`), `Single Return`, `MAX_BRANCH_DEPTH <= 1`, `1 Handler = 1 Pulso` (`NO_MIX_UPDATE_AND_PULSE`), and 100% static `constants.mts` (`CONSTANTS_NO_LOGIC`), `schema.mts` (`SCHEMA_NO_LOGIC`), and `types.mts` (`TYPES_NO_LOGIC`).
