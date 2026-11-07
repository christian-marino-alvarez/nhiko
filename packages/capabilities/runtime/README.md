# @nhiko/capability-runtime

Runtime capability separated by Chrome extension execution scope.

- `@nhiko/capability-runtime/engine`: `EngineRuntime` — `ICON_CLICKED`, `INSTALLED`, `UPDATED`, `OPEN_PAGE`, `PAGE_OPENED`, `ERROR`.
- `@nhiko/capability-runtime/pages`: `PagesRuntime` — base implementation, no unsupported listeners.
- `@nhiko/capability-runtime/shard`: `ShardRuntime` — base implementation, no unsupported listeners.
- `@nhiko/capability-runtime/offscreen`: `OffscreenRuntime` — base implementation, no unsupported listeners.

## Integration

In the engine UCA catalog, use `EngineRuntime` and `EngineRuntime.disposition` with `createDisposition(...)`. Route `ICON_CLICKED` / `INSTALLED` to the UCA's decision logic and issue `OPEN_PAGE` to open your packaged onboarding page. **No onboarding path is hardcoded.**

## Chrome constraints

- Remove `action.default_popup` from `manifest.json` to receive `chrome.action.onClicked`.
- Register `chrome.runtime.onInstalled` **synchronously** during service worker startup. `onInnervated()` registers listeners when UCA innervates the capability; if composition is asynchronous, an early installation event may be missed. For guaranteed handling, register a top-level synchronous listener in the service worker entry and queue the event until UCA is ready.
- `EngineRuntime` requires `chrome.action`, `chrome.runtime`, and `chrome.tabs` in the service worker. `chrome.tabs.create` generally does not require the `tabs` permission.
- The scope-specific Pages/Shard/Offscreen classes intentionally declare no fabricated events or operations; extend them when real requirements exist.
- `@types/chrome` must be visible to TypeScript. The `@extensio/uca` dependency must be resolved by the root workspace installation.

## Lifecycle

`onInnervated` is present in the UCA Core JS runtime included in the provided project archive. It is deliberately **not** marked `override` to accommodate mismatched TS declarations. `denervate()` is overridden to remove listeners. Verify against your installed UCA Core types.
