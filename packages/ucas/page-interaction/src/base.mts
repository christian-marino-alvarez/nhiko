import {
  Uca,
  onDispositionChanged,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import {
  SignalType as DomSignalType,
  type PageActionCatalog,
} from '@nhiko/capability-dom/types';
import { parseDomAssistantCall } from '@nhiko/capability-dom/schema';
import {
  PAGE_INTERACTION_UCA_ID,
  DEFAULT_PAGE_INTERACTION_BODY,
} from './constants.mts';
import {
  clickInputSchema,
  fillInputSchema,
  selectInputSchema,
  filterInputSchema,
  inspectInputSchema,
  scrollInputSchema,
  pageActionCatalogSchema,
  pageInteractionResultSchema,
  pageInteractionErrorSchema,
  sanitizePageInteractionFilterPayload,
} from './schema.mts';
import {
  SignalType,
  DataType,
  type PageInteractionBody,
  type PageInteractionVerb,
} from './types.mts';

export abstract class BasePageInteractionUca extends Uca<PageInteractionBody> {
  public static readonly __ID__: string = PAGE_INTERACTION_UCA_ID;
  public static override purpose: string =
    'Orquestar la interacción directa con el DOM de la página activa (clics, formularios, filtros, scroll e inspección bajo demanda)';

  public static override disposition: Disposition<PageInteractionBody> = {
    aim: {
      description: BasePageInteractionUca.purpose,
      body: DEFAULT_PAGE_INTERACTION_BODY,
    },
    reactTo: [
      SignalType.CLICK,
      SignalType.FILL,
      SignalType.SELECT,
      SignalType.FILTER,
      SignalType.SCROLL,
      SignalType.INSPECT,
      SignalType.CALL,
      DomSignalType.ACTIONS,
      DomSignalType.SESSION,
      DomSignalType.CLICKED,
      DomSignalType.FILLED,
      DomSignalType.SELECTED,
      DomSignalType.FILTERED,
      DomSignalType.SCROLLED,
      DomSignalType.ERROR,
    ],
    inputs: [
      {
        signal: SignalType.CLICK,
        type: DataType.CLICK_PAYLOAD,
        schema: clickInputSchema,
        handler: BasePageInteractionUca.prototype.handleClick as any,
        description: 'Solicitar clic sobre elemento visible o selector en el DOM',
      },
      {
        signal: SignalType.FILL,
        type: DataType.FILL_PAYLOAD,
        schema: fillInputSchema,
        handler: BasePageInteractionUca.prototype.handleFill as any,
        description: 'Solicitar escritura en campo de formulario del DOM',
      },
      {
        signal: SignalType.SELECT,
        type: DataType.SELECT_PAYLOAD,
        schema: selectInputSchema,
        handler: BasePageInteractionUca.prototype.handleSelect as any,
        description: 'Solicitar selección de opción en desplegable del DOM',
      },
      {
        signal: SignalType.FILTER,
        type: DataType.FILTER_PAYLOAD,
        schema: filterInputSchema,
        handler: BasePageInteractionUca.prototype.handleFilter as any,
        description: 'Solicitar aplicación de filtros inmobiliarios en el portal activo',
      },
      {
        signal: SignalType.SCROLL,
        type: DataType.SCROLL_PAYLOAD,
        schema: scrollInputSchema,
        handler: BasePageInteractionUca.prototype.handleScroll as any,
        description: 'Solicitar desplazamiento vertical de la página activa',
      },
      {
        signal: SignalType.INSPECT,
        type: DataType.INSPECT_PAYLOAD,
        schema: inspectInputSchema,
        handler: BasePageInteractionUca.prototype.handleInspect as any,
        description: 'Solicitar extracción estructurada del catálogo DOM activo',
      },
      {
        signal: SignalType.CALL,
        type: DataType.CALL_PAYLOAD,
        handler: BasePageInteractionUca.prototype.handleToolCall as any,
        description: 'Ejecutar herramienta canónica del dominio pageInteraction',
      },
      {
        signal: DomSignalType.ACTIONS,
        type: 'dom.actions.result',
        handler: BasePageInteractionUca.prototype.handleDomActions as any,
        description: 'Recibir catálogo extraído por Capability Dom',
      },
      {
        signal: DomSignalType.SESSION,
        type: 'dom.session.event',
        handler: BasePageInteractionUca.prototype.handleDomSession as any,
        description: 'Recibir sesión DOM actualizada por Capability Dom',
      },
      {
        signal: DomSignalType.CLICKED,
        type: 'dom.clicked.result',
        handler: BasePageInteractionUca.prototype.handleDomClicked as any,
        description: 'Confirmar clic ejecutado en Dom',
      },
      {
        signal: DomSignalType.FILLED,
        type: 'dom.filled.result',
        handler: BasePageInteractionUca.prototype.handleDomFilled as any,
        description: 'Confirmar relleno ejecutado en Dom',
      },
      {
        signal: DomSignalType.SELECTED,
        type: 'dom.selected.result',
        handler: BasePageInteractionUca.prototype.handleDomSelected as any,
        description: 'Confirmar selección ejecutada en Dom',
      },
      {
        signal: DomSignalType.FILTERED,
        type: 'dom.filtered.result',
        handler: BasePageInteractionUca.prototype.handleDomFiltered as any,
        description: 'Confirmar filtros aplicados en Dom',
      },
      {
        signal: DomSignalType.SCROLLED,
        type: 'dom.scrolled.result',
        handler: BasePageInteractionUca.prototype.handleDomScrolled as any,
        description: 'Confirmar scroll ejecutado en Dom',
      },
      {
        signal: DomSignalType.ERROR,
        type: 'dom.error.result',
        handler: BasePageInteractionUca.prototype.handleDomError as any,
        description: 'Recibir error de operación desde Capability Dom',
      },
    ],
    outputs: [
      {
        signal: DomSignalType.CLICK,
        type: 'dom.click.payload',
        description: 'Delegar clic a Capability Dom',
      },
      {
        signal: DomSignalType.FILL,
        type: 'dom.fill.payload',
        description: 'Delegar relleno de campo a Capability Dom',
      },
      {
        signal: DomSignalType.SELECT,
        type: 'dom.select.payload',
        description: 'Delegar selección en desplegable a Capability Dom',
      },
      {
        signal: DomSignalType.FILTER,
        type: 'dom.filter.payload',
        description: 'Delegar filtrado de portal a Capability Dom',
      },
      {
        signal: DomSignalType.SCROLL,
        type: 'dom.scroll.payload',
        description: 'Delegar desplazamiento de página a Capability Dom',
      },
      {
        signal: DomSignalType.INSPECT,
        type: 'dom.inspect.payload',
        description: 'Delegar inspección de DOM a Capability Dom',
      },
      {
        signal: SignalType.CATALOG,
        type: DataType.CATALOG_RESULT,
        schema: pageActionCatalogSchema,
        description: 'Emitir catálogo estructurado de la página activa',
      },
      {
        signal: SignalType.RESULT,
        type: DataType.ACTION_RESULT,
        schema: pageInteractionResultSchema,
        description: 'Emitir resultado de interacción sobre el DOM',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_RESULT,
        schema: pageInteractionErrorSchema,
        description: 'Emitir error de interacción con la página',
      },
      {
        signal: 'communication.set',
        type: 'communication.set.payload',
        description: 'Sincronizar catálogos y resultados hacia Session Storage',
      },
    ],
  };

  public constructor(id: string = PAGE_INTERACTION_UCA_ID) {
    super(id);
  }

  protected enqueueVerb(
    verb: PageInteractionVerb,
    payload: Record<string, unknown>,
    callId?: string,
  ): void {
    this.updateDisposition({
      status: 'acting',
      ...(callId ? { lastProcessedCallId: callId } : {}),
      pendingDomCommand: { verb, payload, ...(callId ? { callId } : {}) },
      commandSequenceId: (this.body?.commandSequenceId ?? 0) + 1,
    });
  }

  @onDispositionChanged<number>('commandSequenceId')
  protected onCommandSequenceIdChanged(seqId?: number): void {
    const cmd = this.body?.pendingDomCommand;
    if (seqId && cmd) {
      const verbSignalMap: Record<PageInteractionVerb, string> = {
        click: DomSignalType.CLICK,
        fill: DomSignalType.FILL,
        select: DomSignalType.SELECT,
        filter: DomSignalType.FILTER,
        inspect: DomSignalType.INSPECT,
        scroll: DomSignalType.SCROLL,
      };
      this.pulse(verbSignalMap[cmd.verb], cmd.payload);
    }
  }

  @onDispositionChanged<number>('catalogEventId')
  protected onCatalogEventEmit(eventId?: number): void {
    const catalog = this.body?.lastCatalog;
    if (eventId && catalog) {
      this.pulse(SignalType.CATALOG, catalog);
    }
  }

  @onDispositionChanged<number>('catalogEventId')
  protected onCatalogSyncPageInteractionStorage(eventId?: number): void {
    const catalog = this.body?.lastCatalog;
    if (eventId && catalog) {
      this.pulse('communication.set', {
        event: SignalType.CATALOG,
        value: catalog,
      });
    }
  }

  @onDispositionChanged<number>('catalogEventId')
  protected onCatalogSyncDomActionsStorage(eventId?: number): void {
    const catalog = this.body?.lastCatalog;
    if (eventId && catalog) {
      this.pulse('communication.set', {
        event: DomSignalType.ACTIONS,
        value: catalog,
      });
    }
  }

  @onDispositionChanged<number>('domSessionEventId')
  protected onDomSessionSyncStorage(eventId?: number): void {
    const session = this.body?.lastDomSession;
    if (eventId && session) {
      this.pulse('communication.set', {
        event: DomSignalType.SESSION,
        value: session,
      });
    }
  }

  @onDispositionChanged<number>('resultEventId')
  protected onResultEventEmit(eventId?: number): void {
    const res = this.body?.lastActionResult;
    if (eventId && res) {
      this.pulse(SignalType.RESULT, res);
    }
  }

  @onDispositionChanged<number>('errorEventId')
  protected onErrorEventEmit(eventId?: number): void {
    const err = this.body?.lastError;
    if (eventId && err) {
      this.pulse(SignalType.ERROR, err);
    }
  }

  public handleClick(signal: Signal): void {
    const payload = (this.extractPayload(signal?.value) ?? {}) as Record<string, unknown>;
    this.enqueueVerb('click', payload);
  }

  public handleFill(signal: Signal): void {
    const payload = (this.extractPayload(signal?.value) ?? {}) as Record<string, unknown>;
    this.enqueueVerb('fill', payload);
  }

  public handleSelect(signal: Signal): void {
    const payload = (this.extractPayload(signal?.value) ?? {}) as Record<string, unknown>;
    this.enqueueVerb('select', payload);
  }

  public handleFilter(signal: Signal): void {
    const payload = (this.extractPayload(signal?.value) ?? {}) as Record<string, unknown>;
    this.enqueueVerb('filter', sanitizePageInteractionFilterPayload(payload));
  }

  public handleScroll(signal: Signal): void {
    const payload = (this.extractPayload(signal?.value) ?? {}) as Record<string, unknown>;
    this.enqueueVerb('scroll', payload);
  }

  public handleInspect(signal: Signal): void {
    const payload = (this.extractPayload(signal?.value) ?? {}) as Record<string, unknown>;
    this.enqueueVerb('inspect', payload);
  }

  public handleToolCall(signal: Signal): void {
    const raw = this.extractPayload(signal?.value) as
      | (Record<string, unknown> & {
          turnContext?: { requirements?: Record<string, unknown> };
        })
      | undefined;
    const parsed = parseDomAssistantCall(raw);
    const isNew =
      Boolean(parsed) &&
      (!parsed?.callId || parsed.callId !== this.body?.lastProcessedCallId);

    if (parsed && isNew) {
      const normalizedPayload =
        parsed.verb === 'filter'
          ? sanitizePageInteractionFilterPayload(parsed.payload, raw?.turnContext?.requirements)
          : parsed.payload;
      this.enqueueVerb(parsed.verb, normalizedPayload, parsed.callId);
    }
  }

  public handleDomActions(signal: Signal): void {
    const catalog = this.extractPayload<PageActionCatalog>(signal?.value);
    if (catalog?.url) {
      this.updateDisposition({
        status: 'idle',
        lastCatalog: catalog,
        catalogEventId: (this.body?.catalogEventId ?? 0) + 1,
      });
    }
  }

  public handleDomSession(signal: Signal): void {
    const session = this.extractPayload<Record<string, unknown>>(signal?.value);
    if (session && typeof session === 'object') {
      this.updateDisposition({
        lastDomSession: session,
        domSessionEventId: (this.body?.domSessionEventId ?? 0) + 1,
      });
    }
  }

  protected recordDomOutcome(verb: PageInteractionVerb, raw: unknown): void {
    const detail = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
    const success = typeof detail.success === 'boolean' ? detail.success : true;
    this.updateDisposition({
      status: 'idle',
      lastActionResult: {
        verb,
        success,
        detail,
        timestamp: Date.now(),
      },
      resultEventId: (this.body?.resultEventId ?? 0) + 1,
    });
  }

  public handleDomClicked(signal: Signal): void {
    this.recordDomOutcome('click', this.extractPayload(signal?.value));
  }

  public handleDomFilled(signal: Signal): void {
    this.recordDomOutcome('fill', this.extractPayload(signal?.value));
  }

  public handleDomSelected(signal: Signal): void {
    this.recordDomOutcome('select', this.extractPayload(signal?.value));
  }

  public handleDomFiltered(signal: Signal): void {
    this.recordDomOutcome('filter', this.extractPayload(signal?.value));
  }

  public handleDomScrolled(signal: Signal): void {
    this.recordDomOutcome('scroll', this.extractPayload(signal?.value));
  }

  public handleDomError(signal: Signal): void {
    const payload = (this.extractPayload(signal?.value) ?? {}) as {
      operation?: string;
      message?: string;
    };
    this.updateDisposition({
      status: 'error',
      lastError: {
        operation: payload.operation ?? 'page-interaction',
        message: payload.message ?? 'Error interactuando con el DOM',
      },
      errorEventId: (this.body?.errorEventId ?? 0) + 1,
    });
  }
}
