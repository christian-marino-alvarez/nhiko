import {
  Capability,
  type Disposition,
  type Signal,
} from '@extensio/uca/core';
import {
  __ID__,
  AIM,
  DEFAULT_LANGUAGE,
  DEFAULT_LOCALE,
  DEFAULT_SESSION_SNAPSHOT,
  FORBIDDEN_USER_NAME,
  INACTIVITY_GREETING_RESET_MS,
  SESSION_HISTORY_MAX_TURNS,
  SESSION_HISTORY_STORAGE_KEY,
  SESSION_SNAPSHOT_STORAGE_KEY,
  SUMMARIZER_IDLE_DEBOUNCE_MS,
  SUMMARIZER_SHARED_CONTEXT,
  SUPPORTED_SUMMARIZER_LANGUAGES,
  type SupportedSummarizerLanguage,
} from './constants.mts';
import {
  bodySchema,
  errorPayloadSchema,
  getPayloadSchema,
  sessionSnapshotSchema,
  statePayloadSchema,
  updatePayloadSchema,
} from './schema.mts';
import {
  DataType,
  SignalType,
  type Body,
  type FavoritePage,
  type GetPayload,
  type HousingRequirement,
  type SessionSnapshot,
  type UpdatePayload,
} from './types.mts';

interface ChromeSummarizerInstance {
  summarize: (
    input: string,
    options?: { readonly context?: string },
  ) => Promise<string>;
  destroy?: () => void;
}

interface ChromeSummarizerFactory {
  availability?: (options?: Record<string, unknown>) => Promise<string>;
  create: (options?: {
    readonly type?: 'tldr' | 'key-points' | 'teaser' | 'headline';
    readonly format?: 'plain-text' | 'markdown';
    readonly length?: 'short' | 'medium' | 'long';
    readonly sharedContext?: string;
    readonly expectedInputLanguages?: readonly SupportedSummarizerLanguage[];
    readonly expectedContextLanguages?: readonly SupportedSummarizerLanguage[];
    readonly outputLanguage?: SupportedSummarizerLanguage;
  }) => Promise<ChromeSummarizerInstance>;
}

interface ChromeLocalStorageArea {
  set?: (items: Record<string, unknown>) => Promise<void> | void;
}

export class Session extends Capability<Body> {
  public static readonly __ID__: string = __ID__;
  public static readonly AIM: string = AIM;

  public static override disposition: Disposition<Body> = {
    aim: {
      description: Session.AIM,
      body: {
        inactivityTimeoutMs: INACTIVITY_GREETING_RESET_MS,
        language: DEFAULT_LANGUAGE,
        storageKey: SESSION_SNAPSHOT_STORAGE_KEY,
      },
    },
    reactTo: [SignalType.GET, SignalType.UPDATE],
    inputs: [
      {
        signal: SignalType.GET,
        type: DataType.GET_PAYLOAD,
        schema: getPayloadSchema,
        description:
          'Recuperar y validar el SessionSnapshot persistido en localStorage evaluando la expiración temporal de saludo',
        handler: Session.prototype.handleGet,
      },
      {
        signal: SignalType.UPDATE,
        type: DataType.UPDATE_PAYLOAD,
        schema: updatePayloadSchema,
        description:
          'Fusionar incrementalmente snapshotUpdated y lastIteration en el SessionSnapshot, persistir en localStorage, reiniciar el timer de 15 minutos y programar la síntesis de resumen con Summarizer API',
        handler: Session.prototype.handleUpdate,
      },
    ],
    outputs: [
      {
        signal: SignalType.STATE,
        type: DataType.STATE_PAYLOAD,
        schema: statePayloadSchema,
        description:
          'Emitir el SessionSnapshot hidratado al iniciar o consultar la sesión',
      },
      {
        signal: SignalType.UPDATED,
        type: DataType.STATE_PAYLOAD,
        schema: statePayloadSchema,
        description:
          'Emitir el SessionSnapshot actualizado tras aplicar los cambios de una iteración o resumen',
      },
      {
        signal: SignalType.EXPIRED,
        type: DataType.STATE_PAYLOAD,
        schema: statePayloadSchema,
        description:
          'Notificar que han transcurrido 15 minutos sin actividad y saludo.value ha pasado a false',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_PAYLOAD,
        schema: errorPayloadSchema,
        description: 'Notificar un error en la gestión del SessionSnapshot',
      },
    ],
  };

