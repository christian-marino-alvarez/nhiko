# StreamTransformer (`@nhiko/capability-stream-transformer`)

- **Kind**: Capability (`Capability<StreamTransformerBody>`)
- **ID**: `stream-transformer` (Engine) / `offscreen-stream-transformer` (Offscreen)
- **Package**: `@nhiko/capability-stream-transformer`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/json-demux.mts`, `src/engine/index.mts`, `src/engine/offscreen.mts`
- **Scopes**: Engine / Offscreen (`./engine`, `./engine/offscreen`, `./constants`, `./types`, `./schema`)
- **AIM**: Demultiplex incremental JSON streams (`{ speech, stateUpdate }`) in real time into live `speechStream` / `chatStream` Web Streams and structured `stateUpdate` deltas (`{ gatesMet?, transition?, purpose?, output?: string | Record<string, unknown> }`).

## Signal Contract (`SignalType`)
### Inputs:
- `stream-transformer.transform`: `{ stream, streamId?, expectIntent? }`

### Outputs:
- `stream-transformer.transformed`: `{ stream, speechStream, chatStream, streamId }`
- `stream-transformer.intent`: `{ stateUpdate: { gatesMet?, transition?, purpose?, output?: string | Record<string, unknown> } }`
- `stream-transformer.error`: `{ operation, message, code?, streamId? }`
