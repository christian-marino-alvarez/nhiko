# Media (`@nhiko/capability-media`)

- **Kind**: Capability (`Capability<MediaBody>`)
- **ID**: `media`
- **Package**: `@nhiko/capability-media`
- **Source Files**: `src/index.mts`, `src/schema.mts`, `src/types.mts`, `src/constants.mts`, `src/pages/index.mts`
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.4`
- **AIM**: Gestionar el hardware multimedia del navegador (permisos de audio/video, enumeración de dispositivos y selección)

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

