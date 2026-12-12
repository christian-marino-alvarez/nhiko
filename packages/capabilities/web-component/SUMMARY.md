# WebComponent (`@nhiko/capability-web-component`)

- **Kind**: Capability (`Capability<Body>`)
- **ID**: `web-component`
- **Source Files**: `src/constants.mts`, `src/pages/index.mts`, `src/schema.mts`, `src/types.mts`
- **AIM**: Gestionar el ciclo de vida de Custom Elements nativos, el renderizado en Light DOM y la delegación de eventos de interacción

## Signal Contract (`SignalType`)
- `SignalType.RENDER` = `"component.render"`
- `SignalType.UPDATE` = `"component.update"`
- `SignalType.REMOVE` = `"component.remove"`
- `SignalType.RENDERED` = `"component.rendered"`
- `SignalType.UPDATED` = `"component.updated"`
- `SignalType.REMOVED` = `"component.removed"`
- `SignalType.EVENT` = `"component.event"`
- `SignalType.ERROR` = `"component.error"`

## Disposition Inputs (`inputs`)
| Signal | Handler | DataType | Schema | Description |
| :--- | :--- | :--- | :--- | :--- |
| `SignalType.RENDER` | `handleRender` | `DataType.RENDER_PAYLOAD` | `renderPayloadSchema` | Renderizar o actualizar idempotentemente un elemento en el Light DOM |
| `SignalType.UPDATE` | `handleUpdate` | `DataType.UPDATE_PAYLOAD` | `updatePayloadSchema` | Actualizar atributos, contenido y escuchadores de eventos de un elemento existente |
| `SignalType.REMOVE` | `handleRemove` | `DataType.REMOVE_PAYLOAD` | `removePayloadSchema` | Eliminar un elemento del DOM y abortar sus escuchadores de eventos |

## Disposition Outputs (`outputs`)
| Signal | DataType | Schema | Description |
| :--- | :--- | :--- | :--- |
| `SignalType.RENDERED` | `DataType.RENDERED_RESULT` | `renderedResultSchema` | Confirmación de elemento renderizado en el DOM |
| `SignalType.UPDATED` | `DataType.UPDATED_RESULT` | `updatedResultSchema` | Confirmación de elemento actualizado en el DOM |
| `SignalType.REMOVED` | `DataType.REMOVED_RESULT` | `removedResultSchema` | Confirmación de elemento eliminado del DOM |
| `SignalType.EVENT` | `DataType.EVENT_CONTEXT` | `eventContextSchema` | Evento de interacción del usuario capturado y delegado desde el DOM |
| `SignalType.ERROR` | `DataType.UNKNOWN` | `errorSchema` | Notificación de error durante la operación en el DOM |

## Body Schema (`bodySchema`) & Payload Schemas
- `id`: `z.string().optional()`
- `attributes`: `attributesSchema.optional()`
- `content`: `z.string().optional()`
- `events`: `z.array(z.string()).readonly().optional()`
- `defaultTag`: `z.string().optional()`
- **`renderPayloadSchema` / `updatePayloadSchema` optional behavior flags** (both default `false` to preserve direct-target behavior):
  - `delegate`: `z.boolean().optional()` — enables descendant `[data-action]` delegation (`eventTarget.closest('[data-action]')` contained inside root element), extracting `dataset`, `isSelfTarget`, `formValues` (from closest `[data-form-scope]`), and input/select/textarea `value`/`checked`.
  - `preserveFocus`: `z.boolean().optional()` — preserves `document.activeElement` focus and `selectionStart`/`selectionEnd` across `innerHTML` updates for `HTMLInputElement`/`HTMLTextAreaElement` controls with `id`.
- **`eventContextSchema`**: `{ elementId, rootElementId?, event, action?, value?, checked?, dataset?, isSelfTarget?, formValues?, detail?, context? }`
- **Additional Schemas**: `attributesSchema`, `renderPayloadSchema`, `updatePayloadSchema`, `removePayloadSchema`, `renderedResultSchema`, `updatedResultSchema`, `removedResultSchema`, `eventContextSchema`, `errorSchema`

## Mandatory Invariants
- **Zero Class Instance Fields (`CAPABILITY_NO_INSTANCE_FIELDS`)**: Per-element `{ delegate, preserveFocus }` flags reside in a module-level `WeakMap<Element, ElementOptions>`.
- **1 Handler = 1 Pulse**: Every `handle*` method must emit at most one `this.pulse(...)` (or `this.updateDispositionBody(...)`, chaining the next pulse in `handleUpdated`).
- **Single Return**: Every method/function must have at most one `return` statement at the end.
