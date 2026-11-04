# Box (`@nhiko/uca-box`)

- **Kind**: UCA (`Uca<Body>`)
- **ID**: `box`
- **Source Files**: `src/constants.mts`, `src/index.mts`, `src/schema.mts`, `src/types.mts`
- **Purpose**: Contenedor espacial autónomo que agrupa, distribuye y alinea componentes o subregiones mediante cualidades de dimensión, flujo y ritmo espacial
- **AIM**: Articular agrupaciones estructurales limpias en fila, columna o cuadrícula (qualities: direction, division, gap, alignment, distribution) sin texto propio directo (sin content), organizando ergonómicamente la lectura e interacción de sus componentes hijos y gestionando el estado de carga (skeleton)
- **Cataloged Children (`catalog()`)**: Css (`@nhiko/capability-css`), Material (`@nhiko/capability-material`), Skeleton (`@nhiko/capability-skeleton`), WebComponent (`@nhiko/capability-web-component`)

## Signal Contract (`SignalType`)
- `SignalType.RENDER` = `"box.render"`
- `SignalType.UPDATE` = `"box.update"`
- `SignalType.REMOVE` = `"box.remove"`
- `SignalType.CREATED` = `"box.created"`
- `SignalType.UPDATED` = `"box.updated"`
- `SignalType.REMOVED` = `"box.removed"`
- `SignalType.EVENT` = `"box.event"`
- `SignalType.ERROR` = `"box.error"`

## Disposition Inputs (`inputs`)
| Signal | Handler | DataType | Schema | Description |
| :--- | :--- | :--- | :--- | :--- |
| `DispositionSignal.UPDATED` | `handleUpdated` | `DataType.BODY` | `bodySchema` | Continuar el flujo reactivo del contenedor espacial tras actualizar su disposición |
| `SignalType.RENDER` | `handleRender` | `DataType.BODY` | `bodySchema` | Materializar el contenedor espacial en el DOM aplicando sus cualidades y estado de skeleton |
| `SignalType.UPDATE` | `handleUpdate` | `DataType.BODY` | `bodySchema` | Actualizar las cualidades, el contenido o el estado de skeleton del contenedor espacial |
| `SignalType.REMOVE` | `handleRemove` | `DataType.BODY` | `bodySchema` | Eliminar el contenedor espacial y sus reglas de estilo asociadas del DOM |
| `WebComponentSignalType.RENDERED` | `handleWebComponentRendered` | `DataType.BODY` | `bodySchema` | Confirmación de elemento del contenedor espacial renderizado en el DOM |
| `WebComponentSignalType.UPDATED` | `handleWebComponentModified` | `DataType.BODY` | `bodySchema` | Confirmación de elemento del contenedor espacial actualizado en el DOM |
| `WebComponentSignalType.REMOVED` | `handleWebComponentRemoved` | `DataType.BODY` | `bodySchema` | Confirmación de elemento del contenedor espacial eliminado del DOM |
| `WebComponentSignalType.EVENT` | `handleWebComponentEvent` | `DataType.EVENT_CONTEXT` | `eventContextSchema` | Evento de interacción capturado desde el elemento del DOM |
| `WebComponentSignalType.ERROR` | `handleWebComponentError` | `DataType.ERROR` | `errorSchema` | Error emitido por la capacidad de componente web |
| `MaterialSignalType.RESOLVED` | `handleMaterialResolved` | `DataType.BODY` | `bodySchema` | Cualidades visuales Material Design 3 resueltas para el contenedor espacial |
| `MaterialSignalType.ERROR` | `handleMaterialError` | `DataType.ERROR` | `errorSchema` | Error emitido por la capacidad de diseño Material |
| `CssSignalType.MOUNTED` | `handleCssMounted` | `DataType.BODY` | `bodySchema` | Confirmación de hoja raíz de tokens CSS montada en el documento |
| `CssSignalType.RESOLVED` | `handleCssResolved` | `DataType.BODY` | `bodySchema` | Cualidades de dominio traducidas a declaraciones y regla CSS |
| `CssSignalType.APPLIED` | `handleCssApplied` | `DataType.BODY` | `bodySchema` | Confirmación de regla CSS aplicada al elemento en el DOM |
| `CssSignalType.REMOVED` | `handleCssRemoved` | `DataType.BODY` | `bodySchema` | Confirmación de reglas CSS retiradas del elemento en el DOM |
| `CssSignalType.ERROR` | `handleCssError` | `DataType.ERROR` | `errorSchema` | Error emitido por la capacidad de estilos CSS |
| `SkeletonSignalType.MOUNTED` | `handleSkeletonMounted` | `DataType.BODY` | `bodySchema` | Confirmación de hoja de estilos de skeleton montada en el documento |
| `SkeletonSignalType.SHOWN` | `handleSkeletonShown` | `DataType.BODY` | `bodySchema` | Confirmación de marcador visual de carga renderizado en el contenedor |
| `SkeletonSignalType.REMOVED` | `handleSkeletonRemoved` | `DataType.BODY` | `bodySchema` | Confirmación de marcador visual de carga retirado del contenedor |
| `SkeletonSignalType.ERROR` | `handleSkeletonError` | `DataType.ERROR` | `errorSchema` | Error emitido por la capacidad de skeleton |

## Disposition Outputs (`outputs`)
| Signal | DataType | Schema | Description |
| :--- | :--- | :--- | :--- |
| `SignalType.CREATED` | `DataType.BODY` | `bodySchema` | Contenedor espacial creado y estilizado en el DOM |
| `SignalType.UPDATED` | `DataType.BODY` | `bodySchema` | Contenedor espacial actualizado en el DOM |
| `SignalType.REMOVED` | `DataType.BODY` | `bodySchema` | Contenedor espacial eliminado del DOM |
| `SignalType.EVENT` | `DataType.EVENT_CONTEXT` | `eventContextSchema` | Evento de interacción emitido desde el contenedor espacial |
| `SignalType.ERROR` | `DataType.ERROR` | `errorSchema` | Error emitido durante la operación del contenedor espacial |

## Body Schema (`bodySchema`) & Payload Schemas
- `purpose`: `z.string().optional()`
- `intention`: `z.string().optional()`
- `id`: `z.string().optional()`
- `context`: `z.string().optional()`
- `elementId`: `z.string().optional()`
- `parentTo`: `z.string().optional()`
- `content`: `z.string().optional()`
- `qualities`: `qualitiesSchema`
- `dimensions`: `dimensionsSchema.optional()`
- `events`: `z.array(z.string()).optional()`
- `skeleton`: `z.boolean().optional()`
- `language`: `z.string().optional()`
- `skeletonText`: `z.string().optional()`
- `source`: `z.string().optional()`
- **Additional Schemas**: `qualitiesSchema`, `dimensionsSchema`, `eventContextSchema`, `errorSchema`

## Mandatory Invariants
- **1 Handler = 1 Pulse**: Every `handle*` method must emit at most one `this.pulse(...)` (or `this.updateDispositionBody(...)`, chaining the next pulse in `handleUpdated`).
- **Single Return**: Every method/function must have at most one `return` statement at the end.
