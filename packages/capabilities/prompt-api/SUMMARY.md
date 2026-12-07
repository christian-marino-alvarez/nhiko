# Prompt API Capability (`@nhiko/capability-prompt-api`)

- **Kind**: Capability (`Capability<PromptApiBody>`)
- **ID**: `prompt-api` (Engine) / `prompt-api:offscreen` (Offscreen)
- **Package**: `@nhiko/capability-prompt-api`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/helpers.mts`, `src/engine/index.mts`, `src/engine/offscreen.mts`
- **Scopes**: Engine / Offscreen (`./engine`, `./engine/offscreen`, `./constants`, `./types`, `./schema`)
- **AIM**: Encapsular el acceso nativo asíncrono a Chrome Built-in AI (`LanguageModel` / Gemini Nano) como Capability hoja simétrica a `@nhiko/capability-firebase-ai` para inferencia, streaming y fallback local en `OffscreenLlmUca`.
- **Catalogs**: `Communication` (`@nhiko/capability-communication`).

## Signal Contract (`SignalType`)
### Inputs:
| Signal | Handler | DataType | Schema | Description |
| :--- | :--- | :--- | :--- | :--- |
| `prompt-api.check-availability` | `handleCheckAvailability` | `CHECK_AVAILABILITY_PAYLOAD` | `promptApiCheckAvailabilityPayloadSchema` | Consultar disponibilidad de `LanguageModel`. |
| `prompt-api.download` | `handleDownload` | `DOWNLOAD_PAYLOAD` | `promptApiDownloadPayloadSchema` | Iniciar descarga de pesos con progreso. |
| `prompt-api.create-session` | `handleCreateSession` | `CREATE_SESSION_PAYLOAD` | `promptApiCreateSessionPayloadSchema` | Crear sesión base (`initialPrompts`, `seedPrompts`, `systemPrompt`, `expectedInputs`/`expectedOutputs`). |
| `prompt-api.infer` | `handleInfer` | `INFER_PAYLOAD` | `promptApiInferPayloadSchema` | Inferencia puntual con soporte `responseConstraint`, `useFreshClone` e `imageDataUrl`. |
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
- **`PromptApiBody`**: `availability`, `downloadProgress`, `activeSession`, `systemInstruction`, `initialPromptsSignature`, `sessionLanguage`, `activeAbortController`, `lastError` y contadores `*EventId` para emisión desacoplada.

## Invariants
- **Cola reactiva sin locks manuales**: `handleAppend`, `handleStream` y `handleInfer` serializan operaciones usando estado sombra síncrono `latestQueueState` (`WeakMap`) y transiciones sobre `disposition` sin crear promesas de bloqueo.
- **Clonado limpio y `systemInstruction` en `initialPrompts`**: preserva `baseSession` clonando para ejecución (`useFreshClone: true` crea sesión efímera local de arranque en frío si aún no hay `baseSession`; las sesiones con `isolatedBridge: true` requieren `availability === 'readily'` sin disparar descargas en segundo plano) e inyecta `{ role: 'system', content }` dentro de `initialPrompts`.
- **Conformidad UCA estricta**: cero campos de instancia (`CAPABILITY_NO_INSTANCE_FIELDS`), `Single Return`, `1 Handler = 1 Pulso` (emisiones estrictamente desde `@onDispositionChanged`) y cero `Communication.addSignalListener`.
