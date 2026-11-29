# Prompt API UCA (`@nhiko/uca-prompt-api`)

- **Kind**: UCA (`Uca<PromptApiBody>`)
- **ID**: `prompt-api`
- **Package**: `@nhiko/uca-prompt-api`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/engine/index.mts`, `src/engine/offscreen.mts`, `src/pages/index.mts`
- **Scopes**: Engine / Offscreen / Pages (`./engine`, `./engine/offscreen`, `./pages`, `./constants`, `./types`, `./schema`)
- **Catalogs**:
  - `Communication` (`@nhiko/capability-communication/engine`)
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.5`, `@nhiko/capability-communication@^1.0.0`, `@nhiko/capability-runtime@^0.1.0`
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
| `SignalType.CREATE_SESSION` | `handleCreateSession` | `DataType.CREATE_SESSION_PAYLOAD` | `promptApiCreateSessionPayloadSchema` | Crear explícitamente sesión de LanguageModel coordinada por LLM configurando initialPrompts, `seedPrompts` (hidratación atómica con coalescencia de turnos consecutivos, propagación inmediata de `InvalidStateError` y fallback mensaje a mensaje ante otros `DOMException` antes de `prompt-api.session-created`, preservada como `lastSeedPrompts` en `recoverStreamReaderAfterFailure`), systemPrompt y expectedInputs/expectedOutputs con el idioma del navegador, soporte de `isolatedBridge: true` y omisión de warmup redundante cuando ya existen `seedPrompts` o durante recuperaciones silenciosas |
| `SignalType.INFER` | `handleInfer` | `DataType.INFER_PAYLOAD` | `promptApiInferPayloadSchema` | Inferencia puntual única con soporte de `responseConstraint`, `omitResponseConstraintInput`, `useFreshClone: true` (clona `baseSession`, ejecuta `prompt()` abortable y destruye el clon efímero en `finally`) e `imageDataUrl?: string` (sesión multimodal efímera con `expectedInputs: ['text', 'image']` y `Blob` de imagen) |
| `SignalType.STREAM` | `handleStream` | `DataType.STREAM_PAYLOAD` | `promptApiStreamPayloadSchema` | Inferencia con streaming (con soporte `useFreshClone: true`, `adoptDraftClone?: true` para adoptar una `draftCloneSession` pre-calentada con deltas del usuario sin volver a clonar `baseSession`, y `fallbackPrompt?: string` para recuperación/clonado limpio automático si no existe clon borrador o falla al abrir, destruyendo el clon efímero al cerrar/abortar) delegando el ReadableStream nativo de LanguageModel.promptStreaming al consumidor con guardia `streamTerminated` (`safeClose`/`safeEnqueue`/`safeError`), cancelación inmediata de `activeReader`/`cloneReader` al abortarse `abortController.signal` para evitar `InvalidStateError` por sesión bloqueada, drenaje silencioso en segundo plano hasta `done: true` ante `'JSON_COMPLETE'`, y recreación limpia inmediata (`preferFullRecreate = true`) ante `InvalidStateError` o `UnknownError` con 0 chunks para evitar bloqueos sobre `baseSession` corrupta |
| `SignalType.APPEND` | `handleAppend` | `DataType.APPEND_PAYLOAD` | `promptApiAppendPayloadSchema` | Inyectar delta de contexto a la sesión activa o a una `draftCloneSession` efímera por turno (`useFreshClone: true`, `resetDraftClone?: true`, protegida por `draftCloneEpoch` y destruida en `abort`/`destroy`/`createSession`) sin contaminar `activeSession` ni su cuota |
| `SignalType.ABORT` | `handleAbort` | `DataType.ABORT_PAYLOAD` | `promptApiAbortPayloadSchema` | Abortar inferencia o stream en curso cancelando el AbortController activo en LanguageModel |
| `SignalType.DESTROY` | `handleDestroy` | `DataType.DESTROY_PAYLOAD` | `promptApiDestroyPayloadSchema` | Destruir la sesión activa de LanguageModel |
| `CommunicationSignalType.CHANGED` | `handleCommunicationChanged` | `CommunicationDataType.CHANGED_PAYLOAD` | `changedPayloadSchema` | Recepción reactiva vía `@onStorageChanged` de peticiones/resultados puenteados entre Service Worker y Offscreen |