  private snapshot: SessionSnapshot = {
    ...DEFAULT_SESSION_SNAPSHOT,
    language: DEFAULT_LANGUAGE,
  };
  private greetingInactivityTimer?: ReturnType<typeof setTimeout>;
  private summarizerIdleTimer?: ReturnType<typeof setTimeout>;
  private summarizerLanguage?: SupportedSummarizerLanguage;
  private summarizerPromise?: Promise<ChromeSummarizerInstance | undefined>;

  public constructor(id: string = __ID__) {
    super(id);
  }

  private static isOffscreenScope(): boolean {
    return (
      typeof document !== 'undefined' &&
      Boolean(globalThis.location?.pathname?.endsWith('/engine/offscreen.html'))
    );
  }

  private static resolveChromeLocalStorage():
    | ChromeLocalStorageArea
    | undefined {
    const scope = globalThis as unknown as {
      readonly chrome?: {
        readonly storage?: {
          readonly local?: ChromeLocalStorageArea;
        };
      };
    };
    return scope.chrome?.storage?.local;
  }

  private static resolveSummarizerFactory():
    | ChromeSummarizerFactory
    | undefined {
    const scope = globalThis as unknown as {
      readonly Summarizer?: ChromeSummarizerFactory;
      readonly ai?: {
        readonly summarizer?: ChromeSummarizerFactory;
      };
    };
    return scope.Summarizer ?? scope.ai?.summarizer;
  }

  private static isMeaningfulRequirement(item: HousingRequirement): boolean {
    return Boolean(
      item.operacion ||
        item.zona?.trim() ||
        item.provincia?.trim() ||
        item.barrio?.trim() ||
        (item.tiposVivienda && item.tiposVivienda.length > 0) ||
        typeof item.metros === 'number' ||
        typeof item.numeroHabitaciones === 'number' ||
        typeof item.numeroBanos === 'number' ||
        typeof item.presupuestoMax === 'number' ||
        typeof item.presupuestoMin === 'number' ||
        item.estado ||
        (item.extras && item.extras.length > 0),
    );
  }

  private static mergeRequirements(
    current: readonly HousingRequirement[],
    incoming?: readonly HousingRequirement[],
  ): HousingRequirement[] {
    const merged: HousingRequirement[] = [...current];
    if (incoming && incoming.length > 0) {
      for (const item of incoming) {
        if (Session.isMeaningfulRequirement(item)) {
          let matchIndex = merged.findIndex(
            (existing) =>
              (item.zona &&
                existing.zona &&
                existing.zona.toLowerCase() === item.zona.toLowerCase()) ||
              (item.provincia &&
                existing.provincia &&
                existing.provincia.toLowerCase() ===
                  item.provincia.toLowerCase() &&
                (!item.zona || !existing.zona)) ||
              (item.zona && !existing.zona),
          );
          if (
            matchIndex < 0 &&
            !item.zona &&
            !item.provincia &&
            merged.length >= 1
          ) {
            matchIndex = merged.length - 1;
          }
          if (matchIndex >= 0) {
            const existing = merged[matchIndex];
            if (existing) {
              merged[matchIndex] = {
                ...existing,
                ...item,
                ...(item.tiposVivienda && item.tiposVivienda.length > 0
                  ? {
                      tiposVivienda: [
                        ...new Set([
                          ...(existing.tiposVivienda ?? []),
                          ...item.tiposVivienda,
                        ]),
                      ],
                    }
                  : existing.tiposVivienda
                    ? { tiposVivienda: existing.tiposVivienda }
                    : {}),
                ...(item.extras && item.extras.length > 0
                  ? {
                      extras: [
                        ...new Set([
                          ...(existing.extras ?? []),
                          ...item.extras,
                        ]),
                      ],
                    }
                  : existing.extras
                    ? { extras: existing.extras }
                    : {}),
              };
            }
          } else {
            merged.push(item);
          }
        }
      }
    }
    return merged;
  }

  private static mergeFavoritePages(
    current: readonly FavoritePage[],
    incoming?: readonly FavoritePage[],
  ): FavoritePage[] {
    const merged: FavoritePage[] = [...current];
    if (incoming && incoming.length > 0) {
      for (const page of incoming) {
        const matchIndex = merged.findIndex(
          (existing) => existing.url === page.url,
        );
        if (matchIndex >= 0) {
          const existing = merged[matchIndex];
          if (existing) {
            merged[matchIndex] = {
              ...existing,
              ...page,
            };
          }
        } else {
          merged.push(page);
        }
      }
    }
    return merged;
  }

