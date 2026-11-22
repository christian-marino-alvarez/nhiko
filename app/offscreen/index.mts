import { Communication } from '@nhiko/capability-communication/engine/offscreen';
import { OffscreenBrowser } from '@nhiko/capability-browser/engine/offscreen';
import { EngineTelemetry } from '@nhiko/capability-telemetry/engine';
import { OffscreenMedia } from '@nhiko/capability-media/engine/offscreen';
import { OffscreenAssistantUca } from '@nhiko/uca-assistant/engine/offscreen';
import { OffscreenNavigationUca } from '@nhiko/uca-navigation/engine/offscreen';

console.log('[Nhiko:Offscreen] Offscreen runtime document initialized');

const bus = new EventTarget();

const telemetry = new EngineTelemetry();
telemetry.innervate(bus);

const communication = new Communication();
communication.innervate(bus);

const offscreenBrowser = new OffscreenBrowser();
offscreenBrowser.innervate(bus);

const offscreenMedia = new OffscreenMedia();
offscreenMedia.innervate(bus);

// OffscreenAssistantUca mantiene exclusivamente la sesión conversacional limpia
const offscreenAssistant = new OffscreenAssistantUca();
offscreenAssistant.innervate(bus);

// OffscreenNavigationUca mantiene sincronizado el espejo ligero del objeto NavigationSession (cero LLM)
const offscreenNavigation = new OffscreenNavigationUca();
offscreenNavigation.innervate(bus);
