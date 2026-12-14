# Communication (`@nhiko/capability-communication`)

- **Kind**: Capability (`Capability<Body>`)
- **ID**: `communication`
- **Package**: `@nhiko/capability-communication`
- **Source Files**: `src/base.mts`, `src/schema.mts`, `src/types.mts`, `src/decorators.mts`, `src/engine/index.mts`, `src/engine/offscreen.mts`, `src/pages/index.mts`
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.5`
- **Invariants**: `0 helpers.mts`, estado runtime de listeners y namespaces encapsulado en `WeakMap` (cero campos de instancia), Single Return y `1 Handler = 1 Pulso`.
- **AIM**: Reactively coordinate and synchronize state across extension execution contexts (ServiceWorker, Offscreen, Pages, Shards) via Chrome Session Storage bridge

## Signal Contract (`SignalType`)
- `SignalType.SET` = `"communication.set"`
- `SignalType.SET_COMPLETED` = `"communication.set-completed"`
- `SignalType.GET` = `"communication.get"`
- `SignalType.CHANGED` = `"communication.changed"`

## Data Types (`DataType`)
- `DataType.BODY` = `"Body"`
- `DataType.SET_PAYLOAD` = `"SetPayload"`
- `DataType.GET_PAYLOAD` = `"GetPayload"`
- `DataType.CHANGED_PAYLOAD` = `"ChangedPayload"`

## Disposition Inputs (`inputs`)
| Signal | Handler | DataType | Schema | Description |
| :--- | :--- | :--- | :--- | :--- |
| `SignalType.SET` | `handleSet` | `DataType.SET_PAYLOAD` | `setPayloadSchema` | Persist or update an event envelope in session storage |
| `SignalType.GET` | `handleGet` | `DataType.GET_PAYLOAD` | `getPayloadSchema` | Read signal envelope state for one or more events |

## Disposition Outputs (`outputs`)
| Signal | DataType | Schema | Description |
| :--- | :--- | :--- | :--- |
| `SignalType.SET_COMPLETED` | `DataType.CHANGED_PAYLOAD` | `changedPayloadSchema` | Confirmation of persisted signal envelope |
| `SignalType.CHANGED` | `DataType.CHANGED_PAYLOAD` | `changedPayloadSchema` | Notification of a modified signal envelope across contexts |

## Body Schema (`bodySchema`)
- `id`: `z.string().optional()`
- `namespace`: `z.string().optional()`
- `events`: `z.array(z.string().min(1)).readonly().optional()`

## Schemas
- `setPayloadSchema`: `{ event: string, value?: unknown, stream?: ReadableStream }`
- `getPayloadSchema`: `{ events?: readonly string[], event?: string }`
- `changedPayloadSchema`: `{ event: string, key: string, value?: unknown, writerId?: string, timestamp?: number }`

## Decorators (`src/decorators.mts`)
- `@onStorageChanged<T = unknown>(targetEvent: string)`:
  - Filtra señales de `communication.changed` comparando `(payload?.event ?? payload?.key) === targetEvent`.
  - Desempaqueta automáticamente `payload.value` en `signal.value` con tipado estricto `T`.
  - Si la señal recibida no corresponde a `targetEvent`, omite la ejecución del handler.
  - Auto-registra cada handler (junto a su `methodKey`) en un registro `WeakMap` a nivel de módulo (`STORAGE_HANDLERS_BY_OWNER`, cero campos de instancia): mediante `contextOrKey.addInitializer(...)` por instancia en TypeScript Stage 3 y sobre el prototipo (`target`) en Stage 2 (`experimentalDecorators`), preservando la compatibilidad 100 % con llamadas directas (`this.onX(signal)`).
  - Compatible con TypeScript Stage 3 y experimentalDecorators, preservando la firma `SignalHandler` para `disposition.inputs`.
- `dispatchStorageChanged(owner: object, rawSignal: Signal): void`:
  - Resuelve `payload?.event ?? payload?.key` recorriendo `owner` y toda su cadena de prototipos (`Object.getPrototypeOf(...)` hasta `Object.prototype`) sobre `STORAGE_HANDLERS_BY_OWNER`, deduplicando por `methodKey` / `handler` cuando un método heredado está sombreado e invocando cada handler aplicable pasando `rawSignal`, eliminando el fan-out manual dentro de `handleCommunicationChanged`.

## Helper Functions & Methods
- `writeSignal(event: string, value: unknown, writerId?: string): Promise<void>` (exportado en `./engine`, `./engine/offscreen` y `./pages`): Persiste directamente una señal con clave `signal::<event>` y envelope `{ event, key, value, writerId, timestamp }` en Session Storage utilizando el bridge multiplataforma.
- `consumeStreamToStorage(event: string, stream: ReadableStream, writerId?: string): Promise<void>`: Drena asíncronamente un `ReadableStream` persistiendo chunks y acumulado hacia Session Storage mediante un `WritableStream` con throttling adaptativo (250ms o 48 caracteres para texto, inmediato para deltas de objetos), emitiendo `{ chunk, accumulated, done }` hacia `communication.changed`.
- `readSignal<T = unknown>(event: string): Promise<T | undefined>` (exportado en `./engine`, `./engine/offscreen` y `./pages`): Lee de forma reactiva o en frío el valor persistido de una señal `signal::<event>`.
- `StoredSignalEnvelope<T = unknown>` (exportado en `./types`, `./engine`, `./engine/offscreen` y `./pages`): Tipo del sobre persistido en Session Storage `{ event, key, value?, writerId, timestamp }`.
- `Communication.addSignalListener<T = unknown>(event: string, callback: (value: T, envelope: StoredSignalEnvelope<T>) => void): () => void`: Suscripción directa y desacoplada a cambios en Session Storage por clave de evento, retornando función de desuscripción.
- `Communication.prototype.set(event, value)` y `Communication.prototype.get(event)`: Métodos de instancia para interacción directa con storage.
- `TRUSTED_CONTEXTS Access Level`: Al inicializarse en Engine (Service Worker), `Communication` invoca `chrome.storage.session.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' })`, de modo que solo contextos de extensión (Service Worker, Pages, Offscreen vía bridge) leen o escriben el bus de sesión; los scripts inyectados en páginas web (contextos no fiables) no tienen acceso.
- `Bridge sender validation`: el handler `runtime.onMessage` del bridge (`get`/`set` para Offscreen) solo atiende mensajes cuyo `sender.id === chrome.runtime.id` y cuyo `sender.url` pertenece al origen `chrome-extension://<id>/` (`isTrustedBridgeSender`), rechazando scripts inyectados en pestañas web.

