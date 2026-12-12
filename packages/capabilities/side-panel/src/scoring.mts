import {
  SIDE_PANEL_DEFAULT_LANGUAGE,
  SIDE_PANEL_LABELS_BY_LANGUAGE,
  type SidePanelLocaleLabels,
} from './constants.mts';
import { normalizePropertyNoteItems, resolvePortalMetadata } from './helpers.mts';
import type { PropertyNoteItem, SidePanelCriterion, SidePanelPropertyItem } from './types.mts';

export interface RawStoredPropertyRecord {
  id: string;
  title: string;
  url?: string;
  portal?: string;
  portalHomeUrl?: string;
  bookmarkId?: string;
  zone?: string;
  price?: number;
  rawPriceText?: string;
  rooms?: number;
  bathrooms?: number;
  areaM2?: number;
  floor?: string;
  hasElevator?: boolean;
  hasTerrace?: boolean;
  hasGarage?: boolean;
  isExterior?: boolean;
  status?: 'seen' | 'favorite' | 'comparing' | 'visited' | 'discarded';
  rating?: number;
  matchScore?: number;
  matchStars?: number;
  notes?: string;
  noteItems?: PropertyNoteItem[];
  description?: string;
  pros?: string[];
  cons?: string[];
  createdAt?: number;
  updatedAt?: number;
}

export interface RawStoredRequirements {
  operation?: string;
  buildingType?: string;
  propertyTypes?: string[];
  zones?: string[];
  minPrice?: number;
  maxPrice?: number;
  minRooms?: number;
  minBathrooms?: number;
  minAreaM2?: number;
  mustHave?: string[];
  dealBreakers?: string[];
  [key: string]: unknown;
}

export interface PropertyMatchEvaluation {
  matchScore: number;
  matchStars: number;
  effectiveRating: number;
  isManualRating: boolean;
  criteria: SidePanelCriterion[];
}

