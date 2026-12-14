# StreamTransformer (`@nhiko/capability-stream-transformer`)

- **Kind**: Capability (`Capability<StreamTransformerBody>`)
- **ID**: `stream-transformer` (Engine) / `offscreen-stream-transformer` (Offscreen)
- **Package**: `@nhiko/capability-stream-transformer`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/schema-json-stream.mts`, `src/engine/index.mts`, `src/engine/offscreen.mts`
- **Scopes**: Engine / Offscreen (`./engine`, `./engine/offscreen`, `./constants`, `./types`, `./schema`)
- **AIM**: 100% schema-driven, domain-agnostic per-key JSON stream parser (`ReadableStream<StreamFieldChunk>`) and chunk-gating/recording capability (`stream-transformer.{gate,drop}` → `stream-transformer.{gated,completed}`) for live Web Streams.

## Signal Contract (`SignalType`)
### Inputs:
- `stream-transformer.transform`: `{ stream, schema?, streamId?, emitFields?, emitItemKeys? }`
- `stream-transformer.gate`: `{ stream, key?, streamId?, allowEmit?, timestamp? }`
- `stream-transformer.drop`: `{ streamId?, reason?, timestamp? }`

### Outputs:
- `stream-transformer.transformed`: `{ stream: ReadableStream<StreamFieldChunk>, streamId?, timestamp? }`
- `stream-transformer.item`: `{ key, item, index, streamId?, timestamp }`
- `stream-transformer.fields`: `{ fields: Record<string, unknown>, streamId?, timestamp? }`
- `stream-transformer.gated`: `{ stream: ReadableStream<string>, streamId, timestamp }`
- `stream-transformer.completed`: `{ text, fields?, streamId, timestamp }`
- `stream-transformer.error`: `{ operation, message, code?, streamId? }`

## Invariants
- **100% Domain-Agnostic JSON Schema Streaming (`schema-json-stream.mts`)**: Inspects arbitrary Zod v4 `z.toJSONSchema()` `schema.properties` (`type: 'string'`, `type: ['string', 'null']`, `anyOf`/`oneOf`, `nullable: true`) or dynamically accepts all top-level keys when `schema` is omitted. Emits live `{ key, delta, done: false }` chunks for string properties, `{ key, item, index, done: false }` chunks for allowed top-level array properties (`'ARRAY_VALUE'` phase), `{ key, value, done: true }` upon field completion, `isFallback: true` on plain-text streams using the first declared string property (or `'text'`), caps string fields cleanly at `MAX_STRING_FIELD_CHARS = 1200` without aborting trailing fields, reserves `JSON_LOOP_ABORT` strictly for `hasInlineRepetitionLoop`, applies leaked-JSON-key guard, `POST_FIELD_WHITESPACE_ABORT_CHARS = 32`, CJK-preserving control-char sanitization, and `NULL_LIKE_SCHEMA_VALUES` normalization exclusively on nullable fields. Emits `stream-transformer.fields` with `{ fields: Record<string, unknown>, streamId?, timestamp? }` (including `{}` on empty JSON/streams when non-aborted and `emitFields !== false`); setting `emitFields: false` streams live `StreamFieldChunk`s without emitting `stream-transformer.fields`.
- **Schema-Driven Array-Item Streaming (`ARRAY_VALUE` & `emitItemKeys`)**: For allowed top-level keys opening with `[` (disallowed keys stay on `'NON_STRING_VALUE'`), tracks string escapes (`arrayItemInString`, `arrayItemEscape`) so escaped quotes/braces inside nested strings never corrupt depth, emits composite elements (`{...}` / `[...]`) immediately when `arrayItemDepth` drops `1 -> 0` (right on `}`/`]` without waiting for `,` or `]`), emits primitive elements on `,` or `]`, skips malformed elements via `try/catch` around `JSON.parse` without crashing the stream, and emits `{ key, value: items, done: true }` on closing `]` (including `[]` with 0 item chunks). Whenever `emitItemKeys` includes `key`, invokes `onItem` synchronously without reading or `tee()`ing `fieldStream`, updating `pendingItemResult` (`@onDispositionPresent` ordered strictly before `onFieldsPresent`) to pulse `stream-transformer.item` with `{ key, item, index, streamId?, timestamp }` (always preserving `index` so `uca-core` `isValueEqual` never suppresses consecutive identical items in the same ms). Both `emitStreamItem` and `observeDemuxCompletion` guard `this.body?.activeStreamId === streamId` to drop superseded stream events.
- **Per-Key Gate Projection & Recording (`gate` / `drop`)**: When `gate({ stream, key? })` consumes a `ReadableStream<StreamFieldChunk | string>`, it accumulates completed field values (`done: true`), ignores array item chunks (`!done && !delta`), forwards only matching `key` (or `isFallback: true` / plain string) deltas as `string` chunks while active, and emits `stream-transformer.completed` with `{ text, fields?, streamId, timestamp }` on clean non-dropped flush.
- **Multi-Instance Owner Isolation (`isSignalFromOwner`)**: When cataloged on a shared `EventTarget` with `<ownerId>:<capabilityId>` IDs, `handleTransform`, `handleGate`, and `handleDrop` process only signals whose `signal.source === ownerId` (or unprefixed standalone IDs).
- **Per-Gate Latch & Supersede Safety**: Active gate state (`{ streamId, dropped }`) resides strictly in module-level `WeakMap` (`ACTIVE_GATE_BY_INSTANCE`, zero instance fields) using a monotonic `gateSequence` fallback ID. Starting a new gate marks any prior active gate `dropped = true`, `stream-transformer.drop` drops only matching `streamId` (or any active gate when omitted), and `onDenervated()`/`denervate()` drops and clears active gate state.
- **Reactive Slots**: Semantic `@onDispositionPresent` output slots (`pendingTransformedResult`, `pendingItemResult`, `pendingFieldsResult`, `pendingGatedResult`, `pendingCompletedResult`, nullable with `null` defaults in `DEFAULT_STREAM_TRANSFORMER_BODY`), zero synthetic `*EventId` counters, and atomic `buildClearedOutputSlotsPatch()` cleanup of all transient slots (`lastError` + 5 `pending*` slots) on every `this.updateDisposition(...)`.
