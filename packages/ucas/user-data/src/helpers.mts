import {
  formatEnumsForPrompt,
  formatJsonSchemaTemplateForPrompt,
  formatZodSchemaDescriptionsForPrompt,
} from '@nhiko/uca-llm/helpers';
import {
  DEFAULT_USER_DATA_LANGUAGE,
  DEFAULT_USER_DATA_TOOLS,
  MINIMUM_REQUIREMENT_DEFINITIONS,
  USER_DATA_ENUMS,
  USER_DATA_STORAGE_EVENTS,
  USER_DATA_TOOL_NAMES,
  USER_DATA_ZERO_ARG_FAST_PATH_TOOLS,
  USER_REQUIREMENTS_LABELS_BY_LANGUAGE,
} from './constants.mts';
import {
  userDataInputPromptSchema,
  userDataRulesSchema,
  userDataToolCallResponseSchema,
  userDataToolNameSchema,
} from './schema.mts';
import type {
  UserDataDispatchPayload,
  UserDataToolName,
  UserRequirements,
} from './types.mts';

export const USER_DATA_RULES_PROMPT_BLOCK: string = formatZodSchemaDescriptionsForPrompt(
  userDataRulesSchema,
  'USER_DATA_RULES',
  USER_DATA_ENUMS,
);

export const USER_DATA_ENUMS_PROMPT_BLOCK: string = formatEnumsForPrompt(
  USER_DATA_ENUMS,
  'ENUMS',
);

export const USER_DATA_INPUT_SCHEMA_PROMPT_BLOCK: string = formatZodSchemaDescriptionsForPrompt(
  userDataInputPromptSchema,
  'USER_DATA_INPUT_SCHEMA',
  USER_DATA_ENUMS,
);

export const USER_DATA_RESPONSE_SCHEMA_PROMPT_BLOCK: string = formatZodSchemaDescriptionsForPrompt(
  userDataToolCallResponseSchema,
  'RESPONSE_SCHEMA',
  USER_DATA_ENUMS,
);

const USER_DATA_OMITTED_INPUT_KEYS = new Set([
  'savedStorageAvailable',
  'savedStorageHint',
  'savedRequirements',
  'requirements',
]);

const GROUNDING_NUMBER_WORDS: Record<string, number> = {
  cero: 0, zero: 0, un: 1, uno: 1, una: 1, primer: 1, primero: 1, primera: 1, one: 1, first: 1,
  dos: 2, segundo: 2, segunda: 2, two: 2, second: 2, tres: 3, tercer: 3, tercero: 3, tercera: 3,
  three: 3, third: 3, cuatro: 4, cuarto: 4, cuarta: 4, four: 4, fourth: 4, cinco: 5, quinto: 5,
  quinta: 5, five: 5, fifth: 5, seis: 6, sexto: 6, sexta: 6, six: 6, sixth: 6, siete: 7,
  septimo: 7, septima: 7, seven: 7, ocho: 8, octavo: 8, octava: 8, eight: 8, nueve: 9, noveno: 9,
  novena: 9, nine: 9, diez: 10, decimo: 10, decima: 10, ten: 10, once: 11, eleven: 11, doce: 12,
  twelve: 12, trece: 13, thirteen: 13, catorce: 14, fourteen: 14, quince: 15, fifteen: 15,
  dieciseis: 16, sixteen: 16, diecisiete: 17, seventeen: 17, dieciocho: 18, eighteen: 18,
  diecinueve: 19, nineteen: 19, veinte: 20, twenty: 20, veintiuno: 21, veintiun: 21, veintidos: 22,
  veintitres: 23, veinticuatro: 24, veinticinco: 25, veintiseis: 26, veintisiete: 27,
  veintiocho: 28, veintinueve: 29, treinta: 30, thirty: 30, cuarenta: 40, forty: 40, cincuenta: 50,
  fifty: 50, sesenta: 60, sixty: 60, setenta: 70, seventy: 70, ochenta: 80, eighty: 80, noventa: 90,
  ninety: 90, cien: 100, ciento: 100, hundred: 100, doscientos: 200, doscientas: 200,
  trescientos: 300, trescientas: 300, cuatrocientos: 400, cuatrocientas: 400, quinientos: 500,
  quinientas: 500, seiscientos: 600, seiscientas: 600, setecientos: 700, setecientas: 700,
  ochocientos: 800, ochocientas: 800, novecientos: 900, novecientas: 900,
};

