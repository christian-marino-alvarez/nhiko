# Prompt API UCA (`@nhiko/uca-prompt-api`)

- **Kind**: UCA (`Uca<PromptApiBody>`)
- **ID**: `prompt-api`
- **Package**: `@nhiko/uca-prompt-api`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/engine/index.mts`, `src/engine/offscreen.mts`, `src/pages/index.mts`
- **Scopes**: Engine / Offscreen / Pages (`./engine`, `./engine/offscreen`, `./pages`, `./constants`, `./types`, `./schema`)
- **Catalogs**:
  - `Communication` (`@nhiko/capability-communication/engine`)
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.4`, `@nhiko/capability-communication@^1.0.0`, `@nhiko/capability-runtime@^0.1.0`
- **AIM**: Orquestar el acceso a Chrome Built-in AI (Gemini Nano / LanguageModel) como UCA coordinando Service Worker y Offscreen a través de Communication

## Catalogs
- `Communication` (`@nhiko/capability-communication/engine`)

## Signal Contract (`SignalType`)
### Inputs:
- `SignalType.CHECK_AVAILABILITY` = `"prompt-api.check-availability"`
- `SignalType.DOWNLOAD` = `"prompt-api.download"`
- `SignalType.CREATE_SESSION` = `"prompt-api.create-session"`
- `SignalType.INFER` = `"prompt-api.infer"`
- `SignalType.STREAM` = `"prompt-api.stream"`
- `SignalType.APPEND` = `"prompt-api.append"`
- `SignalType.ABORT` = `"prompt-api.abort"`
- `SignalType.DESTROY` = `"prompt-api.destroy"`

### Outputs:
- `SignalType.AVAILABILITY` = `"prompt-api.availability"`
- `SignalType.PROGRESS` = `"prompt-api.progress"`
- `SignalType.SESSION_CREATED` = `"prompt-api.session-created"`
- `SignalType.INFERRED` = `"prompt-api.inferred"`
- `SignalType.STREAMED` = `"prompt-api.streamed"`
- `SignalType.QUOTA` = `"prompt-api.quota"`
- `SignalType.ERROR` = `"prompt-api.error"`
- `communication.set`: Sincronización en Session Storage

## Data Types (`DataType`)
- `DataType.CHECK_AVAILABILITY_PAYLOAD` = `"prompt-api.check-availability.payload"`
- `DataType.DOWNLOAD_PAYLOAD` = `"prompt-api.download.payload"`
- `DataType.CREATE_SESSION_PAYLOAD` = `"prompt-api.create-session.payload"`
- `DataType.INFER_PAYLOAD` = `"prompt-api.infer.payload"`
- `DataType.STREAM_PAYLOAD` = `"prompt-api.stream.payload"`
- `DataType.APPEND_PAYLOAD` = `"prompt-api.append.payload"`
- `DataType.ABORT_PAYLOAD` = `"prompt-api.abort.payload"`
- `DataType.DESTROY_PAYLOAD` = `"prompt-api.destroy.payload"`
- `DataType.AVAILABILITY_RESULT` = `"prompt-api.availability.result"`
- `DataType.PROGRESS_RESULT` = `"prompt-api.progress.result"`
- `DataType.SESSION_CREATED_RESULT` = `"prompt-api.session-created.result"`
- `DataType.INFERRED_RESULT` = `"prompt-api.inferred.result"`
- `DataType.STREAMED_RESULT` = `"prompt-api.streamed.result"`
- `DataType.QUOTA_RESULT` = `"prompt-api.quota.result"`
- `DataType.ERROR_RESULT` = `"prompt-api.error.result"`

## Disposition Inputs (`inputs`)
| Signal | Handler | DataType | Schema | Description |
| :--- | :--- | :--- | :--- | :--- |
| `SignalType.CHECK_AVAILABILITY` | `handleCheckAvailability` | `DataType.CHECK_AVAILABILITY_PAYLOAD` | `promptApiCheckAvailabilityPayloadSchema` | Consultar disponibilidad de LanguageModel |
| `SignalType.DOWNLOAD` | `handleDownload` | `DataType.DOWNLOAD_PAYLOAD` | `promptApiDownloadPayloadSchema` | Iniciar descarga o inicialización de pesos |
| `SignalType.CREATE_SESSION` | `handleCreateSession` | `DataType.CREATE_SESSION_PAYLOAD` | `promptApiCreateSessionPayloadSchema` | Crear explícitamente sesión de LanguageModel coordinada por LLM configurando initialPrompts, systemPrompt y expectedInputs/expectedOutputs con el idioma del navegador y ejecutando warmup sobre un clon efímero |
| `SignalType.INFER` | `handleInfer` | `DataType.INFER_PAYLOAD` | `promptApiInferPayloadSchema` | Inferencia puntual única con soporte de responseConstraint y omitResponseConstraintInput |
| `SignalType.STREAM` | `handleStream` | `DataType.STREAM_PAYLOAD` | `promptApiStreamPayloadSchema` | Inferencia con streaming delegando directamente el ReadableStream nativo de LanguageModel.promptStreaming al consumidor |
| `SignalType.APPEND` | `handleAppend` | `DataType.APPEND_PAYLOAD` | `promptApiAppendPayloadSchema` | Inyectar delta de contexto a la sesión activa |
| `SignalType.ABORT` | `handleAbort` | `DataType.ABORT_PAYLOAD` | `promptApiAbortPayloadSchema` | Abortar inferencia o stream en curso cancelando el AbortController activo en LanguageModel |
| `SignalType.DESTROY` | `handleDestroy` | `DataType.DESTROY_PAYLOAD` | `promptApiDestroyPayloadSchema` | Destruir la sesión activa de LanguageModel |

