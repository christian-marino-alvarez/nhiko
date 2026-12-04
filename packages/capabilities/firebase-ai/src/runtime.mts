import { getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { CustomProvider, getToken, initializeAppCheck, type AppCheck } from 'firebase/app-check';
import {
  inMemoryPersistence,
  initializeAuth,
  getAuth,
  signInAnonymously,
  type Auth,
} from 'firebase/auth/web-extension';
import {
  AgentPlatformBackend,
  GoogleAIBackend,
  getAI,
  getGenerativeModel,
  type AI,
  type InferenceMode,
} from 'firebase/ai';
import {
  DEFAULT_APP_CHECK_TOKEN_TTL_MS,
  DEFAULT_FIREBASE_APP_NAME,
  DEFAULT_FIREBASE_MAX_RETRY_ATTEMPTS,
  DEFAULT_FIREBASE_RETRY_BACKOFF_MS,
  DEFAULT_FIREBASE_STREAM_CHUNK_TIMEOUT_MS,
  FIREBASE_AI_CALLER_ABORT_REASON,
  FIREBASE_HYBRID_STATUS_STORAGE_KEY,
  FirebaseAiAppCheckMode,
  FirebaseAiBackendKind,
  FirebaseAiInferenceMode,
  FirebaseAiInferenceSource,
} from './constants.mts';
import {
  buildContentsFromPrompt,
  buildGenerativeModelParams,
  createFirebaseCallerAbortError,
  createFirebaseTextReadableStream,
  resolveFirebaseConfigFingerprint,
  resolveFirebaseInferTimeoutMs,
  resolveFirebaseStreamStartTimeoutMs,
  resolveInferenceMode,
  shouldRetryFirebaseAttempt,
} from './helpers.mts';
import type {
  AppCheckConfig,
  FirebaseAiAvailabilityResult,
  FirebaseAiCheckAvailabilityPayload,
  FirebaseAiConfigurePayload,
  FirebaseAiFunctionCall,
  FirebaseAiInferPayload,
  FirebaseAiInferredResult,
  FirebaseAiReadyResult,
  FirebaseAiStreamPayload,
} from './types.mts';

interface FirebaseAiRuntimeState {
  config?: FirebaseAiConfigurePayload;
  fingerprint?: string;
  app?: FirebaseApp;
  auth?: Auth;
  appCheck?: AppCheck;
  ai?: AI;
  initPromise?: Promise<FirebaseAiReadyResult>;
  activeAbortControllers: Map<string, AbortController>;
  pendingStreams: Map<string, ReadableStream<string>>;
}

interface ChromeLanguageModelGlobal {
  availability?: (options?: Record<string, unknown>) => Promise<string>;
}

const RUNTIME_MAP = new WeakMap<object, FirebaseAiRuntimeState>();
const APP_CHECK_BY_APP_NAME = new Map<string, AppCheck>();
const AUTH_PROMISE_BY_APP_NAME = new Map<string, Promise<{ auth?: Auth; uid: string | null }>>();

/**
 * Retrieves or initializes the isolated WeakMap runtime container for a Capability instance.
 */
export function getRuntimeState(host: object): FirebaseAiRuntimeState {
  let state = RUNTIME_MAP.get(host);

  if (!state) {
    state = {
      activeAbortControllers: new Map<string, AbortController>(),
      pendingStreams: new Map<string, ReadableStream<string>>(),
    };
    RUNTIME_MAP.set(host, state);
  }

  return state;
}

/**
 * Stores a generated ReadableStream by streamId outside disposition for single-pulse delivery.
 */
export function storePendingStream(
  host: object,
  streamId: string,
  stream: ReadableStream<string>,
): void {
  const state = getRuntimeState(host);
  state.pendingStreams.set(streamId, stream);
}

/**
 * Consumes and removes a pending ReadableStream from the WeakMap runtime container.
 */
export function consumePendingStream(
  host: object,
  streamId: string,
): ReadableStream<string> | undefined {
  const state = getRuntimeState(host);
  const stream = state.pendingStreams.get(streamId);
  if (stream) {
    state.pendingStreams.delete(streamId);
  }
  return stream;
}

/**
 * Ensures a FirebaseApp instance exists for the requested appName.
 */
function ensureFirebaseApp(config: FirebaseAiConfigurePayload): FirebaseApp {
  const targetName = config.appName || DEFAULT_FIREBASE_APP_NAME;
  const existing = getApps().find((item) => item.name === targetName);
  const app = existing ?? initializeApp(config.firebaseConfig, targetName);
  return app;
}

/**
 * Initializes Firebase Auth for MV3 extensions with in-memory persistence (avoiding IndexedDB cross-tab polling timeouts) and shared anonymous sign-in per app.
 */
async function ensureAnonymousAuth(
  app: FirebaseApp,
  anonymousEnabled: boolean,
): Promise<{ auth?: Auth; uid: string | null }> {
  let result: { auth?: Auth; uid: string | null } = { auth: undefined, uid: null };

  if (anonymousEnabled) {
    let sharedPromise = AUTH_PROMISE_BY_APP_NAME.get(app.name);
    if (!sharedPromise) {
      sharedPromise = (async () => {
        let auth: Auth;
        try {
          auth = initializeAuth(app, {
            persistence: [inMemoryPersistence],
          });
        } catch {
          auth = getAuth(app);
        }

        let uid: string | null;
        if (auth.currentUser) {
          uid = auth.currentUser.uid;
        } else {
          const credential = await signInAnonymously(auth);
          uid = credential.user.uid;
        }
        return { auth, uid };
      })();
      AUTH_PROMISE_BY_APP_NAME.set(app.name, sharedPromise);
    }
    try {
      result = await sharedPromise;
    } catch (err) {
      AUTH_PROMISE_BY_APP_NAME.delete(app.name);
      throw err;
    }
  }

  return result;
}

/**
 * Creates a CustomProvider App Check instance without loading remote reCAPTCHA scripts (MV3-safe).
 */
function ensureAppCheck(
  app: FirebaseApp,
  appCheckConfig: AppCheckConfig | undefined,
  auth?: Auth,
): AppCheck | undefined {
  let appCheck: AppCheck | undefined = APP_CHECK_BY_APP_NAME.get(app.name);
  const mode = appCheckConfig?.mode ?? FirebaseAiAppCheckMode.NONE;

  if (!appCheck && mode === FirebaseAiAppCheckMode.DEBUG) {
    const globals = globalThis as Record<string, unknown>;
    globals.FIREBASE_APPCHECK_DEBUG_TOKEN = appCheckConfig?.debugToken ?? true;

    const debugPlaceholderProvider = new CustomProvider({
      getToken: async () => ({
        token: '',
        expireTimeMillis: Date.now() + DEFAULT_APP_CHECK_TOKEN_TTL_MS,
      }),
    });

    appCheck = initializeAppCheck(app, {
      provider: debugPlaceholderProvider,
      isTokenAutoRefreshEnabled: appCheckConfig?.isTokenAutoRefreshEnabled ?? true,
    });
    APP_CHECK_BY_APP_NAME.set(app.name, appCheck);
  } else if (!appCheck && mode === FirebaseAiAppCheckMode.CUSTOM) {
    const endpoint = appCheckConfig?.tokenEndpoint;
    if (!endpoint) {
      throw new Error('Firebase App Check custom mode requires appCheck.tokenEndpoint');
    }

    const customProvider = new CustomProvider({
      getToken: async () => {
        const idToken = auth?.currentUser ? await auth.currentUser.getIdToken() : undefined;
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          ...(appCheckConfig?.headers ?? {}),
          ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
        };

        const response = await fetch(endpoint, {
          method: 'POST',
          headers,
          body: JSON.stringify({ appId: app.options.appId }),
        });

        if (!response.ok) {
          throw new Error(`App Check token endpoint failed (${response.status})`);
        }

        const data = (await response.json()) as {
          token?: string;
          expireTimeMillis?: number;
          issuedAtTimeMillis?: number;
          ttlMillis?: number;
        };

        if (!data.token) {
          throw new Error('App Check token endpoint returned empty token');
        }

        const expireTimeMillis =
          typeof data.expireTimeMillis === 'number'
            ? data.expireTimeMillis
            : (data.issuedAtTimeMillis ?? Date.now()) + (data.ttlMillis ?? DEFAULT_APP_CHECK_TOKEN_TTL_MS);

        return {
          token: data.token,
          expireTimeMillis,
        };
      },
    });

    appCheck = initializeAppCheck(app, {
      provider: customProvider,
      isTokenAutoRefreshEnabled: appCheckConfig?.isTokenAutoRefreshEnabled ?? true,
    });
    APP_CHECK_BY_APP_NAME.set(app.name, appCheck);
  }

  return appCheck;
}

