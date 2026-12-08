# ToolDispatcher UCA (`@nhiko/uca-tool-dispatcher`)

- **Kind**: UCA (`Uca<ToolDispatcherBody>`, Deterministic 0-LLM UCA-como-Capability cataloged by `OffscreenBrainUca`)
- **ID**: `offscreen-tool-dispatcher`
- **Package**: `@nhiko/uca-tool-dispatcher`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/engine/offscreen.mts`
- **Scopes**: Offscreen (`./engine/offscreen`, `./constants`, `./schema`, `./types`)
- **Catalogs**:
  - `Communication` (`@nhiko/capability-communication/engine/offscreen`)
  - `OffscreenNavigationUca` (`@nhiko/uca-navigation/engine/offscreen`)
- **AIM**: Deterministic **0-LLM** cross-context tool registry, FIFO execution dispatcher, and `NavigationSession` bridge. Discovers `*.tools` catalogs dynamically via `Communication` (`navigation.tools`, `user-data.tools`, `interaction.page.tools`, `side-panel.tools`) preserving declarative tool flags (`readOnly`, `persistOnCancel`, `dedupeInPlan`, `requiresConfirmation`, `requiresConfirmationArg`), dispatches navigation steps to `OffscreenNavigationUca` and domain calls (`user-data.call`, `interaction.page.call` with automatic `navigationSession.currentTabId` injection, `side-panel.call`) with FIFO queueing and cancel-safe `cancelledCallIds`, and proxies `capture_visible`, `navigation.{get,set}-session`, and `brain.confirmation-*`.

## Signal Contract (`SignalType`)
### Inputs:
- `tool-dispatcher.execute-batch`: `{ taskId, steps: [{ callId, stepId, tool, args }] }`
- `tool-dispatcher.cancel`: `{ reason?, keepPersistent? }`
- `tool-dispatcher.refresh-tools`: `{ timestamp? }`
- `tool-dispatcher.capture-visible`: `{ callId }`
- `tool-dispatcher.get-session`: `{ requestId? }`
- `tool-dispatcher.set-session`: `SetSessionInput`
- `tool-dispatcher.publish-confirmation`: `{ taskId, confirmationId, summary, expiresAt, timestamp }`
- Reacciones: `navigation.{completed,page-changed,session-updated,cancelled,failed}`, `communication.changed` (`*.tools`, `*.result`, `*.error`, `interaction.page.event`, `brain.confirmation-response`)

### Outputs:
- `tool-dispatcher.tools-updated`, `tool-dispatcher.step-completed`, `tool-dispatcher.visual-captured`, `tool-dispatcher.visual-capture-failed`, `tool-dispatcher.page-changed`, `tool-dispatcher.page-event`, `tool-dispatcher.session-updated`, `tool-dispatcher.confirmation-response`, `tool-dispatcher.failed`
- Child commands: `navigation.{execute,cancel,get-session,set-session}`, `communication.{get,set}`

## Invariants
- Zero `helpers.mts`, zero class fields (`UCA_NO_INSTANCE_FIELDS`), zero `async`/`await`/`timers` (`UCA_NO_ASYNC_OR_TIMER`), `body: {} as ToolDispatcherBody` (`UCA_CHILD_NON_EMPTY_BODY`), `1 Handler = 1 Pulso`, `NO_MIX_UPDATE_AND_PULSE`, `SINGLE_RETURN`, `MAX_BRANCH_DEPTH <= 1`, `NO_NESTED_CALL_AS_ARG`, `SINGLE_CALL_SITE_AFTER_BRANCH`.
- `pendingStorageDispatch` and `pendingNavigationExecute` are atomically cleared to `null` upon settlement/cancellation and cross-cleared across `capture-visible` / `execute-batch` updates to prevent stale `@onDispositionPresent` replays.