function normalizeToken(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function resolveSidePanelLabels(language?: string): SidePanelLocaleLabels {
  const base = (language ?? SIDE_PANEL_DEFAULT_LANGUAGE).split('-')[0]?.toLowerCase() ?? 'es';
  return SIDE_PANEL_LABELS_BY_LANGUAGE[base] ?? SIDE_PANEL_LABELS_BY_LANGUAGE.es;
}

export function scoreToStars(score: number): number {
  let stars = 1;
  if (score >= 88) {
    stars = 5;
  } else if (score >= 72) {
    stars = 4;
  } else if (score >= 54) {
    stars = 3;
  } else if (score >= 35) {
    stars = 2;
  }
  return stars;
}

function matchSingleFeature(
  feature: string,
  property: RawStoredPropertyRecord,
  corpus: string,
): boolean {
  const norm = normalizeToken(feature);
  let matched = false;
  if (/\b(terraza|terrace|balcon|atico|jardin|patio)\b/.test(norm)) {
    matched = property.hasTerrace === true || /\b(terraza|terrace|balcon|jardin|patio)\b/.test(corpus);
  } else if (/\b(ascensor|elevator|lift)\b/.test(norm)) {
    matched = property.hasElevator === true || /\b(ascensor|elevator|lift)\b/.test(corpus);
  } else if (/\b(garaje|parking|plaza de garaje|cochera|garage)\b/.test(norm)) {
    matched = property.hasGarage === true || /\b(garaje|parking|cochera|garage)\b/.test(corpus);
  } else if (/\b(exterior|luminos|luz natural|bright)\b/.test(norm)) {
    matched = property.isExterior === true || /\b(exterior|luminos|luz natural|bright)\b/.test(corpus);
  } else if (/\b(habitacion|dormitorio|bedroom|hab)\b/.test(norm)) {
    const numMatch = norm.match(/\d+/);
    const needed = numMatch ? Number(numMatch[0]) : 0;
    matched =
      needed > 0 && typeof property.rooms === 'number'
        ? property.rooms >= needed
        : corpus.includes(norm);
  } else if (/\b(bano|bathroom|aseo)\b/.test(norm)) {
    const numMatch = norm.match(/\d+/);
    const needed = numMatch ? Number(numMatch[0]) : 0;
    matched =
      needed > 0 && typeof property.bathrooms === 'number'
        ? property.bathrooms >= needed
        : corpus.includes(norm);
  } else if (norm.length >= 3) {
    const words = norm.split(' ').filter((w) => w.length >= 3);
    matched = words.length > 0 && words.every((w) => corpus.includes(w));
  }
  return matched;
}

function formatCompactDeltaEur(diff: number): string {
  const abs = Math.abs(diff);
  return abs >= 1000 ? `${Math.round(abs / 1000)}k €` : `${Math.round(abs)} €`;
}

export function evaluatePropertyRequirementsMatch(
  property: RawStoredPropertyRecord,
  requirements?: RawStoredRequirements | null,
  language?: string,
): PropertyMatchEvaluation {
  const labels = resolveSidePanelLabels(language);
  const criteria: SidePanelCriterion[] = [];
  let earnedWeight = 0;
  let totalWeight = 0;

  const corpus = normalizeToken(
    [
      property.title,
      property.zone,
      property.notes,
      property.description,
      ...(property.pros ?? []),
    ]
      .filter(Boolean)
      .join(' '),
  );
  const negativeCorpus = normalizeToken(
    [property.title, property.notes, property.description, ...(property.cons ?? [])]
      .filter(Boolean)
      .join(' '),
  );

  const req = requirements ?? null;

  // 1. Price ceiling / floor (weight 30)
  if (req && typeof property.price === 'number' && property.price > 0) {
    const maxPrice = typeof req.maxPrice === 'number' && req.maxPrice > 0 ? req.maxPrice : null;
    const minPrice = typeof req.minPrice === 'number' && req.minPrice > 0 ? req.minPrice : null;
    if (maxPrice !== null || minPrice !== null) {
      totalWeight += 30;
      if (maxPrice !== null && property.price > maxPrice) {
        const ratio = property.price / maxPrice;
        const overText = `+${formatCompactDeltaEur(property.price - maxPrice)}`;
        if (ratio <= 1.1) {
          earnedWeight += 30 * 0.6;
          criteria.push({ key: 'price', label: labels.priceLabel, status: 'partial', detail: overText });
        } else if (ratio <= 1.25) {
          earnedWeight += 30 * 0.25;
          criteria.push({ key: 'price', label: labels.priceLabel, status: 'partial', detail: overText });
        } else {
          criteria.push({ key: 'price', label: labels.priceLabel, status: 'miss', detail: overText });
        }
      } else if (minPrice !== null && property.price < minPrice) {
        earnedWeight += 30 * 0.7;
        criteria.push({ key: 'price', label: labels.priceLabel, status: 'partial' });
      } else {
        earnedWeight += 30;
        criteria.push({ key: 'price', label: labels.priceLabel, status: 'match' });
      }
    }
  }

  // 2. Zones (weight 25)
  const reqZones = Array.isArray(req?.zones) ? req.zones.filter((z) => typeof z === 'string' && z.trim()) : [];
  if (reqZones.length > 0 && (property.zone || property.title)) {
    totalWeight += 25;
    const propZoneNorm = normalizeToken([property.zone, property.title].filter(Boolean).join(' '));
    const exactZoneMatch = reqZones.some((z) => {
      const zn = normalizeToken(z);
      return zn.length >= 2 && propZoneNorm.includes(zn);
    });
    const broadZoneMatch =
      !exactZoneMatch &&
      reqZones.some((z) => {
        const zn = normalizeToken(z);
        return zn.includes('alrededor') || zn.includes('provincia') || zn.includes('gran ') || zn.includes('area');
      });

    if (exactZoneMatch) {
      earnedWeight += 25;
      criteria.push({
        key: 'zone',
        label: labels.zoneLabel,
        status: 'match',
        ...(property.zone ? { detail: property.zone } : {}),
      });
    } else if (broadZoneMatch) {
      earnedWeight += 25 * 0.75;
      criteria.push({
        key: 'zone',
        label: labels.zoneLabel,
        status: 'partial',
        ...(property.zone ? { detail: property.zone } : {}),
      });
    } else {
      criteria.push({
        key: 'zone',
        label: labels.zoneLabel,
        status: 'miss',
        ...(property.zone ? { detail: property.zone } : {}),
      });
    }
  }

  // 3. Bedrooms (weight 15)
  if (req && typeof req.minRooms === 'number' && req.minRooms > 0 && typeof property.rooms === 'number') {
    totalWeight += 15;
    if (property.rooms >= req.minRooms) {
      earnedWeight += 15;
      criteria.push({
        key: 'rooms',
        label: labels.roomsLabel,
        status: 'match',
        detail: `${property.rooms}`,
      });
    } else if (property.rooms === req.minRooms - 1) {
      earnedWeight += 15 * 0.4;
      criteria.push({
        key: 'rooms',
        label: labels.roomsLabel,
        status: 'partial',
        detail: `${property.rooms}/${req.minRooms}`,
      });
    } else {
      criteria.push({
        key: 'rooms',
        label: labels.roomsLabel,
        status: 'miss',
        detail: `${property.rooms}/${req.minRooms}`,
      });
    }
  }

  // 4. Bathrooms (weight 10)
  if (
    req &&
    typeof req.minBathrooms === 'number' &&
    req.minBathrooms > 0 &&
    typeof property.bathrooms === 'number'
  ) {
    totalWeight += 10;
    if (property.bathrooms >= req.minBathrooms) {
      earnedWeight += 10;
      criteria.push({
        key: 'bathrooms',
        label: labels.bathroomsLabel,
        status: 'match',
        detail: `${property.bathrooms}`,
      });
    } else {
      earnedWeight += 10 * 0.3;
      criteria.push({
        key: 'bathrooms',
        label: labels.bathroomsLabel,
        status: 'miss',
        detail: `${property.bathrooms}/${req.minBathrooms}`,
      });
    }
  }

  // 5. Area m2 (weight 10)
  if (req && typeof req.minAreaM2 === 'number' && req.minAreaM2 > 0 && typeof property.areaM2 === 'number') {
    totalWeight += 10;
    if (property.areaM2 >= req.minAreaM2) {
      earnedWeight += 10;
      criteria.push({
        key: 'area',
        label: labels.areaLabel,
        status: 'match',
        detail: `${property.areaM2} m²`,
      });
    } else if (property.areaM2 >= req.minAreaM2 * 0.9) {
      earnedWeight += 10 * 0.65;
      criteria.push({
        key: 'area',
        label: labels.areaLabel,
        status: 'partial',
        detail: `${property.areaM2} m²`,
      });
    } else {
      earnedWeight += 10 * 0.2;
      criteria.push({
        key: 'area',
        label: labels.areaLabel,
        status: 'miss',
        detail: `${property.areaM2} m²`,
      });
    }
  }

  // 6. Must-haves (weight 15)
  const mustHaveList = Array.isArray(req?.mustHave)
    ? req.mustHave.filter((item) => typeof item === 'string' && item.trim().length > 0)
    : [];
  if (mustHaveList.length > 0) {
    totalWeight += 15;
    let matchedCount = 0;
    for (const feature of mustHaveList) {
      if (matchSingleFeature(feature, property, corpus)) {
        matchedCount += 1;
      }
    }
    const ratio = matchedCount / mustHaveList.length;
    earnedWeight += 15 * ratio;
    criteria.push({
      key: 'mustHave',
      label: labels.mustHaveLabel,
      status: ratio >= 0.85 ? 'match' : ratio >= 0.4 ? 'partial' : 'miss',
      detail: `${matchedCount}/${mustHaveList.length}`,
    });
  }

  // 7. Deal-breakers penalty (-25 per hit)
  const dealBreakers = Array.isArray(req?.dealBreakers)
    ? req.dealBreakers.filter((item) => typeof item === 'string' && item.trim().length > 0)
    : [];
  let penalty = 0;
  for (const breaker of dealBreakers) {
    const norm = normalizeToken(breaker);
    if (norm.length >= 3 && negativeCorpus.includes(norm)) {
      penalty += 25;
      criteria.push({
        key: 'dealBreakers',
        label: labels.dealBreakersLabel,
        status: 'miss',
        detail: breaker.slice(0, 24),
      });
    }
  }

  const rawScore = totalWeight > 0 ? Math.round((earnedWeight / totalWeight) * 100) : 75;
  const matchScore = Math.max(0, Math.min(100, rawScore - penalty));
  const matchStars = scoreToStars(matchScore);
  const validManualRating =
    typeof property.rating === 'number' &&
    Number.isInteger(property.rating) &&
    property.rating >= 1 &&
    property.rating <= 5
      ? property.rating
      : undefined;

  return {
    matchScore,
    matchStars,
    effectiveRating: validManualRating ?? matchStars,
    isManualRating: validManualRating !== undefined,
    criteria: criteria.slice(0, 6),
  };
}

export function normalizeStoredProperties(raw: unknown): RawStoredPropertyRecord[] {
  let candidates: Array<Record<string, unknown>> = [];
  if (Array.isArray(raw)) {
    candidates = raw.filter(
      (entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === 'object'),
    );
  } else if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    candidates = Array.isArray(obj.items)
      ? obj.items.filter(
          (entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === 'object'),
        )
      : Object.entries(obj)
          .filter(([, entry]) => Boolean(entry && typeof entry === 'object'))
          .map(([key, entry]) => ({ id: key, ...(entry as Record<string, unknown>) }));
  }

  const normalized: RawStoredPropertyRecord[] = [];
  for (const item of candidates) {
    const rawId = typeof item.id === 'string' ? item.id.trim() : '';
    const rawTitle =
      typeof item.title === 'string' && item.title.trim().length > 0
        ? item.title.trim()
        : typeof item.name === 'string' && item.name.trim().length > 0
          ? item.name.trim()
          : typeof item.zone === 'string' && item.zone.trim().length > 0
            ? item.zone.trim()
            : typeof item.url === 'string' && item.url.trim().length > 0
              ? item.url.trim()
              : rawId;
    if (rawId && rawTitle) {
      normalized.push({
        ...(item as Omit<RawStoredPropertyRecord, 'id' | 'title'>),
        id: rawId,
        title: rawTitle,
      });
    }
  }
  return normalized;
}

