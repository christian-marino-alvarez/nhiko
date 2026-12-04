---
trigger: always_on
---

# Reglas de Codificación, Clean Code y Orden Interno (`Nhiko`)

Estas reglas son **obligatorias** para cualquier modificación o creación de código en el workspace (`packages/ucas/*`, `packages/capabilities/*`, `app/*`).

---

## 1. Idioma y Nomenclatura (`CODE_IN_ENGLISH` y `SESSION_LANGUAGE_VALUES`)

- **Código fuente 100% en inglés (`CODE_IN_ENGLISH`)**: identificadores, nombres de archivos, clases, métodos, funciones, constantes, esquemas Zod, tipos, nombres de señales (`SignalType`), enums canónicos y contratos técnicos internos deben escribirse estrictamente en **inglés**.
  - Enums canónicos de requisitos: `operation` (`'buy' | 'rent' | 'new_build' | 'investment'`), `buildingType` (`'new_build' | 'resale' | 'indifferent'`), `constructionPhase` (`'off_plan' | 'under_construction' | 'key_ready'`), `condition` (`'renovated' | 'good' | 'needs_renovation'`).
- **Valores orientados al usuario en idioma de sesión (`SESSION_LANGUAGE_VALUES`)**: textos visibles, etiquetas UI, resúmenes (`requirementsSummary`), badges de PiP, instrucciones conversacionales y valores libres (`propertyTypes`, `zones`, `mustHave`, `dealBreakers`, `lifestyleNotes`, `orientation`) deben generarse en el idioma activo de la sesión (`'es'` por defecto o el propagado en sesión) usando diccionarios puros en `constants.mts` para traducir enums.
- **Reglas abstractas y agnósticas de idioma (`LANGUAGE_AGNOSTIC_ABSTRACT_RULES`)**: prohibido hardcodear listas de comandos o palabras clave en idiomas concretos (por ejemplo, listas de palabras de parada para barge-in léxico como `para`/`stop`/`espera`), nombres de marca/dominio o ejemplos inline en lógica determinista, prompts agnósticos (`Brain`, `Navigation`, `SessionMemory`) o descripciones de herramientas. Toda detección o decisión (barge-in de respaldo, dedupe de navegación, planificación de flujos) debe basarse en criterios estructurales y agnósticos de idioma (p. ej. tokens no presentes en el eco TTS o metadatos de evento como `source === 'assisted'`) para funcionar en cualquier idioma; solo `Assistant` conserva su rol/persona configurado.

---

## 2. Retorno Único (`SINGLE_RETURN`)

- **Cero *early returns***: toda función o método debe tener como máximo **1 sentencia `return`** al final de su cuerpo (o `0` en métodos `void`).
- Usar bloques positivos `if (...) { ... }`, `if (...) { ... } else { ... }`, `switch (...)` o acumular en una única variable `result`.

```ts
// ❌ Prohibido
function resolveLabel(value?: string): string {
  if (!value) return 'default';
  return value.trim();
}

// ✅ Obligatorio
function resolveLabel(value?: string): string {
  let result = 'default';
  if (value) {
    result = value.trim();
  }
  return result;
}
```

---

## 3. Ramificación Máxima y Clean Code (`MAX_BRANCH_DEPTH`)

- **Límite estricto de ramificación**: como máximo **1 nivel de profundidad `if/else`** por método (`maxIfDepth <= 1`, `elseIf < 2`).
- **Transiciones de estado**: usar `switch (status)` limpio y legible o tablas/mapas de resolución; nunca encadenar múltiples `if / else if`.
- **Descomposición (SRP)**: extraer cada caso o transformación no trivial en métodos/helpers privados pequeños, cohesivos y de responsabilidad única.
- **Sin expresiones densas**: prohibido anidar template literals con ternarios, regex, `.slice()` y `.join()` dentro de una sola expresión (`foo ? \`...${bar ? \`...\` : ''}\` : ''`). Extraer un helper limpio con variables intermedias claras.
- **DRY (No duplicar lógica)**: si dos bloques comparten estructura o construcción de payloads, unificarlos en un helper privado parametrizado.
- **Minimalismo y Anti-Sobre-Métodos (`NO_OVERENGINEERING`)**: evitar crear wrappers triviales, capas de adaptación redundantes, cadenas largas de fallbacks heurísticos o helpers especulativos. Preferir pocos métodos directos y cohesivos ajustados a la responsabilidad mínima de la UCA o Capability.
- **Sin llamadas anidadas como argumento (`NO_NESTED_CALL_AS_ARG`)**: prohibido pasar la invocación de un método o función directamente como parámetro de otra llamada (p. ej. `this.updateDisposition(this.buildTabsQueriedPatch(activeCall, tabs))`). Extraer siempre el valor intermedio a una `const` explícita y legible antes de invocar (`const patch = this.buildTabsQueriedPatch(activeCall, tabs); this.updateDisposition(patch);`), salvo callbacks estándar declarativos de arrays (`.map`, `.filter`).
- **Un único punto de llamada tras ramificación (`SINGLE_CALL_SITE_AFTER_BRANCH`)**: cuando distintas ramas (`if / else if` o `switch / case`) necesitan invocar a la misma función o método (p. ej. `this.createCommand(...)`, `this.updateDisposition(...)`), cada rama debe limitarse a construir sus parámetros o payload de salida, ejecutando la invocación **una sola vez al final del método**.
- **Nombres autoexplicativos**: verbos claros para acciones (`build*Patch`, `resolve*`, `sanitize*`, `format*`, `summarize*`), sin abreviaturas crípticas ni lógica implícita.

