import { EngineTelemetry } from '@nhiko/capability-telemetry/engine';
import { AppUca } from '@nhiko/uca-app/engine';

console.log('[Nhiko:Engine] Service Worker runtime initialized');

const bus = new EventTarget();

const telemetry = new EngineTelemetry();
telemetry.innervate(bus);

const appUca = new AppUca('Nhiko');
appUca.innervate(bus);