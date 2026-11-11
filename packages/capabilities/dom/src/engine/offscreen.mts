import {
  type Cooky,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import { onStorageChanged } from '@nhiko/capability-communication/decorators';
import {
  SignalType as CommunicationSignalType,
} from '@nhiko/capability-communication/types';
import { Dom } from '../index.mts';
import {
  SignalType,
  DataType,
  type DomBody,
  type ClickInput,
  type FillInput,
  type SelectInput,
  type FilterInput,
  type InspectInput,
  type ScrollInput,
  type InspectResult,
  type PageActionCatalog,
} from '../types.mts';
import {
  clickInputSchema,
  fillInputSchema,
  selectInputSchema,
  filterInputSchema,
  inspectInputSchema,
  scrollInputSchema,
} from '../schema.mts';
import { DEFAULT_DOM_BODY } from '../constants.mts';

/**
 * Offscreen DOM Capability (`@nhiko/capability-dom/engine/offscreen`).
 * Innervada por OffscreenAssistantUca para despachar acciones sobre la página
 * hacia Engine vía Session Storage (Communication).
 */
export class OffscreenDom extends Dom {
  static override readonly AIM =
    'Canalizar comandos de interacción sobre el DOM desde Offscreen hacia Engine mediante Session Storage';

  static override disposition: Disposition<DomBody> = {
    aim: {
      description: OffscreenDom.AIM,
      body: DEFAULT_DOM_BODY,
    },
    reactTo: [
      SignalType.CLICK,
      SignalType.FILL,
      SignalType.SELECT,
      SignalType.FILTER,
      SignalType.INSPECT,
      SignalType.SCROLL,
      SignalType.ACTIONS,
    ],
    inputs: [
      {
        signal: SignalType.CLICK,
        type: DataType.CLICK,
        schema: clickInputSchema,
        description: 'Despachar clic a Engine vía Session Storage',
        handler: OffscreenDom.prototype.handleClick,
      },
      {
        signal: SignalType.FILL,
        type: DataType.FILL,
        schema: fillInputSchema,
        description: 'Despachar rellenado a Engine vía Session Storage',
        handler: OffscreenDom.prototype.handleFill,
      },
      {
        signal: SignalType.SELECT,
        type: DataType.SELECT,
        schema: selectInputSchema,
        description: 'Despachar selección a Engine vía Session Storage',
        handler: OffscreenDom.prototype.handleSelect,
      },
      {
        signal: SignalType.FILTER,
        type: DataType.FILTER,
        schema: filterInputSchema,
        description: 'Despachar filtros a Engine vía Session Storage',
        handler: OffscreenDom.prototype.handleFilter,
      },
      {
        signal: SignalType.INSPECT,
        type: DataType.INSPECT,
        schema: inspectInputSchema,
        description: 'Despachar inspección a Engine vía Session Storage',
        handler: OffscreenDom.prototype.handleInspect,
      },
      {
        signal: SignalType.SCROLL,
        type: DataType.SCROLL,
        schema: scrollInputSchema,
        description: 'Despachar desplazamiento a Engine vía Session Storage',
        handler: OffscreenDom.prototype.handleScroll,
      },
    ],
    outputs: [
      {
        signal: CommunicationSignalType.SET,
        type: 'communication.set.payload',
      },
      {
        signal: SignalType.INSPECTED,
        type: DataType.INSPECTED,
      },
      {
        signal: SignalType.ACTIONS,
        type: DataType.ACTIONS,
      },
    ],
  };

  constructor(id: string = Dom.__ID__) {
    super(id);
  }

  private resolvePayload(value: unknown): unknown {
    if (value && typeof value === 'object' && 'value' in value) {
      return (value as { value: unknown }).value;
    }
    return value;
  }

  private handleClick(signal: Signal): void {
    const parsed = clickInputSchema.safeParse(this.resolvePayload(signal.value));
    if (!parsed.success) return;
    this.pulse(CommunicationSignalType.SET, {
      event: 'assistant.call',
      value: { tool: 'click_element', arguments: parsed.data, callId: `dom-${Date.now()}` },
    });
  }

  private handleFill(signal: Signal): void {
    const parsed = fillInputSchema.safeParse(this.resolvePayload(signal.value));
    if (!parsed.success) return;
    this.pulse(CommunicationSignalType.SET, {
      event: 'assistant.call',
      value: { tool: 'fill_input', arguments: parsed.data, callId: `dom-${Date.now()}` },
    });
  }

  private handleSelect(signal: Signal): void {
    const parsed = selectInputSchema.safeParse(this.resolvePayload(signal.value));
    if (!parsed.success) return;
    this.pulse(CommunicationSignalType.SET, {
      event: 'assistant.call',
      value: { tool: 'select_option', arguments: parsed.data, callId: `dom-${Date.now()}` },
    });
  }

  private handleFilter(signal: Signal): void {
    const parsed = filterInputSchema.safeParse(this.resolvePayload(signal.value));
    if (!parsed.success) return;
    this.pulse(CommunicationSignalType.SET, {
      event: 'assistant.call',
      value: { tool: 'filter_page', arguments: parsed.data, callId: `dom-${Date.now()}` },
    });
  }

  private handleInspect(signal: Signal): void {
    const parsed = inspectInputSchema.safeParse(this.resolvePayload(signal.value));
    const data = parsed.success ? parsed.data : {};
    this.pulse(CommunicationSignalType.SET, {
      event: 'assistant.call',
      value: { tool: 'inspect_page', arguments: data, callId: `dom-${Date.now()}` },
    });
  }

  private handleScroll(signal: Signal): void {
    const parsed = scrollInputSchema.safeParse(this.resolvePayload(signal.value));
    const data = parsed.success ? parsed.data : { direction: 'down' as const, amount: 500 };
    this.pulse(CommunicationSignalType.SET, {
      event: 'assistant.call',
      value: { tool: 'scroll_page', arguments: data, callId: `dom-${Date.now()}` },
    });
  }

  @onStorageChanged<InspectResult>('dom.snapshot')
  private handleDomSnapshot(signal: Signal<InspectResult>): void {
    const snapshot = signal?.value;
    if (!snapshot) return;
    this.pulse(SignalType.INSPECTED, snapshot);
  }

  @onStorageChanged<PageActionCatalog>('dom.actions')
  private handleDomActions(signal: Signal<PageActionCatalog>): void {
    const catalog = signal?.value;
    if (!catalog) return;
    this.pulse(SignalType.ACTIONS, catalog);
  }
}

export default OffscreenDom;