---

## 4. Estructura por Archivo y Orden Interno Obligatorio

Cada paquete en `packages/{ucas,capabilities}/<name>` separa estrictamente sus responsabilidades:

1. `src/constants.mts` (**`CONSTANTS_NO_LOGIC`**):
   - **Prohibido**: funciones (`function`, `=>`), constructores dinámicos o lógica ejecutable.
   - **Solo permitido**: constantes puras (`export const ...`), `SignalType`, `DataType`, enums, diccionarios de idioma, prompts/reglas estáticas y `DEFAULT_*_BODY`.
2. `src/schema.mts` (**`SCHEMA_NO_LOGIC`**):
   - **100% estático (cero lógica ni funciones)**: prohibidas funciones (`function`, `=>`), parsers, formatters, sanitizadores o builders dinámicos.
   - **Solo permitido**: esquemas Zod declarativos (`*Schema`, `*BodySchema`) y exportaciones estáticas de esquema derivadas sin funciones propias.
3. `src/types.mts` (**`TYPES_NO_LOGIC`**):
   - **100% estático (cero lógica ni funciones)**: prohibidas funciones o valores ejecutables.
   - **Solo permitido**: tipos TypeScript derivados **estrictamente vía `z.infer<typeof ...>`** desde `schema.mts` (sin duplicar definiciones de interfaces a mano).
   - **Nota sobre helpers puros**: cualquier función pura auxiliar (parsers, formatters, sanitizadores, builders de prompts o compactadores) debe residir en un módulo dedicado (`src/helpers.mts` o `src/utils.mts`) o como método privado en `<scope>.mts`, nunca en `constants.mts`, `schema.mts` ni `types.mts`.
4. `src/<scope>.mts` (`engine/index.mts`, `engine/offscreen.mts`, `pages/index.mts`, `shards/index.mts`):
   - Debe mantener este **orden de miembros** dentro de la clase:
     1. Metadatos y contrato estáticos: `static readonly __ID__`, `static readonly AIM`, `static override disposition`.
     2. `public constructor(...)`.
     3. Ciclo de vida / composición: `protected override catalog()` (en UCAs) u `protected override onInnervated()` (en Capabilities).
     4. Handlers declarativos de señales de entrada (`private handle<SignalName>(signal: Signal): void`), **independientes por señal** (sin routers internos por dominio).
     5. Builders y helpers privados puros (`private build*Patch(...)`, `private resolve*(...)`).
     6. Decoradores reactivos al final de la clase (`@onDisposition*` y `@onStorageChanged` en orden causal).

---

## 5. Estado, Asincronía y Reglas de Prompts

- **Cero campos de instancia mutables (`UCA_NO_INSTANCE_FIELDS`, `CAPABILITY_NO_INSTANCE_FIELDS`)**:
  - En UCAs, todo el estado vive exclusivamente en `disposition.aim.body` y se muta vía `this.updateDisposition(...)`.
  - En Capabilities, el estado reactivo vive en `disposition.aim.body` y los handles no serializables del navegador (`ReadableStream`, `AudioContext`, sesiones nativas, timers) residen en `WeakMap` / estado a nivel de módulo, nunca en propiedades `this.*` de la clase.
- **Cero asincronía ni timers en UCAs (`UCA_NO_ASYNC_OR_TIMER`)**: prohibido `async`, `await`, `Promise`, `setTimeout`, `setInterval` o `queueMicrotask` dentro de UCAs (`packages/ucas/*`). Todo I/O asíncrono o temporización pertenece a Capabilities hoja.
- **Prompts (`PROMPT_KEY_VALUE_REFERENCES`)**: contratos `key:value` con definición única; cero ejemplos inline (`e.g.`); listas finitas declaradas una sola vez en `ENUMS` y referenciadas por nombre de enum.

---

## 6. Verificación Obligatoria Antes de Cerrar Cambios

Toda tarea técnica debe pasar antes de reportar finalización:

1. `npx tsc --noEmit` (0 errores de tipos).
2. `node scripts/check-uca.mjs --strict-all` (0 infracciones estrictas y 0 avisos).
3. `node scripts/check-uca.mjs --strict-all --strict-branching` revisando los paquetes tocados (`MAX_BRANCH_DEPTH`).
4. `npm run build` (compilación y empaquetado sin errores).
