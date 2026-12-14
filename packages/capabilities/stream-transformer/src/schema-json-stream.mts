import {
  DEFAULT_FALLBACK_FIELD_KEY,
  MAX_STRING_FIELD_CHARS,
  NULL_LIKE_SCHEMA_VALUES,
  POST_FIELD_WHITESPACE_ABORT_CHARS,
} from './constants.mts';
import type { StreamFieldChunk } from './types.mts';

export type SchemaJsonStreamCancelReason = 'JSON_COMPLETE' | 'JSON_LOOP_ABORT';
export interface SchemaJsonStreamItemEvent {
  key: string;
  item: unknown;
  index: number;
}
export interface SchemaJsonStreamOptions {
  emitFields?: boolean;
  emitItemKeys?: string[];
  onItem?: (event: SchemaJsonStreamItemEvent) => void;
}
export interface SchemaJsonStreamResult {
  fieldStream: ReadableStream<StreamFieldChunk>;
  fieldsPromise: Promise<Record<string, unknown> | null>;
  fullRawTextPromise: Promise<string>;
}
interface SchemaPropertySpec { isString: boolean; isNullable: boolean }
interface SchemaDescriptor { hasDeclaredSchema: boolean; properties: Map<string, SchemaPropertySpec>; defaultStringKey: string }
interface StreamEmitContext {
  descriptor: SchemaDescriptor;
  emitChunk: (chunk: StreamFieldChunk) => void;
  emitItemKeySet: ReadonlySet<string>;
  onItem?: (event: SchemaJsonStreamItemEvent) => void;
}
interface ParsedJsonItemResult {
  ok: boolean;
  value: unknown;
}
type JsonPhase =
  | 'OBJECT_GAP'
  | 'READING_KEY'
  | 'WAITING_COLON'
  | 'WAITING_VALUE'
  | 'STRING_VALUE'
  | 'ARRAY_VALUE'
  | 'NON_STRING_VALUE';
interface ParserState {
  mode: 'DETECTING' | 'PASSTHROUGH' | 'JSON';
  phase: JsonPhase;
  accumulatedRaw: string;
  passthroughText: string;
  fields: Record<string, unknown>;
  activeKey: string | null;
  keyBuffer: string;
  keyEscape: boolean;
  rootBraceDepth: number;
  rootBraceSeen: boolean;
  closedFieldCount: number;
  postFieldWhitespaceCount: number;
  earlyCompleted: boolean;
  earlyCancelKind: SchemaJsonStreamCancelReason;
  streamAborted: boolean;
  stringBuffer: string;
  stringPending: string;
  stringHoldBuffer: string;
  stringTail: string;
  stringChars: number;
  escapeActive: boolean;
  readingUnicode: boolean;
  unicodeBuffer: string;
  arrayItems: unknown[];
  arrayItemBuffer: string;
  arrayItemDepth: number;
  arrayItemInString: boolean;
  arrayItemEscape: boolean;
  nonStringBuffer: string;
  nonStringDepth: number;
  nonStringInString: boolean;
  nonStringEscape: boolean;
}

const LEAKED_JSON_KEY_PREFIX_REGEX = /^\r?\n(?:"[a-zA-Z0-9_]*(?:"\s*:?)?)?$/;
const LEAKED_JSON_KEY_MATCH_REGEX = /^\r?\n"[a-zA-Z0-9_]+"\s*:/;
const CONTROL_CHARS_REGEX = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const ESCAPE_MAP: Record<string, string> = { n: '\n', r: '\r', t: '\t', '"': '"', '\\': '\\', '/': '/' };

function sanitizeStreamText(text: string): string {
  const sanitized = text.replace(CONTROL_CHARS_REGEX, '');
  return sanitized;
}

function hasInlineRepetitionLoop(tail: string): boolean {
  let detected = false;
  for (let len = 18; len <= 48 && !detected; len += 1) {
    const minLen = len * 3;
    const n = tail.length;
    if (n >= minLen) {
      const c = tail.slice(n - len);
      const b = tail.slice(n - len * 2, n - len);
      const a = tail.slice(n - minLen, n - len * 2);
      if (a === b && b === c && c.trim().length > 0) detected = true;
    }
  }
  return detected;
}

