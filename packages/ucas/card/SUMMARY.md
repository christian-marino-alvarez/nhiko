# Card (`@nhiko/uca-card`)

- **Kind**: UCA (`Uca<Body>`)
- **ID**: `card`
- **Source Files**: `src/constants.mts`, `src/pages/index.mts`, `src/schema.mts`, `src/types.mts`
- **Purpose**: Contenedor de superficie tonal autónoma que encapsula una unidad temática coherente de información, métricas y controles interactivos relacionados
- **AIM**: Proporcionar una tarjeta Material Design 3 con elevación sutil (surfaceContainerHigh, shape: medium, outline: subtle y spacing: medium) que actúa como contenedor estructural sin content directo, agrupando en su interior componentes hijos (heading, paragraph, status, progress, list o controles) con clara jerarquía visual y funcional
- **Cataloged Children (`catalog()`)**: Css (`@nhiko/capability-css`), Material (`@nhiko/capability-material`), WebComponent (`@nhiko/capability-web-component`)

## Signal Contract (`SignalType`)
- `SignalType.RENDER` = `"card.render"`
- `SignalType.UPDATE` = `"card.update"`
- `SignalType.REMOVE` = `"card.remove"`
- `SignalType.CREATED` = `"card.created"`
- `SignalType.UPDATED` = `"card.updated"`
- `SignalType.REMOVED` = `"card.removed"`
- `SignalType.EVENT` = `"card.event"`
- `SignalType.ERROR` = `"card.error"`

## Disposition Inputs (`inputs`)
| Signal | Handler | DataType | Schema | Description |
| :--- | :--- | :--- | :--- | :--- |
| `DispositionSignal.UPDATED` | `handleUpdated` | `DataType.BODY` | `bodySchema` | Continuar el flujo reactivo de la tarjeta tras actualizar su disposición |
| `SignalType.RENDER` | `handleRender` | `DataType.BODY` | `bodySchema` | Materializar la tarjeta en el DOM aplicando su contenido y cualidades visuales |
| `SignalType.UPDATE` | `handleUpdate` | `DataType.BODY` | `bodySchema` | Actualizar el contenido o las cualidades visuales de la tarjeta |
| `SignalType.REMOVE` | `handleRemove` | `DataType.BODY` | `bodySchema` | Eliminar la tarjeta y sus estilos asociados del DOM |
| `WebComponentSignalType.RENDERED` | `handleWebComponentRendered` | `DataType.BODY` | `bodySchema` | Confirmación de elemento de tarjeta renderizado en el DOM |
| `WebComponentSignalType.UPDATED` | `handleWebComponentModified` | `DataType.BODY` | `bodySchema` | Confirmación de elemento de tarjeta actualizado en el DOM |
| `WebComponentSignalType.REMOVED` | `handleWebComponentRemoved` | `DataType.BODY` | `bodySchema` | Confirmación de elemento de tarjeta eliminado del DOM |
| `WebComponentSignalType.EVENT` | `handleWebComponentEvent` | `DataType.EVENT_CONTEXT` | `eventContextSchema` | Evento de interacción capturado desde la tarjeta |
| `WebComponentSignalType.ERROR` | `handleWebComponentError` | `DataType.ERROR` | `errorSchema` | Error emitido por la capacidad de componente web |
| `MaterialSignalType.RESOLVED` | `handleMaterialResolved` | `DataType.BODY` | `bodySchema` | Cualidades de Material Design 3 resueltas para el componente |
| `MaterialSignalType.ERROR` | `handleMaterialError` | `DataType.ERROR` | `errorSchema` | Error emitido por la capacidad de Material Design 3 |
| `CssSignalType.MOUNTED` | `handleCssMounted` | `DataType.BODY` | `bodySchema` | Confirmación de hoja raíz de tokens CSS montada en el documento |
| `CssSignalType.RESOLVED` | `handleCssResolved` | `DataType.BODY` | `bodySchema` | Cualidades de dominio traducidas a declaraciones y regla CSS |
| `CssSignalType.APPLIED` | `handleCssApplied` | `DataType.BODY` | `bodySchema` | Confirmación de regla CSS aplicada a la tarjeta en el DOM |
| `CssSignalType.REMOVED` | `handleCssRemoved` | `DataType.BODY` | `bodySchema` | Confirmación de reglas CSS retiradas de la tarjeta en el DOM |
| `CssSignalType.ERROR` | `handleCssError` | `DataType.ERROR` | `errorSchema` | Error emitido por la capacidad de estilos CSS |

## Disposition Outputs (`outputs`)
| Signal | DataType | Schema | Description |
| :--- | :--- | :--- | :--- |
| `SignalType.CREATED` | `DataType.BODY` | `bodySchema` | Tarjeta creada y estilizada en el DOM |
| `SignalType.UPDATED` | `DataType.BODY` | `bodySchema` | Tarjeta actualizada en el DOM |
| `SignalType.REMOVED` | `DataType.BODY` | `bodySchema` | Tarjeta eliminada del DOM |
| `SignalType.EVENT` | `DataType.EVENT_CONTEXT` | `eventContextSchema` | Evento de interacción emitido desde la tarjeta |
| `SignalType.ERROR` | `DataType.ERROR` | `errorSchema` | Error emitido durante la operación de la tarjeta |

## Body Schema (`bodySchema`) & Payload Schemas
- `purpose`: `z.string().optional()`
- `intention`: `z.string().optional()`
- `id`: `z.string().optional()`
- `context`: `z.string().optional()`
- `elementId`: `z.string().optional()`
- `parentTo`: `z.string().optional()`
- `title`: `z.string().optional()`
- `subtitle`: `z.string().optional()`
- `content`: `z.string().optional()`
- `media`: `z.string().optional()`
- `variant`: `cardVariantSchema.optional()`
- `interactive`: `z.boolean().optional()`
- `disabled`: `z.boolean().optional()`
- `qualities`: `qualitiesSchema`
- `events`: `z.array(z.string()).optional()`
- `source`: `z.string().optional()`
- **Additional Schemas**: `qualitiesSchema`, `cardVariantSchema`, `eventContextSchema`, `errorSchema`

## Mandatory Invariants
- **1 Handler = 1 Pulse**: Every `handle*` method must emit at most one `this.pulse(...)` (or `this.updateDisposition(...)`, chaining the next pulse via `@onDispositionPresent` on semantic `pendingCssMount`, `pendingMaterialResolve`, and `pendingCssApplied` slots with zero `*EventId` counters and explicit `null` sibling clearing).
- **Single Return**: Every method/function must have at most one `return` statement at the end.
