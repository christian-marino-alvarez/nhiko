# @nhiko/capability-communication

Capability UCA de comunicación reactiva basada en `chrome.storage.session`, adaptada de la implementación existente de Nhiko (`packages(4).zip`). No necesita scope, destinatario, `SEND` ni envelopes de transporte.

- Entradas: `communication.set`, `communication.get`.
- Salidas: `communication.set-completed`, `communication.changed`.
- Suscripciones: `body.events` en la disposición de la capability.
- Claves: `signal::<evento>`.
- Los cuatro entrypoints (`engine`, `pages`, `shard`, `offscreen`) exportan **la misma** clase.
- Incluye el puente original para contextos sin acceso nativo a `chrome.storage.session`.

## Ejemplo de catálogo

```ts
const disposition = this.createDisposition(
  Communication.disposition,
  Communication.AIM,
  'communication',
  { events: ['onboarding.completed', 'assistant.ready'] },
);
return [Communication as unknown as CapabilityConstructor, disposition];
```

**Nota:** El código base se ha conservado para mantener el comportamiento del proyecto. La disponibilidad de `onInnervated()` y las dependencias deben verificarse contra la versión instalada de UCA Core. En content scripts, `storage.session` requiere permisos/acceso apropiado o el puente existente.
