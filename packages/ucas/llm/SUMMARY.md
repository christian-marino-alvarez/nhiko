# LLM UCA (`@nhiko/uca-llm`)

- **Kind**: UCA (`Uca<LlmBody>`)
- **ID**: `llm` (Engine) / `offscreen-llm` (Offscreen)
- **Package**: `@nhiko/uca-llm`
- **Source Files**: `src/engine/index.mts`, `src/engine/offscreen.mts`, `src/constants.mts`, `src/schema.mts`, `src/types.mts`
- **Scopes**: Engine / Offscreen (`./engine`, `./engine/offscreen`, `./constants`, `./types`, `./schema`)
- **Catalogs**: `Communication`, `StreamTransformer`, `PromptApiUca`, `FirebaseAi`
- **AIM**: Orchestrate local (`PromptApiUca`) and remote cloud-only (`FirebaseAi` with `ONLY_IN_CLOUD`) language models as the **sole owner of model parameters** via `LLM_INTENT_PARAMETER_PROFILES` (`TOOLING` -> `thinkingLevel: 'MINIMAL'`, `fastModel` / `DEFAULT_FIREBASE_FAST_MODEL`, `maxTokens: 512`, `temperature: 0, topK: 1`; `REASONING` -> `thinkingLevel: 'MEDIUM'`, `maxTokens: 1024`; `CONVERSATIONAL`/`AUTO`/`PRIVATE` -> `temperature: 0.62, topK: 30`), so consumer UCAs declare only `LlmIntent` and `LlmRoutingPolicy` without knowing model-specific parameters. Also exports shared Zod prompt-formatting helpers (`toolDescriptorSchema`, `formatEnumsForPrompt`, `formatDescribedEnumsForPrompt`, `formatJsonSchemaTemplateForPrompt`, `formatZodSchemaDescriptionsForPrompt`) from `./schema`. Supports reactive `WritableStream` ingestion of incremental partial appends (`!chunk.isFinal && chunk.delta` -> `prompt-api.append` preserving `role`, supporting both `activeSession` FIFO `pendingAppends` and per-turn ephemeral `draftCloneSession` appends via `useFreshClone` / `resetDraftClone` without mixing queues, deduplicating `[NAVIGATION_SESSION_UPDATE]:` entries, supporting atomic `llm.cancel({ appendAfterCancel })` for barge-in directives without losing queued items, including on `prompt-api.session-created` after quota rotation, and automatic `pendingAppends` forwarding to `FirebaseAi` `history` or `PromptApi` FIFO flush/inline on non-`useFreshClone` `llm.infer`), final turn-closing inference forwarding `useFreshClone` / `adoptDraftClone` / `fallbackPrompt` per chunk without full-transcript re-sending, live `{ speech, navigationAim? }` demultiplexing, cloud-first/remote-only `tooling`/`reasoning` inference with native `FunctionCallingMode.ANY` tools on Firebase AI Gemini Flash, and local-first inference for `Assistant` (`conversational`/`fast`/`auto`) with automatic cloud fallback.

## Signal Contract (`SignalType`)
### Inputs:
- `llm.configure`, `llm.available`, `llm.download`, `llm.create-session`, `llm.infer`, `llm.stream`, `llm.append`, `llm.cancel`, `llm.clear`, `llm.destroy`, `prompt-api.*`, `firebase-ai.*`, `stream-transformer.transformed`, `stream-transformer.intent`

### Outputs:
- `llm.status`, `llm.progress`, `llm.session-created`, `llm.response`, `llm.stream-chunk`, `llm.streamed`, `llm.intent` (`{ speech?, navigationAim?, stateUpdate }`), `llm.tokens`, `llm.quota`, `llm.error`, `prompt-api.*`, `firebase-ai.*`, `stream-transformer.transform`, `communication.set`
