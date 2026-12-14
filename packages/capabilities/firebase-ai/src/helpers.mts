import {
  FunctionCallingMode,
  InferenceMode,
  SchemaType,
  ThinkingLevel,
  type Content,
  type FunctionDeclaration,
  type GenerationConfig,
  type HybridParams,
  type InlineDataPart,
  type LanguageModelCreateOptions,
  type ModelParams,
  type ObjectSchemaRequest,
  type OnDeviceParams,
  type Part,
  type SchemaRequest,
  type ToolConfig,
} from 'firebase/ai';
import {
  DEFAULT_FIREBASE_AI_LANGUAGE,
  DEFAULT_FIREBASE_AI_MAX_OUTPUT_TOKENS,
  DEFAULT_FIREBASE_AI_TEMPERATURE,
  DEFAULT_FIREBASE_CLOUD_MODEL,
  DEFAULT_FIREBASE_FAST_INFER_TIMEOUT_MS,
  DEFAULT_FIREBASE_HYBRID_INFER_TIMEOUT_MS,
  DEFAULT_FIREBASE_HYBRID_STREAM_START_TIMEOUT_MS,
  DEFAULT_FIREBASE_INFER_TIMEOUT_MS,
  DEFAULT_FIREBASE_ON_DEVICE_MAX_PROMPT_CHARS,
  DEFAULT_FIREBASE_STREAM_CHUNK_TIMEOUT_MS,
  DEFAULT_FIREBASE_STREAM_START_TIMEOUT_MS,
  FIREBASE_AI_CALLER_ABORT_REASON,
  FIREBASE_RESPONSE_SCHEMA_STRIPPED_KEYS,
  FirebaseAiAppCheckMode,
  FirebaseAiBackendKind,
  FirebaseAiFunctionCallingMode,
  FirebaseAiInferenceMode,
  FirebaseAiThinkingLevel,
  SUPPORTED_FIREBASE_AI_LANGUAGES,
} from './constants.mts';
import type {
  FirebaseAiConfigurePayload,
  FirebaseAiErrorResult,
  FirebaseAiHistoryTurn,
  FirebaseAiInferPayload,
  FirebaseAiToolDeclaration,
} from './types.mts';

const SCHEMA_TYPE_MAP: Record<string, SchemaType> = {
  string: SchemaType.STRING,
  number: SchemaType.NUMBER,
  integer: SchemaType.INTEGER,
  boolean: SchemaType.BOOLEAN,
  array: SchemaType.ARRAY,
  object: SchemaType.OBJECT,
};

const STRIPPED_RESPONSE_SCHEMA_KEY_SET: ReadonlySet<string> = new Set(
  FIREBASE_RESPONSE_SCHEMA_STRIPPED_KEYS,
);

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  const isObject = typeof value === 'object' && value !== null && !Array.isArray(value);
  return isObject;
}

function sanitizeSchemaArrayItem(item: unknown): unknown {
  let result = item;

  if (isPlainRecord(item)) {
    result = sanitizeResponseJsonSchemaForLlm(item);
  } else if (Array.isArray(item)) {
    result = sanitizeSchemaArray(item);
  }

  return result;
}

function sanitizeSchemaArray(items: readonly unknown[]): unknown[] {
  const sanitizedItems = items.map((item) => sanitizeSchemaArrayItem(item));
  return sanitizedItems;
}

function sanitizeSchemaPropertiesMap(
  rawProperties: Record<string, unknown>,
): Record<string, unknown> {
  const sanitizedProps: Record<string, unknown> = {};
  const entries = Object.entries(rawProperties);

  for (const [propName, propSchema] of entries) {
    const cleanedProp = sanitizeSchemaArrayItem(propSchema);
    sanitizedProps[propName] = cleanedProp;
  }

  return sanitizedProps;
}

