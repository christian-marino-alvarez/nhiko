import {
  Capability,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import {
  AIM,
  BASE_STYLES,
  DESIGN_READY_PROPERTY,
  DESIGN_TOKENS,
  ELASTIC_DECLARATIONS,
  GOOGLE_FONTS_LINK_ID,
  GOOGLE_FONTS_STYLESHEET_URL,
  IDENTIFIED_DESCENDANT_SELECTOR,
  PROPERTY_MAPPINGS,
  STYLE_PREFIX,
  TOKENS_STYLE_ID,
  __ID__,
} from '../constants.mts';
import {
  appliedResultSchema,
  applyPayloadSchema,
  errorSchema,
  mountedResultSchema,
  mountPayloadSchema,
  removedResultSchema,
  removePayloadSchema,
  resolvedResultSchema,
  resolvePayloadSchema,
} from '../schema.mts';
import {
  DataType,
  SignalType,
  type ApplyPayload,
  type Body,
  type DesignToken,
  type Qualities,
  type RemovePayload,
  type ResolvePayload,
} from '../types.mts';

export class Css extends Capability<Body> {
  public static readonly __ID__: string = __ID__;
  public static readonly AIM: string = AIM;

  private static readonly TOKEN_VARIABLES: Readonly<Record<string, string>> =
    Object.fromEntries(
      Object.entries(DESIGN_TOKENS).flatMap(([category, group]) =>
        Object.entries(group)
          .filter(([name]) => !name.startsWith('$'))
          .map(([name, token]) => [
            `${category}:${name}`,
            `var(--uca-${category}-${name}, ${String((token as DesignToken<string | number>).$value)})`,
          ]),
      ),
    );

  private static readonly TOKENS_STYLESHEET: string = `:root { ${DESIGN_READY_PROPERTY}: 1; ${Object.entries(
    DESIGN_TOKENS,
  )
    .flatMap(([category, group]) =>
      Object.entries(group)
        .filter(([name]) => !name.startsWith('$'))
        .map(
          ([name, token]) =>
            `--uca-${category}-${name}: ${String((token as DesignToken<string | number>).$value)};`,
        ),
    )
    .join(' ')} } ${BASE_STYLES}`;

  public static override disposition: Disposition<Body> = {
    aim: {
      description: Css.AIM,
      body: {},
    },
    reactTo: Css.resolveReactTo(),
    inputs: [
      {
        signal: SignalType.MOUNT,
        type: DataType.MOUNT_PAYLOAD,
        schema: mountPayloadSchema,
        description:
          'Montar la hoja raíz de tokens de diseño y reglas base en el documento',
        handler: Css.prototype.handleMount,
      },
      {
        signal: SignalType.RESOLVE,
        type: DataType.RESOLVE_PAYLOAD,
        schema: resolvePayloadSchema,
        description:
          'Traducir cualidades de dominio del elemento a declaraciones y regla CSS',
        handler: Css.prototype.handleResolve,
      },
      {
        signal: SignalType.APPLY,
        type: DataType.APPLY_PAYLOAD,
        schema: applyPayloadSchema,
        description:
          'Aplicar la regla de estilo CSS resuelta al elemento en el DOM',
        handler: Css.prototype.handleApply,
      },
      {
        signal: SignalType.REMOVE,
        type: DataType.REMOVE_PAYLOAD,
        schema: removePayloadSchema,
        description:
          'Retirar las reglas de estilo acotadas del elemento y sus descendientes',
        handler: Css.prototype.handleRemove,
      },
    ],
    outputs: [
      {
        signal: SignalType.MOUNTED,
        type: DataType.MOUNTED_RESULT,
        schema: mountedResultSchema,
        description:
          'Confirmación de hoja raíz de tokens de diseño montada en el documento',
      },
      {
        signal: SignalType.RESOLVED,
        type: DataType.RESOLVED_RESULT,
        schema: resolvedResultSchema,
        description:
          'Cualidades de dominio traducidas a declaraciones y regla CSS',
      },
      {
        signal: SignalType.APPLIED,
        type: DataType.APPLIED_RESULT,
        schema: appliedResultSchema,
        description:
          'Confirmación de regla de estilo CSS aplicada al elemento en el DOM',
      },
      {
        signal: SignalType.REMOVED,
        type: DataType.REMOVED_RESULT,
        schema: removedResultSchema,
        description:
          'Confirmación de reglas de estilo CSS retiradas del elemento',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR,
        schema: errorSchema,
        description: 'Notificación de error durante la operación de estilo CSS',
      },
    ],
  };

  private static resolveReactTo(): string[] {
    return typeof document === 'undefined'
      ? []
      : [
          SignalType.MOUNT,
          SignalType.RESOLVE,
          SignalType.APPLY,
          SignalType.REMOVE,
        ];
  }

  public constructor(id: string = __ID__) {
    super(id);
  }

  private handleMount(_signal: Signal): void {
    const existing = document.getElementById(
      TOKENS_STYLE_ID,
    ) as HTMLStyleElement | null;
    if (existing?.sheet) {
      this.pulse(SignalType.MOUNTED, {
        mounted: true,
      });
    } else {
      this.mountTokensStyle(existing);
    }
  }

  private handleResolve(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      elementId,
      qualities,
    } = this.extractPayload<ResolvePayload>(value) ?? {};
    if (elementId && qualities) {
      const declarations = this.resolveDeclarations(qualities);
      const cssText = this.formatCssRule(elementId, declarations);
      this.pulse(SignalType.RESOLVED, {
        cssText,
        declarations,
        elementId,
      });
    }
  }

  private handleApply(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      cssText,
      declarations = {},
      elementId,
    } = this.extractPayload<ApplyPayload>(value) ?? {};
    if (elementId && cssText) {
      this.mountElementStyle(elementId, cssText, declarations);
    }
  }

  private handleRemove(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      elementId,
    } = this.extractPayload<RemovePayload>(value) ?? {};
    if (elementId) {
      this.unmountElementStyles(elementId);
      this.pulse(SignalType.REMOVED, {
        elementId,
        removed: true,
      });
    }
  }

  private resolveDeclarations(qualities: Qualities): Record<string, string> {
    const {
      alignment,
      direction,
      distribution,
      division,
      flex,
      gap,
      wrap,
    } = qualities;
    const isFlex = Boolean(
      direction || alignment || distribution || wrap || gap,
    );
    const isElastic = Boolean(flex || isFlex || division);
    const mapped = this.mapQualityDeclarations(qualities, division);
    return {
      'box-sizing': 'border-box',
      ...(isFlex && {
        display: 'flex',
      }),
      ...(division && {
        display: 'grid',
        'grid-auto-rows': 'minmax(0, 1fr)',
      }),
      ...(isElastic && ELASTIC_DECLARATIONS),
      ...mapped,
    };
  }

  private mapQualityDeclarations(
    qualities: Qualities,
    division?: Qualities['division'],
  ): Record<string, string> {
    const entries = PROPERTY_MAPPINGS.filter(
      ([quality]) =>
        qualities[quality] !== undefined &&
        !(division && (quality === 'direction' || quality === 'wrap')),
    ).map(([quality, group, property]) => [
      property,
      Css.TOKEN_VARIABLES[`${group}:${String(qualities[quality])}`] ??
        String(qualities[quality]),
    ]);
    return Object.fromEntries(entries);
  }

  private formatCssRule(
    elementId: string,
    declarations: Record<string, string>,
  ): string {
    const isRootTag = elementId === 'body' || elementId === 'html';
    const selector = isRootTag ? elementId : `[id="${elementId}"]`;
    const rules = Object.entries(declarations)
      .map(([property, value]) => `${property}: ${value};`)
      .join(' ');
    return `${selector} { ${rules} }`;
  }

  private mountTokensStyle(existing: HTMLStyleElement | null): void {
    if (!document.getElementById(GOOGLE_FONTS_LINK_ID)) {
      const fontLink = document.createElement('link');
      fontLink.id = GOOGLE_FONTS_LINK_ID;
      fontLink.rel = 'stylesheet';
      fontLink.href = GOOGLE_FONTS_STYLESHEET_URL;
      document.head.prepend(fontLink);
    }
    const style = existing ?? document.createElement('style');
    style.id = TOKENS_STYLE_ID;
    style.textContent = Css.TOKENS_STYLESHEET;
    if (!existing) {
      document.head.prepend(style);
    }
    this.pulse(SignalType.MOUNTED, {
      mounted: true,
    });
  }

  private mountElementStyle(
    elementId: string,
    cssText: string,
    declarations: Record<string, string>,
  ): void {
    const styleId = `${STYLE_PREFIX}${elementId}`;
    const existing = document.getElementById(styleId) as HTMLStyleElement | null;
    if (existing) {
      if (existing.textContent !== cssText) {
        existing.textContent = cssText;
      }
    } else {
      const style = document.createElement('style');
      style.id = styleId;
      style.textContent = cssText;
      document.head.appendChild(style);
    }
    this.pulse(SignalType.APPLIED, {
      declarations,
      elementId,
    });
  }

  private unmountElementStyles(elementId: string): void {
    const element = document.getElementById(elementId);
    const nodes =
      element?.querySelectorAll(IDENTIFIED_DESCENDANT_SELECTOR) ?? [];
    const descendants = Array.from(nodes, ({ id }) => id);
    const styles = document.querySelectorAll(`style[id^="${STYLE_PREFIX}"]`);
    styles.forEach((style) => {
      const targetId = style.id.slice(STYLE_PREFIX.length);
      const isTarget = targetId === elementId || descendants.includes(targetId);
      const targetElement = document.getElementById(targetId);
      const isOrphan =
        targetId !== 'body' && targetId !== 'html' && !targetElement;
      if (isTarget || isOrphan) {
        style.remove();
      }
    });
  }
}