function inspectPropertyDescriptor(raw: unknown): SchemaPropertySpec {
  const spec: SchemaPropertySpec = { isString: false, isNullable: false };
  if (raw !== null && typeof raw === 'object') {
    const rec = raw as Record<string, unknown>;
    const types = Array.isArray(rec.type) ? rec.type : typeof rec.type === 'string' ? [rec.type] : [];
    if (types.includes('string')) spec.isString = true;
    if (types.includes('null') || rec.nullable === true) spec.isNullable = true;
    if (Array.isArray(rec.enum) && rec.enum.some((val) => typeof val === 'string')) spec.isString = true;
    const branches = [...(Array.isArray(rec.anyOf) ? rec.anyOf : []), ...(Array.isArray(rec.oneOf) ? rec.oneOf : [])];
    for (const branch of branches) {
      const sub = inspectPropertyDescriptor(branch);
      if (sub.isString) spec.isString = true;
      if (sub.isNullable) spec.isNullable = true;
    }
  }
  return spec;
}

function inspectSchema(schema?: Record<string, unknown>): SchemaDescriptor {
  const properties = new Map<string, SchemaPropertySpec>();
  let defaultStringKey = DEFAULT_FALLBACK_FIELD_KEY;
  let foundDefaultString = false;
  const rawProps = schema?.properties;
  if (rawProps !== null && typeof rawProps === 'object' && !Array.isArray(rawProps)) {
    for (const [key, rawDesc] of Object.entries(rawProps as Record<string, unknown>)) {
      const spec = inspectPropertyDescriptor(rawDesc);
      properties.set(key, spec);
      if (!foundDefaultString && spec.isString) {
        defaultStringKey = key;
        foundDefaultString = true;
      }
    }
  }
  return { hasDeclaredSchema: properties.size > 0, properties, defaultStringKey };
}

function createInitialParserState(): ParserState {
  return {
    mode: 'DETECTING', phase: 'OBJECT_GAP', accumulatedRaw: '', passthroughText: '', fields: {},
    activeKey: null, keyBuffer: '', keyEscape: false, rootBraceDepth: 0, rootBraceSeen: false,
    closedFieldCount: 0, postFieldWhitespaceCount: 0, earlyCompleted: false, earlyCancelKind: 'JSON_COMPLETE',
    streamAborted: false, stringBuffer: '', stringPending: '', stringHoldBuffer: '', stringTail: '',
    stringChars: 0, escapeActive: false, readingUnicode: false, unicodeBuffer: '',
    arrayItems: [], arrayItemBuffer: '', arrayItemDepth: 0, arrayItemInString: false,
    arrayItemEscape: false, nonStringBuffer: '',
    nonStringDepth: 0, nonStringInString: false, nonStringEscape: false,
  };
}

function isKeyAllowed(descriptor: SchemaDescriptor, key: string | null): boolean {
  const allowed = key !== null && (!descriptor.hasDeclaredSchema || descriptor.properties.has(key));
  return allowed;
}

function resolveFieldValue(descriptor: SchemaDescriptor, key: string, raw: string, isJsonToken: boolean): unknown {
  const spec = descriptor.properties.get(key);
  let resolved: unknown = raw;
  if (isJsonToken) {
    const trimmed = raw.trim();
    try { resolved = JSON.parse(trimmed); } catch {
      resolved = trimmed === 'true' ? true : trimmed === 'false' ? false : trimmed;
    }
  }
  if (typeof resolved === 'string' && Boolean(spec?.isNullable) && NULL_LIKE_SCHEMA_VALUES.includes(resolved.trim().toLowerCase())) {
    resolved = null;
  }
  return resolved;
}

