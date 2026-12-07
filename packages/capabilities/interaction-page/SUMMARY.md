# InteractionPage Capability (`@nhiko/capability-interaction-page`)

- **Kind**: Capability (`Capability<InteractionPageBody>`)
- **ID**: `engine-interaction-page`
- **Package**: `@nhiko/capability-interaction-page`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/page-scripts.mts`, `src/engine/index.mts`
- **Scopes**: Engine (`./engine`, `./constants`, `./types`, `./schema`)
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.5`, `@nhiko/capability-communication@*`, `zod@*`
- **AIM**: Inject lightweight page event observers (`load`, `scroll`, `click`, `error`) and execute deterministic coordinate-based DOM actions on the active `http(s)://` tab without screenshots or visual summaries.

## Signal Contract (`SignalType` — 6 Inputs)
### Inputs:
- `interaction.page.observe` (`page.observe`, internal — omitted from LLM-facing `interaction.page.tools`): Idempotently inject `pageObserveEventsScript` onto the active `http(s)` tab to emit an initial `load` snapshot plus debounced `scroll`, `click`, and `error` events (`url`, `title`, `viewport`, `scrollX/Y`, `maxScrollX/Y`, compact visible DOM interactive `elements[]` up to 50 prioritized controls `{ label, kind, x, y, px, py, checked?, value?, source: 'dom' }` excluding sensitive field values, `source`, `timestamp`) via `chrome.runtime.sendMessage` to `EngineInteractionPage`, which validates them with `interactionPageEventSchema`, attaches `tabId`, and publishes `interaction.page.event` over `Communication` (preserving `TRUSTED_CONTEXTS` isolation on Session Storage).
- `interaction.page.click-at` (`page.click_at`): Click the interactive element at normalized viewport coordinates `(x, y)` (`0..1000`), traversing open Shadow DOM, snapping within `36 px` (preferring matching `label`) when missing a small control, dispatching `pointerdown -> mousedown -> pointerup -> mouseup -> click`, and scheduling an assisted post-action snapshot.
- `interaction.page.fill-at` (`page.fill_at`): Fill an input, editable field, or `<select>` dropdown (matching option value/text) at normalized viewport coordinates `(x, y)` (`0..1000`) with `value`, optional `clearFirst`, optional `submit` (gated by internal `confirmed: true`), and an assisted post-action snapshot.
- `interaction.page.scroll` (`page.scroll`): Scroll the active page or an active/targeted scrollable overlay/drawer container (via optional `x`, `y` in `0..1000` or topmost visible dialog/listbox/menu, falling back to `window`) by `direction` (`down | up | top | bottom`), `amount`, and `behavior`, then emit an assisted post-scroll snapshot.
- `interaction.page.press-key` (`page.press_key`): Dispatch a keyboard key (`key`, `repeat`) on the active page and schedule an assisted post-action snapshot.
- `interaction.page.read-text` (`page.read_text`, read-only): Execute `pageReadTextScript` on the active `http(s)` tab to extract bounded normalized visible page text (`main`/`[role="main"]`/`article` or `document.body`, excluding hidden nodes and `<script>`/`<style>`, up to `maxChars` `8000` default) including content below the fold.
- `communication.changed`: Receives `interaction.page.call` envelopes over Session Storage (`@onStorageChanged`).

### Outputs:
- `interaction.page.result`: Unified result envelope `{ callId?, action, ok, data, summary, url?, title?, tabId?, timestamp }` (zero screenshots, zero visual/DOM summaries).
- `interaction.page.error`: Error envelope `{ callId?, action?, operation, message, tabId?, timestamp }`.
- `communication.set`: Publishes `interaction.page.result`, `interaction.page.error`, and `interaction.page.tools` (projected directly from `EngineInteractionPage.disposition.inputs` via `z.toJSONSchema(..., { io: 'input' })` omitting internal `page.observe` and internal fields `callId`/`tabId`/`confirmed`, and annotating declarative `visualPaced`, `triggersVisualCapture`, and `requiresConfirmationArg` metadata).

## Invariants
- **Zero screenshots and zero visual summaries**: Screen capture is owned exclusively by `Navigation` → `Tabs` (`capture_visible`), and visual analysis is owned exclusively by `Brain`.
- **0-LLM tab fallback & security guards**: `resolveTabById` wraps `chrome.tabs.get` in `try/catch` so stale tab IDs fall back cleanly to the active `http(s)` tab instead of throwing; `pageObserveEventsScript` never reads/exposes values from `type="password"`, `type="hidden"`, or `autocomplete="cc-*"`/`*password*` fields; `pageFillAtScript` unconditionally blocks `<input type="password">` and `autocomplete="cc-*"`/`*-password` fields; `handleFillAt` requires internal `confirmed: true` (stripped from LLM-facing `interaction.page.tools`) whenever `submit: true`.
- **Zero class instance fields** (`CAPABILITY_NO_INSTANCE_FIELDS`) and zero synthetic `*EventId` counters (`@onDispositionPresent`, `@onDispositionEqual`, `@onStorageChanged`).
- Zero logic/functions in `constants.mts`, `schema.mts`, and `types.mts`; `SINGLE_RETURN`, `MAX_BRANCH_DEPTH <= 1`, `NO_NESTED_CALL_AS_ARG`, `SINGLE_CALL_SITE_AFTER_BRANCH`.
