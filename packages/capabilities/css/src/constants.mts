import type {
  DesignToken,
  PropertyMapping,
} from './types.mts';

export const __ID__ = 'css';

export const AIM =
  'Aplicar hojas de estilo CSS basadas en W3C Design Tokens (DTCG), inyectando las variables raíz del sistema y reglas de estilo acotadas para elementos autónomos';

export const TOKENS_STYLE_ID = 'uca-tokens';

export const GOOGLE_FONTS_STYLESHEET_URL =
  'https://fonts.googleapis.com/css2?family=Outfit:wght@500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap';

export const GOOGLE_FONTS_LINK_ID = 'uca-google-fonts';

export const DESIGN_READY_PROPERTY = '--uca-design-ready';

export const STYLE_PREFIX = 'uca-style-';

export const IDENTIFIED_DESCENDANT_SELECTOR = '[id]';

export const WIDTH_ONLY_DIMENSIONS: readonly string[] = [
  'narrow',
  'compact',
  'regular',
  'wide',
];

export const HEIGHT_ONLY_DIMENSIONS: readonly string[] = [
  'small',
  'medium',
  'large',
  'xlarge',
  'screen',
];

export const ELASTIC_DECLARATIONS: Readonly<Record<string, string>> = {
  'min-height': '0',
  'min-width': '0',
};