function flushStringPending(state: ParserState, descriptor: SchemaDescriptor, emitChunk: (chunk: StreamFieldChunk) => void): void {
  if (state.stringPending.length > 0 && state.activeKey !== null) {
    const sanitized = sanitizeStreamText(state.stringPending);
    state.stringPending = '';
    if (sanitized.length > 0 && isKeyAllowed(descriptor, state.activeKey)) {
      emitChunk({ key: state.activeKey, delta: sanitized, done: false });
    }
  }
}

function finalizeStringField(state: ParserState, descriptor: SchemaDescriptor, emitChunk: (chunk: StreamFieldChunk) => void): void {
  if (state.stringHoldBuffer.length > 0 && !LEAKED_JSON_KEY_MATCH_REGEX.test(state.stringHoldBuffer)) {
    state.stringPending += state.stringHoldBuffer;
    state.stringBuffer += state.stringHoldBuffer;
  }
  state.stringHoldBuffer = '';
  flushStringPending(state, descriptor, emitChunk);
  if (state.activeKey !== null && isKeyAllowed(descriptor, state.activeKey)) {
    const resolved = resolveFieldValue(descriptor, state.activeKey, state.stringBuffer, false);
    state.fields[state.activeKey] = resolved;
    emitChunk({ key: state.activeKey, value: resolved, done: true });
  }
  state.activeKey = null;
  state.phase = 'OBJECT_GAP';
  state.closedFieldCount += 1;
}

function appendPlainStringText(state: ParserState, text: string): void {
  state.stringTail = (state.stringTail + text).slice(-160);
  const remaining = MAX_STRING_FIELD_CHARS - state.stringChars;
  if (remaining > 0) {
    const accepted = text.length > remaining ? text.slice(0, remaining) : text;
    state.stringBuffer += accepted;
    state.stringPending += accepted;
    state.stringChars += accepted.length;
  }
}

function releaseHeldQuoteAndReplay(state: ParserState, descriptor: SchemaDescriptor, emitChunk: (chunk: StreamFieldChunk) => void): void {
  const quoteIdx = state.stringHoldBuffer.indexOf('"');
  const beforeQuote = state.stringHoldBuffer.slice(0, quoteIdx);
  const afterQuote = state.stringHoldBuffer.slice(quoteIdx + 1);
  if (beforeQuote.length > 0) appendPlainStringText(state, beforeQuote);
  state.stringHoldBuffer = '';
  finalizeStringField(state, descriptor, emitChunk);
  for (const ch of afterQuote) {
    if (!state.earlyCompleted) advanceObjectGap(state, ch);
  }
}

function appendDecodedStringChar(state: ParserState, descriptor: SchemaDescriptor, valueChar: string, emitChunk: (chunk: StreamFieldChunk) => void): void {
  if (isKeyAllowed(descriptor, state.activeKey)) {
    const sanitizedChar = sanitizeStreamText(valueChar);
    const holding = state.stringHoldBuffer.length > 0 || valueChar === '\n' || valueChar === '\r';
    if (holding) {
      state.stringHoldBuffer += sanitizedChar;
      if (LEAKED_JSON_KEY_MATCH_REGEX.test(state.stringHoldBuffer)) {
        state.stringHoldBuffer = '';
        finalizeStringField(state, descriptor, emitChunk);
        state.earlyCompleted = true;
        state.earlyCancelKind = 'JSON_COMPLETE';
      } else if (!LEAKED_JSON_KEY_PREFIX_REGEX.test(state.stringHoldBuffer)) {
        if (state.stringHoldBuffer.includes('"')) releaseHeldQuoteAndReplay(state, descriptor, emitChunk);
        else { appendPlainStringText(state, state.stringHoldBuffer); state.stringHoldBuffer = ''; }
      }
    } else if (sanitizedChar.length > 0) {
      appendPlainStringText(state, sanitizedChar);
    }
    const hitLoop = !state.earlyCompleted && hasInlineRepetitionLoop(state.stringTail);
    if (hitLoop) {
      finalizeStringField(state, descriptor, emitChunk);
      state.earlyCompleted = true;
      state.earlyCancelKind = 'JSON_LOOP_ABORT';
    }
  }
}

