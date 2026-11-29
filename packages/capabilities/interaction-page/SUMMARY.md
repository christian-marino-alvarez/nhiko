# InteractionPage Capability (`@nhiko/capability-interaction-page`)

- **Kind**: Capability (`Capability<InteractionPageBody>`)
- **ID**: `interaction.page` (Base) / `engine-interaction-page` (Engine) / `offscreen-interaction-page` (Offscreen) / `pages-interaction-page` (Pages) / `shard-interaction-page` (Shard)
- **Package**: `@nhiko/capability-interaction-page`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/page-scripts.mts`, `src/base.mts`, `src/engine/index.mts`, `src/engine/offscreen.mts`, `src/pages/index.mts`
- **Scopes**: Engine / Offscreen / Pages (`./engine`, `./engine/offscreen`, `./pages`, `./constants`, `./types`, `./schema`)
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.5`, `@nhiko/capability-communication@*`, `zod@*`
- **AIM**: Provide deterministic web page interaction and DOM query capabilities on the active `http(s)://` tab (invoked via `OffscreenDispatcherUca` under `OffscreenBrainUca`): click, scroll, listen to DOM events, select dropdowns, read visible text, list links, list menu items, list form items, fill multi-field forms, fill text inputs or textareas, and extract `PageMap` snapshots with ephemeral `[data-nhiko-id="..."]` selectors.

