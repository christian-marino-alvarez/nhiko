import {
  Shard as ExtensioShard,
  property,
  onChanged,
  AreaName,
  type Change,
} from '@extensio/core';
import { Capability, type Disposition, type Signal } from '@extensio/uca/core';
import {
  __ID__,
  AIM,
  DEFAULT_NAMESPACE,
  DEFAULT_STATUS,
  EXTRA_FILTER_KEYWORDS,
  INTERACTIVE_ELEMENT_SELECTOR,
  LISTING_CARD_SELECTORS,
  LISTING_LINK_SELECTORS,
  MAX_TOP_CONTROLS,
  MAX_TOP_LISTINGS,
  MUTATION_DEBOUNCE_MS,
  SORT_KEYWORDS,
} from './constants.mts';
import {
  actionExecutedPayloadSchema,
  bodySchema,
  errorPayloadSchema,
  executePayloadSchema,
  mountPayloadSchema,
  pageSnapshotSchema,
} from './schema.mts';
import {
  DataType,
  SignalType,
  type ActionExecutedPayload,
  type Body,
  type ExecutePayload,
  type ExtraFeature,
  type FilterCriteria,
  type ListingSummary,
  type MountPayload,
  type PageSnapshot,
  type PropertyDetailSnapshot,
  type SortCriteria,
} from './types.mts';

interface IndexedListing {
  index: number;
  element: HTMLElement;
  linkElement: HTMLAnchorElement;
  title: string;
  price?: string;
  rooms?: string;
  sqm?: string;
  url: string;
}

interface IndexedControl {
  id: string;
  element: HTMLElement;
  kind: 'button' | 'link' | 'input' | 'select' | 'checkbox';
  rawLabel: string;
  normalizedLabel: string;
}

