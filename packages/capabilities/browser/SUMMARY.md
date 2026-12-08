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

## Data Types (`DataType`)
- `DataType.DETECT_PAYLOAD` = `"browser.detect.payload"`
- `DataType.CHECK_SUITABILITY_PAYLOAD` = `"browser.check-suitability.payload"`
- `DataType.CONTEXT` = `"browser.context"`
- `DataType.SUITABILITY_RESULT` = `"browser.suitability.result"`
- `DataType.CONNECTIVITY` = `"browser.connectivity"`

## Disposition Inputs (`inputs`)
| Signal | Handler | DataType | Schema | Description |
| :--- | :--- | :--- | :--- | :--- |
| `SignalType.DETECT` | `handleDetect` | `DataType.DETECT_PAYLOAD` | `detectPayloadSchema` | Solicitar snapshot del navegador |
| `SignalType.CHECK_SUITABILITY` | `handleCheckSuitability` | `DataType.CHECK_SUITABILITY_PAYLOAD` | `checkSuitabilityPayloadSchema` | Sonda real asíncrona de Chrome >= 116, `storage.estimate()`, WebGPU, WASM SIMD, AudioWorklet, SpeechRecognition, Document PiP, IndexedDB, Cache API y `LanguageModel` |

## Disposition Outputs (`outputs`)
| Signal | DataType | Schema | Description |
| :--- | :--- | :--- | :--- |
| `SignalType.DETECTED` | `DataType.CONTEXT` | `browserContextSchema` | Snapshot del navegador con User Agent y estado de red |
| `SignalType.SUITABILITY` | `DataType.SUITABILITY_RESULT` | `browserSuitabilityResultSchema` | Resultado estructurado (`compatible`, `tier: unsupported|cloud_minimal|recommended|hybrid_nano`, `missingRequired`, `degradedFeatures`, métricas reales) |
| `SignalType.ONLINE` | `DataType.CONNECTIVITY` | `connectivityPayloadSchema` | Notificación de conexión restablecida |
| `SignalType.OFFLINE` | `DataType.CONNECTIVITY` | `connectivityPayloadSchema` | Notificación de pérdida de conexión |

## Body Schema (`bodySchema`)
- `bodySchema`: `{ context?: browserContextSchema, lastSuitability?: browserSuitabilityResultSchema }`

## Scopes
- **`src/engine/index.mts` (`EngineBrowser`)**:
  - Se ejecuta en el Service Worker (`Engine`).
  - Al inervarse (`onInnervated`), invoca `ensureOffscreenDocument()` garantizando que el documento offscreen esté levantado (usando `__ALL_OFFSCREEN_REASONS__` compiladas en build con fallback `[DOM_SCRAPING]`), sin puente directo a `chrome.storage.session` (`AppUca` recibe conectividad vía `@onStorageChanged` desde `Communication`).
- **`src/engine/offscreen.mts` (`OffscreenBrowser`)**:
  - Se ejecuta en el documento offscreen con acceso total al DOM `window`.
  - Al inervarse (`onInnervated`), registra `attachNetworkListeners()` (`online`/`offline` en `WeakMap`, limpiados en `denervate()`) y pulsa directamente `browser.online` / `browser.offline` (`DataType.CONNECTIVITY`) en el bus UCA hacia `OffscreenAssistantUca`.
- **`src/pages/index.mts`**:
  - Se ejecuta en páginas de extensión y popup con DOM activo.

## Schemas
- `detectPayloadSchema`: `z.object({}).passthrough()`
- `userAgentInfoSchema`: `{ raw, browser: { name, version, major }, os: { name, version }, device: { type, mobile }, engine: { name, version }, brands }`
- `browserContextSchema`: `{ online, userAgent, navigator, window, viewport, location }`
- `connectivityPayloadSchema`: `{ online: boolean, timestamp: number }`
