# PageObserver UCA (`@nhiko/uca-page-observer`)

- **Kind**: UCA (`Uca<PageObserverBody>`, UCA-como-Capability cataloged by `OffscreenBrainUca`)
- **ID**: `offscreen-page-observer`
- **Package**: `@nhiko/uca-page-observer`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/engine/offscreen.mts`
- **Scopes**: Offscreen (`./engine/offscreen`, `./constants`, `./schema`, `./types`)
- **Catalogs**:
  - `OffscreenEmbeddings` (`@nhiko/capability-embeddings/engine/offscreen`)
  - `OffscreenEmbeddingSearch` (`@nhiko/capability-embedding-search/engine/offscreen`)
- **AIM**: Deterministic page-observation state machine and local semantic page memory. Manages `page.observe` injection triggers, single-flight screenshot capture gating with `400 ms` assisted / `1500 ms` user cooldowns and assisted URL dedupe invalidation, page-scoped visual synthesis prompt construction, 1-shot `page.read_text` below-the-fold fallback when active requirements remain unresolved, bounded `lastPageContext` (`1500` chars), and IndexedDB visited-page indexing and cosine/lexical recall (`page-observer.recall-pages` -> `page-observer.pages-recalled`).

## Signal Contract (`SignalType`)
### Inputs:
- `page-observer.sync`: `{ isSuspended?, language?, requirements?, navigationSession?, awaitingSearchPageLoad?, observeOpenTab? }`
- `page-observer.cancel`: `{ reason?, isSuspended? }`
- `page-observer.page-changed`: `{ event, isTurnBusy }`
- `page-observer.page-event`: `{ event, isTurnBusy }`
- `page-observer.capture-after-action`: `{ tool }`
- `page-observer.visual-captured`: `{ callId, imageDataUrl, url?, title?, timestamp }`
- `page-observer.visual-capture-failed`: `{ callId, message }`
- `page-observer.page-text-read`: `{ callId, ok, text, summary }`
- `page-observer.analysis-parsed`: `{ callId, facts, elements, needsFullText, hasQueuedTurn, willTriggerAutoFilter }`
- `page-observer.infer-failed`: `{ callId? }`
- `page-observer.recall-pages`: `{ requestId, query }`
- Child reactions: `embeddings.{embedded,error}`, `embedding-search.{results,error}`

### Outputs:
- `page-observer.observe-needed`, `page-observer.capture-needed`, `page-observer.read-text-needed`, `page-observer.infer-needed`, `page-observer.infer-cancel`, `page-observer.settled`, `page-observer.idle`, `page-observer.pages-recalled`
- Child commands: `embeddings.{embed,index}`, `embedding-search.query`

## Invariants
- Zero cloud LLM access, zero `helpers.mts`, zero class fields (`UCA_NO_INSTANCE_FIELDS`), zero `async`/`await`/`timers` (`UCA_NO_ASYNC_OR_TIMER`), `body: {} as PageObserverBody` (`UCA_CHILD_NON_EMPTY_BODY`), `1 Handler = 1 Pulso`, `NO_MIX_UPDATE_AND_PULSE`, `SINGLE_RETURN`, `MAX_BRANCH_DEPTH <= 1`, `NO_NESTED_CALL_AS_ARG`, `SINGLE_CALL_SITE_AFTER_BRANCH`.
