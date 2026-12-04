# TaskInterpreter Capability (`@nhiko/capability-task-interpreter`)

- **Kind**: Capability (`Capability<TaskInterpreterBody>`)
- **ID**: `offscreen-task-interpreter`
- **Package**: `@nhiko/capability-task-interpreter`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/helpers.mts`, `src/engine/offscreen.mts`
- **Scopes**: Offscreen (`./engine/offscreen`, `./constants`, `./schema`, `./types`)
- **AIM**: Deterministic **0-LLM**, domain-agnostic task result aggregator and synthesis gate. Inspects collected `TaskStepResult[]`, skips unnecessary LLM synthesis (`task-interpreter.noop`) when steps produce no interpretable output or when the trailing successful step carries `shortCircuit: true` (e.g. an action triggered a page navigation that supersedes earlier reads), builds consolidated text or multimodal payloads (`task-interpreter.ready`, selecting the latest step's `mediaDataUrl`) when read/media/presentable data is present, and parses structured interpretation outputs (`task-interpreter.interpreted`).

## Signal Contract (`SignalType`)
### Inputs:
- `task-interpreter.evaluate`: `{ taskId, goal, results }`
- `task-interpreter.parse`: `{ taskId, rawOutput }`

### Outputs:
- `task-interpreter.noop`: `{ taskId, goal, combinedSummary, timestamp }`
- `task-interpreter.ready`: `{ taskId, goal, modality: 'text' | 'multimodal', combinedSummary, mediaDataUrl?, results, timestamp }`
- `task-interpreter.interpreted`: `{ taskId, spokenSummary, facts, timestamp }`

## Invariants
- 100% deterministic (0 LLM), domain-agnostic (zero knowledge of pages, real-estate, or prompts).
- Native `@onDispositionPresent` decorators on `pendingNoop`, `pendingReady`, and `pendingInterpreted` with zero synthetic `*EventId` counters, zero class fields (`CAPABILITY_NO_INSTANCE_FIELDS`), zero `async`/`await`, `Single Return`, `MAX_BRANCH_DEPTH <= 1`, `NO_NESTED_CALL_AS_ARG`, `constants.mts` 0 functions (`CONSTANTS_NO_LOGIC`), `types.mts` via `z.infer`.