const GROUNDING_SYNONYM_GROUPS: readonly (readonly string[])[] = [
  ['garaje', 'parking', 'cochera', 'aparcamiento', 'plaza'],
  ['terraza', 'balcon', 'patio', 'solarium'],
  ['ascensor', 'elevador'],
  ['piscina', 'alberca'],
  ['trastero', 'bodega'],
  ['luminos', 'solead', 'luz', 'claridad'],
  ['exterior', 'afuera'],
  ['interior'],
  ['reform', 'rehabilit', 'estrenar'],
  ['jardin', 'parque', 'verde'],
  ['tranquil', 'silenci', 'residencial'],
  ['metro', 'transporte', 'autobus', 'tren', 'cercanias'],
  ['aire', 'climatiz', 'acondicionado'],
  ['calefaccion', 'radiador', 'suelo radiante'],
  ['amueblad', 'mueble'],
  ['orienta', 'sur', 'norte', 'este', 'oeste'],
  ['atico', 'bajo', 'duplex', 'chalet'],
];

const GROUNDING_STOPWORDS = new Set([
  'busco', 'busca', 'buscar', 'zona', 'zonas', 'piso', 'pisos', 'casa', 'casas',
  'vivienda', 'viviendas', 'quiero', 'quiere', 'necesito', 'para', 'como', 'cerca',
  'sobre', 'tiene', 'tenga', 'esta', 'este', 'unos', 'unas', 'pero', 'algo',
  'mejor', 'nueva', 'nuevo', 'obra', 'urbana', 'alrededores', 'area', 'busqueda',
  'tipo', 'presupuesto', 'maximo', 'minimo', 'looking', 'want', 'need', 'with',
  'near', 'flat', 'home', 'house', 'property',
]);

const NEGATIVE_ONLY_REQUIREMENT_PHRASES = new Set([
  'no', 'nada', 'nada mas', 'ninguna', 'ninguno', 'ningunas', 'ningunos',
  'ninguna preferencia', 'sin preferencia', 'sin preferencias', 'no tengo', 'no gracias',
  'no hace falta', 'da igual', 'me da igual', 'cualquiera', 'indiferente', 'none',
  'nothing', 'no preference', 'no preferences', 'any', 'nope',
]);

