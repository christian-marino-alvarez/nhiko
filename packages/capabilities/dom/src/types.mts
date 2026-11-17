import type { z } from 'zod';
import type {
  clickInputSchema,
  fillInputSchema,
  selectInputSchema,
  filterInputSchema,
  inspectInputSchema,
  scrollInputSchema,
  clickResultSchema,
  fillResultSchema,
  selectResultSchema,
  filterResultSchema,
  inspectResultSchema,
  domErrorSchema,
  DomToolDefinition,
  PageActionItem,
  PageActionCatalog,
  DomChangedPayload,
  DomHistoryAction,
  DomSession,
} from './schema.mts';

export enum SignalType {
  CLICK = 'dom.click',
  FILL = 'dom.fill',
  SELECT = 'dom.select',
  FILTER = 'dom.filter',
  INSPECT = 'dom.inspect',
  SCROLL = 'dom.scroll',

  CLICKED = 'dom.clicked',
  FILLED = 'dom.filled',
  SELECTED = 'dom.selected',
  FILTERED = 'dom.filtered',
  INSPECTED = 'dom.inspected',
  SCROLLED = 'dom.scrolled',
  ACTIONS = 'dom.actions',
  CHANGED = 'dom.changed',
  CATALOG = 'dom.catalog',
  SESSION = 'dom.session',
  ERROR = 'dom.error',
}

export enum DataType {
  CLICK = 'dom.click.request',
  FILL = 'dom.fill.request',
  SELECT = 'dom.select.request',
  FILTER = 'dom.filter.request',
  INSPECT = 'dom.inspect.request',
  SCROLL = 'dom.scroll.request',

  CLICKED = 'dom.clicked.result',
  FILLED = 'dom.filled.result',
  SELECTED = 'dom.selected.result',
  FILTERED = 'dom.filtered.result',
  INSPECTED = 'dom.inspected.result',
  SCROLLED = 'dom.scrolled.result',
  ACTIONS = 'dom.actions.result',
  CHANGED = 'dom.changed.event',
  CATALOG = 'dom.catalog.result',
  SESSION = 'dom.session.event',
  ERROR = 'dom.error.result',
}

export type ClickInput = z.infer<typeof clickInputSchema>;
export type FillInput = z.infer<typeof fillInputSchema>;
export type SelectInput = z.infer<typeof selectInputSchema>;
export type FilterInput = z.infer<typeof filterInputSchema>;
export type InspectInput = z.infer<typeof inspectInputSchema>;
export type ScrollInput = z.infer<typeof scrollInputSchema>;

export type ClickResult = z.infer<typeof clickResultSchema>;
export type FillResult = z.infer<typeof fillResultSchema>;
export type SelectResult = z.infer<typeof selectResultSchema>;
export type FilterResult = z.infer<typeof filterResultSchema>;
export type InspectResult = z.infer<typeof inspectResultSchema>;
export type DomError = z.infer<typeof domErrorSchema>;

export type DomActionVerb = 'click' | 'fill' | 'select' | 'filter' | 'inspect' | 'scroll';

export interface DomPendingAssistantAction {
  verb: DomActionVerb;
  payload: Record<string, unknown>;
  sequenceId: number;
}

export interface DomBody {
  status: 'idle' | 'executing' | 'inspecting' | 'error';
  lastInspection?: InspectResult;
  lastCatalog?: PageActionCatalog;
  lastCatalogSignature?: string;
  lastInspectedUrl?: string;
  inFlightInspectUrl?: string;
  lastProcessedCallId?: string;
  pendingAssistantAction?: DomPendingAssistantAction;
  lastClicked?: ClickResult;
  clickedEventId?: number;
  lastFilled?: FillResult;
  filledEventId?: number;
  lastSelected?: SelectResult;
  selectedEventId?: number;
  lastFiltered?: FilterResult;
  filteredEventId?: number;
  lastScrolled?: { success: boolean };
  scrolledEventId?: number;
  lastDomSession?: DomSession;
  domSessionEventId?: number;
  postActionInspectRequest?: {
    tabId: number;
    beforeUrl?: string;
    sequenceId: number;
  };
  lastError?: string;
}

export type {
  DomToolDefinition,
  PageActionItem,
  PageActionCatalog,
  DomChangedPayload,
  DomHistoryAction,
  DomSession,
};

