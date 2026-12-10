# Prompt API Capability (`@nhiko/capability-prompt-api`)

- **Kind**: Capability (`Capability<PromptApiBody>`)
- **ID**: `prompt-api` (Engine) / `prompt-api:offscreen` (Offscreen)
- **Package**: `@nhiko/capability-prompt-api`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/engine/index.mts`, `src/engine/offscreen.mts`
- **Scopes**: Engine / Offscreen (`./engine`, `./engine/offscreen`, `./constants`, `./types`, `./schema`)
- **AIM**: Encapsular el acceso nativo asíncrono a Chrome Built-in AI (`LanguageModel` / Gemini Nano) como Capability hoja simétrica a `@nhiko/capability-firebase-ai` para inferencia, streaming y fallback local en `OffscreenLlmUca`.
- **Catalogs**: None (Terminal Capability; Sibling Communication Bridge via `@onStorageChanged` + `CommunicationSignalType.SET`).

## Signal Contract (`SignalType`)
### Inputs:
| Signal | Handler | DataType | Schema | Description |
| :--- | :--- | :--- | :--- | :--- |
| `prompt-api.check-availability` | `handleCheckAvailability` | `CHECK_AVAILABILITY_PAYLOAD` | `promptApiCheckAvailabilityPayloadSchema` | Consultar disponibilidad de `LanguageModel`. |
| `prompt-api.download` | `handleDownload` | `DOWNLOAD_PAYLOAD` | `promptApiDownloadPayloadSchema` | Iniciar descarga de pesos con progreso. |
| `prompt-api.create-session` | `handleCreateSession` | `CREATE_SESSION_PAYLOAD` | `promptApiCreateSessionPayloadSchema` | Crear sesión base (`initialPrompts`, `seedPrompts`, `systemPrompt`, `expectedInputs`/`expectedOutputs`). |
| `prompt-api.infer` | `handleInfer` | `INFER_PAYLOAD` | `promptApiInferPayloadSchema` | Inferencia puntual con soporte `responseConstraint`, `useFreshClone`/`adoptDraftClone`, `temperature`/`topK`/`systemInstruction` personalizados e `imageDataUrl`. |
| `prompt-api.stream` | `handleStream` | `STREAM_PAYLOAD` | `promptApiStreamPayloadSchema` | Inferencia en streaming (`ReadableStream`) con soporte `useFreshClone`/`adoptDraftClone` y recuperación ante fallo. |
| `prompt-api.append` | `handleAppend` | `APPEND_PAYLOAD` | `promptApiAppendPayloadSchema` | Inyectar delta de contexto en sesión activa o `draftCloneSession`. |
| `prompt-api.abort` | `handleAbort` | `ABORT_PAYLOAD` | `promptApiAbortPayloadSchema` | Abortar inferencia/stream activo vía `AbortController`. |
| `prompt-api.destroy` | `handleDestroy` | `DESTROY_PAYLOAD` | `promptApiDestroyPayloadSchema` | Destruir sesión activa de `LanguageModel`. |
| `communication.changed` | `handleCommunicationChanged` | `CHANGED_PAYLOAD` | `changedPayloadSchema` | Comandos/respuestas puenteados vía `@onStorageChanged`. |

### Outputs:
- `prompt-api.availability` (`promptApiAvailabilityResultSchema`)
- `prompt-api.progress` (`promptApiProgressResultSchema`)
- `prompt-api.session-created` (`promptApiSessionCreatedResultSchema`)
- `prompt-api.inferred` (`promptApiInferredResultSchema`)
- `prompt-api.streamed` (`promptApiStreamedResultSchema`)
- `prompt-api.quota` (`promptApiQuotaResultSchema`: `inputUsage`, `inputQuota`, `ratio`, `overflow`)
- `prompt-api.error` (`promptApiErrorResultSchema`)
- `communication.set` (puente Engine ↔ Offscreen)

## Scopes & Body Schema
- **`./engine` (`EnginePromptApi`)**: Service Worker; enruta peticiones hacia Offscreen vía `Communication`.
- **`./engine/offscreen` (`OffscreenPromptApi`)**: Offscreen DOM; ejecuta `LanguageModel` y publica estado híbrido `on_device` para `DocumentPip` salvo cuando `isolatedBridge: true` está activo (p. ej. `Hippocampus` / `Cingulate`).
- **`PromptApiBody`**: `availability`, `downloadProgress`, `activeSession`, `baseSession`, `baseTemperature`, `baseTopK`, `draftCloneSession`, `draftCloneEpoch`, `systemInstruction`, `initialPromptsSignature`, `lastSeedPrompts`, `sessionLanguage`, `hasEmittedSessionCreated`, `lastQuotaResult`, `activeAbortController`, `bridgeRequestId`, `pendingBridgeRequest`, and nullable semantic `@onDispositionPresent` output slots (`pendingAvailabilityResult`, `pendingProgressResult`, `pendingSessionCreatedResult`, `pendingInferredResult`, `pendingQuotaResult`, `pendingStreamedResult`, `pendingErrorResult`).

## Invariants
- **Semantic `@onDispositionPresent` output slots (zero `*EventId`)**: all 7 output signals (`availability`, `progress`, `session-created`, `inferred`, `streamed`, `quota`, `error`) are emitted strictly from `@onDispositionPresent` decorators on their nullable `pending*Result` slots with fresh `timestamp: Date.now()` (or unique `ReadableStream` reference). Every `updateDisposition` merges `buildClearedOutputSlotsPatch()` at its base so sibling updates clear all `pending*Result` slots to `null` and repeated signals never get suppressed by `isValueEqual`. `OffscreenPromptApi` preserves dual `@onDispositionPresent` decorators on bridged slots (`SignalType.*` local pulse + `CommunicationSignalType.SET` cross-context sync when `!isolatedBridge`), while `hasEmittedSessionCreated` prevents duplicate `session-created` emissions across concurrent `create-session` calls.
- **Cola reactiva sin locks manuales**: `handleAppend`, `handleStream` y `handleInfer` serializan operaciones usando estado sombra síncrono `latestQueueState` (`WeakMap` a nivel de módulo) y `inFlightCreateSessions` (`WeakMap` a nivel de módulo) sobre `disposition` sin crear promesas de bloqueo ni campos de instancia en clase.
- **Clonado limpio, adopción de `draftCloneSession` y sesión efímera personalizada**: preserva `baseSession` clonando para ejecución cuando `temperature`, `topK` y `systemInstruction` coinciden con `baseSession` (`useFreshClone: true`); si `temperature`, `topK` o `systemInstruction` difieren de `baseSession` (o aún no existe `baseSession`), crea una sesión efímera vía `LanguageModel.create` con los parámetros exactos de la petición. En `prompt-api.infer` y `prompt-api.stream`, `adoptDraftClone: true` adopta y consume `draftCloneSession` (destruyéndolo al completar, con fallback limpio a clonado/sesión efímera si es `null` sin exigir `activeSession`). Las sesiones con `isolatedBridge: true` requieren `availability === 'readily'` sin disparar descargas en segundo plano e inyectan `{ role: 'system', content }` dentro de `initialPrompts`.
- **Conformidad UCA estricta**: cero campos de instancia (`CAPABILITY_NO_INSTANCE_FIELDS`), `CLASS_MEMBER_ORDER` (todos los `@onStorageChanged` y `@onDisposition*` agrupados al final de la clase), `Single Return`, `1 Handler = 1 Pulso` (`NO_MIX_UPDATE_AND_PULSE`), `CODE_IN_ENGLISH` en mensajes de error/contratos y cero `Communication.addSignalListener`.
