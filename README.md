# Nhiko

**Nhiko** es una extensión de navegador construida mediante arquitectura **UCA (Unitary Cognitive Architecture)** bajo `@christian-marino-alvarez/uca-core@0.1.4` y TypeScript en Google Chrome Manifest V3.

## Arquitectura

- **Engine** (`app/engine`): Service Worker de ciclo de vida, almacenamiento y conectividad.
- **Pages** (`app/pages`): Interfaz web reactiva (Onboarding, Setup) con diseño espacial Material Design 3.
- **Shards** (`app/shards`): Content scripts aislados inyectados en páginas web.

## Comandos

- `npm run build`: Compila los bundles de Engine, Pages y Shards hacia `dist/`.
- `npm run watch`: Modo observador para desarrollo continuo.