export function normalizeTextForMatch(text?: string): string {
  return (text ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildStableEntityId(prefix: string, seed: string): string {
  const clean = normalizeTextForMatch(seed).replace(/[^a-z0-9]+/g, '_').slice(0, 48);
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const suffix = (hash >>> 0).toString(36);
  return `${prefix}_${clean || 'item'}_${suffix}`;
}

export function parseNumericFromText(raw?: string, pattern?: RegExp): number | undefined {
  let result: number | undefined;
  if (raw) {
    const targetMatch = pattern ? raw.match(pattern) : raw.match(/(\d[\d.,]*)/);
    const digits = targetMatch?.[1]?.replace(/\./g, '').replace(',', '.');
    const parsed = digits ? Number(digits) : NaN;
    if (Number.isFinite(parsed) && parsed > 0) {
      result = parsed;
    }
  }
  return result;
}

export function extractListingMetricsFromText(
  rawPrice?: string,
  rawDetails?: string,
): {
  price?: number;
  rooms?: number;
  bathrooms?: number;
  areaM2?: number;
  hasElevator?: boolean;
  hasTerrace?: boolean;
  isExterior?: boolean;
  floor?: string;
} {
  const combined = `${rawPrice ?? ''} ${rawDetails ?? ''}`;
  const normalized = normalizeTextForMatch(combined);
  const price = parseNumericFromText(rawPrice, /(\d[\d.]{2,})/);
  const rooms = parseNumericFromText(normalized, /(\d+)\s*(?:hab|dorm|cuarto)/);
  const bathrooms = parseNumericFromText(normalized, /(\d+)\s*(?:bano|aseo)/);
  const areaM2 = parseNumericFromText(normalized, /(\d+)\s*m(?:2|²)/);
  const hasElevator = normalized.includes('sin ascensor')
    ? false
    : normalized.includes('ascensor')
      ? true
      : undefined;
  const hasTerrace = normalized.includes('terraza') || normalized.includes('balcon')
    ? true
    : undefined;
  const isExterior = normalized.includes('interior')
    ? false
    : normalized.includes('exterior')
      ? true
      : undefined;
  const floorMatch = combined.match(/\b(bajo|entreplanta|[aá]tico|\d+[ºª]?\s*planta|planta\s*\d+)\b/i);

  return {
    ...(typeof price === 'number' ? { price } : {}),
    ...(typeof rooms === 'number' ? { rooms: Math.round(rooms) } : {}),
    ...(typeof bathrooms === 'number' ? { bathrooms: Math.round(bathrooms) } : {}),
    ...(typeof areaM2 === 'number' ? { areaM2 } : {}),
    ...(typeof hasElevator === 'boolean' ? { hasElevator } : {}),
    ...(typeof hasTerrace === 'boolean' ? { hasTerrace } : {}),
    ...(typeof isExterior === 'boolean' ? { isExterior } : {}),
    ...(floorMatch?.[1] ? { floor: floorMatch[1].trim() } : {}),
  };
}

export function mergeUniqueStrings(
  existing: readonly string[],
  incoming?: readonly string[],
  replace?: boolean,
): string[] {
  let result: string[];
  if (!incoming || incoming.length === 0) {
    result = replace ? [] : [...existing];
  } else {
    const base = replace ? [] : [...existing];
    const seen = new Set(base.map((item) => normalizeTextForMatch(item)));
    for (const raw of incoming) {
      const trimmed = raw.trim();
      const norm = normalizeTextForMatch(trimmed);
      if (trimmed && !seen.has(norm)) {
        seen.add(norm);
        base.push(trimmed);
      }
    }
    result = base;
  }
  return result;
}

function buildRequirementsSummaryParts(
  req: UserRequirements,
  labels: (typeof USER_REQUIREMENTS_LABELS_BY_LANGUAGE)[string],
): string[] {
  const parts: string[] = [];
  if (req.operation) {
    parts.push(`${labels.operationLabel}: ${labels.operations[req.operation] ?? req.operation}`);
  }
  if (req.buildingType) {
    parts.push(`${labels.buildingTypeLabel}: ${labels.buildingTypes[req.buildingType] ?? req.buildingType}`);
  }
  if (Array.isArray(req.propertyTypes) && req.propertyTypes.length > 0) {
    parts.push(`${labels.propertyTypesLabel}: ${req.propertyTypes.join(', ')}`);
  }
  if (Array.isArray(req.zones) && req.zones.length > 0) {
    parts.push(`${labels.zonesLabel}: ${req.zones.join(', ')}`);
  }
  if (typeof req.maxPrice === 'number') {
    parts.push(`${labels.maxBudgetLabel}: ${req.maxPrice.toLocaleString(labels.locale)} ${labels.currency}`);
  }
  if (typeof req.minRooms === 'number') {
    parts.push(`${labels.minRoomsLabel}: ${req.minRooms}`);
  }
  if (typeof req.minAreaM2 === 'number') {
    parts.push(`${labels.minAreaLabel}: ${req.minAreaM2} ${labels.areaUnit}`);
  }
  if (typeof req.minFloor === 'number') {
    parts.push(`${labels.minFloorLabel}: ${req.minFloor}`);
  }
  if (Array.isArray(req.mustHave) && req.mustHave.length > 0) {
    parts.push(`${labels.mustHaveLabel}: ${req.mustHave.join(', ')}`);
  }
  if (Array.isArray(req.dealBreakers) && req.dealBreakers.length > 0) {
    parts.push(`${labels.dealBreakersLabel}: ${req.dealBreakers.join(', ')}`);
  }
  if (req.lifestyleNotes) {
    parts.push(`${labels.lifestyleNotesLabel}: ${req.lifestyleNotes}`);
  }
  return parts;
}

export function formatRequirementsSummary(
  req: UserRequirements | null | undefined,
  language = 'es',
): string {
  const normalizedLang = (language || 'es').split('-')[0].toLowerCase();
  const labels =
    USER_REQUIREMENTS_LABELS_BY_LANGUAGE[normalizedLang] ??
    USER_REQUIREMENTS_LABELS_BY_LANGUAGE.es;
  const parts = req ? buildRequirementsSummaryParts(req, labels) : [];
  return parts.length > 0 ? parts.join(' | ') : labels.empty;
}

export interface LlmToolDescriptor {
  name: string;
  targetEvent: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

function resolveUserDataLanguageKey(language?: string): 'es' | 'en' {
  const base = (language ?? DEFAULT_USER_DATA_LANGUAGE).split('-')[0]?.toLowerCase() ?? 'es';
  return base === 'en' ? 'en' : 'es';
}

export function resolveUserDataTools(
  incomingTools?: ReadonlyArray<LlmToolDescriptor>,
  language?: string,
): Array<LlmToolDescriptor> {
  const allowedSet = new Set<string>(USER_DATA_TOOL_NAMES);
  const filtered = (incomingTools ?? []).filter(
    (tool) =>
      allowedSet.has(tool.name) && tool.targetEvent === USER_DATA_STORAGE_EVENTS.USER_DATA_CALL,
  );
  let resolved = filtered;

  if (resolved.length === 0) {
    const lang = resolveUserDataLanguageKey(language);
    const catalog = DEFAULT_USER_DATA_TOOLS[lang] ?? DEFAULT_USER_DATA_TOOLS.es ?? [];
    resolved = catalog
      .filter((tool) => allowedSet.has(tool.name))
      .map((tool) => ({
        name: tool.name,
        targetEvent: USER_DATA_STORAGE_EVENTS.USER_DATA_CALL,
        description: tool.description,
        inputSchema: { ...(tool.inputSchema as Record<string, unknown>) },
      }));
  }

  return resolved;
}

export function buildUserDataToolsCatalog(language?: string): {
  domain: 'user-data';
  executor: 'dispatcher';
  resource: 'user-data';
  tools: Array<{
    name: string;
    description: string;
    inputSchema: Record<string, unknown>;
    domain: 'user-data';
    executor: 'dispatcher';
    resource: 'user-data';
    readOnly: boolean;
    persistOnCancel: boolean;
    scopes: readonly ('initial' | 'active' | 'serp' | 'followup_nav' | 'followup_portal')[];
    priority: number;
  }>;
} {
  return {
    domain: 'user-data',
    executor: 'dispatcher',
    resource: 'user-data',
    tools: resolveUserDataTools(undefined, language).map((tool) => ({
      name: tool.name,
      description: tool.description,
      inputSchema: tool.inputSchema ?? {},
      domain: 'user-data' as const,
      executor: 'dispatcher' as const,
      resource: 'user-data' as const,
      readOnly:
        tool.name.startsWith('get_') ||
        tool.name.startsWith('query_') ||
        tool.name === 'build_user_report',
      persistOnCancel: tool.name.startsWith('save_'),
      scopes: ['initial', 'active'] as const,
      priority: tool.name === 'save_requirements' ? 10 : 50,
    })),
  };
}

export function buildUserDataToolsPromptBlock(language?: string): string {
  const tools = resolveUserDataTools(undefined, language);
  const catalog: Record<string, { description: string; args: unknown }> = {};
  for (const tool of tools) {
    const rawSchema = (tool.inputSchema ?? {}) as Record<string, unknown>;
    const hasProps =
      rawSchema.properties &&
      typeof rawSchema.properties === 'object' &&
      Object.keys(rawSchema.properties as Record<string, unknown>).length > 0;
    catalog[tool.name] = {
      description: tool.description,
      args: hasProps ? formatJsonSchemaTemplateForPrompt(rawSchema, USER_DATA_ENUMS) : {},
    };
  }
  return `TOOLS (Catalog of ENUMS.UserDataToolName definitions and args):\n${JSON.stringify(catalog, null, 2)}`;
}

export function buildUserDataSystemInstruction(language?: string): string {
  const sections = [
    USER_DATA_RULES_PROMPT_BLOCK,
    USER_DATA_ENUMS_PROMPT_BLOCK,
    buildUserDataToolsPromptBlock(language),
    USER_DATA_INPUT_SCHEMA_PROMPT_BLOCK,
    USER_DATA_RESPONSE_SCHEMA_PROMPT_BLOCK,
  ];
  return sections.join('\n\n');
}

export function resolveScopedUserDataTools(
  tools: ReadonlyArray<LlmToolDescriptor>,
  purpose?: string,
): ReadonlyArray<LlmToolDescriptor> {
  const normalizedPurpose = (purpose ?? '').trim();
  const exactMatch = normalizedPurpose
    ? tools.find((tool) => tool.name === normalizedPurpose)
    : undefined;
  return exactMatch ? [exactMatch] : tools;
}

export function isZeroArgFastPathUserDataTool(purpose?: string): boolean {
  const normalized = (purpose ?? '').trim();
  return (USER_DATA_ZERO_ARG_FAST_PATH_TOOLS as readonly string[]).includes(normalized);
}

export function buildUserDataToolCallJsonSchema(
  tools: ReadonlyArray<LlmToolDescriptor>,
  purpose?: string,
): Record<string, unknown> {
  const scopedTools = resolveScopedUserDataTools(tools, purpose);
  const toolNames = scopedTools.map((tool) => tool.name);
  const mergedProperties: Record<string, unknown> = {};

  for (const tool of scopedTools) {
    const props = (tool.inputSchema?.properties ?? {}) as Record<string, unknown>;
    for (const [key, schemaDef] of Object.entries(props)) {
      if (!(key in mergedProperties)) {
        mergedProperties[key] = schemaDef;
      }
    }
  }

  return {
    type: 'object',
    properties: {
      tool: { type: 'string', enum: toolNames },
      args: { type: 'object', properties: mergedProperties, additionalProperties: false },
    },
    required: ['tool', 'args'],
    additionalProperties: false,
  };
}

export function buildUserDataTurnPrompt(payload: UserDataDispatchPayload): string {
  const state = payload.context.state;
  const rawInput =
    state && typeof state.input === 'object' && state.input !== null && !Array.isArray(state.input)
      ? (state.input as Record<string, unknown>)
      : {};
  const rawOutput =
    state && typeof state.output === 'object' && state.output !== null && !Array.isArray(state.output)
      ? (state.output as Record<string, unknown>)
      : {};
  const filteredInput: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(rawInput)) {
    if (!USER_DATA_OMITTED_INPUT_KEYS.has(key) && value !== undefined && value !== null) {
      filteredInput[key] = value;
    }
  }
  const extraContext: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(payload.context.context)) {
    const shouldInclude =
      key !== 'input' &&
      key !== 'output' &&
      key !== 'state' &&
      !USER_DATA_OMITTED_INPUT_KEYS.has(key) &&
      value !== undefined &&
      value !== null &&
      (typeof value !== 'object' || Object.keys(value as Record<string, unknown>).length > 0);
    if (shouldInclude) {
      extraContext[key] = value;
    }
  }

  const compactRequest: Record<string, unknown> = {
    purpose: payload.purpose,
    ...extraContext,
    ...(Object.keys(filteredInput).length > 0 ? { input: filteredInput } : {}),
    ...(Object.keys(rawOutput).length > 0 ? { output: rawOutput } : {}),
  };

  return `[USER_DATA_REQUEST]: ${JSON.stringify(compactRequest)}`;
}

function collectSpacedAndDigitNumbers(normalizedText: string, numbers: Set<number>): void {
  const spacedThousandsRegex = /\b(\d{1,3}(?:\s\d{3})+)\b/g;
  let spacedMatch: RegExpExecArray | null = spacedThousandsRegex.exec(normalizedText);
  while (spacedMatch !== null) {
    const merged = Number((spacedMatch[1] ?? '').replace(/\s+/g, ''));
    if (Number.isFinite(merged) && merged > 0) {
      numbers.add(Math.round(merged));
    }
    spacedMatch = spacedThousandsRegex.exec(normalizedText);
  }

  const digitRegex = /(\d+(?:[.,]\d+)*)(?:\s*(k|mil|millon(?:es)?|m))?\b/gi;
  let match: RegExpExecArray | null = digitRegex.exec(normalizedText);
  while (match !== null) {
    const rawNum = match[1] ?? '';
    const unit = (match[2] ?? '').toLowerCase();
    const cleaned = /^\d{1,3}(?:\.\d{3})+$/.test(rawNum)
      ? rawNum.replace(/\./g, '')
      : rawNum.replace(',', '.');
    const baseVal = Number(cleaned);
    if (Number.isFinite(baseVal)) {
      const multiplier = unit === 'k' || unit === 'mil'
        ? 1000
        : unit === 'm' || unit.startsWith('millon')
          ? 1000000
          : 1;
      numbers.add(Math.round(baseVal));
      numbers.add(Math.round(baseVal * multiplier));
    }
    match = digitRegex.exec(normalizedText);
  }
}

interface WordAccumulatorState {
  total: number;
  current: number;
  active: boolean;
}

function commitNumberWordAccumulator(state: WordAccumulatorState, numbers: Set<number>): void {
  if (state.active) {
    const value = state.total + state.current;
    if (value > 0) {
      numbers.add(Math.round(value));
    }
    state.total = 0;
    state.current = 0;
    state.active = false;
  }
}

function applyScaledWordToken(
  isMillion: boolean,
  state: WordAccumulatorState,
  numbers: Set<number>,
): void {
  const baseFactor = isMillion ? 1000000 : 1000;
  const factor = state.active && state.current > 0 ? state.current : 1;
  state.total += factor * baseFactor;
  state.current = 0;
  state.active = true;
  numbers.add(Math.round(state.total));
}

function applyNonConnectorWordToken(
  token: string,
  state: WordAccumulatorState,
  numbers: Set<number>,
): void {
  const isThousand = token === 'mil' || token === 'thousand';
  const isMillion = token === 'millon' || token === 'millones' || token === 'million';
  if (isThousand || isMillion) {
    applyScaledWordToken(isMillion, state, numbers);
  } else {
    applyScalarOrCommitWordToken(token, state, numbers);
  }
}

function applyScalarOrCommitWordToken(
  token: string,
  state: WordAccumulatorState,
  numbers: Set<number>,
): void {
  if (token === 'medio' || token === 'media') {
    state.current += 0.5;
    state.active = true;
  } else {
    applyNumberDictOrCommitToken(token, state, numbers);
  }
}

function applyNumberDictOrCommitToken(
  token: string,
  state: WordAccumulatorState,
  numbers: Set<number>,
): void {
  if (token in GROUNDING_NUMBER_WORDS) {
    const val = GROUNDING_NUMBER_WORDS[token];
    const isHundredMultiply = val === 100 && state.active && state.current > 0 && state.current < 10;
    state.current = isHundredMultiply ? state.current * 100 : state.current + val;
    state.active = true;
    numbers.add(val);
  } else {
    commitNumberWordAccumulator(state, numbers);
  }
}

function applyWordNumberToken(
  token: string,
  state: WordAccumulatorState,
  numbers: Set<number>,
): void {
  if (token !== 'y' && token !== 'and') {
    applyNonConnectorWordToken(token, state, numbers);
  }
}

function extractGroundedNumbers(normalizedText: string): Set<number> {
  const numbers = new Set<number>();
  collectSpacedAndDigitNumbers(normalizedText, numbers);

  const tokens = normalizedText.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
  const state: WordAccumulatorState = { total: 0, current: 0, active: false };
  for (const token of tokens) {
    applyWordNumberToken(token, state, numbers);
  }
  commitNumberWordAccumulator(state, numbers);

  return numbers;
}

function isUnitBoundOneGrounded(field: string, normalizedText: string): boolean {
  let grounded = true;
  switch (field) {
    case 'minRooms':
      grounded = /\b(?:hab\w*|dorm\w*|cuarto\w*|room\w*|bed\w*|estudio|studio)\b/.test(normalizedText);
      break;
    case 'minBathrooms':
      grounded = /\b(?:bano\w*|aseo\w*|bath\w*)\b/.test(normalizedText);
      break;
    case 'minFloor':
      grounded = /\b(?:planta|primer\w*|1o|1a|floor)\b/.test(normalizedText);
      break;
    case 'minAreaM2':
      grounded = /\b(?:metro\w*|m2|superficie|tamano|area|sqm)\b/.test(normalizedText);
      break;
    default:
      break;
  }
  return grounded;
}

function isNumericRequirementGrounded(
  field: string,
  value: number,
  groundedNumbers: Set<number>,
  normalizedText: string,
): boolean {
  const rounded = Math.round(value);
  const hasPriceCue = /\b(?:euro|euros|presupuesto|precio|budget|price|maximo|minimo|hasta|mil|millon|k)\b|€/.test(
    normalizedText,
  );
  const hasMinPriceCue = /\b(?:minimo|desde|a partir|al menos|entre|minimum|from|at least|between)\b/.test(
    normalizedText,
  );
  const hasGreaterThanCue =
    /\b(?:mas de|superior(?:es)? a|por encima de|mayor(?:es)? (?:de|que)|more than|over|above)\b/.test(
      normalizedText,
    );
  const hasLessThanCue =
    /\b(?:menos de|inferior(?:es)? a|por debajo de|menor(?:es)? (?:de|que)|less than|under|below)\b/.test(
      normalizedText,
    );
  const isLowerBoundField =
    field === 'minRooms' ||
    field === 'minBathrooms' ||
    field === 'minFloor' ||
    field === 'minAreaM2';
  const hasComparatorOffset =
    (isLowerBoundField && hasGreaterThanCue && rounded > 1 && groundedNumbers.has(rounded - 1)) ||
    (field === 'maxPrice' && hasLessThanCue && groundedNumbers.has(rounded + 1));
  const hasExact =
    groundedNumbers.has(rounded) ||
    hasComparatorOffset ||
    ((field === 'maxPrice' || field === 'minPrice') &&
      rounded >= 1000 &&
      hasPriceCue &&
      groundedNumbers.has(Math.round(rounded / 1000)));

  let grounded = hasExact;
  if (field === 'minPrice' && !hasMinPriceCue) {
    grounded = false;
  } else if (grounded && rounded === 1) {
    grounded = isUnitBoundOneGrounded(field, normalizedText);
  }
  return grounded;
}

function isPhraseGroundedInText(phrase: string, normalizedText: string): boolean {
  const normPhrase = normalizeTextForMatch(phrase);
  let grounded = false;

  for (const group of GROUNDING_SYNONYM_GROUPS) {
    const inPhrase = group.some((stem) => normPhrase.includes(stem));
    if (inPhrase && group.some((stem) => normalizedText.includes(stem))) {
      grounded = true;
      break;
    }
  }

  if (!grounded) {
    const words = normPhrase
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((word) => word.length >= 4 && !GROUNDING_STOPWORDS.has(word));
    grounded = words.some((word) => {
      const stem = word.length >= 6 ? word.slice(0, 5) : word;
      return normalizedText.includes(stem);
    });
  }

  return grounded;
}

export function buildUserDataGroundingText(payload?: UserDataDispatchPayload | null): string {
  const parts: string[] = [];
  if (payload) {
    const rawUserMessage = payload.context.context.userMessage;
    if (typeof rawUserMessage === 'string' && rawUserMessage.trim()) {
      parts.push(rawUserMessage.trim());
    }
    const rawState = payload.context.state;
    const output =
      rawState &&
      typeof rawState.output === 'object' &&
      rawState.output !== null &&
      !Array.isArray(rawState.output)
        ? (rawState.output as Record<string, unknown>)
        : {};
    for (const val of Object.values(output)) {
      if (typeof val === 'string' && val.trim()) {
        parts.push(val.trim());
      }
    }
  }
  return parts.join(' ').trim();
}

function isNegativeOnlyRequirementPhrase(phrase: string): boolean {
  const normalized = normalizeTextForMatch(phrase).replace(/[^a-z0-9\s]/g, '').trim();
  return normalized.length === 0 || NEGATIVE_ONLY_REQUIREMENT_PHRASES.has(normalized);
}

const NUMERIC_REQUIREMENT_FIELDS = new Set([
  'minRooms',
  'minBathrooms',
  'minAreaM2',
  'minPrice',
  'maxPrice',
  'minFloor',
]);

function filterGroundedStringArray(val: unknown[], normalizedText: string): string[] {
  return val.filter(
    (item): item is string =>
      typeof item === 'string' &&
      item.trim().length > 0 &&
      !isNegativeOnlyRequirementPhrase(item) &&
      isPhraseGroundedInText(item, normalizedText),
  );
}

function sanitizeArrayOrTextRequirementEntry(
  key: string,
  val: unknown,
  normalizedText: string,
  next: Record<string, unknown>,
): void {
  switch (key) {
    case 'zones':
    case 'mustHave':
    case 'dealBreakers': {
      if (Array.isArray(val)) {
        const filtered = filterGroundedStringArray(val, normalizedText);
        if (filtered.length > 0) {
          next[key] = filtered;
        }
      } else {
        next[key] = val;
      }
      break;
    }
    case 'lifestyleNotes': {
      if (typeof val === 'string') {
        if (!isNegativeOnlyRequirementPhrase(val) && isPhraseGroundedInText(val, normalizedText)) {
          next[key] = val;
        }
      } else {
        next[key] = val;
      }
      break;
    }
    default: {
      next[key] = val;
      break;
    }
  }
}

function sanitizeRequirementEntry(
  key: string,
  val: unknown,
  groundedNumbers: Set<number>,
  normalizedText: string,
  next: Record<string, unknown>,
): void {
  if (NUMERIC_REQUIREMENT_FIELDS.has(key) && typeof val === 'number') {
    if (isNumericRequirementGrounded(key, val, groundedNumbers, normalizedText)) {
      next[key] = val;
    }
  } else {
    sanitizeArrayOrTextRequirementEntry(key, val, normalizedText, next);
  }
}

export function sanitizeGroundedSaveRequirementsArgs(
  args: Record<string, unknown>,
  groundingText?: string,
): Record<string, unknown> {
  const normalizedText = normalizeTextForMatch(groundingText);
  let sanitized = args;

  if (normalizedText.length > 0) {
    const groundedNumbers = extractGroundedNumbers(normalizedText);
    const next: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(args)) {
      sanitizeRequirementEntry(key, val, groundedNumbers, normalizedText, next);
    }
    if (next.replace !== undefined && !Array.isArray(next.zones)) {
      delete next.replace;
    }
    const nonMetaKeys = Object.keys(next).filter((k) => k !== 'operation' && k !== 'replace');
    const hasExplicitOperationCue = /\b(compr|alquil|rent|buy|invers|invest|venta|vender)\b/i.test(
      normalizedText,
    );
    if (nonMetaKeys.length === 0 && !hasExplicitOperationCue) {
      delete next.operation;
      delete next.replace;
    }
    sanitized = next;
  }

  return sanitized;
}