/**
 * Initializes or reuses the Firebase App, Anonymous Auth, MV3-safe App Check, and AI client.
 */
export async function ensureFirebaseInitialized(
  host: object,
  config: FirebaseAiConfigurePayload,
): Promise<FirebaseAiReadyResult> {
  const state = getRuntimeState(host);
  const fingerprint = resolveFirebaseConfigFingerprint(config);
  const canReuse = Boolean(state.ai && state.fingerprint === fingerprint);

  let readyResult: FirebaseAiReadyResult;

  if (canReuse && state.app) {
    state.config = config;
    readyResult = {
      configured: true,
      backend: config.backend,
      appName: state.app.name,
      uid: state.auth?.currentUser?.uid ?? null,
      appCheckMode: config.appCheck?.mode ?? FirebaseAiAppCheckMode.NONE,
      defaultModel: config.defaultModel,
      defaultMode: config.defaultMode,
      ...(config.requestId ? { requestId: config.requestId } : {}),
      timestamp: Date.now(),
    };
  } else {
    if (!state.initPromise || state.fingerprint !== fingerprint) {
      state.fingerprint = fingerprint;
      state.config = config;
      state.initPromise = (async (): Promise<FirebaseAiReadyResult> => {
        const app = ensureFirebaseApp(config);
        const { auth, uid } = await ensureAnonymousAuth(app, config.auth?.anonymous !== false);
        const appCheck = ensureAppCheck(app, config.appCheck, auth);
        if (appCheck) {
          void getToken(appCheck).catch(() => {});
        }
        const backend =
          config.backend === FirebaseAiBackendKind.AGENT_PLATFORM
            ? new AgentPlatformBackend(config.location)
            : new GoogleAIBackend();
        const ai = getAI(app, {
          backend,
          useLimitedUseAppCheckTokens: config.useLimitedUseAppCheckTokens,
        });

        state.app = app;
        state.auth = auth;
        state.appCheck = appCheck;
        state.ai = ai;

        return {
          configured: true,
          backend: config.backend,
          appName: app.name,
          uid,
          appCheckMode: config.appCheck?.mode ?? FirebaseAiAppCheckMode.NONE,
          defaultModel: config.defaultModel,
          defaultMode: config.defaultMode,
          ...(config.requestId ? { requestId: config.requestId } : {}),
          timestamp: Date.now(),
        };
      })().finally(() => {
        state.initPromise = undefined;
      });
    }

    readyResult = await state.initPromise;
  }

  return readyResult;
}

