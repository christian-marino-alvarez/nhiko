import { z } from 'zod';
import type {
  ClickInput,
  FillInput,
  SelectInput,
  FilterInput,
  InspectInput,
  ScrollInput,
  PageActionCatalog,
  DomChangedPayload,
} from '@nhiko/capability-dom/types';
import {
  pageInteractionVerbSchema,
  pageInteractionPendingCommandSchema,
  pageInteractionResultSchema,
  pageInteractionErrorSchema,
  pageInteractionToolDefinitionSchema,
  pageInteractionBodySchema,
} from './schema.mts';

export const SignalType = {
  CLICK: 'page-interaction.click',
  FILL: 'page-interaction.fill',
  SELECT: 'page-interaction.select',
  FILTER: 'page-interaction.filter',
  SCROLL: 'page-interaction.scroll',
  INSPECT: 'page-interaction.inspect',
  CALL: 'page-interaction.call',

  CATALOG: 'page-interaction.catalog',
  RESULT: 'page-interaction.result',
  ERROR: 'page-interaction.error',
} as const;

export type PageInteractionSignalType = (typeof SignalType)[keyof typeof SignalType];

export const DataType = {
  BODY: 'page-interaction.body',
  CLICK_PAYLOAD: 'page-interaction.click.payload',
  FILL_PAYLOAD: 'page-interaction.fill.payload',
  SELECT_PAYLOAD: 'page-interaction.select.payload',
  FILTER_PAYLOAD: 'page-interaction.filter.payload',
  SCROLL_PAYLOAD: 'page-interaction.scroll.payload',
  INSPECT_PAYLOAD: 'page-interaction.inspect.payload',
  CALL_PAYLOAD: 'page-interaction.call.payload',
  CATALOG_RESULT: 'page-interaction.catalog.result',
  ACTION_RESULT: 'page-interaction.action.result',
  ERROR_RESULT: 'page-interaction.error.result',
} as const;

export type PageInteractionDataType = (typeof DataType)[keyof typeof DataType];

export type PageInteractionVerb = z.infer<typeof pageInteractionVerbSchema>;
export type PageInteractionPendingCommand = z.infer<typeof pageInteractionPendingCommandSchema>;
export type PageInteractionResult = z.infer<typeof pageInteractionResultSchema>;
export type PageInteractionError = z.infer<typeof pageInteractionErrorSchema>;
export type PageInteractionToolDefinition = z.infer<typeof pageInteractionToolDefinitionSchema>;
export type PageInteractionBody = z.infer<typeof pageInteractionBodySchema>;

export type {
  ClickInput,
  FillInput,
  SelectInput,
  FilterInput,
  InspectInput,
  ScrollInput,
  PageActionCatalog,
  DomChangedPayload,
};