function sanitizeSchemaValue(key: string, value: unknown): unknown {
  let sanitized: unknown = value;

  if (key === 'properties' && isPlainRecord(value)) {
    sanitized = sanitizeSchemaPropertiesMap(value);
  } else if (Array.isArray(value)) {
    sanitized = sanitizeSchemaArray(value);
  }

  if (sanitized === value && isPlainRecord(value)) {
    sanitized = sanitizeResponseJsonSchemaForLlm(value);
  }

  return sanitized;
}

/**
 * Recursively clones a JSON Schema for LLM structured outputs, stripping cardinality and range
 * keywords that cause Vertex AI / Gemini serving FSM explosion (`too many states for serving`)
 * while preserving structural fields (`type`, `properties`, `items`, `required`, `enum`, `anyOf`, etc.).
 */
export function sanitizeResponseJsonSchemaForLlm(
  rawSchema: Record<string, unknown>,
): Record<string, unknown> {
  const sanitized: Record<string, unknown> = {};
  const keptEntries = Object.entries(rawSchema).filter(
    ([key]) => !STRIPPED_RESPONSE_SCHEMA_KEY_SET.has(key),
  );

  for (const [key, value] of keptEntries) {
    const sanitizedValue = sanitizeSchemaValue(key, value);
    sanitized[key] = sanitizedValue;
  }

  return sanitized;
}

/**
 * Normalizes a browser locale or language tag to a supported Firebase/Chrome AI primary code.
 */
export function normalizeFirebaseLanguage(language?: string): string {
  const raw = (language ?? DEFAULT_FIREBASE_AI_LANGUAGE).trim().toLowerCase();
  const primary = raw.split(/[-_]/)[0] ?? DEFAULT_FIREBASE_AI_LANGUAGE;
  const supported = SUPPORTED_FIREBASE_AI_LANGUAGES as readonly string[];
  const resolved = supported.includes(primary) ? primary : DEFAULT_FIREBASE_AI_LANGUAGE;
  return resolved;
}

/**
 * Builds a deterministic fingerprint of runtime configuration to detect reconfiguration needs.
 */
export function resolveFirebaseConfigFingerprint(payload: FirebaseAiConfigurePayload): string {
  const fingerprint = JSON.stringify({
    apiKey: payload.firebaseConfig.apiKey,
    projectId: payload.firebaseConfig.projectId,
    appId: payload.firebaseConfig.appId,
    appName: payload.appName,
    backend: payload.backend,
    location: payload.location ?? null,
    appCheckMode: payload.appCheck?.mode ?? FirebaseAiAppCheckMode.NONE,
    tokenEndpoint: payload.appCheck?.tokenEndpoint ?? null,
    anonymousAuth: payload.auth?.anonymous !== false,
    useLimitedUseAppCheckTokens: payload.useLimitedUseAppCheckTokens,
  });
  return fingerprint;
}

/**
 * Maps a raw JSON Schema type value to a Gemini OpenAPI SchemaType while detecting nullability.
 */
function resolveSchemaTypeEntry(rawType: unknown): {
  type?: SchemaType;
  nullable?: boolean;
} {
  let type: SchemaType | undefined;
  let nullable: boolean | undefined;

  if (typeof rawType === 'string') {
    const mapped = SCHEMA_TYPE_MAP[rawType.toLowerCase()];
    if (mapped) {
      type = mapped;
    } else if (rawType.toLowerCase() === 'null') {
      nullable = true;
    }
  } else if (Array.isArray(rawType)) {
    for (const item of rawType) {
      if (typeof item === 'string') {
        const lower = item.toLowerCase();
        if (lower === 'null') {
          nullable = true;
        } else if (!type && SCHEMA_TYPE_MAP[lower]) {
          type = SCHEMA_TYPE_MAP[lower];
        }
      }
    }
  }

  return { type, nullable };
}

/**
 * Recursively converts standard JSON Schema objects (including WebMCP inputSchema) into
 * Gemini-compatible SchemaRequest definitions without unsupported keywords.
 */
