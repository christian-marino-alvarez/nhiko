# Nhiko — Instrucciones Globales del Proyecto

Extensión Chrome MV3 reactiva construida sobre `@christian-marino-alvarez/uca-core`.

---

## 1. Reglas Obligatorias (`Always-On`)

Antes de escribir o modificar código, consulta y aplica estrictamente:

- **Estilo, Clean Code y Orden Interno**: [.agents/rules/coding-style.md](.agents/rules/coding-style.md)
  - Código 100% en inglés (`CODE_IN_ENGLISH`), valores visibles en idioma de sesión (`SESSION_LANGUAGE_VALUES`), reglas abstractas y agnósticas (`LANGUAGE_AGNOSTIC_ABSTRACT_RULES`, cero comandos/palabras hardcodeadas por idioma, incluido barge-in léxico), `SINGLE_RETURN`, `MAX_BRANCH_DEPTH <= 1`, `NO_NESTED_CALL_AS_ARG`, `SINGLE_CALL_SITE_AFTER_BRANCH`, minimalismo sin sobre-métodos (`NO_OVERENGINEERING`), separación estática sin funciones ni lógica en `constants.mts` (`CONSTANTS_NO_LOGIC`), `schema.mts` (`SCHEMA_NO_LOGIC`) y `types.mts` (`TYPES_NO_LOGIC` vía `z.infer`), y orden interno de clase.
- **Arquitectura UCA**: [.agents/rules/uca-architecture.md](.agents/rules/uca-architecture.md)
  - Taxonomía (Capability primitiva vs UCA vs UCA como Capability), minimalismo y fronteras estrictas (`BRAIN_PURE_REASONER`, `CAPABILITY_PURE_API_EXECUTOR`, `NO_OVERENGINEERING`), uso obligatorio de decoradores y primitivas nativas de `@christian-marino-alvarez/uca-core` (`UCA_NATIVE_DECORATORS_AND_TOOLS`, `@onDispositionPresent`/`Equal`/`Changed`, `DispositionSignal.GET` → `PROVIDE`), scopes MV3 sin `src/index.mts`, comunicación intra-dominio (señales y handlers independientes, `1 Handler = 1 Pulso`, `NO_MIX_UPDATE_AND_PULSE`) y cross-dominio (`@nhiko/capability-communication`, `@nhiko/capability-storage`).

---

## 2. Sistema `SUMMARIES`: Qué Son y Para Qué Sirven

Nhiko utiliza un sistema de documentación contractual en dos niveles bajo el protocolo **`SUMMARY-FIRST`**:

### 2.1 Índice Maestro ([SUMMARIES.md](SUMMARIES.md))
- **Qué es**: El catálogo unificado de todas las Capabilities (`packages/capabilities/*`) y UCAs (`packages/ucas/*`) del workspace, junto con sus scopes, entradas/salidas principales y enlaces directos.
- **Para qué sirve**: Localizar de inmediato qué componente es dueño de cada dominio, herramienta o señal sin recorrer ni leer los árboles `.mts` del proyecto.

### 2.2 Contrato por Paquete (`packages/{ucas,capabilities}/<name>/SUMMARY.md`)
- **Qué es**: La especificación de caja negra de un componente concreto (`AIM`, ámbitos MV3, dependencias en `catalog()`, señales `Inputs` / `Outputs`, payloads e invariantes).
- **Para qué sirve**: Permitir que cualquier agente o consumidor integre o depure la comunicación con ese paquete **sin abrir su código fuente `.mts`**, evitando acoplamiento a detalles internos y reduciendo drásticamente el consumo de contexto.

### 2.3 Flujo Operativo `SUMMARY-FIRST` (Obligatorio)
1. **Antes de abrir ningún `.mts`**, lee [SUMMARIES.md](SUMMARIES.md) y el `SUMMARY.md` del paquete afectado.
2. **Solo lee `.mts`** de los paquetes que vayas a modificar en la tarea actual (nunca abras `.mts` de otros paquetes solo para consultar señales o tipos).
3. **Actualiza en el mismo cambio** el `SUMMARY.md` del paquete y su entrada en [SUMMARIES.md](SUMMARIES.md) siempre que cambien `inputs`, `outputs` o invariantes.

---

## 3. Verificación Obligatoria

Ninguna tarea de código se da por terminada sin pasar con código de salida `0`:

1. `npx tsc --noEmit`
2. `node scripts/check-uca.mjs --strict-all`
3. `node scripts/check-uca.mjs --strict-all --strict-branching` (en los paquetes tocados)
4. `npm run build`