function advanceStringToken(state: ParserState, descriptor: SchemaDescriptor, char: string, emitChunk: (chunk: StreamFieldChunk) => void): void {
  if (state.escapeActive && state.readingUnicode) {
    state.unicodeBuffer += char;
    if (state.unicodeBuffer.length === 4) {
      const code = parseInt(state.unicodeBuffer, 16);
      state.readingUnicode = false;
      state.unicodeBuffer = '';
      state.escapeActive = false;
      appendDecodedStringChar(state, descriptor, Number.isNaN(code) ? '' : String.fromCharCode(code), emitChunk);
    }
  } else if (state.escapeActive && char === 'u') {
    state.readingUnicode = true;
    state.unicodeBuffer = '';
  } else if (state.escapeActive) {
    state.escapeActive = false;
    appendDecodedStringChar(state, descriptor, ESCAPE_MAP[char] ?? char, emitChunk);
  } else if (char === '\\') {
    state.escapeActive = true;
  } else if (char === '"' && state.stringHoldBuffer.length > 0 && LEAKED_JSON_KEY_PREFIX_REGEX.test(state.stringHoldBuffer)) {
    state.stringHoldBuffer += '"';
  } else if (char === '"') {
    finalizeStringField(state, descriptor, emitChunk);
  } else {
    appendDecodedStringChar(state, descriptor, char, emitChunk);
  }
}

function advanceNonStringToken(state: ParserState, descriptor: SchemaDescriptor, char: string, emitChunk: (chunk: StreamFieldChunk) => void): void {
  if (state.nonStringInString) {
    state.nonStringBuffer += char;
    if (state.nonStringEscape) state.nonStringEscape = false;
    else if (char === '\\') state.nonStringEscape = true;
    else if (char === '"') state.nonStringInString = false;
  } else if (state.nonStringDepth > 0) {
    state.nonStringBuffer += char;
    if (char === '"') state.nonStringInString = true;
    else if (char === '{' || char === '[') state.nonStringDepth += 1;
    else if (char === '}' || char === ']') state.nonStringDepth -= 1;
  } else if (char === ',' || char === '}') {
    if (state.activeKey !== null && isKeyAllowed(descriptor, state.activeKey)) {
      const resolved = resolveFieldValue(descriptor, state.activeKey, state.nonStringBuffer, true);
      state.fields[state.activeKey] = resolved;
      emitChunk({ key: state.activeKey, value: resolved, done: true });
    }
    state.activeKey = null;
    state.nonStringBuffer = '';
    state.phase = 'OBJECT_GAP';
    state.closedFieldCount += 1;
    if (char === '}' && state.rootBraceSeen) {
      state.rootBraceDepth -= 1;
      if (state.rootBraceDepth <= 0) { state.earlyCompleted = true; state.earlyCancelKind = 'JSON_COMPLETE'; }
    }
  } else {
    state.nonStringBuffer += char;
  }
}

function resetStringState(state: ParserState): void {
  state.stringBuffer = '';
  state.stringPending = '';
  state.stringHoldBuffer = '';
  state.stringTail = '';
  state.stringChars = 0;
  state.escapeActive = false;
  state.readingUnicode = false;
  state.unicodeBuffer = '';
  state.phase = 'STRING_VALUE';
}

function resetArrayItemTracker(state: ParserState): void {
  state.arrayItemBuffer = '';
  state.arrayItemDepth = 0;
  state.arrayItemInString = false;
  state.arrayItemEscape = false;
}

function resetArrayState(state: ParserState): void {
  state.arrayItems = [];
  resetArrayItemTracker(state);
  state.phase = 'ARRAY_VALUE';
}

function resetNonStringState(state: ParserState, char: string): void {
  state.phase = 'NON_STRING_VALUE';
  state.nonStringBuffer = char;
  state.nonStringDepth = char === '{' || char === '[' ? 1 : 0;
  state.nonStringInString = false;
  state.nonStringEscape = false;
}