export const DESIGN_TOKENS = {
  dimensions: {
    $type: 'dimension',
    auto: {
      $value: 'auto',
      $description: 'Tamaño intrínseco automático',
    },
    full: {
      $value: '100%',
      $description: 'Extensión completa del contenedor',
    },
    half: {
      $value: '50%',
      $description: 'Mitad de la extensión del contenedor',
    },
    third: {
      $value: '33.333%',
      $description: 'Un tercio de la extensión del contenedor',
    },
    'two-thirds': {
      $value: '66.666%',
      $description: 'Dos tercios de la extensión del contenedor',
    },
    quarter: {
      $value: '25%',
      $description: 'Un cuarto de la extensión del contenedor',
    },
    'three-quarters': {
      $value: '75%',
      $description: 'Tres cuartos de la extensión del contenedor',
    },
    narrow: {
      $value: '64px',
      $description: 'Solo para width: carril lateral estrecho de iconos; nunca como height',
    },
    compact: {
      $value: '260px',
      $description: 'Solo para width: panel lateral compacto; nunca como height',
    },
    regular: {
      $value: '320px',
      $description: 'Solo para width: panel lateral regular; nunca como height',
    },
    wide: {
      $value: '80%',
      $description: 'Extensión ancha del contenedor',
    },
    small: {
      $value: '2rem',
      $description: 'Alto de control pequeño o barra fina',
    },
    medium: {
      $value: '2.5rem',
      $description: 'Alto de control medio o barra de herramientas',
    },
    large: {
      $value: '3.5rem',
      $description: 'Alto de cabecera o pie de sección',
    },
    xlarge: {
      $value: '4rem',
      $description: 'Alto de cabecera expresiva',
    },
    screen: {
      $value: '100dvh',
      $description: 'Altura completa del viewport',
    },
    content: {
      $value: 'fit-content',
      $description: 'Ajuste al contenido interno',
    },
  },
  flex: {
    $type: 'string',
    none: {
      $value: 'none',
      $description: 'Sin crecer ni encoger (0 0 auto)',
    },
    initial: {
      $value: 'initial',
      $description: 'No crecer, encoger si es necesario (0 1 auto)',
    },
    auto: {
      $value: 'auto',
      $description: 'Dimensionamiento flexible (1 1 auto)',
    },
    fill: {
      $value: '1 1 0%',
      $description: 'Rellenar el espacio disponible del contenedor equitativamente',
    },
    grow: {
      $value: '1 0 auto',
      $description: 'Crecer para absorber el espacio libre',
    },
    shrink: {
      $value: '0 1 auto',
      $description: 'Encoger si el espacio está restringido',
    },
  },
  overflow: {
    $type: 'string',
    visible: {
      $value: 'visible',
      $description: 'El contenido desborda los límites del contenedor',
    },
    hidden: {
      $value: 'hidden',
      $description: 'Contenido recortado en el límite del contenedor sin barras de desplazamiento',
    },
    auto: {
      $value: 'auto',
      $description: 'Las barras de desplazamiento aparecen automáticamente cuando el contenido desborda',
    },
    scroll: {
      $value: 'scroll',
      $description: 'Proporcionar siempre barras de desplazamiento',
    },
  },
  control: {
    $type: 'color',
    border: {
      $value: 'rgba(200, 155, 94, 0.28)',
      $description: 'Límite del control en tono cálido de marca',
    },
    'border-hover': {
      $value: '#C89B5E',
      $description: 'Límite del control al pasar el cursor',
    },
    placeholder: {
      $value: '#7A869A',
      $description: 'Texto de marcador de posición',
    },
  },
  spacing: {
    $type: 'dimension',
    none: {
      $value: '0',
      $description: 'Sin espaciado',
    },
    small: {
      $value: '0.5rem',
      $description: 'Espaciado de densidad compacta',
    },
    medium: {
      $value: '1rem',
      $description: 'Espaciado base de layout',
    },
    large: {
      $value: '2rem',
      $description: 'Espaciado amplio de sección',
    },
    xlarge: {
      $value: '3rem',
      $description: 'Espaciado extendido',
    },
  },
  surface: {
    $type: 'color',
    transparent: {
      $value: 'transparent',
      $description: 'Superficie transparente que revela el área contenedora',
    },
    default: {
      $value: 'var(--md-sys-color-surface, #FAF8F5)',
      $description: 'Fondo de superficie luminosa cálida alineada con el emblema de Nhiko',
    },
    surface: {
      $value: 'var(--md-sys-color-surface, #FAF8F5)',
      $description: 'Superficie base luminosa M3',
    },
    surfaceContainer: {
      $value: 'var(--md-sys-color-surface-container, #F4EFE6)',
      $description: 'Contenedor de superficie cálida M3',
    },
    surfaceContainerLow: {
      $value: 'var(--md-sys-color-surface-container-low, #FDFBF8)',
      $description: 'Contenedor de superficie baja luminosa M3',
    },
    surfaceContainerHigh: {
      $value: 'var(--md-sys-color-surface-container-high, #FFFFFF)',
      $description: 'Contenedor de superficie alta elevada M3',
    },
    surfaceContainerLowest: {
      $value: 'var(--md-sys-color-surface-container-lowest, #FDF7EC)',
      $description: 'Contenedor de insignia cálida M3',
    },
    surfaceContainerHighest: {
      $value: 'var(--md-sys-color-surface-container-highest, #EFE8DC)',
      $description: 'Contenedor de superficie máxima M3',
    },
    surfaceVariant: {
      $value: 'var(--md-sys-color-surface-variant, #E9DFCE)',
      $description: 'Variante de superficie cálida M3',
    },
    primary: {
      $value: 'var(--md-sys-color-primary, #14213D)',
      $description: 'Color de contenedor primario azul marino de la letra n del isotipo de Nhiko',
    },
    secondary: {
      $value: 'var(--md-sys-color-secondary, #C89B5E)',
      $description: 'Color de contenedor secundario dorado/ámbar de la letra h del isotipo de Nhiko',
    },
    tertiary: {
      $value: 'var(--md-sys-color-tertiary, #10B981)',
      $description: 'Color de contenedor terciario vivo M3',
    },
    card: {
      $value: 'var(--md-sys-color-surface-container-high, #FFFFFF)',
      $description: 'Superficie de tarjeta luminosa en capas',
    },
    muted: {
      $value: 'var(--md-sys-color-surface-container, #F4EFE6)',
      $description: 'Superficie cálida sutil',
    },
    dark: {
      $value: 'var(--md-sys-color-primary, #14213D)',
      $description: 'Superficie azul marino profunda de marca',
    },
    brand: {
      $value: 'var(--md-sys-color-primary, #14213D)',
      $description: 'Superficie de contraste de marca azul marino',
    },
    accent: {
      $value: 'var(--md-sys-color-secondary, #C89B5E)',
      $description: 'Superficie de contraste secundaria dorada',
    },
    danger: {
      $value: 'var(--md-sys-color-error, #DC2626)',
      $description: 'Superficie de advertencia o error',
    },
  },
  textColor: {
    $type: 'color',
    light: {
      $value: 'var(--md-sys-color-on-surface, #14213D)',
      $description: 'Primer plano principal azul marino de alto contraste sobre superficies luminosas',
    },
    dark: {
      $value: 'var(--md-sys-color-on-primary, #FFFFFF)',
      $description: 'Primer plano luminoso de alto contraste sobre botones y superficies primarias',
    },
    muted: {
      $value: 'var(--md-sys-color-on-surface-variant, #475569)',
      $description: 'Primer plano secundario legible y cálido',
    },
    brand: {
      $value: 'var(--md-sys-color-primary, #B5823B)',
      $description: 'Primer plano primario dorado cálido de marca',
    },
    accent: {
      $value: 'var(--md-sys-color-secondary, #14213D)',
      $description: 'Primer plano de acento azul marino para enlaces y elementos interactivos',
    },
    danger: {
      $value: 'var(--md-sys-color-error, #DC2626)',
      $description: 'Primer plano de contraste para advertencias',
    },
  },
  typeface: {
    $type: 'fontFamily',
    sans: {
      $value: '"Plus Jakarta Sans", "Outfit", Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      $description: 'Tipografía geométrica humanista alineada con los arcos orgánicos del isotipo nh de Nhiko',
    },
    serif: {
      $value: '"Outfit", "Plus Jakarta Sans", Georgia, serif',
      $description: 'Tipografía geométrica de marca para titulares y cabeceras de Nhiko',
    },
    mono: {
      $value: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
      $description: 'Tipografía monoespaciada técnica de precisión',
    },
  },
  textSize: {
    $type: 'dimension',
    small: {
      $value: '0.875rem',
      $description: 'Escala de texto secundario pequeño',
    },
    medium: {
      $value: '1rem',
      $description: 'Escala de texto base de cuerpo',
    },
    large: {
      $value: '1.25rem',
      $description: 'Escala de texto de subtítulo',
    },
    title: {
      $value: '1.5rem',
      $description: 'Escala de texto de título prominente',
    },
    display: {
      $value: '2.25rem',
      $description: 'Escala de texto de visualización principal',
    },
  },
  fontWeight: {
    $type: 'fontWeight',
    normal: {
      $value: 400,
      $description: 'Peso de texto regular',
    },
    medium: {
      $value: 500,
      $description: 'Énfasis de texto medio',
    },
    semibold: {
      $value: 600,
      $description: 'Énfasis de texto seminegrita',
    },
    bold: {
      $value: 700,
      $description: 'Énfasis de texto en negrita',
    },
  },
  lineHeight: {
    $type: 'number',
    tight: {
      $value: 1.2,
      $description: 'Altura de línea compacta relativa al tamaño de fuente',
    },
    normal: {
      $value: 1.5,
      $description: 'Altura de línea estándar relativa al tamaño de fuente',
    },
    relaxed: {
      $value: 1.75,
      $description: 'Altura de línea amplia relativa al tamaño de fuente',
    },
  },
  textAlign: {
    $type: 'string',
    start: {
      $value: 'start',
      $description: 'Texto alineado al inicio de la dirección de escritura',
    },
    center: {
      $value: 'center',
      $description: 'Texto centrado dentro de su caja de línea',
    },
    end: {
      $value: 'end',
      $description: 'Texto alineado al final de la dirección de escritura',
    },
    justify: {
      $value: 'justify',
      $description: 'Texto distribuido uniformemente en la caja de línea',
    },
  },
  elevation: {
    $type: 'shadow',
    none: {
      $value: 'none',
      $description: 'Superficie plana sin sombra',
    },
    level0: {
      $value: 'none',
      $description: 'Superficie plana M3 0dp',
    },
    level1: {
      $value: 'var(--md-sys-elevation-level1, 0 4px 14px rgba(20, 33, 61, 0.06), 0 1px 3px rgba(200, 155, 94, 0.08))',
      $description: 'Elevación de tarjeta en reposo M3 1dp',
    },
    level2: {
      $value: 'var(--md-sys-elevation-level2, 0 16px 40px -8px rgba(20, 33, 61, 0.10), 0 4px 16px -2px rgba(200, 155, 94, 0.12))',
      $description: 'Elevación de tarjeta destacada M3 3dp',
    },
    level3: {
      $value: 'var(--md-sys-elevation-level3, 0 24px 48px -12px rgba(20, 33, 61, 0.14), 0 8px 20px -4px rgba(200, 155, 94, 0.14))',
      $description: 'Elevación de diálogo M3 6dp',
    },
    level4: {
      $value: 'var(--md-sys-elevation-level4, 0 28px 56px -12px rgba(20, 33, 61, 0.16), 0 10px 24px -4px rgba(200, 155, 94, 0.16))',
      $description: 'Elevación de hoja flotante M3 8dp',
    },
    level5: {
      $value: 'var(--md-sys-elevation-level5, 0 32px 64px -12px rgba(20, 33, 61, 0.18), 0 12px 28px -4px rgba(200, 155, 94, 0.18))',
      $description: 'Elevación de barra superior M3 12dp',
    },
    low: {
      $value: 'var(--md-sys-elevation-level1, 0 2px 6px rgba(20, 33, 61, 0.05))',
      $description: 'Sombra de elevación sutil',
    },
    card: {
      $value: 'var(--md-sys-elevation-level1, 0 8px 24px rgba(20, 33, 61, 0.07))',
      $description: 'Sombra de elevación estándar de tarjeta',
    },
    medium: {
      $value: 'var(--md-sys-elevation-level2, 0 12px 32px -4px rgba(20, 33, 61, 0.09), 0 4px 12px -2px rgba(200, 155, 94, 0.10))',
      $description: 'Sombra de elevación media',
    },
    modal: {
      $value: 'var(--md-sys-elevation-level3, 0 20px 44px rgba(20, 33, 61, 0.14))',
      $description: 'Sombra de elevación superpuesta modal',
    },
    high: {
      $value: 'var(--md-sys-elevation-level4, 0 24px 52px -8px rgba(20, 33, 61, 0.16), 0 8px 20px -6px rgba(200, 155, 94, 0.14))',
      $description: 'Sombra de alta elevación',
    },
  },
  shape: {
    $type: 'dimension',
    none: {
      $value: '0',
      $description: 'Esquinas rectas',
    },
    extraSmall: {
      $value: 'var(--md-sys-shape-corner-extra-small, 4px)',
      $description: 'Forma extra pequeña M3 4px',
    },
    small: {
      $value: 'var(--md-sys-shape-corner-small, 8px)',
      $description: 'Forma pequeña M3 8px',
    },
    medium: {
      $value: 'var(--md-sys-shape-corner-medium, 12px)',
      $description: 'Forma media de tarjeta M3 12px',
    },
    large: {
      $value: 'var(--md-sys-shape-corner-large, 16px)',
      $description: 'Forma grande de diálogo M3 16px',
    },
    extraLarge: {
      $value: 'var(--md-sys-shape-corner-extra-large, 28px)',
      $description: 'Forma extra grande de panel M3 28px',
    },
    full: {
      $value: 'var(--md-sys-shape-corner-full, 9999px)',
      $description: 'Forma de píldora completa M3 9999px',
    },
  },
  variant: {
    $type: 'string',
    elevated: {
      $value: 'elevated',
      $description: 'Variante de contenedor de superficie elevada M3',
    },
    filled: {
      $value: 'filled',
      $description: 'Variante rellena de alto énfasis M3',
    },
    tonal: {
      $value: 'tonal',
      $description: 'Variante tonal rellena de medio énfasis M3',
    },
    outlined: {
      $value: 'outlined',
      $description: 'Variante delimitada con contorno M3',
    },
    text: {
      $value: 'text',
      $description: 'Variante de solo texto de bajo énfasis M3',
    },
  },
  outline: {
    $type: 'border',
    none: {
      $value: 'none',
      $description: 'Sin contorno',
    },
    subtle: {
      $value: '1px solid var(--md-sys-color-outline-variant, rgba(200, 155, 94, 0.26))',
      $description: 'Variante de contorno cálido sutil M3',
    },
    strong: {
      $value: '1px solid var(--md-sys-color-outline, rgba(200, 155, 94, 0.48))',
      $description: 'Contorno prominente cálido M3',
    },
    dashed: {
      $value: '1px dashed var(--md-sys-color-outline-variant, rgba(200, 155, 94, 0.36))',
      $description: 'Contorno discontinuo M3 para marcadores de posición',
    },
  },
  direction: {
    $type: 'string',
    row: {
      $value: 'row',
      $description: 'Dirección de flujo horizontal',
    },
    column: {
      $value: 'column',
      $description: 'Dirección de flujo vertical',
    },
  },
  alignment: {
    $type: 'string',
    start: {
      $value: 'flex-start',
      $description: 'Alinear elementos al inicio del eje transversal',
    },
    center: {
      $value: 'center',
      $description: 'Alinear elementos al centro del eje transversal',
    },
    end: {
      $value: 'flex-end',
      $description: 'Alinear elementos al final del eje transversal',
    },
    stretch: {
      $value: 'stretch',
      $description: 'Estirar elementos a lo largo del eje transversal',
    },
    baseline: {
      $value: 'baseline',
      $description: 'Alinear elementos según la línea base del texto',
    },
  },
  distribution: {
    $type: 'string',
    start: {
      $value: 'flex-start',
      $description: 'Elementos agrupados al inicio del eje principal',
    },
    center: {
      $value: 'center',
      $description: 'Elementos centrados en el eje principal',
    },
    end: {
      $value: 'flex-end',
      $description: 'Elementos agrupados al final del eje principal',
    },
    between: {
      $value: 'space-between',
      $description: 'Espacio libre del eje principal distribuido entre elementos',
    },
    around: {
      $value: 'space-around',
      $description: 'Espacio libre del eje principal distribuido alrededor de los elementos',
    },
    evenly: {
      $value: 'space-evenly',
      $description: 'Espacios iguales en el eje principal entre elementos y en ambos extremos',
    },
  },
  wrap: {
    $type: 'string',
    nowrap: {
      $value: 'nowrap',
      $description: 'Mantener elementos en una sola línea flex',
    },
    wrap: {
      $value: 'wrap',
      $description: 'Permitir que los elementos salten a líneas flex adicionales',
    },
    reverse: {
      $value: 'wrap-reverse',
      $description: 'Saltar de línea invirtiendo el orden en el eje transversal',
    },
  },
  division: {
    $type: 'string',
    single: {
      $value: 'repeat(1, 1fr)',
      $description: 'Columna única continua de ancho completo',
    },
    halves: {
      $value: 'repeat(2, 1fr)',
      $description: 'Dos columnas proporcionales iguales',
    },
    thirds: {
      $value: 'repeat(3, 1fr)',
      $description: 'Tres columnas proporcionales iguales',
    },
    quarters: {
      $value: 'repeat(4, 1fr)',
      $description: 'Cuatro columnas proporcionales iguales',
    },
    'compact-fill': {
      $value: '260px 1fr',
      $description: 'Pista compacta fija junto a pista flexible',
    },
    'fill-compact': {
      $value: '1fr 260px',
      $description: 'Pista flexible junto a pista compacta fija',
    },
    'compact-fill-compact': {
      $value: '260px 1fr 260px',
      $description: 'Tres pistas: compacta fija, pista central flexible y compacta fija',
    },
    auto: {
      $value: 'repeat(auto-fit, minmax(240px, 1fr))',
      $description: 'Columnas adaptativas según el ancho disponible',
    },
  },
  span: {
    $type: 'string',
    single: {
      $value: 'span 1',
      $description: 'Abarcar una única celda de cuadrícula',
    },
    double: {
      $value: 'span 2',
      $description: 'Abarcar dos celdas de cuadrícula',
    },
    triple: {
      $value: 'span 3',
      $description: 'Abarcar tres celdas de cuadrícula',
    },
    full: {
      $value: '1 / -1',
      $description: 'Abarcar todas las columnas disponibles en la pista de cuadrícula',
    },
  },
} as const;

