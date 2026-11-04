# ViewUca (`@nhiko/uca-view`)

- **Kind**: UCA (`Uca<Body>`)
- **ID**: `view`
- **Source Files**: `src/constants.mts`, `src/index.mts`, `src/schema.mts`, `src/types.mts`
- **Purpose**: Construir y renderizar progresivamente la interfaz demandada por cualquier UCA de dominio empleando la Prompt API en streaming, Material Design 3 y las 22 UCAs Web del catálogo
- **AIM**: Interpretar la disposición y especificación recibida desde la UCA demandante, mostrar el skeleton a pantalla completa mientras la Prompt API realiza la inferencia inicial, consultar el modelo espacial de Material Design 3, inferir en streaming la composición jerárquica de componentes en preorden padre-hijo e hidratar cada elemento usando las 22 UCAs Web del catálogo
- **Cataloged Children (`catalog()`)**: Browser (`@nhiko/capability-browser`), Material (`@nhiko/capability-material`), Memory (`@nhiko/capability-memory`), Prompt (`@nhiko/capability-prompt`), StreamTransformer (`@nhiko/capability-stream-transformer`), Telemetry (`@nhiko/capability-telemetry`), Access (`@nhiko/uca-access`), Action (`@nhiko/uca-action`), Box (`@nhiko/uca-box`), Card (`@nhiko/uca-card`), Chip (`@nhiko/uca-chip`), Choice (`@nhiko/uca-choice`), Dialog (`@nhiko/uca-dialog`), Heading (`@nhiko/uca-heading`), Input (`@nhiko/uca-input`), List (`@nhiko/uca-list`), Moment (`@nhiko/uca-moment`), Paragraph (`@nhiko/uca-paragraph`), Picture (`@nhiko/uca-picture`), Progress (`@nhiko/uca-progress`), Quantity (`@nhiko/uca-quantity`), Range (`@nhiko/uca-range`), Separator (`@nhiko/uca-separator`), Slider (`@nhiko/uca-slider`), Status (`@nhiko/uca-status`), Toast (`@nhiko/uca-toast`), Toggle (`@nhiko/uca-toggle`)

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
| `SignalType.RENDER` | `handleRender` | `DataType.RENDER_PAYLOAD` | `renderPayloadSchema` | Construir la vista demandada por la UCA padre usando Prompt API en streaming, Material Design 3 y las UCAs Web |
| `SignalType.UPDATE_COMPONENT` | `handleUpdateComponent` | `DataType.UPDATE_COMPONENT_PAYLOAD` | `updateComponentPayloadSchema` | Actualizar en vivo un componente existente de la vista (valor de progreso, contenido textual, atributos o skeleton) |
| `BrowserSignalType.DETECTED` | `handleBrowserDetected` | `DataType.BODY` | `bodySchema` | Recibir el contexto del navegador (idioma y dimensiones del viewport) y consultar el modelo espacial de Material Design 3 |
| `BrowserSignalType.CHANGED` | `handleBrowserChanged` | `DataType.BODY` | `bodySchema` | Actualizar el idioma o dimensiones cuando cambie la configuración del navegador |
| `MemorySignalType.FOUND` | `handleMemoryFound` | `DataType.BODY` | `bodySchema` | Hidratar instantáneamente la vista desde la plantilla cacheada cuando existe en Memory o continuar con Material y Prompt en caso de miss |
| `MemorySignalType.SAVED` | `handleMemorySaved` | `DataType.BODY` | `bodySchema` | Emitir view.rendered una vez persistida la plantilla de componentes en Memory |
| `MaterialSignalType.PROVIDED` | `handleMaterialProvided` | `DataType.BODY` | `bodySchema` | Recibir el modelo espacial de Material Design 3 y disparar el stream de inferencia en la Prompt API |
| `PromptSignalType.STREAMED` | `handlePromptStreamed` | `DataType.BODY` | `bodySchema` | Canalizar el stream JSON de la Prompt API hacia StreamTransformer en modo ITEMS |
| `PromptSignalType.INFERRED` | `handlePromptInferred` | `DataType.BODY` | `bodySchema` | Recibir el árbol de componentes inferido por la Prompt API e hidratar las UCAs Web |
| `PromptSignalType.ERROR` | `handlePromptError` | `DataType.ERROR` | `errorPayloadSchema` | Aplicar la composición de respaldo si la Prompt API no está disponible o falla |
| `StreamTransformerSignalType.TRANSFORMED` | `handleStreamTransformed` | `DataType.BODY` | `bodySchema` | Consumir el ReadableStream de componentes validados progresivamente e hidratar cada UCA Web al vuelo |
| `StreamTransformerSignalType.ERROR` | `handleStreamError` | `DataType.ERROR` | `errorPayloadSchema` | Aplicar la composición de respaldo si el stream falla sin producir componentes |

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
