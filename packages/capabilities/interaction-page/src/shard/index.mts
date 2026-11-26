import {
  type Disposition,
  type Signal,
  onDispositionChanged,
} from '@christian-marino-alvarez/uca-core';
import { InteractionPage } from '../base.mjs';
import {
  DEFAULT_INTERACTION_PAGE_BODY,
  SHARD_INTERACTION_PAGE_CAPABILITY_ID,
  SignalType,
} from '../constants.mjs';
import {
  extractPageMapScript,
  pageClickScript,
  pageFillFieldScript,
  pageFillFormScript,
  pageListFormItemsScript,
  pageListLinksScript,
  pageListMenuItemsScript,
  pageListenEventScript,
  pageReadTextScript,
  pageScrollScript,
  pageSelectDropdownScript,
} from '../page-scripts.mjs';
import {
  clickPayloadSchema,
  fillFieldPayloadSchema,
  fillFormPayloadSchema,
  listFormItemsPayloadSchema,
  listLinksPayloadSchema,
  listMenuItemsPayloadSchema,
  listenEventPayloadSchema,
  readTextPayloadSchema,
  scrollPayloadSchema,
  selectDropdownPayloadSchema,
  summarizeInteractionPageResultPayload,
} from '../schema.mjs';
import type {
  InteractionPageBody,
  InteractionPageToolName,
} from '../types.mjs';

export class ShardInteractionPage extends InteractionPage {
  public static override readonly __ID__: string = SHARD_INTERACTION_PAGE_CAPABILITY_ID;

  public static override disposition: Disposition<InteractionPageBody> = {
    ...InteractionPage.disposition,
    aim: {
      description:
        'Execute structured page interactions and DOM queries directly inside the active webpage Content Script DOM',
      body: { ...DEFAULT_INTERACTION_PAGE_BODY },
    },
    inputs: (InteractionPage.disposition.inputs ?? []).map((input) => ({
      ...input,
      handler:
        input.signal === SignalType.CLICK
          ? ShardInteractionPage.prototype.handleClick
          : input.signal === SignalType.SCROLL
            ? ShardInteractionPage.prototype.handleScroll
            : input.signal === SignalType.LISTEN_EVENT
              ? ShardInteractionPage.prototype.handleListenEvent
              : input.signal === SignalType.SELECT_DROPDOWN
                ? ShardInteractionPage.prototype.handleSelectDropdown
                : input.signal === SignalType.READ_TEXT
                  ? ShardInteractionPage.prototype.handleReadText
                  : input.signal === SignalType.LIST_LINKS
                    ? ShardInteractionPage.prototype.handleListLinks
                    : input.signal === SignalType.LIST_MENU_ITEMS
                      ? ShardInteractionPage.prototype.handleListMenuItems
                      : input.signal === SignalType.LIST_FORM_ITEMS
                        ? ShardInteractionPage.prototype.handleListFormItems
                        : input.signal === SignalType.FILL_FORM
                          ? ShardInteractionPage.prototype.handleFillForm
                          : input.signal === SignalType.FILL_FIELD
                            ? ShardInteractionPage.prototype.handleFillField
                            : input.signal === SignalType.GET_MAP
                              ? ShardInteractionPage.prototype.handleGetMap
                              : input.handler,
    })),
  };

  public constructor(id: string = ShardInteractionPage.__ID__) {
    super(id);
  }

  private buildResultPatch(
    action: InteractionPageToolName,
    ok: boolean,
    data: Record<string, unknown>,
    callId?: string,
  ): Partial<InteractionPageBody> {
    return {
      lastAction: action,
      ...(callId ? { lastCallId: callId } : {}),
      pendingResult: {
        ...(callId ? { callId } : {}),
        action,
        ok,
        data,
        summary: summarizeInteractionPageResultPayload(action, data),
        ...(typeof data.url === 'string' ? { url: data.url } : {}),
        ...(typeof data.title === 'string' ? { title: data.title } : {}),
        timestamp: Date.now(),
      },
      resultEventId: (this.body?.resultEventId ?? 0) + 1,
    };
  }

