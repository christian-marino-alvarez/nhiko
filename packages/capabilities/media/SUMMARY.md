# Media (`@nhiko/capability-media`)

- **Kind**: Capability (`Capability<MediaBody>`)
- **ID**: `media`
- **Package**: `@nhiko/capability-media`
- **Source Files**: `src/base.mts`, `src/pages/index.mts`, `src/engine/offscreen.mts`, `src/schema.mts`, `src/types.mts`, `src/constants.mts`
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.4`
- **AIM**: Gestionar el hardware multimedia del navegador (permisos de audio/video, enumeración de dispositivos y selección)
- **Invariants**:
  - **1 Handler = 1 Pulse**: Cada handler emite estrictamente un único pulso hacia el bus (`SignalType.STATUS`, `SignalType.DEVICES`, `SignalType.SELECTED`, etc.). Se erradican dobles emisiones causadas por llamadas redundantes a `updateDisposition` en la Capability.
  - **Single Return**: Todos los métodos de la Capability siguen la regla de salida única sin bifurcaciones con retornos tempranos (`return;`).
  - **Early Enumeration**: `onReady` y `handleQuery` enumeran dispositivos de audio de forma preventiva mediante `navigator.mediaDevices.enumerateDevices()` sin requerir permisos previos, proveyendo al selector de dispositivos la lista inicial con identificadores y etiquetas de sistema.
  - **Sub-process Decomposition**: `handleRequest` orquesta subprocesos modulares especializados con responsabilidad única:
    - `isUserMediaSupported()`: Detección limpia de soporte de API nativa en el entorno.
    - `resolveRequestConstraints(payload)`: Normalización de constraints de medios (`audio`/`video`), deduciendo flags `hasAudio` y `hasVideo`.
    - `resolveKindFilter(hasAudio, hasVideo)`: Resolución dinámica del filtro de enumeración (`'audio'`, `'video'` o `'all'`).
    - `requestDeviceAccess(constraints, kindFilter)`: Invocación de `getUserMedia` (audio y/o video), liberación inmediata de tracks y enumeración de periféricos según el medio solicitado.
    - `releaseMediaStream(stream)`: Detención y descarte seguro de tracks para no retener el hardware.
    - `executeMediaRequest(payload)`: Composición del estado final `MediaStatus` (`audio?: granted | denied`, `video?: granted | denied`) con blindaje de errores.
    - `queryPermission(name)`: Consulta no intrusiva de permisos mediante Permissions API (`microphone` o `camera`).
  - **Lifecycle Symmetrical Cleanup**: En `onInnervated()` se registra el listener nativo de `devicechange` mediante una referencia estable (`this.onDeviceChange`), y se desuscribe limpiamente en `onDenervated()` para evitar fugas de memoria.

## Signal Contract (`SignalType`)
- `SignalType.QUERY` = `"media.query"`
- `SignalType.REQUEST` = `"media.request"`
- `SignalType.LIST_DEVICES` = `"media.list-devices"`
- `SignalType.SELECT_DEVICE` = `"media.select-device"`
- `SignalType.STATUS` = `"media.status"`
- `SignalType.DEVICES` = `"media.devices"`
- `SignalType.SELECTED` = `"media.selected"`
- `SignalType.DEVICE_CHANGED` = `"media.device-changed"`
- `SignalType.ERROR` = `"media.error"`

## Data Types (`DataType`)
- `DataType.BODY` = `"media::body"`
- `DataType.QUERY_PAYLOAD` = `"media::query.payload"`
- `DataType.REQUEST_PAYLOAD` = `"media::request.payload"`
- `DataType.SELECT_PAYLOAD` = `"media::select.payload"`
- `DataType.STATUS` = `"media::status"`
- `DataType.DEVICES` = `"media::devices"`
- `DataType.SELECTED` = `"media::selected"`
- `DataType.ERROR` = `"media::error"`

## Disposition Inputs (`inputs`)
| Signal | Handler | DataType | Schema | Description |
| :--- | :--- | :--- | :--- | :--- |
| `SignalType.QUERY` | `handleQuery` | `DataType.QUERY_PAYLOAD` | `mediaQueryPayloadSchema` | Consultar estado de permisos de audio/video y enumerar dispositivos si ya fueron concedidos |
| `SignalType.REQUEST` | `handleRequest` | `DataType.REQUEST_PAYLOAD` | `mediaRequestPayloadSchema` | Solicitar al navegador autorización de captura de micrófono/cámara y enumerar dispositivos concedidos |
| `SignalType.LIST_DEVICES` | `handleListDevices` | `DataType.BODY` | `bodySchema` | Enumerar dispositivos multimedia del sistema |
| `SignalType.SELECT_DEVICE` | `handleSelectDevice` | `DataType.SELECT_PAYLOAD` | `mediaSelectPayloadSchema` | Seleccionar un dispositivo de audio o video preferido |

## Disposition Outputs (`outputs`)
| Signal | DataType | Schema | Description |
| :--- | :--- | :--- | :--- |
| `SignalType.STATUS` | `DataType.STATUS` | `mediaStatusSchema` | Estado de permisos de medios (granted, prompt, denied) y lista de dispositivos si están disponibles |
| `SignalType.DEVICES` | `DataType.DEVICES` | `z.array(mediaDeviceSchema)` | Lista de dispositivos de audio o video disponibles |
| `SignalType.SELECTED` | `DataType.SELECTED` | `mediaSelectPayloadSchema` | Dispositivo preferido seleccionado |
| `SignalType.DEVICE_CHANGED` | `DataType.BODY` | `bodySchema` | Notificación de cambio en los dispositivos conectados al sistema |
| `SignalType.ERROR` | `DataType.ERROR` | `errorSchema` | Error ocurrido al interactuar con el hardware multimedia |

## Body Schema (`bodySchema`)
- `status`: `mediaStatusSchema.optional()`
- `devices`: `z.array(mediaDeviceSchema).optional()`
- `selectedAudioDeviceId`: `z.string().optional()`
- `selectedVideoDeviceId`: `z.string().optional()`
- `lastError`: `z.string().optional()`

## Scopes
- **`src/pages/index.mts` (`PageMedia`)**:
  - Se ejecuta en páginas de extensión (`app/pages/index.html`).
  - Utiliza `navigator.permissions.query({ name: 'microphone' })` para validar el estado de autorización sin forzar modales molestos.
  - Al recibir `media.request`, invoca `navigator.mediaDevices.getUserMedia(constraints)` bajo gesto de usuario, detiene inmediatamente los tracks temporales y enumera los dispositivos con sus etiquetas reales (`MediaDevice.label`).
  - Escucha reactiva a `navigator.mediaDevices.addEventListener('devicechange')` emitiendo `media.device-changed` cuando se conectan o desconectan periféricos de audio.
- **`src/engine/offscreen.mts` (`OffscreenMedia`)**:
  - Se ejecuta en el documento Offscreen (`app/offscreen/index.html`) con las razones `['USER_MEDIA']`.
  - Proporciona acceso a hardware multimedia (`getUserMedia`, `enumerateDevices`) dentro del contexto de fondo aislado para síntesis y captura de audio continua.

