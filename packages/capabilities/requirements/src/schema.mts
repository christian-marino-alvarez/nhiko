import { z } from 'zod';
import {
  ONPAGE_SEARCH_CHOICES,
  REQUIREMENT_BUILDING_TYPES,
  REQUIREMENT_CONDITIONS,
  REQUIREMENT_CONSTRUCTION_PHASES,
  REQUIREMENT_LOCALIZED_LIST_KEYS,
  REQUIREMENT_OPERATIONS,
  REQUIREMENT_POSITIVE_NUMERIC_KEYS,
  REQUIREMENT_SEARCH_SIGNATURE_KEYS,
  REQUIREMENT_TERM_NORMALIZATION_ES,
} from './constants.mjs';

export const requirementsSchema = z
  .object({
    operation: z.enum(REQUIREMENT_OPERATIONS).nullable(),
    buildingType: z.enum(REQUIREMENT_BUILDING_TYPES).nullable(),
    propertyTypes: z.array(z.string()),
    zones: z.array(z.string()),
    minPrice: z.number().nullable(),
    maxPrice: z.number().nullable(),
    minRooms: z.number().nullable(),
    minBathrooms: z.number().nullable(),
    minAreaM2: z.number().nullable(),
    minFloor: z.number().nullable(),
    mustHave: z.array(z.string()),
    dealBreakers: z.array(z.string()),
    lifestyleNotes: z.string().nullable(),
    newBuild: z
      .object({
        constructionPhase: z.enum(REQUIREMENT_CONSTRUCTION_PHASES).nullable(),
        maxDeliveryYear: z.number().nullable(),
        energyRating: z.string().nullable(),
        includesGarageAndStorage: z.boolean().nullable(),
        commonAmenities: z.array(z.string()),
      })
      .nullable(),
    resale: z
      .object({
        condition: z.enum(REQUIREMENT_CONDITIONS).nullable(),
        maxRenovationBudget: z.number().nullable(),
        minYearBuilt: z.number().nullable(),
        requiresElevator: z.boolean().nullable(),
        iteAndDerramasClean: z.boolean().nullable(),
        orientation: z.string().nullable(),
      })
      .nullable(),
  })
  .describe(
    'Requisitos inmobiliarios inferidos desde la petición del usuario (todos los campos obligatorios; null en escalares y [] en listas si no se mencionan; newBuild o resale en null si no aplican)',
  );

export const requirementsSyncPayloadSchema = z.object({
  requirements: z.record(z.string(), z.unknown()),
  emitSaveCall: z.boolean().optional(),
});

export const requirementsMarkSearchedPayloadSchema = z.object({
  requirements: z.record(z.string(), z.unknown()).nullable().optional(),
  signature: z.string().nullable().optional(),
});

export const saveRequirementsCallPayloadSchema = z.object({
  callId: z.string(),
  name: z.literal('save_requirements'),
  tool: z.literal('save_requirements'),
  args: z.record(z.string(), z.unknown()),
  arguments: z.record(z.string(), z.unknown()),
  supported: z.boolean(),
});

export const requirementsUpdatedResultSchema = z.object({
  requirements: z.record(z.string(), z.unknown()),
  searchSignature: z.string().nullable(),
  saveCallPayload: saveRequirementsCallPayloadSchema.optional(),
});

export const requirementsSearchMarkedResultSchema = z.object({
  lastExecutedSearchSignature: z.string().nullable(),
});

export const requirementsErrorSchema = z.object({
  operation: z.string(),
  message: z.string(),
});

export const requirementsBodySchema = z.object({
  latestRequirements: z.record(z.string(), z.unknown()).optional(),
  lastExecutedSearchSignature: z.string().nullable(),
  pendingUpdatedResult: requirementsUpdatedResultSchema.optional(),
  updatedEventId: z.number().int(),
  searchMarkedEventId: z.number().int(),
  lastError: requirementsErrorSchema.optional(),
  errorEventId: z.number().int(),
});

export const onpageSearchChoiceSchema = z.enum(ONPAGE_SEARCH_CHOICES);

/**
 * Builds a compact flat GBNF-compatible JSON Schema for real-time voice exploration turns,
 * avoiding 18+ nullable nested fields that stall on-device token generation after speech.
 */
