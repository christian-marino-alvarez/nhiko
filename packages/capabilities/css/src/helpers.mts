import { z } from 'zod';
import {
  DESIGN_TOKENS,
  HEIGHT_ONLY_DIMENSIONS,
  WIDTH_ONLY_DIMENSIONS,
} from './constants.mts';
import type { DesignToken } from './types.mts';

/**
 * Builds a Zod enum schema enriched with token metadata descriptions.
 */
export function createTokenEnumSchema(
  group: Record<string, unknown>,
  description: string,
) {
  const entries = Object.entries(group).filter(([name]) => !name.startsWith('$'));
  const meanings = entries.map(([name, token]) => {
    const { $description, $value } = token as DesignToken<string | number>;
    return `${name} (${String($value)}): ${$description}`;
  });
  return z
    .enum(entries.map(([name]) => name) as [string, ...string[]])
    .describe(`${description}. Tokens: ${meanings.join('; ')}.`);
}

function filterDimensionEntries(
  excludeNames: readonly string[],
  excludeAuto: boolean = false,
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(DESIGN_TOKENS.dimensions).filter(([name]) => {
      const excludedByList = excludeNames.includes(name);
      const excludedByAuto = excludeAuto && name === 'auto';
      return !excludedByList && !excludedByAuto;
    }),
  );
}

export const cssTokenSchemas = {
  dimension: createTokenEnumSchema(
    filterDimensionEntries(HEIGHT_ONLY_DIMENSIONS),
    'Token de dimensión horizontal abstracta',
  ),
  heightDimension: createTokenEnumSchema(
    filterDimensionEntries(WIDTH_ONLY_DIMENSIONS),
    'Token de dimensión vertical abstracta',
  ),
  maximumDimension: createTokenEnumSchema(
    filterDimensionEntries(HEIGHT_ONLY_DIMENSIONS, true),
    'Token de dimensión máxima abstracta',
  ),
  spacingPadding: createTokenEnumSchema(
    DESIGN_TOKENS.spacing,
    'Relleno interno (padding) en todos los lados; no crea espacio (gap) entre hijos',
  ),
  spacingInline: createTokenEnumSchema(
    DESIGN_TOKENS.spacing,
    'Relleno interno en ambos lados del eje en línea (inline); sobrescribe spacing en este eje',
  ),
  spacingBlock: createTokenEnumSchema(
    DESIGN_TOKENS.spacing,
    'Relleno interno en ambos lados del eje en bloque (block); sobrescribe spacing en este eje',
  ),
  marginInline: createTokenEnumSchema(
    DESIGN_TOKENS.spacing,
    'Margen externo en ambos lados del eje en línea',
  ),
  marginBlock: createTokenEnumSchema(
    DESIGN_TOKENS.spacing,
    'Margen externo en ambos lados verticales (block); crea espacio vertical entre elementos',
  ),
  gap: createTokenEnumSchema(
    DESIGN_TOKENS.spacing,
    'Espacio entre hijos en un layout flex o grid; no añade padding ni activa flex por sí mismo',
  ),
  surface: createTokenEnumSchema(
    DESIGN_TOKENS.surface,
    'Rol de color de fondo (tokens del sistema / Material Design 3). Combinar con un textColor de contraste adecuado',
  ),
  variant: createTokenEnumSchema(
    DESIGN_TOKENS.variant,
    'Variante canónica de componente Material Design 3 (elevated, filled, tonal, outlined, text)',
  ),
  textColor: createTokenEnumSchema(
    DESIGN_TOKENS.textColor,
    'Color de texto en primer plano independiente del fondo; heredado por los descendientes salvo que se sobrescriba. dark es para superficies claras de marca o acento; light y muted son para superficies oscuras. Nunca seleccionar un color de texto con el mismo token que su superficie',
  ),
  typeface: createTokenEnumSchema(
    DESIGN_TOKENS.typeface,
    'Familia tipográfica; heredada por los descendientes salvo que se sobrescriba',
  ),
  textSize: createTokenEnumSchema(
    DESIGN_TOKENS.textSize,
    'Tamaño de fuente; heredado por los descendientes salvo que se sobrescriba',
  ),
  fontWeight: createTokenEnumSchema(
    DESIGN_TOKENS.fontWeight,
    'Peso de fuente; heredado por los descendientes salvo que se sobrescriba',
  ),
  lineHeight: createTokenEnumSchema(
    DESIGN_TOKENS.lineHeight,
    'Multiplicador de altura de línea sin unidad; heredado por los descendientes salvo que se sobrescriba',
  ),
  textAlign: createTokenEnumSchema(
    DESIGN_TOKENS.textAlign,
    'Alineación del texto dentro de su caja de línea; no posiciona elementos hijos',
  ),
  elevation: createTokenEnumSchema(DESIGN_TOKENS.elevation, 'Sombra de elevación de la caja'),
  shape: createTokenEnumSchema(
    DESIGN_TOKENS.shape,
    'Escala de curvatura de esquinas Material Design 3 (none, extraSmall, small, medium, large, extraLarge, full)',
  ),
  outline: createTokenEnumSchema(
    DESIGN_TOKENS.outline,
    'Contorno perimetral Material Design 3 (none, subtle, strong, dashed)',
  ),
  outlineBottom: createTokenEnumSchema(
    DESIGN_TOKENS.outline,
    'Contorno inferior de este elemento',
  ),
  outlineTop: createTokenEnumSchema(
    DESIGN_TOKENS.outline,
    'Contorno superior de este elemento',
  ),
  outlineRight: createTokenEnumSchema(
    DESIGN_TOKENS.outline,
    'Contorno derecho de este elemento',
  ),
  outlineLeft: createTokenEnumSchema(
    DESIGN_TOKENS.outline,
    'Contorno izquierdo de este elemento',
  ),
  direction: createTokenEnumSchema(
    DESIGN_TOKENS.direction,
    'Activa layout flex y selecciona su eje principal (row, column). Mutuamente excluyente con division',
  ),
  alignment: createTokenEnumSchema(
    DESIGN_TOKENS.alignment,
    'Alineación de elementos en el eje transversal (start, center, end, stretch, baseline)',
  ),
  distribution: createTokenEnumSchema(
    DESIGN_TOKENS.distribution,
    'Distribución de elementos en el eje principal (start, center, end, between, around, evenly)',
  ),
  wrap: createTokenEnumSchema(
    DESIGN_TOKENS.wrap,
    'Comportamiento de salto de línea flex (nowrap, wrap, reverse)',
  ),
  division: createTokenEnumSchema(
    DESIGN_TOKENS.division,
    'División de pistas en layout grid. Mutuamente excluyente con direction y wrap',
  ),
  span: createTokenEnumSchema(
    DESIGN_TOKENS.span,
    'Cobertura de celdas de cuadrícula para el área hija (single, double, triple, full)',
  ),
  flex: createTokenEnumSchema(
    DESIGN_TOKENS.flex,
    'Dimensionamiento flex y comportamiento de crecimiento/encogimiento (none, initial, auto, fill, grow, shrink)',
  ),
  overflow: createTokenEnumSchema(
    DESIGN_TOKENS.overflow,
    'Contención de desbordamiento del contenedor (visible, hidden, auto, scroll)',
  ),
};