## Disposition Outputs (`outputs`)
| Signal | DataType | Schema | Description |
| :--- | :--- | :--- | :--- |
| `SignalType.AVAILABILITY` | `DataType.AVAILABILITY_RESULT` | `promptApiAvailabilityResultSchema` | Estado de disponibilidad ('readily', 'after-download', 'no') |
| `SignalType.PROGRESS` | `DataType.PROGRESS_RESULT` | `promptApiProgressResultSchema` | Progreso de descarga de Gemini Nano |
| `SignalType.SESSION_CREATED` | `DataType.SESSION_CREATED_RESULT` | `promptApiSessionCreatedResultSchema` | Confirmación de sesión de LanguageModel creada |
| `SignalType.INFERRED` | `DataType.INFERRED_RESULT` | `promptApiInferredResultSchema` | Texto generado de respuesta completa |
| `SignalType.STREAMED` | `DataType.STREAMED_RESULT` | `promptApiStreamedResultSchema` | ReadableStream emitido directamente para que el LLM lo consuma |
| `SignalType.QUOTA` | `DataType.QUOTA_RESULT` | `promptApiQuotaResultSchema` | Estado de cuota (`inputUsage`/`inputQuota`/`ratio`/`overflow`) al superar el 75% o dispararse `quotaoverflow` |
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
- **Invariante Cero Variables de Clase y 1 Handler = 1 Pulso**: En cumplimiento estricto de la arquitectura UCA, `OffscreenPromptApiUca`, `PromptApiUca` y `PagePromptApiUca` carecen de variables de instancia privadas (`private activeSession` eliminado en Pages); toda la data de estado (`availabilityEventId`, `progressEventId`, `sessionCreatedEventId`, `inferredEventId`, `streamedEventId`, `quotaEventId`, `errorEventId`, `bridgeRequestId`, `activeSession`, `activeAbortController`, etc.) reside en `disposition.aim.body` y se muta vía `this.updateDisposition`, delegando cada emisión (`prompt-api.*` y `communication.set`) a decoradores `@onDispositionChanged` independientes sin mezclar `updateDisposition` y `this.pulse`, y recibiendo eventos de Session Storage únicamente vía `CommunicationSignalType.CHANGED` + `@onStorageChanged` (cero `Communication.addSignalListener`).

## Scopes
- **`./engine` (`PromptApiUca`)**:
  - Se ejecuta en el Service Worker (`Engine`).
  - Cataloga `Communication`.
  - Despacha las peticiones (`prompt-api.request.*`) mediante `updateDisposition` -> `@onDispositionChanged('bridgeRequestId')` -> `communication.set`, y recibe las respuestas desde Offscreen exclusivamente vía `communication.changed` + `@onStorageChanged` en `disposition.inputs`.
- **`./engine/offscreen` (`OffscreenPromptApiUca`)**:
  - Se ejecuta en el contexto DOM del documento offscreen con acceso nativo a `window.ai.languageModel`.
  - Cataloga `Communication` y recibe comandos puenteados del Service Worker vía `communication.changed` + `@onStorageChanged` (incluyendo `prompt-api.request.abort`).
  - **Cola 100% reactiva por eventos sobre `disposition` (`resolveQueueTransition` / `applyQueueTransition`) con sombra síncrona `latestQueueState` (`WeakMap`)**: Cero promesas manuales de sincronización (`IN_FLIGHT_APPENDS`, `QUEUED_APPEND_RESOLVERS`, `streamIdleResolvers` y `waitUntilSessionCanAppend` eliminados) y cero `ON_DISPOSITION_UPDATE`. `handleAppend`, `handleStream`, `handleInfer` y los callbacks de finalización/cancelación actualizan atómicamente `latestQueueState` + `disposition` (`pendingAppends` → `pendingStreamPayload` → `pendingInferPayload`) evitando que dos señales recibidas en el mismo tick (`prompt-api.append` + `prompt-api.stream`) sobrescriban `pendingAppends` al leer un snapshot previo de `this.body`, y despachan la siguiente operación únicamente cuando `!isCreatingSession && !isAppendingActive && !isStreamingActive && !isInferringActive`, liberando el stream solo tras resolver `activeReader.cancel('ABORTED').finally(() => notifyStreamIdle())`.
  - **Gestión de `baseSession`, clonación (`clone()`), `initialPrompts` con rol `'system'` y monitoreo de cuota**: Mantiene una `baseSession` inmaculada pasando siempre `{ role: 'system', content: payload.systemInstruction }` en `initialPrompts` (incluso sin turnos few-shot) para que Chrome no ignore `systemInstruction`, y opera sobre un clon `activeSession`. Todas las creaciones y recreaciones en caliente (`executeCreateSession` y `recoverStreamReaderAfterFailure`) se serializan mediante `runTrackedCreateSession` + `inFlightCreateSessions` + `isCreatingSession` en `disposition`, esperando cualquier creación en curso antes de `dispatchNativeStream`, limpiando `lastQuotaResult` al reemplazar `activeSession` y respetando `abortSignal.aborted` en cada punto de recuperación para evitar colisiones `UnknownError`/`TypeError` de doble `LanguageModel.create()` tras abortos/superaciones de turno (sin añadir nuevas promesas fuera de la API nativa). Tras cada stream/`append` y ante eventos `quotaoverflow`/`contextoverflow`, `emitQuotaSnapshot` valida que la sesión coincida con `activeSession`, deduplica overflows/ratios repetidos dentro de una ventana de enfriamiento (`< 10s` para `overflow` y `< 5s` con idéntico `inputUsage` para ratios `>= 0.75`) evitando disparos gemelos a SessionMemory y emite un único `prompt-api.quota`.
  - Crea sesiones, monitorea el evento `downloadprogress` y ejecuta `prompt()` y `promptStreaming()`, soportando cancelación y aborto reactivo inmediato mediante `AbortController` nativo al recibir `prompt-api.abort`, y sincronizando sus señales serializables hacia `Communication` mediante decoradores `@onDispositionChanged` dedicados.
- **`./pages` (`PagePromptApiUca`)**:
  - Se ejecuta en páginas de extensión (Settings, Onboarding, Setup) con acceso directo al DOM, almacenando `activeSession` y `activeAbortController` en `disposition.aim.body` y usando `@nhiko/capability-communication/pages`.