export function buildCompactTurnRequirementsJsonSchema(): Record<string, unknown> {
  return {
    type: 'object',
    description:
      'Criterios clave de vivienda mencionados por el usuario (usa null o [] si no se mencionan)',
    properties: {
      operation: {
        anyOf: [
          { type: 'null' },
          { type: 'string', enum: [...REQUIREMENT_OPERATIONS] },
        ],
        description:
          'null salvo mención explícita: "buy" compra, "new_build" obra nueva, "rent" SOLO alquiler explícito, "investment" inversión',
      },
      buildingType: {
        anyOf: [
          { type: 'null' },
          { type: 'string', enum: [...REQUIREMENT_BUILDING_TYPES] },
        ],
        description:
          '"new_build" si pide obra nueva/promoción, "resale" SOLO si pide segunda mano/reforma, o null',
      },
      propertyTypes: {
        type: 'array',
        items: { type: 'string' },
        description:
          'Tipos en el idioma de la sesión ("piso", "ático", "dúplex", "casa", "chalet"), nunca en inglés, o []',
      },
      zones: {
        type: 'array',
        items: { type: 'string' },
        description: 'Ciudades o barrios concretos mencionados por el usuario, o []',
      },
      maxPrice: {
        anyOf: [{ type: 'null' }, { type: 'number' }],
        description: 'Presupuesto máximo positivo en euros si lo menciona el usuario, o null',
      },
      minRooms: {
        anyOf: [{ type: 'null' }, { type: 'number' }],
        description: 'Mínimo de habitaciones (> 0) si lo menciona el usuario, o null',
      },
      mustHave: {
        type: 'array',
        items: { type: 'string' },
        description:
          'Imprescindibles en español ("garaje", "terraza", "ascensor", "piscina", "exterior"), o []',
      },
      dealBreakers: {
        type: 'array',
        items: { type: 'string' },
        description: 'Elementos descartados en español ("sin ascensor", "bajo", "interior"), o []',
      },
    },
    required: [
      'operation',
      'buildingType',
      'propertyTypes',
      'zones',
      'maxPrice',
      'minRooms',
      'mustHave',
      'dealBreakers',
    ],
    additionalProperties: false,
  };
}

/**
 * Builds the strict GBNF-compatible JSON Schema for housing requirements in Chromium Prompt API.
 */