## Disposition Outputs (`outputs`)
| Signal | DataType | Schema | Description |
| :--- | :--- | :--- | :--- |
| `SignalType.AVAILABILITY` | `DataType.AVAILABILITY_RESULT` | `promptApiAvailabilityResultSchema` | Estado de disponibilidad ('readily', 'after-download', 'no') |
| `SignalType.PROGRESS` | `DataType.PROGRESS_RESULT` | `promptApiProgressResultSchema` | Progreso de descarga de Gemini Nano |
| `SignalType.SESSION_CREATED` | `DataType.SESSION_CREATED_RESULT` | `promptApiSessionCreatedResultSchema` | Confirmación de sesión de LanguageModel creada |
| `SignalType.INFERRED` | `DataType.INFERRED_RESULT` | `promptApiInferredResultSchema` | Texto generado de respuesta completa |
| `SignalType.STREAMED` | `DataType.STREAMED_RESULT` | `promptApiStreamedResultSchema` | ReadableStream emitido directamente para que el LLM lo consuma |
| `SignalType.QUOTA` | `DataType.QUOTA_RESULT` | `promptApiQuotaResultSchema` | Estado de cuota (`inputUsage`/`inputQuota`/`ratio`/`overflow`) al superar el 80% o dispararse `quotaoverflow` |
| `SignalType.ERROR` | `DataType.ERROR_RESULT` | `promptApiErrorResultSchema` | Notificación de error en la API |
| `communication.set` | `CommunicationDataType.SET_PAYLOAD` | - | Sincronización en Session Storage |

## Body Schema (`bodySchema`)
- `availability`: `'readily' | 'after-download' | 'no'`
- `downloadProgress`: `number`
- `activeSession`: `any` (instancia activa de LanguageModel o null)
- `systemInstruction`: `string`
- `initialPromptsSignature`: `string`
- `sessionLanguage`: `string`
- `activeAbortController`: `AbortController | null`
- `lastError`: `{ operation: string, message: string, code?: string }`
- **Invariante Cero Variables de Clase y 1 Handler = 1 Pulso**: En cumplimiento estricto de la arquitectura UCA, ni `OffscreenPromptApiUca` ni `PromptApiUca` poseen propiedades o variables de instancia privadas; toda la data de estado (`progressEventId`, `sessionCreatedEventId`, `streamedEventId`, `activeSession`, `activeAbortController`, etc.) reside en `disposition.aim.body` y se muta mediante una única llamada atómica `this.updateDisposition`, delegando la emisión de `prompt-api.progress`, `prompt-api.session-created` y `prompt-api.streamed` a decoradores `@onDispositionChanged` sin mezclar `updateDisposition` y `this.pulse` en el mismo método.

## Scopes
- **`./engine` (`PromptApiUca`)**:
  - Se ejecuta en el Service Worker (`Engine`).
  - Cataloga `Communication`.
  - Despacha las peticiones a través de Communication Session Storage y escucha las respuestas reactivas.
- **`./engine/offscreen` (`OffscreenPromptApiUca`)**:
  - Se ejecuta en el contexto DOM del documento offscreen con acceso nativo a `window.ai.languageModel`.
  - Cataloga `Communication`.
  - **Cola Web Streams de `append` (`ReadableStream` + `TransformStream` + `WritableStream`)**: `handleAppend` y `prompt-api.request.append` encolan peticiones en un `ReadableStream<PromptApiAppendPayload>` cuyo `TransformStream` descarta duplicados (`role + content`) y espera a que `activeSession` esté libre (sin `promptStreaming` activo) antes de ejecutar `activeSession.append(...)` en el `WritableStream` consumidor.
  - **Gestión de `baseSession`, clonación (`clone()`) y monitoreo de cuota**: Mantiene una `baseSession` inmaculada (con `systemPrompt` + `initialPrompts`) y opera sobre un clon `activeSession`. Ante `create-session` con `cloneFromBase: true`, destruye la `activeSession` previa y clona instantáneamente desde `baseSession` sin re-parsear el prompt de sistema; con `resetBase: true` (cambio de fase Setup → Exploración) destruye ambas y crea una base limpia. Tras cada stream/`append` y ante eventos `quotaoverflow`/`contextoverflow`, inspecciona `inputUsage`/`inputQuota` y emite `prompt-api.quota` si `ratio >= 0.80` o hay overflow.
  - Crea sesiones, monitorea el evento `downloadprogress` y ejecuta `prompt()` y `promptStreaming()`, soportando cancelación y aborto reactivo inmediato mediante `AbortController` nativo al recibir `prompt-api.abort`.
  - Persiste y publica las respuestas en Session Storage y en su bus de señales.
- **`./pages` (`PagePromptApiUca`)**:
  - Se ejecuta en páginas de extensión (Settings, Onboarding, Setup) con acceso directo al DOM.