function closeRootBraceIfZero(state: ParserState): void {
  if (state.rootBraceDepth <= 0) {
    state.earlyCompleted = true;
    state.earlyCancelKind = 'JSON_COMPLETE';
  }
}

function startWaitingArrayOrNonString(
  state: ParserState,
  descriptor: SchemaDescriptor,
  char: string,
): void {
  const allowed = isKeyAllowed(descriptor, state.activeKey);
  if (allowed) {
    resetArrayState(state);
  } else {
    resetNonStringState(state, char);
  }
}

function handleWaitingValueCloseBrace(state: ParserState): void {
  if (state.rootBraceSeen) {
    state.activeKey = null;
    state.phase = 'OBJECT_GAP';
    state.rootBraceDepth -= 1;
    closeRootBraceIfZero(state);
  } else {
    resetNonStringState(state, '}');
  }
}

function startNonStringIfNonWhitespace(state: ParserState, char: string): void {
  const isWhitespace = /\s/.test(char);
  if (!isWhitespace) {
    resetNonStringState(state, char);
  }
}

function advanceWaitingValue(state: ParserState, descriptor: SchemaDescriptor, char: string): void {
  switch (char) {
    case '"':
      resetStringState(state);
      break;
    case '[':
      startWaitingArrayOrNonString(state, descriptor, char);
      break;
    case '}':
      handleWaitingValueCloseBrace(state);
      break;
    default:
      startNonStringIfNonWhitespace(state, char);
      break;
  }
}

function tryParseArrayItem(rawItem: string): ParsedJsonItemResult {
  let result: ParsedJsonItemResult = { ok: false, value: null };
  try {
    const parsed: unknown = JSON.parse(rawItem);
    result = { ok: true, value: parsed };
  } catch {
    result = { ok: false, value: null };
  }
  return result;
}

function parseIfNonEmpty(rawItem: string): ParsedJsonItemResult {
  let result: ParsedJsonItemResult = { ok: false, value: null };
  if (rawItem.length > 0) {
    result = tryParseArrayItem(rawItem);
  }
  return result;
}

function notifyArrayItemObserver(
  context: StreamEmitContext,
  key: string,
  item: unknown,
  index: number,
): void {
  const isObservedKey = context.emitItemKeySet.has(key);
  if (isObservedKey && context.onItem) {
    const event: SchemaJsonStreamItemEvent = { key, item, index };
    context.onItem(event);
  }
}

function emitParsedArrayItem(
  state: ParserState,
  context: StreamEmitContext,
  item: unknown,
): void {
  if (state.activeKey !== null) {
    const key = state.activeKey;
    const index = state.arrayItems.length;
    state.arrayItems.push(item);
    const chunk: StreamFieldChunk = { key, item, index, done: false };
    context.emitChunk(chunk);
    notifyArrayItemObserver(context, key, item, index);
  }
}

function flushArrayItemBuffer(state: ParserState, context: StreamEmitContext): void {
  const rawItem = state.arrayItemBuffer.trim();
  resetArrayItemTracker(state);
  const parsed = parseIfNonEmpty(rawItem);
  if (parsed.ok) {
    emitParsedArrayItem(state, context, parsed.value);
  }
}

function finalizeArrayField(state: ParserState, context: StreamEmitContext): void {
  const completedItems = state.arrayItems;
  const activeKey = state.activeKey;
  const allowed = activeKey !== null && isKeyAllowed(context.descriptor, activeKey);
  if (allowed && activeKey !== null) {
    state.fields[activeKey] = completedItems;
    const chunk: StreamFieldChunk = {
      key: activeKey,
      value: completedItems,
      done: true,
    };
    context.emitChunk(chunk);
  }
  state.arrayItems = [];
  resetArrayItemTracker(state);
  state.activeKey = null;
  state.phase = 'OBJECT_GAP';
  state.closedFieldCount += 1;
  state.postFieldWhitespaceCount = 0;
}

