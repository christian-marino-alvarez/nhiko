# Material (`@nhiko/capability-material`)

- **Kind**: Capability (`Capability<Body>`)
- **ID**: `material`
- **Source Files**: `src/constants.mts`, `src/pages/index.mts`, `src/schema.mts`, `src/types.mts`
- **AIM**: Proporcionar el sistema de distribución espacial, clases de tamaño de ventana, diseños canónicos y cualidades de componentes de Material Design 3 (M3)

## Signal Contract (`SignalType`)
- `SignalType.QUERY` = `"material.query"`
- `SignalType.PROVIDED` = `"material.provided"`
- `SignalType.RESOLVE` = `"material.resolve"`
- `SignalType.RESOLVED` = `"material.resolved"`
- `SignalType.ERROR` = `"material.error"`

## Disposition Inputs (`inputs`)
| Signal | Handler | DataType | Schema | Description |
| :--- | :--- | :--- | :--- | :--- |
| `SignalType.QUERY` | `handleQuery` | `DataType.QUERY_REQUEST` | `queryRequestSchema` | Consultar las reglas de distribución espacial y layouts canónicos de Material Design 3 para las dimensiones disponibles |
| `SignalType.RESOLVE` | `handleResolve` | `DataType.RESOLVE_REQUEST` | `resolveRequestSchema` | Resolver las cualidades visuales de Material Design 3 para un componente según su rol, importancia, variante o tono |

## Disposition Outputs (`outputs`)
| Signal | DataType | Schema | Description |
| :--- | :--- | :--- | :--- |
| `SignalType.PROVIDED` | `DataType.MATERIAL_MODEL` | `materialModelSchema` | Modelo espacial de Material Design 3 resuelto según las dimensiones del contenedor |
| `SignalType.RESOLVED` | `DataType.RESOLVED_QUALITIES` | `resolvedQualitiesSchema` | Cualidades visuales de Material Design 3 resueltas para el componente con metadatos de destinatario (component, elementId) |
| `SignalType.ERROR` | `DataType.ERROR` | `errorSchema` | Error emitido durante la consulta o resolución de Material Design 3 |

## Body Schema (`bodySchema`) & Payload Schemas
- `id`: `z.string().optional()`
- `context`: `z.string().optional()`
- `model`: `materialModelSchema.optional()`
- **Additional Schemas**: `dimensionsSchema`, `windowSizeClassSchema`, `windowSizeRuleSchema`, `canonicalLayoutsSchema`, `spatialPrinciplesSchema`, `materialModelSchema`, `queryRequestSchema`, `componentKindSchema`, `resolveRequestSchema`, `resolvedQualitiesSchema`, `errorSchema`

## Mandatory Invariants
- **1 Handler = 1 Pulse**: Every `handle*` method must emit at most one `this.pulse(...)` (or `this.updateDispositionBody(...)`, chaining the next pulse in `handleUpdated`).
- **Single Return**: Every method/function must have at most one `return` statement at the end.