export function buildRequirementsJsonSchema(): Record<string, unknown> {
  return {
    type: 'object',
    description:
      'Requisitos inmobiliarios inferidos de la petición del usuario (todos los campos obligatorios; usa null en escalares, [] en listas, y deja newBuild o resale en null si no aplica)',
    properties: {
      operation: {
        anyOf: [
          { type: 'null' },
          { type: 'string', enum: [...REQUIREMENT_OPERATIONS] },
        ],
        description:
          'Use null unless explicitly stated. ONLY use "rent" if the user explicitly mentions renting (alquiler/alquilar); NEVER default to "rent" on purchases or new_build. Use "buy" for purchasing (compra/comprar or purchase budget), "new_build" only for explicit new-build operation, "investment" for investing.',
      },
      buildingType: {
        anyOf: [
          { type: 'null' },
          { type: 'string', enum: [...REQUIREMENT_BUILDING_TYPES] },
        ],
        description:
          'Canonical code ONLY: "new_build" if user asks for obra nueva / promoción / a estrenar, "resale" ONLY if segunda mano / a reformar, "indifferent" if explicit, otherwise null. NEVER emit "resale" when operation is "new_build".',
      },
      propertyTypes: {
        type: 'array',
        items: { type: 'string' },
        description:
          'Tipos de inmueble explícitos en el idioma de la sesión ("piso", "ático", "dúplex", "casa", "chalet"); NUNCA pongas "parcela" o "parcel" por "parcela de garaje" (eso es "garaje" en mustHave), NUNCA lo dejes [] si mencionó piso/vivienda/casa y NUNCA uses inglés ("apartment", "house", "parcel") si la sesión es español',
      },
      zones: {
        type: 'array',
        items: { type: 'string' },
        description:
          'Ciudades, barrios o zonas concretas sin duplicados ni términos genéricos vacíos como "Alrededores", en el idioma de la sesión, o [] si no se mencionan',
      },
      minPrice: {
        anyOf: [{ type: 'null' }, { type: 'number' }],
        description:
          'Presupuesto mínimo estricto (> 0) en euros solo si indica mínimo explícito; NUNCA pongas 0 y usa null si solo indica máximo o no menciona mínimo',
      },
      maxPrice: {
        anyOf: [{ type: 'null' }, { type: 'number' }],
        description:
          'Presupuesto máximo en euros elegido por el usuario (> 0), o null si no lo menciona; NUNCA pongas importes negados o descartados (p. ej. "no de un millón")',
      },
      minRooms: {
        anyOf: [{ type: 'null' }, { type: 'number' }],
        description: 'Número mínimo de habitaciones (> 0), o null si no se menciona',
      },
      minBathrooms: {
        anyOf: [{ type: 'null' }, { type: 'number' }],
        description: 'Número mínimo de baños (> 0), o null si no se menciona',
      },
      minAreaM2: {
        anyOf: [{ type: 'null' }, { type: 'number' }],
        description: 'Superficie mínima en metros cuadrados (> 0), o null si no se menciona',
      },
      minFloor: {
        anyOf: [{ type: 'null' }, { type: 'number' }],
        description:
          'Altura mínima de planta entera (>= 1) SOLO si el usuario pide altura de planta; si no pide altura usa null sin inventar número',
      },
      mustHave: {
        type: 'array',
        items: { type: 'string' },
        description:
          'Requisitos imprescindibles en el idioma de la sesión ("garaje", "terraza", "ascensor", "luminoso"; nunca uses inglés como "garage", "terrace" o "parcel"), o [] si no se mencionan',
      },
      dealBreakers: {
        type: 'array',
        items: { type: 'string' },
        description:
          'Elementos descartados o prohibidos en el idioma de la sesión (p. ej. sin ascensor, bajo), o [] si no se mencionan',
      },
      lifestyleNotes: {
        anyOf: [{ type: 'string' }, { type: 'null' }],
        description:
          'Notas sobre estilo de vida o contexto familiar en el idioma de la sesión, o null si no se mencionan',
      },
      newBuild: {
        anyOf: [
          {
            type: 'object',
            properties: {
              constructionPhase: {
                anyOf: [
                  { type: 'null' },
                  {
                    type: 'string',
                    enum: [...REQUIREMENT_CONSTRUCTION_PHASES],
                  },
                ],
                description:
                  'ONLY use "off_plan", "under_construction", or "key_ready" when the phase is explicitly mentioned by the user; otherwise null (never guess "under_construction" just from "obra nueva")',
              },
              maxDeliveryYear: {
                anyOf: [{ type: 'number' }, { type: 'null' }],
                description: 'Año máximo de entrega o null si no se menciona',
              },
              energyRating: {
                anyOf: [{ type: 'string' }, { type: 'null' }],
                description: 'Calificación energética o aerotermia, o null si no se menciona',
              },
              includesGarageAndStorage: {
                anyOf: [{ type: 'boolean' }, { type: 'null' }],
                description: 'Si exige garaje/trastero incluidos, o null si no se menciona',
              },
              commonAmenities: {
                type: 'array',
                items: { type: 'string' },
                description:
                  'Zonas comunes en el idioma de la sesión (p. ej. piscina, gimnasio), o [] si no se mencionan',
              },
            },
            required: [
              'constructionPhase',
              'maxDeliveryYear',
              'energyRating',
              'includesGarageAndStorage',
              'commonAmenities',
            ],
            additionalProperties: false,
          },
          { type: 'null' },
        ],
        description:
          'Requisitos específicos de obra nueva; null si busca segunda mano o no hay criterios específicos',
      },
      resale: {
        anyOf: [
          {
            type: 'object',
            properties: {
              condition: {
                anyOf: [
                  {
                    type: 'string',
                    enum: [...REQUIREMENT_CONDITIONS],
                  },
                  { type: 'null' },
                ],
                description:
                  'Canonical condition code: "renovated", "good", "needs_renovation", or null if unspecified',
              },
              maxRenovationBudget: {
                anyOf: [{ type: 'number' }, { type: 'null' }],
                description: 'Presupuesto máximo de reforma en euros o null',
              },
              minYearBuilt: {
                anyOf: [{ type: 'number' }, { type: 'null' }],
                description: 'Año mínimo de construcción de la finca o null',
              },
              requiresElevator: {
                anyOf: [{ type: 'boolean' }, { type: 'null' }],
                description: 'Si exige ascensor o null si no se menciona',
              },
              iteAndDerramasClean: {
                anyOf: [{ type: 'boolean' }, { type: 'null' }],
                description: 'Si exige ITE al día y sin derramas, o null si no se menciona',
              },
              orientation: {
                anyOf: [{ type: 'string' }, { type: 'null' }],
                description:
                  'Orientación o luminosidad preferida en el idioma de la sesión, o null si no se menciona',
              },
            },
            required: [
              'condition',
              'maxRenovationBudget',
              'minYearBuilt',
              'requiresElevator',
              'iteAndDerramasClean',
              'orientation',
            ],
            additionalProperties: false,
          },
          { type: 'null' },
        ],
        description:
          'Requisitos específicos de segunda mano; null si busca obra nueva o no hay criterios específicos',
      },
    },
    required: [
      'operation',
      'buildingType',
      'propertyTypes',
      'zones',
      'minPrice',
      'maxPrice',
      'minRooms',
      'minBathrooms',
      'minAreaM2',
      'minFloor',
      'mustHave',
      'dealBreakers',
      'lifestyleNotes',
      'newBuild',
      'resale',
    ],
    additionalProperties: false,
  };
}