/**
 * Checks browser on-device LanguageModel availability alongside online Firebase readiness.
 */
export async function checkFirebaseAvailability(
  host: object,
  payload?: FirebaseAiCheckAvailabilityPayload,
): Promise<FirebaseAiAvailabilityResult> {
  const state = getRuntimeState(host);
  const configured = Boolean(state.ai && state.config);
  const online = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
  let onDeviceStatus = 'unavailable';

  const globalLanguageModel = (globalThis as { LanguageModel?: ChromeLanguageModelGlobal })
    .LanguageModel;

  if (globalLanguageModel?.availability) {
    try {
      onDeviceStatus = await globalLanguageModel.availability();
    } catch {
      onDeviceStatus = 'unavailable';
    }
  }

  const onDeviceReady = onDeviceStatus === 'available' || onDeviceStatus === 'readily';
  const cloudReady = configured && online;
  const available = cloudReady || onDeviceReady;

  const resolvedDefaultMode = resolveInferenceMode(payload?.mode, state.config?.defaultMode);
  let recommendedMode = resolvedDefaultMode;

  if (!online && onDeviceReady) {
    recommendedMode = FirebaseAiInferenceMode.ONLY_ON_DEVICE as InferenceMode;
  } else if (online && !onDeviceReady && configured) {
    recommendedMode = FirebaseAiInferenceMode.ONLY_IN_CLOUD as InferenceMode;
  }

  const result: FirebaseAiAvailabilityResult = {
    available,
    configured,
    online,
    onDeviceStatus,
    cloudReady,
    recommendedMode: recommendedMode as FirebaseAiAvailabilityResult['recommendedMode'],
    ...(payload?.requestId ? { requestId: payload.requestId } : {}),
    timestamp: Date.now(),
  };

  return result;
}