function closeArrayField(state: ParserState, context: StreamEmitContext): void {
  flushArrayItemBuffer(state, context);
  finalizeArrayField(state, context);
}

function updateArrayStringNonEscapedChar(state: ParserState, char: string): void {
  switch (char) {
    case '\\':
      state.arrayItemEscape = true;
      break;
    case '"':
      state.arrayItemInString = false;
      break;
    default:
      break;
  }
}

function advanceArrayStringChar(state: ParserState, char: string): void {
  state.arrayItemBuffer += char;
  if (state.arrayItemEscape) {
    state.arrayItemEscape = false;
  } else {
    updateArrayStringNonEscapedChar(state, char);
  }
}

function handleArrayCompositeClose(state: ParserState, context: StreamEmitContext): void {
  state.arrayItemDepth -= 1;
  if (state.arrayItemDepth === 0) {
    flushArrayItemBuffer(state, context);
  }
}

function advanceArrayCompositeChar(
  state: ParserState,
  context: StreamEmitContext,
  char: string,
): void {
  state.arrayItemBuffer += char;
  switch (char) {
    case '"':
      state.arrayItemInString = true;
      break;
    case '{':
    case '[':
      state.arrayItemDepth += 1;
      break;
    case '}':
    case ']':
      handleArrayCompositeClose(state, context);
      break;
    default:
      break;
  }
}

function startCompositeArrayItem(state: ParserState, char: string): void {
  state.arrayItemBuffer = char;
  state.arrayItemDepth = 1;
}

function appendArrayTopLevelChar(state: ParserState, char: string): void {
  const shouldAppend = state.arrayItemBuffer.length > 0 || !/\s/.test(char);
  if (shouldAppend) {
    state.arrayItemBuffer += char;
  }
}

function advanceArrayTopLevelChar(
  state: ParserState,
  context: StreamEmitContext,
  char: string,
): void {
  switch (char) {
    case '{':
    case '[':
      startCompositeArrayItem(state, char);
      break;
    case '"':
      state.arrayItemBuffer += '"';
      state.arrayItemInString = true;
      break;
    case ',':
      flushArrayItemBuffer(state, context);
      break;
    case ']':
      closeArrayField(state, context);
      break;
    default:
      appendArrayTopLevelChar(state, char);
      break;
  }
}

function advanceArrayValueBody(
  state: ParserState,
  context: StreamEmitContext,
  char: string,
): void {
  if (state.arrayItemDepth > 0) {
    advanceArrayCompositeChar(state, context, char);
  } else {
    advanceArrayTopLevelChar(state, context, char);
  }
}

function advanceArrayToken(
  state: ParserState,
  context: StreamEmitContext,
  char: string,
): void {
  if (state.arrayItemInString) {
    advanceArrayStringChar(state, char);
  } else {
    advanceArrayValueBody(state, context, char);
  }
}

function advanceReadingKey(state: ParserState, char: string): void {
  if (state.keyEscape) { state.keyEscape = false; state.keyBuffer += char; }
  else if (char === '\\') { state.keyEscape = true; }
  else if (char === '"') { state.activeKey = state.keyBuffer.trim(); state.keyBuffer = ''; state.phase = 'WAITING_COLON'; }
  else { state.keyBuffer += char; }
}

function advanceObjectGap(state: ParserState, char: string): void {
  if (char === '{') {
    state.rootBraceDepth += 1; state.rootBraceSeen = true; state.postFieldWhitespaceCount = 0;
  } else if (char === '}' && state.rootBraceSeen) {
    state.postFieldWhitespaceCount = 0; state.rootBraceDepth -= 1;
    if (state.rootBraceDepth <= 0) { state.earlyCompleted = true; state.earlyCancelKind = 'JSON_COMPLETE'; }
  } else if (char === '"') {
    state.postFieldWhitespaceCount = 0; state.keyBuffer = ''; state.keyEscape = false; state.phase = 'READING_KEY';
  } else if (state.closedFieldCount > 0 && state.rootBraceDepth === 1 && /\s/.test(char)) {
    state.postFieldWhitespaceCount += 1;
    if (state.postFieldWhitespaceCount >= POST_FIELD_WHITESPACE_ABORT_CHARS) {
      state.earlyCompleted = true; state.earlyCancelKind = 'JSON_LOOP_ABORT';
    }
  } else if (!/\s/.test(char)) {
    state.postFieldWhitespaceCount = 0;
  }
}