  private static buildSnapshotDigestInput(snapshot: SessionSnapshot): string {
    const parts: string[] = [];
    if (snapshot.userName) {
      parts.push(`Participante: ${snapshot.userName}`);
    }
    parts.push(
      `Presentación realizada: ${snapshot.presentacion ? 'sí' : 'no'}`,
    );
    parts.push(`Saludo activo: ${snapshot.saludo.value ? 'sí' : 'no'}`);
    if (snapshot.requisitos.length > 0) {
      parts.push(`Requisitos: ${JSON.stringify(snapshot.requisitos)}`);
    }
    if (snapshot.paginasFavoritas.length > 0) {
      parts.push(
        `Páginas favoritas: ${JSON.stringify(snapshot.paginasFavoritas)}`,
      );
    }
    if (snapshot.resumen) {
      parts.push(`Resumen previo: ${snapshot.resumen}`);
    }
    if (snapshot.lastIteration) {
      parts.push(
        `Última iteración -> Usuario: "${snapshot.lastIteration.userText ?? ''}" | Nhiko: "${snapshot.lastIteration.speakText}"`,
      );
    }
    return parts.join('\n');
  }

  protected override onInnervated(): void {
    if (Session.isOffscreenScope()) {
      this.snapshot = this.readSnapshotFromStorage(this.body?.language);
      this.scheduleGreetingInactivityTimer();
      queueMicrotask(() => {
        if (this.target) {
          this.pulse(SignalType.STATE, {
            snapshot: this.snapshot,
          });
        }
      });
    }
  }

  private resolveStorageKey(): string {
    return this.body?.storageKey?.trim() || SESSION_SNAPSHOT_STORAGE_KEY;
  }

  private resolveInactivityTimeoutMs(): number {
    const configured = this.body?.inactivityTimeoutMs;
    return typeof configured === 'number' && configured > 0
      ? configured
      : INACTIVITY_GREETING_RESET_MS;
  }

  private readSnapshotFromStorage(preferredLanguage?: string): SessionSnapshot {
    const storageKey = this.resolveStorageKey();
    const timeoutMs = this.resolveInactivityTimeoutMs();
    const detectedLanguage =
      preferredLanguage?.trim() ||
      this.body?.language?.trim() ||
      DEFAULT_LANGUAGE;
    let resolved: SessionSnapshot = {
      ...DEFAULT_SESSION_SNAPSHOT,
      language: detectedLanguage,
    };
    try {
      const raw = globalThis.localStorage?.getItem(storageKey);
      if (raw) {
        const parsedJson: unknown = JSON.parse(raw);
        const parsed = sessionSnapshotSchema.safeParse(parsedJson);
        if (parsed.success) {
          const stored = parsed.data;
          const now = Date.now();
          const saludoExpired =
            stored.saludo.value &&
            (!stored.saludo.time || now - stored.saludo.time >= timeoutMs);
          const resolvedLanguage =
            preferredLanguage?.trim() ||
            stored.language?.trim() ||
            detectedLanguage;
          resolved = saludoExpired
            ? {
                ...stored,
                language: resolvedLanguage,
                saludo: {
                  ...(stored.saludo.time !== undefined
                    ? { time: stored.saludo.time }
                    : {}),
                  value: false,
                },
              }
            : {
                ...stored,
                language: resolvedLanguage,
              };
          if (saludoExpired || stored.language !== resolvedLanguage) {
            this.persistSnapshotToStorage(resolved);
          }
        }
      }
    } catch {
      resolved = {
        ...DEFAULT_SESSION_SNAPSHOT,
        language: detectedLanguage,
      };
    }
    return resolved;
  }

  private appendTurnToHistory(turn: {
    readonly speakText: string;
    readonly timestamp: number;
    readonly userText?: string;
  }): void {
    try {
      const raw = globalThis.localStorage?.getItem(
        SESSION_HISTORY_STORAGE_KEY,
      );
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      const previous = Array.isArray(parsed) ? parsed : [];
      const next = [...previous, turn].slice(-SESSION_HISTORY_MAX_TURNS);
      globalThis.localStorage?.setItem(
        SESSION_HISTORY_STORAGE_KEY,
        JSON.stringify(next),
      );
    } catch {
      // Non-fatal if localStorage is unavailable
    }
  }