function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isElementVisible(el: HTMLElement): boolean {
  const style = window.getComputedStyle(el);
  if (
    style.display === 'none' ||
    style.visibility === 'hidden' ||
    Number(style.opacity) === 0
  ) {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width > 4 && rect.height > 4;
}

function setNativeInputValue(
  element: HTMLInputElement | HTMLSelectElement,
  value: string,
): void {
  const proto =
    element instanceof HTMLSelectElement
      ? HTMLSelectElement.prototype
      : HTMLInputElement.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
  if (descriptor?.set) {
    descriptor.set.call(element, value);
  } else {
    element.value = value;
  }
  element.dispatchEvent(new Event('input', { bubbles: true }));
  element.dispatchEvent(new Event('change', { bubbles: true }));
}

class ShardRunner extends ExtensioShard {
  @property({ storage: AreaName.Session })
  accessor status: string = DEFAULT_STATUS;

  @property({ storage: AreaName.Session })
  accessor shardCommand: Record<string, unknown> | null = null;

  @property({ storage: AreaName.Session })
  accessor pageSnapshot: Record<string, unknown> | null = null;

  public onStatusChanged?: (status: string) => void;
  public onActionExecuted?: (result: ActionExecutedPayload) => void;
  public onSnapshotUpdated?: (snapshot: PageSnapshot) => void;

  private hostElement?: HTMLElement;
  private observer?: MutationObserver;
  private debounceTimer?: ReturnType<typeof setTimeout>;
  private lastSnapshotHash = '';
  private lastExecutedTimestamp = 0;
  private indexedListings: IndexedListing[] = [];
  private indexedControls: IndexedControl[] = [];

  public constructor(namespace: string) {
    super(namespace);
  }

  public override getTagName(): string {
    const cleanId = this.id.replace(/[^a-z0-9-]/gi, '-').toLowerCase();
    return `nhiko-shard-${cleanId}`;
  }

  protected override async _mount(container: HTMLElement): Promise<void> {
    if (this.hostElement) {
      return;
    }
    const host = document.createElement(this.getTagName());
    host.attachShadow({ mode: 'open' });
    container.appendChild(host);
    this.hostElement = host;

    this.refreshDomIndex();
    this.startMutationObserver();
  }

  protected override _unmount(): void {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = undefined;
    }
    this.observer?.disconnect();
    this.observer = undefined;
    this.hostElement?.remove();
    this.hostElement = undefined;
  }

  @onChanged({ property: 'status', storage: AreaName.Session })
  public handleStatusChanged(change: Change): void {
    const statusText = String(change.newValue?.value ?? DEFAULT_STATUS);
    this.onStatusChanged?.(statusText);
  }

  @onChanged({ property: 'shardCommand', storage: AreaName.Session })
  public handleShardCommandChanged(change: Change): void {
    const rawCmd = change.newValue?.value;
    const parsed = executePayloadSchema.safeParse(rawCmd);
    if (!parsed.success) {
      return;
    }
    const cmd = parsed.data;
    if (cmd.requestedAt && cmd.requestedAt <= this.lastExecutedTimestamp) {
      return;
    }
    if (cmd.requestedAt) {
      this.lastExecutedTimestamp = cmd.requestedAt;
    }
    console.info('[Nhiko:Shard] Ejecutando comando DOM en la página activa:', cmd);
    const result = this.executeDomCommand(cmd);
    this.onActionExecuted?.(result);
  }

  private startMutationObserver(): void {
    if (typeof MutationObserver === 'undefined' || !document.body) {
      return;
    }
    this.observer = new MutationObserver(() => {
      if (this.debounceTimer) {
        clearTimeout(this.debounceTimer);
      }
      this.debounceTimer = setTimeout(() => {
        this.refreshDomIndex();
      }, MUTATION_DEBOUNCE_MS);
    });
    this.observer.observe(document.body, {
      childList: true,
      subtree: true,
    });
  }

  public refreshDomIndex(): PageSnapshot {
    this.indexListings();
    this.indexInteractiveControls();

    const portal = this.detectPortal();
    const propertyDetail =
      this.indexedListings.length <= 1 ? this.extractPropertyDetail() : undefined;
    const pageType: PageSnapshot['pageType'] =
      this.indexedListings.length > 1
        ? 'listing_search'
        : propertyDetail
          ? 'property_detail'
          : 'other';

    const topListings: ListingSummary[] = this.indexedListings
      .slice(0, MAX_TOP_LISTINGS)
      .map((item) => ({
        index: item.index,
        title: item.title,
        price: item.price,
        rooms: item.rooms,
        sqm: item.sqm,
        url: item.url,
      }));

    const topControls = this.indexedControls
      .slice(0, MAX_TOP_CONTROLS)
      .map((ctrl) => `[${ctrl.id}:${ctrl.kind} "${ctrl.rawLabel}"]`);

    const snapshot: PageSnapshot = {
      url: window.location.href,
      portal,
      pageType,
      listingsCount: this.indexedListings.length,
      topListings,
      ...(propertyDetail && { propertyDetail }),
      topControls,
      updatedAt: Date.now(),
    };

    const hashCandidate = JSON.stringify({
      url: snapshot.url,
      pageType: snapshot.pageType,
      listingsCount: snapshot.listingsCount,
      topListings: snapshot.topListings,
      propertyDetail: snapshot.propertyDetail,
      topControls: snapshot.topControls,
    });

    if (hashCandidate !== this.lastSnapshotHash) {
      this.lastSnapshotHash = hashCandidate;
      this.pageSnapshot = snapshot as unknown as Record<string, unknown>;
      this.onSnapshotUpdated?.(snapshot);
    }

    return snapshot;
  }

  private detectPortal(): string {
    const host = window.location.hostname.toLowerCase();
    if (host.includes('idealista')) return 'idealista';
    if (host.includes('fotocasa')) return 'fotocasa';
    if (host.includes('pisos.com')) return 'pisos.com';
    if (host.includes('habitaclia')) return 'habitaclia';
    if (host.includes('yaencontre')) return 'yaencontre';
    return host || 'unknown';
  }

  private indexListings(): void {
    const candidates = Array.from(
      document.querySelectorAll<HTMLElement>(LISTING_CARD_SELECTORS),
    );
    const results: IndexedListing[] = [];
    const seenUrls = new Set<string>();

    for (const card of candidates) {
      if (!isElementVisible(card)) {
        continue;
      }
      const text = card.innerText || '';
      if (!/(\d[\d.,]*\s*€|€\/mes)/i.test(text)) {
        continue;
      }
      const link = card.querySelector<HTMLAnchorElement>(LISTING_LINK_SELECTORS);
      if (!link || !link.href || seenUrls.has(link.href)) {
        continue;
      }
      seenUrls.add(link.href);

      const priceMatch = text.match(/(\d{1,3}(?:[.,]\d{3})*(?:\s*€(?:\/mes)?))/i);
      const roomsMatch = text.match(/(\d+)\s*(?:hab(?:itaciones|\.)?|dorm(?:itorios|\.)?)/i);
      const sqmMatch = text.match(/(\d+)\s*m[²2]/i);
      const rawTitle = (link.innerText || link.getAttribute('title') || '')
        .replace(/\s+/g, ' ')
        .trim();

      if (!rawTitle) {
        continue;
      }

      results.push({
        index: results.length + 1,
        element: card,
        linkElement: link,
        title: rawTitle.slice(0, 90),
        price: priceMatch?.[1]?.trim(),
        rooms: roomsMatch ? `${roomsMatch[1]} hab` : undefined,
        sqm: sqmMatch ? `${sqmMatch[1]} m²` : undefined,
        url: link.href,
      });
    }

    this.indexedListings = results;
  }

  private indexInteractiveControls(): void {
    const nodes = Array.from(
      document.querySelectorAll<HTMLElement>(INTERACTIVE_ELEMENT_SELECTOR),
    );
    const controls: IndexedControl[] = [];
    const seenLabels = new Set<string>();

    for (const el of nodes) {
      if (this.hostElement?.contains(el) || !isElementVisible(el)) {
        continue;
      }
      const rawLabel = (
        el.innerText ||
        el.getAttribute('aria-label') ||
        el.getAttribute('placeholder') ||
        el.getAttribute('title') ||
        (el as HTMLInputElement).value ||
        ''
      )
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 50);

      if (!rawLabel || rawLabel.length < 2) {
        continue;
      }

      const normalizedLabel = normalizeText(rawLabel);
      if (!normalizedLabel || seenLabels.has(normalizedLabel)) {
        continue;
      }
      seenLabels.add(normalizedLabel);

      const tag = el.tagName.toLowerCase();
      const inputType = (el as HTMLInputElement).type?.toLowerCase();
      const kind: IndexedControl['kind'] =
        tag === 'select'
          ? 'select'
          : tag === 'input' && (inputType === 'checkbox' || inputType === 'radio')
            ? 'checkbox'
            : tag === 'input'
              ? 'input'
              : tag === 'a'
                ? 'link'
                : 'button';

      controls.push({
        id: `c${controls.length + 1}`,
        element: el,
        kind,
        rawLabel,
        normalizedLabel,
      });
    }

    this.indexedControls = controls;
  }

  private extractPropertyDetail(): PropertyDetailSnapshot | undefined {
    const h1 = document.querySelector<HTMLElement>('h1');
    if (!h1) {
      return undefined;
    }
    const bodyText = document.body?.innerText || '';
    const priceMatch = bodyText.match(/(\d{1,3}(?:[.,]\d{3})+\s*€(?:\/mes)?)/i);
    const sqmMatch = bodyText.match(/(\d+)\s*m[²2]/i);
    const roomsMatch = bodyText.match(/(\d+)\s*(?:habitaciones|hab\.|dormitorios)/i);
    const floorMatch = bodyText.match(
      /(planta\s+\d+[ªº]?|bajo|\d+[ªº]?\s+planta|ático)\s*(?:exterior|interior)?/i,
    );

    if (!priceMatch && !sqmMatch) {
      return undefined;
    }

    return {
      title: h1.innerText.replace(/\s+/g, ' ').trim().slice(0, 110),
      price: priceMatch?.[1]?.trim(),
      sqm: sqmMatch ? `${sqmMatch[1]} m²` : undefined,
      rooms: roomsMatch ? `${roomsMatch[1]} hab` : undefined,
      floor: floorMatch?.[0]?.trim(),
      summary: bodyText.replace(/\s+/g, ' ').trim().slice(0, 260),
    };
  }

  public executeDomCommand(cmd: ExecutePayload): ActionExecutedPayload {
    this.refreshDomIndex();

    switch (cmd.operation) {
      case 'open_listing':
        return this.executeOpenListing(cmd);
      case 'click_element':
        return this.executeClickElement(cmd);
      case 'sort_listings':
        return this.executeSortListings(cmd.sortBy);
      case 'apply_filters':
        return this.executeApplyFilters(cmd.filters);
      case 'scroll':
        return this.executeScroll(cmd.scrollDirection ?? 'down');
    }
  }

  private highlightAndActivate(el: HTMLElement): void {
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const prevOutline = el.style.outline;
    const prevTransition = el.style.transition;
    el.style.transition = 'outline 0.2s ease';
    el.style.outline = '3px solid #38bdf8';
    setTimeout(() => {
      el.style.outline = prevOutline;
      el.style.transition = prevTransition;
    }, 1400);
  }

  private triggerClick(el: HTMLElement): void {
    this.highlightAndActivate(el);
    el.dispatchEvent(
      new MouseEvent('mousedown', { bubbles: true, cancelable: true }),
    );
    el.dispatchEvent(
      new MouseEvent('mouseup', { bubbles: true, cancelable: true }),
    );
    el.click();
  }

  private executeOpenListing(cmd: ExecutePayload): ActionExecutedPayload {
    const targetIdx = cmd.listingIndex ?? 1;
    let targetListing = this.indexedListings.find(
      (item) => item.index === targetIdx,
    );

    if (!targetListing && cmd.targetLabel) {
      const needle = normalizeText(cmd.targetLabel);
      targetListing = this.indexedListings.find((item) =>
        normalizeText(`${item.title} ${item.price ?? ''}`).includes(needle),
      );
    }

    if (!targetListing) {
      return {
        operation: 'open_listing',
        success: false,
        detail: `No se encontró el anuncio número ${targetIdx} en la página actual`,
      };
    }

    this.highlightAndActivate(targetListing.element);
    targetListing.linkElement.click();
    if (targetListing.url) {
      window.location.assign(targetListing.url);
    }

    return {
      operation: 'open_listing',
      success: true,
      detail: `Abierto anuncio #${targetListing.index}: ${targetListing.title}`,
      targetUrl: targetListing.url,
    };
  }

  private executeClickElement(cmd: ExecutePayload): ActionExecutedPayload {
    const rawTarget = cmd.targetLabel?.trim() ?? '';
    if (!rawTarget) {
      return {
        operation: 'click_element',
        success: false,
        detail: 'No se especificó la etiqueta del elemento donde hacer clic',
      };
    }

    const needle = normalizeText(rawTarget);
    const bestControl = this.findBestControlByKeywords([needle]);
    if (!bestControl) {
      return {
        operation: 'click_element',
        success: false,
        detail: `No se encontró ningún botón o enlace visible que coincida con "${rawTarget}"`,
      };
    }

    this.triggerClick(bestControl.element);
    return {
      operation: 'click_element',
      success: true,
      detail: `Clic realizado sobre "${bestControl.rawLabel}"`,
    };
  }

  private executeSortListings(
    sortBy: SortCriteria = 'price_asc',
  ): ActionExecutedPayload {
    const keywords = SORT_KEYWORDS[sortBy] ?? SORT_KEYWORDS.price_asc;

    // 1. Check <select> elements on the page
    const selects = Array.from(document.querySelectorAll<HTMLSelectElement>('select'));
    for (const selectEl of selects) {
      for (const option of Array.from(selectEl.options)) {
        const optionNorm = normalizeText(option.text);
        if (keywords.some((kw) => optionNorm.includes(kw))) {
          setNativeInputValue(selectEl, option.value);
          return {
            operation: 'sort_listings',
            success: true,
            detail: `Listado ordenado mediante selector por "${option.text.trim()}"`,
          };
        }
      }
    }

    // 2. Check clickable sort tabs/buttons in DOM
    const control = this.findBestControlByKeywords(keywords);
    if (control) {
      this.triggerClick(control.element);
      return {
        operation: 'sort_listings',
        success: true,
        detail: `Listado ordenado haciendo clic en "${control.rawLabel}"`,
      };
    }

    // 3. Portal URL fallback (Idealista, Fotocasa, Pisos.com)
    const fallbackUrl = this.buildPortalSortUrl(sortBy);
    if (fallbackUrl && fallbackUrl !== window.location.href) {
      window.location.assign(fallbackUrl);
      return {
        operation: 'sort_listings',
        success: true,
        detail: `Ordenación "${sortBy}" aplicada mediante URL del portal`,
        targetUrl: fallbackUrl,
      };
    }

    return {
      operation: 'sort_listings',
      success: false,
      detail: `No se encontró el control de ordenación para "${sortBy}"`,
    };
  }

  private executeApplyFilters(filters?: FilterCriteria): ActionExecutedPayload {
    if (!filters) {
      return {
        operation: 'apply_filters',
        success: false,
        detail: 'No se recibieron criterios de filtrado',
      };
    }

    const appliedActions: string[] = [];

    // 1. Rooms filter via buttons/checkboxes (e.g. "3 hab", "3+", "3 habitaciones")
    if (filters.minRooms) {
      const roomPatterns = [
        `${filters.minRooms} hab`,
        `${filters.minRooms} dorm`,
        `${filters.minRooms}+`,
        `${filters.minRooms} o mas`,
        String(filters.minRooms),
      ];
      const roomCtrl = this.findBestControlByKeywords(roomPatterns);
      if (roomCtrl) {
        this.triggerClick(roomCtrl.element);
        appliedActions.push(`mínimo ${filters.minRooms} hab`);
      }
    }

    // 2. Max price via <select> or <input>
    if (filters.maxPrice) {
      const priceApplied = this.applyNumericFilterInDom(
        ['precio max', 'maximo', 'hasta', 'max price', 'precio'],
        filters.maxPrice,
      );
      if (priceApplied) {
        appliedActions.push(`precio máx ${filters.maxPrice}€`);
      }
    }

    // 3. Min sqm via <select> or <input>
    if (filters.minSqm) {
      const sqmApplied = this.applyNumericFilterInDom(
        ['metros', 'superficie', 'm2', 'tamaño', 'minimo m'],
        filters.minSqm,
      );
      if (sqmApplied) {
        appliedActions.push(`mínimo ${filters.minSqm} m²`);
      }
    }

    // 4. Extras (terraza, ascensor, garaje, piscina, exterior, aire acondicionado)
    if (filters.extras?.length) {
      for (const extra of filters.extras) {
        const keywords = EXTRA_FILTER_KEYWORDS[extra as ExtraFeature] ?? [extra];
        const ctrl = this.findBestControlByKeywords(keywords);
        if (ctrl) {
          this.triggerClick(ctrl.element);
          appliedActions.push(ctrl.rawLabel);
        }
      }
    }

    // Click "Aplicar" / "Ver resultados" button if a filter modal/bar has one visible
    if (appliedActions.length > 0) {
      const applyBtn = this.findBestControlByKeywords([
        'aplicar',
        'ver resultados',
        'ver inmuebles',
        'ver anuncios',
        'filtrar',
      ]);
      if (applyBtn && applyBtn.kind === 'button') {
        this.triggerClick(applyBtn.element);
      }
      return {
        operation: 'apply_filters',
        success: true,
        detail: `Filtros aplicados en el DOM: ${appliedActions.join(', ')}`,
      };
    }

    // 5. Fallback: Portal URL filter construction when filter controls are inside closed modals
    const filterUrl = this.buildPortalFilterUrl(filters);
    if (filterUrl && filterUrl !== window.location.href) {
      window.location.assign(filterUrl);
      return {
        operation: 'apply_filters',
        success: true,
        detail: 'Filtros aplicados directamente sobre la URL del portal inmobiliario',
        targetUrl: filterUrl,
      };
    }

    return {
      operation: 'apply_filters',
      success: false,
      detail: 'No se encontraron controles de filtro interactivos en la vista actual',
    };
  }

  private applyNumericFilterInDom(
    labelKeywords: readonly string[],
    targetValue: number,
  ): boolean {
    const selects = Array.from(document.querySelectorAll<HTMLSelectElement>('select'));
    for (const selectEl of selects) {
      const meta = normalizeText(
        `${selectEl.name} ${selectEl.id} ${selectEl.getAttribute('aria-label') ?? ''}`,
      );
      if (!labelKeywords.some((kw) => meta.includes(kw))) {
        continue;
      }
      let bestOption: HTMLOptionElement | undefined;
      let smallestDiff = Number.POSITIVE_INFINITY;
      for (const opt of Array.from(selectEl.options)) {
        const numeric = Number(opt.value.replace(/[^\d]/g, '') || opt.text.replace(/[^\d]/g, ''));
        if (!Number.isNaN(numeric) && numeric > 0) {
          const diff = Math.abs(numeric - targetValue);
          if (diff < smallestDiff) {
            smallestDiff = diff;
            bestOption = opt;
          }
        }
      }
      if (bestOption) {
        setNativeInputValue(selectEl, bestOption.value);
        return true;
      }
    }

    const inputs = Array.from(
      document.querySelectorAll<HTMLInputElement>(
        'input[type="number"], input[type="text"], input[type="tel"]',
      ),
    );
    for (const inputEl of inputs) {
      if (!isElementVisible(inputEl)) {
        continue;
      }
      const meta = normalizeText(
        `${inputEl.name} ${inputEl.id} ${inputEl.placeholder} ${inputEl.getAttribute('aria-label') ?? ''}`,
      );
      if (labelKeywords.some((kw) => meta.includes(kw))) {
        this.highlightAndActivate(inputEl);
        setNativeInputValue(inputEl, String(targetValue));
        return true;
      }
    }
    return false;
  }

  private executeScroll(
    direction: 'down' | 'up' | 'top' | 'bottom',
  ): ActionExecutedPayload {
    const step = Math.round(window.innerHeight * 0.75);
    if (direction === 'top') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (direction === 'bottom') {
      window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
    } else if (direction === 'up') {
      window.scrollBy({ top: -step, behavior: 'smooth' });
    } else {
      window.scrollBy({ top: step, behavior: 'smooth' });
    }
    return {
      operation: 'scroll',
      success: true,
      detail: `Desplazamiento ejecutado hacia "${direction}"`,
    };
  }

  private findBestControlByKeywords(
    keywords: readonly string[],
  ): IndexedControl | undefined {
    let bestControl: IndexedControl | undefined;
    let bestScore = 0;

    for (const ctrl of this.indexedControls) {
      for (const rawKw of keywords) {
        const kw = normalizeText(rawKw);
        if (!kw) continue;

        let score = 0;
        if (ctrl.normalizedLabel === kw) {
          score = 100;
        } else if (ctrl.normalizedLabel.startsWith(kw)) {
          score = 80;
        } else if (ctrl.normalizedLabel.includes(kw)) {
          score = 65;
        } else {
          const kwTokens = kw.split(' ').filter((t) => t.length > 2);
          if (
            kwTokens.length > 0 &&
            kwTokens.every((token) => ctrl.normalizedLabel.includes(token))
          ) {
            score = 55;
          }
        }

        if (score > 0 && ctrl.kind === 'button') {
          score += 5;
        }

        if (score > bestScore) {
          bestScore = score;
          bestControl = ctrl;
        }
      }
    }

    return bestControl;
  }

  private buildPortalSortUrl(sortBy: SortCriteria): string | undefined {
    const current = new URL(window.location.href);
    const portal = this.detectPortal();

    if (portal === 'idealista') {
      const map: Record<SortCriteria, string> = {
        price_asc: 'precios-asc',
        price_desc: 'precios-desc',
        recent: 'fecha-publicacion-desc',
        size_desc: 'area-desc',
      };
      current.searchParams.set('ordenado-por', map[sortBy]);
      return current.toString();
    }

    if (portal === 'fotocasa') {
      if (sortBy === 'price_asc') {
        current.searchParams.set('sortType', 'price');
        current.searchParams.set('sortOrderDesc', 'false');
      } else if (sortBy === 'price_desc') {
        current.searchParams.set('sortType', 'price');
        current.searchParams.set('sortOrderDesc', 'true');
      } else if (sortBy === 'recent') {
        current.searchParams.set('sortType', 'publicationDate');
        current.searchParams.set('sortOrderDesc', 'true');
      } else if (sortBy === 'size_desc') {
        current.searchParams.set('sortType', 'surface');
        current.searchParams.set('sortOrderDesc', 'true');
      }
      return current.toString();
    }

    return undefined;
  }

  private buildPortalFilterUrl(filters: FilterCriteria): string | undefined {
    const current = new URL(window.location.href);
    const portal = this.detectPortal();

    if (portal === 'idealista') {
      const segments: string[] = [];
      if (filters.maxPrice) {
        segments.push(`con-precio-hasta_${filters.maxPrice}`);
      }
      if (filters.minSqm) {
        segments.push(`metros-cuadrados-mas-de_${filters.minSqm}`);
      }
      if (filters.minRooms === 1) {
        segments.push('de-un-dormitorio,de-dos-dormitorios,de-tres-dormitorios,de-cuatro-cinco-habitaciones-o-mas');
      } else if (filters.minRooms === 2) {
        segments.push('de-dos-dormitorios,de-tres-dormitorios,de-cuatro-cinco-habitaciones-o-mas');
      } else if (filters.minRooms === 3) {
        segments.push('de-tres-dormitorios,de-cuatro-cinco-habitaciones-o-mas');
      } else if (filters.minRooms && filters.minRooms >= 4) {
        segments.push('de-cuatro-cinco-habitaciones-o-mas');
      }
      if (filters.extras?.includes('terrace')) {
        segments.push('con-terraza');
      }
      if (filters.extras?.includes('elevator')) {
        segments.push('con-ascensor');
      }
      if (filters.extras?.includes('garage')) {
        segments.push('con-garaje');
      }
      if (filters.extras?.includes('pool')) {
        segments.push('con-piscina');
      }
      if (filters.extras?.includes('exterior')) {
        segments.push('exterior');
      }
      if (segments.length === 0) {
        return undefined;
      }
      const cleanPath = current.pathname
        .replace(/\/con-[^/]+\/?$/i, '/')
        .replace(/\/?$/, '/');
      current.pathname = `${cleanPath}${segments.join(',')}/`;
      return current.toString();
    }

    if (portal === 'fotocasa') {
      if (filters.maxPrice) {
        current.searchParams.set('maxPrice', String(filters.maxPrice));
      }
      if (filters.minRooms) {
        current.searchParams.set('minRooms', String(filters.minRooms));
      }
      if (filters.minSqm) {
        current.searchParams.set('minSurface', String(filters.minSqm));
      }
      return current.toString();
    }

    return undefined;
  }
}

