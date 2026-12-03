import {
  Uca,
  onDispositionChanged,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import {
  SignalType as StorageSignalType,
  DataType as StorageDataType,
} from '@nhiko/capability-storage/constants';
import { evaluatePropertyRequirementsMatch } from '@nhiko/capability-side-panel/scoring';
import {
  USER_DATA_UCA_ID,
  DEFAULT_USER_DATA_BODY,
  USER_DATA_REQUIREMENTS_KEY,
  USER_DATA_PROFILE_KEY,
  USER_DATA_PROPERTIES_INDEX_KEY,
  USER_DATA_PROPERTY_DETAIL_PREFIX,
  USER_DATA_APPOINTMENTS_KEY,
  USER_DATA_FAVORITE_PAGES_KEY,
  USER_DATA_ADVISOR_KNOWLEDGE_KEY,
  DEFAULT_ADVISOR_KNOWLEDGE,
  MAX_STORED_PROPERTIES,
  MAX_STORED_APPOINTMENTS,
  MAX_STORED_FAVORITE_PAGES,
  MAX_STORED_KNOWLEDGE,
  DEFAULT_QUERY_LIMIT,
} from './constants.mts';
import {
  buildStableEntityId,
  extractListingMetricsFromText,
  formatRequirementsSummary,
  mergeUniqueStrings,
  normalizeTextForMatch,
} from './helpers.mts';
import {
  saveRequirementsInputSchema,
  saveUserProfileInputSchema,
  savePropertyInputSchema,
  ingestListingsInputSchema,
  queryPropertiesInputSchema,
  saveAppointmentInputSchema,
  queryAppointmentsInputSchema,
  saveFavoritePageInputSchema,
  queryFavoritePagesInputSchema,
  buildUserReportInputSchema,
  queryAdvisorKnowledgeInputSchema,
  saveAdvisorKnowledgeInputSchema,
  userDataResultSchema,
  userDataErrorSchema,
} from './schema.mts';
import {
  SignalType,
  DataType,
  type UserDataBody,
  type UserRequirements,
  type UserProfile,
  type UserPropertySummary,
  type UserPropertyDetail,
  type UserAppointment,
  type UserFavoritePage,
  type AdvisorKnowledgeEntry,
  type UserDataResult,
  type UserDataError,
  type UserDataSnapshot,
} from './types.mts';

export abstract class BaseUserDataUca extends Uca<UserDataBody> {
  public static readonly __ID__: string = USER_DATA_UCA_ID;
  public static override purpose: string =
    'Recolectar, estructurar y consultar en modo RAG determinista los datos inmobiliarios del usuario (pisos, citas, requisitos y páginas favoritas)';

  public static override disposition: Disposition<UserDataBody> = {
    aim: {
      description: BaseUserDataUca.purpose,
      body: {} as UserDataBody,
    },
    reactTo: [
      SignalType.SAVE_REQUIREMENTS,
      SignalType.SAVE_USER_DATA,
      SignalType.GET_REQUIREMENTS,
      SignalType.SAVE_PROPERTY,
      SignalType.INGEST_LISTINGS,
      SignalType.QUERY_PROPERTIES,
      SignalType.SAVE_APPOINTMENT,
      SignalType.QUERY_APPOINTMENTS,
      SignalType.SAVE_FAVORITE_PAGE,
      SignalType.QUERY_FAVORITE_PAGES,
      SignalType.BUILD_REPORT,
      SignalType.QUERY_ADVISOR_KNOWLEDGE,
      SignalType.SAVE_ADVISOR_KNOWLEDGE,
      SignalType.CALL,
      StorageSignalType.GOT,
      StorageSignalType.SET_COMPLETED,
      StorageSignalType.ERROR,
    ],
    inputs: [
      {
        signal: SignalType.SAVE_REQUIREMENTS,
        type: DataType.SAVE_REQUIREMENTS_PAYLOAD,
        schema: saveRequirementsInputSchema,
        handler: BaseUserDataUca.prototype.handleSaveRequirements as any,
        description: 'Guardar o actualizar requisitos de búsqueda inmobiliaria del usuario',
      },
      {
        signal: SignalType.SAVE_USER_DATA,
        type: DataType.SAVE_USER_DATA_PAYLOAD,
        schema: saveUserProfileInputSchema,
        handler: BaseUserDataUca.prototype.handleSaveUserData as any,
        description: 'Guardar o actualizar datos de perfil/contacto y notas personales del usuario',
      },
      {
        signal: SignalType.GET_REQUIREMENTS,
        type: DataType.GET_REQUIREMENTS_PAYLOAD,
        handler: BaseUserDataUca.prototype.handleGetRequirements as any,
        description: 'Consultar los requisitos activos del usuario',
      },
      {
        signal: SignalType.SAVE_PROPERTY,
        type: DataType.SAVE_PROPERTY_PAYLOAD,
        schema: savePropertyInputSchema,
        handler: BaseUserDataUca.prototype.handleSaveProperty as any,
        description: 'Guardar o actualizar una vivienda en el índice y su ficha detallada por clave',
      },
      {
        signal: SignalType.INGEST_LISTINGS,
        type: DataType.INGEST_LISTINGS_PAYLOAD,
        schema: ingestListingsInputSchema,
        handler: BaseUserDataUca.prototype.handleIngestListings as any,
        description: 'Indexar automáticamente listados detectados en portales sin gastar inferencia LLM',
      },
      {
        signal: SignalType.QUERY_PROPERTIES,
        type: DataType.QUERY_PROPERTIES_PAYLOAD,
        schema: queryPropertiesInputSchema,
        handler: BaseUserDataUca.prototype.handleQueryProperties as any,
        description: 'Consultar y filtrar pisos guardados del usuario en modo RAG determinista (<1ms)',
      },
      {
        signal: SignalType.SAVE_APPOINTMENT,
        type: DataType.SAVE_APPOINTMENT_PAYLOAD,
        schema: saveAppointmentInputSchema,
        handler: BaseUserDataUca.prototype.handleSaveAppointment as any,
        description: 'Registrar, reprogramar o cancelar una cita de visita inmobiliaria',
      },
      {
        signal: SignalType.QUERY_APPOINTMENTS,
        type: DataType.QUERY_APPOINTMENTS_PAYLOAD,
        schema: queryAppointmentsInputSchema,
        handler: BaseUserDataUca.prototype.handleQueryAppointments as any,
        description: 'Consultar citas y visitas programadas del usuario',
      },
      {
        signal: SignalType.SAVE_FAVORITE_PAGE,
        type: DataType.SAVE_FAVORITE_PAGE_PAYLOAD,
        schema: saveFavoritePageInputSchema,
        handler: BaseUserDataUca.prototype.handleSaveFavoritePage as any,
        description: 'Guardar una página o portal en favoritos del usuario',
      },
      {
        signal: SignalType.QUERY_FAVORITE_PAGES,
        type: DataType.QUERY_FAVORITE_PAGES_PAYLOAD,
        schema: queryFavoritePagesInputSchema,
        handler: BaseUserDataUca.prototype.handleQueryFavoritePages as any,
        description: 'Consultar páginas y portales favoritos del usuario',
      },
      {
        signal: SignalType.BUILD_REPORT,
        type: DataType.BUILD_REPORT_PAYLOAD,
        schema: buildUserReportInputSchema,
        handler: BaseUserDataUca.prototype.handleBuildReport as any,
        description: 'Generar informe consolidado de criterios, pisos, citas y favoritos',
      },
      {
        signal: SignalType.QUERY_ADVISOR_KNOWLEDGE,
        type: DataType.QUERY_ADVISOR_KNOWLEDGE_PAYLOAD,
        schema: queryAdvisorKnowledgeInputSchema,
        handler: BaseUserDataUca.prototype.handleQueryAdvisorKnowledge as any,
        description: 'Consultar RAG de tasación, inspección técnica, hipotecas, Euríbor y fuentes oficiales',
      },
      {
        signal: SignalType.SAVE_ADVISOR_KNOWLEDGE,
        type: DataType.SAVE_ADVISOR_KNOWLEDGE_PAYLOAD,
        schema: saveAdvisorKnowledgeInputSchema,
        handler: BaseUserDataUca.prototype.handleSaveAdvisorKnowledge as any,
        description: 'Guardar o actualizar conocimiento técnico o macroeconómico en RAG local',
      },
      {
        signal: SignalType.CALL,
        type: DataType.CALL_PAYLOAD,
        handler: BaseUserDataUca.prototype.handleToolCall as any,
        description: 'Ejecutar herramienta canónica del dominio userData despachada por Actions UCA',
      },
      {
        signal: StorageSignalType.GOT,
        type: StorageDataType.GOT,
        handler: BaseUserDataUca.prototype.handleStorageGot as any,
        description: 'Recibir datos hidratados o fichas detalladas desde Storage Capability',
      },
      {
        signal: StorageSignalType.SET_COMPLETED,
        type: StorageDataType.SET_COMPLETED,
        handler: BaseUserDataUca.prototype.handleStorageWriteSettled as any,
        description: 'Avanzar cola FIFO de persistencia en Storage Capability',
      },
      {
        signal: StorageSignalType.ERROR,
        type: StorageDataType.ERROR,
        handler: BaseUserDataUca.prototype.handleStorageError as any,
        description: 'Gestionar errores reactivos de lectura/escritura en Storage Capability',
      },
    ],
    outputs: [
      {
        signal: SignalType.RESULT,
        type: DataType.RESULT_PAYLOAD,
        schema: userDataResultSchema,
        description: 'Resultado estructurado y resumen compacto de operación o consulta RAG en userData',
      },
      {
        signal: SignalType.SNAPSHOT,
        type: DataType.SNAPSHOT_PAYLOAD,
        description: 'Snapshot ligero del estado actual de datos del usuario',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_PAYLOAD,
        schema: userDataErrorSchema,
        description: 'Error de validación o almacenamiento en userData',
      },
      {
        signal: 'communication.set',
        type: 'communication.set.payload',
        description: 'Sincronización reactiva de snapshot y resultados en Session Storage',
      },
      {
        signal: StorageSignalType.GET,
        type: StorageDataType.GET,
        description: 'Solicitar lectura reactiva de claves a Storage Capability',
      },
      {
        signal: StorageSignalType.SET,
        type: StorageDataType.SET,
        description: 'Solicitar escritura reactiva de entradas a Storage Capability',
      },
    ],
  };

  public constructor(id: string = USER_DATA_UCA_ID) {
    super(id);
  }

  protected buildInitialHydratePatch(): Partial<UserDataBody> {
    return {
      pendingStorageRead: {
        kind: 'hydrate',
        keys: [
          USER_DATA_REQUIREMENTS_KEY,
          USER_DATA_PROFILE_KEY,
          USER_DATA_PROPERTIES_INDEX_KEY,
          USER_DATA_APPOINTMENTS_KEY,
          USER_DATA_FAVORITE_PAGES_KEY,
          USER_DATA_ADVISOR_KNOWLEDGE_KEY,
        ],
      },
      storageReadEventId: (this.body?.storageReadEventId ?? 0) + 1,
    };
  }

  protected override onReady(): void {
    this.updateDisposition(this.buildInitialHydratePatch());
  }

  protected buildStorageWritePatch(entries: Record<string, unknown>): Partial<UserDataBody> {
    const existing = this.body?.pendingStorageWrites ?? [];
    const nextQueue = [...existing, entries];
    return {
      pendingStorageWrites: nextQueue,
      ...(existing.length === 0
        ? { storageWriteEventId: (this.body?.storageWriteEventId ?? 0) + 1 }
        : {}),
    };
  }

  @onDispositionChanged<number>('storageReadEventId')
  protected onStorageReadRequested(eventId?: number): void {
    const pending = this.body?.pendingStorageRead;
    if (eventId && pending && pending.keys.length > 0) {
      this.pulse(StorageSignalType.GET, { keys: pending.keys });
    }
  }

  @onDispositionChanged<number>('storageWriteEventId')
  protected onStorageWriteRequested(eventId?: number): void {
    const head = this.body?.pendingStorageWrites?.[0];
    if (eventId && head) {
      this.pulse(StorageSignalType.SET, { entries: head });
    }
  }

  protected handleStorageGot(signal: Signal): void {
    const pending = this.body?.pendingStorageRead;
    const payload = (signal?.value ?? {}) as { entries?: Record<string, unknown> };
    const entries = payload.entries ?? {};
    if (pending?.kind === 'hydrate') {
      const rawReq = entries[USER_DATA_REQUIREMENTS_KEY] as UserRequirements | undefined;
      const rawProfile = entries[USER_DATA_PROFILE_KEY] as UserProfile | undefined;
      const rawProps = entries[USER_DATA_PROPERTIES_INDEX_KEY] as UserPropertySummary[] | undefined;
      const rawAppts = entries[USER_DATA_APPOINTMENTS_KEY] as UserAppointment[] | undefined;
      const rawFavs = entries[USER_DATA_FAVORITE_PAGES_KEY] as UserFavoritePage[] | undefined;
      const rawKnowledge = entries[USER_DATA_ADVISOR_KNOWLEDGE_KEY] as AdvisorKnowledgeEntry[] | undefined;
      const needsSeedKnowledge = !Array.isArray(rawKnowledge) || rawKnowledge.length === 0;
      const seededKnowledge = needsSeedKnowledge ? [...DEFAULT_ADVISOR_KNOWLEDGE] : rawKnowledge;
      const seedWritePatch = needsSeedKnowledge
        ? this.buildStorageWritePatch({ [USER_DATA_ADVISOR_KNOWLEDGE_KEY]: seededKnowledge })
        : {};

      this.updateDisposition({
        pendingStorageRead: null,
        hydrated: true,
        requirements: this.body?.requirements ?? rawReq ?? null,
        userProfile: this.body?.userProfile ?? rawProfile ?? null,
        propertiesIndex:
          (this.body?.propertiesIndex?.length ?? 0) > 0
            ? this.body!.propertiesIndex
            : Array.isArray(rawProps)
              ? rawProps
              : [],
        appointments:
          (this.body?.appointments?.length ?? 0) > 0
            ? this.body!.appointments
            : Array.isArray(rawAppts)
              ? rawAppts
              : [],
        favoritePages:
          (this.body?.favoritePages?.length ?? 0) > 0
            ? this.body!.favoritePages
            : Array.isArray(rawFavs)
              ? rawFavs
              : [],
        advisorKnowledge: seededKnowledge,
        snapshotEventId: (this.body?.snapshotEventId ?? 0) + 1,
        ...seedWritePatch,
      });
    } else if (pending?.kind === 'query-properties-details') {
      const filtered = pending.filtered ?? [];
      const totalStored = pending.totalStored ?? (this.body?.propertiesIndex ?? []).length;
      const detailsById = entries as Record<string, UserPropertyDetail>;
      const result = this.buildQueryPropertiesResult(filtered, totalStored, pending.callId, detailsById);
      this.updateDisposition({
        pendingStorageRead: null,
        ...(pending.callId ? { lastProcessedCallId: pending.callId } : {}),
        lastResult: result,
        resultEventId: (this.body?.resultEventId ?? 0) + 1,
      });
    }
  }

  protected handleStorageWriteSettled(_signal: Signal): void {
    const queue = this.body?.pendingStorageWrites ?? [];
    if (queue.length > 0) {
      const remaining = queue.slice(1);
      this.updateDisposition({
        pendingStorageWrites: remaining,
        ...(remaining.length > 0
          ? { storageWriteEventId: (this.body?.storageWriteEventId ?? 0) + 1 }
          : {}),
      });
    }
  }

  private buildPendingReadErrorPatch(
    pendingRead: NonNullable<UserDataBody['pendingStorageRead']>,
    err: { operation?: string; message?: string },
  ): Partial<UserDataBody> {
    let patch: Partial<UserDataBody>;
    if (pendingRead.kind === 'query-properties-details') {
      const filtered = pendingRead.filtered ?? [];
      const totalStored = pendingRead.totalStored ?? (this.body?.propertiesIndex ?? []).length;
      const result = this.buildQueryPropertiesResult(filtered, totalStored, pendingRead.callId, {});
      patch = {
        pendingStorageRead: null,
        ...(pendingRead.callId ? { lastProcessedCallId: pendingRead.callId } : {}),
        lastResult: result,
        resultEventId: (this.body?.resultEventId ?? 0) + 1,
      };
    } else {
      patch = {
        pendingStorageRead: null,
        hydrated: true,
        lastError: { operation: err.operation ?? 'hydrate', message: err.message ?? 'Storage error' },
        errorEventId: (this.body?.errorEventId ?? 0) + 1,
      };
    }
    return patch;
  }

  protected handleStorageError(signal: Signal): void {
    const err = (signal?.value ?? {}) as { operation?: string; message?: string };
    const pendingRead = this.body?.pendingStorageRead;
    const queue = this.body?.pendingStorageWrites ?? [];
    if (pendingRead?.kind === 'query-properties-details' || pendingRead?.kind === 'hydrate') {
      this.updateDisposition(this.buildPendingReadErrorPatch(pendingRead, err));
    } else if (queue.length > 0) {
      const remaining = queue.slice(1);
      this.updateDisposition({
        pendingStorageWrites: remaining,
        ...(remaining.length > 0
          ? { storageWriteEventId: (this.body?.storageWriteEventId ?? 0) + 1 }
          : {}),
      });
    }
  }

  protected buildSnapshot(
    requirements: UserRequirements | null,
    propertiesIndex: readonly UserPropertySummary[],
    appointments: readonly UserAppointment[],
    favoritePages: readonly UserFavoritePage[],
  ): UserDataSnapshot {
    const favoritesCount = propertiesIndex.filter((p) => p.status === 'favorite').length;
    const activeAppts = appointments.filter((a) => a.status === 'scheduled').length;
    return {
      requirements,
      propertiesCount: propertiesIndex.length,
      favoritesCount,
      appointmentsCount: activeAppts,
      favoritePagesCount: favoritePages.length,
      requirementsSummary: formatRequirementsSummary(requirements),
      updatedAt: Date.now(),
    };
  }

  @onDispositionChanged<number>('resultEventId')
  protected onResultEventIdChanged(eventId?: number): void {
    const res = this.body?.lastResult;
    if (eventId && res) {
      this.pulse(SignalType.RESULT, res);
    }
  }

  @onDispositionChanged<number>('resultEventId')
  protected onResultEventSyncStorage(eventId?: number): void {
    const res = this.body?.lastResult;
    if (eventId && res) {
      this.pulse('communication.set', {
        event: SignalType.RESULT,
        value: res,
      });
    }
  }

  @onDispositionChanged<number>('snapshotEventId')
  protected onSnapshotEventIdChanged(eventId?: number): void {
    if (eventId) {
      const snapshot = this.buildSnapshot(
        this.body?.requirements ?? null,
        this.body?.propertiesIndex ?? [],
        this.body?.appointments ?? [],
        this.body?.favoritePages ?? [],
      );
      this.pulse(SignalType.SNAPSHOT, snapshot);
    }
  }

  @onDispositionChanged<number>('snapshotEventId')
  protected onSnapshotSyncStorage(eventId?: number): void {
    if (eventId) {
      const snapshot = this.buildSnapshot(
        this.body?.requirements ?? null,
        this.body?.propertiesIndex ?? [],
        this.body?.appointments ?? [],
        this.body?.favoritePages ?? [],
      );
      this.pulse('communication.set', {
        event: SignalType.SNAPSHOT,
        value: snapshot,
      });
    }
  }

  @onDispositionChanged<number>('errorEventId')
  protected onErrorEventIdChanged(eventId?: number): void {
    const err = this.body?.lastError;
    if (eventId && err) {
      this.pulse(SignalType.ERROR, err);
    }
  }

  protected emitValidationOrStorageError(operation: string, err: unknown): void {
    const message = err instanceof Error ? err.message : String(err);
    const errorObj: UserDataError = { operation, message };
    this.updateDisposition({
      lastError: errorObj,
      errorEventId: (this.body?.errorEventId ?? 0) + 1,
    });
  }

  public handleSaveRequirements(signal: Signal): void {
    const parsed = saveRequirementsInputSchema.safeParse(this.extractPayload(signal?.value));
    if (!parsed.success) {
      this.emitValidationOrStorageError('save_requirements', parsed.error.message);
    } else {
      const input = parsed.data;
      const prev = this.body?.requirements ?? null;
      const prevNewBuild = prev?.newBuild;
      const shouldReplace = Boolean(input.replace);
      const replacePropertyTypes = Boolean(shouldReplace && input.propertyTypes && input.propertyTypes.length > 0);
      const replaceZones = Boolean(shouldReplace && input.zones && input.zones.length > 0);
      const replaceMustHave = Boolean(shouldReplace && input.mustHave && input.mustHave.length > 0);
      const replaceDealBreakers = Boolean(shouldReplace && input.dealBreakers && input.dealBreakers.length > 0);
      const replaceAmenities = Boolean(
        shouldReplace && input.newBuild?.commonAmenities && input.newBuild.commonAmenities.length > 0,
      );
      const mergedNewBuild =
        input.newBuild || prevNewBuild
          ? {
              constructionPhase: input.newBuild?.constructionPhase ?? prevNewBuild?.constructionPhase,
              maxDeliveryYear: input.newBuild?.maxDeliveryYear ?? prevNewBuild?.maxDeliveryYear,
              energyRating: input.newBuild?.energyRating ?? prevNewBuild?.energyRating,
              includesGarageAndStorage:
                input.newBuild?.includesGarageAndStorage ?? prevNewBuild?.includesGarageAndStorage,
              commonAmenities: mergeUniqueStrings(
                prevNewBuild?.commonAmenities ?? [],
                input.newBuild?.commonAmenities,
                replaceAmenities,
              ),
            }
          : undefined;
      const prevResale = prev?.resale;
      const mergedResale =
        input.resale || prevResale
          ? {
              condition: input.resale?.condition ?? prevResale?.condition,
              maxRenovationBudget:
                input.resale?.maxRenovationBudget ?? prevResale?.maxRenovationBudget,
              minYearBuilt: input.resale?.minYearBuilt ?? prevResale?.minYearBuilt,
              requiresElevator: input.resale?.requiresElevator ?? prevResale?.requiresElevator,
              iteAndDerramasClean:
                input.resale?.iteAndDerramasClean ?? prevResale?.iteAndDerramasClean,
              orientation: input.resale?.orientation ?? prevResale?.orientation,
            }
          : undefined;
      const nextReq: UserRequirements = {
        operation: input.operation ?? prev?.operation,
        buildingType: input.buildingType ?? prev?.buildingType,
        propertyTypes: mergeUniqueStrings(prev?.propertyTypes ?? [], input.propertyTypes, replacePropertyTypes),
        zones: mergeUniqueStrings(prev?.zones ?? [], input.zones, replaceZones),
        minPrice: input.minPrice ?? prev?.minPrice,
        maxPrice: input.maxPrice ?? prev?.maxPrice,
        minRooms: input.minRooms ?? prev?.minRooms,
        minBathrooms: input.minBathrooms ?? prev?.minBathrooms,
        minAreaM2: input.minAreaM2 ?? prev?.minAreaM2,
        minFloor: input.minFloor ?? prev?.minFloor,
        mustHave: mergeUniqueStrings(prev?.mustHave ?? [], input.mustHave, replaceMustHave),
        dealBreakers: mergeUniqueStrings(prev?.dealBreakers ?? [], input.dealBreakers, replaceDealBreakers),
        lifestyleNotes: input.lifestyleNotes ?? prev?.lifestyleNotes,
        ...(mergedNewBuild ? { newBuild: mergedNewBuild } : {}),
        ...(mergedResale ? { resale: mergedResale } : {}),
        updatedAt: Date.now(),
      };
      const summaryText = formatRequirementsSummary(nextReq, input.language);
      const result: UserDataResult = {
        operation: 'save_requirements',
        callId: input.callId,
        isQuery: false,
        count: 1,
        summaryText: `Requisitos guardados: ${summaryText}`,
        data: { requirements: nextReq },
        timestamp: Date.now(),
      };

      this.updateDisposition({
        requirements: nextReq,
        ...(input.callId ? { lastProcessedCallId: input.callId } : {}),
        lastResult: result,
        resultEventId: (this.body?.resultEventId ?? 0) + 1,
        snapshotEventId: (this.body?.snapshotEventId ?? 0) + 1,
        ...this.buildStorageWritePatch({ [USER_DATA_REQUIREMENTS_KEY]: nextReq }),
      });
    }
  }

  public handleGetRequirements(signal: Signal): void {
    const raw = (this.extractPayload(signal?.value) ?? {}) as { callId?: string };
    const req = this.body?.requirements ?? null;
    const summaryText = formatRequirementsSummary(req);
    const result: UserDataResult = {
      operation: 'get_requirements',
      callId: raw.callId,
      isQuery: true,
      count: req ? 1 : 0,
      summaryText,
      data: { requirements: req },
      timestamp: Date.now(),
    };
    this.updateDisposition({
      ...(raw.callId ? { lastProcessedCallId: raw.callId } : {}),
      lastResult: result,
      resultEventId: (this.body?.resultEventId ?? 0) + 1,
    });
  }

  public handleSaveProperty(signal: Signal): void {
    const parsed = savePropertyInputSchema.safeParse(this.extractPayload(signal?.value));
    if (!parsed.success) {
      this.emitValidationOrStorageError('save_property', parsed.error.message);
    } else {
      const input = parsed.data;
      const now = Date.now();
      const currentList = this.body?.propertiesIndex ?? [];
      const seed = input.url?.trim() || `${input.portal ?? ''}:${input.title}:${input.zone ?? ''}`;
      const resolvedId = input.id?.trim() || buildStableEntityId('prop', seed);
      const existing = currentList.find(
        (p) => p.id === resolvedId || (Boolean(input.url) && p.url === input.url),
      );

      const baseSummary: UserPropertySummary = {
        id: existing?.id ?? resolvedId,
        url: input.url ?? existing?.url,
        title: input.title || existing?.title || 'Vivienda',
        portal: input.portal ?? existing?.portal,
        zone: input.zone ?? existing?.zone,
        price: input.price ?? existing?.price,
        rawPriceText: input.rawPriceText ?? existing?.rawPriceText,
        rooms: input.rooms ?? existing?.rooms,
        bathrooms: input.bathrooms ?? existing?.bathrooms,
        areaM2: input.areaM2 ?? existing?.areaM2,
        floor: input.floor ?? existing?.floor,
        hasElevator: input.hasElevator ?? existing?.hasElevator,
        hasTerrace: input.hasTerrace ?? existing?.hasTerrace,
        hasGarage: input.hasGarage ?? existing?.hasGarage,
        isExterior: input.isExterior ?? existing?.isExterior,
        status: input.status ?? existing?.status ?? 'favorite',
        rating: input.rating ?? existing?.rating,
        notes: input.notes ?? existing?.notes,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };
      const evaluation = evaluatePropertyRequirementsMatch(
        {
          ...baseSummary,
          description: input.description,
          pros: input.pros,
          cons: input.cons,
        },
        this.body?.requirements ?? null,
      );
      const summary: UserPropertySummary = {
        ...baseSummary,
        matchScore: evaluation.matchScore,
        matchStars: evaluation.matchStars,
      };

      const nextList = [
        summary,
        ...currentList.filter((item) => item.id !== summary.id),
      ].slice(0, MAX_STORED_PROPERTIES);

      const detail: UserPropertyDetail = {
        id: summary.id,
        description: input.description,
        detailsText: input.detailsText,
        pros: input.pros ?? [],
        cons: input.cons ?? [],
        notes: input.notes,
        contactName: input.contactName,
        contactPhone: input.contactPhone,
        agency: input.agency,
        updatedAt: now,
      };

      const priceLabel = typeof summary.price === 'number' ? `${summary.price.toLocaleString('es-ES')} €` : 'precio no indicado';
      const ratingNote = `${evaluation.effectiveRating}/5 ★, ${evaluation.matchScore}% ajuste`;
      const result: UserDataResult = {
        operation: 'save_property',
        callId: input.callId,
        isQuery: false,
        count: 1,
        summaryText: `Piso guardado (${summary.status}, ${ratingNote}): ${summary.title} — ${priceLabel}${summary.zone ? ` en ${summary.zone}` : ''}. Panel lateral actualizado.`,
        data: { property: summary },
        timestamp: now,
      };

      this.updateDisposition({
        propertiesIndex: nextList,
        ...(input.callId ? { lastProcessedCallId: input.callId } : {}),
        lastResult: result,
        resultEventId: (this.body?.resultEventId ?? 0) + 1,
        snapshotEventId: (this.body?.snapshotEventId ?? 0) + 1,
        ...this.buildStorageWritePatch({
          [USER_DATA_PROPERTIES_INDEX_KEY]: nextList,
          [`${USER_DATA_PROPERTY_DETAIL_PREFIX}${summary.id}`]: detail,
        }),
      });
    }
  }

  private resolveIngestedPortal(portal?: string, sourceUrl?: string): string | undefined {
    let resolved = portal;
    if (!resolved && sourceUrl) {
      try {
        resolved = new URL(sourceUrl).hostname.replace(/^www\./i, '');
      } catch {
        resolved = undefined;
      }
    }
    return resolved;
  }

  private attachListingDetailIfMissing(
    details: string | undefined,
    prev: UserPropertySummary | undefined,
    id: string,
    now: number,
    detailEntries: Record<string, UserPropertyDetail>,
  ): void {
    if (details && !prev) {
      detailEntries[`${USER_DATA_PROPERTY_DETAIL_PREFIX}${id}`] = {
        id,
        detailsText: details,
        pros: [],
        cons: [],
        updatedAt: now,
      };
    }
  }

  private ingestSingleListing(
    raw: { title: string; href?: string; price?: string; details?: string },
    byId: Map<string, UserPropertySummary>,
    detailEntries: Record<string, UserPropertyDetail>,
    params: { resolvedPortal?: string; zone?: string; now: number },
  ): void {
    const cleanTitle = raw.title.trim();
    if (cleanTitle.length >= 6) {
      const itemUrl = raw.href?.trim() || undefined;
      const id = buildStableEntityId('prop', itemUrl || `${params.resolvedPortal ?? ''}:${cleanTitle}`);
      const prev = byId.get(id);
      const metrics = extractListingMetricsFromText(raw.price, raw.details);
      const merged: UserPropertySummary = {
        id,
        url: itemUrl ?? prev?.url,
        title: cleanTitle,
        portal: params.resolvedPortal ?? prev?.portal,
        zone: params.zone ?? prev?.zone,
        price: metrics.price ?? prev?.price,
        rawPriceText: raw.price ?? prev?.rawPriceText,
        rooms: metrics.rooms ?? prev?.rooms,
        bathrooms: metrics.bathrooms ?? prev?.bathrooms,
        areaM2: metrics.areaM2 ?? prev?.areaM2,
        floor: metrics.floor ?? prev?.floor,
        hasElevator: metrics.hasElevator ?? prev?.hasElevator,
        hasTerrace: metrics.hasTerrace ?? prev?.hasTerrace,
        hasGarage: prev?.hasGarage,
        isExterior: metrics.isExterior ?? prev?.isExterior,
        status: prev?.status ?? 'seen',
        rating: prev?.rating,
        matchScore: prev?.matchScore,
        matchStars: prev?.matchStars,
        notes: prev?.notes,
        createdAt: prev?.createdAt ?? params.now,
        updatedAt: params.now,
      };
      byId.set(id, merged);
      this.attachListingDetailIfMissing(raw.details, prev, id, params.now, detailEntries);
    }
  }

  public handleIngestListings(signal: Signal): void {
    const parsed = ingestListingsInputSchema.safeParse(this.extractPayload(signal?.value));
    if (parsed.success && parsed.data.listings.length > 0) {
      const { portal, zone, url: sourceUrl, listings } = parsed.data;
      const now = Date.now();
      const existingList = [...(this.body?.propertiesIndex ?? [])];
      const byId = new Map<string, UserPropertySummary>(existingList.map((p) => [p.id, p]));
      const detailEntries: Record<string, UserPropertyDetail> = {};
      const resolvedPortal = this.resolveIngestedPortal(portal, sourceUrl);

      for (const raw of listings.slice(0, 15)) {
        this.ingestSingleListing(raw, byId, detailEntries, { resolvedPortal, zone, now });
      }

      const nextList = Array.from(byId.values())
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .slice(0, MAX_STORED_PROPERTIES);

      this.updateDisposition({
        propertiesIndex: nextList,
        snapshotEventId: (this.body?.snapshotEventId ?? 0) + 1,
        ...this.buildStorageWritePatch({
          [USER_DATA_PROPERTIES_INDEX_KEY]: nextList,
          ...detailEntries,
        }),
      });
    }
  }

  protected buildQueryPropertiesResult(
    filtered: readonly UserPropertySummary[],
    totalStored: number,
    callId: string | undefined,
    detailsById: Record<string, UserPropertyDetail>,
  ): UserDataResult {
    const lines = filtered.map((p, idx) => {
      const priceTxt =
        typeof p.price === 'number'
          ? `${p.price.toLocaleString('es-ES')} €`
          : p.rawPriceText || 'precio s/d';
      const roomsTxt = typeof p.rooms === 'number' ? `, ${p.rooms} hab` : '';
      const areaTxt = typeof p.areaM2 === 'number' ? `, ${p.areaM2} m²` : '';
      const detail = detailsById[`${USER_DATA_PROPERTY_DETAIL_PREFIX}${p.id}`];
      const noteTxt = detail?.notes ? ` [Nota: ${detail.notes}]` : '';
      return `${idx + 1}. [${p.status}] ${p.title} — ${priceTxt}${roomsTxt}${areaTxt}${p.portal ? ` (${p.portal})` : ''}${noteTxt}`;
    });

    const summaryText =
      lines.length > 0
        ? `Pisos encontrados en base de datos (${filtered.length} de ${totalStored} totales):\n${lines.join('\n')}`
        : 'No se encontraron pisos guardados en la base de datos con esos criterios.';

    return {
      operation: 'query_properties',
      callId,
      isQuery: true,
      count: filtered.length,
      summaryText,
      data: { properties: [...filtered], totalStored },
      timestamp: Date.now(),
    };
  }

  private filterAndSortProperties(q: (typeof queryPropertiesInputSchema)['_output']): UserPropertySummary[] {
    const limit = q.limit ?? DEFAULT_QUERY_LIMIT;
    const allProps = this.body?.propertiesIndex ?? [];
    const normZone = normalizeTextForMatch(q.zone);
    const normPortal = normalizeTextForMatch(q.portal);
    const queryTokens = normalizeTextForMatch(q.query)
      .split(' ')
      .filter((t) => t.length >= 2);

    return allProps
      .filter((p) => {
        const statusOk =
          !q.status || q.status === 'all'
            ? p.status !== 'discarded' || q.status === 'all'
            : p.status === q.status;
        const maxPriceOk =
          typeof q.maxPrice !== 'number' ||
          typeof p.price !== 'number' ||
          p.price <= q.maxPrice;
        const minPriceOk =
          typeof q.minPrice !== 'number' ||
          typeof p.price !== 'number' ||
          p.price >= q.minPrice;
        const roomsOk =
          typeof q.minRooms !== 'number' ||
          (typeof p.rooms === 'number' && p.rooms >= q.minRooms);
        const areaOk =
          typeof q.minAreaM2 !== 'number' ||
          (typeof p.areaM2 === 'number' && p.areaM2 >= q.minAreaM2);
        const elevOk = typeof q.hasElevator !== 'boolean' || p.hasElevator === q.hasElevator;
        const terrOk = typeof q.hasTerrace !== 'boolean' || p.hasTerrace === q.hasTerrace;
        const haystack = normalizeTextForMatch(`${p.title} ${p.zone ?? ''} ${p.portal ?? ''}`);
        const zoneOk = !normZone || haystack.includes(normZone);
        const portalOk = !normPortal || haystack.includes(normPortal);
        const tokensOk =
          queryTokens.length === 0 || queryTokens.every((tok) => haystack.includes(tok));
        return (
          statusOk &&
          maxPriceOk &&
          minPriceOk &&
          roomsOk &&
          areaOk &&
          elevOk &&
          terrOk &&
          zoneOk &&
          portalOk &&
          tokensOk
        );
      })
      .sort((a, b) => {
        const weight = (s: UserPropertySummary['status']): number =>
          s === 'favorite' ? 4 : s === 'comparing' ? 3 : s === 'visited' ? 2 : s === 'seen' ? 1 : 0;
        const diff = weight(b.status) - weight(a.status);
        return diff !== 0 ? diff : (a.price ?? Number.MAX_SAFE_INTEGER) - (b.price ?? Number.MAX_SAFE_INTEGER);
      })
      .slice(0, limit);
  }

  private executeQueryProperties(q: (typeof queryPropertiesInputSchema)['_output']): void {
    const allProps = this.body?.propertiesIndex ?? [];
    const filtered = this.filterAndSortProperties(q);
    if (q.includeDetails && filtered.length > 0) {
      const detailKeys = filtered.map((p) => `${USER_DATA_PROPERTY_DETAIL_PREFIX}${p.id}`);
      this.updateDisposition({
        pendingStorageRead: {
          kind: 'query-properties-details',
          keys: detailKeys,
          callId: q.callId,
          filtered,
          totalStored: allProps.length,
        },
        storageReadEventId: (this.body?.storageReadEventId ?? 0) + 1,
      });
    } else {
      const result = this.buildQueryPropertiesResult(filtered, allProps.length, q.callId, {});
      this.updateDisposition({
        ...(q.callId ? { lastProcessedCallId: q.callId } : {}),
        lastResult: result,
        resultEventId: (this.body?.resultEventId ?? 0) + 1,
      });
    }
  }

  public handleQueryProperties(signal: Signal): void {
    const parsed = queryPropertiesInputSchema.safeParse(this.extractPayload(signal?.value) ?? {});
    if (!parsed.success) {
      this.emitValidationOrStorageError('query_properties', parsed.error.message);
    } else {
      this.executeQueryProperties(parsed.data);
    }
  }

  public handleSaveAppointment(signal: Signal): void {
    const parsed = saveAppointmentInputSchema.safeParse(this.extractPayload(signal?.value));
    if (!parsed.success) {
      this.emitValidationOrStorageError('save_appointment', parsed.error.message);
    } else {
      const input = parsed.data;
      const now = Date.now();
      const existingList = this.body?.appointments ?? [];
      const resolvedId =
        input.id?.trim() ||
        buildStableEntityId('appt', `${input.propertyTitle}:${input.date}:${input.time ?? ''}`);
      const prev = existingList.find((a) => a.id === resolvedId);

      const appt: UserAppointment = {
        id: prev?.id ?? resolvedId,
        propertyId: input.propertyId ?? prev?.propertyId,
        propertyTitle: input.propertyTitle,
        propertyUrl: input.propertyUrl ?? prev?.propertyUrl,
        address: input.address ?? prev?.address,
        zone: input.zone ?? prev?.zone,
        date: input.date,
        time: input.time ?? prev?.time,
        contactName: input.contactName ?? prev?.contactName,
        contactPhone: input.contactPhone ?? prev?.contactPhone,
        agency: input.agency ?? prev?.agency,
        status: input.status ?? prev?.status ?? 'scheduled',
        notes: input.notes ?? prev?.notes,
        createdAt: prev?.createdAt ?? now,
        updatedAt: now,
      };

      const nextList = [appt, ...existingList.filter((a) => a.id !== appt.id)].slice(
        0,
        MAX_STORED_APPOINTMENTS,
      );

      const result: UserDataResult = {
        operation: 'save_appointment',
        callId: input.callId,
        isQuery: false,
        count: 1,
        summaryText: `Cita registrada (${appt.status}): ${appt.propertyTitle} el ${appt.date}${appt.time ? ` a las ${appt.time}` : ''}.`,
        data: { appointment: appt },
        timestamp: now,
      };

      this.updateDisposition({
        appointments: nextList,
        ...(input.callId ? { lastProcessedCallId: input.callId } : {}),
        lastResult: result,
        resultEventId: (this.body?.resultEventId ?? 0) + 1,
        snapshotEventId: (this.body?.snapshotEventId ?? 0) + 1,
        ...this.buildStorageWritePatch({ [USER_DATA_APPOINTMENTS_KEY]: nextList }),
      });
    }
  }

  public handleQueryAppointments(signal: Signal): void {
    const parsed = queryAppointmentsInputSchema.safeParse(this.extractPayload(signal?.value) ?? {});
    if (!parsed.success) {
      this.emitValidationOrStorageError('query_appointments', parsed.error.message);
    } else {
      const q = parsed.data;
      const limit = q.limit ?? DEFAULT_QUERY_LIMIT;
      const targetStatus = q.status ?? 'scheduled';
      const normZone = normalizeTextForMatch(q.zone);
      const normDate = normalizeTextForMatch(q.date);
      const normQuery = normalizeTextForMatch(q.query);

      const matches = (this.body?.appointments ?? [])
        .filter((a) => {
          const statusOk = targetStatus === 'all' || a.status === targetStatus;
          const hay = normalizeTextForMatch(
            `${a.propertyTitle} ${a.zone ?? ''} ${a.address ?? ''} ${a.agency ?? ''} ${a.notes ?? ''}`,
          );
          const zoneOk = !normZone || hay.includes(normZone);
          const dateOk = !normDate || normalizeTextForMatch(a.date).includes(normDate);
          const queryOk = !normQuery || hay.includes(normQuery);
          return statusOk && zoneOk && dateOk && queryOk;
        })
        .slice(0, limit);

      const lines = matches.map(
        (a, i) =>
          `${i + 1}. [${a.status}] ${a.date}${a.time ? ` ${a.time}` : ''} — ${a.propertyTitle}${a.address ? ` (${a.address})` : ''}${a.agency ? ` con ${a.agency}` : ''}`,
      );

      const summaryText =
        lines.length > 0
          ? `Citas encontradas (${matches.length}):\n${lines.join('\n')}`
          : 'No hay citas registradas con esos criterios.';

      const result: UserDataResult = {
        operation: 'query_appointments',
        callId: q.callId,
        isQuery: true,
        count: matches.length,
        summaryText,
        data: { appointments: matches },
        timestamp: Date.now(),
      };

      this.updateDisposition({
        ...(q.callId ? { lastProcessedCallId: q.callId } : {}),
        lastResult: result,
        resultEventId: (this.body?.resultEventId ?? 0) + 1,
      });
    }
  }

  public handleSaveFavoritePage(signal: Signal): void {
    const parsed = saveFavoritePageInputSchema.safeParse(this.extractPayload(signal?.value));
    if (!parsed.success) {
      this.emitValidationOrStorageError('save_favorite_page', parsed.error.message);
    } else {
      const input = parsed.data;
      const now = Date.now();
      const existingList = this.body?.favoritePages ?? [];
      const id = buildStableEntityId('fav', input.url);
      const prev = existingList.find((f) => f.id === id || f.url === input.url);

      const fav: UserFavoritePage = {
        id: prev?.id ?? id,
        url: input.url,
        title: input.title,
        portal: input.portal ?? prev?.portal,
        category: input.category ?? prev?.category ?? 'other',
        tags: mergeUniqueStrings(prev?.tags ?? [], input.tags),
        notes: input.notes ?? prev?.notes,
        savedAt: now,
      };

      const nextList = [fav, ...existingList.filter((f) => f.id !== fav.id)].slice(
        0,
        MAX_STORED_FAVORITE_PAGES,
      );

      const result: UserDataResult = {
        operation: 'save_favorite_page',
        callId: input.callId,
        isQuery: false,
        count: 1,
        summaryText: `Página favorita guardada: "${fav.title}" (${fav.url}).`,
        data: { favoritePage: fav },
        timestamp: now,
      };

      this.updateDisposition({
        favoritePages: nextList,
        ...(input.callId ? { lastProcessedCallId: input.callId } : {}),
        lastResult: result,
        resultEventId: (this.body?.resultEventId ?? 0) + 1,
        snapshotEventId: (this.body?.snapshotEventId ?? 0) + 1,
        ...this.buildStorageWritePatch({ [USER_DATA_FAVORITE_PAGES_KEY]: nextList }),
      });
    }
  }

  public handleQueryFavoritePages(signal: Signal): void {
    const parsed = queryFavoritePagesInputSchema.safeParse(this.extractPayload(signal?.value) ?? {});
    if (!parsed.success) {
      this.emitValidationOrStorageError('query_favorite_pages', parsed.error.message);
    } else {
      const q = parsed.data;
      const limit = q.limit ?? DEFAULT_QUERY_LIMIT;
      const normPortal = normalizeTextForMatch(q.portal);
      const normQuery = normalizeTextForMatch(q.query);

      const matches = (this.body?.favoritePages ?? [])
        .filter((f) => {
          const catOk = !q.category || q.category === 'all' || f.category === q.category;
          const hay = normalizeTextForMatch(
            `${f.title} ${f.url} ${f.portal ?? ''} ${f.tags.join(' ')} ${f.notes ?? ''}`,
          );
          const portalOk = !normPortal || hay.includes(normPortal);
          const queryOk = !normQuery || hay.includes(normQuery);
          return catOk && portalOk && queryOk;
        })
        .slice(0, limit);

      const lines = matches.map(
        (f, i) => `${i + 1}. [${f.category}] ${f.title} — ${f.url}`,
      );

      const summaryText =
        lines.length > 0
          ? `Páginas favoritas (${matches.length}):\n${lines.join('\n')}`
          : 'No tienes páginas favoritas guardadas todavía.';

      const result: UserDataResult = {
        operation: 'query_favorite_pages',
        callId: q.callId,
        isQuery: true,
        count: matches.length,
        summaryText,
        data: { favoritePages: matches },
        timestamp: Date.now(),
      };

      this.updateDisposition({
        ...(q.callId ? { lastProcessedCallId: q.callId } : {}),
        lastResult: result,
        resultEventId: (this.body?.resultEventId ?? 0) + 1,
      });
    }
  }

  public handleBuildReport(signal: Signal): void {
    const parsed = buildUserReportInputSchema.safeParse(this.extractPayload(signal?.value) ?? {});
    if (!parsed.success) {
      this.emitValidationOrStorageError('build_user_report', parsed.error.message);
    } else {
      const q = parsed.data;
      const limit = q.limit ?? 5;
      const requirements = this.body?.requirements ?? null;
      const propertiesIndex = this.body?.propertiesIndex ?? [];
      const appointments = this.body?.appointments ?? [];
      const favoritePages = this.body?.favoritePages ?? [];
      const reqSummary = formatRequirementsSummary(requirements);
      const normZone = normalizeTextForMatch(q.zone);

      const activeProps = propertiesIndex
        .filter(
          (p) =>
            p.status !== 'discarded' &&
            (!normZone || normalizeTextForMatch(`${p.title} ${p.zone ?? ''}`).includes(normZone)),
        )
        .sort((a, b) => {
          const score = (s: UserPropertySummary['status']): number =>
            s === 'favorite' ? 3 : s === 'comparing' ? 2 : 1;
          return (
            score(b.status) - score(a.status) ||
            (a.price ?? Number.MAX_SAFE_INTEGER) - (b.price ?? Number.MAX_SAFE_INTEGER)
          );
        })
        .slice(0, limit);

      const scheduledAppts = appointments
        .filter((a) => a.status === 'scheduled')
        .slice(0, 5);
      const topFavPages = favoritePages.slice(0, 4);

      const sections: string[] = [
        `REQUISITOS ACTIVOS: ${reqSummary}`,
        activeProps.length > 0
          ? `PISOS DESTACADOS (${activeProps.length} de ${propertiesIndex.length} registrados):\n` +
            activeProps
              .map((p, idx) => {
                const priceTxt =
                  typeof p.price === 'number'
                    ? `${p.price.toLocaleString('es-ES')} €`
                    : p.rawPriceText || 's/d';
                const roomsTxt = typeof p.rooms === 'number' ? `, ${p.rooms} hab` : '';
                const areaTxt = typeof p.areaM2 === 'number' ? `, ${p.areaM2} m²` : '';
                return `${idx + 1}. [${p.status}] ${p.title} — ${priceTxt}${roomsTxt}${areaTxt}`;
              })
              .join('\n')
          : 'PISOS DESTACADOS: Ningún piso registrado todavía.',
        scheduledAppts.length > 0
          ? `CITAS PROGRAMADAS (${scheduledAppts.length}):\n` +
            scheduledAppts
              .map((a, idx) => `${idx + 1}. ${a.date}${a.time ? ` ${a.time}` : ''} — ${a.propertyTitle}`)
              .join('\n')
          : 'CITAS PROGRAMADAS: Sin visitas agendadas.',
        topFavPages.length > 0
          ? `PÁGINAS FAVORITAS (${topFavPages.length}): ${topFavPages.map((f) => f.title).join(' | ')}`
          : 'PÁGINAS FAVORITAS: Sin marcadores guardados.',
      ];

      const result: UserDataResult = {
        operation: 'build_user_report',
        callId: q.callId,
        isQuery: true,
        count: activeProps.length + scheduledAppts.length,
        summaryText: sections.join('\n\n'),
        data: {
          requirements,
          properties: activeProps,
          appointments: scheduledAppts,
          favoritePages: topFavPages,
        },
        timestamp: Date.now(),
      };

      this.updateDisposition({
        ...(q.callId ? { lastProcessedCallId: q.callId } : {}),
        lastResult: result,
        resultEventId: (this.body?.resultEventId ?? 0) + 1,
      });
    }
  }

  public handleQueryAdvisorKnowledge(signal: Signal): void {
    const parsed = queryAdvisorKnowledgeInputSchema.safeParse(this.extractPayload(signal?.value) ?? {});
    if (!parsed.success) {
      this.emitValidationOrStorageError('query_advisor_knowledge', parsed.error.message);
    } else {
      const q = parsed.data;
      const limit = q.limit ?? DEFAULT_QUERY_LIMIT;
      const pool =
        this.body?.advisorKnowledge && this.body.advisorKnowledge.length > 0
          ? this.body.advisorKnowledge
          : DEFAULT_ADVISOR_KNOWLEDGE;
      const tokens = normalizeTextForMatch(q.query)
        .split(' ')
        .filter((t) => t.length >= 2);

      const scored = pool
        .filter((item) => !q.category || q.category === 'all' || item.category === q.category)
        .map((item) => {
          const hay = normalizeTextForMatch(
            `${item.title} ${item.summary} ${item.sourceName ?? ''} ${item.tags.join(' ')}`,
          );
          const hits = tokens.reduce((acc, tok) => (hay.includes(tok) ? acc + 1 : acc), 0);
          return { item, hits };
        })
        .filter((row) => tokens.length === 0 || row.hits > 0)
        .sort((a, b) => b.hits - a.hits)
        .slice(0, limit)
        .map((row) => row.item);

      const lines = scored.map(
        (entry, i) =>
          `${i + 1}. [${entry.category}] ${entry.title}: ${entry.summary}${entry.sourceUrl ? ` (Fuente: ${entry.sourceName ?? 'Oficial'} — ${entry.sourceUrl})` : ''}`,
      );

      const summaryText =
        lines.length > 0
          ? `Base técnica/financiera consultada (${scored.length} fichas):\n${lines.join('\n')}`
          : 'No se encontraron fichas técnicas con esos términos en la base RAG.';

      const result: UserDataResult = {
        operation: 'query_advisor_knowledge',
        callId: q.callId,
        isQuery: true,
        count: scored.length,
        summaryText,
        data: { knowledge: scored },
        timestamp: Date.now(),
      };

      this.updateDisposition({
        ...(q.callId ? { lastProcessedCallId: q.callId } : {}),
        lastResult: result,
        resultEventId: (this.body?.resultEventId ?? 0) + 1,
      });
    }
  }

  public handleSaveAdvisorKnowledge(signal: Signal): void {
    const parsed = saveAdvisorKnowledgeInputSchema.safeParse(this.extractPayload(signal?.value));
    if (!parsed.success) {
      this.emitValidationOrStorageError('save_advisor_knowledge', parsed.error.message);
    } else {
      const input = parsed.data;
      const now = Date.now();
      const existingList =
        this.body?.advisorKnowledge && this.body.advisorKnowledge.length > 0
          ? this.body.advisorKnowledge
          : [...DEFAULT_ADVISOR_KNOWLEDGE];
      const id = input.id?.trim() || buildStableEntityId('know', `${input.category}:${input.title}`);
      const prev = existingList.find((k) => k.id === id);

      const entry: AdvisorKnowledgeEntry = {
        id: prev?.id ?? id,
        category: input.category,
        title: input.title,
        summary: input.summary,
        sourceName: input.sourceName ?? prev?.sourceName,
        sourceUrl: input.sourceUrl ?? prev?.sourceUrl,
        tags: mergeUniqueStrings(prev?.tags ?? [], input.tags),
        updatedAt: now,
      };

      const nextList = [entry, ...existingList.filter((k) => k.id !== entry.id)].slice(
        0,
        MAX_STORED_KNOWLEDGE,
      );

      const result: UserDataResult = {
        operation: 'save_advisor_knowledge',
        callId: input.callId,
        isQuery: false,
        count: 1,
        summaryText: `Ficha técnica/macro guardada en RAG: ${entry.title}.`,
        data: { entry },
        timestamp: now,
      };

      this.updateDisposition({
        advisorKnowledge: nextList,
        ...(input.callId ? { lastProcessedCallId: input.callId } : {}),
        lastResult: result,
        resultEventId: (this.body?.resultEventId ?? 0) + 1,
        ...this.buildStorageWritePatch({ [USER_DATA_ADVISOR_KNOWLEDGE_KEY]: nextList }),
      });
    }
  }

  public handleSaveUserData(signal: Signal): void {
    const parsed = saveUserProfileInputSchema.safeParse(this.extractPayload(signal?.value) ?? {});
    if (!parsed.success) {
      this.emitValidationOrStorageError('save_user_data', parsed.error.message);
    } else {
      const input = parsed.data;
      const now = Date.now();
      const prev = this.body?.userProfile ?? null;
      const nextProfile: UserProfile = {
        ...(input.name?.trim() ? { name: input.name.trim() } : prev?.name ? { name: prev.name } : {}),
        ...(input.phone?.trim() ? { phone: input.phone.trim() } : prev?.phone ? { phone: prev.phone } : {}),
        ...(input.email?.trim() ? { email: input.email.trim() } : prev?.email ? { email: prev.email } : {}),
        ...(input.notes?.trim() ? { notes: input.notes.trim() } : prev?.notes ? { notes: prev.notes } : {}),
        updatedAt: now,
      };
      const result: UserDataResult = {
        operation: 'save_user_data',
        callId: input.callId,
        isQuery: false,
        count: 1,
        summaryText: 'Datos personales del usuario guardados en almacenamiento local.',
        data: { profile: nextProfile },
        timestamp: now,
      };

      this.updateDisposition({
        userProfile: nextProfile,
        ...(input.callId ? { lastProcessedCallId: input.callId } : {}),
        lastResult: result,
        resultEventId: (this.body?.resultEventId ?? 0) + 1,
        ...this.buildStorageWritePatch({ [USER_DATA_PROFILE_KEY]: nextProfile }),
      });
    }
  }

  private dispatchToolCallByName(toolName: string, signal: Signal): void {
    switch (toolName) {
      case 'save_requirements':
        this.handleSaveRequirements(signal);
        break;
      case 'save_user_data':
        this.handleSaveUserData(signal);
        break;
      case 'get_requirements':
        this.handleGetRequirements(signal);
        break;
      case 'save_property':
        this.handleSaveProperty(signal);
        break;
      case 'query_properties':
        this.handleQueryProperties(signal);
        break;
      case 'save_appointment':
        this.handleSaveAppointment(signal);
        break;
      case 'query_appointments':
        this.handleQueryAppointments(signal);
        break;
      case 'save_favorite_page':
        this.handleSaveFavoritePage(signal);
        break;
      case 'query_favorite_pages':
        this.handleQueryFavoritePages(signal);
        break;
      case 'build_user_report':
        this.handleBuildReport(signal);
        break;
      case 'query_advisor_knowledge':
        this.handleQueryAdvisorKnowledge(signal);
        break;
      case 'save_advisor_knowledge':
        this.handleSaveAdvisorKnowledge(signal);
        break;
    }
  }

  public handleToolCall(signal: Signal): void {
    const raw = (this.extractPayload(signal?.value) ?? {}) as {
      callId?: string;
      name?: string;
      tool?: string;
      args?: Record<string, unknown>;
      arguments?: Record<string, unknown>;
    };
    const toolName = (raw.name ?? raw.tool ?? '').trim();
    const args = { ...(raw.args ?? raw.arguments ?? {}), ...(raw.callId ? { callId: raw.callId } : {}) };
    const isDuplicate = Boolean(raw.callId && raw.callId === this.body?.lastProcessedCallId);

    if (!isDuplicate && toolName) {
      this.dispatchToolCallByName(toolName, { ...signal, value: args });
    }
  }
}
