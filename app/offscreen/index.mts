import { Communication } from '@nhiko/capability-communication/engine/offscreen';
import { OffscreenBrowser } from '@nhiko/capability-browser/engine/offscreen';
import { OffscreenPromptApiUca } from '@nhiko/uca-prompt-api/engine/offscreen';

console.log('[Nhiko:Offscreen] Offscreen runtime document initialized');

const communication = new Communication();
communication.innervate();

const offscreenBrowser = new OffscreenBrowser();
offscreenBrowser.innervate();

const offscreenPromptApi = new OffscreenPromptApiUca();
offscreenPromptApi.innervate();