function extractPrunedGroundedToolArgs(
  parsed: {
    args?: Record<string, unknown>;
    arguments?: Record<string, unknown>;
    parameters?: Record<string, unknown>;
  },
  descriptor: LlmToolDescriptor,
  toolName: UserDataToolName,
  groundingText?: string,
): Record<string, unknown> {
  const fallbackParams = parsed.parameters;
  const unwrappedParams =
    fallbackParams &&
    typeof fallbackParams.properties === 'object' &&
    fallbackParams.properties !== null &&
    !Array.isArray(fallbackParams.properties)
      ? (fallbackParams.properties as Record<string, unknown>)
      : fallbackParams;
  const rawArgs = (parsed.args ?? parsed.arguments ?? unwrappedParams ?? {}) as Record<
    string,
    unknown
  >;
  const allowedProps = new Set(
    Object.keys((descriptor.inputSchema?.properties ?? {}) as Record<string, unknown>),
  );
  const prunedArgs: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(rawArgs)) {
    if ((allowedProps.size === 0 || allowedProps.has(key)) && val !== undefined && val !== null) {
      prunedArgs[key] = val;
    }
  }
  return toolName === 'save_requirements'
    ? sanitizeGroundedSaveRequirementsArgs(prunedArgs, groundingText)
    : prunedArgs;
}

