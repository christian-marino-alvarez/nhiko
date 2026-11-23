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

export const DISPATCHER_SYSTEM_INSTRUCTION =
  'You are a stateless technical WebMCP tool dispatcher. Given the active workflow directive, turn context, and AVAILABLE WEBMCP TOOLS, return strictly ONE valid JSON decision {"tool": "<tool_name>", "args": {...}} using ONLY a tool from AVAILABLE WEBMCP TOOLS. NEVER invent, guess, or fabricate URLs, domains, paths, IDs, or parameter values not explicitly grounded in TURN CONTEXT; keep text arguments in the active session language.';

export const DISPATCHER_DIRECTIVE_PREFIX = 'DISPATCH DIRECTIVE:';

export const DISPATCHER_WEBMCP_TOOLS_PREFIX = 'AVAILABLE WEBMCP TOOLS:';

export const DISPATCHER_PROMPT_CONTEXT_PREFIX = 'TURN CONTEXT:';

export const DISPATCHER_PROMPT_OUTPUT_RULE =
  'Return strictly valid JSON {"tool": "...", "args": {...}}.';
