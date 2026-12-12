# Browser (`@nhiko/capability-browser`)

- **Kind**: Capability (`Capability<Body>`)
- **ID**: `browser`
- **Package**: `@nhiko/capability-browser`
- **Source Files**: `src/base.mts`, `src/schema.mts`, `src/types.mts`, `src/constants.mts`, `src/engine/index.mts`, `src/engine/offscreen.mts`, `src/pages/index.mts`
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.5`
- **AIM**: Detectar el entorno de la página, Service Worker, conectividad y user agent con soporte autónomo de Offscreen para el Service Worker

## Signal Contract (`SignalType`)
- `SignalType.DETECT` = `"browser.detect"`
- `SignalType.DETECTED` = `"browser.detected"`
- `SignalType.CHECK_SUITABILITY` = `"browser.check-suitability"`
- `SignalType.SUITABILITY` = `"browser.suitability"`
- `SignalType.ONLINE` = `"browser.online"`
- `SignalType.OFFLINE` = `"browser.offline"`
- `SignalType.READ_HASH` = `"browser.read-hash"` (solo `PagesBrowser`)
- `SignalType.REPLACE_HASH` = `"browser.replace-hash"` (solo `PagesBrowser`)
- `SignalType.COPY_TEXT` = `"browser.copy-text"` (solo `PagesBrowser`)
- `SignalType.DOWNLOAD_FILE` = `"browser.download-file"` (solo `PagesBrowser`)
- `SignalType.HASH_CHANGED` = `"browser.hash-changed"` (solo `PagesBrowser`)
- `SignalType.TEXT_COPIED` = `"browser.text-copied"` (solo `PagesBrowser`)
- `SignalType.FILE_DOWNLOADED` = `"browser.file-downloaded"` (solo `PagesBrowser`)

## Data Types (`DataType`)
- `DataType.DETECT_PAYLOAD` = `"browser.detect.payload"`
- `DataType.CHECK_SUITABILITY_PAYLOAD` = `"browser.check-suitability.payload"`
- `DataType.CONTEXT` = `"browser.context"`
- `DataType.SUITABILITY_RESULT` = `"browser.suitability.result"`
- `DataType.CONNECTIVITY` = `"browser.connectivity"`
- `DataType.READ_HASH_PAYLOAD` = `"browser.read-hash.payload"`
- `DataType.REPLACE_HASH_PAYLOAD` = `"browser.replace-hash.payload"`
- `DataType.COPY_TEXT_PAYLOAD` = `"browser.copy-text.payload"`
- `DataType.DOWNLOAD_FILE_PAYLOAD` = `"browser.download-file.payload"`
- `DataType.HASH_CHANGED_PAYLOAD` = `"browser.hash-changed.payload"`
- `DataType.TEXT_COPIED_PAYLOAD` = `"browser.text-copied.payload"`
- `DataType.FILE_DOWNLOADED_PAYLOAD` = `"browser.file-downloaded.payload"`

## Disposition Inputs (`inputs`)
| Signal | Handler | DataType | Schema | Description |
| :--- | :--- | :--- | :--- | :--- |
| `SignalType.DETECT` | `handleDetect` | `DataType.DETECT_PAYLOAD` | `detectPayloadSchema` | Solicitar snapshot del navegador |
| `SignalType.CHECK_SUITABILITY` | `handleCheckSuitability` | `DataType.CHECK_SUITABILITY_PAYLOAD` | `checkSuitabilityPayloadSchema` | Sonda real asíncrona de Chrome >= 116, `storage.estimate()`, WebGPU, WASM SIMD, AudioWorklet, SpeechRecognition, Document PiP, IndexedDB, Cache API y `LanguageModel` |
| `SignalType.READ_HASH` | `handleReadHash` (`PagesBrowser`) | `DataType.READ_HASH_PAYLOAD` | `readHashPayloadSchema` | Leer `window.location.hash` actual y emitir `browser.hash-changed` |
| `SignalType.REPLACE_HASH` | `handleReplaceHash` (`PagesBrowser`) | `DataType.REPLACE_HASH_PAYLOAD` | `replaceHashPayloadSchema` | Reemplazar `window.location.hash` mediante `history.replaceState` sin recargar |
| `SignalType.COPY_TEXT` | `handleCopyText` (`PagesBrowser`) | `DataType.COPY_TEXT_PAYLOAD` | `copyTextPayloadSchema` | Copiar texto al portapapeles de la página (`navigator.clipboard.writeText`) |
| `SignalType.DOWNLOAD_FILE` | `handleDownloadFile` (`PagesBrowser`) | `DataType.DOWNLOAD_FILE_PAYLOAD` | `downloadFilePayloadSchema` | Descargar un archivo generado desde memoria (`Blob` + `<a download>`) |

## Disposition Outputs (`outputs`)
| Signal | DataType | Schema | Description |
| :--- | :--- | :--- | :--- |
| `SignalType.DETECTED` | `DataType.CONTEXT` | `browserContextSchema` | Snapshot del navegador con User Agent y estado de red |
| `SignalType.SUITABILITY` | `DataType.SUITABILITY_RESULT` | `browserSuitabilityResultSchema` | Resultado estructurado (`compatible`, `tier: unsupported|cloud_minimal|recommended|hybrid_nano`, `missingRequired`, `degradedFeatures`, métricas reales) |
| `SignalType.ONLINE` | `DataType.CONNECTIVITY` | `connectivityPayloadSchema` | Notificación de conexión restablecida |
| `SignalType.OFFLINE` | `DataType.CONNECTIVITY` | `connectivityPayloadSchema` | Notificación de pérdida de conexión |
| `SignalType.HASH_CHANGED` | `DataType.HASH_CHANGED_PAYLOAD` | `hashChangedPayloadSchema` | Hash actual de página leído o emitido ante `hashchange` (`PagesBrowser`) |
| `SignalType.TEXT_COPIED` | `DataType.TEXT_COPIED_PAYLOAD` | `textCopiedPayloadSchema` | Confirmación de copia al portapapeles (`copied`, `requestId?`, `timestamp`) (`PagesBrowser`) |
| `SignalType.FILE_DOWNLOADED` | `DataType.FILE_DOWNLOADED_PAYLOAD` | `fileDownloadedPayloadSchema` | Confirmación de descarga de archivo (`downloaded`, `filename`, `requestId?`, `timestamp`) (`PagesBrowser`) |

## Body Schema (`bodySchema`)
- `bodySchema`: `{ context?: browserContextSchema, lastSuitability?: browserSuitabilityResultSchema, pendingHashChanged?: hashChangedPayloadSchema.nullable().optional(), pendingTextCopied?: textCopiedPayloadSchema.nullable().optional(), pendingFileDownloaded?: fileDownloadedPayloadSchema.nullable().optional() }`

## Scopes
- **`src/engine/index.mts` (`EngineBrowser`)**:
  - Se ejecuta en el Service Worker (`Engine`).
  - Al inervarse (`onInnervated`), invoca `ensureOffscreenDocument()` garantizando que el documento offscreen esté levantado (usando `__ALL_OFFSCREEN_REASONS__` compiladas en build con fallback `[DOM_SCRAPING]`), sin puente directo a `chrome.storage.session` (`AppUca` recibe conectividad vía `@onStorageChanged` desde `Communication`).
- **`src/engine/offscreen.mts` (`OffscreenBrowser`)**:
  - Se ejecuta en el documento offscreen con acceso total al DOM `window`.
  - Al inervarse (`onInnervated`), registra `attachNetworkListeners()` (`online`/`offline` en `WeakMap`, limpiados en `denervate()`) y pulsa directamente `browser.online` / `browser.offline` (`DataType.CONNECTIVITY`) en el bus UCA hacia `OffscreenAssistantUca`.
- **`src/pages/index.mts` (`PagesBrowser` + `Browser`)**:
  - Se ejecuta en páginas de extensión y popup con DOM activo (`ID: pages-browser`), preservando la exportación `Browser` para compatibilidad con consumidores existentes.
  - Al inervarse (`onInnervated`), registra el listener `window` `'hashchange'` en `WeakMap` (con limpieza idempotente en `onDenervated()` y `denervate()`), rastreando timestamp monotónico para garantizar emisión única en `@onDispositionPresent` (`pendingHashChanged`, `pendingTextCopied`, `pendingFileDownloaded`) limpiando slots hermanos mediante `buildClearedPagesPendingSlotsPatch()`.

## Schemas
- `detectPayloadSchema`: `z.object({}).passthrough()`
- `userAgentInfoSchema`: `{ raw, browser: { name, version, major }, os: { name, version }, device: { type, mobile }, engine: { name, version }, brands }`
- `browserContextSchema`: `{ online, userAgent, navigator, window, viewport, location }`
- `connectivityPayloadSchema`: `{ online: boolean, timestamp: number }`
- `readHashPayloadSchema`: `{ reason?: string }`
- `replaceHashPayloadSchema`: `{ hash: string }`
- `copyTextPayloadSchema`: `{ text: string, requestId?: string }`
- `downloadFilePayloadSchema`: `{ filename: string, content: string, mimeType?: string, requestId?: string }`
- `hashChangedPayloadSchema`: `{ hash: string, timestamp: number }`
- `textCopiedPayloadSchema`: `{ copied: boolean, requestId?: string, timestamp: number }`
- `fileDownloadedPayloadSchema`: `{ downloaded: boolean, filename: string, requestId?: string, timestamp: number }`