export function normalizeRequirementTerm(
  key: string,
  term: string,
  language: string = 'es',
  latestUtterance: string = '',
): string {
  const trimmed = term.trim();
  const lower = trimmed.toLowerCase();
  const langPrefix = language.split('-')[0].toLowerCase();
  const utteranceLower = latestUtterance.toLowerCase();
  let normalized = trimmed;

  if (langPrefix === 'es') {
    if (
      lower === 'parcel' ||
      (lower === 'parcela' &&
        (key === 'propertyTypes' || key === 'mustHave') &&
        utteranceLower.includes('garaje'))
    ) {
      normalized = '';
    } else {
      normalized = REQUIREMENT_TERM_NORMALIZATION_ES[lower] ?? trimmed;
    }
  }

  return normalized;
}

export interface CompactRequirementsOptions {
  language?: string;
  latestUtterance?: string;
}

export function compactRequirementsRecord(
  record: Record<string, unknown>,
  options: CompactRequirementsOptions = {},
): Record<string, unknown> {
  const compacted: Record<string, unknown> = {};
  const positiveOnlyNumericKeys = new Set<string>(REQUIREMENT_POSITIVE_NUMERIC_KEYS);
  const localizedListKeys = new Set<string>(REQUIREMENT_LOCALIZED_LIST_KEYS);
  const language = options.language ?? 'es';
  const latestUtterance = options.latestUtterance ?? '';

  for (const [key, value] of Object.entries(record)) {
    if (value !== null && value !== undefined) {
      if (Array.isArray(value)) {
        const seen = new Set<string>();
        const cleaned: unknown[] = [];
        for (const item of value) {
          if (item !== null && item !== undefined) {
            if (typeof item === 'string') {
              const candidate = localizedListKeys.has(key)
                ? normalizeRequirementTerm(key, item, language, latestUtterance)
                : item.trim();
              const normalized = candidate.toLowerCase();
              if (
                candidate.length > 0 &&
                !(key === 'zones' && normalized === 'alrededores') &&
                !seen.has(normalized)
              ) {
                seen.add(normalized);
                cleaned.push(candidate);
              }
            } else {
              cleaned.push(item);
            }
          }
        }
        if (cleaned.length > 0) {
          compacted[key] = cleaned;
        }
      } else if (typeof value === 'string') {
        const trimmedVal =
          key === 'orientation'
            ? normalizeRequirementTerm(key, value, language, latestUtterance)
            : value.trim();
        if (trimmedVal.length > 0) {
          compacted[key] = trimmedVal;
        }
      } else if (typeof value === 'number') {
        if (!positiveOnlyNumericKeys.has(key) || value > 0) {
          compacted[key] = value;
        }
      } else if (typeof value === 'object') {
        const nested = compactRequirementsRecord(value as Record<string, unknown>, options);
        if (Object.keys(nested).length > 0) {
          compacted[key] = nested;
        }
      } else {
        compacted[key] = value;
      }
    }
  }

  if (compacted.operation === 'new_build' && compacted.buildingType === 'resale') {
    compacted.buildingType = 'new_build';
  }

  return compacted;
}

