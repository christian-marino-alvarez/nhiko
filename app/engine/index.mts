import { EngineTelemetry } from '@nhiko/capability-telemetry/engine';
import { AppUca } from '@nhiko/uca-app/engine';


const bus = new EventTarget();

const telemetry = new EngineTelemetry();
telemetry.innervate(bus);

const appUca = new AppUca('Nhiko');
appUca.innervate(bus);