export function buildSidePanelPropertyItems(
  rawProperties: RawStoredPropertyRecord[],
  requirements?: RawStoredRequirements | null,
  language?: string,
  detailsById?: Record<
    string,
    {
      notes?: string;
      noteItems?: PropertyNoteItem[];
      portalHomeUrl?: string;
      bookmarkId?: string;
      description?: string;
      pros?: string[];
      cons?: string[];
    }
  >,
  includeAllStatuses: boolean = false,
): SidePanelPropertyItem[] {
  const now = Date.now();
  const visibleProperties = rawProperties.filter(
    (prop) =>
      prop &&
      prop.id &&
      prop.title &&
      (includeAllStatuses || (prop.status !== 'seen' && prop.status !== 'discarded')),
  );
  const items: SidePanelPropertyItem[] = visibleProperties.map((prop) => {
    const detail = detailsById?.[prop.id];
    const rawNotes = prop.notes ?? detail?.notes;
    const rawNoteItems = prop.noteItems ?? detail?.noteItems;
    const noteItems = normalizePropertyNoteItems(rawNotes, rawNoteItems);
    const latestNoteText =
      typeof rawNotes === 'string' && rawNotes.trim().length > 0
        ? rawNotes.trim()
        : noteItems.length > 0
          ? noteItems[noteItems.length - 1].text
          : undefined;
    const portalMeta = resolvePortalMetadata(prop.url, prop.portal);
    const resolvedPortal = portalMeta.portalLabel ?? prop.portal;
    const resolvedPortalHomeUrl = prop.portalHomeUrl ?? detail?.portalHomeUrl ?? portalMeta.portalHomeUrl;
    const resolvedBookmarkId = prop.bookmarkId ?? detail?.bookmarkId;
    const enriched: RawStoredPropertyRecord = {
      ...prop,
      ...(resolvedPortal ? { portal: resolvedPortal } : {}),
      ...(resolvedPortalHomeUrl ? { portalHomeUrl: resolvedPortalHomeUrl } : {}),
      ...(resolvedBookmarkId ? { bookmarkId: resolvedBookmarkId } : {}),
      ...(latestNoteText ? { notes: latestNoteText } : {}),
      noteItems,
      description: prop.description ?? detail?.description,
      pros: prop.pros ?? detail?.pros,
      cons: prop.cons ?? detail?.cons,
    };
    const evaluation = evaluatePropertyRequirementsMatch(enriched, requirements, language);
    return {
      id: enriched.id,
      title: enriched.title,
      ...(enriched.url ? { url: enriched.url } : {}),
      ...(enriched.portal ? { portal: enriched.portal } : {}),
      ...(enriched.portalHomeUrl ? { portalHomeUrl: enriched.portalHomeUrl } : {}),
      ...(enriched.bookmarkId ? { bookmarkId: enriched.bookmarkId } : {}),
      ...(enriched.zone ? { zone: enriched.zone } : {}),
      ...(typeof enriched.price === 'number' ? { price: enriched.price } : {}),
      ...(enriched.rawPriceText ? { rawPriceText: enriched.rawPriceText } : {}),
      ...(typeof enriched.rooms === 'number' ? { rooms: enriched.rooms } : {}),
      ...(typeof enriched.bathrooms === 'number' ? { bathrooms: enriched.bathrooms } : {}),
      ...(typeof enriched.areaM2 === 'number' ? { areaM2: enriched.areaM2 } : {}),
      ...(enriched.floor ? { floor: enriched.floor } : {}),
      ...(typeof enriched.hasElevator === 'boolean' ? { hasElevator: enriched.hasElevator } : {}),
      ...(typeof enriched.hasTerrace === 'boolean' ? { hasTerrace: enriched.hasTerrace } : {}),
      ...(typeof enriched.hasGarage === 'boolean' ? { hasGarage: enriched.hasGarage } : {}),
      ...(typeof enriched.isExterior === 'boolean' ? { isExterior: enriched.isExterior } : {}),
      status: enriched.status ?? 'favorite',
      ...(enriched.notes ? { notes: enriched.notes } : {}),
      noteItems,
      pros: enriched.pros ?? [],
      cons: enriched.cons ?? [],
      ...(evaluation.isManualRating && typeof enriched.rating === 'number'
        ? { userRating: enriched.rating }
        : {}),
      matchScore: evaluation.matchScore,
      matchStars: evaluation.matchStars,
      effectiveRating: evaluation.effectiveRating,
      isManualRating: evaluation.isManualRating,
      criteria: evaluation.criteria,
      createdAt: enriched.createdAt ?? now,
      updatedAt: enriched.updatedAt ?? now,
    };
  });

  items.sort(
    (a, b) =>
      b.effectiveRating - a.effectiveRating ||
      b.matchScore - a.matchScore ||
      b.updatedAt - a.updatedAt,
  );

  return items;
}
