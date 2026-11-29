# Brain UCA (`@nhiko/uca-brain`)

- **Kind**: UCA (`Uca<BrainBody>`)
- **ID**: `offscreen-brain`
- **Package**: `@nhiko/uca-brain`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/engine/offscreen.mts`
- **Scopes**: Offscreen (`./engine/offscreen`, `./constants`, `./schema`, `./types`)
- **Catalogs**:
  - `Communication` (`@nhiko/capability-communication/engine/offscreen`)
  - `OffscreenLlmUca` (`@nhiko/uca-llm/engine/offscreen`, `LlmRoutingPolicy.REMOTE_ONLY` — Firebase AI Gemini Flash)
  - `OffscreenDispatcherUca` (`@nhiko/uca-dispatcher/engine/offscreen`, deterministic 0-LLM WebMCP runner for `UserData` and `InteractionPage`)
  - `OffscreenNavigationUca` (`@nhiko/uca-navigation/engine/offscreen`, deterministic 0-LLM browser navigation & `NavigationSession` runner)
- **AIM**: Unified Cloud Sistema 2 UCA innervated by `OffscreenAssistantUca`. Serves as the **sole cloud LLM** in Nhiko, eliminating parallel cloud races between navigation and DOM interaction while maintaining shared session memory (`latestRequirements`, `navigationSession`, `pageMap`, `recentDialogs`). Plans single or parallel multi-action native WebMCP function calls (`save_requirements` + `search` / `page_click` using exact `[data-nhiko-id="..."]` selectors, automatically ordering `save_*` writes first, and calling `search` or `page_click` directly when the user rejects sub-zones without emitting redundant city-only `save_requirements`) via `LlmIntent.TOOLING` with a byte-identical static `systemInstruction` (omitting duplicated `TOOLS` descriptions already sent in native `functionDeclarations` to cut ~1,100–1,300 input tokens/turn and maximize Gemini prefix caching), explicit `hasNavigated` in `[BRAIN_REQUEST]`, contact-form-filtered structural `pageMap` (probing `label`, `placeholder`, `name`, `id`, and `selector` to strip lead/alert/recommendation fields like `recommendations-checkbox` and `contact-mail`), dynamic tool scoping (`18` tools before navigation, `<= 25` tools on SERPs with `page_click` prioritized, `<= 29` tools on portals), strict confirmation/question grounding, and a 1-step ReAct navigation follow-up safety net (`turn_plan_followup` over 4 navigation tools, merging freshly persisted `save_requirements` `completed.args` synchronously into `effectiveRequirements` when `user-data.result` omits nested `requirements`) if `save_requirements` finishes alone with saved `zones` while `!hasNavigated` (non-skipped) or on a search-engine results page (`isBrainSerpUrl`, even when `Dispatcher` skips a redundant ungrounded `save_requirements`). Promotes post-`page_click` page transitions within `6000 ms` from `'manual'` to `'assisted'`, routes deterministic execution through `OffscreenDispatcherUca` (`UserData` / `InteractionPage`) and `OffscreenNavigationUca` (`Tabs` / `Windows` / `NavigationSession`), analyzes read/inspection tool results and automatic `interaction.page.map` loads (`page_loaded_summary` gated by `autoSummarizeEnabled && llmSessionReady` with tab-scoped `pageKey = ${tabId}|${url}|${title}` and contact-form-filtered `controls: { filters?, links? }`) via `LlmIntent.CONVERSATIONAL` (`gemini-3.5-flash-lite`, `thinkingLevel: MINIMAL`, sub-second natural human advisor commentary) using language-bound system prompts (`buildBrainPageAnalysisSystemInstruction(language)` / `buildBrainReasoningSystemInstruction(language)`) that flag candid budget gaps against `userRequirements.maxPrice`, reinforce paired locale question punctuation, and lock both `spoken` and a complete `<= 480`-char `facts` inventory (all visible neighborhoods, developers, portals, and price ranges across `visibleText` and `visibleLinks`) to the active session language, and executes deep real-estate comparisons, valuations, and mortgage math via `LlmIntent.REASONING` (`reasoning_analysis`) returning voice-ready `{ spoken, facts }` directly to `Assistant`.

## Signal Contract (`SignalType`)
### Inputs:
- `brain.turn`: `{ turnId, language?, userMessage, assistantSpeech?, previousAssistantQuestion?, activePageTitle?, requirements?, reasoning?, recentDialogs?, timestamp }`
- `brain.cancel`: `{ reason?, preservePersistence? }`
- `brain.set-sync`: `{ pendingAssistantInference, reason? }`
- `brain.get-session`: `{ requestId? }`
- Child/storage reactions: `llm.*`, `dispatcher.*`, `navigation.*`, `communication.changed` (`assistant.listen`, `user-data.snapshot`, `interaction.page.map`)

### Outputs:
- `brain.completed`: `{ callId?, requestId?, purpose, tool, args, result, summary, spokenSummary?, timestamp }`
- `brain.page-changed`, `brain.session-updated`, `brain.sync-updated`, `brain.cancelled`, `brain.failed`
- Child commands: `llm.*`, `dispatcher.execute`, `dispatcher.cancel`, `navigation.execute`, `navigation.cancel`, `navigation.set-sync`, `navigation.get-session`

## Invariants
- Zero class fields (`UCA_NO_INSTANCE_FIELDS`), `syncCatalog`-safe empty `disposition.aim.body: {}` for mutable runtime state, zero `async`/`await`, zero model parameters (delegated exclusively to `LlmUca` via `LlmIntent`), `Single Return`, `1 Handler = 1 Pulso` (`NO_MIX_UPDATE_AND_PULSE`), `constants.mts` 100% free of functions (`CONSTANTS_NO_LOGIC`), Zod-derived `key:value` system prompts (`BRAIN_RULES`, `BRAIN_FOLLOWUP_RULES`, `ANALYSIS_RULES`, `REASONING_RULES`, `RESPONSE_SCHEMA`) under `PROMPT_KEY_VALUE_REFERENCES` with zero inline examples, and `types.mts` strictly via `z.infer` (`CODE_IN_ENGLISH`).