export function parseSelectedUserDataToolCall(
  rawText: string,
  tools: ReadonlyArray<LlmToolDescriptor>,
  groundingText?: string,
): {
  descriptor: LlmToolDescriptor;
  toolName: UserDataToolName;
  args: Record<string, unknown>;
} | null {
  let resolved: {
    descriptor: LlmToolDescriptor;
    toolName: UserDataToolName;
    args: Record<string, unknown>;
  } | null = null;

  try {
    const trimmed = rawText.trim();
    const jsonStart = trimmed.indexOf('{');
    const jsonEnd = trimmed.lastIndexOf('}');
    if (jsonStart >= 0 && jsonEnd > jsonStart) {
      const parsed = JSON.parse(trimmed.slice(jsonStart, jsonEnd + 1)) as {
        tool?: string;
        name?: string;
        args?: Record<string, unknown>;
        arguments?: Record<string, unknown>;
        parameters?: Record<string, unknown>;
      };
      const candidateName = (parsed.tool ?? parsed.name ?? '').trim();
      const validatedToolName = userDataToolNameSchema.safeParse(candidateName);
      const descriptor = validatedToolName.success
        ? tools.find((item) => item.name === validatedToolName.data)
        : undefined;
      if (descriptor && validatedToolName.success) {
        resolved = {
          descriptor,
          toolName: validatedToolName.data,
          args: extractPrunedGroundedToolArgs(
            parsed,
            descriptor,
            validatedToolName.data,
            groundingText,
          ),
        };
      }
    }
  } catch {
    resolved = null;
  }

  return resolved;
}