  private persistSnapshotToStorage(snapshot: SessionSnapshot): void {
    const storageKey = this.resolveStorageKey();
    try {
      globalThis.localStorage?.setItem(storageKey, JSON.stringify(snapshot));
    } catch {
      // Non-fatal if localStorage is unavailable
    }
    try {
      const chromeLocal = Session.resolveChromeLocalStorage();
      void chromeLocal?.set?.({
        [storageKey]: snapshot,
      });
    } catch {
      // Non-fatal if chrome.storage.local is unavailable
    }
  }

  private scheduleGreetingInactivityTimer(): void {
    if (this.greetingInactivityTimer) {
      clearTimeout(this.greetingInactivityTimer);
      this.greetingInactivityTimer = undefined;
    }
    if (this.snapshot.saludo.value) {
      const timeoutMs = this.resolveInactivityTimeoutMs();
      this.greetingInactivityTimer = setTimeout(() => {
        this.greetingInactivityTimer = undefined;
        this.snapshot = {
          ...this.snapshot,
          saludo: {
            ...(this.snapshot.saludo.time !== undefined
              ? { time: this.snapshot.saludo.time }
              : {}),
            value: false,
          },
        };
        this.persistSnapshotToStorage(this.snapshot);
        this.pulse(SignalType.EXPIRED, {
          snapshot: this.snapshot,
        });
      }, timeoutMs);
    }
  }

  private cancelPendingSummaryUpdate(): void {
    if (this.summarizerIdleTimer) {
      clearTimeout(this.summarizerIdleTimer);
      this.summarizerIdleTimer = undefined;
    }
  }

  private scheduleSnapshotSummaryUpdate(replyTo?: string): void {
    this.cancelPendingSummaryUpdate();
    this.summarizerIdleTimer = setTimeout(() => {
      this.summarizerIdleTimer = undefined;
      void this.updateSnapshotSummaryWithSummarizer(replyTo);
    }, SUMMARIZER_IDLE_DEBOUNCE_MS);
  }

  private async resolveSummarizer(
    outputLanguage: SupportedSummarizerLanguage,
  ): Promise<ChromeSummarizerInstance | undefined> {
    if (
      !this.summarizerPromise ||
      this.summarizerLanguage !== outputLanguage
    ) {
      const factory = Session.resolveSummarizerFactory();
      if (factory) {
        this.summarizerLanguage = outputLanguage;
        this.summarizerPromise = factory
          .create({
            expectedContextLanguages: [outputLanguage],
            expectedInputLanguages: [outputLanguage],
            format: 'plain-text',
            length: 'short',
            outputLanguage,
            sharedContext: SUMMARIZER_SHARED_CONTEXT,
            type: 'tldr',
          })
          .catch(() => {
            this.summarizerPromise = undefined;
            return undefined;
          });
      }
    }
    const instance = this.summarizerPromise
      ? await this.summarizerPromise
      : undefined;
    return instance;
  }