export function hasExplicitRentIntentInText(sessionUserText: string): boolean {
  return /\b(alquil\w*|arrend\w*|rentar?|renting|rent|lease|mensual(?:es)?|al\s+mes)\b/i.test(
    sessionUserText,
  );
}

export function hasExplicitFloorIntentInText(sessionUserText: string): boolean {
  return /\b(planta|altura|entresuelo|floor|piso\s+alto)\b|\b(?:primer[oa]?|segund[oa]|tercer[oa]|cuart[oa]|quint[oa]|sext[oa]|s[ée]ptim[oa]|octav[oa])\s+piso\b|\b(?:en\s+(?:un|una|el|la)\s+|a\s+partir\s+de\s+(?:un\s+)?|desde\s+(?:un\s+)?)(?:primer[oa]?|segund[oa]|tercer[oa]|cuart[oa]|quint[oa]|sext[oa]|s[ée]ptim[oa]|octav[oa]|noven[oa]|d[ée]cim[oa])\b|\d+\s*[ºª]\b/i.test(
    sessionUserText,
  );
}

export function resolveNonNegatedMaxPrice(
  rawMaxPrice: number,
  latestUtteranceLower: string,
  prevMaxPrice?: unknown,
): number | undefined {
  let resolved: number | undefined = rawMaxPrice;
  const isNegatedMillion =
    rawMaxPrice >= 1000000 &&
    (/\b(?:no|ni|tampoco|nunca)\b[^.?!]{0,25}\b(?:un|1)\s*mill[oó]n\b/i.test(
      latestUtteranceLower,
    ) ||
      /\b(?:no|ni)\b[^.?!]{0,20}\b1[.,]?000[.,]?000\b/i.test(latestUtteranceLower));

  if (isNegatedMillion) {
    const thousandMatch = latestUtteranceLower.match(/(?:^|[^a-záéíóúñ])(\d{2,3})\s*mil\b/i);
    const parsedAlt = thousandMatch ? Number(thousandMatch[1]) * 1000 : 0;
    if (parsedAlt > 0 && parsedAlt < rawMaxPrice) {
      resolved = parsedAlt;
    } else if (
      typeof prevMaxPrice === 'number' &&
      prevMaxPrice > 0 &&
      prevMaxPrice < rawMaxPrice
    ) {
      resolved = prevMaxPrice;
    } else {
      resolved = undefined;
    }
  }

  return resolved;
}

export function extractDealBreakersFromText(text: string): string[] {
  const extracted: string[] = [];
  const seenNormalized = new Set<string>();
  const exclusionRegex =
    /\b(?:evitar|evitando|descartar|descartando|excluyendo|excluir|no\s+quiero|nada\s+de)\s+([^,.;!?]+?)(?=\s*(?:,|\.|;|\bpero\b|\baunque\b|\bporque\b|\bsino\b|\bsalvo\b|\by\s+(?:busca\w*|centr\w*|abre\w*|mira\w*|quiero|prefiero)\b|$))/gi;

  for (const match of text.matchAll(exclusionRegex)) {
    const rawClause = (match[1] ?? '').trim();
    const stripped = rawClause
      .replace(/^(?:(?:eh+|em+|este+|bueno|pues|en|a|de|del|la|el|los|las|unas?|unos?)\s+)+/gi, '')
      .replace(
        /^(?:(?:la\s+)?zona\s+de(?:l)?|(?:el\s+)?barrio\s+de(?:l)?|zonas?\s+de(?:l)?|barrios?\s+de(?:l)?|pisos?\s+|viviendas?\s+)/i,
        '',
      )
      .replace(/^(?:(?:eh+|em+|este+|bueno|pues|la|el|los|las)\s+)+/gi, '')
      .trim();
    const normalized = stripped.toLowerCase();
    const isActionOrVague =
      !normalized ||
      normalized.length < 2 ||
      stripped.length > 60 ||
      /^(?:eso|esto|aquello|nada|algo|zonas?|barrios?)$/i.test(normalized) ||
      /^(?:buscar|abrir|entrar|ver|ir|hacer|decir|saber)\b/i.test(normalized);
    if (!isActionOrVague && !seenNormalized.has(normalized)) {
      seenNormalized.add(normalized);
      extracted.push(`evitar ${stripped}`);
    }
  }

  return extracted;
}

