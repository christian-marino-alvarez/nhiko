# Toggle (`@nhiko/uca-toggle`)

- **Kind**: UCA (`Uca<Body>`)
- **ID**: `toggle`
- **Source Files**: `src/constants.mts`, `src/index.mts`, `src/schema.mts`, `src/types.mts`
- **Purpose**: Unidad autónoma de conmutación binaria que alterna y refleja estados booleanos de activación o preferencia del usuario
- **AIM**: Materializar un control de activación booleana en Material Design 3 con estado inicial en value (true/false), nombre accesible obligatorio en label y agrupado junto a un componente textual descriptivo (paragraph) dentro de un box en fila para que el usuario identifique claramente qué opción está conmutando
- **Cataloged Children (`catalog()`)**: Css (`@nhiko/capability-css`), Material (`@nhiko/capability-material`), WebComponent (`@nhiko/capability-web-component`)

## Signal Contract (`SignalType`)
- `SignalType.RENDER` = `"toggle.render"`
- `SignalType.UPDATE` = `"toggle.update"`
- `SignalType.REMOVE` = `"toggle.remove"`
- `SignalType.CREATED` = `"toggle.created"`
- `SignalType.UPDATED` = `"toggle.updated"`
- `SignalType.REMOVED` = `"toggle.removed"`
- `SignalType.EVENT` = `"toggle.event"`
- `SignalType.ERROR` = `"toggle.error"`

## Disposition Inputs (`inputs`)
| Signal | Handler | DataType | Schema | Description |
| :--- | :--- | :--- | :--- | :--- |
| `DispositionSignal.UPDATED` | `handleUpdated` | `DataType.BODY` | `bodySchema` | Continuar el flujo reactivo del control de conmutación tras actualizar su disposición |
| `SignalType.RENDER` | `handleRender` | `DataType.BODY` | `bodySchema` | Materializar el control de conmutación en el DOM aplicando su estado booleano y cualidades visuales |
| `SignalType.UPDATE` | `handleUpdate` | `DataType.BODY` | `bodySchema` | Actualizar el estado booleano o las cualidades visuales del control de conmutación |
| `SignalType.REMOVE` | `handleRemove` | `DataType.BODY` | `bodySchema` | Eliminar el control de conmutación y sus estilos asociados del DOM |
| `WebComponentSignalType.RENDERED` | `handleWebComponentRendered` | `DataType.BODY` | `bodySchema` | Confirmación de elemento de conmutación renderizado en el DOM |
| `WebComponentSignalType.UPDATED` | `handleWebComponentModified` | `DataType.BODY` | `bodySchema` | Confirmación de elemento de conmutación actualizado en el DOM |
| `WebComponentSignalType.REMOVED` | `handleWebComponentRemoved` | `DataType.BODY` | `bodySchema` | Confirmación de elemento de conmutación eliminado del DOM |
| `WebComponentSignalType.EVENT` | `handleWebComponentEvent` | `DataType.EVENT_CONTEXT` | `eventContextSchema` | Evento de interacción capturado desde el control de conmutación |
| `WebComponentSignalType.ERROR` | `handleWebComponentError` | `DataType.ERROR` | `errorSchema` | Error emitido por la capacidad de componente web |
| `MaterialSignalType.RESOLVED` | `handleMaterialResolved` | `DataType.BODY` | `bodySchema` | Cualidades visuales Material Design 3 resueltas para el control de conmutación |
| `MaterialSignalType.ERROR` | `handleMaterialError` | `DataType.ERROR` | `errorSchema` | Error emitido por la capacidad de diseño Material |
| `CssSignalType.MOUNTED` | `handleCssMounted` | `DataType.BODY` | `bodySchema` | Confirmación de hoja raíz de tokens CSS montada en el documento |
| `CssSignalType.RESOLVED` | `handleCssResolved` | `DataType.BODY` | `bodySchema` | Cualidades de dominio traducidas a declaraciones y regla CSS |
| `CssSignalType.APPLIED` | `handleCssApplied` | `DataType.BODY` | `bodySchema` | Confirmación de regla CSS aplicada al control de conmutación en el DOM |
| `CssSignalType.REMOVED` | `handleCssRemoved` | `DataType.BODY` | `bodySchema` | Confirmación de reglas CSS retiradas del control de conmutación en el DOM |
| `CssSignalType.ERROR` | `handleCssError` | `DataType.ERROR` | `errorSchema` | Error emitido por la capacidad de estilos CSS |

## Disposition Outputs (`outputs`)
| Signal | DataType | Schema | Description |
| :--- | :--- | :--- | :--- |
| `SignalType.CREATED` | `DataType.BODY` | `bodySchema` | Control de conmutación creado y estilizado en el DOM |
| `SignalType.UPDATED` | `DataType.BODY` | `bodySchema` | Control de conmutación actualizado en el DOM |
| `SignalType.REMOVED` | `DataType.BODY` | `bodySchema` | Control de conmutación eliminado del DOM |
| `SignalType.EVENT` | `DataType.EVENT_CONTEXT` | `eventContextSchema` | Evento de interacción emitido desde el control de conmutación |
| `SignalType.ERROR` | `DataType.ERROR` | `errorSchema` | Error emitido durante la operación del control de conmutación |

## Body Schema (`bodySchema`) & Payload Schemas
- `purpose`: `z.string().optional()`
- `intention`: `z.string().optional()`
- `id`: `z.string().optional()`
- `context`: `z.string().optional()`
- `elementId`: `z.string().optional()`
- `parentTo`: `z.string().optional()`
- `name`: `z.string().optional()`
- `action`: `z.string().optional()`
- `label`: `z.string().optional()`
- `value`: `z.boolean().optional()`
- `disabled`: `z.boolean().optional()`
- `required`: `z.boolean().optional()`
- `variant`: `toggleVariantSchema.optional()`
- `qualities`: `qualitiesSchema`
- `events`: `z.array(z.string()).optional()`
- `source`: `z.string().optional()`
- **Additional Schemas**: `qualitiesSchema`, `toggleVariantSchema`, `eventContextSchema`, `errorSchema`

## Mandatory Invariants
- **1 Handler = 1 Pulse**: Every `handle*` method must emit at most one `this.pulse(...)` (or `this.updateDispositionBody(...)`, chaining the next pulse in `handleUpdated`).
- **Single Return**: Every method/function must have at most one `return` statement at the end.
