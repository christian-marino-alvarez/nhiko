# Workflow Capability (`@nhiko/capability-workflow`)

- **Kind**: Capability (`Capability<WorkflowBody>`)
- **ID**: `workflow`
- **Package**: `@nhiko/capability-workflow`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/engine/index.mts`, `src/engine/offscreen.mts`
- **Scopes**: Engine / Offscreen (`./engine`, `./engine/offscreen`, `./constants`, `./schema`, `./types`)
- **AIM**: Pure gated workflow state machine (`WorkflowState -> WorkflowState`) across the 5 canonical states (`speech | navigate | interaction | analyze | results`), keeping the exact same `WorkflowState` schema in input and output (`{ current, purpose, outputSpec, input, output, gates, tools, gatesMet, transition, updateSource? }`), chaining `output(A) -> input(B)` across transitions, declaring `owner: 'llm' | 'system'` and `gates: string[]` prerequisites per gate, authorized WebMCP tool descriptors per state (`tools`), Zod-derived `workflowStatePromptSchema` + `formatZodSchemaDescriptionsForPrompt(...)`, and deterministic gate validation before transitioning.

## Signal Contract (`SignalType`)
### Inputs:
- `workflow.configure` (`WorkflowState`)
- `workflow.transition` (`WorkflowState`)
- `workflow.reset` (`{ language?, context? }`)

### Outputs:
- `workflow.state` (`WorkflowState`)
- `workflow.error` (`{ operation, message }`)

## States, Gates & State-Scoped WebMCP Tools
- **`speech`**: Tools `save_requirements`, `get_requirements`, `save_user_data` (`user-data.call`). Gates to `navigate`: `requirements_defined`, `requirements_saved`, `user_confirmed`.
- **`navigate`**: Tools `DEFAULT_NAVIGATION_TOOLS` (`navigation.call`). Gates: `user_requests_interaction` -> `interaction`, `user_requests_analysis` -> `analyze`, `user_modifies_requirements` -> `speech`.
- **`interaction`**: Tools `DEFAULT_PAGE_INTERACTION_TOOLS` (`page-interaction.call`). Gates: `navigation_triggered` -> `navigate`, `user_requests_analysis` -> `analyze`, `user_modifies_requirements` -> `speech`.
- **`analyze`**: Tools `inspect_page` (`page-interaction.call`) + `query_properties`, `get_requirements`, `query_advisor_knowledge`, `query_appointments`, `query_favorite_pages` (`user-data.call`). Gate: `analysis_completed` -> `results`.
- **`results`**: Tools `build_user_report`, `save_property`, `save_appointment`, `save_favorite_page` (`user-data.call`). Gates: `user_requests_navigation` -> `navigate`, `user_requests_interaction` -> `interaction`, `user_modifies_requirements` -> `speech`.

## Invariants
- Zero class fields (`UCA_NO_INSTANCE_FIELDS`), `1 Handler = 1 Pulso` (`stateEventId`, `errorEventId`), `Single Return`, zero functions in `constants.mts` (`CONSTANTS_NO_LOGIC`), and 100% English source code (`CODE_IN_ENGLISH`).