  private buildErrorPatch(
    action: InteractionPageToolName,
    message: string,
    callId?: string,
  ): Partial<InteractionPageBody> {
    return {
      lastAction: action,
      ...(callId ? { lastCallId: callId } : {}),
      pendingError: {
        ...(callId ? { callId } : {}),
        action,
        operation: action,
        message,
        timestamp: Date.now(),
      },
      errorEventId: (this.body?.errorEventId ?? 0) + 1,
    };
  }

  protected override handleClick(signal: Signal): void {
    const parsed = clickPayloadSchema.safeParse(signal?.value ?? {});
    if (!parsed.success) {
      this.updateDisposition(this.buildErrorPatch('page_click', parsed.error.message));
    } else {
      const input = parsed.data;
      const outcome = {
        ...pageClickScript({
          selector: input.selector ?? '',
          text: input.text ?? '',
          role: input.role ?? '',
          index: input.index ?? 0,
        }),
        ...(input.callId ? { callId: input.callId } : {}),
      };
      this.updateDisposition({
        ...this.buildResultPatch(
          'page_click',
          outcome.clicked,
          outcome as unknown as Record<string, unknown>,
          input.callId,
        ),
        pendingClicked: outcome,
        clickedEventId: (this.body?.clickedEventId ?? 0) + 1,
      });
    }
  }

  protected override handleScroll(signal: Signal): void {
    const parsed = scrollPayloadSchema.safeParse(signal?.value ?? {});
    if (!parsed.success) {
      this.updateDisposition(this.buildErrorPatch('page_scroll', parsed.error.message));
    } else {
      const input = parsed.data;
      const outcome = {
        ...pageScrollScript({
          direction: input.direction,
          amount: input.amount,
          selector: input.selector ?? '',
          behavior: input.behavior,
        }),
        ...(input.callId ? { callId: input.callId } : {}),
      };
      this.updateDisposition({
        ...this.buildResultPatch(
          'page_scroll',
          outcome.scrolled,
          outcome as unknown as Record<string, unknown>,
          input.callId,
        ),
        pendingScrolled: outcome,
        scrolledEventId: (this.body?.scrolledEventId ?? 0) + 1,
      });
    }
  }

  protected override async handleListenEvent(signal: Signal): Promise<void> {
    const parsed = listenEventPayloadSchema.safeParse(signal?.value ?? {});
    let patch: Partial<InteractionPageBody>;
    if (!parsed.success) {
      patch = this.buildErrorPatch('page_listen_event', parsed.error.message);
    } else {
      const input = parsed.data;
      const outcome = {
        ...(await pageListenEventScript({
          eventName: input.eventName,
          selector: input.selector ?? '',
          timeoutMs: input.timeoutMs,
        })),
        ...(input.callId ? { callId: input.callId } : {}),
      };
      patch = {
        ...this.buildResultPatch(
          'page_listen_event',
          outcome.fired,
          outcome as unknown as Record<string, unknown>,
          input.callId,
        ),
        pendingEventCaptured: outcome,
        eventCapturedEventId: (this.body?.eventCapturedEventId ?? 0) + 1,
      };
    }
    this.updateDisposition(patch);
  }

  protected override handleSelectDropdown(signal: Signal): void {
    const parsed = selectDropdownPayloadSchema.safeParse(signal?.value ?? {});
    if (!parsed.success) {
      this.updateDisposition(this.buildErrorPatch('page_select_dropdown', parsed.error.message));
    } else {
      const input = parsed.data;
      const outcome = {
        ...pageSelectDropdownScript({
          selector: input.selector ?? '',
          label: input.label ?? '',
          value: input.value ?? '',
          optionText: input.optionText ?? '',
          optionIndex: input.optionIndex ?? -1,
        }),
        ...(input.callId ? { callId: input.callId } : {}),
      };
      this.updateDisposition({
        ...this.buildResultPatch(
          'page_select_dropdown',
          outcome.selected,
          outcome as unknown as Record<string, unknown>,
          input.callId,
        ),
        pendingDropdownSelected: outcome,
        dropdownSelectedEventId: (this.body?.dropdownSelectedEventId ?? 0) + 1,
      });
    }
  }

