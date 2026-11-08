import { Communication } from '@nhiko/capability-communication/engine/offscreen';
import { OffscreenBrowser } from '@nhiko/capability-browser/engine/offscreen';
import { EngineTelemetry } from '@nhiko/capability-telemetry/engine';
import { OffscreenAssistantUca } from '@nhiko/uca-assistant/engine/offscreen';

console.log('[Nhiko:Offscreen] Offscreen runtime document initialized');

const telemetry = new EngineTelemetry();
telemetry.innervate();

const communication = new Communication();
communication.innervate();

const offscreenBrowser = new OffscreenBrowser();
offscreenBrowser.innervate();

// OffscreenAssistantUca innerva OffscreenLlmUca, que a su vez innerva OffscreenStreamTransformer y OffscreenPromptApiUca
const offscreenAssistant = new OffscreenAssistantUca();
offscreenAssistant.innervate();