export function toGeminiSchemaRequest(rawSchema: Record<string, unknown>): SchemaRequest {
  const converted: SchemaRequest = {};

  if (Array.isArray(rawSchema.anyOf)) {
    const branches = rawSchema.anyOf.filter(
      (item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'),
    );
    const nonNullBranches = branches.filter((branch) => branch.type !== 'null');
    const hasNullBranch = nonNullBranches.length < branches.length;

    if (nonNullBranches.length === 1 && hasNullBranch) {
      Object.assign(converted, toGeminiSchemaRequest(nonNullBranches[0]));
      converted.nullable = true;
    } else if (nonNullBranches.length > 0) {
      converted.anyOf = nonNullBranches.map((branch) => toGeminiSchemaRequest(branch));
      if (hasNullBranch) {
        converted.nullable = true;
      }
    }
  } else {
    const resolvedType = resolveSchemaTypeEntry(rawSchema.type);
    if (resolvedType.type) {
      converted.type = resolvedType.type;
    }
    if (resolvedType.nullable) {
      converted.nullable = true;
    }
  }

  if (typeof rawSchema.description === 'string') {
    converted.description = rawSchema.description;
  }
  if (typeof rawSchema.title === 'string') {
    converted.title = rawSchema.title;
  }
  if (typeof rawSchema.nullable === 'boolean') {
    converted.nullable = rawSchema.nullable;
  }
  if (rawSchema.const !== undefined) {
    converted.type = converted.type ?? SchemaType.STRING;
    converted.enum = [String(rawSchema.const)];
  }
  if (Array.isArray(rawSchema.enum)) {
    converted.enum = rawSchema.enum.map((value) => String(value));
    if (!converted.type) {
      converted.type = SchemaType.STRING;
    }
  }
  if (rawSchema.format === 'enum' || rawSchema.format === 'date-time') {
    converted.format = rawSchema.format;
  }
  if (typeof rawSchema.minimum === 'number') {
    converted.minimum = rawSchema.minimum;
  }
  if (typeof rawSchema.maximum === 'number') {
    converted.maximum = rawSchema.maximum;
  }
  if (typeof rawSchema.minItems === 'number') {
    converted.minItems = rawSchema.minItems;
  }
  if (typeof rawSchema.maxItems === 'number') {
    converted.maxItems = rawSchema.maxItems;
  }
  if (Array.isArray(rawSchema.required)) {
    converted.required = rawSchema.required.filter((item): item is string => typeof item === 'string');
  }
  if (rawSchema.items && typeof rawSchema.items === 'object' && !Array.isArray(rawSchema.items)) {
    converted.items = toGeminiSchemaRequest(rawSchema.items as Record<string, unknown>);
  }
  if (rawSchema.properties && typeof rawSchema.properties === 'object' && !Array.isArray(rawSchema.properties)) {
    const props: Record<string, SchemaRequest> = {};
    for (const [key, propSchema] of Object.entries(rawSchema.properties as Record<string, unknown>)) {
      if (propSchema && typeof propSchema === 'object' && !Array.isArray(propSchema)) {
        props[key] = toGeminiSchemaRequest(propSchema as Record<string, unknown>);
      }
    }
    converted.properties = props;
  }

  return converted;
}

/**
 * Converts Nhiko tool descriptors ({ name, description, inputSchema }) to Gemini FunctionDeclaration objects.
 */
export function toGeminiFunctionDeclarations(
  tools: readonly FirebaseAiToolDeclaration[],
): FunctionDeclaration[] {
  const declarations: FunctionDeclaration[] = [];

  for (const tool of tools) {
    const rawParams = tool.parameters ?? tool.inputSchema;
    const converted = rawParams ? toGeminiSchemaRequest(rawParams) : undefined;
    const objectParameters: ObjectSchemaRequest | undefined = converted
      ? {
          ...converted,
          type: 'object',
          properties: converted.properties ?? {},
          optionalProperties: undefined,
        }
      : undefined;

    declarations.push({
      name: tool.name,
      description: tool.description,
      ...(objectParameters ? { parameters: objectParameters } : {}),
    });
  }

  return declarations;
}

/**
 * Extracts MIME type and base64 payload from an inline image data URL.
 */
export function parseImageDataUrl(dataUrl?: string): InlineDataPart | null {
  let part: InlineDataPart | null = null;

  if (dataUrl) {
    const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(dataUrl.trim());
    if (match && match[1] && match[2]) {
      part = {
        type: 'inlineData',
        inlineData: {
          mimeType: match[1],
          data: match[2],
        },
      };
    }
  }

  return part;
}

/**
 * Builds Firebase AI Content turns from optional history, current prompt, and optional image attachment.
 */
export function buildContentsFromPrompt(
  prompt: string,
  history?: readonly FirebaseAiHistoryTurn[],
  imageDataUrl?: string,
): Content[] {
  const contents: Content[] = [];

  if (history && history.length > 0) {
    for (const turn of history) {
      if (turn.content.trim().length > 0 && turn.role !== 'system') {
        contents.push({
          role: turn.role,
          parts: [{ type: 'text', text: turn.content }],
        });
      }
    }
  }

  const userParts: Part[] = [{ type: 'text', text: prompt }];
  const imagePart = parseImageDataUrl(imageDataUrl);
  if (imagePart) {
    userParts.push(imagePart);
  }

  contents.push({
    role: 'user',
    parts: userParts,
  });

  return contents;
}

/**
 * Resolves Firebase AI FunctionCallingMode from payload input.
 */
function resolveFunctionCallingMode(mode?: string): FunctionCallingMode {
  let resolved: FunctionCallingMode = FunctionCallingMode.AUTO;

  if (mode === FirebaseAiFunctionCallingMode.ANY) {
    resolved = FunctionCallingMode.ANY;
  } else if (mode === FirebaseAiFunctionCallingMode.NONE) {
    resolved = FunctionCallingMode.NONE;
  }

  return resolved;
}

/**
 * Resolves Firebase AI InferenceMode from payload or configured default.
 */
export function resolveInferenceMode(
  requested?: string,
  configuredDefault?: string,
): InferenceMode {
  const candidate = requested ?? configuredDefault ?? FirebaseAiInferenceMode.PREFER_IN_CLOUD;
  let resolved: InferenceMode = InferenceMode.PREFER_IN_CLOUD;

  if (candidate === FirebaseAiInferenceMode.ONLY_ON_DEVICE) {
    resolved = InferenceMode.ONLY_ON_DEVICE;
  } else if (candidate === FirebaseAiInferenceMode.PREFER_ON_DEVICE) {
    resolved = InferenceMode.PREFER_ON_DEVICE;
  } else if (candidate === FirebaseAiInferenceMode.ONLY_IN_CLOUD) {
    resolved = InferenceMode.ONLY_IN_CLOUD;
  }

  return resolved;
}

/**
 * Clamps requested ThinkingLevel to levels supported by the target Gemini 3.x model
 * (non-lite models such as gemini-3.5-flash support LOW/MEDIUM/HIGH and reject MINIMAL with 400).
 */
export function resolveModelThinkingLevel(
  selectedModel: string,
  requestedLevel?: FirebaseAiInferPayload['thinkingLevel'],
): ThinkingLevel | undefined {
  let resolved: ThinkingLevel | undefined;

  if (requestedLevel) {
    const isLiteModel = /flash-lite/i.test(selectedModel);
    const effectiveKey =
      requestedLevel === 'MINIMAL' && !isLiteModel ? 'LOW' : requestedLevel;
    resolved = ThinkingLevel[effectiveKey];
  }

  return resolved;
}

/**
 * Builds valid HybridParams or ModelParams respecting Firebase AI rules so hybrid keys
 * are cleanly isolated inside onDeviceParams and inCloudParams.
 */
export function buildGenerativeModelParams(options: {
  payload: FirebaseAiInferPayload;
  defaultModel?: string;
  fastModel?: string;
  defaultMode?: string;
  defaultLanguage?: string;
  backend?: string;
}): HybridParams | ModelParams {
  const { payload, defaultModel, fastModel, defaultMode, defaultLanguage } = options;
  const hasTools = Boolean(payload.tools && payload.tools.length > 0);
  const selectedModel = payload.model ?? (hasTools ? fastModel : defaultModel) ?? DEFAULT_FIREBASE_CLOUD_MODEL;
  const mode = resolveInferenceMode(payload.mode, defaultMode);
  const language = normalizeFirebaseLanguage(payload.language ?? defaultLanguage);

  const isGemini3Model = /^gemini-3/i.test(selectedModel);
  const resolvedThinkingLevel = isGemini3Model
    ? resolveModelThinkingLevel(selectedModel, payload.thinkingLevel)
    : undefined;
  const generationConfig: GenerationConfig = {
    maxOutputTokens: payload.maxOutputTokens ?? DEFAULT_FIREBASE_AI_MAX_OUTPUT_TOKENS,
  };
  if (!isGemini3Model) {
    generationConfig.temperature = payload.temperature ?? DEFAULT_FIREBASE_AI_TEMPERATURE;
    if (payload.topK !== undefined) {
      generationConfig.topK = payload.topK;
    }
    if (payload.topP !== undefined) {
      generationConfig.topP = payload.topP;
    }
  } else if (resolvedThinkingLevel) {
    generationConfig.thinkingConfig = {
      thinkingLevel: resolvedThinkingLevel,
    };
  }
  const sanitizedResponseSchema =
    !hasTools && payload.responseJsonSchema
      ? sanitizeResponseJsonSchemaForLlm(payload.responseJsonSchema)
      : undefined;
  if (sanitizedResponseSchema) {
    generationConfig.responseMimeType = 'application/json';
    generationConfig.responseJsonSchema = sanitizedResponseSchema;
  }

  const declarations = hasTools && payload.tools ? toGeminiFunctionDeclarations(payload.tools) : [];
  const toolConfig: ToolConfig | undefined =
    declarations.length > 0
      ? {
          functionCallingConfig: {
            mode: resolveFunctionCallingMode(payload.functionCallingMode),
            ...(payload.allowedFunctionNames && payload.allowedFunctionNames.length > 0
              ? { allowedFunctionNames: payload.allowedFunctionNames }
              : {}),
          },
        }
      : undefined;

  const inCloudParams: ModelParams = {
    model: selectedModel,
    generationConfig,
    ...(payload.systemInstruction ? { systemInstruction: payload.systemInstruction } : {}),
    ...(declarations.length > 0 ? { tools: [{ functionDeclarations: declarations }] } : {}),
    ...(toolConfig ? { toolConfig } : {}),
  };

  const hasImage = Boolean(payload.imageDataUrl);
  const createOptions: LanguageModelCreateOptions = {
    expectedInputs: hasImage
      ? [{ type: 'text', languages: [language] }, { type: 'image' }]
      : [{ type: 'text', languages: [language] }],
    expectedOutputs: [{ type: 'text', languages: [language] }],
    ...(payload.systemInstruction
      ? {
          initialPrompts: [
            {
              role: 'system',
              content: [{ type: 'text', value: payload.systemInstruction }],
            },
          ],
        }
      : {}),
  };

  const onDeviceParams: OnDeviceParams = {
    createOptions,
    ...(sanitizedResponseSchema
      ? { promptOptions: { responseConstraint: sanitizedResponseSchema } }
      : {}),
  };

  const historyChars = payload.history?.reduce((sum, turn) => sum + turn.content.length, 0) ?? 0;
  const totalPromptChars =
    (payload.systemInstruction?.length ?? 0) + payload.prompt.length + historyChars;
  const exceedsOnDeviceBudget =
    mode === InferenceMode.PREFER_IN_CLOUD &&
    totalPromptChars > DEFAULT_FIREBASE_ON_DEVICE_MAX_PROMPT_CHARS;
  const effectiveMode = hasTools || exceedsOnDeviceBudget ? InferenceMode.ONLY_IN_CLOUD : mode;
  const result: HybridParams | ModelParams =
    effectiveMode === InferenceMode.ONLY_IN_CLOUD
      ? inCloudParams
      : {
          mode: effectiveMode,
          inCloudParams,
          onDeviceParams,
        };

  return result;
}

/**
 * Extracts only the incremental text slice if the underlying stream yields cumulative strings.
 */
function extractIncrementalText(chunkText: string, accumulated: string): string {
  let delta = chunkText;

  if (accumulated.length > 0 && chunkText.startsWith(accumulated)) {
    delta = chunkText.slice(accumulated.length);
  }

  return delta;
}

/**
 * Creates a tagged Error representing an intentional caller abort (firebase-ai.abort / barge-in / supersede).
 */
export function createFirebaseCallerAbortError(): Error {
  const error = new Error(FIREBASE_AI_CALLER_ABORT_REASON);
  error.name = 'FirebaseCallerAbortError';
  return error;
}

/**
 * Checks whether a caught error stems from an intentional caller abort rather than a real failure or watchdog timeout.
 */
export function isFirebaseCallerAbortError(error: unknown): boolean {
  let isCallerAbort = false;

  if (error === FIREBASE_AI_CALLER_ABORT_REASON) {
    isCallerAbort = true;
  } else if (error instanceof Error) {
    isCallerAbort =
      error.name === 'FirebaseCallerAbortError' ||
      error.message.includes(FIREBASE_AI_CALLER_ABORT_REASON);
  } else if (error && typeof error === 'object') {
    const obj = error as { name?: unknown; code?: unknown; reason?: unknown; message?: unknown };
    isCallerAbort =
      obj.name === 'FirebaseCallerAbortError' ||
      obj.code === FIREBASE_AI_CALLER_ABORT_REASON ||
      obj.reason === FIREBASE_AI_CALLER_ABORT_REASON ||
      (typeof obj.message === 'string' && obj.message.includes(FIREBASE_AI_CALLER_ABORT_REASON));
  }

  return isCallerAbort;
}

/**
 * Resolves the appropriate non-streaming inference timeout based on model tier, thinking level, hybrid mode, and vision payload.
 */
export function resolveFirebaseInferTimeoutMs(
  model: string,
  fastModel: string,
  thinkingLevel?: string,
  options?: {
    effectiveMode?: string;
    hasImage?: boolean;
  },
): number {
  const isNonMinimalThinking =
    Boolean(thinkingLevel) && thinkingLevel !== FirebaseAiThinkingLevel.MINIMAL;
  const isFastTier =
    (model === fastModel || model.toLowerCase().includes('lite')) && !isNonMinimalThinking;
  const isHybridOrVisual =
    Boolean(options?.hasImage) ||
    options?.effectiveMode === FirebaseAiInferenceMode.PREFER_IN_CLOUD ||
    options?.effectiveMode === FirebaseAiInferenceMode.PREFER_ON_DEVICE ||
    options?.effectiveMode === FirebaseAiInferenceMode.ONLY_ON_DEVICE;
  let timeoutMs = DEFAULT_FIREBASE_INFER_TIMEOUT_MS;

  if (isFastTier) {
    timeoutMs = isHybridOrVisual
      ? DEFAULT_FIREBASE_HYBRID_INFER_TIMEOUT_MS
      : DEFAULT_FIREBASE_FAST_INFER_TIMEOUT_MS;
  }

  return timeoutMs;
}

/**
 * Resolves the stream start timeout allowing extra headroom for hybrid on-device fallback or multimodal payloads.
 */
export function resolveFirebaseStreamStartTimeoutMs(
  effectiveMode?: string,
  hasImage?: boolean,
): number {
  const needsExtendedHeadroom =
    Boolean(hasImage) ||
    effectiveMode === FirebaseAiInferenceMode.PREFER_IN_CLOUD ||
    effectiveMode === FirebaseAiInferenceMode.PREFER_ON_DEVICE ||
    effectiveMode === FirebaseAiInferenceMode.ONLY_ON_DEVICE;
  const timeoutMs = needsExtendedHeadroom
    ? DEFAULT_FIREBASE_HYBRID_STREAM_START_TIMEOUT_MS
    : DEFAULT_FIREBASE_STREAM_START_TIMEOUT_MS;

  return timeoutMs;
}

/**
 * Classifies whether a Firebase AI failure is transient/retryable (timeout, 429/5xx, network blip).
 */
export function isRetryableFirebaseError(error: unknown, isAbortedByCaller: boolean): boolean {
  let retryable = false;

  if (!isAbortedByCaller) {
    const errObj = error as { message?: unknown; code?: unknown; status?: unknown } | null;
    const message =
      error instanceof Error
        ? error.message
        : typeof errObj?.message === 'string'
          ? errObj.message
          : String(error);
    const code = typeof errObj?.code === 'string' ? errObj.code : '';
    const status = typeof errObj?.status === 'number' ? errObj.status : 0;
    const combined = `${code} ${message}`;

    const isFatalClientError =
      /\b(400|401|403|404|INVALID_ARGUMENT|PERMISSION_DENIED|UNAUTHENTICATED|API_KEY)\b/i.test(
        combined,
      );
    const isTransientPattern =
      status === 429 ||
      (status >= 500 && status <= 504) ||
      /\b(timed out|timeout|429|500|502|503|504|RESOURCE_EXHAUSTED|UNAVAILABLE|DEADLINE_EXCEEDED|INTERNAL|MALFORMED_FUNCTION_CALL|empty tool-calling|failed to fetch|networkerror|network|econnreset|socket|load failed)\b/i.test(
        combined,
      );
    retryable = !isFatalClientError && isTransientPattern;
  }

  return retryable;
}

/**
 * Decides whether a failed Firebase AI attempt can safely be retried without stacking un-abortable on-device Nano sessions.
 */
export function shouldRetryFirebaseAttempt(
  error: unknown,
  isAbortedByCaller: boolean,
  effectiveMode?: string,
): boolean {
  let canRetry = isRetryableFirebaseError(error, isAbortedByCaller);

  if (canRetry && effectiveMode && effectiveMode !== FirebaseAiInferenceMode.ONLY_IN_CLOUD) {
    const message = error instanceof Error ? error.message : String(error);
    const isTimeout = /\b(timed out|timeout|DEADLINE_EXCEEDED)\b/i.test(message);
    if (isTimeout) {
      canRetry = false;
    }
  }

  return canRetry;
}

/**
 * Adapts a Firebase AI AsyncGenerator stream into a Web ReadableStream<string> with chunk idle watchdog and cancellation support.
 */
export function createFirebaseTextReadableStream(
  streamGenerator: AsyncGenerator<import('firebase/ai').EnhancedGenerateContentResponse>,
  responsePromise: Promise<import('firebase/ai').EnhancedGenerateContentResponse>,
  abortController: AbortController,
  onComplete?: (meta: {
    text: string;
    inferenceSource?: string;
    usageMetadata?: Record<string, unknown>;
  }) => void,
  onError?: (error: unknown) => void,
  options?: {
    chunkTimeoutMs?: number;
    firstChunk?: import('firebase/ai').EnhancedGenerateContentResponse;
    firstChunkDone?: boolean;
    existingIterator?: AsyncIterator<import('firebase/ai').EnhancedGenerateContentResponse>;
  },
): ReadableStream<string> {
  const chunkTimeoutMs = options?.chunkTimeoutMs ?? DEFAULT_FIREBASE_STREAM_CHUNK_TIMEOUT_MS;
  let accumulated = '';
  let lastUsageMetadata: Record<string, unknown> | undefined;
  let lastInferenceSource: string | undefined;
  void responsePromise.catch(() => undefined);
  let closed = false;
  let timedOut = false;

  const raceIdle = <T,>(promise: Promise<T>, stage: string): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        timedOut = true;
        if (!abortController.signal.aborted) {
          abortController.abort();
        }
        reject(new Error(`Firebase AI stream ${stage} timed out after ${chunkTimeoutMs}ms`));
      }, chunkTimeoutMs);

      promise.then(
        (value) => {
          clearTimeout(timer);
          resolve(value);
        },
        (err) => {
          clearTimeout(timer);
          reject(err);
        },
      );
    });

  const emitChunk = (
    chunk: import('firebase/ai').EnhancedGenerateContentResponse,
    controller: ReadableStreamDefaultController<string>,
  ): void => {
    if (chunk.usageMetadata) {
      lastUsageMetadata = chunk.usageMetadata as unknown as Record<string, unknown>;
    }
    if (chunk.inferenceSource) {
      lastInferenceSource = chunk.inferenceSource;
    }
    const chunkText = chunk.text();
    if (chunkText.length > 0) {
      const delta = extractIncrementalText(chunkText, accumulated);
      if (delta.length > 0) {
        accumulated += delta;
        controller.enqueue(delta);
      }
    }
  };

  const readable = new ReadableStream<string>({
    start(controller) {
      void (async () => {
        try {
          if (options?.firstChunk && !abortController.signal.aborted && !closed) {
            emitChunk(options.firstChunk, controller);
          }

          if (!options?.firstChunkDone) {
            const iterator = options?.existingIterator ?? streamGenerator[Symbol.asyncIterator]();
            let done = false;
            while (!done && !abortController.signal.aborted && !closed) {
              const step = await raceIdle(iterator.next(), 'chunk');
              done = Boolean(step.done);
              if (!done && step.value && !abortController.signal.aborted && !closed) {
                emitChunk(step.value, controller);
              }
            }
          }

          if (!abortController.signal.aborted && !closed) {
            const finalResponse = await raceIdle(responsePromise, 'final response');
            const finalText = finalResponse.text() || accumulated;
            if (finalText.startsWith(accumulated) && finalText.length > accumulated.length) {
              const tail = finalText.slice(accumulated.length);
              accumulated += tail;
              controller.enqueue(tail);
            }
            closed = true;
            controller.close();
            const finalUsage = finalResponse.usageMetadata as unknown as
              | Record<string, unknown>
              | undefined;
            onComplete?.({
              text: finalText,
              inferenceSource: finalResponse.inferenceSource ?? lastInferenceSource,
              usageMetadata: finalUsage ?? lastUsageMetadata,
            });
          } else if (!closed) {
            closed = true;
            controller.close();
          }
        } catch (error) {
          if (!closed) {
            closed = true;
            if (abortController.signal.aborted && !timedOut) {
              controller.close();
            } else {
              controller.error(error);
              onError?.(error);
            }
          }
        }
      })();
    },
    cancel() {
      closed = true;
      if (!abortController.signal.aborted) {
        abortController.abort();
      }
      void streamGenerator.return?.(undefined).catch(() => undefined);
    },
  });

  return readable;
}

/**
 * Safely extracts an optional string requestId from an unvalidated signal payload.
 */
export function extractRequestId(raw: unknown): string | undefined {
  let requestId: string | undefined;

  if (raw && typeof raw === 'object' && 'requestId' in raw) {
    const candidate = (raw as { requestId?: unknown }).requestId;
    if (typeof candidate === 'string' && candidate.length > 0) {
      requestId = candidate;
    }
  }

  return requestId;
}

/**
 * Formats unknown runtime errors into a structured FirebaseAiErrorResult.
 */
export function formatFirebaseAiError(
  error: unknown,
  operation: string,
  requestId?: string,
): FirebaseAiErrorResult {
  const errObj = error as { message?: unknown; code?: unknown } | null;
  const message =
    error instanceof Error
      ? error.message
      : typeof errObj?.message === 'string'
        ? errObj.message
        : String(error);
  const code = typeof errObj?.code === 'string' ? errObj.code : undefined;

  const formatted: FirebaseAiErrorResult = {
    operation,
    message,
    ...(code ? { code } : {}),
    ...(requestId ? { requestId } : {}),
    timestamp: Date.now(),
  };

  return formatted;
}