export class Shard extends Capability<Body> {
  public static readonly __ID__: string = __ID__;
  public static readonly AIM: string = AIM;

  public static override disposition: Disposition<Body> = {
    aim: {
      description: Shard.AIM,
      body: {
        namespace: DEFAULT_NAMESPACE,
        status: DEFAULT_STATUS,
      },
    },
    reactTo: Shard.resolveReactTo(),
    inputs: [
      {
        signal: SignalType.MOUNT,
        type: DataType.MOUNT_PAYLOAD,
        schema: mountPayloadSchema,
        description: Shard.AIM,
        handler: Shard.prototype.handleMount,
      },
      {
        signal: SignalType.SYNC,
        type: DataType.MOUNT_PAYLOAD,
        schema: mountPayloadSchema,
        description: Shard.AIM,
        handler: Shard.prototype.handleSync,
      },
      {
        signal: SignalType.EXECUTE,
        type: DataType.EXECUTE_PAYLOAD,
        schema: executePayloadSchema,
        description:
          'Ejecutar una acción interactiva sobre el DOM de la página (clic, filtro, ordenación, abrir anuncio o scroll)',
        handler: Shard.prototype.handleExecute,
      },
    ],
    outputs: [
      {
        signal: SignalType.MOUNTED,
        type: DataType.BODY,
        schema: bodySchema,
        description: Shard.AIM,
      },
      {
        signal: SignalType.SYNCED,
        type: DataType.MOUNT_PAYLOAD,
        schema: mountPayloadSchema,
        description: Shard.AIM,
      },
      {
        signal: SignalType.EXECUTED,
        type: DataType.EXECUTED_PAYLOAD,
        schema: actionExecutedPayloadSchema,
        description:
          'Confirmación de que la interacción DOM (clic, filtro u ordenación) se ejecutó en la página activa',
      },
      {
        signal: SignalType.SNAPSHOT,
        type: DataType.SNAPSHOT_PAYLOAD,
        schema: pageSnapshotSchema,
        description:
          'Resumen ultraligero (<100 tokens) de los anuncios, controles e inmueble visibles en el DOM activo',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_PAYLOAD,
        schema: errorPayloadSchema,
        description: 'Error al intentar interactuar con el DOM de la página activa',
      },
    ],
  };

