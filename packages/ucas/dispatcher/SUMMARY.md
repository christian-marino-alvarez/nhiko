# Dispatcher UCA (`@nhiko/uca-dispatcher`)

- **Kind**: UCA (`Uca<DispatcherBody>`)
- **ID**: `offscreen-dispatcher`
- **Package**: `@nhiko/uca-dispatcher`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/engine/offscreen.mts`
- **Scopes**: Offscreen (`./engine/offscreen`, `./constants`, `./types`, `./schema`)
- **Catalogs**:
  - `Communication` (`@nhiko/capability-communication/engine/offscreen`)
  - `OffscreenLlmUca` (`@nhiko/uca-llm/engine/offscreen`)
- **AIM**: Closed-loop WebMCP tool executor UCA innervated by `@nhiko/uca-assistant`. Receives `{ purpose, context: { context, state, tools } }`, constructs valid WebMCP tool calls `{ tool, args }` via `OffscreenLlmUca` (`intent: 'tooling'`), publishes `*.call` commands (`user-data.call`, `navigation.call`, `page-interaction.call`) via `Communication`, inspects newly loaded pages on `navigation.changed`, and returns structured execution outcomes (`dispatcher.completed`, `dispatcher.failed`, `dispatcher.page-changed`) back to `Assistant`.

## Signal Contract (`SignalType`)
### Inputs:
- `dispatcher.dispatch`: `{ requestId?, language?, purpose, context: { context, state, tools } }`
- `dispatcher.cancel`: `{ reason? }`
- `llm.session-created`, `llm.response`, `llm.error`, `communication.changed` (`user-data.*`, `navigation.*`, `page-interaction.*`, `dom.changed`)

### Outputs:
- `dispatcher.completed`: `{ callId, requestId?, purpose, tool, targetEvent, args, state, result, summary, timestamp }`
- `dispatcher.failed`: `{ callId?, requestId?, purpose?, tool?, state?, operation, message, timestamp }`
- `dispatcher.page-changed`: `{ title, eventType?, catalog?, summary, timestamp }`
- `llm.infer`, `communication.set`

## Invariants
- Zero class fields (`UCA_NO_INSTANCE_FIELDS`), `1 Handler = 1 Pulso`, `Single Return`, zero `async`/`await` inside UCA, `constants.mts` 100% free of functions (`CONSTANTS_NO_LOGIC`), and `types.mts` derived strictly via `z.infer` (`CODE_IN_ENGLISH`).