export interface ReconcileRequirementsOptions {
  prevRecord?: Record<string, unknown>;
  sessionUserText: string;
  latestUtterance: string;
}

export function reconcileRequirementsCoherence(
  record: Record<string, unknown>,
  options: ReconcileRequirementsOptions,
): Record<string, unknown> {
  const reconciled: Record<string, unknown> = { ...record };
  const prevRecord = options.prevRecord;
  const sessionUserText = options.sessionUserText.toLowerCase();
  const latestUtteranceLower = options.latestUtterance.toLowerCase();

  if (typeof reconciled.maxPrice === 'number') {
    const resolvedMax = resolveNonNegatedMaxPrice(
      reconciled.maxPrice,
      latestUtteranceLower,
      prevRecord?.maxPrice,
    );
    if (resolvedMax === undefined) {
      delete reconciled.maxPrice;
    } else {
      reconciled.maxPrice = resolvedMax;
    }
  }

  const explicitResale = /\b(segunda\s+mano|reventa|a\s+reformar|para\s+reformar)\b/i.test(
    sessionUserText,
  );
  const explicitNewBuild =
    /\b(obra\s+nueva|a\s+estrenar|promoci[oó]n(?:\s+nueva)?|sobre\s+plano|en\s+construcci[oó]n)\b/i.test(
      sessionUserText,
    );
  if (
    reconciled.operation === 'new_build' ||
    (explicitNewBuild &&
      !explicitResale &&
      (Object.keys(reconciled).length > 0 || !prevRecord?.buildingType))
  ) {
    reconciled.buildingType = 'new_build';
  }

  const explicitRent = hasExplicitRentIntentInText(sessionUserText);
  const maxP = typeof reconciled.maxPrice === 'number' ? reconciled.maxPrice : 0;
  const minP = typeof reconciled.minPrice === 'number' ? reconciled.minPrice : 0;
  const explicitBuy = /\b(compr\w*|venta|hipotec\w*|adquir\w*)\b/i.test(sessionUserText);
  if (reconciled.operation === 'rent' && !explicitRent) {
    if (
      maxP >= 50000 ||
      minP >= 50000 ||
      explicitBuy ||
      reconciled.buildingType === 'new_build'
    ) {
      reconciled.operation = 'buy';
    } else if (!prevRecord?.operation) {
      delete reconciled.operation;
    }
  } else if (
    !reconciled.operation &&
    !explicitRent &&
    reconciled.buildingType === 'new_build' &&
    !prevRecord?.operation
  ) {
    reconciled.operation = 'buy';
  }

  const normalizeDealCore = (item: string): string =>
    item
      .trim()
      .toLowerCase()
      .replace(/^(?:evitar|evitando|descartar|sin|no|menos)\s+/i, '');
  const prevDealBreakers = Array.isArray(prevRecord?.dealBreakers)
    ? prevRecord.dealBreakers.filter(
        (v): v is string => typeof v === 'string' && v.trim().length > 0,
      )
    : [];
  const incomingDealBreakers = Array.isArray(reconciled.dealBreakers)
    ? reconciled.dealBreakers.filter(
        (v): v is string => typeof v === 'string' && v.trim().length > 0,
      )
    : [];
  const extractedDealBreakers = extractDealBreakersFromText(sessionUserText);
  const hasNewExtracted = extractedDealBreakers.some((candidate) => {
    const core = normalizeDealCore(candidate);
    return !prevDealBreakers.some((existing) => {
      const existingCore = normalizeDealCore(existing);
      return existingCore.includes(core) || core.includes(existingCore);
    });
  });

  if (Array.isArray(reconciled.dealBreakers) || hasNewExtracted) {
    const mergedDeals: string[] = [];
    for (const candidate of [
      ...prevDealBreakers,
      ...incomingDealBreakers,
      ...extractedDealBreakers,
    ]) {
      const trimmed = candidate.trim();
      const core = normalizeDealCore(trimmed);
      if (trimmed && core) {
        const alreadyCovered = mergedDeals.some((existing) => {
          const existingCore = normalizeDealCore(existing);
          return existingCore.includes(core) || core.includes(existingCore);
        });
        if (!alreadyCovered) {
          mergedDeals.push(trimmed);
        }
      }
    }
    if (mergedDeals.length > 0) {
      reconciled.dealBreakers = mergedDeals;
    }
  }

  if (typeof reconciled.minPrice === 'number') {
    const rawMin = reconciled.minPrice;
    const wasPrevMin = prevRecord?.minPrice === rawMin;
    const hasMinCue =
      /\b(m[ií]nim[oa]|desde|a\s+partir\s+de|al\s+menos|entre|m[aá]s\s+de|super\w*\s+a)\b/i.test(
        sessionUserText,
      );
    const minThousands = rawMin >= 1000 ? String(Math.round(rawMin / 1000)) : String(rawMin);
    const mentionsMinDigits =
      sessionUserText.includes(String(rawMin)) || sessionUserText.includes(minThousands);
    if (!wasPrevMin && (!hasMinCue || !mentionsMinDigits)) {
      delete reconciled.minPrice;
    }
  }

  if (typeof reconciled.minPrice === 'number' && typeof reconciled.maxPrice === 'number') {
    if (reconciled.minPrice > reconciled.maxPrice) {
      delete reconciled.minPrice;
    } else if (reconciled.minPrice === reconciled.maxPrice) {
      const hasExplicitExactOrRange = /\b(m[ií]nim[oa]|desde|al\s+menos|entre|exact\w*)\b/i.test(
        sessionUserText,
      );
      if (!hasExplicitExactOrRange) {
        delete reconciled.minPrice;
      }
    }
  }

  if (
    typeof reconciled.minFloor === 'number' &&
    reconciled.minFloor > 0 &&
    !hasExplicitFloorIntentInText(sessionUserText)
  ) {
    delete reconciled.minFloor;
  }

  if (Array.isArray(reconciled.zones)) {
    const normalizeZoneText = (value: string): string =>
      value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    const normalizedSession = normalizeZoneText(sessionUserText);
    const prevZones = Array.isArray(prevRecord?.zones)
      ? prevRecord.zones
          .filter((z): z is string => typeof z === 'string' && z.trim().length > 0)
          .map((z) => normalizeZoneText(z))
      : [];
    const groundedZones = reconciled.zones.filter((zone): zone is string => {
      let keep = false;
      if (typeof zone === 'string' && zone.trim()) {
        const normZone = normalizeZoneText(zone);
        keep =
          prevZones.includes(normZone) ||
          normalizedSession.includes(normZone) ||
          normZone
            .split(/\s+/)
            .some((token) => token.length >= 4 && normalizedSession.includes(token));
      }
      return keep;
    });
    if (groundedZones.length > 0) {
      reconciled.zones = groundedZones;
    } else {
      delete reconciled.zones;
    }
  }

  return reconciled;
}