function processJsonTokens(state: ParserState, context: StreamEmitContext, tokens: string): void {
  for (let i = 0; i < tokens.length && !state.earlyCompleted; i += 1) {
    const char = tokens[i];
    switch (state.phase) {
      case 'OBJECT_GAP': advanceObjectGap(state, char); break;
      case 'READING_KEY': advanceReadingKey(state, char); break;
      case 'WAITING_COLON': if (char === ':') state.phase = 'WAITING_VALUE'; break;
      case 'WAITING_VALUE': advanceWaitingValue(state, context.descriptor, char); break;
      case 'STRING_VALUE': advanceStringToken(state, context.descriptor, char, context.emitChunk); break;
      case 'ARRAY_VALUE': advanceArrayToken(state, context, char); break;
      case 'NON_STRING_VALUE': advanceNonStringToken(state, context.descriptor, char, context.emitChunk); break;
    }
  }
  flushStringPending(state, context.descriptor, context.emitChunk);
}

function emitPassthroughDelta(state: ParserState, descriptor: SchemaDescriptor, rawText: string, emitChunk: (chunk: StreamFieldChunk) => void): void {
  const sanitized = sanitizeStreamText(rawText);
  if (sanitized.length > 0) {
    state.passthroughText += sanitized;
    emitChunk({ key: descriptor.defaultStringKey, delta: sanitized, done: false, isFallback: true });
  }
}

function handleDetectingChunk(state: ParserState, context: StreamEmitContext): void {
  const trimmed = state.accumulatedRaw.trimStart();
  const jsonStartIndex = state.accumulatedRaw.indexOf('{');
  const mayBeFence = trimmed.startsWith('`') || trimmed.startsWith('json');
  if (jsonStartIndex !== -1) {
    state.mode = 'JSON';
    const jsonTokens = state.accumulatedRaw.slice(jsonStartIndex);
    processJsonTokens(state, context, jsonTokens);
  } else if (trimmed.length > 0 && (!mayBeFence || trimmed.length >= 16)) {
    state.mode = 'PASSTHROUGH';
    emitPassthroughDelta(state, context.descriptor, state.accumulatedRaw, context.emitChunk);
  }
}

function processDemuxStreamChunk(
  state: ParserState,
  context: StreamEmitContext,
  chunk: string,
): void {
  switch (state.mode) {
    case 'DETECTING':
      handleDetectingChunk(state, context);
      break;
    case 'PASSTHROUGH':
      emitPassthroughDelta(state, context.descriptor, chunk, context.emitChunk);
      break;
    case 'JSON':
      processJsonTokens(state, context, chunk);
      break;
  }
}

function finalizeStreamResult(state: ParserState, descriptor: SchemaDescriptor, emitFields: boolean, emitChunk: (chunk: StreamFieldChunk) => void): Record<string, unknown> | null {
  if (state.phase === 'STRING_VALUE' && state.stringHoldBuffer.includes('"')) releaseHeldQuoteAndReplay(state, descriptor, emitChunk);
  if (state.mode === 'DETECTING' && state.accumulatedRaw.trim().length > 0) {
    state.mode = 'PASSTHROUGH';
    emitPassthroughDelta(state, descriptor, state.accumulatedRaw, emitChunk);
  }
  if (state.mode === 'PASSTHROUGH' && state.passthroughText.length > 0) {
    const key = descriptor.defaultStringKey;
    state.fields[key] = state.passthroughText;
    emitChunk({ key, value: state.passthroughText, done: true, isFallback: true });
  }
  const resolved = !state.streamAborted && emitFields ? { ...state.fields } : null;
  return resolved;
}