  private static sanitizeUserNameCandidate(
    candidate?: string,
  ): string | undefined {
    const cleaned = (candidate ?? '')
      .replace(/^(?:hola|soy|me\s+llamo|mi\s+nombre\s+es)\s+/i, '')
      .replace(/[.,!?;:¡¿"']/g, '')
      .trim();
    const lowered = cleaned.toLowerCase();
    const isForbidden =
      !cleaned ||
      lowered === FORBIDDEN_USER_NAME ||
      lowered === 'participante' ||
      lowered === 'usuario' ||
      lowered === 'desconocido' ||
      lowered === 'null' ||
      lowered === 'undefined';
    const normalized = isForbidden
      ? undefined
      : cleaned
          .split(/\s+/)
          .filter(Boolean)
          .map(
            (token) =>
              `${token.charAt(0).toUpperCase()}${token.slice(1).toLowerCase()}`,
          )
          .join(' ');
    return normalized;
  }

  private static resolveSummarizerOutputLanguage(
    language?: string,
  ): SupportedSummarizerLanguage {
    const normalized = language?.trim().toLowerCase() ?? DEFAULT_LOCALE;
    const locale = (normalized.split(/[-_]/)[0] ||
      DEFAULT_LOCALE) as SupportedSummarizerLanguage;
    return SUPPORTED_SUMMARIZER_LANGUAGES.includes(locale) ? locale : 'es';
  }

  private async updateSnapshotSummaryWithSummarizer(
    replyTo?: string,
  ): Promise<void> {
    const snapshotAtCall = this.snapshot;
    const timestampAtCall = snapshotAtCall.lastIteration?.timestamp;
    const outputLanguage = Session.resolveSummarizerOutputLanguage(
      snapshotAtCall.language,
    );
    const digestInput = Session.buildSnapshotDigestInput(snapshotAtCall);
    let summaryText = snapshotAtCall.resumen ?? '';
    try {
      const summarizer = await this.resolveSummarizer(outputLanguage);
      if (summarizer && digestInput.trim()) {
        const generated = await summarizer.summarize(digestInput, {
          context: SUMMARIZER_SHARED_CONTEXT,
        });
        if (generated.trim()) {
          summaryText = generated.trim();
        }
      }
    } catch {
      // Summarizer API unavailable: retain existing summary
    }
    const isSameTurn =
      this.snapshot.lastIteration?.timestamp === timestampAtCall;
    if (isSameTurn && summaryText && summaryText !== this.snapshot.resumen) {
      this.snapshot = {
        ...this.snapshot,
        resumen: summaryText,
      };
      this.persistSnapshotToStorage(this.snapshot);
      this.pulse(
        SignalType.UPDATED,
        {
          snapshot: this.snapshot,
        },
        replyTo,
      );
    }
  }

  private handleGet(signal: Signal): void {
    const {
      source: replyTo,
      value,
    } = signal;
    const payload = this.extractPayload<GetPayload>(value);
    this.snapshot = this.readSnapshotFromStorage(payload?.language);
    this.scheduleGreetingInactivityTimer();
    this.pulse(
      SignalType.STATE,
      {
        snapshot: this.snapshot,
      },
      replyTo,
    );
  }

  private handleUpdate(signal: Signal): void {
    const {
      source: replyTo,
      value,
    } = signal;
    const rawPayload = this.extractPayload<UpdatePayload>(value);
    const parsed = updatePayloadSchema.safeParse(rawPayload);
    if (!parsed.success) {
      this.pulse(
        SignalType.ERROR,
        {
          context: parsed.error.issues,
          error: 'Invalid session.update payload',
        },
        replyTo,
      );
    } else {
      const {
        isPresentation = false,
        language,
        snapshotUpdated,
        speakText,
        userText,
      } = parsed.data;
      const now = Date.now();
      const sanitizedUserName = Session.sanitizeUserNameCandidate(
        snapshotUpdated?.userName,
      );
      const validUserName = sanitizedUserName ?? this.snapshot.userName;
      const resolvedLanguage =
        snapshotUpdated?.language?.trim() ||
        language?.trim() ||
        this.snapshot.language ||
        this.body?.language?.trim() ||
        DEFAULT_LANGUAGE;
      const nextPresentacion = Boolean(
        this.snapshot.presentacion ||
          isPresentation ||
          snapshotUpdated?.presentacion === true ||
          speakText,
      );
      const nextSaludoValue = Boolean(
        this.snapshot.saludo.value ||
          isPresentation ||
          snapshotUpdated?.saludo === true ||
          speakText,
      );
      const nextSaludoTime = nextSaludoValue
        ? now
        : this.snapshot.saludo.time;

      const nextSnapshot: SessionSnapshot = {
        ...this.snapshot,
        language: resolvedLanguage,
        ...(validUserName ? { userName: validUserName } : {}),
        ...(speakText
          ? {
              lastIteration: {
                speakText,
                timestamp: now,
                ...(userText !== undefined ? { userText } : {}),
              },
            }
          : {}),
        paginasFavoritas: Session.mergeFavoritePages(
          this.snapshot.paginasFavoritas,
          snapshotUpdated?.paginasFavoritas,
        ),
        presentacion: nextPresentacion,
        requisitos: Session.mergeRequirements(
          this.snapshot.requisitos,
          snapshotUpdated?.requisitos,
        ),
        saludo: {
          ...(nextSaludoTime !== undefined ? { time: nextSaludoTime } : {}),
          value: nextSaludoValue,
        },
      };

      this.snapshot = nextSnapshot;
      this.persistSnapshotToStorage(nextSnapshot);
      if (!isPresentation && speakText) {
        this.appendTurnToHistory({
          speakText,
          timestamp: now,
          ...(userText !== undefined ? { userText } : {}),
        });
      }
      this.scheduleGreetingInactivityTimer();
      if (!isPresentation && speakText) {
        this.scheduleSnapshotSummaryUpdate(replyTo);
      }
      this.pulse(
        SignalType.UPDATED,
        {
          snapshot: nextSnapshot,
        },
        replyTo,
      );
    }
  }
}