export function computeRequirementsSearchSignature(
  req?: Record<string, unknown> | null,
): string | null {
  let signature: string | null = null;
  if (req) {
    const normalized: Record<string, unknown> = {};
    for (const key of REQUIREMENT_SEARCH_SIGNATURE_KEYS) {
      const val = req[key];
      if (Array.isArray(val) && val.length > 0) {
        normalized[key] = [...val]
          .map((item) => String(item).trim().toLowerCase())
          .filter(Boolean)
          .sort();
      } else if (val !== undefined && val !== null && val !== '') {
        normalized[key] = typeof val === 'string' ? val.trim().toLowerCase() : val;
      }
    }
    signature = Object.keys(normalized).length > 0 ? JSON.stringify(normalized) : null;
  }
  return signature;
}

export function isFreshSearchRequired(
  req?: Record<string, unknown> | null,
  lastExecutedSearchSignature?: string | null,
): boolean {
  const currentSig = computeRequirementsSearchSignature(req);
  return Boolean(currentSig && currentSig !== lastExecutedSearchSignature);
}

export function resolveOnpageSearchChoice(
  userText: string,
): 'new_tab' | 'replace' | 'filter' | null {
  const text = userText.trim();
  let choice: 'new_tab' | 'replace' | 'filter' | null = null;
  if (text) {
    if (
      /\b(nueva\s+pesta[ñn]a|otro\s+tab|nuevo\s+tab|manteniendo|mantener|sin\s+cerrar|en\s+otra)\b/i.test(
        text,
      )
    ) {
      choice = 'new_tab';
    } else if (
      /\b(filtr\w*|aqu[ií]\s+en\s+la\s+p[aá]gina|(?:dentro\s+de|en)\s+esta\s+p[aá]gina|aplicar\s+filtros?)\b/i.test(
        text,
      )
    ) {
      choice = 'filter';
    } else if (
      /\b(no\s+mantener|reemplaz\w*|misma\s+pesta[ñn]a|aqu[ií]\s+mismo|nueva\s+(?:query|b[uú]squeda)|busca\w*\s+de\s+nuevo)\b/i.test(
        text,
      )
    ) {
      choice = 'replace';
    }
  }
  return choice;
}

