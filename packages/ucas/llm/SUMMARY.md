# LLM UCA (`@nhiko/uca-llm`)

- **Kind**: UCA (`Uca<LlmBody>`)
- **ID**: `llm` (Engine) / `offscreen-llm` (Offscreen)
- **Package**: `@nhiko/uca-llm`
- **Source Files**: `src/engine/index.mts`, `src/engine/offscreen.mts`, `src/constants.mts`, `src/schema.mts`, `src/types.mts`
- **Scopes**: Engine / Offscreen (`./engine`, `./engine/offscreen`, `./constants`, `./types`, `./schema`)
- **Catalogs**: `Communication`, `StreamTransformer`, `PromptApiUca`, `FirebaseAi`
- **AIM**: Orchestrate local (`PromptApiUca`) and remote cloud-only (`FirebaseAi` with `ONLY_IN_CLOUD`) language models with reactive `WritableStream` ingestion of incremental partial appends (`!chunk.isFinal && chunk.delta` -> `prompt-api.append` / FIFO `pendingAppends` flush before `prompt-api.stream`), final turn-closing inference without full-transcript re-sending, live `{ speech, stateUpdate }` demultiplexing, cloud-first `tooling`/`reasoning` inference for `Dispatcher` (with local `PromptApi` fallback when cloud is unavailable/errors), and local-first inference for `Assistant` (`conversational`/`fast`/`auto`) with automatic cloud fallback when local Gemini Nano is unavailable or fails.

## Signal Contract (`SignalType`)
### Inputs:
- `llm.configure`, `llm.available`, `llm.download`, `llm.create-session`, `llm.infer`, `llm.stream`, `llm.append`, `llm.cancel`, `llm.clear`, `llm.destroy`, `prompt-api.*`, `firebase-ai.*`, `stream-transformer.transformed`, `stream-transformer.intent`

### Outputs:
- `llm.status`, `llm.progress`, `llm.session-created`, `llm.response`, `llm.stream-chunk`, `llm.streamed`, `llm.intent` (`{ stateUpdate }`), `llm.tokens`, `llm.quota`, `llm.error`, `prompt-api.*`, `firebase-ai.*`, `stream-transformer.transform`, `communication.set`
