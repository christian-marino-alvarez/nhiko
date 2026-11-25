# StreamTransformer (`@nhiko/capability-stream-transformer`)

- **Kind**: Capability (`Capability<StreamTransformerBody>`)
- **ID**: `stream-transformer` (Engine) / `offscreen-stream-transformer` (Offscreen)
- **Package**: `@nhiko/capability-stream-transformer`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/json-demux.mts`, `src/engine/index.mts`, `src/engine/offscreen.mts`
- **Scopes**: Engine / Offscreen (`./engine`, `./engine/offscreen`, `./constants`, `./types`, `./schema`)
- **AIM**: Demultiplex incremental JSON streams (`{ speech, stateUpdate }`) in real time into live `speechStream` / `chatStream` Web Streams and structured workflow transition deltas (`{ speech?, stateUpdate: { nextState?, navigationContext? } }`) propagating the exact current-turn `speech` string alongside `stateUpdate.nextState` and the single flat navigation trigger node `stateUpdate.navigationContext` (`string | null`, normalizing null-like strings such as `"None"`/`"null"`/`"ninguno"`/`"nada"`/`"n/a"` to `null`) with zero `tools` or duplicate `output` fields.

## Signal Contract (`SignalType`)
### Inputs:
- `stream-transformer.transform`: `{ stream, streamId?, expectIntent? }`

### Outputs:
- `stream-transformer.transformed`: `{ stream, speechStream, chatStream, streamId }`
- `stream-transformer.intent`: `{ speech?, stateUpdate: { nextState?: 'onboarding' | 'navigate' | 'interaction' | 'analyze' | 'results', navigationContext?: string | null } }`
- `stream-transformer.error`: `{ operation, message, code?, streamId? }`