export function summarizeUserDataResultPayload(
  tool: string,
  rawPayload: Record<string, unknown>,
): string {
  const summaryField =
    typeof rawPayload.summaryText === 'string'
      ? rawPayload.summaryText.trim()
      : typeof rawPayload.summary === 'string'
        ? rawPayload.summary.trim()
        : typeof rawPayload.message === 'string'
          ? rawPayload.message.trim()
          : '';
  const parts: string[] = [`Tool "${tool}" completed.`];
  if (summaryField) {
    parts.push(`Summary: ${summaryField}`);
  } else {
    parts.push(`Data: ${JSON.stringify(rawPayload).slice(0, 900)}`);
  }
  return parts.join('\n');
}

function hasPopulatedRequirementValue(value: unknown): boolean {
  let populated = false;
  if (Array.isArray(value)) {
    populated = value.some((item) => hasPopulatedRequirementValue(item));
  } else {
    switch (typeof value) {
      case 'number':
        populated = Number.isFinite(value) && value > 0;
        break;
      case 'string':
        populated = value.trim().length > 0;
        break;
      case 'boolean':
        populated = true;
        break;
      default:
        break;
    }
  }
  return populated;
}

export function evaluateMinimumRequirements(savedRequirements: unknown): {
  complete: boolean;
  missing: string[];
  metKeys: string[];
} {
  const req =
    savedRequirements &&
    typeof savedRequirements === 'object' &&
    !Array.isArray(savedRequirements)
      ? (savedRequirements as Record<string, unknown>)
      : {};
  const metKeys: string[] = [];
  const missing: string[] = [];

  for (const def of MINIMUM_REQUIREMENT_DEFINITIONS) {
    const isMet = def.storageKeys.some((storageKey) =>
      hasPopulatedRequirementValue(req[storageKey]),
    );
    if (isMet) {
      metKeys.push(def.key);
    } else {
      missing.push(def.label);
    }
  }

  return {
    complete: missing.length === 0,
    missing,
    metKeys,
  };
}
