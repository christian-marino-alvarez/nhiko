# Summarizer Capability (`@nhiko/capability-summarizer`)

- **Kind**: Capability (`Capability<SummarizerBody>`)
- **ID**: `summarizer`
- **Package**: `@nhiko/capability-summarizer`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/engine/index.mts`, `src/engine/offscreen.mts`
- **Scopes**: Engine / Offscreen (`./engine`, `./engine/offscreen`, `./constants`, `./schema`, `./types`)
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.4`, `zod@*`
- **AIM**: Resumir el historial de diálogo de la sesión mediante Chrome Built-in AI `Summarizer` API para preservar memoria compacta entre rotaciones de contexto

## Signal Contract (`SignalType`)
### Inputs:
- `SignalType.SUMMARIZE` = `"summarizer.summarize"` (`{ text, context?, type?, format?, length?, language?, requestId? }`)
- `SignalType.DESTROY` = `"summarizer.destroy"`

### Outputs:
- `SignalType.SUMMARIZED` = `"summarizer.summarized"` (`{ summary, requestId?, sourceLength, summaryLength, usedFallback? }`)
- `SignalType.ERROR` = `"summarizer.error"` (`{ operation, message, requestId? }`)

## Implementation (`OffscreenSummarizer`)
- Encapsula `globalThis.Summarizer` (`availability === 'available' | 'readily'`, `create`, `summarize`) y `self.ai.summarizer` con fallback extractivo automático (`DEFAULT_SUMMARIZER_MAX_FALLBACK_CHARS`, conservando el tramo inicial para resúmenes DOM `requestId: 'dom-*'` y el tramo reciente para sesiones conversacionales) si la API nativa no está lista o disponible, propagando `requestId` tanto en `summarizer.summarized` como en `summarizer.error`.
- Cumple `1 Handler = 1 Pulso`, `Single Return`, cero variables de clase (instancia nativa almacenada en `WeakMap<OffscreenSummarizer, ChromeSummarizerInstance>`) y `constants.mts` 100% libre de funciones.