function waitAbortable(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) {
      reject(createFirebaseCallerAbortError());
    } else {
      const timer = setTimeout(() => {
        signal.removeEventListener('abort', onAbort);
        resolve();
      }, ms);
      const onAbort = (): void => {
        clearTimeout(timer);
        reject(createFirebaseCallerAbortError());
      };
      signal.addEventListener('abort', onAbort, { once: true });
    }
  });
}

function raceAttemptTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  attemptController: AbortController,
  timeoutMessage: string,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      attemptController.abort();
      reject(new Error(timeoutMessage));
    }, timeoutMs);

    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

function publishHybridRuntimeStatus(
  source: (typeof FirebaseAiInferenceSource)[keyof typeof FirebaseAiInferenceSource],
  model: string,
  mode: string,
): void {
  if (typeof chrome !== 'undefined' && chrome.storage?.local?.set) {
    void chrome.storage.local
      .set({
        [FIREBASE_HYBRID_STATUS_STORAGE_KEY]: {
          source,
          engine:
            source === FirebaseAiInferenceSource.ON_DEVICE ? 'gemini-nano' : 'firebase-ai',
          model,
          mode,
          updatedAt: Date.now(),
        },
      })
      .catch(() => {});
  }
}

function readResponseTextSafe(response: { text?: () => string | undefined }): string {
  let text = '';
  try {
    text = response.text?.() ?? '';
  } catch {
    text = '';
  }
  return text;
}

/**
 * Runs a single-turn Firebase AI generation supporting structured output, native tool calling,
 * tier-aware watchdog timeouts, and 1 automatic retry on transient stalls/errors.
 */
