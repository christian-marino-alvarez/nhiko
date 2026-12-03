import { DEFAULT_INTERACTION_PAGE_TOOLS } from '@nhiko/capability-interaction-page/constants';
import { summarizeInteractionPageResultPayload } from '@nhiko/capability-interaction-page/helpers';
import { DEFAULT_SIDE_PANEL_TOOLS } from '@nhiko/capability-side-panel/constants';
import { summarizeSidePanelResultPayload } from '@nhiko/capability-side-panel/helpers';
import { DEFAULT_USER_DATA_TOOLS } from '@nhiko/uca-user-data/constants';
import {
  sanitizeGroundedSaveRequirementsArgs,
  summarizeUserDataResultPayload,
} from '@nhiko/uca-user-data/helpers';
import {
  DISPATCHER_INTERACTION_PAGE_TOOL_NAMES,
  DISPATCHER_PERSISTENCE_TOOLS,
  DISPATCHER_READ_ONLY_TOOLS,
  DISPATCHER_SIDE_PANEL_TOOL_NAMES,
  DISPATCHER_STORAGE_EVENTS,
  DISPATCHER_USER_DATA_TOOL_NAMES,
} from './constants.mjs';
import type { DispatcherToolDescriptor } from './types.mjs';

export function isUserDataTool(toolName: string): boolean {
  return (DISPATCHER_USER_DATA_TOOL_NAMES as readonly string[]).includes(toolName);
}

export function isInteractionPageTool(toolName: string): boolean {
  return (DISPATCHER_INTERACTION_PAGE_TOOL_NAMES as readonly string[]).includes(toolName);
}

export function isSidePanelTool(toolName: string): boolean {
  return (DISPATCHER_SIDE_PANEL_TOOL_NAMES as readonly string[]).includes(toolName);
}

export function isPersistenceTool(toolName: string): boolean {
  return (DISPATCHER_PERSISTENCE_TOOLS as readonly string[]).includes(toolName);
}

export function isReadOnlyDispatcherTool(toolName: string): boolean {
  return (DISPATCHER_READ_ONLY_TOOLS as readonly string[]).includes(toolName);
}

export function resolveDispatcherTargetEvent(toolName: string): string {
  let targetEvent: string = DISPATCHER_STORAGE_EVENTS.USER_DATA_CALL;
  if (isInteractionPageTool(toolName)) {
    targetEvent = DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_CALL;
  } else if (isSidePanelTool(toolName)) {
    targetEvent = DISPATCHER_STORAGE_EVENTS.SIDE_PANEL_CALL;
  }
  return targetEvent;
}

export function resolveDispatcherTools(language?: string): Array<DispatcherToolDescriptor> {
  const langKey = (language ?? 'es').split('-')[0]?.toLowerCase() === 'en' ? 'en' : 'es';
  const userDataTools =
    DEFAULT_USER_DATA_TOOLS[langKey] ?? DEFAULT_USER_DATA_TOOLS.es;
  const pageTools =
    DEFAULT_INTERACTION_PAGE_TOOLS[langKey] ?? DEFAULT_INTERACTION_PAGE_TOOLS.es;
  const sidePanelTools =
    DEFAULT_SIDE_PANEL_TOOLS[langKey] ?? DEFAULT_SIDE_PANEL_TOOLS.es;
  return [
    ...userDataTools.map((tool) => ({
      name: tool.name,
      description: tool.description,
      inputSchema: tool.inputSchema as Record<string, unknown>,
      annotations: tool.annotations as Record<string, unknown> | undefined,
    })),
    ...pageTools.map((tool) => ({
      name: tool.name,
      description: tool.description,
      inputSchema: tool.inputSchema as Record<string, unknown>,
      annotations: tool.annotations as Record<string, unknown> | undefined,
    })),
    ...sidePanelTools.map((tool) => ({
      name: tool.name,
      description: tool.description,
      inputSchema: tool.inputSchema as Record<string, unknown>,
      annotations: tool.annotations as Record<string, unknown> | undefined,
    })),
  ];
}

export function sanitizeDispatcherToolArgs(
  tool: string,
  args: Record<string, unknown>,
  groundingText?: string,
): Record<string, unknown> {
  const cleanArgs: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(args ?? {})) {
    if (val !== undefined && val !== null) {
      cleanArgs[key] = val;
    }
  }
  return tool === 'save_requirements' && groundingText?.trim()
    ? sanitizeGroundedSaveRequirementsArgs(cleanArgs, groundingText)
    : cleanArgs;
}

export function summarizeDispatcherResultPayload(
  tool: string,
  rawPayload: Record<string, unknown>,
): string {
  let summary: string;
  if (isInteractionPageTool(tool)) {
    summary = summarizeInteractionPageResultPayload(tool, rawPayload);
  } else if (isSidePanelTool(tool)) {
    summary = summarizeSidePanelResultPayload(tool, rawPayload);
  } else {
    summary = summarizeUserDataResultPayload(tool, rawPayload);
  }
  return summary;
}
