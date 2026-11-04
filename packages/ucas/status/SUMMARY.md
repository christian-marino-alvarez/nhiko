# Status (`@nhiko/uca-status`)

- **Kind**: UCA (`Uca<Body>`)
- **ID**: `status`
- **Source Files**: `src/constants.mts`, `src/index.mts`, `src/schema.mts`, `src/types.mts`
- **Purpose**: Unidad indicadora autónoma que comunica un estado semántico, salud operativa, métrica resumida o condición viva del sistema
- **AIM**: Mostrar una insignia tipo píldora ajustada a su contenido en Material Design 3 (shape: full, width: content) con tono cromático en tone (success, info, warning, error, neutral) y etiqueta concisa obligatoria en content, dando percepción instantánea del estado operativo
- **Cataloged Children (`catalog()`)**: Css (`@nhiko/capability-css`), Material (`@nhiko/capability-material`), WebComponent (`@nhiko/capability-web-component`)

## Signal Contract (`SignalType`)
- `SignalType.RENDER` = `"status.render"`
- `SignalType.UPDATE` = `"status.update"`
- `SignalType.REMOVE` = `"status.remove"`
- `SignalType.CREATED` = `"status.created"`
- `SignalType.UPDATED` = `"status.updated"`
- `SignalType.REMOVED` = `"status.removed"`
- `SignalType.EVENT` = `"status.event"`
- `SignalType.ERROR` = `"status.error"`

## Disposition Inputs (`inputs`)
| Signal | Handler | DataType | Schema | Description |
| :--- | :--- | :--- | :--- | :--- |
| `DispositionSignal.UPDATED` | `handleUpdated` | `DataType.BODY` | `bodySchema` | Continuar el flujo reactivo del indicador de estado tras actualizar su disposición |
| `SignalType.RENDER` | `handleRender` | `DataType.BODY` | `bodySchema` | Materializar el indicador de estado en el DOM aplicando su tono y cualidades visuales |
| `SignalType.UPDATE` | `handleUpdate` | `DataType.BODY` | `bodySchema` | Actualizar el texto, el tono o las cualidades visuales del indicador de estado |
| `SignalType.REMOVE` | `handleRemove` | `DataType.BODY` | `bodySchema` | Eliminar el indicador de estado y sus estilos asociados del DOM |
| `WebComponentSignalType.RENDERED` | `handleWebComponentRendered` | `DataType.BODY` | `bodySchema` | Confirmación de elemento de estado renderizado en el DOM |
| `WebComponentSignalType.UPDATED` | `handleWebComponentModified` | `DataType.BODY` | `bodySchema` | Confirmación de elemento de estado actualizado en el DOM |
| `WebComponentSignalType.REMOVED` | `handleWebComponentRemoved` | `DataType.BODY` | `bodySchema` | Confirmación de elemento de estado eliminado del DOM |
| `WebComponentSignalType.EVENT` | `handleWebComponentEvent` | `DataType.EVENT_CONTEXT` | `eventContextSchema` | Evento de interacción capturado desde el indicador de estado |
| `WebComponentSignalType.ERROR` | `handleWebComponentError` | `DataType.ERROR` | `errorSchema` | Error emitido por la capacidad de componente web |
| `MaterialSignalType.RESOLVED` | `handleMaterialResolved` | `DataType.BODY` | `bodySchema` | Cualidades de Material Design 3 resueltas para el componente |
| `MaterialSignalType.ERROR` | `handleMaterialError` | `DataType.ERROR` | `errorSchema` | Error emitido por la capacidad de Material Design 3 |
| `CssSignalType.MOUNTED` | `handleCssMounted` | `DataType.BODY` | `bodySchema` | Confirmación de hoja raíz de tokens CSS montada en el documento |
| `CssSignalType.RESOLVED` | `handleCssResolved` | `DataType.BODY` | `bodySchema` | Cualidades de dominio traducidas a declaraciones y regla CSS |
| `CssSignalType.APPLIED` | `handleCssApplied` | `DataType.BODY` | `bodySchema` | Confirmación de regla CSS aplicada al indicador de estado en el DOM |
| `CssSignalType.REMOVED` | `handleCssRemoved` | `DataType.BODY` | `bodySchema` | Confirmación de reglas CSS retiradas del indicador de estado en el DOM |
| `CssSignalType.ERROR` | `handleCssError` | `DataType.ERROR` | `errorSchema` | Error emitido por la capacidad de estilos CSS |

## Disposition Outputs (`outputs`)
| Signal | DataType | Schema | Description |
| :--- | :--- | :--- | :--- |
| `SignalType.CREATED` | `DataType.BODY` | `bodySchema` | Indicador de estado creado y estilizado en el DOM |
| `SignalType.UPDATED` | `DataType.BODY` | `bodySchema` | Indicador de estado actualizado en el DOM |
| `SignalType.REMOVED` | `DataType.BODY` | `bodySchema` | Indicador de estado eliminado del DOM |
| `SignalType.EVENT` | `DataType.EVENT_CONTEXT` | `eventContextSchema` | Evento de interacción emitido desde el indicador de estado |
| `SignalType.ERROR` | `DataType.ERROR` | `errorSchema` | Error emitido durante la operación del indicador de estado |

## Body Schema (`bodySchema`) & Payload Schemas
- `purpose`: `z.string().optional()`
- `intention`: `z.string().optional()`
- `id`: `z.string().optional()`
- `context`: `z.string().optional()`
- `elementId`: `z.string().optional()`
- `parentTo`: `z.string().optional()`
- `content`: `z.string().optional()`
- `text`: `z.string().optional()`
- `label`: `z.string().optional()`
- `title`: `z.string().optional()`
- `value`: `z.union([`
- `tone`: `toneSchema.optional()`
- `qualities`: `qualitiesSchema`
- `events`: `z.array(z.string()).optional()`
- `source`: `z.string().optional()`
- **Additional Schemas**: `qualitiesSchema`, `toneSchema`, `eventContextSchema`, `errorSchema`

## Mandatory Invariants
- **1 Handler = 1 Pulse**: Every `handle*` method must emit at most one `this.pulse(...)` (or `this.updateDispositionBody(...)`, chaining the next pulse in `handleUpdated`).
- **Single Return**: Every method/function must have at most one `return` statement at the end.