  protected override handleReadText(signal: Signal): void {
    const parsed = readTextPayloadSchema.safeParse(signal?.value ?? {});
    if (!parsed.success) {
      this.updateDisposition(this.buildErrorPatch('page_read_text', parsed.error.message));
    } else {
      const input = parsed.data;
      const outcome = {
        ...pageReadTextScript({
          selector: input.selector ?? '',
          maxLength: input.maxLength,
        }),
        ...(input.callId ? { callId: input.callId } : {}),
      };
      this.updateDisposition({
        ...this.buildResultPatch(
          'page_read_text',
          true,
          outcome as unknown as Record<string, unknown>,
          input.callId,
        ),
        pendingTextRead: outcome,
        textReadEventId: (this.body?.textReadEventId ?? 0) + 1,
      });
    }
  }

  protected override handleListLinks(signal: Signal): void {
    const parsed = listLinksPayloadSchema.safeParse(signal?.value ?? {});
    if (!parsed.success) {
      this.updateDisposition(this.buildErrorPatch('page_list_links', parsed.error.message));
    } else {
      const input = parsed.data;
      const outcome = {
        ...pageListLinksScript({
          selector: input.selector ?? '',
          filterText: input.filterText ?? '',
          limit: input.limit,
          includeHref: input.includeHref,
        }),
        ...(input.callId ? { callId: input.callId } : {}),
      };
      this.updateDisposition({
        ...this.buildResultPatch(
          'page_list_links',
          true,
          outcome as unknown as Record<string, unknown>,
          input.callId,
        ),
        pendingLinksListed: outcome,
        linksListedEventId: (this.body?.linksListedEventId ?? 0) + 1,
      });
    }
  }

  protected override handleListMenuItems(signal: Signal): void {
    const parsed = listMenuItemsPayloadSchema.safeParse(signal?.value ?? {});
    if (!parsed.success) {
      this.updateDisposition(this.buildErrorPatch('page_list_menu_items', parsed.error.message));
    } else {
      const input = parsed.data;
      const outcome = {
        ...pageListMenuItemsScript({
          selector: input.selector ?? '',
          limit: input.limit,
        }),
        ...(input.callId ? { callId: input.callId } : {}),
      };
      this.updateDisposition({
        ...this.buildResultPatch(
          'page_list_menu_items',
          true,
          outcome as unknown as Record<string, unknown>,
          input.callId,
        ),
        pendingMenuItemsListed: outcome,
        menuItemsListedEventId: (this.body?.menuItemsListedEventId ?? 0) + 1,
      });
    }
  }

  protected override handleListFormItems(signal: Signal): void {
    const parsed = listFormItemsPayloadSchema.safeParse(signal?.value ?? {});
    if (!parsed.success) {
      this.updateDisposition(this.buildErrorPatch('page_list_form_items', parsed.error.message));
    } else {
      const input = parsed.data;
      const outcome = {
        ...pageListFormItemsScript({
          selector: input.selector ?? '',
          limit: input.limit,
        }),
        ...(input.callId ? { callId: input.callId } : {}),
      };
      this.updateDisposition({
        ...this.buildResultPatch(
          'page_list_form_items',
          true,
          outcome as unknown as Record<string, unknown>,
          input.callId,
        ),
        pendingFormItemsListed: outcome,
        formItemsListedEventId: (this.body?.formItemsListedEventId ?? 0) + 1,
      });
    }
  }

  protected override handleFillForm(signal: Signal): void {
    const parsed = fillFormPayloadSchema.safeParse(signal?.value ?? {});
    if (!parsed.success) {
      this.updateDisposition(this.buildErrorPatch('page_fill_form', parsed.error.message));
    } else {
      const input = parsed.data;
      const outcome = {
        ...pageFillFormScript({
          formSelector: input.formSelector ?? '',
          fields: input.fields.map((field) => ({
            selector: field.selector ?? '',
            label: field.label ?? '',
            name: field.name ?? '',
            placeholder: field.placeholder ?? '',
            value: field.value ?? '',
            hasChecked: typeof field.checked === 'boolean',
            checked: Boolean(field.checked),
          })),
          submit: input.submit,
        }),
        ...(input.callId ? { callId: input.callId } : {}),
      };
      this.updateDisposition({
        ...this.buildResultPatch(
          'page_fill_form',
          outcome.filledCount > 0,
          outcome as unknown as Record<string, unknown>,
          input.callId,
        ),
        pendingFormFilled: outcome,
        formFilledEventId: (this.body?.formFilledEventId ?? 0) + 1,
      });
    }
  }

