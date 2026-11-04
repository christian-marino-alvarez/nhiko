# ViewUca (`@nhiko/uca-view`)

- **Kind**: UCA (`Uca<Body>`)
- **ID**: `view`
- **Source Files**: `src/constants.mts`, `src/index.mts`, `src/schema.mts`, `src/types.mts`
- **Purpose**: Construir y renderizar progresivamente la interfaz demandada por cualquier UCA de dominio empleando Material Design 3 y las 8 UCAs Web activas del catálogo
- **AIM**: Interpretar la disposición y composición recibida desde la UCA demandante e hidratar en preorden padre-hijo cada elemento usando las 8 UCAs Web activas del catálogo
- **Cataloged Children (`catalog()`)**: Telemetry (`@nhiko/capability-telemetry`), Action (`@nhiko/uca-action`), Box (`@nhiko/uca-box`), Card (`@nhiko/uca-card`), Heading (`@nhiko/uca-heading`), Paragraph (`@nhiko/uca-paragraph`), Picture (`@nhiko/uca-picture`), Progress (`@nhiko/uca-progress`), Symbol (`@nhiko/uca-symbol`)

## Signal Contract (`SignalType`)
- `SignalType.RENDER` = `"view.render"`
- `SignalType.RENDERED` = `"view.rendered"`
- `SignalType.UPDATE_COMPONENT` = `"view.update-component"`
- `SignalType.COMPONENT_UPDATED` = `"view.component-updated"`
- `SignalType.EVENT` = `"view.event"`
- `SignalType.ERROR` = `"view.error"`

## Disposition Inputs (`inputs`)
| Signal | Handler | DataType | Schema | Description |
| :--- | :--- | :--- | :--- | :--- |
| `DispositionSignal.UPDATED` | `handleUpdated` | `DataType.BODY` | `bodySchema` | Continuar el flujo de hidratación de las UCAs Web cuando la disposición de ViewUca se actualiza |
| `SignalType.RENDER` | `handleRender` | `DataType.RENDER_PAYLOAD` | `renderPayloadSchema` | Construir la vista demandada por la UCA padre usando Material Design 3 y las UCAs Web activas |
| `SignalType.UPDATE_COMPONENT` | `handleUpdateComponent` | `DataType.UPDATE_COMPONENT_PAYLOAD` | `updateComponentPayloadSchema` | Actualizar en vivo un componente existente de la vista (valor de progreso, contenido textual o atributos) |

## Disposition Outputs (`outputs`)
| Signal | DataType | Schema | Description |
| :--- | :--- | :--- | :--- |
| `SignalType.RENDERED` | `DataType.BODY` | `bodySchema` | Confirmación de que la vista demandada y todas sus UCAs Web han sido creadas en el DOM |
| `SignalType.COMPONENT_UPDATED` | `DataType.UPDATE_COMPONENT_PAYLOAD` | `updateComponentPayloadSchema` | Confirmación de actualización reactiva de un componente en la vista |
| `SignalType.EVENT` | `DataType.EVENT_CONTEXT` | `eventContextSchema` | Evento de interacción capturado desde cualquiera de las UCAs Web de la vista |
| `SignalType.ERROR` | `DataType.ERROR` | `errorPayloadSchema` | Error emitido durante la construcción de la vista |

## Body Schema (`bodySchema`) & Payload Schemas
- `id`: `z.string().optional()`
- `source`: `z.string().optional()`
- `rootElementId`: `z.string().optional()`
- `title`: `z.string().optional()`
- `language`: `z.string().optional()`
- `skeletonText`: `z.string().optional()`
- `purpose`: `z.string().optional()`
- `intention`: `z.string().optional()`
- `limits`: `z.array(z.string()).readonly().optional()`
- `specification`: `specificationSchema.optional()`
- `design`: `z.record(z.string(), z.unknown()).optional()`
- `webUcas`: `z.array(webUcaSummarySchema).readonly().optional()`
- `components`: `z.array(componentSchema).readonly().optional()`
- **Additional Schemas**: `componentTypeSchema`, `componentQualitiesSchema`, `webUcaSummarySchema`, `componentSchema`, `streamComponentSchema`, `compositionSchema`, `specificationSchema`, `renderPayloadSchema`, `updateComponentPayloadSchema`, `errorPayloadSchema`

## Mandatory Invariants
- **1 Handler = 1 Pulse**: Every `handle*` method must emit at most one `this.pulse(...)` (or `this.updateDispositionBody(...)`, chaining the next pulse in `handleUpdated`).
- **Single Return**: Every method/function must have at most one `return` statement at the end.