export async function executeFirebaseInfer(
  host: object,
  payload: FirebaseAiInferPayload,
): Promise<FirebaseAiInferredResult> {
  const state = getRuntimeState(host);

  if (!state.ai || !state.config) {
    throw new Error('Firebase AI is not configured; call firebase-ai.configure first');
  }

  const startedAt = Date.now();
  const requestKey = payload.requestId ?? `infer-${startedAt}-${Math.random().toString(36).slice(2, 8)}`;
  const callerController = new AbortController();
  state.activeAbortControllers.set(requestKey, callerController);

  const requestedMode = resolveInferenceMode(payload.mode, state.config.defaultMode);
  const hasTools = Boolean(payload.tools && payload.tools.length > 0);
  const chosenModel =
    payload.model ?? (hasTools ? state.config.fastModel : state.config.defaultModel);

  try {
    const modelParams = buildGenerativeModelParams({
      payload,
      defaultModel: state.config.defaultModel,
      fastModel: state.config.fastModel,
      defaultMode: state.config.defaultMode,
      defaultLanguage: state.config.language,
      backend: state.config.backend,
    });
    const chosenMode =
      'mode' in modelParams ? modelParams.mode : FirebaseAiInferenceMode.ONLY_IN_CLOUD;
    const inferTimeoutMs = resolveFirebaseInferTimeoutMs(
      chosenModel,
      state.config.fastModel,
      payload.thinkingLevel,
      {
        effectiveMode: chosenMode,
        hasImage: Boolean(payload.imageDataUrl),
      },
    );

    const model = getGenerativeModel(state.ai, modelParams);
    const contents = buildContentsFromPrompt(payload.prompt, payload.history, payload.imageDataUrl);
    const maxAttempts = 1 + DEFAULT_FIREBASE_MAX_RETRY_ATTEMPTS;
    let generation: Awaited<ReturnType<typeof model.generateContent>> | undefined;
    let lastError: unknown;

    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      const attemptController = new AbortController();
      const onCallerAbort = (): void => {
        attemptController.abort(FIREBASE_AI_CALLER_ABORT_REASON);
      };
      callerController.signal.addEventListener('abort', onCallerAbort, { once: true });

      try {
        generation = await raceAttemptTimeout(
          model.generateContent({ contents }, { signal: attemptController.signal }),
          inferTimeoutMs,
          attemptController,
          `Firebase AI infer timed out after ${inferTimeoutMs}ms (${chosenModel}, mode=${chosenMode})`,
        );
        callerController.signal.removeEventListener('abort', onCallerAbort);
        const attemptCalls = generation.response.functionCalls?.() ?? [];
        const attemptText = readResponseTextSafe(generation.response);
        const attemptFinishReason = generation.response.candidates?.[0]?.finishReason;
        if (hasTools && attemptCalls.length === 0 && attemptText.trim().length === 0) {
          const reasonLabel = attemptFinishReason ?? 'unknown';
          throw new Error(
            `Empty tool-calling response from ${chosenModel} (finishReason=${reasonLabel})`,
          );
        }
        break;
      } catch (error) {
        callerController.signal.removeEventListener('abort', onCallerAbort);
        if (callerController.signal.aborted) {
          throw createFirebaseCallerAbortError();
        }
        lastError = error;
        const canRetry =
          attempt < maxAttempts - 1 &&
          shouldRetryFirebaseAttempt(error, false, chosenMode);
        if (!canRetry) {
          throw error;
        }
        console.warn(
          `[FirebaseAi] 🔁 infer intento ${attempt + 1}/${maxAttempts} falló/timeout (${chosenModel}, mode=${chosenMode}); reintentando automáticamente:`,
          error instanceof Error ? error.message : String(error),
        );
        await waitAbortable(DEFAULT_FIREBASE_RETRY_BACKOFF_MS, callerController.signal);
      }
    }

    if (!generation) {
      throw lastError ?? new Error('Firebase AI infer produced no response');
    }

    const response = generation.response;
    const rawFunctionCalls = response.functionCalls?.() ?? [];
    const functionCalls: FirebaseAiFunctionCall[] = rawFunctionCalls.map((call) => ({
      ...(call.id ? { id: call.id } : {}),
      name: call.name,
      args: (call.args ?? {}) as Record<string, unknown>,
    }));

    const text = readResponseTextSafe(response);
    const finishReason = response.candidates?.[0]?.finishReason;

    const inferenceSource =
      response.inferenceSource === FirebaseAiInferenceSource.ON_DEVICE
        ? FirebaseAiInferenceSource.ON_DEVICE
        : response.inferenceSource === FirebaseAiInferenceSource.IN_CLOUD
          ? FirebaseAiInferenceSource.IN_CLOUD
          : chosenMode === FirebaseAiInferenceMode.ONLY_IN_CLOUD
            ? FirebaseAiInferenceSource.IN_CLOUD
            : undefined;

    const usage = response.usageMetadata;
    const usageSummary = usage
      ? `, tokens: ${usage.promptTokenCount ?? 0}in (${usage.cachedContentTokenCount ?? 0} cached) / ${usage.thoughtsTokenCount ?? 0}think / ${usage.candidatesTokenCount ?? 0}out`
      : '';
    const sourceBadge =
      inferenceSource === FirebaseAiInferenceSource.ON_DEVICE ? '⚡ on-device' : '☁️ in-cloud';
    const resolvedHybridSource =
      inferenceSource === FirebaseAiInferenceSource.ON_DEVICE
        ? FirebaseAiInferenceSource.ON_DEVICE
        : FirebaseAiInferenceSource.IN_CLOUD;
    publishHybridRuntimeStatus(resolvedHybridSource, chosenModel, chosenMode);

    const visionTag = payload.imageDataUrl
      ? `, vision: true (${Math.round(payload.imageDataUrl.length / 1024)} KB)`
      : '';
    const finishTag =
      finishReason && finishReason !== 'STOP' ? `, finishReason: ${finishReason}` : '';
    if (
      requestedMode === FirebaseAiInferenceMode.PREFER_IN_CLOUD &&
      inferenceSource === FirebaseAiInferenceSource.ON_DEVICE
    ) {
      console.warn(
        `[FirebaseAi] ⚠️ prefer_in_cloud degradó a ⚡ on-device en infer (${chosenModel}, ms: ${Date.now() - startedAt}) — revisar status HTTP en DevTools Network (firebasevertexai.googleapis.com)`,
      );
    }
    console.info(
      `[FirebaseAi] ${sourceBadge} infer completada (model: ${chosenModel}, mode: ${chosenMode}, source: ${inferenceSource ?? 'unknown'}${visionTag}${finishTag}, ms: ${Date.now() - startedAt}${usageSummary})`,
    );

    const inferred: FirebaseAiInferredResult = {
      text,
      functionCalls,
      ...(inferenceSource ? { inferenceSource } : {}),
      model: chosenModel,
      mode: chosenMode as FirebaseAiInferredResult['mode'],
      ...(response.usageMetadata
        ? { usageMetadata: response.usageMetadata as unknown as Record<string, unknown> }
        : {}),
      ...(payload.requestId ? { requestId: payload.requestId } : {}),
      timestamp: Date.now(),
    };

    return inferred;
  } finally {
    state.activeAbortControllers.delete(requestKey);
  }
}

