import {
  Capability,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import {
  DataType,
  DEFAULT_INTERACTION_PAGE_BODY,
  INTERACTION_PAGE_CAPABILITY_ID,
  SignalType,
} from './constants.mjs';
import {
  clickPayloadSchema,
  clickedResultSchema,
  dropdownSelectedResultSchema,
  eventCapturedResultSchema,
  fieldFilledResultSchema,
  fillFieldPayloadSchema,
  fillFormPayloadSchema,
  formFilledResultSchema,
  formItemsListedResultSchema,
  getMapPayloadSchema,
  interactionPageErrorSchema,
  interactionPageResultSchema,
  linksListedResultSchema,
  listFormItemsPayloadSchema,
  listLinksPayloadSchema,
  listMenuItemsPayloadSchema,
  listenEventPayloadSchema,
  menuItemsListedResultSchema,
  pageMapSchema,
  readTextPayloadSchema,
  scrollPayloadSchema,
  scrolledResultSchema,
  selectDropdownPayloadSchema,
  textReadResultSchema,
} from './schema.mjs';
import type { InteractionPageBody } from './types.mjs';

export class InteractionPage extends Capability<InteractionPageBody> {
  public static readonly __ID__: string = INTERACTION_PAGE_CAPABILITY_ID;
  public static readonly AIM: string =
    'Execute structured page interactions and DOM queries (click, scroll, listen events, select dropdowns, read text, list links/menus/forms, fill forms and text fields) on the active web page';

  public static override disposition: Disposition<InteractionPageBody> = {
    aim: {
      description: InteractionPage.AIM,
      body: { ...DEFAULT_INTERACTION_PAGE_BODY },
    },
    reactTo: [
      SignalType.CLICK,
      SignalType.SCROLL,
      SignalType.LISTEN_EVENT,
      SignalType.SELECT_DROPDOWN,
      SignalType.READ_TEXT,
      SignalType.LIST_LINKS,
      SignalType.LIST_MENU_ITEMS,
      SignalType.LIST_FORM_ITEMS,
      SignalType.FILL_FORM,
      SignalType.FILL_FIELD,
      SignalType.GET_MAP,
    ],
    inputs: [
      {
        signal: SignalType.CLICK,
        type: DataType.CLICK_PAYLOAD,
        schema: clickPayloadSchema,
        description: 'Click an interactive element on the page by CSS selector, text, or role',
        handler: InteractionPage.prototype.handleClick,
      },
      {
        signal: SignalType.SCROLL,
        type: DataType.SCROLL_PAYLOAD,
        schema: scrollPayloadSchema,
        description: 'Scroll the active page or a scrollable container',
        handler: InteractionPage.prototype.handleScroll,
      },
      {
        signal: SignalType.LISTEN_EVENT,
        type: DataType.LISTEN_EVENT_PAYLOAD,
        schema: listenEventPayloadSchema,
        description: 'Listen for a DOM event on the active page or a target element',
        handler: InteractionPage.prototype.handleListenEvent,
      },
      {
        signal: SignalType.SELECT_DROPDOWN,
        type: DataType.SELECT_DROPDOWN_PAYLOAD,
        schema: selectDropdownPayloadSchema,
        description: 'Select an option in a native select or ARIA dropdown',
        handler: InteractionPage.prototype.handleSelectDropdown,
      },
      {
        signal: SignalType.READ_TEXT,
        type: DataType.READ_TEXT_PAYLOAD,
        schema: readTextPayloadSchema,
        description: 'Read visible text from the page or a specific element',
        handler: InteractionPage.prototype.handleReadText,
      },
      {
        signal: SignalType.LIST_LINKS,
        type: DataType.LIST_LINKS_PAYLOAD,
        schema: listLinksPayloadSchema,
        description: 'List visible links on the page or within a container',
        handler: InteractionPage.prototype.handleListLinks,
      },
      {
        signal: SignalType.LIST_MENU_ITEMS,
        type: DataType.LIST_MENU_ITEMS_PAYLOAD,
        schema: listMenuItemsPayloadSchema,
        description: 'List visible menu and navigation items on the page',
        handler: InteractionPage.prototype.handleListMenuItems,
      },
      {
        signal: SignalType.LIST_FORM_ITEMS,
        type: DataType.LIST_FORM_ITEMS_PAYLOAD,
        schema: listFormItemsPayloadSchema,
        description: 'List visible forms and their interactive fields on the page',
        handler: InteractionPage.prototype.handleListFormItems,
      },
      {
        signal: SignalType.FILL_FORM,
        type: DataType.FILL_FORM_PAYLOAD,
        schema: fillFormPayloadSchema,
        description: 'Fill multiple fields of a form and optionally submit it',
        handler: InteractionPage.prototype.handleFillForm,
      },
      {
        signal: SignalType.FILL_FIELD,
        type: DataType.FILL_FIELD_PAYLOAD,
        schema: fillFieldPayloadSchema,
        description: 'Fill a single text input or textarea on the page',
        handler: InteractionPage.prototype.handleFillField,
      },
      {
        signal: SignalType.GET_MAP,
        type: DataType.GET_MAP_PAYLOAD,
        schema: getMapPayloadSchema,
        description: 'Extract structural pageMap of the active web page',
        handler: InteractionPage.prototype.handleGetMap,
      },
    ],
    outputs: [
      {
        signal: SignalType.CLICKED,
        type: DataType.CLICKED_RESULT,
        schema: clickedResultSchema,
        description: 'Element click result',
      },
      {
        signal: SignalType.SCROLLED,
        type: DataType.SCROLLED_RESULT,
        schema: scrolledResultSchema,
        description: 'Scroll execution result',
      },
      {
        signal: SignalType.EVENT_CAPTURED,
        type: DataType.EVENT_CAPTURED_RESULT,
        schema: eventCapturedResultSchema,
        description: 'Captured DOM event or timeout outcome',
      },
      {
        signal: SignalType.DROPDOWN_SELECTED,
        type: DataType.DROPDOWN_SELECTED_RESULT,
        schema: dropdownSelectedResultSchema,
        description: 'Dropdown option selection result',
      },
      {
        signal: SignalType.TEXT_READ,
        type: DataType.TEXT_READ_RESULT,
        schema: textReadResultSchema,
        description: 'Visible page or element text read result',
      },
      {
        signal: SignalType.LINKS_LISTED,
        type: DataType.LINKS_LISTED_RESULT,
        schema: linksListedResultSchema,
        description: 'Visible page links listing result',
      },
      {
        signal: SignalType.MENU_ITEMS_LISTED,
        type: DataType.MENU_ITEMS_LISTED_RESULT,
        schema: menuItemsListedResultSchema,
        description: 'Visible navigation and menu items listing result',
      },
      {
        signal: SignalType.FORM_ITEMS_LISTED,
        type: DataType.FORM_ITEMS_LISTED_RESULT,
        schema: formItemsListedResultSchema,
        description: 'Visible forms and fields listing result',
      },
      {
        signal: SignalType.FORM_FILLED,
        type: DataType.FORM_FILLED_RESULT,
        schema: formFilledResultSchema,
        description: 'Multi-field form fill result',
      },
      {
        signal: SignalType.FIELD_FILLED,
        type: DataType.FIELD_FILLED_RESULT,
        schema: fieldFilledResultSchema,
        description: 'Single text input or textarea fill result',
      },
      {
        signal: SignalType.MAP_EXTRACTED,
        type: DataType.MAP_EXTRACTED_RESULT,
        schema: pageMapSchema,
        description: 'Extracted structural pageMap of the active web page',
      },
      {
        signal: SignalType.RESULT,
        type: DataType.RESULT_PAYLOAD,
        schema: interactionPageResultSchema,
        description: 'Unified interaction.page outcome envelope',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_RESULT,
        schema: interactionPageErrorSchema,
        description: 'Error encountered while executing a page interaction',
      },
    ],
  };

  public constructor(id: string = InteractionPage.__ID__) {
    super(id);
  }

  protected handleClick(signal: Signal): void {
    this.onClick(signal);
  }

  protected handleScroll(signal: Signal): void {
    this.onScroll(signal);
  }

  protected handleListenEvent(signal: Signal): void {
    this.onListenEvent(signal);
  }

  protected handleSelectDropdown(signal: Signal): void {
    this.onSelectDropdown(signal);
  }

  protected handleReadText(signal: Signal): void {
    this.onReadText(signal);
  }

  protected handleListLinks(signal: Signal): void {
    this.onListLinks(signal);
  }

  protected handleListMenuItems(signal: Signal): void {
    this.onListMenuItems(signal);
  }

  protected handleListFormItems(signal: Signal): void {
    this.onListFormItems(signal);
  }

  protected handleFillForm(signal: Signal): void {
    this.onFillForm(signal);
  }

  protected handleFillField(signal: Signal): void {
    this.onFillField(signal);
  }

  protected handleGetMap(signal: Signal): void {
    this.onGetMap(signal);
  }

  protected onClick(_signal: Signal): void {
    this.pulseUnsupported('page_click');
  }

  protected onScroll(_signal: Signal): void {
    this.pulseUnsupported('page_scroll');
  }

  protected onListenEvent(_signal: Signal): void {
    this.pulseUnsupported('page_listen_event');
  }

  protected onSelectDropdown(_signal: Signal): void {
    this.pulseUnsupported('page_select_dropdown');
  }

  protected onReadText(_signal: Signal): void {
    this.pulseUnsupported('page_read_text');
  }

  protected onListLinks(_signal: Signal): void {
    this.pulseUnsupported('page_list_links');
  }

  protected onListMenuItems(_signal: Signal): void {
    this.pulseUnsupported('page_list_menu_items');
  }

  protected onListFormItems(_signal: Signal): void {
    this.pulseUnsupported('page_list_form_items');
  }

  protected onFillForm(_signal: Signal): void {
    this.pulseUnsupported('page_fill_form');
  }

  protected onFillField(_signal: Signal): void {
    this.pulseUnsupported('page_fill_field');
  }

  protected onGetMap(_signal: Signal): void {
    this.pulseUnsupported('page_get_map');
  }

  private pulseUnsupported(action: string): void {
    this.pulse(SignalType.ERROR, {
      action,
      operation: action,
      message: 'InteractionPage base capability requires a scope-specific implementation',
      timestamp: Date.now(),
    });
  }
}

export default InteractionPage;
