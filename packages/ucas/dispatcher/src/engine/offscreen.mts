import {
  Uca,
  onDispositionChanged,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import { OffscreenLlmUca } from '@nhiko/uca-llm/engine/offscreen';
import {
  SignalType as LlmSignalType,
  DataType as LlmDataType,
} from '@nhiko/uca-llm/constants';
import { OffscreenStorage } from '@nhiko/capability-storage/engine/offscreen';
import {
  SignalType as StorageSignalType,
  DataType as StorageDataType,
} from '@nhiko/capability-storage/constants';
import {
  DISPATCHER_DEFAULT_FALLBACK_QUERY,
  DISPATCHER_DOMAIN_INSTRUCTIONS,
  DISPATCHER_INVALID_PORTAL_PLACEHOLDERS,
  DISPATCHER_PROMPT_CONTEXT_PREFIX,
  DISPATCHER_PROMPT_OUTPUT_RULE,
  DISPATCHER_STORAGE_KEYS,
  DISPATCHER_SYSTEM_INSTRUCTION,
  DISPATCHER_TARGET_CALL_EVENT,
  DISPATCHER_WEBMCP_TOOLS_PREFIX,
  DataType,
  SignalType,
} from '../constants.mts';
import {
  buildDynamicDispatcherToolJsonSchema,
  dispatcherAnalyzePayloadSchema,
  dispatcherDecisionSchema,
  dispatcherInteractPayloadSchema,
  dispatcherNavigatePayloadSchema,
  dispatcherStorePayloadSchema,
  formatDispatcherToolsForPrompt,
} from '../schema.mts';
import type {
  DispatcherBody,
  DispatcherDomain,
  DispatcherToolDescriptor,
  PendingDispatcherInference,
} from '../types.mts';

export class OffscreenDispatcherUca extends Uca<DispatcherBody> {
  static readonly __ID__ = 'offscreen-dispatcher';

  static override disposition = {
    aim: {
      name: 'Orquestador técnico stateless de despacho de herramientas (Navigate, Interact, Analyze)',
      description:
        'UCA inervada por OffscreenAssistantUca que coordina su propio OffscreenLlmUca aislado (isolatedBridge: true, useFreshClone: true) y expone handlers directos por dominio.',
      body: {
        hasLlmSession: false,
        isCreatingSession: false,
        sessionCreationId: 0,
        inferenceRequestId: 0,
        pendingInference: null,
        dispatchedEventId: 0,
        lastDispatched: null,
        storageSetEventId: 0,
        pendingStorageSet: null,
        errorEventId: 0,
        lastError: null,
        currentGoal: null,
        currentContext: null,
      },
    },
    reactTo: [
      SignalType.NAVIGATE,
      SignalType.INTERACT,
      SignalType.ANALYZE,
      SignalType.STORE,
      LlmSignalType.SESSION_CREATED,
      LlmSignalType.RESPONSE,
      LlmSignalType.ERROR,
      StorageSignalType.SET_COMPLETED,
      StorageSignalType.ERROR,
    ],
    inputs: [
      {
        signal: SignalType.NAVIGATE,
        type: DataType.NAVIGATE_PAYLOAD,
        schema: dispatcherNavigatePayloadSchema,
        description: 'Decidir herramienta de navegación tras confirmar estado navigate',
        handler: OffscreenDispatcherUca.prototype.handleNavigate,
      },
      {
        signal: SignalType.INTERACT,
        type: DataType.INTERACT_PAYLOAD,
        schema: dispatcherInteractPayloadSchema,
        description: 'Decidir herramienta DOM tras confirmar estado interaction',
        handler: OffscreenDispatcherUca.prototype.handleInteract,
      },
      {
        signal: SignalType.ANALYZE,
        type: DataType.ANALYZE_PAYLOAD,
        schema: dispatcherAnalyzePayloadSchema,
        description: 'Decidir herramienta de datos/RAG tras confirmar estado analize',
        handler: OffscreenDispatcherUca.prototype.handleAnalyze,
      },
      {
        signal: SignalType.STORE,
        type: DataType.STORE_PAYLOAD,
        schema: dispatcherStorePayloadSchema,
        description: 'Guardar requisitos de búsqueda y datos personales del usuario en Storage y UserData',
        handler: OffscreenDispatcherUca.prototype.handleStore,
      },
      {
        signal: LlmSignalType.SESSION_CREATED,
        type: LlmDataType.SESSION_CREATED_RESULT,
        description: 'Confirmar creación de sesión LLM aislada para Dispatcher',
        handler: OffscreenDispatcherUca.prototype.handleLlmSessionCreated,
      },
      {
        signal: LlmSignalType.RESPONSE,
        type: LlmDataType.RESPONSE_RESULT,
        description: 'Recibir decisión JSON { tool, args } desde OffscreenLlmUca',
        handler: OffscreenDispatcherUca.prototype.handleLlmResponse,
      },
      {
        signal: LlmSignalType.ERROR,
        type: LlmDataType.ERROR_RESULT,
        description: 'Capturar errores del LLM técnico de Dispatcher',
        handler: OffscreenDispatcherUca.prototype.handleLlmError,
      },
      {
        signal: StorageSignalType.SET_COMPLETED,
        type: StorageDataType.SET_COMPLETED,
        description: 'Confirmar persistencia de datos/requisitos en OffscreenStorage',
        handler: OffscreenDispatcherUca.prototype.handleStorageSetCompleted,
      },
      {
        signal: StorageSignalType.ERROR,
        type: StorageDataType.ERROR,
        description: 'Registrar errores de OffscreenStorage',
        handler: OffscreenDispatcherUca.prototype.handleStorageError,
      },
    ],
    outputs: [
      {
        signal: SignalType.DISPATCHED,
        type: DataType.DISPATCHED_RESULT,
        description: 'Emitir llamada *.call resuelta hacia OffscreenAssistantUca',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_RESULT,
        description: 'Emitir error de validación o inferencia en Dispatcher',
      },
      {
        signal: LlmSignalType.CREATE_SESSION,
        type: LlmDataType.CREATE_SESSION_PAYLOAD,
        description: 'Crear sesión LLM aislada (isolatedBridge: true) para Dispatcher',
      },
      {
        signal: LlmSignalType.INFER,
        type: LlmDataType.INFER_PAYLOAD,
        description: 'Ejecutar inferencia stateless (useFreshClone: true) con esquema podado',
      },
      {
        signal: StorageSignalType.SET,
        type: StorageDataType.SET,
        description: 'Persistir requisitos de búsqueda o datos del usuario en chrome.storage.local vía OffscreenStorage',
      },
    ],
  };

  override catalog() {
    return [
      this.addToCatalog(OffscreenLlmUca, { source: `${this.id}:${OffscreenLlmUca.__ID__}` }),
      this.addToCatalog(OffscreenStorage),
    ];
  }

  constructor(id: string = OffscreenDispatcherUca.__ID__) {
    super(id);
  }

  protected override onReady(): void {
    super.onReady?.();
    this.updateDisposition({
      isCreatingSession: true,
      sessionCreationId: (this.body?.sessionCreationId ?? 0) + 1,
    });
  }

  private buildDomainPrompt(
    domain: DispatcherDomain,
    payload: Record<string, unknown> & {
      workflowState?: string;
      tools?: DispatcherToolDescriptor[];
    },
  ): string {
    const { tools, ...contextPayload } = payload;
    const sections = [DISPATCHER_DOMAIN_INSTRUCTIONS[domain]];
    if (tools && tools.length > 0) {
      sections.push(
        `${DISPATCHER_WEBMCP_TOOLS_PREFIX}\n${formatDispatcherToolsForPrompt(tools)}`,
      );
    }
    sections.push(`${DISPATCHER_PROMPT_CONTEXT_PREFIX}\n${JSON.stringify(contextPayload)}`);
    sections.push(DISPATCHER_PROMPT_OUTPUT_RULE);
    return sections.join('\n\n');
  }

  private queueDomainInference(
    domain: DispatcherDomain,
    payload: Record<string, unknown> & {
      userText?: string;
      goal?: string;
      context?: string;
      requirements?: Record<string, unknown>;
      workflowState?: string;
      tools?: DispatcherToolDescriptor[];
      visibleLinks?: Array<{ text?: string; url: string }>;
    },
  ): void {
    const nextInference: PendingDispatcherInference = {
      domain,
      prompt: this.buildDomainPrompt(domain, payload),
      responseConstraint: buildDynamicDispatcherToolJsonSchema(payload.tools, domain),
      userText: payload.userText,
      goal: payload.goal,
      context: payload.context,
      requirements: payload.requirements,
      workflowState: payload.workflowState,
      tools: payload.tools,
      visibleLinks: payload.visibleLinks,
    };
    const needsSession = !this.body?.hasLlmSession && !this.body?.isCreatingSession;
    this.updateDisposition({
      currentGoal: payload.goal ?? payload.userText ?? this.body?.currentGoal ?? null,
      currentContext: payload.context ?? this.body?.currentContext ?? null,
      pendingInference: nextInference,
      ...(needsSession
        ? {
            isCreatingSession: true,
            sessionCreationId: (this.body?.sessionCreationId ?? 0) + 1,
          }
        : {
            inferenceRequestId: (this.body?.inferenceRequestId ?? 0) + 1,
          }),
    });
  }

  private dispatchDomainSignal<
    T extends { userText: string; goal?: string; context?: string },
  >(
    domain: Exclude<DispatcherDomain, 'store'>,
    schema: { safeParse: (input: unknown) => { success: true; data: T } | { success: false; error: { message: string } } },
    signal: Signal,
  ): void {
    const parsed = schema.safeParse(this.extractPayload(signal?.value));
    if (!parsed.success) {
      this.updateDisposition({
        lastError: { operation: `dispatcher.${domain}`, message: parsed.error.message },
        errorEventId: (this.body?.errorEventId ?? 0) + 1,
      });
    } else {
      console.log(`[OffscreenDispatcher] 🎯 Handler directo dispatcher.${domain}:`, parsed.data);
      this.queueDomainInference(domain, parsed.data);
    }
  }

  private handleNavigate(signal: Signal): void {
    this.dispatchDomainSignal('navigate', dispatcherNavigatePayloadSchema, signal);
  }

  private handleInteract(signal: Signal): void {
    this.dispatchDomainSignal('interact', dispatcherInteractPayloadSchema, signal);
  }

  private handleAnalyze(signal: Signal): void {
    this.dispatchDomainSignal('analyze', dispatcherAnalyzePayloadSchema, signal);
  }

  private handleStore(signal: Signal): void {
    const parsed = dispatcherStorePayloadSchema.safeParse(this.extractPayload(signal?.value));
    if (!parsed.success) {
      this.updateDisposition({
        lastError: { operation: 'dispatcher.store', message: parsed.error.message },
        errorEventId: (this.body?.errorEventId ?? 0) + 1,
      });
    } else {
      console.log('[OffscreenDispatcher] 💾 Handler directo dispatcher.store:', parsed.data);
      const hasStructuredRequirements =
        Boolean(parsed.data.requirements) &&
        Object.keys(parsed.data.requirements ?? {}).length > 0 &&
        !parsed.data.userData;
      if (hasStructuredRequirements && parsed.data.requirements) {
        const reqPayload = parsed.data.requirements;
        this.updateDisposition({
          currentGoal: parsed.data.goal ?? parsed.data.userText,
          currentContext: parsed.data.context ?? this.body?.currentContext ?? null,
          pendingStorageSet: {
            key: DISPATCHER_STORAGE_KEYS.REQUIREMENTS,
            value: { ...reqPayload, updatedAt: Date.now() },
          },
          storageSetEventId: (this.body?.storageSetEventId ?? 0) + 1,
          lastDispatched: {
            domain: 'store',
            targetEvent: DISPATCHER_TARGET_CALL_EVENT.store,
            name: 'save_requirements',
            tool: 'save_requirements',
            args: reqPayload,
            arguments: reqPayload,
            supported: true,
            callId: `store_${Date.now()}`,
            timestamp: Date.now(),
          },
          dispatchedEventId: (this.body?.dispatchedEventId ?? 0) + 1,
        });
      } else {
        this.queueDomainInference('store', parsed.data);
      }
    }
  }

  private handleLlmSessionCreated(_signal: Signal): void {
    const hasPending = Boolean(this.body?.pendingInference);
    console.log('[OffscreenDispatcher] ✅ Sesión LLM stateless lista.');
    this.updateDisposition({
      hasLlmSession: true,
      isCreatingSession: false,
      ...(hasPending ? { inferenceRequestId: (this.body?.inferenceRequestId ?? 0) + 1 } : {}),
    });
  }

  private buildFallbackSearchQuery(
    inference: PendingDispatcherInference,
    droppedUrl?: string,
  ): string {
    const req = (inference.requirements ?? {}) as {
      propertyTypes?: unknown;
      zones?: unknown;
      mustHave?: unknown;
    };
    const parts: string[] = [];
    if (Array.isArray(req.propertyTypes)) {
      parts.push(...req.propertyTypes.filter((v): v is string => typeof v === 'string' && v.trim().length > 0));
    }
    if (Array.isArray(req.zones)) {
      parts.push(...req.zones.filter((v): v is string => typeof v === 'string' && v.trim().length > 0));
    }
    if (Array.isArray(req.mustHave)) {
      parts.push(...req.mustHave.slice(0, 2).filter((v): v is string => typeof v === 'string' && v.trim().length > 0));
    }

    const fromRequirements = parts.join(' ').trim();
    const fromUser = (inference.userText ?? inference.goal ?? '').trim();
    const fromSlug = (droppedUrl ?? '')
      .replace(/^https?:\/\/[^/]+/i, '')
      .replace(/[^a-zA-Z0-9áéíóúÁÉÍÓÚñÑüÜ]+/g, ' ')
      .trim();

    return fromRequirements || fromUser || fromSlug || DISPATCHER_DEFAULT_FALLBACK_QUERY.es;
  }

  private sanitizeNavigateDecision(
    decision: { tool: string; args: Record<string, unknown> },
    inference?: PendingDispatcherInference | null,
  ): { tool: string; args: Record<string, unknown> } {
    let resolved = decision;
    const visibleLinks = inference?.visibleLinks ?? [];
    const groundingText = [
      inference?.userText ?? '',
      inference?.goal ?? '',
      inference?.context ?? '',
      ...visibleLinks.map((link) => `${link.text ?? ''} ${link.url}`),
    ]
      .join(' ')
      .toLowerCase();

    if (inference?.domain === 'navigate' && decision.tool === 'search') {
      const rawPortal = typeof decision.args.portal === 'string' ? decision.args.portal.trim() : '';
      const lowerPortal = rawPortal.toLowerCase();
      const isValidPortal =
        rawPortal.length >= 2 &&
        !DISPATCHER_INVALID_PORTAL_PLACEHOLDERS.includes(lowerPortal) &&
        groundingText.includes(lowerPortal);
      if ('portal' in decision.args && !isValidPortal) {
        const { portal: _droppedPortal, ...cleanArgs } = decision.args;
        resolved = { tool: 'search', args: cleanArgs };
      }
    } else if (
      inference?.domain === 'navigate' &&
      (decision.tool === 'navigate' || decision.tool === 'open_tab')
    ) {
      const candidateRaw = String(
        decision.args.url ??
          decision.args.targetUrl ??
          decision.args.link ??
          decision.args.site ??
          decision.args.website ??
          decision.args.portal ??
          '',
      ).trim();

      if (candidateRaw) {
        let parsedHost = '';
        let parsedBrand = '';
        let parsedPath = '';
        let parsedOrigin = '';

        try {
          const normalizedUrl = /^https?:\/\//i.test(candidateRaw)
            ? candidateRaw
            : `https://${candidateRaw}`;
          const parsedUrl = new URL(normalizedUrl);
          parsedOrigin = parsedUrl.origin;
          parsedHost = parsedUrl.hostname.replace(/^www\./i, '').toLowerCase();
          parsedBrand = parsedHost.split('.')[0] ?? '';
          parsedPath =
            parsedUrl.pathname && parsedUrl.pathname !== '/'
              ? parsedUrl.pathname.replace(/\/+$/, '').toLowerCase()
              : '';
        } catch {
          parsedHost = candidateRaw.toLowerCase();
          parsedBrand = parsedHost;
        }

        const isHostOrBrandGrounded = Boolean(
          (parsedHost && groundingText.includes(parsedHost)) ||
            (parsedBrand.length >= 3 && groundingText.includes(parsedBrand)) ||
            groundingText.includes(candidateRaw.toLowerCase()),
        );
        const isPathGrounded = !parsedPath || groundingText.includes(parsedPath);

        if (!isHostOrBrandGrounded) {
          const fallbackQuery = this.buildFallbackSearchQuery(inference, candidateRaw);
          console.warn(
            `[OffscreenDispatcher] 🛡️ URL no fundamentada bloqueada ("${candidateRaw}") -> search("${fallbackQuery}")`,
          );
          resolved = {
            tool: 'search',
            args: {
              query: fallbackQuery,
              ...(typeof decision.args.location === 'string' && decision.args.location.trim()
                ? { location: decision.args.location }
                : {}),
            },
          };
        } else if (!isPathGrounded && parsedOrigin) {
          const fallbackQuery = this.buildFallbackSearchQuery(inference, candidateRaw);
          console.warn(
            `[OffscreenDispatcher] 🛡️ Ruta inventada bloqueada ("${candidateRaw}") -> search con portal "${parsedBrand}"`,
          );
          resolved = {
            tool: 'search',
            args: {
              query: fallbackQuery,
              ...(parsedBrand.length >= 3 &&
              !DISPATCHER_INVALID_PORTAL_PLACEHOLDERS.includes(parsedBrand)
                ? { portal: parsedBrand }
                : {}),
            },
          };
        } else if (!parsedPath && parsedBrand.length >= 3 && visibleLinks.length > 0) {
          const exactRootMatched = visibleLinks.some(
            (link) => link.url.replace(/\/+$/, '').toLowerCase() === parsedOrigin.toLowerCase(),
          );
          const deepMatch = visibleLinks.find((link) => {
            let matchesBrand = false;
            try {
              const linkUrl = new URL(link.url);
              const linkHost = linkUrl.hostname.replace(/^www\./i, '').toLowerCase();
              matchesBrand =
                linkHost.includes(parsedBrand) &&
                Boolean(linkUrl.pathname && linkUrl.pathname !== '/');
            } catch {
              matchesBrand = false;
            }
            return matchesBrand;
          });
          if (!exactRootMatched && deepMatch) {
            console.log(
              `[OffscreenDispatcher] 🔗 Enlace SERP profundo aplicado (${candidateRaw} -> ${deepMatch.url})`,
            );
            resolved = {
              tool: decision.tool,
              args: { ...decision.args, url: deepMatch.url },
            };
          }
        }
      } else {
        const fallbackQuery = this.buildFallbackSearchQuery(inference);
        resolved = { tool: 'search', args: { query: fallbackQuery } };
      }
    }

    return resolved;
  }

  private sanitizeInteractDecision(
    decision: { tool: string; args: Record<string, unknown> },
    inference?: PendingDispatcherInference | null,
  ): { tool: string; args: Record<string, unknown> } {
    let resolved = decision;
    if (inference?.domain === 'interact' && decision.tool === 'filter_page') {
      const cleanedArgs: Record<string, unknown> = { ...decision.args };
      const req = (inference.requirements ?? {}) as Record<string, unknown>;
      const positiveKeys = [
        'minPrice',
        'maxPrice',
        'minRooms',
        'minBathrooms',
        'minAreaM2',
        'minFloor',
      ];
      for (const key of positiveKeys) {
        const rawVal = cleanedArgs[key];
        if (
          rawVal === null ||
          (typeof rawVal === 'number' && (!Number.isFinite(rawVal) || rawVal <= 0))
        ) {
          delete cleanedArgs[key];
        }
      }

      const argMin = typeof cleanedArgs.minPrice === 'number' ? cleanedArgs.minPrice : NaN;
      const argMax = typeof cleanedArgs.maxPrice === 'number' ? cleanedArgs.maxPrice : NaN;
      const reqMin = typeof req.minPrice === 'number' && req.minPrice > 0 ? req.minPrice : 0;
      if (Number.isFinite(argMin) && Number.isFinite(argMax) && argMin >= argMax) {
        if (!(reqMin > 0 && reqMin === argMin)) {
          delete cleanedArgs.minPrice;
        }
      }

      const reqMax = typeof req.maxPrice === 'number' && req.maxPrice > 0 ? req.maxPrice : 0;
      const effectiveMax = Number.isFinite(argMax) && argMax > 0 ? argMax : reqMax;
      if (cleanedArgs.operation === 'rent' && req.operation !== 'rent') {
        if (req.operation === 'buy' || effectiveMax >= 50000) {
          cleanedArgs.operation = 'buy';
        } else {
          delete cleanedArgs.operation;
        }
      }

      resolved = { tool: decision.tool, args: cleanedArgs };
    }
    return resolved;
  }

  private pruneToolArgs(
    args: Record<string, unknown>,
    selectedTool?: DispatcherToolDescriptor,
  ): Record<string, unknown> {
    const schemaProperties = selectedTool?.inputSchema?.properties;
    let resolvedArgs = args;
    if (schemaProperties) {
      const allowedKeys = new Set(Object.keys(schemaProperties));
      const filtered: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(args)) {
        if (allowedKeys.has(key) && value !== undefined) {
          filtered[key] = value;
        }
      }
      resolvedArgs = filtered;
    }
    return resolvedArgs;
  }

  private handleLlmResponse(signal: Signal): void {
    const payload = this.extractPayload<{ text?: string }>(signal?.value);
    const rawText = (payload?.text ?? '').trim();
    const pendingInference = this.body?.pendingInference;
    const domain = pendingInference?.domain;
    if (rawText && domain) {
      let parsedDecision: { tool: string; args: Record<string, unknown> } | null = null;
      try {
        const jsonObj = JSON.parse(rawText);
        const validated = dispatcherDecisionSchema.safeParse(jsonObj);
        if (validated.success) {
          const navSanitized = this.sanitizeNavigateDecision(validated.data, pendingInference);
          parsedDecision = this.sanitizeInteractDecision(navSanitized, pendingInference);
        }
      } catch {
        parsedDecision = null;
      }

      if (parsedDecision) {
        const selectedTool = pendingInference.tools?.find(
          (tool) => tool.name === parsedDecision.tool,
        );
        const prunedArgs = this.pruneToolArgs(parsedDecision.args, selectedTool);
        const callId = `${domain}_${Date.now()}`;
        const targetEvent =
          selectedTool?.targetEvent ?? DISPATCHER_TARGET_CALL_EVENT[domain];
        const isStorageTool =
          parsedDecision.tool === 'save_requirements' ||
          parsedDecision.tool === 'save_user_data';
        const storageKey =
          parsedDecision.tool === 'save_user_data'
            ? DISPATCHER_STORAGE_KEYS.USER_PROFILE
            : DISPATCHER_STORAGE_KEYS.REQUIREMENTS;
        console.log(
          `[OffscreenDispatcher] ⚡ Decisión (${domain}) -> ${targetEvent}:`,
          parsedDecision.tool,
          prunedArgs,
        );
        this.updateDisposition({
          pendingInference: null,
          ...(isStorageTool
            ? {
                pendingStorageSet: {
                  key: storageKey,
                  value: { ...prunedArgs, updatedAt: Date.now() },
                },
                storageSetEventId: (this.body?.storageSetEventId ?? 0) + 1,
              }
            : {}),
          lastDispatched: {
            domain,
            targetEvent,
            name: parsedDecision.tool,
            tool: parsedDecision.tool,
            args: prunedArgs,
            arguments: prunedArgs,
            supported: true,
            callId,
            timestamp: Date.now(),
          },
          dispatchedEventId: (this.body?.dispatchedEventId ?? 0) + 1,
        });
      } else {
        this.updateDisposition({
          pendingInference: null,
          lastError: {
            operation: `dispatcher.${domain}`,
            message: `Respuesta LLM inválida: ${rawText}`,
          },
          errorEventId: (this.body?.errorEventId ?? 0) + 1,
        });
      }
    }
  }

  private handleLlmError(signal: Signal): void {
    const payload = this.extractPayload<{ message?: string }>(signal?.value);
    const message = payload?.message ?? 'Error desconocido en LLM de Dispatcher';
    console.warn('[OffscreenDispatcher] ⚠️ Error LLM:', message);
    this.updateDisposition({
      isCreatingSession: false,
      pendingInference: null,
      lastError: { operation: 'dispatcher.llm', message },
      errorEventId: (this.body?.errorEventId ?? 0) + 1,
    });
  }

  private handleStorageSetCompleted(signal: Signal): void {
    const payload = this.extractPayload<{ key?: string }>(signal?.value);
    if (payload?.key) {
      console.log(`[OffscreenDispatcher] 💾 Persistido en Storage (${payload.key}).`);
    }
  }

  private handleStorageError(signal: Signal): void {
    const payload = this.extractPayload<{ message?: string }>(signal?.value);
    if (payload?.message) {
      console.warn('[OffscreenDispatcher] ⚠️ Error de Storage:', payload.message);
    }
  }

  @onDispositionChanged<number>('sessionCreationId')
  private onSessionCreationIdChanged(creationId?: number): void {
    if (creationId) {
      this.pulse(LlmSignalType.CREATE_SESSION, {
        language: 'es',
        systemInstruction: DISPATCHER_SYSTEM_INSTRUCTION,
        isolatedBridge: true,
      });
    }
  }

  @onDispositionChanged<number>('inferenceRequestId')
  private onInferenceRequestIdChanged(requestId?: number): void {
    const pending = this.body?.pendingInference;
    if (requestId && pending && this.body?.hasLlmSession) {
      this.pulse(LlmSignalType.INFER, {
        prompt: pending.prompt,
        useFreshClone: true,
        omitResponseConstraintInput: true,
        responseConstraint: pending.responseConstraint,
      });
    }
  }

  @onDispositionChanged<number>('dispatchedEventId')
  private onDispatchedEventIdChanged(eventId?: number): void {
    const dispatched = this.body?.lastDispatched;
    if (eventId && dispatched) {
      this.pulse(SignalType.DISPATCHED, dispatched);
    }
  }

  @onDispositionChanged<number>('storageSetEventId')
  private onStorageSetEventIdChanged(eventId?: number): void {
    const pending = this.body?.pendingStorageSet;
    if (eventId && pending) {
      this.pulse(StorageSignalType.SET, {
        key: pending.key,
        value: pending.value,
      });
    }
  }

  @onDispositionChanged<number>('errorEventId')
  private onErrorEventIdChanged(eventId?: number): void {
    const err = this.body?.lastError;
    if (eventId && err) {
      this.pulse(SignalType.ERROR, err);
    }
  }
}
