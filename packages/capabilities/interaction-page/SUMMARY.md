# InteractionPage Capability (`@nhiko/capability-interaction-page`)

- **Kind**: Capability (`Capability<InteractionPageBody>`)
- **ID**: `interaction.page` (Base) / `engine-interaction-page` (Engine) / `offscreen-interaction-page` (Offscreen) / `pages-interaction-page` (Pages) / `shard-interaction-page` (Shard)
- **Package**: `@nhiko/capability-interaction-page`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/page-scripts.mts`, `src/base.mts`, `src/engine/index.mts`, `src/engine/offscreen.mts`, `src/shard/index.mts`, `src/pages/index.mts`
- **Scopes**: Engine / Offscreen / Pages / Shard (`./engine`, `./engine/offscreen`, `./pages`, `./shard`, `./constants`, `./types`, `./schema`)
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.3`, `@nhiko/capability-communication@*`, `zod@*`
- **AIM**: Provide Dispatcher with structured web page interaction and DOM query capabilities on the active `http(s)://` tab: click, scroll, listen to DOM events, select dropdowns, read visible text, list links, list menu items, list form items, fill multi-field forms, and fill text inputs or textareas.

## Signal Contract (`SignalType`)
### Inputs:
- `interaction.page.click` (`page_click`): Click an interactive element by `selector`, `text`, `role`, or `index`.
- `interaction.page.scroll` (`page_scroll`): Scroll the active page or a scrollable container (`direction`, `amount`, `selector`, `behavior`).
- `interaction.page.listen-event` (`page_listen_event`): Listen for a DOM event (`eventName`, optional `selector`, `timeoutMs`) and resolve with event target metadata or timeout.
- `interaction.page.select-dropdown` (`page_select_dropdown`): Select an option in a native `<select>` or ARIA dropdown (`selector`, `label`, `value`, `optionText`, `optionIndex`).
- `interaction.page.read-text` (`page_read_text`): Read visible text from the page or a specific element (`selector`, `maxLength`).
- `interaction.page.list-links` (`page_list_links`): List visible links (`selector`, `filterText`, `limit`, `includeHref`).
- `interaction.page.list-menu-items` (`page_list_menu_items`): List visible navigation/menu items (`selector`, `limit`).
- `interaction.page.list-form-items` (`page_list_form_items`): List visible forms and their interactive fields (`selector`, `limit`).
- `interaction.page.fill-form` (`page_fill_form`): Fill multiple fields of a form (`formSelector`, `fields[]`, `submit`) with SPA-compatible native value setters and `input`/`change` events.
- `interaction.page.fill-field` (`page_fill_field`): Fill a single text input or `<textarea>` (`selector`, `label`, `placeholder`, `value`, `clearFirst`, `submit`).
- `interaction.page.get-map`: Extract a structured `PageMap` (`url`, `title`, `description`, `textExcerpt`, `viewport`, `forms`, `inputs`, `menu` with coordinates, `buttons`, `links`, `images`) from the active `http(s)://` tab.
- `communication.changed`: In Engine, listens to `interaction.page.call`; in Offscreen/Pages, listens to `interaction.page.result` and `interaction.page.error`.

### Outputs:
- `interaction.page.clicked`
- `interaction.page.scrolled`
- `interaction.page.event-captured`
- `interaction.page.dropdown-selected`
- `interaction.page.text-read`
- `interaction.page.links-listed`
- `interaction.page.menu-items-listed`
- `interaction.page.form-items-listed`
- `interaction.page.form-filled`
- `interaction.page.field-filled`
- `interaction.page.map-extracted`: Emitted on tab load (`tabs.onUpdated` `status === 'complete'`), tab activation, explicit `interaction.page.get-map`, or post-action DOM refresh, persisting compact `<url>: <page_map>` (`url`, `title`, `description`, visible `links`, visible `menus`, visible `images`) under `nhiko:interaction-page:maps` in `chrome.storage.local` (last 30 URLs).
- `interaction.page.result`: Unified result envelope `{ callId?, action, ok, data, summary, url?, title?, tabId?, timestamp }` (with real visible text/link/menu excerpts in `summary` for `page_read_text`, `page_list_links`, and `page_list_menu_items`).
- `interaction.page.error`: `{ callId?, action?, operation, message, tabId?, timestamp }`
- `communication.set`: Publishes `interaction.page.result`, `interaction.page.error`, and `interaction.page.map` (Engine) or `interaction.page.call` (Offscreen/Pages) over Session Storage.

## Tool Ownership (`DEFAULT_INTERACTION_PAGE_TOOLS`)
- Exports canonical WebMCP descriptors (`page_click`, `page_scroll`, `page_listen_event`, `page_select_dropdown`, `page_read_text`, `page_list_links`, `page_list_menu_items`, `page_list_form_items`, `page_fill_form`, `page_fill_field`) in `constants.mts` (`es` / `en`, `additionalProperties: false`) plus `parseInteractionPageCall` and `summarizeInteractionPageResultPayload` in `schema.mts`.

## Invariants
- Self-contained serialized page scripts in `src/page-scripts.mts` shared by `EngineInteractionPage` (`chrome.scripting.executeScript` with strictly JSON-serializable arguments, zero `undefined`) and `ShardInteractionPage` (direct DOM execution).
- Strict `http(s)://` target tab resolution (ignoring `chrome-extension://` Document PiP tabs).
- Zero class fields (`UCA_NO_INSTANCE_FIELDS` — `chrome.tabs` listeners in `WeakMap`, registered in `onInnervated()` and removed in `onDenervated()`), `Single Return`, `1 Handler = 1 Pulso`, `NO_MIX_UPDATE_AND_PULSE`, and zero functions in `constants.mts` (`CONSTANTS_NO_LOGIC`).