export const PROPERTY_MAPPINGS = [
  [
    'width',
    'dimensions',
    'width',
  ],
  [
    'height',
    'dimensions',
    'height',
  ],
  [
    'maxWidth',
    'dimensions',
    'max-width',
  ],
  [
    'minWidth',
    'dimensions',
    'min-width',
  ],
  [
    'minHeight',
    'dimensions',
    'min-height',
  ],
  [
    'spacing',
    'spacing',
    'padding',
  ],
  [
    'spacingInline',
    'spacing',
    'padding-inline',
  ],
  [
    'spacingBlock',
    'spacing',
    'padding-block',
  ],
  [
    'marginInline',
    'spacing',
    'margin-inline',
  ],
  [
    'marginBlock',
    'spacing',
    'margin-block',
  ],
  [
    'order',
    'order',
    'order',
  ],
  [
    'gap',
    'spacing',
    'gap',
  ],
  [
    'surface',
    'surface',
    'background-color',
  ],
  [
    'textColor',
    'textColor',
    'color',
  ],
  [
    'typeface',
    'typeface',
    'font-family',
  ],
  [
    'textSize',
    'textSize',
    'font-size',
  ],
  [
    'fontWeight',
    'fontWeight',
    'font-weight',
  ],
  [
    'lineHeight',
    'lineHeight',
    'line-height',
  ],
  [
    'textAlign',
    'textAlign',
    'text-align',
  ],
  [
    'elevation',
    'elevation',
    'box-shadow',
  ],
  [
    'shape',
    'shape',
    'border-radius',
  ],
  [
    'outline',
    'outline',
    'border',
  ],
  [
    'outlineBottom',
    'outline',
    'border-bottom',
  ],
  [
    'outlineTop',
    'outline',
    'border-top',
  ],
  [
    'outlineRight',
    'outline',
    'border-right',
  ],
  [
    'outlineLeft',
    'outline',
    'border-left',
  ],
  [
    'direction',
    'direction',
    'flex-direction',
  ],
  [
    'alignment',
    'alignment',
    'align-items',
  ],
  [
    'distribution',
    'distribution',
    'justify-content',
  ],
  [
    'wrap',
    'wrap',
    'flex-wrap',
  ],
  [
    'division',
    'division',
    'grid-template-columns',
  ],
  [
    'span',
    'span',
    'grid-column',
  ],
  [
    'flex',
    'flex',
    'flex',
  ],
  [
    'overflow',
    'overflow',
    'overflow',
  ],
] as const satisfies readonly PropertyMapping[];

