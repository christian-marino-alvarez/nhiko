# Action (`@nhiko/uca-action`)

- **Kind**: UCA (`Uca<Body>`)
- **ID**: `action`
- **Source Files**: `src/constants.mts`, `src/pages/index.mts`, `src/schema.mts`, `src/types.mts`
- **Purpose**: Unidad disparadora interactiva autónoma que ejecuta comandos, mutaciones reactivas o intenciones operativas del usuario sobre el sistema
- **AIM**: Materializar un botón de acción con forma de píldora completa (shape: full), superficie elevada y contorno sutil en Material Design 3, proporcionando una experiencia de disparo clara e inmediata mediante un verbo de acción explícito en content
- **Cataloged Children (`catalog()`)**: Css (`@nhiko/capability-css`), Material (`@nhiko/capability-material`), WebComponent (`@nhiko/capability-web-component`)

## Signal Contract (`SignalType`)
- `SignalType.RENDER` = `"action.render"`
- `SignalType.UPDATE` = `"action.update"`
- `SignalType.REMOVE` = `"action.remove"`
- `SignalType.CREATED` = `"action.created"`
- `SignalType.UPDATED` = `"action.updated"`
- `SignalType.REMOVED` = `"action.removed"`
- `SignalType.EVENT` = `"action.event"`
- `SignalType.ERROR` = `"action.error"`

## Disposition Inputs (`inputs`)
| Signal | Handler | DataType | Schema | Description |
| :--- | :--- | :--- | :--- | :--- |
| `DispositionSignal.UPDATED` | `handleUpdated` | `DataType.BODY` | `bodySchema` | Continuar el flujo reactivo del control de acción tras actualizar su disposición |
| `SignalType.RENDER` | `handleRender` | `DataType.BODY` | `bodySchema` | Materializar el control de acción en el DOM aplicando su etiqueta y cualidades visuales |
| `SignalType.UPDATE` | `handleUpdate` | `DataType.BODY` | `bodySchema` | Actualizar la etiqueta, estado o cualidades visuales del control de acción |
| `SignalType.REMOVE` | `handleRemove` | `DataType.BODY` | `bodySchema` | Eliminar el control de acción y sus estilos asociados del DOM |
| `WebComponentSignalType.RENDERED` | `handleWebComponentRendered` | `DataType.BODY` | `bodySchema` | Confirmación de elemento de acción renderizado en el DOM |
| `WebComponentSignalType.UPDATED` | `handleWebComponentModified` | `DataType.BODY` | `bodySchema` | Confirmación de elemento de acción actualizado en el DOM |
| `WebComponentSignalType.REMOVED` | `handleWebComponentRemoved` | `DataType.BODY` | `bodySchema` | Confirmación de elemento de acción eliminado del DOM |
| `WebComponentSignalType.EVENT` | `handleWebComponentEvent` | `DataType.EVENT_CONTEXT` | `eventContextSchema` | Evento de interacción capturado desde el control de acción |
| `WebComponentSignalType.ERROR` | `handleWebComponentError` | `DataType.ERROR` | `errorSchema` | Error emitido por la capacidad de componente web |
| `MaterialSignalType.RESOLVED` | `handleMaterialResolved` | `DataType.BODY` | `bodySchema` | Cualidades de Material Design 3 resueltas para el componente |
| `MaterialSignalType.ERROR` | `handleMaterialError` | `DataType.ERROR` | `errorSchema` | Error emitido por la capacidad de Material Design 3 |
| `CssSignalType.MOUNTED` | `handleCssMounted` | `DataType.BODY` | `bodySchema` | Confirmación de hoja raíz de tokens CSS montada en el documento |
| `CssSignalType.RESOLVED` | `handleCssResolved` | `DataType.BODY` | `bodySchema` | Cualidades de dominio traducidas a declaraciones y regla CSS |
| `CssSignalType.APPLIED` | `handleCssApplied` | `DataType.BODY` | `bodySchema` | Confirmación de regla CSS aplicada al control de acción en el DOM |
| `CssSignalType.REMOVED` | `handleCssRemoved` | `DataType.BODY` | `bodySchema` | Confirmación de reglas CSS retiradas del control de acción en el DOM |
| `CssSignalType.ERROR` | `handleCssError` | `DataType.ERROR` | `errorSchema` | Error emitido por la capacidad de estilos CSS |

## Disposition Outputs (`outputs`)
| Signal | DataType | Schema | Description |
| :--- | :--- | :--- | :--- |
| `SignalType.CREATED` | `DataType.BODY` | `bodySchema` | Control de acción creado y estilizado en el DOM |
| `SignalType.UPDATED` | `DataType.BODY` | `bodySchema` | Control de acción actualizado en el DOM |
| `SignalType.REMOVED` | `DataType.BODY` | `bodySchema` | Control de acción eliminado del DOM |
| `SignalType.EVENT` | `DataType.EVENT_CONTEXT` | `eventContextSchema` | Evento de interacción emitido desde el control de acción |
| `SignalType.ERROR` | `DataType.ERROR` | `errorSchema` | Error emitido durante la operación del control de acción |

## Body Schema (`bodySchema`) & Payload Schemas
- `purpose`: `z.string().optional()`
- `intention`: `z.string().optional()`
- `id`: `z.string().optional()`
- `context`: `z.string().optional()`
- `elementId`: `z.string().optional()`
- `parentTo`: `z.string().optional()`
- `label`: `z.string().optional()`
- `content`: `z.string().optional()`
- `text`: `z.string().optional()`
- `title`: `z.string().optional()`
- `action`: `z.string().optional()`
- `type`: `actionTypeSchema.optional()`
- `variant`: `actionVariantSchema.optional()`
- `icon`: `z.string().optional()`
- `iconPosition`: `iconPositionSchema.optional()`
- `disabled`: `z.boolean().optional()`
- `qualities`: `qualitiesSchema`
- `events`: `z.array(z.string()).optional()`
- `source`: `z.string().optional()`
- **Additional Schemas**: `qualitiesSchema`, `actionTypeSchema`, `actionVariantSchema`, `iconPositionSchema`, `eventContextSchema`, `errorSchema`

## Mandatory Invariants
- **1 Handler = 1 Pulse**: Every `handle*` method must emit at most one `this.pulse(...)` (or `this.updateDisposition(...)`, chaining the next pulse via `@onDispositionPresent` on semantic `pendingCssMount`, `pendingMaterialResolve`, and `pendingCssApplied` slots with zero `*EventId` counters and explicit `null` sibling clearing).
- **Single Return**: Every method/function must have at most one `return` statement at the end.
