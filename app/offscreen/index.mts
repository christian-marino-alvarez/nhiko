import { Communication } from '@nhiko/capability-communication/engine/offscreen';
import { OffscreenBrowser } from '@nhiko/capability-browser/engine/offscreen';

console.log('[Nhiko:Offscreen] Offscreen runtime document initialized');

const communication = new Communication();
communication.innervate();

const offscreenBrowser = new OffscreenBrowser();
offscreenBrowser.innervate();
