# FrameWindow Capability (`@nhiko/capability-frame-window`)

- **Kind**: Capability (`Capability<FrameWindowBody>`)
- **ID**: `offscreen-frame-window`
- **Package**: `@nhiko/capability-frame-window`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/engine/offscreen.mts`
- **Scopes**: Offscreen (`./engine/offscreen`, `./constants`, `./schema`, `./types`)
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.5`, `@nhiko/capability-interaction-page@*`, `zod@*`
- **AIM**: Deterministic **0-LLM** action-bound 1-fps frame windowing (`1000 ms` slot timer, max `2` frames per causal `actionHash`) that accumulates page events provoked by an action into single `frame-ready` pulses.

## Signal Contract (`SignalType`)
### Inputs:
- `frame-window.register-action`: `{ actionHash, origin ('assisted' | 'user'), tabId? (int >= 0), slotMs?, maxFrames?, timestamp? }`.
- `frame-window.ingest`: `{ event: PageEvent }`.
- `frame-window.cancel`: `{ reason? }`.

### Outputs:
- `frame-window.frame-ready`: `{ frameId, actionHash, origin, frameIndex (1..2), maxFrames (1..2), tabId (int >= 0; 0 when no web tab is open), url, title, viewport, primaryEvent, events[], timestamp }`.
- `frame-window.action-closed`: `{ actionHash, origin, framesEmitted, reason ('max_frames' | 'expired' | 'superseded' | 'cancelled'), timestamp }`.

## Invariants
- **Single-timer 1-fps window + max 2 frames cap**: Arms one `slotMs` (`1000 ms` default) timer upon action registration. Accumulates up to `12` events per slot (selecting the most recent event uniformly as `primaryEvent` with zero hardcoded event-type priority ranking); re-registering the same active `actionHash` refreshes the `slotTimer` and updates `tabId` without superseding or discarding accumulated `buffer`/`framesEmitted`; emits at most `maxFrames = 2`; closes quietly as `'expired'` on empty slots (`framesEmitted: 0` when no DOM events arrive within 1 s, triggering `Brain`'s fallback visual capture).
- **Universal assisted event accumulation**: While an `origin: 'assisted'` window is open, the first page event binds `active.tabId = event.tabId` (handling `open_tab`, `search` `NEW_TAB`, `focus_tab`, `click`, `scroll` uniformly) and subsequent events on `active.tabId` accumulate into the open 1 s slot under `active.actionHash`.
- **Zero class instance fields** (`CAPABILITY_NO_INSTANCE_FIELDS`), `1 Handler = 1 Pulso`, `NO_MIX_UPDATE_AND_PULSE`, `SINGLE_RETURN`, `MAX_BRANCH_DEPTH <= 1`, `NO_NESTED_CALL_AS_ARG`, `SINGLE_CALL_SITE_AFTER_BRANCH`, and 0 functions in `constants.mts`, `schema.mts`, and `types.mts`.
