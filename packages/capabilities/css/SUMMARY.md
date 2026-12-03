# Css (`@nhiko/capability-css`)

- **Kind**: Capability (`Capability<Body>`)
- **ID**: `css`
- **Source Files**: `src/constants.mts`, `src/pages/index.mts`, `src/schema.mts`, `src/types.mts`, `src/helpers.mts`
- **AIM**: Aplicar hojas de estilo CSS basadas en W3C Design Tokens (DTCG), inyectando las variables raíz del sistema y reglas de estilo acotadas para elementos autónomos

## Signal Contract (`SignalType`)
- `SignalType.MOUNT` = `"style.mount"`
- `SignalType.RESOLVE` = `"style.resolve"`
- `SignalType.APPLY` = `"style.apply"`
- `SignalType.REMOVE` = `"style.remove"`
- `SignalType.MOUNTED` = `"style.mounted"`
- `SignalType.RESOLVED` = `"style.resolved"`
- `SignalType.APPLIED` = `"style.applied"`
- `SignalType.REMOVED` = `"style.removed"`
- `SignalType.ERROR` = `"style.error"`

## Disposition Inputs (`inputs`)
| Signal | Handler | DataType | Schema | Description |
| :--- | :--- | :--- | :--- | :--- |
| `SignalType.MOUNT` | `handleMount` | `DataType.MOUNT_PAYLOAD` | `mountPayloadSchema` | Montar la hoja raíz de tokens de diseño y reglas base en el documento |
| `SignalType.RESOLVE` | `handleResolve` | `DataType.RESOLVE_PAYLOAD` | `resolvePayloadSchema` | Traducir cualidades de dominio del elemento a declaraciones y regla CSS |
| `SignalType.APPLY` | `handleApply` | `DataType.APPLY_PAYLOAD` | `applyPayloadSchema` | Aplicar la regla de estilo CSS resuelta al elemento en el DOM |
| `SignalType.REMOVE` | `handleRemove` | `DataType.REMOVE_PAYLOAD` | `removePayloadSchema` | Retirar las reglas de estilo acotadas del elemento y sus descendientes |

## Disposition Outputs (`outputs`)
| Signal | DataType | Schema | Description |
| :--- | :--- | :--- | :--- |
| `SignalType.MOUNTED` | `DataType.MOUNTED_RESULT` | `mountedResultSchema` | Confirmación de hoja raíz de tokens de diseño montada en el documento |
| `SignalType.RESOLVED` | `DataType.RESOLVED_RESULT` | `resolvedResultSchema` | Cualidades de dominio traducidas a declaraciones y regla CSS |
| `SignalType.APPLIED` | `DataType.APPLIED_RESULT` | `appliedResultSchema` | Confirmación de regla de estilo CSS aplicada al elemento en el DOM |
| `SignalType.REMOVED` | `DataType.REMOVED_RESULT` | `removedResultSchema` | Confirmación de reglas de estilo CSS retiradas del elemento |
| `SignalType.ERROR` | `DataType.ERROR` | `errorSchema` | Notificación de error durante la operación de estilo CSS |

## Body Schema (`bodySchema`) & Payload Schemas
- `id`: `z.string().optional()`
- `qualities`: `qualitiesSchema.optional()`
- **Additional Schemas**: `dimensionSchema`, `heightDimensionSchema`, `designTokenSchema`, `qualitiesSchema`, `mountPayloadSchema`, `mountedResultSchema`, `resolvePayloadSchema`, `resolvedResultSchema`, `applyPayloadSchema`, `removePayloadSchema`, `appliedResultSchema`, `removedResultSchema`, `errorSchema`

## Mandatory Invariants
- **1 Handler = 1 Pulse**: Every `handle*` method must emit at most one `this.pulse(...)` (or `this.updateDispositionBody(...)`, chaining the next pulse in `handleUpdated`).
- **Single Return**: Every method/function must have at most one `return` statement at the end.
- **Material Design 3 Button Styling**: `button[id]:disabled` aplica fondo neutro atenuado (`rgba(20, 33, 61, 0.12)`), texto atenuado (`rgba(20, 33, 61, 0.38)`), borde transparente, sin elevación (`box-shadow: none`), `cursor: not-allowed` y `pointer-events: none`, garantizando un estado deshabilitado visualmente inequívoco frente al estado activo brand (`#14213D`).
- **Unified Card & Logo Proportions**: `#onboarding-card, #setup-card, #explore-card` comparten degradado alabastro y elevación sombra homogénea, y `#onboarding-logo, #setup-logo, #explore-logo` (junto con sus imágenes y SVGs internos) fijan dimensiones canónicas proporcionales (`56x56px`, `max-width/height: 56px`, `object-fit: contain`, centrado horizontal `margin-inline: auto` y drop-shadow dorado) asegurando paridad visual exacta entre las pantallas de Setup y Explore.
