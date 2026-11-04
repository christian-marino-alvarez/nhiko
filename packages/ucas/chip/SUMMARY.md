# Chip (`@nhiko/uca-chip`)

- **Kind**: UCA (`Uca<Body>`)
- **ID**: `chip`
- **Source Files**: `src/constants.mts`, `src/index.mts`, `src/schema.mts`, `src/types.mts`
- **Purpose**: Unidad interactiva compacta autónoma que representa un filtro seleccionable, faceta de contexto, atributo discreto o conmutador etiquetado
- **AIM**: Presentar una píldora compacta en Material Design 3 (shape: full, outline: subtle) con etiqueta visible obligatoria en content y estado de activación opcional en selected, permitiendo al usuario filtrar, conmutar modos o identificar facetas con retroalimentación visual inmediata
- **Cataloged Children (`catalog()`)**: Css (`@nhiko/capability-css`), Material (`@nhiko/capability-material`), WebComponent (`@nhiko/capability-web-component`)

## Signal Contract (`SignalType`)
- `SignalType.RENDER` = `"chip.render"`
- `SignalType.UPDATE` = `"chip.update"`
- `SignalType.REMOVE` = `"chip.remove"`
- `SignalType.CREATED` = `"chip.created"`
- `SignalType.UPDATED` = `"chip.updated"`
- `SignalType.REMOVED` = `"chip.removed"`
- `SignalType.EVENT` = `"chip.event"`
- `SignalType.ERROR` = `"chip.error"`

## Disposition Inputs (`inputs`)
| Signal | Handler | DataType | Schema | Description |
| :--- | :--- | :--- | :--- | :--- |
| `DispositionSignal.UPDATED` | `handleUpdated` | `DataType.BODY` | `bodySchema` | Continuar el flujo reactivo de la píldora tras actualizar su disposición |
| `SignalType.RENDER` | `handleRender` | `DataType.BODY` | `bodySchema` | Materializar la píldora interactiva en el DOM aplicando su etiqueta y cualidades visuales |
| `SignalType.UPDATE` | `handleUpdate` | `DataType.BODY` | `bodySchema` | Actualizar la etiqueta, estado de selección o cualidades visuales de la píldora |
| `SignalType.REMOVE` | `handleRemove` | `DataType.BODY` | `bodySchema` | Eliminar la píldora y sus estilos asociados del DOM |
| `WebComponentSignalType.RENDERED` | `handleWebComponentRendered` | `DataType.BODY` | `bodySchema` | Confirmación de elemento de píldora renderizado en el DOM |
| `WebComponentSignalType.UPDATED` | `handleWebComponentModified` | `DataType.BODY` | `bodySchema` | Confirmación de elemento de píldora actualizado en el DOM |
| `WebComponentSignalType.REMOVED` | `handleWebComponentRemoved` | `DataType.BODY` | `bodySchema` | Confirmación de elemento de píldora eliminado del DOM |
| `WebComponentSignalType.EVENT` | `handleWebComponentEvent` | `DataType.EVENT_CONTEXT` | `eventContextSchema` | Evento de interacción capturado desde la píldora |
| `WebComponentSignalType.ERROR` | `handleWebComponentError` | `DataType.ERROR` | `errorSchema` | Error emitido por la capacidad de componente web |
| `MaterialSignalType.RESOLVED` | `handleMaterialResolved` | `DataType.BODY` | `bodySchema` | Cualidades de Material Design 3 resueltas para el componente |
| `MaterialSignalType.ERROR` | `handleMaterialError` | `DataType.ERROR` | `errorSchema` | Error emitido por la capacidad de Material Design 3 |
| `CssSignalType.MOUNTED` | `handleCssMounted` | `DataType.BODY` | `bodySchema` | Confirmación de hoja raíz de tokens CSS montada en el documento |
| `CssSignalType.RESOLVED` | `handleCssResolved` | `DataType.BODY` | `bodySchema` | Cualidades de dominio traducidas a declaraciones y regla CSS |
| `CssSignalType.APPLIED` | `handleCssApplied` | `DataType.BODY` | `bodySchema` | Confirmación de regla CSS aplicada a la píldora en el DOM |
| `CssSignalType.REMOVED` | `handleCssRemoved` | `DataType.BODY` | `bodySchema` | Confirmación de reglas CSS retiradas de la píldora en el DOM |
| `CssSignalType.ERROR` | `handleCssError` | `DataType.ERROR` | `errorSchema` | Error emitido por la capacidad de estilos CSS |

## Disposition Outputs (`outputs`)
| Signal | DataType | Schema | Description |
| :--- | :--- | :--- | :--- |
| `SignalType.CREATED` | `DataType.BODY` | `bodySchema` | Píldora creada y estilizada en el DOM |
| `SignalType.UPDATED` | `DataType.BODY` | `bodySchema` | Píldora actualizada en el DOM |
| `SignalType.REMOVED` | `DataType.BODY` | `bodySchema` | Píldora eliminada del DOM |
| `SignalType.EVENT` | `DataType.EVENT_CONTEXT` | `eventContextSchema` | Evento de interacción emitido desde la píldora |
| `SignalType.ERROR` | `DataType.ERROR` | `errorSchema` | Error emitido durante la operación de la píldora |

## Body Schema (`bodySchema`) & Payload Schemas
- `purpose`: `z.string().optional()`
- `intention`: `z.string().optional()`
- `id`: `z.string().optional()`
- `context`: `z.string().optional()`
- `elementId`: `z.string().optional()`
- `parentTo`: `z.string().optional()`
- `content`: `z.string().optional()`
- `label`: `z.string().optional()`
- `text`: `z.string().optional()`
- `title`: `z.string().optional()`
- `leadingIcon`: `z.string().optional()`
- `trailingIcon`: `z.string().optional()`
- `variant`: `chipVariantSchema.optional()`
- `selected`: `z.boolean().optional()`
- `removable`: `z.boolean().optional()`
- `disabled`: `z.boolean().optional()`
- `qualities`: `qualitiesSchema`
- `events`: `z.array(z.string()).optional()`
- `source`: `z.string().optional()`
- **Additional Schemas**: `qualitiesSchema`, `chipVariantSchema`, `eventContextSchema`, `errorSchema`

## Mandatory Invariants
- **1 Handler = 1 Pulse**: Every `handle*` method must emit at most one `this.pulse(...)` (or `this.updateDispositionBody(...)`, chaining the next pulse in `handleUpdated`).
- **Single Return**: Every method/function must have at most one `return` statement at the end.
