import { Capability, type Disposition, type Signal } from '@christian-marino-alvarez/uca-core';
import { bodySchema, browserContextSchema, detectPayloadSchema, type Body, type BrowserContext } from './schema.mts';
import { DataType, SignalType } from './types.mts';
/** Solo documentos con DOM: popup, página de extensión o content script. */
export class Browser extends Capability<Body> {
  static readonly __ID__: string = 'browser';
  static readonly AIM: string = 'Detectar el entorno de la página';
  static override disposition: Disposition<Body> = {
    aim: { description: Browser.AIM, body: {} }, reactTo: [SignalType.DETECT],
    inputs: [{ signal: SignalType.DETECT, type: DataType.DETECT_PAYLOAD, schema: detectPayloadSchema,
      description: 'Solicitar snapshot del navegador', handler: Browser.prototype.handleDetect }],
    outputs: [{ signal: SignalType.DETECTED, type: DataType.CONTEXT, schema: browserContextSchema,
      description: 'Snapshot del navegador' }],
  };
  constructor(id = Browser.__ID__) { super(id); }

  protected attachNetworkListeners(): void {}

  private handleDetect(_signal: Signal): void {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return;
    this.pulse(SignalType.DETECTED, Browser.detect());
  }
  private static parseOsMeta(ua: string): { osName: string; osVersion?: string } {
    return ua.includes('Mac OS X')
      ? { osName: 'macOS', osVersion: ua.split('Mac OS X ')[1]?.split(')')[0]?.replace(/_/g, '.') }
      : ua.includes('Windows NT')
        ? { osName: 'Windows', osVersion: ua.split('Windows NT ')[1]?.split(';')[0] }
        : ua.includes('Android')
          ? { osName: 'Android', osVersion: ua.split('Android ')[1]?.split(';')[0] }
          : ua.includes('Linux')
            ? { osName: 'Linux' }
            : { osName: 'Other' };
  }

  static detect(): BrowserContext {
    const visual = window.visualViewport;
    const ua = navigator.userAgent;
    const isEdge = ua.includes('Edg/');
    const isChrome = !isEdge && ua.includes('Chrome/');
    const isSafari = !isEdge && !isChrome && ua.includes('Safari/');
    const isFirefox = !isEdge && !isChrome && !isSafari && ua.includes('Firefox/');
    const browserName = isEdge
      ? 'Edge'
      : isChrome
        ? 'Chrome'
        : isSafari
          ? 'Safari'
          : isFirefox
            ? 'Firefox'
            : 'Other';
    const browserVersion = isEdge
      ? (ua.split('Edg/')[1]?.split(' ')[0] ?? '0')
      : isChrome
        ? (ua.split('Chrome/')[1]?.split(' ')[0] ?? '0')
        : isSafari
          ? (ua.split('Version/')[1]?.split(' ')[0] ?? '0')
          : isFirefox
            ? (ua.split('Firefox/')[1]?.split(' ')[0] ?? '0')
            : '0';
    const majorVersion = browserVersion.split('.')[0] ?? '0';
    const { osName, osVersion } = Browser.parseOsMeta(ua);
    const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
    const deviceType = isMobile ? (/iPad|tablet/i.test(ua) ? 'tablet' : 'mobile') : 'desktop';

    return {
      online: navigator.onLine,
      userAgent: {
        raw: ua,
        browser: { name: browserName, version: browserVersion, major: majorVersion },
        os: { name: osName, version: osVersion },
        device: { type: deviceType as any, mobile: isMobile },
        engine: { name: 'Blink', version: browserVersion },
      },
      navigator: {
        language: navigator.language,
        languages: [...navigator.languages],
        online: navigator.onLine,
        userAgent: navigator.userAgent,
        platform: navigator.platform,
        cookieEnabled: navigator.cookieEnabled,
        hardwareConcurrency: navigator.hardwareConcurrency,
        maxTouchPoints: navigator.maxTouchPoints,
      },
      window: {
        innerWidth: window.innerWidth,
        innerHeight: window.innerHeight,
        outerWidth: window.outerWidth,
        outerHeight: window.outerHeight,
        devicePixelRatio: window.devicePixelRatio,
        scrollX: window.scrollX,
        scrollY: window.scrollY,
      },
      viewport: {
        width: visual?.width ?? window.innerWidth,
        height: visual?.height ?? window.innerHeight,
        scale: visual?.scale ?? 1,
      },
      location: {
        href: location.href,
        origin: location.origin,
        pathname: location.pathname,
        hostname: location.hostname,
      },
    };
  }
}
export { bodySchema, browserContextSchema, detectPayloadSchema } from './schema.mts';
export { DataType, SignalType } from './types.mts';

