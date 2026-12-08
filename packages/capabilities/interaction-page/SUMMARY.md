# InteractionPage Capability (`@nhiko/capability-interaction-page`)

- **Kind**: Capability (`Capability<InteractionPageBody>`)
- **ID**: `engine-interaction-page`
- **Package**: `@nhiko/capability-interaction-page`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/page-scripts.mts`, `src/shards/index.mts`, `src/engine/index.mts`
- **Scopes**: Engine / Shards (`./engine`, `./shards`, `./constants`, `./types`, `./schema`)
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.5`, `@nhiko/capability-communication@*`, `zod@*`
- **AIM**: Execute deterministic coordinate-based DOM actions (`click_at`, `drag_drop`, `fill_at`, `scroll`, `press_key`) and emit unified DOM page events (`DOMContentLoaded`, `load`, `focus`, `click`, `scroll`, `drag`, `drop`, `storage`) with viewport coordinates, `eid`, HTML tag/type, list/form parent group metadata, and causal `actionHash` (`assisted` | `user`). Also injects/re-injects `page-events.js` idempotently across all open `http(s)://` tabs on startup (`onInnervated`) and before executing any page action (`ensureTabObserver`).

## Signal Contract (`SignalType` — 5 Action Inputs + Event Output)
### Inputs:
- `interaction.page.click-at` (`page.click_at`): Click the interactive element at normalized viewport coordinates `(x, y)` (`0..1000`), traversing open Shadow DOM, snapping within `36 px` (preferring matching `label`), stamping optional `actionHash`, and dispatching `pointerdown -> mousedown -> pointerup -> mouseup -> click`.
- `interaction.page.drag-drop` (`page.drag_drop`): Drag from normalized coordinates `(fromX, fromY)` and drop at `(toX, toY)` (`0..1000`) with interpolated pointer/mouse moves and HTML5 `DragEvent` sequence (`dragstart -> drag -> dragenter -> dragover -> drop -> dragend`), stamping optional `actionHash`.
- `interaction.page.fill-at` (`page.fill_at`): Fill an input, editable field, or `<select>` dropdown (matching option value/text) at normalized viewport coordinates `(x, y)` (`0..1000`) with `value`, optional `clearFirst`, and optional `submit` (gated by internal `confirmed: true`).
- `interaction.page.scroll` (`page.scroll`): Scroll the active page or an active/targeted scrollable overlay/drawer container (via optional `x`, `y` in `0..1000` or topmost visible dialog/listbox/menu, falling back to `window`) by `direction` (`down | up | top | bottom`), optional `amount` (`50..5000` px; defaults to `Math.round(viewportHeight * 0.85)` via `INTERACTION_PAGE_VIEWPORT_SCROLL_RATIO = 0.85`, fallback `INTERACTION_PAGE_DEFAULT_SCROLL_AMOUNT = 850`), and `behavior`, returning `maxScrollX`, `maxScrollY`, and `atBottom`.
- `interaction.page.press-key` (`page.press_key`): Dispatch a keyboard key (`key`, `repeat`) on the active page.
- `communication.changed`: Receives `interaction.page.call` envelopes over Session Storage (`@onStorageChanged`).

### Outputs:
- `interaction.page.result`: Unified result envelope `{ callId?, action, ok, data, summary, url?, title?, tabId?, timestamp }`.
- `interaction.page.event`: Unified page event `{ eventId, eventType ('DOMContentLoaded' | 'load' | 'focus' | 'click' | 'scroll' | 'drag' | 'drop' | 'storage'), actionHash, origin ('assisted' | 'user'), tabId (int >= 0; 0 when no web tab is open), url, title, viewport, target: { eid, tag, elementType, id?, name?, role?, text?, rect: { x, y, left, top, width, height }, group?: { kind ('list' | 'form'), eid, tag, id?, name?, role?, label?, itemIndex?, itemCount? } }, detail? (includes `{ scrollX, scrollY, maxScrollY, atBottom }` on `scroll`), timestamp }`.
- `interaction.page.error`: Error envelope `{ callId?, action?, operation, message, tabId?, timestamp }`.
- `communication.set`: Publishes `interaction.page.result`, `interaction.page.event`, `interaction.page.error`, and `interaction.page.tools` (projected from `EngineInteractionPage.disposition.inputs` via `z.toJSONSchema(..., { io: 'input' })` omitting internal fields `callId`/`tabId`/`confirmed`/`actionHash`, and annotating `requiresConfirmationArg`).

## Invariants
- **Zero screenshots inside InteractionPage**: Screen capture is owned exclusively by `Navigation` → `Tabs` (`capture_visible`), and visual analysis is owned exclusively by `Brain` via `FrameWindow`.
- **DOM Clobbering, Privacy & Auth Guards**: Shard (`installPageEventObserver`) reads `getAttribute('id')` / `getAttribute('name')`, masks password/credit-card fields, emits only `{ key }` on `storage` events (never values), and emits both `DOMContentLoaded` + `load` consistently on already-loaded tabs; `EngineInteractionPage` activates inactive targeted `http(s)` tabs before `chrome.scripting.executeScript`, accepts runtime events from `chrome.runtime.id` (`sender.tab.id > 0`) when the tab is `active` or the event carries `origin: 'assisted'` with non-empty `actionHash`; `resolveTabById` wraps `chrome.tabs.get` in `try/catch`; `pageFillAtScript` blocks password/`cc-*` fields; `handleFillAt` requires internal `confirmed: true` when `submit: true`.
- **Zero class instance fields** (`CAPABILITY_NO_INSTANCE_FIELDS`, `WeakMap` for runtime listener bridge), zero synthetic `*EventId` counters, bounded `recentCallIds` (16), atomic `pendingCallDispatch: null` / `pendingEvent: null` clearing.
- Zero logic/functions in `constants.mts`, `schema.mts`, and `types.mts`; `SINGLE_RETURN`, `MAX_BRANCH_DEPTH <= 1`, `NO_NESTED_CALL_AS_ARG`, `SINGLE_CALL_SITE_AFTER_BRANCH`.