/**
 * Starts a Firebase AI streaming request with first-chunk & idle chunk watchdogs plus 1 automatic retry
 * before exposing a Web ReadableStream<string>.
 */
export async function executeFirebaseStream(
  host: object,
  payload: FirebaseAiStreamPayload,
  onComplete?: (meta: {
    text: string;
    inferenceSource?: string;
    usageMetadata?: Record<string, unknown>;
  }) => void,
  onError?: (error: unknown) => void,
): Promise<{
  streamId: string;
  stream: ReadableStream<string>;
  model: string;
  mode: FirebaseAiInferredResult['mode'];
  requestId?: string;
}> {
  const state = getRuntimeState(host);

  if (!state.ai || !state.config) {
    throw new Error('Firebase AI is not configured; call firebase-ai.configure first');
  }

  const startedAt = Date.now();
  const streamId =
    payload.requestId ?? `stream-${startedAt}-${Math.random().toString(36).slice(2, 8)}`;
  const callerController = new AbortController();
  state.activeAbortControllers.set(streamId, callerController);

  const modelParams = buildGenerativeModelParams({
    payload,
    defaultModel: state.config.defaultModel,
    fastModel: state.config.fastModel,
    defaultMode: state.config.defaultMode,
    defaultLanguage: state.config.language,
    backend: state.config.backend,
  });

  const requestedMode = resolveInferenceMode(payload.mode, state.config.defaultMode);
  const chosenMode =
    'mode' in modelParams ? modelParams.mode : FirebaseAiInferenceMode.ONLY_IN_CLOUD;
  const chosenModel =
    payload.model ??
    (payload.tools && payload.tools.length > 0 ? state.config.fastModel : state.config.defaultModel);
  const streamStartTimeoutMs = resolveFirebaseStreamStartTimeoutMs(
    chosenMode,
    Boolean(payload.imageDataUrl),
  );

  const model = getGenerativeModel(state.ai, modelParams);
  const contents = buildContentsFromPrompt(payload.prompt, payload.history, payload.imageDataUrl);
  const maxAttempts = 1 + DEFAULT_FIREBASE_MAX_RETRY_ATTEMPTS;

  let streamResult: Awaited<ReturnType<typeof model.generateContentStream>> | undefined;
  let streamIterator:
    | AsyncIterator<import('firebase/ai').EnhancedGenerateContentResponse>
    | undefined;
  let firstChunk: import('firebase/ai').EnhancedGenerateContentResponse | undefined;
  let firstChunkDone = false;
  let activeAttemptController: AbortController | undefined;
  let detachCallerAbort: (() => void) | undefined;

  try {
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      const attemptController = new AbortController();
      const onCallerAbort = (): void => {
        attemptController.abort(FIREBASE_AI_CALLER_ABORT_REASON);
      };
      callerController.signal.addEventListener('abort', onCallerAbort, { once: true });

      try {
        const started = await raceAttemptTimeout(
          model.generateContentStream({ contents }, { signal: attemptController.signal }),
          streamStartTimeoutMs,
          attemptController,
          `Firebase AI stream start timed out after ${streamStartTimeoutMs}ms (${chosenModel}, mode=${chosenMode})`,
        );
        void started.response.catch(() => undefined);
        const iterator = started.stream[Symbol.asyncIterator]();
        const firstStep = await raceAttemptTimeout(
          iterator.next(),
          DEFAULT_FIREBASE_STREAM_CHUNK_TIMEOUT_MS,
          attemptController,
          `Firebase AI first stream chunk timed out after ${DEFAULT_FIREBASE_STREAM_CHUNK_TIMEOUT_MS}ms (${chosenModel}, mode=${chosenMode})`,
        );
        streamResult = started;
        streamIterator = iterator;
        firstChunk = firstStep.done ? undefined : firstStep.value;
        firstChunkDone = Boolean(firstStep.done);
        activeAttemptController = attemptController;
        detachCallerAbort = () => {
          callerController.signal.removeEventListener('abort', onCallerAbort);
        };
        break;
      } catch (error) {
        callerController.signal.removeEventListener('abort', onCallerAbort);
        attemptController.abort(FIREBASE_AI_CALLER_ABORT_REASON);
        if (callerController.signal.aborted) {
          throw createFirebaseCallerAbortError();
        }
        const canRetry =
          attempt < maxAttempts - 1 &&
          shouldRetryFirebaseAttempt(error, false, chosenMode);
        if (!canRetry) {
          throw error;
        }
        console.warn(
          `[FirebaseAi] 🔁 stream intento ${attempt + 1}/${maxAttempts} falló/timeout (${chosenModel}, mode=${chosenMode}); reintentando automáticamente:`,
          error instanceof Error ? error.message : String(error),
        );
        await waitAbortable(DEFAULT_FIREBASE_RETRY_BACKOFF_MS, callerController.signal);
      }
    }
  } catch (error) {
    state.activeAbortControllers.delete(streamId);
    throw error;
  }

  if (!streamResult || !activeAttemptController) {
    state.activeAbortControllers.delete(streamId);
    throw new Error(`Firebase AI stream failed to initialize (${chosenModel})`);
  }

  const initialChunkSource =
    firstChunk?.inferenceSource === FirebaseAiInferenceSource.ON_DEVICE ||
    chosenMode === FirebaseAiInferenceMode.ONLY_ON_DEVICE
      ? FirebaseAiInferenceSource.ON_DEVICE
      : FirebaseAiInferenceSource.IN_CLOUD;
  publishHybridRuntimeStatus(initialChunkSource, chosenModel, chosenMode);

  const stream = createFirebaseTextReadableStream(
    streamResult.stream,
    streamResult.response,
    activeAttemptController,
    (meta) => {
      detachCallerAbort?.();
      state.activeAbortControllers.delete(streamId);
      const usage = meta.usageMetadata as
        | {
            promptTokenCount?: number;
            cachedContentTokenCount?: number;
            thoughtsTokenCount?: number;
            candidatesTokenCount?: number;
          }
        | undefined;
      const usageSummary = usage
        ? `, tokens: ${usage.promptTokenCount ?? 0}in (${usage.cachedContentTokenCount ?? 0} cached) / ${usage.thoughtsTokenCount ?? 0}think / ${usage.candidatesTokenCount ?? 0}out`
        : '';
      const resolvedStreamSource =
        meta.inferenceSource === FirebaseAiInferenceSource.ON_DEVICE
          ? FirebaseAiInferenceSource.ON_DEVICE
          : FirebaseAiInferenceSource.IN_CLOUD;
      publishHybridRuntimeStatus(resolvedStreamSource, chosenModel, chosenMode);
      const sourceBadge =
        resolvedStreamSource === FirebaseAiInferenceSource.ON_DEVICE
          ? '⚡ on-device'
          : '☁️ in-cloud';
      if (
        requestedMode === FirebaseAiInferenceMode.PREFER_IN_CLOUD &&
        resolvedStreamSource === FirebaseAiInferenceSource.ON_DEVICE
      ) {
        console.warn(
          `[FirebaseAi] ⚠️ prefer_in_cloud degradó a ⚡ on-device en stream (${chosenModel}, ms: ${Date.now() - startedAt}) — revisar status HTTP en DevTools Network (firebasevertexai.googleapis.com)`,
        );
      }
      console.info(
        `[FirebaseAi] ${sourceBadge} stream completado (model: ${chosenModel}, mode: ${chosenMode}, source: ${meta.inferenceSource ?? 'unknown'}, ms: ${Date.now() - startedAt}${usageSummary})`,
      );
      onComplete?.(meta);
    },
    (error) => {
      detachCallerAbort?.();
      state.activeAbortControllers.delete(streamId);
      onError?.(error);
    },
    {
      chunkTimeoutMs: DEFAULT_FIREBASE_STREAM_CHUNK_TIMEOUT_MS,
      firstChunk,
      firstChunkDone,
      existingIterator: streamIterator,
    },
  );

  const result = {
    streamId,
    stream,
    model: chosenModel,
    mode: chosenMode as FirebaseAiInferredResult['mode'],
    ...(payload.requestId ? { requestId: payload.requestId } : {}),
  };

  return result;
}

/**
 * Aborts one or all active Firebase AI inference/streaming requests.
 */
export function abortFirebaseRequests(host: object, requestId?: string): string[] {
  const state = getRuntimeState(host);
  const abortedIds: string[] = [];

  if (requestId) {
    const controller = state.activeAbortControllers.get(requestId);
    if (controller) {
      controller.abort(FIREBASE_AI_CALLER_ABORT_REASON);
      state.activeAbortControllers.delete(requestId);
      abortedIds.push(requestId);
    }
  } else {
    for (const [key, controller] of state.activeAbortControllers.entries()) {
      controller.abort(FIREBASE_AI_CALLER_ABORT_REASON);
      state.activeAbortControllers.delete(key);
      abortedIds.push(key);
    }
  }

  return abortedIds;
}

/**
 * Cleans up active Firebase AI requests and resets runtime handles in WeakMap.
 */
export async function destroyFirebaseRuntime(host: object): Promise<void> {
  const state = getRuntimeState(host);
  abortFirebaseRequests(host);
  state.pendingStreams.clear();
  state.ai = undefined;
  state.appCheck = undefined;
  state.auth = undefined;
  state.app = undefined;
  state.config = undefined;
  state.fingerprint = undefined;
  state.initPromise = undefined;
}