export function buildSaveRequirementsCallPayload(
  requirements: Record<string, unknown>,
  callIdPrefix: string = 'req',
): z.infer<typeof saveRequirementsCallPayloadSchema> {
  return {
    callId: `${callIdPrefix}_${Date.now()}`,
    name: 'save_requirements',
    tool: 'save_requirements',
    args: requirements,
    arguments: requirements,
    supported: true,
  };
}

export interface EvaluateTurnRequirementsParams {
  incomingRequirements?: Record<string, unknown>;
  prevRequirements?: Record<string, unknown>;
  sessionUserText: string;
  latestUtterance: string;
  language?: string;
  lastExecutedSearchSignature?: string | null;
}

export interface EvaluateTurnRequirementsResult {
  mergedRequirements?: Record<string, unknown>;
  effectiveRequirements?: Record<string, unknown>;
  requirementsUpdated: boolean;
  needsFreshSearch: boolean;
  searchSignature: string | null;
}

export function evaluateTurnRequirements(
  params: EvaluateTurnRequirementsParams,
): EvaluateTurnRequirementsResult {
  const prevRequirements = params.prevRequirements;
  const compactIncoming = params.incomingRequirements
    ? compactRequirementsRecord(params.incomingRequirements, {
        language: params.language,
        latestUtterance: params.latestUtterance,
      })
    : {};
  const reconciledIncoming = reconcileRequirementsCoherence(compactIncoming, {
    prevRecord: prevRequirements,
    sessionUserText: params.sessionUserText,
    latestUtterance: params.latestUtterance,
  });
  const hasNewRequirements = Object.keys(reconciledIncoming).length > 0;
  const shouldReconcilePrev = Boolean(
    prevRequirements &&
      prevRequirements.operation === 'rent' &&
      !hasExplicitRentIntentInText(params.sessionUserText),
  );
  const mergedRequirements =
    hasNewRequirements || shouldReconcilePrev
      ? reconcileRequirementsCoherence(
          { ...(prevRequirements ?? {}), ...reconciledIncoming },
          {
            prevRecord: prevRequirements,
            sessionUserText: params.sessionUserText,
            latestUtterance: params.latestUtterance,
          },
        )
      : prevRequirements;
  const requirementsUpdated = Boolean(
    mergedRequirements &&
      (hasNewRequirements ||
        (shouldReconcilePrev && mergedRequirements.operation !== prevRequirements?.operation)),
  );
  const effectiveRequirements = mergedRequirements ?? prevRequirements;
  const searchSignature = computeRequirementsSearchSignature(effectiveRequirements);
  const needsFreshSearch = Boolean(
    searchSignature && searchSignature !== params.lastExecutedSearchSignature,
  );

  return {
    mergedRequirements,
    effectiveRequirements,
    requirementsUpdated,
    needsFreshSearch,
    searchSignature,
  };
}
