# TaskContext Capability (`@nhiko/capability-task-context`)

- **Kind**: Capability (`Capability<TaskContextBody>`)
- **ID**: `offscreen-task-context`
- **Package**: `@nhiko/capability-task-context`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/helpers.mts`, `src/engine/offscreen.mts`
- **Scopes**: Offscreen (`./engine/offscreen`, `./constants`, `./schema`, `./types`)
- **AIM**: Deterministic **0-LLM**, domain-agnostic context slot validator and single-shot hydration gate. Verifies whether required context slots exist and satisfy optional freshness bounds (`maxAgeMs`) before planning. Guarantees loop-free hydration via `hydratedTaskId === taskId` in `disposition.aim.body`.

## Signal Contract (`SignalType`)
### Inputs:
- `task-context.analyze`: `{ taskId, goal, slots: [{ key, value, updatedAt?, maxAgeMs?, required? }] }`
- `task-context.provide`: `{ taskId, slots: [...] }`
- `task-context.reset`

### Outputs:
- `task-context.refresh-needed`: `{ taskId, goal, missingKeys, timestamp }` (emitted at most once per `taskId`)
- `task-context.ready`: `{ taskId, goal, context, timestamp }`

## Invariants
- 100% deterministic (0 LLM), domain-agnostic (zero knowledge of pages, tabs, or UI).
- Zero class fields (`CAPABILITY_NO_INSTANCE_FIELDS`), zero `async`/`await`, `Single Return`, `1 Handler = 1 Pulso`, `constants.mts` 0 functions (`CONSTANTS_NO_LOGIC`), `types.mts` via `z.infer`.
