# StreamTransformer (`@nhiko/capability-stream-transformer`)

- **Kind**: Capability (`Capability<StreamTransformerBody>`)
- **ID**: `stream-transformer` (Engine) / `offscreen-stream-transformer` (Offscreen)
- **Package**: `@nhiko/capability-stream-transformer`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/json-demux.mts`, `src/engine/index.mts`, `src/engine/offscreen.mts`
- **Scopes**: Engine / Offscreen (`./engine`, `./engine/offscreen`, `./constants`, `./types`, `./schema`)
- **AIM**: Demultiplex incremental JSON streams (`{ navigation?, reasoning?, speech, navigationAim?, dispatcherAim? }` and legacy `{ speech, stateUpdate }`) in real time into live `speechStream` / `chatStream` Web Streams (with `MAX_SPEECH_FIELD_CHARS = 1200`, inline repetition-loop abort, and newline-triggered `LEAKED_FIELD_PREFIXES` guard) and flat single-state turn intents (`{ speech?, navigation?: boolean, reasoning?: boolean, navigationAim?, dispatcherAim?, stateUpdate }`), normalizing null-like aim strings (`"none"`, `"null"`, `"ninguno"`, `"nada"`, `"n/a"`) to `null`.

## Signal Contract (`SignalType`)
### Inputs:
- `stream-transformer.transform`: `{ stream, streamId?, expectIntent? }`

### Outputs:
- `stream-transformer.transformed`: `{ stream, speechStream, chatStream, streamId }`
- `stream-transformer.intent`: `{ speech?, brain?: boolean, navigation?: boolean, reasoning?: boolean, navigationAim?: string | null, stateUpdate: { brain?: boolean, navigation?: boolean, reasoning?: boolean, navigationAim?: string | null } }`
- `stream-transformer.error`: `{ operation, message, code?, streamId? }`
