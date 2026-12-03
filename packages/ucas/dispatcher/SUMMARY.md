# Dispatcher UCA (`@nhiko/uca-dispatcher`)

- **Kind**: UCA (`Uca<DispatcherBody>`)
- **ID**: `offscreen-dispatcher`
- **Package**: `@nhiko/uca-dispatcher`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/helpers.mts`, `src/engine/offscreen.mts`
- **Scopes**: Offscreen (`./engine/offscreen`, `./constants`, `./types`, `./schema`)
- **Catalogs**:
  - `Communication` (`@nhiko/capability-communication/engine/offscreen`)
- **AIM**: Deterministic **0-LLM** WebMCP tool executor innervated by `OffscreenBrainUca` governing **UserData** (`user-data.call`), **InteractionPage** (`interaction.page.call`), and **SidePanel** (`side-panel.call`). Accepts explicit `{ tool, args }` commands via `dispatcher.execute`, validates tool authorization and grounds `save_requirements` via `sanitizeGroundedSaveRequirementsArgs` against `userMessage`, publishes the corresponding `user-data.call`, `interaction.page.call`, or `side-panel.call` over Chrome Session Storage, tracks FIFO queueing and `cancelledCallIds`, preserves persistence writes (`save_*`) on vocal barge-in (`preservePersistence: true`), and returns compact summarized `dispatcher.completed` (`InteractionPage`/`SidePanel`), `dispatcher.user-data.completed` (`UserData`), or `dispatcher.failed` envelopes back to `OffscreenBrainUca`.

## Signal Contract (`SignalType`)
### Inputs:
- `dispatcher.execute`: `{ requestId?, language?, purpose?, tool, args, userMessage? }`
- `dispatcher.cancel`: `{ reason?, preservePersistence? }`
- `communication.changed` (`user-data.result`, `user-data.error`, `interaction.page.result`, `interaction.page.error`, `side-panel.result`, `side-panel.error`)

### Outputs:
- `dispatcher.completed`: `{ callId, requestId?, purpose, tool, targetEvent, args, result, summary, timestamp }`
- `dispatcher.user-data.completed`: `{ callId, requestId?, purpose, tool, targetEvent, args, result, summary, timestamp }`
- `dispatcher.failed`: `{ callId?, requestId?, purpose?, tool?, operation, message, timestamp }`
- `communication.set` (`user-data.call`, `interaction.page.call`, `side-panel.call`)

## Invariants
- Zero LLM dependencies, `syncCatalog`-safe empty `disposition.aim.body: {}`, zero class fields (`UCA_NO_INSTANCE_FIELDS`), zero `async`/`await`, `Single Return`, `1 Handler = 1 Pulso`, `constants.mts` 100% free of functions (`CONSTANTS_NO_LOGIC`), and `types.mts` derived strictly via `z.infer` (`CODE_IN_ENGLISH`).
