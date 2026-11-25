# StreamTransformer (`@nhiko/capability-stream-transformer`)

- **Kind**: Capability (`Capability<StreamTransformerBody>`)
- **ID**: `stream-transformer` (Engine) / `offscreen-stream-transformer` (Offscreen)
- **Package**: `@nhiko/capability-stream-transformer`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/json-demux.mts`, `src/engine/index.mts`, `src/engine/offscreen.mts`
- **Scopes**: Engine / Offscreen (`./engine`, `./engine/offscreen`, `./constants`, `./types`, `./schema`)
- **AIM**: Demultiplex incremental JSON streams (`{ speech, navigationAim? }` and legacy `{ speech, stateUpdate: { navigationAim? } }`) in real time into live `speechStream` / `chatStream` Web Streams (with `MAX_SPEECH_FIELD_CHARS = 1200` and inline repetition-loop abort) and flat single-state turn intents (`{ speech?, navigationAim?, stateUpdate: { navigationAim? } }`), normalizing null-like `navigationAim` strings (`"none"`, `"null"`, `"ninguno"`, `"nada"`, `"n/a"`) to `null`.

## Signal Contract (`SignalType`)
### Inputs:
- `stream-transformer.transform`: `{ stream, streamId?, expectIntent? }`

### Outputs:
- `stream-transformer.transformed`: `{ stream, speechStream, chatStream, streamId }`
- `stream-transformer.intent`: `{ speech?, navigationAim?: string | null, stateUpdate: { navigationAim?: string | null } }`
- `stream-transformer.error`: `{ operation, message, code?, streamId? }`
