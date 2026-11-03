export const __ID__ = 'shard';
export const DEFAULT_NAMESPACE = 'nhiko';
export const AIM =
  'Indexar de forma ultraligera (<5ms) los anuncios, botones y filtros del DOM en portales inmobiliarios y ejecutar clics, filtros, ordenación y scroll de forma reactiva.';
export const DEFAULT_STATUS = 'ready';

export const MAX_TOP_LISTINGS = 6;
export const MAX_TOP_CONTROLS = 12;
export const MUTATION_DEBOUNCE_MS = 350;

export const LISTING_CARD_SELECTORS = [
  'article.item',
  'article.re-CardPackMinimal',
  'article.re-CardPackAdvance',
  'div.ad-preview',
  'article.w-card',
  'article[data-element-id]',
  '[data-testid*="listing"]',
  'article',
].join(', ');

export const LISTING_LINK_SELECTORS = [
  'a.item-link',
  'a.re-CardTitle',
  'a.ad-preview__title',
  'a.card-title',
  'h2 a[href]',
  'h3 a[href]',
  'a[href*="/inmueble/"]',
  'a[href*="/comprar/"]',
  'a[href*="/alquiler/"]',
  'a[href]',
].join(', ');

export const INTERACTIVE_ELEMENT_SELECTOR = [
  'button',
  'a[href]',
  'input:not([type="hidden"])',
  'select',
  '[role="button"]',
  '[role="checkbox"]',
  '[role="radio"]',
  '[role="option"]',
  '[role="tab"]',
  'label',
].join(', ');

export const SORT_KEYWORDS: Record<
  'price_asc' | 'price_desc' | 'recent' | 'size_desc',
  readonly string[]
> = {
  price_asc: [
    'baratos',
    'mas baratos',
    'menor precio',
    'precio mas bajo',
    'precio ascendente',
    'barato',
  ],
  price_desc: [
    'caros',
    'mas caros',
    'mayor precio',
    'precio mas alto',
    'precio descendente',
  ],
  recent: [
    'recientes',
    'mas recientes',
    'ultimos',
    'novedades',
    'fecha',
  ],
  size_desc: [
    'grandes',
    'mas grandes',
    'mas metros',
    'mayor superficie',
    'superficie',
  ],
};

export const EXTRA_FILTER_KEYWORDS: Record<
  'terrace' | 'elevator' | 'garage' | 'pool' | 'exterior' | 'air_conditioning',
  readonly string[]
> = {
  terrace: ['terraza', 'balcon', 'ático con terraza'],
  elevator: ['ascensor', 'con ascensor'],
  garage: ['garaje', 'parking', 'plaza de garaje', 'aparcamiento'],
  pool: ['piscina', 'con piscina'],
  exterior: ['exterior', 'todo exterior'],
  air_conditioning: ['aire acondicionado', 'climatizacion'],
};
