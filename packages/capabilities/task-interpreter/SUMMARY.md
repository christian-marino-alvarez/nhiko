# TaskInterpreter Capability (`@nhiko/capability-task-interpreter`)

- **Kind**: Capability (`Capability<TaskInterpreterBody>`)
- **ID**: `offscreen-task-interpreter`
- **Package**: `@nhiko/capability-task-interpreter`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/helpers.mts`, `src/engine/offscreen.mts`
- **Scopes**: Offscreen (`./engine/offscreen`, `./constants`, `./schema`, `./types`)
- **AIM**: Deterministic **0-LLM**, domain-agnostic task result aggregator and synthesis gate. Inspects collected `TaskStepResult[]`, skips unnecessary LLM synthesis (`task-interpreter.noop`) when steps produce no interpretable output, builds consolidated text or multimodal payloads (`task-interpreter.ready`) when read/media data is present, and parses structured interpretation outputs (`task-interpreter.interpreted`).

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
- Zero class fields (`CAPABILITY_NO_INSTANCE_FIELDS`), zero `async`/`await`, `Single Return`, `1 Handler = 1 Pulso`, `constants.mts` 0 functions (`CONSTANTS_NO_LOGIC`), `types.mts` via `z.infer`.
