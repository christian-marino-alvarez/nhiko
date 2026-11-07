# Browser (`@nhiko/capability-browser`)

- **Kind**: Capability (`Capability<Body>`)
- **ID**: `browser`
- **Package**: `@nhiko/capability-browser`
- **Source Files**: `src/index.mts`, `src/schema.mts`, `src/types.mts`, `src/constants.mts`, `src/engine/index.mts`, `src/engine/offscreen.mts`, `src/pages/index.mts`, `src/shard/index.mts`
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.4`
- **AIM**: Detectar el entorno de la página, Service Worker, conectividad y user agent con soporte autónomo de Offscreen para el Service Worker

## Signal Contract (`SignalType`)
- `SignalType.DETECT` = `"browser.detect"`
- `SignalType.DETECTED` = `"browser.detected"`
- `SignalType.ONLINE` = `"browser.online"`
- `SignalType.OFFLINE` = `"browser.offline"`

## Data Types (`DataType`)
- `DataType.DETECT_PAYLOAD` = `"browser.detect.payload"`
- `DataType.CONTEXT` = `"browser.context"`
- `DataType.CONNECTIVITY` = `"browser.connectivity"`

## Disposition Inputs (`inputs`)
| Signal | Handler | DataType | Schema | Description |
| :--- | :--- | :--- | :--- | :--- |
| `SignalType.DETECT` | `handleDetect` | `DataType.DETECT_PAYLOAD` | `detectPayloadSchema` | Solicitar snapshot del navegador |

## Disposition Outputs (`outputs`)
| Signal | DataType | Schema | Description |
| :--- | :--- | :--- | :--- |
| `SignalType.DETECTED` | `DataType.CONTEXT` | `browserContextSchema` | Snapshot del navegador con User Agent y estado de red |
| `SignalType.ONLINE` | `DataType.CONNECTIVITY` | `connectivityPayloadSchema` | Notificación de conexión restablecida |
| `SignalType.OFFLINE` | `DataType.CONNECTIVITY` | `connectivityPayloadSchema` | Notificación de pérdida de conexión |

## Body Schema (`bodySchema`)
- `context`: `browserContextSchema.optional()`

## Scopes
- **`scopes/engine.mts` (`EngineBrowser`)**:
  - Se ejecuta en el Service Worker (`Engine`).
  - Al inervarse (`onInnervated`), invoca `ensureOffscreenDocument()` garantizando que el documento offscreen esté levantado (usando las razones compiladas en build).
  - Escucha el almacenamiento de sesión (`chrome.storage.session`) en la clave `signal::browser.online`.
  - Cuando cambia la conectividad detectada por el documento offscreen, emite transparente y directamente `browser.online` o `browser.offline` a la UCA de Engine (`AppUca`), sin que ésta requiera código específico de offscreen.
- **`scopes/offscreen.mts` (`OffscreenBrowser`)**:
  - Se ejecuta en el documento offscreen con acceso total al DOM `window`.
  - Escucha `window.addEventListener('online')` y `window.addEventListener('offline')`.
  - Dispara y sincroniza el estado de red de inmediato.
- **`scopes/page.mts`**:
  - Se ejecuta en páginas de extensión y popup con DOM activo.
- **`scopes/shard.mts`**:
  - Se ejecuta en content scripts.

## Schemas
- `detectPayloadSchema`: `z.object({}).passthrough()`
- `userAgentInfoSchema`: `{ raw, browser: { name, version, major }, os: { name, version }, device: { type, mobile }, engine: { name, version }, brands }`
- `browserContextSchema`: `{ online, userAgent, navigator, window, viewport, location }`
- `connectivityPayloadSchema`: `{ online: boolean, timestamp: number }`
