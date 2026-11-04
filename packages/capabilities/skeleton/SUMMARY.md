# Skeleton (`@nhiko/capability-skeleton`)

- **Kind**: Capability (`Capability<Body>`)
- **ID**: `skeleton`
- **Source Files**: `src/constants.mts`, `src/index.mts`, `src/schema.mts`, `src/types.mts`
- **AIM**: Renderizar y gestionar marcadores visuales de carga (skeleton) a pantalla completa con el isotipo de Nhiko y texto localizado según el idioma del navegador durante la preparación e inferencia asíncrona

## Signal Contract (`SignalType`)
- `SignalType.MOUNT` = `"skeleton.mount"`
- `SignalType.SHOW` = `"skeleton.show"`
- `SignalType.REMOVE` = `"skeleton.remove"`
- `SignalType.MOUNTED` = `"skeleton.mounted"`
- `SignalType.SHOWN` = `"skeleton.shown"`
- `SignalType.REMOVED` = `"skeleton.removed"`
- `SignalType.ERROR` = `"skeleton.error"`

## Disposition Inputs (`inputs`)
| Signal | Handler | DataType | Schema | Description |
| :--- | :--- | :--- | :--- | :--- |
| `SignalType.MOUNT` | `handleMount` | `DataType.MOUNT_PAYLOAD` | `mountPayloadSchema` | Montar la hoja de estilos de animación del marcador visual de carga (skeleton) |
| `SignalType.SHOW` | `handleShow` | `DataType.SHOW_PAYLOAD` | `showPayloadSchema` | Renderizar marcador visual de carga (skeleton) en el contenedor objetivo |
| `SignalType.REMOVE` | `handleRemove` | `DataType.REMOVE_PAYLOAD` | `removePayloadSchema` | Retirar marcador visual de carga (skeleton) del contenedor objetivo |

## Disposition Outputs (`outputs`)
| Signal | DataType | Schema | Description |
| :--- | :--- | :--- | :--- |
| `SignalType.MOUNTED` | `DataType.MOUNTED_RESULT` | `mountedResultSchema` | Confirmación de hoja de estilos de skeleton montada en el documento |
| `SignalType.SHOWN` | `DataType.SHOWN_RESULT` | `shownResultSchema` | Confirmación de marcador visual de carga (skeleton) renderizado |
| `SignalType.REMOVED` | `DataType.REMOVED_RESULT` | `removedResultSchema` | Confirmación de marcador visual de carga (skeleton) retirado |
| `SignalType.ERROR` | `DataType.ERROR_RESULT` | `errorSchema` | Error emitido durante la gestión del skeleton |

## Body Schema (`bodySchema`) & Payload Schemas
- `id`: `z.string().min(1).optional()`
- `language`: `z.string().optional()`
- `text`: `z.string().optional()`
- **Additional Schemas**: `mountPayloadSchema`, `mountedResultSchema`, `showPayloadSchema`, `removePayloadSchema`, `dimensionsSchema`, `shownResultSchema`, `removedResultSchema`, `errorSchema`

## Mandatory Invariants
- **1 Handler = 1 Pulse**: Every `handle*` method must emit at most one `this.pulse(...)` (or `this.updateDispositionBody(...)`, chaining the next pulse in `handleUpdated`).
- **Single Return**: Every method/function must have at most one `return` statement at the end.
