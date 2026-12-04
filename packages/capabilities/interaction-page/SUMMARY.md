# InteractionPage Capability (`@nhiko/capability-interaction-page`)

- **Kind**: Capability (`Capability<InteractionPageBody>`)
- **ID**: `engine-interaction-page`
- **Package**: `@nhiko/capability-interaction-page`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/page-scripts.mts`, `src/engine/index.mts`
- **Scopes**: Engine (`./engine`, `./constants`, `./types`, `./schema`)
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.5`, `@nhiko/capability-communication@*`, `zod@*`
- **AIM**: Execute deterministic on-demand DOM actions, semantic reads, page summary extraction, and DOM event listeners on the active `http(s)://` tab (invoked via `Communication` from `OffscreenBrainUca`).

## Signal Contract (`SignalType` — 15 Inputs)
### Inputs:
- `interaction.page.summary` (`page`): Extract a structured summary of the active page (`url`, `title`, `description`, `body: { head, content, footer }`) and attach resized visible viewport `imageDataUrl`.
- `interaction.page.click` (`page.click`): Click an interactive element matched by CSS `selector`, visible `text`, optional nearby `context` (modal/card heading disambiguation), `role`, or `index` (traverses open Shadow DOM roots, ranks open-modal/foreground `elementFromPoint` leaf native interactive controls ahead of occluded/background matches), waits a bounded post-action `MutationObserver` bounce (`280–750 ms` / `beforeunload`), suppresses passive `user_scroll`, and attaches a post-action viewport `imageDataUrl` + `{ domChanged, overlayState, navigated, source: 'assisted' }` when the tab stays on-page (omits stale screenshot when `navigated: true`).
- `interaction.page.scroll` (`page.scroll`): Scroll `window` or a matching scrollable container (`direction`, `amount`, `selector`, `behavior`), settle via `scrollend`/timeout, suppress passive `user_scroll`, report `domChanged`, and attach resized visible viewport `imageDataUrl` (`<= 1024 px`, JPEG `0.65`, `source: 'assisted'`, `navigated: false`).
- `interaction.page.press-key` (`page.press_key`): Dispatch a keyboard key (`key`, optional `repeat`) on the active page — with structural next/prev fallback for `ArrowRight`/`ArrowLeft` on image galleries/carousels — suppress passive `user_scroll`, report `{ domChanged, overlayState, navigated }`, and attach resized visible viewport `imageDataUrl` (`source: 'assisted'`) when staying on-page.
- `interaction.page.fill` (`page.fill`): Fill one `<input>`/`<textarea>` (`selector`, `label`, `placeholder`, `value`, `checked`, `clearFirst`) or multiple `fields[]` inside `formSelector` with optional `submit`, wait a bounded post-action `MutationObserver` bounce, suppress passive `user_scroll`, and attach a post-action viewport `imageDataUrl` + `{ domChanged, overlayState, navigated, source: 'assisted' }` when staying on-page.
- `interaction.page.select` (`page.select`): Select an option in a native `<select>` or ARIA combobox/listbox (`selector`, `label`, `value`, `optionText`, `optionIndex`), wait a bounded post-action `MutationObserver` bounce, suppress passive `user_scroll`, and attach a post-action viewport `imageDataUrl` + `{ domChanged, overlayState, navigated, source: 'assisted' }` when staying on-page.
- `interaction.page.read-form` (`page.read_form`): Read visible `<form>` elements and their interactive controls (`selector`, `limit`).
- `interaction.page.read-text` (`page.read_text`): Read visible text from the active page or a matching CSS `selector` (`maxLength`).
- `interaction.page.read-section` (`page.read_section`): Read `<section>`, `[role="region"]`, or `<main>` blocks (`selector`, `index`, `maxLength`).
- `interaction.page.read-list` (`page.read_list`): Read `<ul>`, `<ol>`, or `[role="list"]` elements and their items (`selector`, `index`, `limit`).
- `interaction.page.read-item` (`page.read_item`): Read a single `<li>` or `[role="listitem"]` element (`selector`, `listSelector`, `index`, `maxLength`).
- `interaction.page.read-article` (`page.read_article`): Read `<article>` or `[role="article"]` blocks (`selector`, `index`, `maxLength`).
- `interaction.page.read-title` (`page.read_title`): Read `document.title` and the primary `<h1>` heading.
- `interaction.page.read-titles` (`page.read_titles`): Read heading elements (`levels` default `[1, 2, 3]`, optional `selector`, `limit`).
- `interaction.page.listen-events` (`page.listen_events`): Wait for one or more DOM events (`events[]` / `eventName`, optional `selector`, `timeoutMs`).
- `communication.changed`: Receives `interaction.page.call` envelopes and `interaction.page.user-scroll` manual scroll notifications over Session Storage (`@onStorageChanged`).

### Outputs:
- `interaction.page.result`: Unified result envelope `{ callId?, action, ok, data, summary, url?, title?, tabId?, timestamp }` (including post-scroll screenshots for both assisted `page.scroll` and debounced manual `user_scroll_*` events).
- `interaction.page.error`: Error envelope `{ callId?, action?, operation, message, tabId?, timestamp }`.
- `communication.set`: Publishes `interaction.page.result`, `interaction.page.error`, and `interaction.page.tools` (projected directly from `EngineInteractionPage.disposition.inputs` via `z.toJSONSchema(..., { io: 'input' })` stripping internal `callId`/`tabId` fields on `ready === true`).

## Invariants
- Self-contained serialized page scripts in `src/page-scripts.mts` executed on demand via `chrome.scripting.executeScript` (strictly JSON-serializable arguments, zero `undefined`). Passive user-scroll observer (`pageObserveUserScrollScript`) is installed idempotently on `page` inspection and suppressed briefly (`INTERACTION_PAGE_ASSISTED_SCROLL_GUARD_MS`) across all 5 interactive assisted tools (`click`, `scroll`, `press_key`, `fill`, `select`).
- Strict `http(s)://` target tab resolution (`chrome.tabs.captureVisibleTab` only attaches `imageDataUrl` when `(liveTab.active ?? tab.active) === true` and `navigated === false`, preventing cross-tab or pre-navigation screenshot contamination; if an interactive script rejects due to immediate mid-action navigation, `resolveExecutionCatchPatch` checks `chrome.tabs.get(tabId)` and resolves cleanly with `navigated: true`); zero automatic `chrome.tabs` listeners, zero `chrome.storage.local` persistence.
- Zero class instance fields (`CAPABILITY_NO_INSTANCE_FIELDS`) and zero synthetic `*EventId` counters (`@onDispositionPresent`, `@onDispositionEqual`, `@onStorageChanged`).
- Zero logic/functions in `constants.mts`, `schema.mts`, and `types.mts`; `SINGLE_RETURN`, `MAX_BRANCH_DEPTH <= 1`, `NO_NESTED_CALL_AS_ARG`, `SINGLE_CALL_SITE_AFTER_BRANCH`.
