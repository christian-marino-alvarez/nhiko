import {
  Capability,
  type Disposition,
  type Signal,
} from '@extensio/uca/core';
import {
  __ID__,
  AIM,
  BREAKPOINT_QUERIES,
  BROWSER_SIGNATURES,
  CHANGE_SETTLE_MS,
  DEFAULT_LANGUAGE,
  DEFAULT_LOCALE,
  DEFAULT_NAVIGATOR,
  DEFAULT_SCREEN,
  DEFAULT_VIEWPORT,
} from './constants.mts';
import {
  browserContextSchema,
  destroyedResultSchema,
  destroyPayloadSchema,
  detectPayloadSchema,
} from './schema.mts';
import {
  DataType,
  SignalType,
  type Body,
  type BrowserContext,
  type NavigatorContext,
  type ScreenContext,
  type ViewportContext,
} from './types.mts';

export class Browser extends Capability<Body> {
  public static readonly __ID__: string = __ID__;
  public static readonly AIM: string = AIM;

  public static override disposition: Disposition<Body> = {
    aim: {
      description: Browser.AIM,
      body: {},
    },
    reactTo: [
      SignalType.DETECT,
      SignalType.DESTROY,
    ],
    inputs: [
      {
        signal: SignalType.DETECT,
        type: DataType.DETECT_PAYLOAD,
        schema: detectPayloadSchema,
        description:
          'Solicitar captura actualizada del contexto de navegador, idioma preferido y viewport',
        handler: Browser.prototype.handleDetect,
      },
      {
        signal: SignalType.DESTROY,
        type: DataType.DESTROY_PAYLOAD,
        schema: destroyPayloadSchema,
        description:
          'Desvincular escuchadores de ventana y finalizar la sesión de observación',
        handler: Browser.prototype.handleDestroy,
      },
    ],
    outputs: [
      {
        signal: SignalType.DETECTED,
        type: DataType.CONTEXT,
        schema: browserContextSchema,
        description:
          'Contexto inicial o bajo demanda del navegador, idioma, viewport y pantalla',
      },
      {
        signal: SignalType.CHANGED,
        type: DataType.CONTEXT,
        schema: browserContextSchema,
        description:
          'Contexto actualizado del navegador tras cambio de tamaño, orientación o idioma',
      },
      {
        signal: SignalType.DESTROYED,
        type: DataType.DESTROYED_RESULT,
        schema: destroyedResultSchema,
        description:
          'Confirmación de desvinculación de los escuchadores de ventana',
      },
    ],
  };

  private mediaQueries: MediaQueryList[] = [];
  private mediaListener?: () => void;
  private changeTimer?: ReturnType<typeof setTimeout>;

  public constructor(id: string = __ID__) {
    super(id);
  }

  public override denervate(): void {
    this.unbindWindowListeners();
    super.denervate();
  }

  private handleDetect(_signal: Signal): void {
    const context = this.captureContext();
    this.bindWindowListeners(context);
    this.pulse(SignalType.DETECTED, context);
  }

  private handleDestroy(_signal: Signal): void {
    this.unbindWindowListeners();
    this.pulse(SignalType.DESTROYED, {
      destroyed: true,
    });
  }

  private createMediaListener(initialContext: BrowserContext): () => void {
    let previousContext = JSON.stringify(initialContext);
    return () => {
      const context = this.captureContext();
      const serialized = JSON.stringify(context);
      if (serialized !== previousContext) {
        previousContext = serialized;
        this.scheduleChanged(context);
      }
    };
  }

  private scheduleChanged(context: BrowserContext): void {
    clearTimeout(this.changeTimer);
    this.changeTimer = setTimeout(() => {
      this.changeTimer = undefined;
      this.pulse(SignalType.CHANGED, context);
    }, CHANGE_SETTLE_MS);
  }

  private subscribeMediaQueries(): void {
    this.mediaQueries = BREAKPOINT_QUERIES.map((query) =>
      window.matchMedia?.(query),
    ).filter(Boolean) as MediaQueryList[];
    this.mediaQueries.forEach((mediaQuery) => {
      mediaQuery.addEventListener('change', this.mediaListener!);
    });
  }

