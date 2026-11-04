# Symbol (`@nhiko/uca-symbol`)

- **Kind**: UCA (`Uca<Body>`)
- **ID**: `symbol`
- **Source Files**: `src/constants.mts`, `src/index.mts`, `src/schema.mts`, `src/types.mts`
- **Purpose**: Unidad icónica autónoma que representa visualmente conceptos, dominios o estados mediante un glifo de Material Symbols
- **AIM**: Renderizar un icono de la fuente Material Symbols Outlined indicando en content exclusivamente el identificador snake_case en inglés del glifo (ej. hub, memory, bolt, tune, sync, account_tree, visibility, schedule, shield_lock, verified_user, rocket_launch, auto_awesome) y su descripción accesible en label, reforzando el reconocimiento visual rápido
- **Cataloged Children (`catalog()`)**: Css (`@nhiko/capability-css`), Material (`@nhiko/capability-material`), WebComponent (`@nhiko/capability-web-component`)

## Signal Contract (`SignalType`)
- `SignalType.RENDER` = `"symbol.render"`
- `SignalType.UPDATE` = `"symbol.update"`
- `SignalType.REMOVE` = `"symbol.remove"`
- `SignalType.CREATED` = `"symbol.created"`
- `SignalType.UPDATED` = `"symbol.updated"`
- `SignalType.REMOVED` = `"symbol.removed"`
- `SignalType.EVENT` = `"symbol.event"`
- `SignalType.ERROR` = `"symbol.error"`

## Disposition Inputs (`inputs`)
| Signal | Handler | DataType | Schema | Description |
| :--- | :--- | :--- | :--- | :--- |
| `DispositionSignal.UPDATED` | `handleUpdated` | `DataType.BODY` | `bodySchema` | Continuar el flujo reactivo del símbolo tras actualizar su disposición |
| `SignalType.RENDER` | `handleRender` | `DataType.BODY` | `bodySchema` | Materializar el símbolo en el DOM aplicando su descripción accesible y cualidades visuales |
| `SignalType.UPDATE` | `handleUpdate` | `DataType.BODY` | `bodySchema` | Actualizar el glifo, la descripción o las cualidades visuales del símbolo |
| `SignalType.REMOVE` | `handleRemove` | `DataType.BODY` | `bodySchema` | Eliminar el símbolo y sus estilos asociados del DOM |
| `WebComponentSignalType.RENDERED` | `handleWebComponentRendered` | `DataType.BODY` | `bodySchema` | Confirmación de elemento de símbolo renderizado en el DOM |
| `WebComponentSignalType.UPDATED` | `handleWebComponentModified` | `DataType.BODY` | `bodySchema` | Confirmación de elemento de símbolo actualizado en el DOM |
| `WebComponentSignalType.REMOVED` | `handleWebComponentRemoved` | `DataType.BODY` | `bodySchema` | Confirmación de elemento de símbolo eliminado del DOM |
| `WebComponentSignalType.EVENT` | `handleWebComponentEvent` | `DataType.EVENT_CONTEXT` | `eventContextSchema` | Evento de interacción capturado desde el símbolo |
| `WebComponentSignalType.ERROR` | `handleWebComponentError` | `DataType.ERROR` | `errorSchema` | Error emitido por la capacidad de componente web |
| `MaterialSignalType.RESOLVED` | `handleMaterialResolved` | `DataType.BODY` | `bodySchema` | Cualidades visuales Material Design 3 resueltas para el símbolo |
| `MaterialSignalType.ERROR` | `handleMaterialError` | `DataType.ERROR` | `errorSchema` | Error emitido por la capacidad de diseño Material |
| `CssSignalType.MOUNTED` | `handleCssMounted` | `DataType.BODY` | `bodySchema` | Confirmación de hoja raíz de tokens CSS montada en el documento |
| `CssSignalType.RESOLVED` | `handleCssResolved` | `DataType.BODY` | `bodySchema` | Cualidades de dominio traducidas a declaraciones y regla CSS |
| `CssSignalType.APPLIED` | `handleCssApplied` | `DataType.BODY` | `bodySchema` | Confirmación de regla CSS aplicada al símbolo en el DOM |
| `CssSignalType.REMOVED` | `handleCssRemoved` | `DataType.BODY` | `bodySchema` | Confirmación de reglas CSS retiradas del símbolo en el DOM |
| `CssSignalType.ERROR` | `handleCssError` | `DataType.ERROR` | `errorSchema` | Error emitido por la capacidad de estilos CSS |

## Disposition Outputs (`outputs`)
| Signal | DataType | Schema | Description |
| :--- | :--- | :--- | :--- |
| `SignalType.CREATED` | `DataType.BODY` | `bodySchema` | Símbolo creado y estilizado en el DOM |
| `SignalType.UPDATED` | `DataType.BODY` | `bodySchema` | Símbolo actualizado en el DOM |
| `SignalType.REMOVED` | `DataType.BODY` | `bodySchema` | Símbolo eliminado del DOM |
| `SignalType.EVENT` | `DataType.EVENT_CONTEXT` | `eventContextSchema` | Evento de interacción emitido desde el símbolo |
| `SignalType.ERROR` | `DataType.ERROR` | `errorSchema` | Error emitido durante la operación del símbolo |

## Body Schema (`bodySchema`) & Payload Schemas
- `purpose`: `z.string().optional()`
- `intention`: `z.string().optional()`
- `id`: `z.string().optional()`
- `context`: `z.string().optional()`
- `elementId`: `z.string().optional()`
- `parentTo`: `z.string().optional()`
- `content`: `z.string().optional()`
- `text`: `z.string().optional()`
- `icon`: `z.string().optional()`
- `label`: `z.string().optional()`
- `description`: `z.string().optional()`
- `qualities`: `qualitiesSchema`
- `events`: `z.array(z.string()).optional()`
- `source`: `z.string().optional()`
- **Additional Schemas**: `qualitiesSchema`, `eventContextSchema`, `errorSchema`

## Mandatory Invariants
- **1 Handler = 1 Pulse**: Every `handle*` method must emit at most one `this.pulse(...)` (or `this.updateDispositionBody(...)`, chaining the next pulse in `handleUpdated`).
- **Single Return**: Every method/function must have at most one `return` statement at the end.
