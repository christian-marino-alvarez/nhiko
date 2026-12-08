# Heading (`@nhiko/uca-heading`)

- **Kind**: UCA (`Uca<Body>`)
- **ID**: `heading`
- **Source Files**: `src/constants.mts`, `src/pages/index.mts`, `src/schema.mts`, `src/types.mts`
- **Purpose**: Unidad tipográfica autónoma que establece la jerarquía semántica y el título identificador de áreas, tarjetas y secciones de contenido
- **AIM**: Aplicar la escala tipográfica Material Design 3 según importance (1: display, 2: title, 3: large, 4-6: medium/small) con texto visible obligatorio en content, guiando el escaneo visual del usuario para que identifique de inmediato el propósito de cada región o panel
- **Cataloged Children (`catalog()`)**: Css (`@nhiko/capability-css`), Material (`@nhiko/capability-material`), WebComponent (`@nhiko/capability-web-component`)

## Signal Contract (`SignalType`)
- `SignalType.RENDER` = `"heading.render"`
- `SignalType.UPDATE` = `"heading.update"`
- `SignalType.REMOVE` = `"heading.remove"`
- `SignalType.CREATED` = `"heading.created"`
- `SignalType.UPDATED` = `"heading.updated"`
- `SignalType.REMOVED` = `"heading.removed"`
- `SignalType.EVENT` = `"heading.event"`
- `SignalType.ERROR` = `"heading.error"`

## Disposition Inputs (`inputs`)
| Signal | Handler | DataType | Schema | Description |
| :--- | :--- | :--- | :--- | :--- |
| `DispositionSignal.UPDATED` | `handleUpdated` | `DataType.BODY` | `bodySchema` | Continuar el flujo reactivo del encabezado tras actualizar su disposición |
| `SignalType.RENDER` | `handleRender` | `DataType.BODY` | `bodySchema` | Materializar el encabezado en el DOM aplicando su nivel e importancia semántica |
| `SignalType.UPDATE` | `handleUpdate` | `DataType.BODY` | `bodySchema` | Actualizar el texto, nivel o cualidades visuales del encabezado |
| `SignalType.REMOVE` | `handleRemove` | `DataType.BODY` | `bodySchema` | Eliminar el encabezado y sus estilos asociados del DOM |
| `WebComponentSignalType.RENDERED` | `handleWebComponentRendered` | `DataType.BODY` | `bodySchema` | Confirmación de elemento de encabezado renderizado en el DOM |
| `WebComponentSignalType.UPDATED` | `handleWebComponentModified` | `DataType.BODY` | `bodySchema` | Confirmación de elemento de encabezado actualizado en el DOM |
| `WebComponentSignalType.REMOVED` | `handleWebComponentRemoved` | `DataType.BODY` | `bodySchema` | Confirmación de elemento de encabezado eliminado del DOM |
| `WebComponentSignalType.EVENT` | `handleWebComponentEvent` | `DataType.EVENT_CONTEXT` | `eventContextSchema` | Evento de interacción capturado desde el encabezado |
| `WebComponentSignalType.ERROR` | `handleWebComponentError` | `DataType.ERROR` | `errorSchema` | Error emitido por la capacidad de componente web |
| `MaterialSignalType.RESOLVED` | `handleMaterialResolved` | `DataType.BODY` | `bodySchema` | Cualidades de Material Design 3 resueltas para el componente |
| `MaterialSignalType.ERROR` | `handleMaterialError` | `DataType.ERROR` | `errorSchema` | Error emitido por la capacidad de Material Design 3 |
| `CssSignalType.MOUNTED` | `handleCssMounted` | `DataType.BODY` | `bodySchema` | Confirmación de hoja raíz de tokens CSS montada en el documento |
| `CssSignalType.RESOLVED` | `handleCssResolved` | `DataType.BODY` | `bodySchema` | Cualidades de dominio traducidas a declaraciones y regla CSS |
| `CssSignalType.APPLIED` | `handleCssApplied` | `DataType.BODY` | `bodySchema` | Confirmación de regla CSS aplicada al encabezado en el DOM |
| `CssSignalType.REMOVED` | `handleCssRemoved` | `DataType.BODY` | `bodySchema` | Confirmación de reglas CSS retiradas del encabezado en el DOM |
| `CssSignalType.ERROR` | `handleCssError` | `DataType.ERROR` | `errorSchema` | Error emitido por la capacidad de estilos CSS |

## Disposition Outputs (`outputs`)
| Signal | DataType | Schema | Description |
| :--- | :--- | :--- | :--- |
| `SignalType.CREATED` | `DataType.BODY` | `bodySchema` | Encabezado creado y estilizado en el DOM |
| `SignalType.UPDATED` | `DataType.BODY` | `bodySchema` | Encabezado actualizado en el DOM |
| `SignalType.REMOVED` | `DataType.BODY` | `bodySchema` | Encabezado eliminado del DOM |
| `SignalType.EVENT` | `DataType.EVENT_CONTEXT` | `eventContextSchema` | Evento de interacción emitido desde el encabezado |
| `SignalType.ERROR` | `DataType.ERROR` | `errorSchema` | Error emitido durante la operación del encabezado |

## Body Schema (`bodySchema`) & Payload Schemas
- `purpose`: `z.string().optional()`
- `intention`: `z.string().optional()`
- `id`: `z.string().optional()`
- `context`: `z.string().optional()`
- `elementId`: `z.string().optional()`
- `parentTo`: `z.string().optional()`
- `content`: `z.string().optional()`
- `text`: `z.string().optional()`
- `title`: `z.string().optional()`
- `label`: `z.string().optional()`
- `importance`: `z.number().int().min(1).max(6).optional()`
- `qualities`: `qualitiesSchema`
- `events`: `z.array(z.string()).optional()`
- `source`: `z.string().optional()`
- **Additional Schemas**: `qualitiesSchema`, `eventContextSchema`, `errorSchema`

## Mandatory Invariants
- **1 Handler = 1 Pulse**: Every `handle*` method must emit at most one `this.pulse(...)` (or `this.updateDisposition(...)`, chaining the next pulse via `@onDispositionPresent` on semantic `pendingCssMount`, `pendingMaterialResolve`, and `pendingCssApplied` slots with zero `*EventId` counters and explicit `null` sibling clearing).
- **Single Return**: Every method/function must have at most one `return` statement at the end.
