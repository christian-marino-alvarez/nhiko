# ToolDispatcher UCA (`@nhiko/uca-tool-dispatcher`)

- **Kind**: UCA (`Uca<ToolDispatcherBody>`, Deterministic 0-LLM UCA-como-Capability cataloged by `OffscreenBrainUca`)
- **ID**: `offscreen-tool-dispatcher`
- **Package**: `@nhiko/uca-tool-dispatcher`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/engine/offscreen.mts`
- **Scopes**: Offscreen (`./engine/offscreen`, `./constants`, `./schema`, `./types`)
- **Catalogs**:
  - `Communication` (`@nhiko/capability-communication/engine/offscreen`)
  - `OffscreenNavigationUca` (`@nhiko/uca-navigation/engine/offscreen`)
- **AIM**: Deterministic **0-LLM** cross-context tool registry, FIFO execution dispatcher, and `NavigationSession` bridge. Discovers `*.tools` catalogs dynamically via `Communication` (`navigation.tools`, `user-data.tools`, `interaction.page.tools`, `side-panel.tools`) preserving declarative tool flags (`readOnly`, `persistOnCancel`, `dedupeInPlan`, `requiresConfirmation`, `requiresConfirmationArg`), dispatches navigation steps to `OffscreenNavigationUca` and domain calls (`user-data.call`, `interaction.page.call` with automatic `navigationSession.currentTabId` injection, `side-panel.call`) with FIFO queueing and cancel-safe `cancelledCallIds`, normalizes both `interaction.page.event` and `user-data.event` into canonical `tool-dispatcher.page-event` (`eventType: 'storage'` for `user-data.event`) streams, and proxies `capture_visible`, `navigation.{get,set}-session`, and `brain.confirmation-*`.

## Signal Contract (`SignalType`)
### Inputs:
- `tool-dispatcher.execute-batch`: `{ taskId, steps: [{ callId, stepId, tool, args }] }`
- `tool-dispatcher.cancel`: `{ reason?, keepPersistent? }`
- `tool-dispatcher.refresh-tools`: `{ timestamp? }`
- `tool-dispatcher.capture-visible`: `{ callId }`
- `tool-dispatcher.get-session`: `{ requestId? }`
- `tool-dispatcher.set-session`: `SetSessionInput`
- `tool-dispatcher.publish-confirmation`: `{ taskId, confirmationId, title, summary, voiceCommand, expiresAt, timestamp }`
- `tool-dispatcher.clear-confirmation`: `{ confirmationId?, timestamp }`
- Reacciones: `navigation.{completed,page-changed,session-updated,cancelled,failed}`, `communication.changed` (`*.tools`, `*.result`, `*.error`, `interaction.page.event`, `user-data.event`, `brain.confirmation-response`)

### Outputs:
- `tool-dispatcher.tools-updated`, `tool-dispatcher.step-completed`, `tool-dispatcher.visual-captured`, `tool-dispatcher.visual-capture-failed`, `tool-dispatcher.page-changed`, `tool-dispatcher.page-event`, `tool-dispatcher.session-updated`, `tool-dispatcher.confirmation-response`, `tool-dispatcher.failed`
- Child commands: `navigation.{execute,cancel,get-session,set-session}`, `communication.{get,set}`

## Invariants
- Zero `helpers.mts`, zero class fields (`UCA_NO_INSTANCE_FIELDS`), zero `async`/`await`/`timers` (`UCA_NO_ASYNC_OR_TIMER`), `body: {} as ToolDispatcherBody` (`UCA_CHILD_NON_EMPTY_BODY`), `1 Handler = 1 Pulso`, `NO_MIX_UPDATE_AND_PULSE`, `SINGLE_RETURN`, `MAX_BRANCH_DEPTH <= 1`, `NO_NESTED_CALL_AS_ARG`, `SINGLE_CALL_SITE_AFTER_BRANCH`.
- All `updateDisposition` handlers atomically clear unrelated `pending*` command/output slots to `null` via `buildClearedPendingSlotsPatch()` to prevent `uca-core` `dispatchQueue` replays.
- `handleCancel` with `keepPersistent: true` preserves `activeTaskId` alongside `activeStorageCall` (`persistOnCancel === true`) so settled `STEP_COMPLETED` carries the matching `taskId`.
- Strict `callId` / `requestId` matching (no blind fallback on missing IDs) in `validateToolResultEnvelope`, `handleNavigationCompleted`, and `handleNavigationFailed`, isolating `activeVisualCaptureCallId` (`tool-dispatcher.capture-visible`) from `activeNavigationStep` (`tool-dispatcher.execute-batch`, including `capture_visible` steps) and recovering `activeVisualCaptureCallId` via `VISUAL_CAPTURE_FAILED` on `navigation.cancelled`.
- Confirmation bridge over `Communication` (`brain.confirmation-required`): `tool-dispatcher.publish-confirmation` publishes `{ taskId, confirmationId, title, summary, voiceCommand, expiresAt, timestamp }`, and `tool-dispatcher.clear-confirmation` overwrites the same `chrome.storage.session` key with `{ cleared: true, confirmationId?, timestamp }` so reloads never resurrect stale banners and `@onStorageChanged` always fires.
