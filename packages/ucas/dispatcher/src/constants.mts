export const SignalType = {
  DISPATCH: 'dispatcher.dispatch',
  DISPATCHED: 'dispatcher.dispatched',
  ERROR: 'dispatcher.error',
} as const;

export const DataType = {
  DISPATCH_PAYLOAD: 'dispatcher:dispatch-payload',
  DISPATCHED_RESULT: 'dispatcher:dispatched-result',
  ERROR_RESULT: 'dispatcher:error-result',
} as const;

export const DISPATCHER_REPORT_MISSING_FILTERS_TOOL = 'report_missing_filters';

export const DISPATCHER_SYSTEM_INSTRUCTION =
  'You are a stateless technical WebMCP tool dispatcher. Given the active workflow directive, turn context, and AVAILABLE WEBMCP TOOLS, return strictly ONE valid JSON decision {"tool": "<tool_name>", "args": {...}} (plus optional "missingFilters": [...] when requested page filters are unavailable) using ONLY a tool from AVAILABLE WEBMCP TOOLS or "report_missing_filters" when no requested filters exist on the page. NEVER invent, guess, or fabricate URLs, domains, paths, IDs, or parameter values not explicitly grounded in TURN CONTEXT; keep text arguments in the active session language.';

export const DISPATCHER_DIRECTIVE_PREFIX = 'DISPATCH DIRECTIVE:';

export const DISPATCHER_WEBMCP_TOOLS_PREFIX = 'AVAILABLE WEBMCP TOOLS:';

export const DISPATCHER_PROMPT_CONTEXT_PREFIX = 'TURN CONTEXT:';

export const DISPATCHER_PROMPT_OUTPUT_RULE =
  'Return strictly valid JSON {"tool": "...", "args": {...}} (include "missingFilters": [...] if any requested filter is absent from TURN CONTEXT.filters).';