export function createSchemaJsonStreamDemux(
  sourceStream: ReadableStream<string>,
  schema?: Record<string, unknown>,
  onComplete?: (reason: SchemaJsonStreamCancelReason) => void,
  options?: SchemaJsonStreamOptions,
): SchemaJsonStreamResult {
  const emitFields = options?.emitFields !== false;
  const descriptor = inspectSchema(schema);
  const emitItemKeySet = new Set(options?.emitItemKeys ?? []);
  const controllerRef: { current: ReadableStreamDefaultController<StreamFieldChunk> | null } = { current: null };
  let fieldClosed = false;
  let resolveFields!: (fields: Record<string, unknown> | null) => void;
  const fieldsPromise = new Promise<Record<string, unknown> | null>((resolve) => { resolveFields = resolve; });
  let resolveRaw!: (raw: string) => void;
  const fullRawTextPromise = new Promise<string>((resolve) => { resolveRaw = resolve; });
  const fieldStream = new ReadableStream<StreamFieldChunk>({
    start(controller): void { controllerRef.current = controller; },
    cancel(): void { fieldClosed = true; },
  });
  const emitChunk = (chunk: StreamFieldChunk): void => {
    if (!fieldClosed && controllerRef.current) {
      try { controllerRef.current.enqueue(chunk); } catch { fieldClosed = true; }
    }
  };
  const context: StreamEmitContext = {
    descriptor,
    emitChunk,
    emitItemKeySet,
    onItem: options?.onItem,
  };
  void (async () => {
    const state = createInitialParserState();
    const reader = sourceStream.getReader();
    try {
      let reading = true;
      while (reading) {
        const { done, value } = await reader.read();
        if (done) reading = false;
        else {
          const chunk = String(value ?? '');
          state.accumulatedRaw += chunk;
          processDemuxStreamChunk(state, context, chunk);
          if (state.earlyCompleted) {
            onComplete?.(state.earlyCancelKind);
            await reader.cancel(state.earlyCancelKind).catch(() => {});
            reading = false;
          }
        }
      }
    } catch (err: unknown) {
      const errObj = err as { name?: string } | undefined;
      if (errObj?.name === 'AbortError' || err === 'Aborted') state.streamAborted = !state.earlyCompleted;
    } finally {
      const resolved = finalizeStreamResult(state, descriptor, emitFields, emitChunk);
      if (!fieldClosed && controllerRef.current) {
        try { controllerRef.current.close(); } catch { /* ignore */ }
        fieldClosed = true;
      }
      resolveFields(resolved);
      resolveRaw(state.accumulatedRaw);
    }
  })();
  return { fieldStream, fieldsPromise, fullRawTextPromise };
}

export function createObservedTextStream(
  sourceStream: ReadableStream<string>,
  onFinish: (rawResponse: string) => void,
): ReadableStream<string> {
  const readerRef: { current: ReadableStreamDefaultReader<string> | null } = { current: null };
  let accumulated = '';
  let finished = false;
  const notifyOnce = (): void => {
    if (!finished) { finished = true; onFinish(accumulated); }
  };
  const observedStream = new ReadableStream<string>({
    start(controller): void {
      const reader = sourceStream.getReader();
      readerRef.current = reader;
      void (async () => {
        try {
          let reading = true;
          while (reading) {
            const { done, value } = await reader.read();
            if (done) reading = false;
            else {
              const chunk = String(value ?? '');
              if (chunk.length > 0) { accumulated += chunk; controller.enqueue(chunk); }
            }
          }
          controller.close();
        } catch {
          try { controller.close(); } catch { /* ignore */ }
        } finally { notifyOnce(); }
      })();
    },
    cancel(reason): void {
      notifyOnce();
      if (readerRef.current) void readerRef.current.cancel(reason).catch(() => {});
    },
  });
  return observedStream;
}
