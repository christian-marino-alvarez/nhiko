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
- `SignalType.INFER` = `"prompt-api.infer"`
- `SignalType.STREAM` = `"prompt-api.stream"`
- `SignalType.ABORT` = `"prompt-api.abort"`
- `SignalType.DESTROY` = `"prompt-api.destroy"`

### Outputs:
- `SignalType.AVAILABILITY` = `"prompt-api.availability"`
- `SignalType.PROGRESS` = `"prompt-api.progress"`
- `SignalType.INFERRED` = `"prompt-api.inferred"`
- `SignalType.STREAM_CHUNK` = `"prompt-api.stream-chunk"`
- `SignalType.ERROR` = `"prompt-api.error"`
- `communication.set`: Sincronización en Session Storage

## Data Types (`DataType`)
- `DataType.CHECK_AVAILABILITY_PAYLOAD` = `"prompt-api.check-availability.payload"`
- `DataType.DOWNLOAD_PAYLOAD` = `"prompt-api.download.payload"`
- `DataType.INFER_PAYLOAD` = `"prompt-api.infer.payload"`
- `DataType.STREAM_PAYLOAD` = `"prompt-api.stream.payload"`
- `DataType.ABORT_PAYLOAD` = `"prompt-api.abort.payload"`
- `DataType.DESTROY_PAYLOAD` = `"prompt-api.destroy.payload"`
- `DataType.AVAILABILITY_RESULT` = `"prompt-api.availability.result"`
- `DataType.PROGRESS_RESULT` = `"prompt-api.progress.result"`
- `DataType.INFERRED_RESULT` = `"prompt-api.inferred.result"`
- `DataType.STREAM_CHUNK_RESULT` = `"prompt-api.stream-chunk.result"`
- `DataType.ERROR_RESULT` = `"prompt-api.error.result"`

## Disposition Inputs (`inputs`)
| Signal | Handler | DataType | Schema | Description |
| :--- | :--- | :--- | :--- | :--- |
| `SignalType.CHECK_AVAILABILITY` | `handleCheckAvailability` | `DataType.CHECK_AVAILABILITY_PAYLOAD` | `promptApiCheckAvailabilityPayloadSchema` | Consultar disponibilidad de LanguageModel |
| `SignalType.DOWNLOAD` | `handleDownload` | `DataType.DOWNLOAD_PAYLOAD` | `promptApiDownloadPayloadSchema` | Iniciar descarga o inicialización de pesos |
| `SignalType.INFER` | `handleInfer` | `DataType.INFER_PAYLOAD` | `promptApiInferPayloadSchema` | Inferencia puntual única |
| `SignalType.STREAM` | `handleStream` | `DataType.STREAM_PAYLOAD` | `promptApiStreamPayloadSchema` | Inferencia con streaming por chunks |
| `SignalType.ABORT` | `handleAbort` | `DataType.ABORT_PAYLOAD` | `promptApiAbortPayloadSchema` | Abortar inferencia o stream en curso |
| `SignalType.DESTROY` | `handleDestroy` | `DataType.DESTROY_PAYLOAD` | `promptApiDestroyPayloadSchema` | Destruir la sesión activa de LanguageModel |

## Disposition Outputs (`outputs`)
| Signal | DataType | Schema | Description |
| :--- | :--- | :--- | :--- |
| `SignalType.AVAILABILITY` | `DataType.AVAILABILITY_RESULT` | `promptApiAvailabilityResultSchema` | Estado de disponibilidad ('readily', 'after-download', 'no') |
| `SignalType.PROGRESS` | `DataType.PROGRESS_RESULT` | `promptApiProgressResultSchema` | Progreso de descarga de Gemini Nano |
| `SignalType.INFERRED` | `DataType.INFERRED_RESULT` | `promptApiInferredResultSchema` | Texto generado de respuesta completa |
| `SignalType.STREAM_CHUNK` | `DataType.STREAM_CHUNK_RESULT` | `promptApiStreamChunkResultSchema` | Chunk o delta incremental emitido en streaming |
| `SignalType.ERROR` | `DataType.ERROR_RESULT` | `promptApiErrorResultSchema` | Notificación de error en la API |
| `communication.set` | `CommunicationDataType.SET_PAYLOAD` | - | Sincronización en Session Storage |

## Body Schema (`bodySchema`)
- `availability`: `'readily' | 'after-download' | 'no'`
- `downloadProgress`: `number`
- `activeSession`: `boolean`
- `lastError`: `{ operation: string, message: string, code?: string }`

## Scopes
- **`./engine` (`PromptApiUca`)**:
  - Se ejecuta en el Service Worker (`Engine`).
  - Cataloga `Communication`.
  - Asegura el documento offscreen compartido con `ensureSharedOffscreenDocument()`.
  - Despacha las peticiones a través de Communication Session Storage y escucha las respuestas reactivas.
- **`./engine/offscreen` (`OffscreenPromptApiUca`)**:
  - Se ejecuta en el contexto DOM del documento offscreen con acceso nativo a `window.ai.languageModel`.
  - Cataloga `Communication`.
  - Crea sesiones, monitorea el evento `downloadprogress` y ejecuta `prompt()` y `promptStreaming()`.
  - Persiste y publica las respuestas en Session Storage y en su bus de señales.
- **`./pages` (`PagePromptApiUca`)**:
  - Se ejecuta en páginas de extensión (Settings, Onboarding, Setup) con acceso directo al DOM.
