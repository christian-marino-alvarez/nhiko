# Toast (`@nhiko/uca-toast`)

- **Kind**: UCA (`Uca<Body>`)
- **ID**: `toast`
- **Source Files**: `src/constants.mts`, `src/index.mts`, `src/schema.mts`, `src/types.mts`
- **Purpose**: Unidad transitoria autónoma de retroalimentación que comunica notificaciones breves, confirmaciones de mutación o alertas no bloqueantes
- **AIM**: Presentar una barra de aviso elevada en Material Design 3 (surfaceContainerHighest, elevation: level3, shape: medium) con mensaje claro en content y matiz semántico en tone, confirmando al usuario el resultado de una operación o evento reactivo
- **Cataloged Children (`catalog()`)**: Css (`@nhiko/capability-css`), Material (`@nhiko/capability-material`), WebComponent (`@nhiko/capability-web-component`)

## Signal Contract (`SignalType`)
- `SignalType.RENDER` = `"toast.render"`
- `SignalType.UPDATE` = `"toast.update"`
- `SignalType.REMOVE` = `"toast.remove"`
- `SignalType.CREATED` = `"toast.created"`
- `SignalType.UPDATED` = `"toast.updated"`
- `SignalType.REMOVED` = `"toast.removed"`
- `SignalType.EVENT` = `"toast.event"`
- `SignalType.ERROR` = `"toast.error"`

## Disposition Inputs (`inputs`)
| Signal | Handler | DataType | Schema | Description |
| :--- | :--- | :--- | :--- | :--- |
| `DispositionSignal.UPDATED` | `handleUpdated` | `DataType.BODY` | `bodySchema` | Continuar el flujo reactivo de la notificación emergente tras actualizar su disposición |
| `SignalType.RENDER` | `handleRender` | `DataType.BODY` | `bodySchema` | Materializar la notificación emergente en el DOM aplicando su mensaje y cualidades visuales |
| `SignalType.UPDATE` | `handleUpdate` | `DataType.BODY` | `bodySchema` | Actualizar el mensaje, tono o estado de la notificación emergente |
| `SignalType.REMOVE` | `handleRemove` | `DataType.BODY` | `bodySchema` | Descartar y eliminar la notificación emergente y sus estilos asociados del DOM |
| `WebComponentSignalType.RENDERED` | `handleWebComponentRendered` | `DataType.BODY` | `bodySchema` | Confirmación de elemento de notificación renderizado en el DOM |
| `WebComponentSignalType.UPDATED` | `handleWebComponentModified` | `DataType.BODY` | `bodySchema` | Confirmación de elemento de notificación actualizado en el DOM |
| `WebComponentSignalType.REMOVED` | `handleWebComponentRemoved` | `DataType.BODY` | `bodySchema` | Confirmación de elemento de notificación eliminado del DOM |
| `WebComponentSignalType.EVENT` | `handleWebComponentEvent` | `DataType.EVENT_CONTEXT` | `eventContextSchema` | Evento de interacción capturado desde la notificación emergente |
| `WebComponentSignalType.ERROR` | `handleWebComponentError` | `DataType.ERROR` | `errorSchema` | Error emitido por la capacidad de componente web |
| `MaterialSignalType.RESOLVED` | `handleMaterialResolved` | `DataType.BODY` | `bodySchema` | Cualidades de Material Design 3 resueltas para el componente |
| `MaterialSignalType.ERROR` | `handleMaterialError` | `DataType.ERROR` | `errorSchema` | Error emitido por la capacidad de Material Design 3 |
| `CssSignalType.MOUNTED` | `handleCssMounted` | `DataType.BODY` | `bodySchema` | Confirmación de hoja raíz de tokens CSS montada en el documento |
| `CssSignalType.RESOLVED` | `handleCssResolved` | `DataType.BODY` | `bodySchema` | Cualidades de dominio traducidas a declaraciones y regla CSS |
| `CssSignalType.APPLIED` | `handleCssApplied` | `DataType.BODY` | `bodySchema` | Confirmación de regla CSS aplicada a la notificación emergente en el DOM |
| `CssSignalType.REMOVED` | `handleCssRemoved` | `DataType.BODY` | `bodySchema` | Confirmación de reglas CSS retiradas de la notificación emergente en el DOM |
| `CssSignalType.ERROR` | `handleCssError` | `DataType.ERROR` | `errorSchema` | Error emitido por la capacidad de estilos CSS |

## Disposition Outputs (`outputs`)
| Signal | DataType | Schema | Description |
| :--- | :--- | :--- | :--- |
| `SignalType.CREATED` | `DataType.BODY` | `bodySchema` | Notificación emergente creada y estilizada en el DOM |
| `SignalType.UPDATED` | `DataType.BODY` | `bodySchema` | Notificación emergente actualizada en el DOM |
| `SignalType.REMOVED` | `DataType.BODY` | `bodySchema` | Notificación emergente eliminada del DOM |
| `SignalType.EVENT` | `DataType.EVENT_CONTEXT` | `eventContextSchema` | Evento de interacción emitido desde la notificación emergente |
| `SignalType.ERROR` | `DataType.ERROR` | `errorSchema` | Error emitido durante la operación de la notificación emergente |

## Body Schema (`bodySchema`) & Payload Schemas
- `purpose`: `z.string().optional()`
- `intention`: `z.string().optional()`
- `id`: `z.string().optional()`
- `context`: `z.string().optional()`
- `elementId`: `z.string().optional()`
- `parentTo`: `z.string().optional()`
- `content`: `z.string().optional()`
- `message`: `z.string().optional()`
- `actionLabel`: `z.string().optional()`
- `icon`: `z.string().optional()`
- `tone`: `toneSchema.optional()`
- `duration`: `z.number().int().positive().optional()`
- `open`: `z.boolean().optional()`
- `qualities`: `qualitiesSchema`
- `events`: `z.array(z.string()).optional()`
- `source`: `z.string().optional()`
- **Additional Schemas**: `qualitiesSchema`, `toneSchema`, `eventContextSchema`, `errorSchema`

## Mandatory Invariants
- **1 Handler = 1 Pulse**: Every `handle*` method must emit at most one `this.pulse(...)` (or `this.updateDispositionBody(...)`, chaining the next pulse in `handleUpdated`).
- **Single Return**: Every method/function must have at most one `return` statement at the end.
