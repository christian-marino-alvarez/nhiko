# DocumentPip (`@nhiko/capability-document-pip`)

- **Kind**: Capability (`Capability<Body>`)
- **ID**: `document-pip`
- **Source Files**: `src/constants.mts`, `src/index.mts`, `src/schema.mts`, `src/types.mts`
- **AIM**: Mostrar la ventana flotante Document Picture-in-Picture de Nhiko con el logotipo oficial, el estado en la esquina superior derecha y la conversación en texto debajo.

## Signal Contract (`SignalType`)
- `SignalType.OPEN` = `"document-pip.open"`
- `SignalType.UPDATE` = `"document-pip.update"`
- `SignalType.CLOSE` = `"document-pip.close"`
- `SignalType.OPENED` = `"document-pip.opened"`
- `SignalType.UPDATED` = `"document-pip.updated"`
- `SignalType.CLOSED` = `"document-pip.closed"`

## Disposition Inputs (`inputs`)
| Signal | Handler | DataType | Schema | Description |
| :--- | :--- | :--- | :--- | :--- |
| `SignalType.OPEN` | `handleOpen` | `DataType.OPEN_PAYLOAD` | `openPayloadSchema` | Abrir la ventana flotante Document PiP donde se muestra el texto del usuario y las respuestas de Nhiko (speakText) |
| `SignalType.UPDATE` | `handleUpdate` | `DataType.UPDATE_PAYLOAD` | `updatePayloadSchema` | Actualizar en la ventana Document PiP el modo, el texto del usuario (userText), la respuesta de Nhiko (speakText) y sus acciones |
| `SignalType.CLOSE` | `handleClose` | `DataType.CLOSE_PAYLOAD` | `closePayloadSchema` | Cerrar la ventana flotante Document PiP |

## Disposition Outputs (`outputs`)
| Signal | DataType | Schema | Description |
| :--- | :--- | :--- | :--- |
| `SignalType.OPENED` | `DataType.STATE_PAYLOAD` | `statePayloadSchema` | Confirmación de que la ventana Document PiP de Nhiko está abierta junto con el `deviceId` del micrófono autorizado en la página |
| `SignalType.UPDATED` | `DataType.STATE_PAYLOAD` | `statePayloadSchema` | Confirmación de que el texto del usuario y la respuesta de Nhiko se han actualizado en Document PiP |
| `SignalType.CLOSED` | `DataType.STATE_PAYLOAD` | `statePayloadSchema` | Notificación de que la ventana Document PiP se ha cerrado |

## Body Schema (`bodySchema`) & Payload Schemas
- `id`: `z.string().optional()`
- `context`: `z.string().optional()`
- `active`: `z.boolean().optional()`
- `mode`: `oscillatorModeSchema.optional()`
- `userText`: `z.string().optional()`
- `speakText`: `z.string().optional()`
- `caption`: `z.string().optional()`
- `actions`: `z.array(pipActionSchema).optional()`
- **Additional Schemas**: `oscillatorModeSchema`, `pipActionSchema`, `openPayloadSchema`, `updatePayloadSchema`, `closePayloadSchema`, `statePayloadSchema`

## Mandatory Invariants
- **1 Handler = 1 Pulse**: Every `handle*` method must emit at most one `this.pulse(...)` (or `this.updateDispositionBody(...)`, chaining the next pulse in `handleUpdated`).
- **Single Return**: Every method/function must have at most one `return` statement at the end.
