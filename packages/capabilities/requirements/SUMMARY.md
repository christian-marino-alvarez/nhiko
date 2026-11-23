# Requirements Capability (`@nhiko/capability-requirements`)

- **Kind**: Capability (`Capability<RequirementsBody>`)
- **ID**: `requirements`
- **Package**: `@nhiko/capability-requirements`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/engine/offscreen.mts`, `src/engine/index.mts`
- **Scopes**: Engine / Offscreen (`./engine`, `./engine/offscreen`, `./constants`, `./schema`, `./types`)
- **AIM**: Normalizar términos al idioma de la sesión, reconciliar coherencia semántica de requisitos inmobiliarios (`reconcileRequirementsCoherence` validando grounding explícito de `minPrice`, `maxPrice`, `minFloor`, `zones` y `operation`, `extractDealBreakersFromText`, `resolveNonNegatedMaxPrice`), calcular firmas deterministas de búsqueda (`computeRequirementsSearchSignature`, `isFreshSearchRequired`), resolver la elección de búsqueda en página activa (`resolveOnpageSearchChoice`) y generar los sub-esquemas JSON GBNF completo y compacto de turno (`buildRequirementsJsonSchema`, `buildCompactTurnRequirementsJsonSchema` de 8 claves planas).

## Signal Contract (`SignalType`)
### Inputs:
- `requirements.sync` (`handleSync`): Sincroniza requisitos reconciliados y genera el payload WebMCP `save_requirements`.
- `requirements.mark-searched` (`handleMarkSearched`): Registra la firma de la última búsqueda ejecutada (`lastExecutedSearchSignature`).
- `requirements.reset` (`handleReset`): Reinicia el estado de requisitos y firmas de búsqueda.

### Outputs:
- `requirements.updated`: Emite `{ requirements, searchSignature, saveCallPayload? }`.
- `requirements.search-marked`: Emite `{ lastExecutedSearchSignature }`.
- `requirements.error`: Emite `{ operation, message }`.

## Invariants
- Cero variables de clase; estado exclusivamente en `disposition.aim.body` (`RequirementsBody`).
- `1 Handler = 1 Pulso` estricto y `Single Return` en todos los métodos y funciones.
- `constants.mts` 100% libre de funciones (`CONSTANTS_NO_LOGIC`) y código fuente estrictamente en inglés (`CODE_IN_ENGLISH`).