## Signal Contract (`SignalType`)
### Inputs:
- `interaction.page.click` (`page_click`): Click an interactive element by deterministic `[data-nhiko-id="..."]` fast-path (sanitizing double-escaped quotes like `[data-nhiko-id=\"B10\"]` before `document.querySelectorAll`), CSS `selector` (extracting fallback text from `:has-text(...)`/`:contains(...)` pseudo-selectors if `text` is omitted), `text` (resolving child `img[alt]` and `svg title` thumbnails), `role` (falling back across all interactive tags when `role` yields no match), or `index`, excluding Google chrome/utility links like `accounts.google.com`/`support.google.com` and header/nav elements whenever non-chrome matches exist, verifying `targetText` on selector matches before falling back to text matching, resolving card-disambiguated `"Heading — Action"` labels, prioritizing interactive links/buttons over non-interactive sibling headings, falling back to leaf-most clickable `span`/`div`/`label`/`p`/`li` text expanders (`cursor: pointer`, `tabIndex >= 0`, `onclick`, or `<label>`), and resolving next/previous image/photo intents onto icon-only gallery arrows (`class`/`id`/`data-direction` next/prev/arrow-right/arrow-left) with `ArrowRight`/`ArrowLeft` keyboard fallback when a lightbox has no DOM arrows.
- `interaction.page.scroll` (`page_scroll`): Scroll the active page or a scrollable container (`direction`, `amount`, `selector`, `behavior`), falling back to the largest visible scrollable inner container when `window` has `maxScrollY <= 0` and reporting expected target `scrollY` when `behavior === 'smooth'` has not yet advanced synchronously.
- `interaction.page.listen-event` (`page_listen_event`): Listen for a DOM event (`eventName`, optional `selector`, `timeoutMs`) and resolve with event target metadata or timeout.
- `interaction.page.select-dropdown` (`page_select_dropdown`): Select an option in a native `<select>` or ARIA dropdown (`selector`, `label`, `value`, `optionText`, `optionIndex`).
- `interaction.page.read-text` (`page_read_text`): Read visible text from the page or a specific element (`selector`, `maxLength`).
- `interaction.page.list-links` (`page_list_links`): List visible content links (`selector`, `filterText`, `limit`, `includeHref`), excluding `header`/`nav`/`[role="navigation"]` chrome and Google utility links when `selector` is empty, prioritizing `<main>`/`<article>`/listing/detail links ahead of `<aside>`/sidebar/filter/footer links, disambiguating repeated/short card CTAs, and reusing `[data-nhiko-id="..."]` selectors.
- `interaction.page.list-menu-items` (`page_list_menu_items`): List visible navigation/menu items (`selector`, `limit`).
- `interaction.page.list-form-items` (`page_list_form_items`): List visible forms and their interactive fields (`selector`, `limit`).
- `interaction.page.fill-form` (`page_fill_form`): Fill multiple fields of a form (`formSelector`, `fields[]`, `submit`) with SPA-compatible native value setters and `input`/`change` events.
- `interaction.page.fill-field` (`page_fill_field`): Fill a single text input or `<textarea>` (`selector`, `label`, `placeholder`, `value`, `clearFirst`, `submit`).
- `interaction.page.get-map`: Extract a structured `PageMap` (`url`, `title`, `description`, `textExcerpt`, `viewport`, `forms` using `getAttribute('id'|'name')` to prevent `HTMLFormElement` DOM clobbering by `<input name="name">`, `inputs`, `menu` with coordinates, visible content-prioritized `buttons`, `links`, `images`, plus optional transient `screenshotDataUrl` captured on active non-SERP tabs via throttled `chrome.tabs.captureVisibleTab` (`quality: 55`, downscaled via `createImageBitmap` + `OffscreenCanvas` to `<= 1024 px` max side JPEG `0.65`, `>= 1800 ms`, canonical URL deduped across `/foto/\d+`, never persisted to `chrome.storage.local`) from the active `http(s)://` tab, clearing stale `data-nhiko-id` attributes and tagging visible inputs (`I1..`, scanning up to 120 raw controls and scoring core real-estate filters like `Obra nueva`, `Habitaciones`, `Baños`, `Precio`, `Terraza`, `Garaje` ahead of marginal occupancy/legal checkboxes like `Nuda propiedad`/`Ocupada ilegalmente` and contact fields before keeping top 35), visible buttons, gallery/carousel navigation controls & clickable content expanders (`B1..`, ranking visible modal/dialog close controls at `+220` as `#1 B1`, active `/foto/` lightbox step controls `Previous Slide`/`Next Slide`/`Salir de pantalla completa` at `+175` strictly ahead of `"N fotos"` launchers and `"Mapa"`, and normal listing expanders/gallery arrows ahead of filters and `<header>`/`<nav>`/`<footer>` chrome), and non-utility content links (`L1..`, excluding Google utility/chrome links, prioritizing `<main>`/`<article>`/promotion/detail card links ahead of `<aside>`/sidebar/filter/footer links before `L1..` assignment, disambiguating repeated/short CTA links with parent card heading `"Heading — Action"`, and deduplicating navigable `href`s) with exact `[data-nhiko-id="..."]` selectors.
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
- `interaction.page.map-extracted`: Emitted on tab load or SPA URL change (`tabs.onUpdated` `status === 'complete'` or `changeInfo.url` with `tab.status === 'complete'`), debounced tab activation (`350 ms` `INTERACTION_PAGE_TAB_ACTIVATION_DEBOUNCE_MS` preventing spurious PageMap extraction on briefly exposed tabs during cross-window tab drags), explicit `interaction.page.get-map`, or post-action DOM refresh, persisting compact `<url>: <page_map>` (`url`, `title`, `description`, visible `links`, visible `menus`, visible `images`) under `nhiko:interaction-page:maps` in `chrome.storage.local` (last 30 URLs).
- `interaction.page.result`: Unified result envelope `{ callId?, action, ok, data, summary, url?, title?, tabId?, timestamp }` (with real visible text/link/menu excerpts in `summary` for `page_read_text`, `page_list_links`, and `page_list_menu_items`).
- `interaction.page.error`: `{ callId?, action?, operation, message, tabId?, timestamp }`
- `communication.set`: Publishes `interaction.page.result`, `interaction.page.error`, and `interaction.page.map` (Engine) or `interaction.page.call` (Offscreen/Pages) over Session Storage.

## Tool Ownership (`DEFAULT_INTERACTION_PAGE_TOOLS`)
- Exports canonical WebMCP descriptors (`page_click`, `page_scroll`, `page_listen_event`, `page_select_dropdown`, `page_read_text`, `page_list_links`, `page_list_menu_items`, `page_list_form_items`, `page_fill_form`, `page_fill_field`) in `constants.mts` (`es` / `en`, `additionalProperties: false`) plus `parseInteractionPageCall` and `summarizeInteractionPageResultPayload` in `schema.mts`.

## Invariants
- Self-contained serialized page scripts in `src/page-scripts.mts` shared by `EngineInteractionPage` (`chrome.scripting.executeScript` with strictly JSON-serializable arguments, zero `undefined`) and `ShardInteractionPage` (direct DOM execution).
- Strict `http(s)://` target tab resolution (ignoring `chrome-extension://` Document PiP tabs).
- Zero class fields (`UCA_NO_INSTANCE_FIELDS` — `chrome.tabs` listeners in `WeakMap`, registered in `onInnervated()` and removed in `onDenervated()`), `Single Return`, `1 Handler = 1 Pulso`, `NO_MIX_UPDATE_AND_PULSE`, and zero functions in `constants.mts` (`CONSTANTS_NO_LOGIC`).
