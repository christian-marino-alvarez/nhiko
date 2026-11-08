# StreamTransformer (`@nhiko/capability-stream-transformer`)

- **Kind**: Capability (`Capability<StreamTransformerBody>`)
- **ID**: `stream-transformer` (Engine) / `offscreen-stream-transformer` (Offscreen)
- **Package**: `@nhiko/capability-stream-transformer`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/engine/index.mts`, `src/engine/offscreen.mts`
- **Scopes**: Engine / Offscreen (`./engine`, `./engine/offscreen`, `./constants`, `./types`, `./schema`)
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.4`, `zod`
- **AIM**: Transformar streams de texto o JSON en objetos validados chunk por chunk mediante Zod, aislando fallbacks de function calling en Engine y Offscreen

## Scopes
- **`./engine` (`StreamTransformer`)**: En Service Worker.
- **`./engine/offscreen` (`OffscreenStreamTransformer`)**: En documento Offscreen.
