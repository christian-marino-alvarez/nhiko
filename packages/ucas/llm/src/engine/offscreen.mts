import { type Cooky } from '@christian-marino-alvarez/uca-core';
import { Communication } from '@nhiko/capability-communication/engine/offscreen';
import { OffscreenFirebaseAi } from '@nhiko/capability-firebase-ai/engine/offscreen';
import { OffscreenStreamTransformer } from '@nhiko/capability-stream-transformer/engine/offscreen';
import { OffscreenPromptApiUca } from '@nhiko/uca-prompt-api/engine/offscreen';
import { LlmUca as BaseLlmUca } from './index.mjs';

/**
 * Offscreen LLM UCA (`@nhiko/uca-llm`).
 * Corre dentro del documento Offscreen de Chrome, inervando OffscreenStreamTransformer,
 * OffscreenPromptApiUca y OffscreenFirebaseAi con acceso nativo directo a Window y APIs del navegador.
 */
export class OffscreenLlmUca extends BaseLlmUca {
  static override readonly __ID__ = 'offscreen-llm';
  static override readonly AIM =
    'Orquestar modelos de lenguaje locales y remotos híbridos directamente dentro del documento Offscreen';

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Communication, { source: `${this.id}:${Communication.__ID__}` }),
      this.addToCatalog(OffscreenStreamTransformer, { source: `${this.id}:${OffscreenStreamTransformer.__ID__}` }),
      this.addToCatalog(OffscreenPromptApiUca, { source: `${this.id}:${OffscreenPromptApiUca.__ID__}` }),
      this.addToCatalog(OffscreenFirebaseAi, { source: `${this.id}:${OffscreenFirebaseAi.__ID__}` }),
    ];
  }

  constructor(id: string = OffscreenLlmUca.__ID__) {
    super(id);
  }
}

export default OffscreenLlmUca;