  private bindWindowListeners(initialContext: BrowserContext): void {
    if (typeof window === 'undefined' || this.mediaListener) {
      return;
    }
    this.mediaListener = this.createMediaListener(initialContext);
    this.subscribeMediaQueries();
    window.addEventListener('languagechange', this.mediaListener);
  }

  private unbindWindowListeners(): void {
    clearTimeout(this.changeTimer);
    this.changeTimer = undefined;
    if (!this.mediaListener) {
      return;
    }
    this.mediaQueries.forEach((mediaQuery) => {
      mediaQuery.removeEventListener('change', this.mediaListener!);
    });
    if (typeof window !== 'undefined') {
      window.removeEventListener('languagechange', this.mediaListener);
    }
    this.mediaQueries = [];
    this.mediaListener = undefined;
  }

  private captureContext(): BrowserContext {
    const viewport = this.captureViewport();
    const screen = this.captureScreen();
    const browser = this.captureNavigator();
    return {
      browser,
      screen,
      viewport,
    };
  }

  private captureViewport(): ViewportContext {
    if (typeof window === 'undefined') {
      return DEFAULT_VIEWPORT;
    }
    const {
      innerHeight: height,
      innerWidth: width,
    } = window;
    return {
      height,
      width,
    };
  }

  private captureScreen(): ScreenContext {
    if (typeof window === 'undefined' || typeof screen === 'undefined') {
      return DEFAULT_SCREEN;
    }
    const {
      availHeight,
      availWidth,
      colorDepth,
      height,
      orientation,
      width,
    } = screen;
    const {
      devicePixelRatio: pixelRatio = 1,
    } = window;
    const orientationType =
      orientation?.type ??
      (width > height ? 'landscape-primary' : 'portrait-primary');
    return {
      availHeight,
      availWidth,
      colorDepth,
      height,
      orientation: orientationType,
      pixelRatio,
      width,
    };
  }

  private captureNavigator(): NavigatorContext {
    if (typeof navigator === 'undefined') {
      return DEFAULT_NAVIGATOR;
    }
    const {
      language = DEFAULT_LANGUAGE,
      languages = [DEFAULT_LANGUAGE],
      maxTouchPoints = 0,
      onLine = true,
      userAgent = '',
    } = navigator;
    const [locale = DEFAULT_LOCALE] = language.toLowerCase().split(/[-_]/);
    return {
      colorScheme: this.resolveThemePreference(),
      language,
      languages: languages.length ? [...languages] : [language],
      locale,
      maxTouchPoints,
      online: onLine,
      platform: this.resolvePlatform(),
      reducedMotion: this.resolveReducedMotion(),
      touch: maxTouchPoints > 0,
      type: this.detectBrowserType(userAgent),
      userAgent,
      writingDirection: this.resolveWritingDirection(),
    };
  }

  private resolveThemePreference(): 'dark' | 'light' {
    if (typeof window === 'undefined' || !window.matchMedia) {
      return 'dark';
    }
    const {
      matches,
    } = window.matchMedia('(prefers-color-scheme: dark)');
    return matches ? 'dark' : 'light';
  }

  private resolveReducedMotion(): boolean {
    if (typeof window === 'undefined' || !window.matchMedia) {
      return false;
    }
    const {
      matches,
    } = window.matchMedia('(prefers-reduced-motion: reduce)');
    return matches;
  }

  private resolveWritingDirection(): 'ltr' | 'rtl' {
    if (typeof document === 'undefined') {
      return 'ltr';
    }
    const {
      documentElement,
    } = document;
    const {
      dir,
    } = documentElement;
    return dir === 'rtl' ? 'rtl' : 'ltr';
  }

  private resolvePlatform(): string {
    const nav = navigator as unknown as {
      userAgentData?: { platform?: string };
      platform?: string;
    };
    const {
      platform: legacyPlatform,
      userAgentData,
    } = nav ?? {};
    const {
      platform: clientPlatform,
    } = userAgentData ?? {};
    return clientPlatform || legacyPlatform || 'unknown';
  }

  private detectBrowserType(userAgent: string): string {
    const lower = userAgent.toLowerCase();
    const matched = BROWSER_SIGNATURES.find(([key]) => lower.includes(key));
    return matched ? matched[1] : 'Unknown';
  }
}