  protected override handleFillField(signal: Signal): void {
    const parsed = fillFieldPayloadSchema.safeParse(signal?.value ?? {});
    if (!parsed.success) {
      this.updateDisposition(this.buildErrorPatch('page_fill_field', parsed.error.message));
    } else {
      const input = parsed.data;
      const outcome = {
        ...pageFillFieldScript({
          selector: input.selector ?? '',
          label: input.label ?? '',
          placeholder: input.placeholder ?? '',
          value: input.value,
          clearFirst: input.clearFirst,
          submit: input.submit,
        }),
        ...(input.callId ? { callId: input.callId } : {}),
      };
      this.updateDisposition({
        ...this.buildResultPatch(
          'page_fill_field',
          outcome.filled,
          outcome as unknown as Record<string, unknown>,
          input.callId,
        ),
        pendingFieldFilled: outcome,
        fieldFilledEventId: (this.body?.fieldFilledEventId ?? 0) + 1,
      });
    }
  }

  @onDispositionChanged<number>('clickedEventId')
  private onClickedEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.pendingClicked) {
      this.pulse(SignalType.CLICKED, this.body.pendingClicked);
    }
  }

  @onDispositionChanged<number>('scrolledEventId')
  private onScrolledEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.pendingScrolled) {
      this.pulse(SignalType.SCROLLED, this.body.pendingScrolled);
    }
  }

  @onDispositionChanged<number>('eventCapturedEventId')
  private onEventCapturedEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.pendingEventCaptured) {
      this.pulse(SignalType.EVENT_CAPTURED, this.body.pendingEventCaptured);
    }
  }

  @onDispositionChanged<number>('dropdownSelectedEventId')
  private onDropdownSelectedEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.pendingDropdownSelected) {
      this.pulse(SignalType.DROPDOWN_SELECTED, this.body.pendingDropdownSelected);
    }
  }

  @onDispositionChanged<number>('textReadEventId')
  private onTextReadEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.pendingTextRead) {
      this.pulse(SignalType.TEXT_READ, this.body.pendingTextRead);
    }
  }

  @onDispositionChanged<number>('linksListedEventId')
  private onLinksListedEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.pendingLinksListed) {
      this.pulse(SignalType.LINKS_LISTED, this.body.pendingLinksListed);
    }
  }

  @onDispositionChanged<number>('menuItemsListedEventId')
  private onMenuItemsListedEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.pendingMenuItemsListed) {
      this.pulse(SignalType.MENU_ITEMS_LISTED, this.body.pendingMenuItemsListed);
    }
  }

  @onDispositionChanged<number>('formItemsListedEventId')
  private onFormItemsListedEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.pendingFormItemsListed) {
      this.pulse(SignalType.FORM_ITEMS_LISTED, this.body.pendingFormItemsListed);
    }
  }

  @onDispositionChanged<number>('formFilledEventId')
  private onFormFilledEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.pendingFormFilled) {
      this.pulse(SignalType.FORM_FILLED, this.body.pendingFormFilled);
    }
  }

  @onDispositionChanged<number>('fieldFilledEventId')
  private onFieldFilledEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.pendingFieldFilled) {
      this.pulse(SignalType.FIELD_FILLED, this.body.pendingFieldFilled);
    }
  }

  @onDispositionChanged<number>('resultEventId')
  private onResultEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.pendingResult) {
      this.pulse(SignalType.RESULT, this.body.pendingResult);
    }
  }

  @onDispositionChanged<number>('errorEventId')
  private onErrorEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.pendingError) {
      this.pulse(SignalType.ERROR, this.body.pendingError);
    }
  }

  protected override handleGetMap(_signal: Signal): void {
    const mapPayload = extractPageMapScript();
    this.updateDisposition({
      pendingPageMap: mapPayload,
      pageMapEventId: (this.body?.pageMapEventId ?? 0) + 1,
    });
  }

  @onDispositionChanged<number>('pageMapEventId')
  private onPageMapEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.pendingPageMap) {
      this.pulse(SignalType.MAP_EXTRACTED, this.body.pendingPageMap);
    }
  }
}

export default ShardInteractionPage;