export const BASE_STYLES = [
  '*, *::before, *::after { box-sizing: border-box; }',
  'html, body { width: 100%; height: 100dvh; max-block-size: 100dvh; overflow: hidden; margin: 0; }',
  'body { display: flex; flex-direction: column; height: 100dvh; max-block-size: 100dvh; overflow: hidden; background-color: var(--uca-surface-default, #FAF8F5); background-image: radial-gradient(circle at 18% 16%, rgba(200, 155, 94, 0.20) 0%, transparent 48%), radial-gradient(circle at 84% 82%, rgba(245, 158, 11, 0.14) 0%, transparent 52%), linear-gradient(160deg, #FDFBF7 0%, #FAF5EC 52%, #F3E9D8 100%); color: var(--uca-textColor-light, #14213D); font-family: var(--uca-typeface-sans, system-ui, sans-serif); }',
  '#onboarding-root, #setup-root { background-image: radial-gradient(circle at 18% 16%, rgba(200, 155, 94, 0.22) 0%, transparent 48%), radial-gradient(circle at 84% 82%, rgba(245, 158, 11, 0.15) 0%, transparent 52%), linear-gradient(160deg, #FDFBF7 0%, #FAF5EC 52%, #F3E9D8 100%); }',
  '#onboarding-card, #setup-card { background-image: linear-gradient(180deg, #FFFFFF 0%, #FDFBF7 100%); box-shadow: 0 20px 50px -12px rgba(20, 33, 61, 0.12), 0 6px 20px -4px rgba(200, 155, 94, 0.16), 0 0 0 1px rgba(200, 155, 94, 0.24); }',
  '#onboarding-logo, #setup-logo { filter: drop-shadow(0 8px 20px rgba(200, 155, 94, 0.26)); }',
  '#onboarding-privacy-badge, #onboarding-engine-badge, #setup-privacy-badge, #setup-engine-badge { background: linear-gradient(135deg, #FFFDF9 0%, #FBF3E4 100%); border: 1px solid rgba(200, 155, 94, 0.34); box-shadow: 0 2px 8px rgba(200, 155, 94, 0.10); }',
  'h1, h2, h3, h4, h5, h6 { margin: 0; font-family: "Outfit", var(--uca-typeface-sans, system-ui, sans-serif); letter-spacing: -0.02em; color: var(--uca-textColor-light, #14213D); }',
  'p, ul, ol, menu, figure, blockquote { margin: 0; }',
  'ul, ol, menu { padding: 0; list-style: none; }',
  'img, svg, video, canvas { max-width: 100%; height: auto; display: block; }',
  'input, button, select, textarea, a { font: inherit; color: inherit; background: transparent; border: none; padding: 0; margin: 0; text-decoration: none; outline: none; box-sizing: border-box; }',
  'select option { background-color: var(--uca-surface-surfaceContainerHigh, #FFFFFF); color: var(--uca-textColor-light, #14213D); }',
  'hr { border: none; margin: 0; height: 1px; background-color: var(--uca-control-border, rgba(200, 155, 94, 0.28)); }',
  'progress { appearance: none; -webkit-appearance: none; height: 0.625rem; border: none; border-radius: var(--uca-shape-full, 9999px); background-color: var(--uca-surface-surfaceVariant, #E9DFCE); overflow: hidden; position: relative; box-shadow: inset 0 1px 2px rgba(20, 33, 61, 0.08); }',
  'progress::-webkit-progress-bar { background-color: var(--uca-surface-surfaceVariant, #E9DFCE); border-radius: var(--uca-shape-full, 9999px); }',
  'progress::-webkit-progress-value { background: linear-gradient(90deg, #14213D 0%, #C89B5E 65%, #E0B26F 100%); border-radius: var(--uca-shape-full, 9999px); transition: width 0.18s ease-out; }',
  'progress::-moz-progress-bar { background: linear-gradient(90deg, #14213D 0%, #C89B5E 65%, #E0B26F 100%); border-radius: var(--uca-shape-full, 9999px); transition: width 0.18s ease-out; }',
  '@keyframes uca-progress-indeterminate { 0% { background-position: 200% 0; } 100% { background-position: -200% 0; } }',
  'progress:not([value])::-webkit-progress-bar { background-image: linear-gradient(90deg, #E9DFCE 0%, #C89B5E 50%, #E9DFCE 100%); background-size: 200% 100%; animation: uca-progress-indeterminate 1.4s ease-in-out infinite; }',
  'input[type="range"], input[type="checkbox"] { accent-color: var(--uca-surface-primary, #14213D); cursor: pointer; }',
  'input[type="checkbox"] { width: 1.125rem; height: 1.125rem; flex-shrink: 0; }',
  'ext-uca-symbol { font-family: "Material Symbols Outlined", var(--uca-typeface-sans, system-ui, sans-serif); font-variation-settings: "FILL" 0, "wght" 400, "GRAD" 0, "opsz" 24; font-size: 1.375rem; line-height: 1; display: inline-flex; align-items: center; justify-content: center; user-select: none; flex-shrink: 0; }',
  'ext-uca-status, ext-uca-chip, button[id] { white-space: nowrap; flex-shrink: 0; height: fit-content; align-self: center; }',
  'button[id] { background-image: linear-gradient(135deg, #1E325C 0%, #14213D 60%, #0E172B 100%); color: #FFFFFF !important; font-weight: 600; letter-spacing: 0.01em; padding-block: 0.75rem !important; box-shadow: 0 8px 22px -4px rgba(20, 33, 61, 0.38), 0 2px 6px rgba(20, 33, 61, 0.16); border: 1px solid rgba(255, 255, 255, 0.18) !important; }',
  'button[id]:not(:disabled) { cursor: pointer; transition: filter 0.18s ease, transform 0.15s ease, box-shadow 0.18s ease, opacity 0.18s ease; }',
  'button[id]:not(:disabled):hover { filter: brightness(1.12); transform: translateY(-1px); box-shadow: 0 12px 28px -4px rgba(20, 33, 61, 0.48), 0 4px 10px rgba(20, 33, 61, 0.20); }',
  'button[id]:not(:disabled):active { transform: translateY(0); filter: brightness(0.96); }',
  'button[id]:disabled { background-image: linear-gradient(135deg, #253B6B 0%, #14213D 100%); color: #FAF8F5 !important; opacity: 0.78; box-shadow: 0 4px 14px -4px rgba(20, 33, 61, 0.22); }',
  'input:focus-visible, button:focus-visible, select:focus-visible, textarea:focus-visible, a:focus-visible { outline: auto; }',
  'input:disabled, button:disabled, select:disabled, textarea:disabled { cursor: not-allowed; }',
].join(' ');

export const TOKEN_VARIABLES: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(DESIGN_TOKENS).flatMap(([
    category,
    group,
  ]) => Object.entries(group)
    .filter(([
      name,
    ]) => !name.startsWith('$'))
    .map(([
      name,
      token,
    ]) => [
      `${category}:${name}`,
      `var(--uca-${category}-${name}, ${String((token as DesignToken<string | number>).$value)})`,
    ])),
);

export const TOKENS_STYLESHEET = `:root { ${DESIGN_READY_PROPERTY}: 1; ${Object.entries(DESIGN_TOKENS).flatMap(([
  category,
  group,
]) => Object.entries(group)
  .filter(([
    name,
  ]) => !name.startsWith('$'))
  .map(([
    name,
    token,
  ]) => `--uca-${category}-${name}: ${String((token as DesignToken<string | number>).$value)};`)).join(' ')} } ${BASE_STYLES}`;