  private runner?: ShardRunner;

  private static resolveReactTo(): string[] {
    if (
      typeof document === 'undefined' ||
      globalThis.location?.protocol?.endsWith('-extension:')
    ) {
      return [];
    }
    return [
      SignalType.MOUNT,
      SignalType.SYNC,
      SignalType.EXECUTE,
    ];
  }

  public constructor(id: string = __ID__) {
    super(id);
  }

  protected override onInnervated(): void {
    if (typeof document === 'undefined') {
      return;
    }
    if (globalThis.location?.protocol?.endsWith('-extension:')) {
      return;
    }
    const {
      namespace = DEFAULT_NAMESPACE,
    } = this.body ?? {};
    this.runner ??= new ShardRunner(namespace);
    this.runner.onStatusChanged = (status: string) => this.emitSynced(status);
    this.runner.onActionExecuted = (result: ActionExecutedPayload) =>
      this.pulse(SignalType.EXECUTED, result);
    this.runner.onSnapshotUpdated = (snapshot: PageSnapshot) =>
      this.pulse(SignalType.SNAPSHOT, snapshot);

    if (document.body) {
      void this.runner.mount(document.body);
    } else {
      void this.runner.run();
    }
  }

  public override denervate(): void {
    if (this.runner) {
      this.runner.onStatusChanged = undefined;
      this.runner.onActionExecuted = undefined;
      this.runner.onSnapshotUpdated = undefined;
      this.runner.unmount();
      this.runner.stop();
    }
    super.denervate();
  }

  private handleMount(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<MountPayload>(value);
    this.pulse(SignalType.MOUNTED, {
      ...this.body,
      ...payload,
    });
  }

  private handleSync(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      status = DEFAULT_STATUS,
    } = this.extractPayload<MountPayload>(value) ?? {};
    if (!this.runner) {
      return;
    }
    this.runner.status = status;
  }

  private handleExecute(signal: Signal): void {
    const {
      value,
    } = signal;
    const rawPayload = this.extractPayload<ExecutePayload>(value);
    const parsed = executePayloadSchema.safeParse(rawPayload);
    if (!parsed.success) {
      this.pulse(SignalType.ERROR, {
        error: 'Invalid Shard execute payload',
        context: {
          issues: parsed.error.issues,
        },
      });
      return;
    }
    if (!this.runner) {
      return;
    }
    const result = this.runner.executeDomCommand(parsed.data);
    this.pulse(SignalType.EXECUTED, result);
  }

  private emitSynced(status: string): void {
    this.pulse(SignalType.SYNCED, {
      status,
    });
  }
}
