# StreamPipeline (`@nhiko/capability-stream-pipeline`)

- **Kind**: Capability (`Capability<StreamPipelineBody>`)
- **ID**: `offscreen-stream-pipeline`
- **Package**: `@nhiko/capability-stream-pipeline`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/engine/offscreen.mts`
- **Scopes**: Offscreen (`./engine/offscreen`, `./constants`, `./schema`, `./types`)
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.5`, `zod`
- **AIM**: Domain-agnostic sequential Web Streams pipeline (`ReadableStream -> TransformStream -> WritableStream`) with strict 1-in-flight backpressure, bounded priority/coalescing buffer, pause/resume gate without prefetch leaks, stage watchdogs, generation-safe reset, and multi-instance owner isolation.

## Signal Contract (`SignalType`)
### Inputs:
- `stream-pipeline.configure`: `{ initialPaused?, maxBuffered?, transformTimeoutMs?, writeTimeoutMs? }` — set defaults (`maxBuffered = 16`, `transformTimeoutMs = 25000`, `writeTimeoutMs = 15000`); `initialPaused` applies only on first configuration when no manual `pause`/`resume` toggle occurred yet.
- `stream-pipeline.enqueue`: `{ item, coalesceKey?, priority? }` — enqueue item into bounded buffer (replaces matching `coalesceKey` in-place; drops lowest-priority oldest entry when buffer exceeds `maxBuffered`, so with equal default `0` priority the oldest entry is dropped and higher-priority/newer items survive).
- `stream-pipeline.transformed`: `{ id, output?, skip? }` — resolve active `TransformStream` stage (forwards `output` to `WritableStream` or skips write and emits `drained { skipped: true }`).
- `stream-pipeline.written`: `{ id }` — acknowledge completion of active `WritableStream` stage and emit `drained { skipped: false }`.
- `stream-pipeline.fail`: `{ id, stage?, reason? }` — fail active `transform` or `write` stage cleanly, emit `stream-pipeline.error` (never `drained`), and unlock next item.
- `stream-pipeline.pause`: `{ reason?, timestamp? }` — pause pumping buffered items without prefetching into `TransformStream`; sets `hasManualGateToggle = true`.
- `stream-pipeline.resume`: `{ reason?, timestamp? }` — resume sequential pumping of buffered items; sets `hasManualGateToggle = true`.
- `stream-pipeline.reset`: `{ reason?, timestamp? }` — increment generation counter, clear buffer and active timers, resolve pending deferreds cleanly (`cancelled`, never rejecting), and clear transient output slots.

### Outputs:
- `stream-pipeline.process`: `{ id, item, timestamp }` — active item entered `TransformStream` (`id` uses internal monotonic `sp_*`).
- `stream-pipeline.write`: `{ id, output, timestamp }` — transformed item entered `WritableStream`.
- `stream-pipeline.drained`: `{ id, skipped, timestamp }` — item completed write (`skipped: false`) or bypassed write (`skipped: true`).
- `stream-pipeline.error`: `{ id?, operation, message, timestamp }` — schema validation failure, explicit `fail`, or stage watchdog timeout.

## Invariants
- **Native Web Streams Without Reader Loops**: Uses `ReadableStream.pipeThrough(TransformStream(transformer, { highWaterMark: 1 }, { highWaterMark: 0 })).pipeTo(WritableStream(sink, { highWaterMark: 1 }))` with zero `getReader()` and zero `while (true)` loops.
- **Zero Prefetch Leak & Strict Backpressure**: `pumpNext()` enqueues one item into `ReadableStream` only when `!paused && activeItemId === null && buffer.length > 0`, selecting highest-priority FIFO entry. `activeItemId` stays locked across `TransformStream -> WritableStream` until `drained` or `error` completes (`pumpNext()` executes after `updateDisposition()` so synchronous `pause` inside `drained` prevents pumping the next item).
- **Zero Instance Fields & Full Teardown**: All runtime handles, buffers, deferreds, flags, and timers live in module-level `WeakMap<OffscreenStreamPipeline, PipelineRuntime>`; `public override denervate(): void` cancels timers/deferreds, closes stream controller, deletes the `WeakMap` entry, and calls `super.denervate()`.
- **Multi-Instance Isolation**: All 8 input handlers enforce `isSignalFromOwner(signal)` (`<ownerId>:<capabilityId>` vs unprefixed standalone).
- **Reactive Slots**: 4 `@onDispositionPresent` slots (`pendingProcess`, `pendingWrite`, `pendingDrained`, `pendingError`) cleared atomically via `buildClearedOutputSlotsPatch()` on every `updateDisposition()`.
- `1 Handler = 1 Pulso`, `NO_MIX_UPDATE_AND_PULSE`, `SINGLE_RETURN`, `MAX_BRANCH_DEPTH <= 1`, `NO_NESTED_CALL_AS_ARG`, `SINGLE_CALL_SITE_AFTER_BRANCH`, `CONSTANTS_NO_LOGIC`, `SCHEMA_NO_LOGIC`, `TYPES_NO_LOGIC`.
