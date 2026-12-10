# FrameWindow Capability (`@nhiko/capability-frame-window`)

- **Kind**: Capability (`Capability<FrameWindowBody>`)
- **ID**: `offscreen-frame-window`
- **Package**: `@nhiko/capability-frame-window`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/engine/offscreen.mts`
- **Scopes**: Offscreen (`./engine/offscreen`, `./constants`, `./schema`, `./types`)
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.5`, `@nhiko/capability-interaction-page@*`, `zod@*`
- **AIM**: Deterministic **0-LLM** action-bound 1-fps frame windowing (`1000 ms` slot timer across Window 1 and Window 2, bounded `pending` tracking for late events) that accumulates page events provoked by an aim-backed `actionHash` into `frame-ready` and anti-silence `slot-waiting` pulses (`NO_ACTION_WITHOUT_AIM`).

## Signal Contract (`SignalType`)
### Inputs:
- `frame-window.register-action`: `{ actionHash, aim (required, min 1 char), origin ('assisted' | 'user'), tabId? (int >= 0), slotMs?, maxFrames?, pendingTtlMs?, timestamp? }`.
- `frame-window.mark-pending`: `{ actionHash, aim (required, min 1 char), origin?, tabId?, ttlMs?, timestamp? }`.
- `frame-window.ingest`: `{ event: PageEvent }`.
- `frame-window.cancel`: `{ actionHash?, reason?, clearPending? }`.

### Outputs:
- `frame-window.frame-ready`: `{ frameId, actionHash, origin, aim?, frameIndex (1..2), maxFrames (1..2), tabId (int >= 0; 0 when no web tab is open), url, title, viewport, primaryEvent, events[], isPendingResolution?, timestamp }`.
- `frame-window.slot-waiting`: `{ actionHash, origin, aim, windowIndex (>= 2), tabId?, timestamp }`.
- `frame-window.action-closed`: `{ actionHash, origin, aim?, framesEmitted, reason ('max_frames' | 'expired' | 'superseded' | 'cancelled' | 'moved_to_pending'), movedToPending?, timestamp }`.

## Invariants
- **Strict `NO_ACTION_WITHOUT_AIM` + 2-Window (1 s + 1 s) & Bounded `pending` Tracking**: `register-action` and `mark-pending` strictly require a non-empty `aim`; actions lacking `aim` are rejected at schema validation. Upon Window 1 (`slotMs`, `1000 ms` default) expiring with `0` events (`slotsElapsed < maxFrames`), `OffscreenFrameWindow` keeps `actionHash` alive, opens Window 2, and emits `frame-window.slot-waiting { windowIndex: 2, actionHash, aim }` instead of expiring prematurely. If Window 2 finishes with `0` events on an `origin: 'assisted'` action (`framesEmitted === 0`), it moves `{ actionHash, aim, tabId }` into a bounded `WeakMap` `pendingActions` list (max `3`, default TTL `25_000 ms`) and closes with `reason: 'moved_to_pending'`, `movedToPending: true`. When Window 1 received events and Window 2 closes empty, it emits `reason: 'expired'`; `mark-pending` allows `Brain` to move an unresolved Window 2 action into `pendingActions` as well. `closedHashes` blacklists `actionHash` **only** when closing with `reason === 'max_frames'` (or upon pending resolution), never on `cancelled`, `expired`, `superseded`, or `moved_to_pending`. Late matching `page-event`s resolve against `pendingActions` in 3 tiers (`entry.actionHash === event.actionHash`, then unowned `entry.tabId === event.tabId`, then most recent pending action on `event.eventType === 'load'` while `activeAction === null`) and emit `frame-ready { ..., isPendingResolution: true, aim }` without disturbing a newer unrelated `activeAction`.
- **Tab-agnostic assisted event accumulation**: While an `origin: 'assisted'` window is open, `shouldBindAssistedEvent` accepts any incoming page event (`active.origin === 'assisted'`) regardless of `event.tabId`, and `bindAssistedEvent` rewrites `{ ...event, actionHash: active.actionHash, origin: active.origin }` without mutating or pinning `active.tabId` (so `target="_blank"` clicks, `NEW_TAB` searches, redirects, and `storage` events all feed the active assisted window without closing as `superseded`; emitted `FrameReady.tabId` comes from `primaryEvent.tabId`).
- **Zero class instance fields** (`CAPABILITY_NO_INSTANCE_FIELDS`), all runtime timers/pending state inside `RUNTIME_MAP` (`WeakMap`), `1 Handler = 1 Pulso`, `NO_MIX_UPDATE_AND_PULSE`, `SINGLE_RETURN`, `MAX_BRANCH_DEPTH <= 1`, `NO_NESTED_CALL_AS_ARG`, `SINGLE_CALL_SITE_AFTER_BRANCH`, and 0 functions in `constants.mts`, `schema.mts`, and `types.mts`.
