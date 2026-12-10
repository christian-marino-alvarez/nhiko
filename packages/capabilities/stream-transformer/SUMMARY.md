# StreamTransformer (`@nhiko/capability-stream-transformer`)

- **Kind**: Capability (`Capability<StreamTransformerBody>`)
- **ID**: `stream-transformer` (Engine) / `offscreen-stream-transformer` (Offscreen)
- **Package**: `@nhiko/capability-stream-transformer`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/json-demux.mts`, `src/engine/index.mts`, `src/engine/offscreen.mts`
- **Scopes**: Engine / Offscreen (`./engine`, `./engine/offscreen`, `./constants`, `./types`, `./schema`)
- **AIM**: Demultiplex incremental JSON streams (`{ brain?, navigation?, reasoning?, pipMode?, speech, brainAim?, navigationAim?, dispatcherAim? }` and legacy `{ speech, stateUpdate }`) in real time into live `speechStream` / `chatStream` Web Streams (with `MAX_SPEECH_FIELD_CHARS = 1200`, inline repetition-loop abort, schema-neutral leaked JSON key guard, and control-character sanitization preserving CJK/Japanese scripts) and flat single-state turn intents (`{ speech?, brain?: boolean, navigation?: boolean, reasoning?: boolean, pipMode?, brainAim?, navigationAim?, dispatcherAim?, stateUpdate }`), normalizing JSON/structural null-like aim strings (`"null"`, `"none"`, `""`) to `null`.

## Signal Contract (`SignalType`)
### Inputs:
- `stream-transformer.transform`: `{ stream, streamId?, expectIntent? }`

### Outputs:
- `stream-transformer.transformed`: `{ stream, speechStream, chatStream, streamId, timestamp? }`
- `stream-transformer.intent`: `{ speech?, brain?: boolean, navigation?: boolean, reasoning?: boolean, pipMode?: 'compact' | 'expand', brainAim?: string | null, navigationAim?: string | null, dispatcherAim?: string | null, stateUpdate: { brain?, navigation?, reasoning?, pipMode?, brainAim?, navigationAim?, dispatcherAim? }, timestamp? }`
- `stream-transformer.error`: `{ operation, message, code?, streamId? }`

## Invariants
- Semantic `@onDispositionPresent` output slots (`pendingTransformedResult`, `pendingIntentResult`, nullable with `null` defaults in `DEFAULT_STREAM_TRANSFORMER_BODY`), zero synthetic `*EventId` counters, `timestamp: Date.now()` on emitted payloads, and atomic `buildClearedOutputSlotsPatch()` cleanup on every `this.updateDisposition(...)`.
