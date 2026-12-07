import {
  Uca,
  onDispositionChanged,
  onDispositionEqual,
  onDispositionPresent,
  type Cooky,
  type Disposition,
  type Port,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import { onStorageChanged } from '@nhiko/capability-communication/decorators';
import {
  OffscreenBrowser,
  SignalType as BrowserSignalType,
  DataType as BrowserDataType,
  type BrowserSuitabilityResult,
} from '@nhiko/capability-browser/engine/offscreen';
import {
  Communication,
  DataType as CommunicationDataType,
  SignalType as CommunicationSignalType,
} from '@nhiko/capability-communication/engine/offscreen';
import {
  DataType as BrainDataType,
  SignalType as BrainSignalType,
} from '@nhiko/uca-brain/constants';
import { OffscreenBrainUca } from '@nhiko/uca-brain/engine/offscreen';
import type {
  BrainCompletedResult,
  BrainFailedResult,
  BrainSyncUpdatedResult,
  BrainTurnPayload,
} from '@nhiko/uca-brain/types';
import {
  DataType as CingulateDataType,
  SignalType as CingulateSignalType,
} from '@nhiko/uca-cingulate/constants';
import { OffscreenCingulateUca } from '@nhiko/uca-cingulate/engine/offscreen';
import type { CingulateFeedbackResult } from '@nhiko/uca-cingulate/types';
import { SignalType as HearingSignalType } from '@nhiko/uca-hearing/constants';
import { OffscreenHearingUca } from '@nhiko/uca-hearing/engine/offscreen';
import type { HearingStreamResult, TranscriptDelta } from '@nhiko/uca-hearing/types';
import {
  DataType as HippocampusDataType,
  SignalType as HippocampusSignalType,
} from '@nhiko/uca-hippocampus/constants';
import { OffscreenHippocampusUca } from '@nhiko/uca-hippocampus/engine/offscreen';
import type {
  HippocampusPersonalityUpdated,
  HippocampusRecalledResult,
} from '@nhiko/uca-hippocampus/types';
import type {
  NavigationPageChangedResult,
  NavigationSessionUpdatedResult,
} from '@nhiko/uca-navigation/types';
import {
  DataType as PrefrontalDataType,
  SignalType as PrefrontalSignalType,
} from '@nhiko/uca-prefrontal/constants';
import { OffscreenPrefrontalUca } from '@nhiko/uca-prefrontal/engine/offscreen';
import type {
  PrefrontalErrorResult,
  PrefrontalSpeakResult,
  PrefrontalSpeechStreamResult,
  PrefrontalStatusChangedResult,
} from '@nhiko/uca-prefrontal/types';
import { SignalType as VoiceSignalType } from '@nhiko/uca-voice/constants';
import { OffscreenVoiceUca } from '@nhiko/uca-voice/engine/offscreen';
import {
  DataType,
  DEFAULT_LANGUAGE,
  SignalType,
  USER_DATA_SNAPSHOT_EVENT,
} from '../constants.mjs';
import type {
  AssistantAvailableResult,
  AssistantConfigurePayload,
  AssistantDownloadPayload,
  AssistantListenPayload,
  AssistantPreparePayload,
  AssistantProgressResult,
  AssistantSpeakPayload,
  AssistantSuitabilityResult,
  AssistantThinkPayload,
  AssistantWaitPayload,
  OffscreenAssistantBody,
} from '../types.mjs';
import { createBargeInInspectorTransform } from './transforms/index.mjs';

const ACTION_HASH_TTL_MS = 45_000;

function createOneShotActionHash(turnId: string): string {
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`;
  return `grant_${turnId}_${randomPart}`;
}

const DEFAULT_OFFSCREEN_ASSISTANT_BODY: OffscreenAssistantBody = {
  status: 'waiting',
  ready: false,
  listenLanguage: DEFAULT_LANGUAGE,
  listenContinuous: true,
  isExploring: false,
  isPipClosed: false,
  isMuted: false,
  isUserSpeaking: false,
  interrupted: false,
  speakingTimestamp: 0,
  spokenTimestamp: 0,
};

export class OffscreenAssistantUca extends Uca<OffscreenAssistantBody> {
  static readonly __ID__ = 'offscreen-assistant';
  static readonly AIM =
    'Zero-LLM Offscreen voice orchestrator coordinating Hearing, Voice, Communication (PiP/Engine), OffscreenPrefrontalUca (Sistema 1), and OffscreenBrainUca (Sistema 2)';

  static override disposition: Disposition<OffscreenAssistantBody> = {
    aim: {
      description: OffscreenAssistantUca.AIM,
      body: { ...DEFAULT_OFFSCREEN_ASSISTANT_BODY },
    },
    reactTo: [
      BrowserSignalType.SUITABILITY,
      CommunicationSignalType.CHANGED,
      HearingSignalType.STREAM,
      HearingSignalType.STARTED,
      HearingSignalType.STOPPED,
      HearingSignalType.ERROR,
      VoiceSignalType.SPEAKING,
      VoiceSignalType.SPOKEN,
      VoiceSignalType.STOPPED,
      VoiceSignalType.ERROR,
      PrefrontalSignalType.AVAILABLE,
      PrefrontalSignalType.PROGRESS,
      PrefrontalSignalType.READY,
      PrefrontalSignalType.STATUS_CHANGED,
      PrefrontalSignalType.SPEECH_STREAM,
      PrefrontalSignalType.SPEAK,
      PrefrontalSignalType.BRAIN_TURN,
      PrefrontalSignalType.BRAIN_SET_SYNC,
      PrefrontalSignalType.ERROR,
      BrainSignalType.COMPLETED,
      BrainSignalType.FAILED,
      BrainSignalType.PAGE_CHANGED,
      BrainSignalType.SESSION_UPDATED,
      BrainSignalType.SYNC_UPDATED,
      BrainSignalType.CANCELLED,
      HippocampusSignalType.READY,
      HippocampusSignalType.RECALLED,
      HippocampusSignalType.PERSONALITY_UPDATED,
      HippocampusSignalType.CONSOLIDATED,
      HippocampusSignalType.ERROR,
      CingulateSignalType.READY,
      CingulateSignalType.FEEDBACK,
      CingulateSignalType.ERROR,
    ],
    inputs: [
      { signal: BrowserSignalType.SUITABILITY, type: BrowserDataType.SUITABILITY_RESULT, description: 'Real hardware/API suitability probe result from OffscreenBrowser', handler: OffscreenAssistantUca.prototype.handleBrowserSuitability },
      { signal: CommunicationSignalType.CHANGED, type: CommunicationDataType.CHANGED_PAYLOAD, description: 'Cross-context commands and snapshots from Pages/Engine', handler: OffscreenAssistantUca.prototype.handleCommunicationChanged },
      { signal: HearingSignalType.STREAM, type: HearingSignalType.STREAM, description: 'Live speech stream from OffscreenHearingUca', handler: OffscreenAssistantUca.prototype.handleHearingStream },
      { signal: HearingSignalType.STARTED, type: HearingSignalType.STARTED, description: 'Hearing started notification', handler: OffscreenAssistantUca.prototype.handleNoopSignal },
      { signal: HearingSignalType.STOPPED, type: HearingSignalType.STOPPED, description: 'Hearing stopped notification', handler: OffscreenAssistantUca.prototype.handleNoopSignal },
      { signal: HearingSignalType.ERROR, type: HearingSignalType.ERROR, description: 'Hearing error notification', handler: OffscreenAssistantUca.prototype.handleNoopSignal },
      { signal: VoiceSignalType.SPEAKING, type: VoiceSignalType.SPEAKING, description: 'Physical TTS started', handler: OffscreenAssistantUca.prototype.handleVoiceSpeaking },
      { signal: VoiceSignalType.SPOKEN, type: VoiceSignalType.SPOKEN, description: 'Physical TTS finished', handler: OffscreenAssistantUca.prototype.handleVoiceSpoken },
      { signal: VoiceSignalType.STOPPED, type: VoiceSignalType.STOPPED, description: 'Physical TTS stopped', handler: OffscreenAssistantUca.prototype.handleVoiceStopped },
      { signal: VoiceSignalType.ERROR, type: VoiceSignalType.ERROR, description: 'Physical TTS error', handler: OffscreenAssistantUca.prototype.handleVoiceError },
      { signal: PrefrontalSignalType.AVAILABLE, type: PrefrontalDataType.AVAILABLE_RESULT, description: 'System 1 availability from Prefrontal', handler: OffscreenAssistantUca.prototype.handlePrefrontalAvailable },
      { signal: PrefrontalSignalType.PROGRESS, type: PrefrontalDataType.PROGRESS_RESULT, description: 'System 1 download progress from Prefrontal', handler: OffscreenAssistantUca.prototype.handlePrefrontalProgress },
      { signal: PrefrontalSignalType.READY, type: PrefrontalDataType.READY_RESULT, description: 'System 1 session ready from Prefrontal', handler: OffscreenAssistantUca.prototype.handlePrefrontalReady },
      { signal: PrefrontalSignalType.STATUS_CHANGED, type: PrefrontalDataType.STATUS_CHANGED_RESULT, description: 'System 1 status transition from Prefrontal', handler: OffscreenAssistantUca.prototype.handlePrefrontalStatusChanged },
      { signal: PrefrontalSignalType.SPEECH_STREAM, type: PrefrontalDataType.SPEECH_STREAM_RESULT, description: 'System 1 speech ReadableStream from Prefrontal', handler: OffscreenAssistantUca.prototype.handlePrefrontalSpeechStream },
      { signal: PrefrontalSignalType.SPEAK, type: PrefrontalDataType.SPEAK_RESULT, description: 'Discrete spoken utterance from Prefrontal', handler: OffscreenAssistantUca.prototype.handlePrefrontalSpeak },
      { signal: PrefrontalSignalType.BRAIN_TURN, type: PrefrontalDataType.BRAIN_TURN_RESULT, description: 'Forward System 1 enriched turn to Brain', handler: OffscreenAssistantUca.prototype.handlePrefrontalBrainTurn },
      { signal: PrefrontalSignalType.BRAIN_SET_SYNC, type: PrefrontalDataType.BRAIN_SET_SYNC_RESULT, description: 'Forward navigation sync flag to Brain', handler: OffscreenAssistantUca.prototype.handlePrefrontalBrainSetSync },
      { signal: PrefrontalSignalType.ERROR, type: PrefrontalDataType.ERROR_RESULT, description: 'System 1 error from Prefrontal', handler: OffscreenAssistantUca.prototype.handlePrefrontalError },
      { signal: BrainSignalType.COMPLETED, type: BrainDataType.COMPLETED_RESULT, description: 'Forward Brain completed result to Prefrontal', handler: OffscreenAssistantUca.prototype.handleBrainCompleted },
      { signal: BrainSignalType.FAILED, type: BrainDataType.FAILED_RESULT, description: 'Forward Brain failed result to Prefrontal', handler: OffscreenAssistantUca.prototype.handleBrainFailed },
      { signal: BrainSignalType.PAGE_CHANGED, type: BrainDataType.PAGE_CHANGED_RESULT, description: 'Forward Brain page change to Prefrontal', handler: OffscreenAssistantUca.prototype.handleBrainPageChanged },
      { signal: BrainSignalType.SESSION_UPDATED, type: BrainDataType.SESSION_UPDATED_RESULT, description: 'Forward Brain navigation session update to Prefrontal', handler: OffscreenAssistantUca.prototype.handleBrainSessionUpdated },
      { signal: BrainSignalType.SYNC_UPDATED, type: BrainDataType.SYNC_UPDATED_RESULT, description: 'Forward Brain sync update to Prefrontal', handler: OffscreenAssistantUca.prototype.handleBrainSyncUpdated },
      { signal: BrainSignalType.CANCELLED, type: BrainDataType.CANCELLED_RESULT, description: 'Forward Brain cancellation to Prefrontal', handler: OffscreenAssistantUca.prototype.handleBrainCancelled },
      { signal: HippocampusSignalType.READY, type: HippocampusDataType.READY_RESULT, description: 'Observe Hippocampus readiness', handler: OffscreenAssistantUca.prototype.handleNoopSignal },
      { signal: HippocampusSignalType.RECALLED, type: HippocampusDataType.RECALLED_RESULT, description: 'Forward recalled Tier-2/Tier-3 cognitive memories to Brain', handler: OffscreenAssistantUca.prototype.handleHippocampusRecalled },
      { signal: HippocampusSignalType.PERSONALITY_UPDATED, type: HippocampusDataType.PERSONALITY_UPDATED_RESULT, description: 'Sync cached Tier-1 adaptive PersonalityProfile to Prefrontal', handler: OffscreenAssistantUca.prototype.handleHippocampusPersonalityUpdated },
      { signal: HippocampusSignalType.CONSOLIDATED, type: HippocampusDataType.CONSOLIDATED_RESULT, description: 'Observe Hippocampus consolidation result', handler: OffscreenAssistantUca.prototype.handleNoopSignal },
      { signal: HippocampusSignalType.ERROR, type: HippocampusDataType.ERROR_RESULT, description: 'Observe Hippocampus errors without breaking voice loop', handler: OffscreenAssistantUca.prototype.handleNoopSignal },
      { signal: CingulateSignalType.READY, type: CingulateDataType.READY_RESULT, description: 'Observe Cingulate evaluator readiness', handler: OffscreenAssistantUca.prototype.handleNoopSignal },
      { signal: CingulateSignalType.FEEDBACK, type: CingulateDataType.FEEDBACK_RESULT, description: 'Route Cingulate memory feedback items to Hippocampus', handler: OffscreenAssistantUca.prototype.handleCingulateFeedback },
      { signal: CingulateSignalType.ERROR, type: CingulateDataType.ERROR_RESULT, description: 'Observe Cingulate errors without breaking voice loop', handler: OffscreenAssistantUca.prototype.handleNoopSignal },
    ] as Port[],
    outputs: [
      { signal: BrowserSignalType.CHECK_SUITABILITY, type: BrowserDataType.CHECK_SUITABILITY_PAYLOAD, description: 'Probe real browser capabilities, storage quota, WebGPU, WASM SIMD, and Nano availability' },
      { signal: CommunicationSignalType.GET, type: CommunicationDataType.GET_PAYLOAD, description: 'Hydrate persisted user-data snapshot on startup' },
      { signal: CommunicationSignalType.SET, type: CommunicationDataType.SET_PAYLOAD, description: 'Publish assistant status, transcript, and speech stream to Pages/PiP' },
      { signal: HearingSignalType.START, type: HearingSignalType.START, description: 'Start microphone capture' },
      { signal: HearingSignalType.STOP, type: HearingSignalType.STOP, description: 'Stop microphone capture' },
      { signal: HearingSignalType.FEED_STREAM, type: HearingSignalType.FEED_STREAM, description: 'Feed assistant speech stream to echo cancellation' },
      { signal: HearingSignalType.FEED_SPOKEN, type: HearingSignalType.FEED_SPOKEN, description: 'Notify physical TTS speaking/spoken state to Hearing' },
      { signal: VoiceSignalType.SETUP, type: VoiceSignalType.SETUP, description: 'Configure TTS voice engine' },
      { signal: VoiceSignalType.STREAM, type: VoiceSignalType.STREAM, description: 'Stream spoken response to Voice UCA' },
      { signal: VoiceSignalType.SPEAK, type: VoiceSignalType.SPEAK, description: 'Speak discrete utterance' },
      { signal: VoiceSignalType.STOP, type: VoiceSignalType.STOP, description: 'Stop active voice playback' },
      { signal: PrefrontalSignalType.CONFIGURE, type: PrefrontalDataType.CONFIGURE_PAYLOAD, description: 'Configure Prefrontal System 1' },
      { signal: PrefrontalSignalType.DOWNLOAD, type: PrefrontalDataType.DOWNLOAD_PAYLOAD, description: 'Download local LLM via Prefrontal' },
      { signal: PrefrontalSignalType.PREPARE, type: PrefrontalDataType.PREPARE_PAYLOAD, description: 'Prepare conversational session in Prefrontal' },
      { signal: PrefrontalSignalType.THINK, type: PrefrontalDataType.THINK_PAYLOAD, description: 'Dispatch discrete prompt to Prefrontal' },
      { signal: PrefrontalSignalType.USER_STREAM, type: PrefrontalDataType.USER_STREAM_PAYLOAD, description: 'Forward inspected speech stream to Prefrontal' },
      { signal: PrefrontalSignalType.USER_SPEECH_START, type: PrefrontalDataType.USER_SPEECH_EVENT, description: 'Notify user speech start to Prefrontal' },
      { signal: PrefrontalSignalType.USER_SPEECH_END, type: PrefrontalDataType.USER_SPEECH_EVENT, description: 'Notify user speech end to Prefrontal' },
      { signal: PrefrontalSignalType.SPEECH_STARTED, type: PrefrontalDataType.SPEECH_EVENT_PAYLOAD, description: 'Notify physical TTS start to Prefrontal' },
      { signal: PrefrontalSignalType.SPEECH_FINISHED, type: PrefrontalDataType.SPEECH_EVENT_PAYLOAD, description: 'Notify physical TTS completion to Prefrontal' },
      { signal: PrefrontalSignalType.SPEECH_STOPPED, type: PrefrontalDataType.SPEECH_EVENT_PAYLOAD, description: 'Notify physical TTS stop to Prefrontal' },
      { signal: PrefrontalSignalType.SPEECH_ERROR, type: PrefrontalDataType.SPEECH_EVENT_PAYLOAD, description: 'Notify Voice error to Prefrontal' },
      { signal: PrefrontalSignalType.BRAIN_COMPLETED, type: PrefrontalDataType.BRAIN_COMPLETED_PAYLOAD, description: 'Deliver Brain completed result to Prefrontal' },
      { signal: PrefrontalSignalType.BRAIN_FAILED, type: PrefrontalDataType.BRAIN_FAILED_PAYLOAD, description: 'Deliver Brain failure to Prefrontal' },
      { signal: PrefrontalSignalType.PAGE_CHANGED, type: PrefrontalDataType.PAGE_CHANGED_PAYLOAD, description: 'Deliver page change to Prefrontal' },
      { signal: PrefrontalSignalType.NAVIGATION_SESSION_UPDATED, type: PrefrontalDataType.NAVIGATION_SESSION_PAYLOAD, description: 'Deliver navigation session update to Prefrontal' },
      { signal: PrefrontalSignalType.NAVIGATION_SYNC_UPDATED, type: PrefrontalDataType.NAVIGATION_SYNC_PAYLOAD, description: 'Deliver navigation sync flag to Prefrontal' },
      { signal: PrefrontalSignalType.BRAIN_CANCELLED, type: PrefrontalDataType.BRAIN_CANCELLED_PAYLOAD, description: 'Deliver Brain cancellation to Prefrontal' },
      { signal: PrefrontalSignalType.REQUIREMENTS_SYNCED, type: PrefrontalDataType.REQUIREMENTS_SYNCED_PAYLOAD, description: 'Deliver user-data requirements snapshot to Prefrontal' },
      { signal: PrefrontalSignalType.PERSONALITY_SYNCED, type: PrefrontalDataType.PERSONALITY_SYNCED_PAYLOAD, description: 'Sync cached adaptive PersonalityProfile to Prefrontal' },
      { signal: PrefrontalSignalType.PIP_OPENED, type: PrefrontalDataType.LIFECYCLE_PAYLOAD, description: 'Notify PiP opened to Prefrontal' },
      { signal: PrefrontalSignalType.PIP_CLOSED, type: PrefrontalDataType.LIFECYCLE_PAYLOAD, description: 'Notify PiP closed to Prefrontal' },
      { signal: PrefrontalSignalType.MUTED, type: PrefrontalDataType.LIFECYCLE_PAYLOAD, description: 'Notify assistant muted to Prefrontal' },
      { signal: PrefrontalSignalType.UNMUTED, type: PrefrontalDataType.LIFECYCLE_PAYLOAD, description: 'Notify assistant unmuted to Prefrontal' },
      { signal: PrefrontalSignalType.CANCEL, type: PrefrontalDataType.CANCEL_PAYLOAD, description: 'Cancel active Prefrontal inference on barge-in' },
      { signal: BrainSignalType.TURN, type: BrainDataType.TURN_PAYLOAD, description: 'Delegate turn to OffscreenBrainUca' },
      { signal: BrainSignalType.CANCEL, type: BrainDataType.CANCEL_PAYLOAD, description: 'Cancel active Brain work' },
      { signal: BrainSignalType.SET_SYNC, type: BrainDataType.SET_SYNC_PAYLOAD, description: 'Sync navigation pending flag via Brain' },
      { signal: BrainSignalType.MEMORY_SYNCED, type: BrainDataType.MEMORY_SYNCED_PAYLOAD, description: 'Sync recalled Tier-2/Tier-3 learnings to Brain' },
      { signal: HippocampusSignalType.HYDRATE, type: HippocampusDataType.HYDRATE_PAYLOAD, description: 'Initialize shared embeddings and Tier-1 personality profile' },
      { signal: HippocampusSignalType.RECALL, type: HippocampusDataType.RECALL_PAYLOAD, description: 'Recall Tier-2/Tier-3 memories relevant to user turn' },
      { signal: HippocampusSignalType.CONSOLIDATE, type: HippocampusDataType.CONSOLIDATE_PAYLOAD, description: 'Consolidate Cingulate metacognitive feedback into IndexedDB' },
      { signal: CingulateSignalType.CONFIGURE, type: CingulateDataType.CONFIGURE_PAYLOAD, description: 'Configure local Gemini Nano metacognitive evaluator' },
      { signal: CingulateSignalType.EVALUATE, type: CingulateDataType.EVALUATE_PAYLOAD, description: 'Evaluate trusted turn/tool episode in background' },
      { signal: SignalType.ERROR, type: DataType.ERROR_RESULT, description: 'Emit assistant error' },
    ],
  };

  public constructor(id: string = OffscreenAssistantUca.__ID__) {
    super(id);
  }

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Communication, { source: `${this.id}:${Communication.__ID__}` }),
      this.addToCatalog(OffscreenBrowser, { source: `${this.id}:${OffscreenBrowser.__ID__}` }),
      this.addToCatalog(OffscreenHearingUca, { source: `${this.id}:${OffscreenHearingUca.__ID__}` }),
      this.addToCatalog(OffscreenVoiceUca, { source: `${this.id}:${OffscreenVoiceUca.__ID__}` }),
      this.addToCatalog(OffscreenPrefrontalUca, {
        source: `${this.id}:${OffscreenPrefrontalUca.__ID__}`,
      }),
      this.addToCatalog(OffscreenBrainUca, { source: `${this.id}:${OffscreenBrainUca.__ID__}` }),
      this.addToCatalog(OffscreenHippocampusUca, {
        source: `${this.id}:${OffscreenHippocampusUca.__ID__}`,
      }),
      this.addToCatalog(OffscreenCingulateUca, {
        source: `${this.id}:${OffscreenCingulateUca.__ID__}`,
      }),
    ];
  }

  protected override onReady(): void {
    super.onReady?.();
    this.updateDisposition({ ready: true });
  }

  private handleNoopSignal(_signal: Signal): void {
    // Lifecycle signals observed by disposition without mutating state
  }

  private handleCommunicationChanged(signal: Signal): void {
    this.handleStorageCheckSuitability(signal);
    this.handleStorageConfigure(signal as Signal<AssistantConfigurePayload>);
    this.handleStorageDownload(signal as Signal<AssistantDownloadPayload>);
    this.handleStoragePrepare(signal as Signal<AssistantPreparePayload>);
    this.handleStorageListen(signal as Signal<AssistantListenPayload>);
    this.handleStorageThink(signal as Signal<AssistantThinkPayload>);
    this.handleStorageSpeak(signal as Signal<AssistantSpeakPayload>);
    this.handleStorageWait(signal as Signal<AssistantWaitPayload>);
    this.handleStorageUserDataSnapshot(signal);
  }

  private handleBrowserSuitability(signal: Signal): void {
    const probe = signal.value as BrowserSuitabilityResult | undefined;
    if (probe) {
      const score =
        probe.tier === 'hybrid_nano'
          ? 'ideal'
          : probe.tier === 'recommended' || probe.tier === 'cloud_minimal'
            ? 'adequate'
            : 'insufficient';
      const isLocalFeasible = probe.promptApiStatus !== 'no' && (probe.ramGb === 0 || probe.ramGb >= 4 || probe.hasWebGpu);
      const suitability: AssistantSuitabilityResult = {
        score,
        isLocalFeasible,
        promptApiStatus: probe.promptApiStatus,
        hasWebGpu: probe.hasWebGpu,
        ramGb: probe.ramGb,
        freeStorageMb: probe.freeStorageMb,
        recommendation: isLocalFeasible ? 'prompt-api' : 'remote-fallback',
        compatible: probe.compatible,
        tier: probe.tier,
        missingRequired: probe.missingRequired,
        degradedFeatures: probe.degradedFeatures,
        chromeMajor: probe.chromeMajor,
        cpuCores: probe.cpuCores,
        hasWasmSimd: probe.hasWasmSimd,
        online: probe.online,
      };
      this.updateDisposition({ suitability });
    }
  }

  private handleHearingStream(signal: Signal): void {
    const payload = signal.value as HearingStreamResult | undefined;
    const stream = payload?.stream as ReadableStream<TranscriptDelta> | undefined;
    if (stream) {
      const inspector = createBargeInInspectorTransform({
        isUserSpeaking: () => Boolean(this.body?.isUserSpeaking),
        isAssistantSpeaking: () => this.body?.status === 'speaking',
        onBargeIn: () => this.interruptSpeechOnBargeIn(),
        onUserSpeechStart: () => {
          this.updateDisposition({
            isUserSpeaking: true,
            pendingUserSpeechStartPayload: { timestamp: Date.now() },
          });
        },
        onUserSpeechEnd: () => {
          this.updateDisposition({
            isUserSpeaking: false,
            pendingUserSpeechEndPayload: { timestamp: Date.now() },
          });
        },
      });
      const inspectedStream = stream.pipeThrough(inspector);
      const [userStream, uiStream] = inspectedStream.tee();
      const token = `hear_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      this.updateDisposition({
        pendingUserStream: { stream: userStream, token },
        pendingHearingUiStream: { stream: uiStream, token },
      });
    }
  }

  private interruptSpeechOnBargeIn(): void {
    const status = this.body?.status ?? '';
    const isInterruptible = status === 'speaking' || status === 'thinking';
    if (isInterruptible) {
      const now = Date.now();
      this.updateDisposition({
        status: 'listening',
        interrupted: true,
        pendingCancelPrefrontalPayload: {
          reason: 'barge-in',
          includeBargeInDirective: true,
          timestamp: now,
        },
        pendingBrainCancelPayload: {
          reason: 'barge-in',
          preservePersistence: true,
          timestamp: now,
        },
      });
    }
  }

  private handleVoiceSpeaking(_signal: Signal): void {
    const now = Date.now();
    this.updateDisposition({
      status: 'speaking',
      isUserSpeaking: false,
      speakingTimestamp: now,
      pendingSpeechStartedPayload: { timestamp: now },
    });
  }

  private handleVoiceSpoken(signal: Signal): void {
    const text = (signal.value as { text?: string } | undefined)?.text?.trim();
    const now = Date.now();
    const shouldEvaluateTurn = Boolean(
      text &&
        this.body?.lastUserTurnText &&
        this.body?.hasPendingUserTurnEvaluation &&
        !this.isInactive(),
    );
    this.updateDisposition({
      interrupted: false,
      speechText: undefined,
      pendingSpeakPayload: undefined,
      spokenTimestamp: now,
      pendingSpeechFinishedPayload: { ...(text ? { text } : {}), timestamp: now },
      ...(shouldEvaluateTurn ? { hasPendingUserTurnEvaluation: false } : {}),
      ...(shouldEvaluateTurn
        ? {
            pendingCingulateEvaluatePayload: {
              event: 'turn_completed',
              language: this.body?.listenLanguage ?? DEFAULT_LANGUAGE,
              userMessage: this.body?.lastUserTurnText,
              assistantSpeech: text,
              hostname: this.body?.lastActiveHostname,
              recalledMemoryIds: this.body?.activeRecalledMemoryIds,
            },
          }
        : {}),
    });
  }

  private handleVoiceStopped(_signal: Signal): void {
    this.updateDisposition({
      interrupted: false,
      speechText: undefined,
      pendingSpeakPayload: undefined,
      pendingSpeechStoppedPayload: { timestamp: Date.now() },
    });
  }

  private handleVoiceError(signal: Signal): void {
    const details = signal.value ? JSON.stringify(signal.value) : 'unknown';
    this.updateDisposition({
      interrupted: false,
      lastVoiceError: details,
      configuredVoiceLanguage: undefined,
      pendingSpeechErrorPayload: { error: details, timestamp: Date.now() },
    });
  }

  private handlePrefrontalAvailable(signal: Signal): void {
    const available = signal.value as AssistantAvailableResult | undefined;
    if (available) {
      this.updateDisposition({ availableResult: { ...available } });
    }
  }

  private handlePrefrontalProgress(signal: Signal): void {
    const progress = signal.value as AssistantProgressResult | undefined;
    if (progress) {
      this.updateDisposition({ progressResult: { ...progress } });
    }
  }

  private handlePrefrontalReady(_signal: Signal): void {
    const voicePatch = this.resolveVoiceSetupPatch(this.body?.listenLanguage, false);
    this.updateDisposition({
      status: 'ready',
      pendingReadyPayload: { timestamp: Date.now() },
      ...voicePatch,
    });
  }

  private handlePrefrontalStatusChanged(signal: Signal): void {
    const payload = signal.value as PrefrontalStatusChangedResult | undefined;
    if (payload?.status) {
      this.updateDisposition({ status: payload.status });
    }
  }

  private handlePrefrontalSpeechStream(signal: Signal): void {
    const payload = signal.value as PrefrontalSpeechStreamResult | undefined;
    const speechStream = payload?.stream as ReadableStream<string> | undefined;
    if (speechStream) {
      const [voiceBranch, restBranch] = speechStream.tee();
      const [pipBranch, hearingFeedBranch] = restBranch.tee();
      const token = `voice_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      this.updateDisposition({
        pendingVoiceStream: { stream: voiceBranch, token },
        pendingPipStream: { stream: pipBranch, token },
        pendingHearingFeedStream: { stream: hearingFeedBranch, token },
      });
    }
  }

  private handlePrefrontalSpeak(signal: Signal): void {
    const payload = signal.value as PrefrontalSpeakResult | undefined;
    const text = payload?.text?.trim();
    if (text) {
      this.updateDisposition({
        status: 'speaking',
        speechText: text,
        pendingSpeakPayload: { text, timestamp: Date.now() },
      });
    }
  }

  private handlePrefrontalBrainTurn(signal: Signal): void {
    const payload = signal.value as BrainTurnPayload | undefined;
    if (payload && !this.isInactive()) {
      const now = Date.now();
      const actionHash = createOneShotActionHash(payload.turnId);
      const grantedPayload: BrainTurnPayload = {
        ...payload,
        actionHash,
        actionHashExpiresAt: now + ACTION_HASH_TTL_MS,
      };
      this.updateDisposition({
        lastUserTurnText: payload.userMessage,
        hasPendingUserTurnEvaluation: true,
        pendingBrainTurnPayload: grantedPayload,
        pendingHippocampusRecallPayload: {
          requestId: payload.turnId,
          query: payload.userMessage,
        },
      });
    }
  }

  private handlePrefrontalBrainSetSync(signal: Signal): void {
    const payload = signal.value as Record<string, unknown> | undefined;
    if (payload) {
      this.updateDisposition({ pendingBrainSetSyncPayload: { ...payload, timestamp: Date.now() } });
    }
  }

  private handlePrefrontalError(signal: Signal): void {
    const err = signal.value as PrefrontalErrorResult | undefined;
    if (err) {
      this.updateDisposition({
        lastError: { operation: err.operation, message: err.message },
      });
    }
  }

  private buildBrainCompletedEvalPayload(
    completed: BrainCompletedResult,
  ): Record<string, unknown> | null {
    const shouldEval = Boolean(completed.tool && completed.tool !== 'none' && !completed.visualSource);
    const evalPayload = shouldEval
      ? {
          event: 'brain_completed',
          language: this.body?.listenLanguage ?? DEFAULT_LANGUAGE,
          userMessage: this.body?.lastUserTurnText,
          toolName: completed.tool,
          toolOk: true,
          toolSummary: completed.summary,
          hostname: this.body?.lastActiveHostname,
          recalledMemoryIds: this.body?.activeRecalledMemoryIds,
        }
      : null;
    return evalPayload;
  }

  private handleBrainCompleted(signal: Signal): void {
    const completed = signal.value as BrainCompletedResult | undefined;
    if (completed) {
      const evalPayload = this.buildBrainCompletedEvalPayload(completed);
      this.updateDisposition({
        pendingBrainCompletedPayload: { ...completed },
        ...(evalPayload ? { pendingCingulateEvaluatePayload: evalPayload } : {}),
      });
    }
  }

  private handleBrainFailed(signal: Signal): void {
    const failed = signal.value as BrainFailedResult | undefined;
    if (failed) {
      this.updateDisposition({
        pendingBrainFailedPayload: { ...failed },
        pendingCingulateEvaluatePayload: {
          event: 'brain_failed',
          language: this.body?.listenLanguage ?? DEFAULT_LANGUAGE,
          userMessage: this.body?.lastUserTurnText,
          toolName: failed.tool,
          toolOk: false,
          errorMessage: failed.message,
          hostname: this.body?.lastActiveHostname,
          recalledMemoryIds: this.body?.activeRecalledMemoryIds,
        },
      });
    }
  }

  private extractHostnameSafe(rawUrl?: string): string {
    let host = '';
    try {
      host = rawUrl ? new URL(rawUrl).hostname.toLowerCase() : '';
    } catch {
      host = '';
    }
    return host;
  }

  private handleBrainPageChanged(signal: Signal): void {
    const event = signal.value as NavigationPageChangedResult | undefined;
    if (event) {
      const hostname = this.extractHostnameSafe(event.url);
      this.updateDisposition({
        pendingPageChangedPayload: { ...event },
        ...(hostname ? { lastActiveHostname: hostname } : {}),
      });
    }
  }

  private handleBrainSessionUpdated(signal: Signal): void {
    const updated = signal.value as NavigationSessionUpdatedResult | undefined;
    if (updated) {
      this.updateDisposition({ pendingNavSessionPayload: { ...updated } });
    }
  }

  private handleBrainSyncUpdated(signal: Signal): void {
    const updated = signal.value as BrainSyncUpdatedResult | undefined;
    if (updated) {
      this.updateDisposition({ pendingNavSyncPayload: { ...updated } });
    }
  }

  private handleBrainCancelled(_signal: Signal): void {
    this.updateDisposition({ pendingBrainCancelledPayload: { timestamp: Date.now() } });
  }

  private handleHippocampusPersonalityUpdated(signal: Signal): void {
    const payload = signal.value as HippocampusPersonalityUpdated | undefined;
    if (payload?.profile) {
      this.updateDisposition({
        pendingPersonalitySyncPayload: {
          profile: payload.profile,
          timestamp: payload.timestamp,
        },
      });
    }
  }

  private handleHippocampusRecalled(signal: Signal): void {
    const result = signal.value as HippocampusRecalledResult | undefined;
    if (result) {
      const recalledIds = [
        ...result.tier1.map((hit) => hit.id),
        ...result.tier2.map((hit) => hit.id),
        ...result.tier3.map((hit) => hit.id),
      ];
      this.updateDisposition({
        activeRecalledMemoryIds: recalledIds,
        pendingBrainMemorySyncPayload: {
          tier2Formatted: result.tier2Formatted,
          tier3Formatted: result.tier3Formatted,
          recalledIds,
          timestamp: result.timestamp,
        },
      });
    }
  }

  private handleCingulateFeedback(signal: Signal): void {
    const feedback = signal.value as CingulateFeedbackResult | undefined;
    if (feedback && feedback.items.length > 0) {
      this.updateDisposition({
        pendingHippocampusConsolidatePayload: {
          sessionId: feedback.sessionId,
          items: feedback.items,
        },
      });
    }
  }

  private isInactive(): boolean {
    return Boolean(this.body?.isPipClosed || this.body?.isMuted);
  }

  private resolveVoiceSetupPatch(
    language?: string,
    forceSetup: boolean = false,
  ): Partial<OffscreenAssistantBody> {
    const targetLang = (language ?? this.body?.listenLanguage ?? DEFAULT_LANGUAGE).trim() || DEFAULT_LANGUAGE;
    const alreadyConfigured = !forceSetup && this.body?.configuredVoiceLanguage === targetLang;
    const patch: Partial<OffscreenAssistantBody> = alreadyConfigured
      ? {}
      : {
          configuredVoiceLanguage: targetLang,
          pendingVoiceSetupPayload: { lang: targetLang, timestamp: Date.now() },
        };
    return patch;
  }

  @onStorageChanged(SignalType.CHECK_SUITABILITY)
  private handleStorageCheckSuitability(_signal: Signal): void {
    this.updateDisposition({
      pendingBrowserSuitabilityPayload: {
        includeDocumentPip: false,
        timestamp: Date.now(),
      },
    });
  }

  @onStorageChanged<AssistantConfigurePayload>(SignalType.CONFIGURE)
  private handleStorageConfigure(signal: Signal<AssistantConfigurePayload>): void {
    const value = signal.value;
    const lang = value?.language ?? this.body?.listenLanguage ?? DEFAULT_LANGUAGE;
    const voicePatch = this.resolveVoiceSetupPatch(lang, Boolean(this.body?.lastVoiceError));
    this.updateDisposition({
      listenLanguage: lang,
      pendingConfigurePayload: {
        language: lang,
        ...(value?.systemInstruction ? { systemInstruction: value.systemInstruction } : {}),
        timestamp: Date.now(),
      },
      pendingHippocampusHydratePayload: {
        language: lang,
      },
      pendingCingulateConfigurePayload: {
        language: lang,
      },
      ...voicePatch,
    });
  }

  @onStorageChanged<AssistantDownloadPayload>(SignalType.DOWNLOAD)
  private handleStorageDownload(_signal: Signal<AssistantDownloadPayload>): void {
    this.updateDisposition({
      pendingDownloadPayload: {
        language: this.body?.listenLanguage ?? DEFAULT_LANGUAGE,
        timestamp: Date.now(),
      },
    });
  }

  @onStorageChanged<AssistantPreparePayload>(SignalType.PREPARE)
  private handleStoragePrepare(signal: Signal<AssistantPreparePayload>): void {
    const value = signal.value;
    const lang = value?.language ?? this.body?.listenLanguage ?? DEFAULT_LANGUAGE;
    const voicePatch = this.resolveVoiceSetupPatch(lang, false);
    this.updateDisposition({
      listenLanguage: lang,
      pendingPreparePayload: {
        language: lang,
        ...(value?.systemInstruction ? { systemInstruction: value.systemInstruction } : {}),
        ...(value?.isExploring ? { isExploring: true } : {}),
        timestamp: Date.now(),
      },
      pendingHippocampusHydratePayload: {
        language: lang,
      },
      pendingCingulateConfigurePayload: {
        language: lang,
      },
      ...voicePatch,
    });
  }

  @onStorageChanged<AssistantListenPayload>(SignalType.LISTEN)
  private handleStorageListen(signal: Signal<AssistantListenPayload>): void {
    if (!this.isInactive()) {
      const value = signal.value;
      const lang = value?.language ?? this.body?.listenLanguage ?? DEFAULT_LANGUAGE;
      const continuous = value?.continuous ?? this.body?.listenContinuous ?? true;
      const deviceId = value?.deviceId ?? this.body?.listenDeviceId;
      this.updateDisposition({
        status: 'listening',
        listenLanguage: lang,
        listenContinuous: continuous,
        ...(deviceId ? { listenDeviceId: deviceId } : {}),
        pendingHearingStartPayload: {
          lang,
          continuous,
          ...(deviceId ? { deviceId } : {}),
          timestamp: Date.now(),
        },
      });
    }
  }

  @onStorageChanged<AssistantWaitPayload>(SignalType.WAIT)
  private handleStorageWait(signal: Signal<AssistantWaitPayload>): void {
    const muted = signal.value?.muted;
    const isPipOpen = !this.body?.isPipClosed;
    const now = Date.now();
    let patch: Partial<OffscreenAssistantBody> | null = null;
    if (typeof muted === 'boolean' && isPipOpen && muted) {
      patch = {
        isMuted: true,
        status: 'waiting',
        interrupted: false,
        isUserSpeaking: false,
        pendingVoiceStopPayload: { timestamp: now },
        pendingMutedPayload: { timestamp: now },
      };
    } else if (typeof muted === 'boolean' && isPipOpen && this.body?.isExploring) {
      patch = {
        isMuted: false,
        status: 'listening',
        pendingHearingStartPayload: {
          lang: this.body?.listenLanguage ?? 'es-ES',
          continuous: this.body?.listenContinuous ?? true,
          ...(this.body?.listenDeviceId ? { deviceId: this.body.listenDeviceId } : {}),
          timestamp: now,
        },
        pendingUnmutedPayload: { timestamp: now },
      };
    }
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  @onStorageChanged<AssistantThinkPayload>(SignalType.THINK)
  private handleStorageThink(signal: Signal<AssistantThinkPayload>): void {
    const promptText = signal.value?.prompt ?? '';
    const isPipClosed =
      promptText.includes('"action":"pip_closed"') || promptText.includes('"action": "pip_closed"');
    const isPipOpened =
      promptText.includes('"action":"pip_opened"') || promptText.includes('"action": "pip_opened"');
    const lang = this.body?.listenLanguage ?? DEFAULT_LANGUAGE;
    const now = Date.now();
    let patch: Partial<OffscreenAssistantBody>;
    if (isPipOpened) {
      const needsCognitiveInit = !this.body?.pendingCingulateConfigurePayload;
      patch = {
        isExploring: true,
        isPipClosed: false,
        isMuted: false,
        pendingBrainSetSyncPayload: {
          pendingAssistantInference: false,
          reason: 'pip-opened',
          timestamp: now,
        },
        ...(needsCognitiveInit
          ? {
              pendingHippocampusHydratePayload: { language: lang },
              pendingCingulateConfigurePayload: { language: lang },
            }
          : {}),
        ...(!this.body?.isExploring
          ? { pendingPipOpenedPayload: { language: lang, timestamp: now } }
          : {}),
      };
    } else if (isPipClosed) {
      patch = {
        isExploring: false,
        isPipClosed: true,
        isMuted: false,
        interrupted: false,
        isUserSpeaking: false,
        pendingPipClosedPayload: {
          language: lang,
          muted: Boolean(this.body?.isMuted),
          timestamp: now,
        },
      };
    } else {
      patch = {
        pendingThinkPayload: { prompt: promptText, timestamp: now },
      };
    }
    this.updateDisposition(patch);
  }

  @onStorageChanged<AssistantSpeakPayload>(SignalType.SPEAK)
  private handleStorageSpeak(signal: Signal<AssistantSpeakPayload>): void {
    const text = signal.value?.text?.trim();
    if (text) {
      this.updateDisposition({
        status: 'speaking',
        speechText: text,
        pendingSpeakPayload: { text, timestamp: Date.now() },
      });
    }
  }

  @onStorageChanged(USER_DATA_SNAPSHOT_EVENT)
  private handleStorageUserDataSnapshot(signal: Signal): void {
    const snap = signal.value as Record<string, unknown> | undefined;
    if (snap && typeof snap === 'object') {
      const req = snap.requirements as Record<string, unknown> | undefined;
      const profile = snap.profile as Record<string, unknown> | undefined;
      const userName =
        typeof profile?.name === 'string' && profile.name.trim().length > 0
          ? profile.name.trim()
          : undefined;
      const hasSavedReqs = Boolean(
        req &&
          typeof req === 'object' &&
          Object.keys(req).some((k) => {
            const val = req[k];
            return Array.isArray(val) ? val.length > 0 : Boolean(val);
          }),
      );
      const counts = snap.counts as Record<string, number> | undefined;
      const propertiesCount =
        typeof snap.propertiesCount === 'number' ? snap.propertiesCount : (counts?.properties ?? 0);
      const appointmentsCount =
        typeof snap.appointmentsCount === 'number'
          ? snap.appointmentsCount
          : (counts?.appointments ?? 0);
      const favoritePagesCount =
        typeof snap.favoritePagesCount === 'number'
          ? snap.favoritePagesCount
          : (counts?.favoritePages ?? 0);
      const hasSavedUserData =
        hasSavedReqs || propertiesCount > 0 || appointmentsCount > 0 || favoritePagesCount > 0;
      this.updateDisposition({
        pendingRequirementsPayload: {
          hasSavedUserData,
          ...(hasSavedReqs && req ? { requirements: req } : {}),
          ...(userName ? { userName } : {}),
          timestamp: Date.now(),
        },
      });
    }
  }

  @onDispositionEqual<boolean>('ready', true)
  private onStartupHydrateUserData(): void {
    this.pulse(CommunicationSignalType.GET, { event: USER_DATA_SNAPSHOT_EVENT });
  }

  @onDispositionPresent<AssistantSuitabilityResult>('suitability')
  private onSuitabilitySync(suitability: AssistantSuitabilityResult): void {
    this.pulse(CommunicationSignalType.SET, {
      event: 'assistant.suitability',
      value: suitability,
    });
  }

  @onDispositionPresent<AssistantAvailableResult>('availableResult')
  private onAvailableSync(available: AssistantAvailableResult): void {
    this.pulse(CommunicationSignalType.SET, {
      event: 'assistant.available',
      value: { ...available, timestamp: Date.now() },
    });
  }

  @onDispositionPresent<AssistantProgressResult>('progressResult')
  private onProgressSync(progress: AssistantProgressResult): void {
    this.pulse(CommunicationSignalType.SET, {
      event: 'assistant.progress',
      value: progress,
    });
  }

  @onDispositionPresent<{ timestamp: number }>('pendingReadyPayload')
  private onReadySync(payload: { timestamp: number }): void {
    this.pulse(CommunicationSignalType.SET, {
      event: 'assistant.ready',
      value: { status: 'ready', timestamp: payload.timestamp },
    });
  }

  @onDispositionEqual('status', 'speaking')
  private onStatusSpeakingSync(): void {
    this.pulse(CommunicationSignalType.SET, {
      event: 'assistant.speaking',
      value: { status: 'speaking', text: this.body?.speechText ?? '', timestamp: Date.now() },
    });
  }

  @onDispositionEqual('status', 'listening')
  private onStatusListeningSync(): void {
    this.pulse(CommunicationSignalType.SET, {
      event: 'assistant.listening',
      value: { status: 'listening', language: this.body?.listenLanguage, timestamp: Date.now() },
    });
  }

  @onDispositionChanged<number>('speakingTimestamp')
  private onSpeakingNotifyHearing(timestamp?: number): void {
    if (timestamp) {
      this.pulse(HearingSignalType.FEED_SPOKEN, {
        isSpeaking: true,
        ...(this.body?.speechText ? { speechText: this.body.speechText } : {}),
      });
    }
  }

  @onDispositionChanged<number>('spokenTimestamp')
  private onSpokenNotifyHearing(timestamp?: number): void {
    if (timestamp) {
      this.pulse(HearingSignalType.FEED_SPOKEN, { isSpeaking: false });
    }
  }

  @onDispositionChanged<number>('spokenTimestamp')
  private onSpokenSyncToPip(timestamp?: number): void {
    if (timestamp) {
      this.pulse(CommunicationSignalType.SET, {
        event: 'assistant.spoken',
        value: { status: 'spoken', timestamp },
      });
    }
  }

  @onDispositionEqual('interrupted', true)
  private onInterruptedStopVoice(): void {
    this.pulse(VoiceSignalType.STOP, {});
  }

  @onDispositionPresent<{ timestamp: number }>('pendingVoiceStopPayload')
  private onVoiceStopRequested(): void {
    this.pulse(VoiceSignalType.STOP, {});
  }

  @onDispositionEqual('isPipClosed', true)
  private onPipClosedStopHearing(): void {
    this.pulse(HearingSignalType.STOP, {});
  }

  @onDispositionEqual('isPipClosed', true)
  private onPipClosedCancelBrain(): void {
    this.pulse(BrainSignalType.CANCEL, { reason: 'pip-closed', preservePersistence: true });
  }

  @onDispositionEqual('isMuted', true)
  private onMutedStopHearing(): void {
    this.pulse(HearingSignalType.STOP, {});
  }

  @onDispositionEqual('isMuted', true)
  private onMutedCancelBrain(): void {
    this.pulse(BrainSignalType.CANCEL, { reason: 'assistant-muted', preservePersistence: true });
  }

  @onDispositionChanged<string>('lastVoiceError')
  private onVoiceErrorResumeHearing(error?: string): void {
    if (error && !this.isInactive()) {
      this.pulse(HearingSignalType.FEED_SPOKEN, { isSpeaking: false });
    }
  }

  @onDispositionPresent<{ lang: string; timestamp: number }>('pendingVoiceSetupPayload')
  private onVoiceSetupRequested(payload: { lang: string }): void {
    this.pulse(VoiceSignalType.SETUP, { lang: payload.lang });
  }

  @onDispositionPresent<{ lang: string; continuous: boolean; deviceId?: string }>('pendingHearingStartPayload')
  private onHearingStartRequested(payload: { lang: string; continuous: boolean; deviceId?: string }): void {
    this.pulse(HearingSignalType.START, {
      lang: payload.lang,
      continuous: payload.continuous,
      deviceId: payload.deviceId,
    });
  }

  @onDispositionPresent<{ stream: ReadableStream<unknown>; token: string }>('pendingUserStream')
  private onHearingStreamToPrefrontal(envelope: { stream: ReadableStream<unknown>; token: string }): void {
    this.pulse(PrefrontalSignalType.USER_STREAM, {
      stream: envelope.stream,
      lang: this.body?.listenLanguage,
    });
  }

  @onDispositionPresent<{ stream: ReadableStream<unknown>; token: string }>('pendingHearingUiStream')
  private onHearingStreamToPip(envelope: { stream: ReadableStream<unknown>; token: string }): void {
    this.pulse(CommunicationSignalType.SET, { event: 'assistant.transcript', stream: envelope.stream });
  }

  @onDispositionPresent<{ stream: ReadableStream<string>; token: string }>('pendingVoiceStream')
  private onVoiceStreamToVoice(envelope: { stream: ReadableStream<string>; token: string }): void {
    this.pulse(VoiceSignalType.STREAM, { stream: envelope.stream });
  }

  @onDispositionPresent<{ stream: ReadableStream<string>; token: string }>('pendingPipStream')
  private onVoiceStreamToPip(envelope: { stream: ReadableStream<string>; token: string }): void {
    this.pulse(CommunicationSignalType.SET, { event: 'assistant.stream', stream: envelope.stream });
  }

  @onDispositionPresent<{ stream: ReadableStream<string>; token: string }>('pendingHearingFeedStream')
  private onVoiceStreamToHearingFeed(envelope: { stream: ReadableStream<string>; token: string }): void {
    if (!this.isInactive()) {
      this.pulse(HearingSignalType.FEED_STREAM, { stream: envelope.stream });
    }
  }

  @onDispositionPresent<{ text: string; timestamp: number }>('pendingSpeakPayload')
  private onSpeakToVoice(payload: { text: string }): void {
    this.pulse(VoiceSignalType.SPEAK, { text: payload.text });
  }

  @onDispositionPresent<{ text: string; timestamp: number }>('pendingSpeakPayload')
  private onSpeakToPip(payload: { text: string }): void {
    if (this.body?.isExploring) {
      const text = payload.text;
      const stream = new ReadableStream<string>({
        start(controller) {
          controller.enqueue(text);
          controller.close();
        },
      });
      this.pulse(CommunicationSignalType.SET, { event: 'assistant.stream', stream });
    }
  }

  @onDispositionPresent<Record<string, unknown>>('pendingConfigurePayload')
  private onConfigureToPrefrontal(payload: Record<string, unknown>): void {
    this.pulse(PrefrontalSignalType.CONFIGURE, payload);
  }

  @onDispositionPresent<Record<string, unknown>>('pendingDownloadPayload')
  private onDownloadToPrefrontal(payload: Record<string, unknown>): void {
    this.pulse(PrefrontalSignalType.DOWNLOAD, payload);
  }

  @onDispositionPresent<Record<string, unknown>>('pendingPreparePayload')
  private onPrepareToPrefrontal(payload: Record<string, unknown>): void {
    this.pulse(PrefrontalSignalType.PREPARE, payload);
  }

  @onDispositionPresent<Record<string, unknown>>('pendingThinkPayload')
  private onThinkToPrefrontal(payload: Record<string, unknown>): void {
    this.pulse(PrefrontalSignalType.THINK, payload);
  }

  @onDispositionPresent<Record<string, unknown>>('pendingRequirementsPayload')
  private onRequirementsToPrefrontal(payload: Record<string, unknown>): void {
    this.pulse(PrefrontalSignalType.REQUIREMENTS_SYNCED, payload);
  }

  @onDispositionPresent<{ timestamp: number }>('pendingUserSpeechStartPayload')
  private onUserSpeechStartToPrefrontal(payload: { timestamp: number }): void {
    this.pulse(PrefrontalSignalType.USER_SPEECH_START, payload);
  }

  @onDispositionPresent<{ timestamp: number }>('pendingUserSpeechEndPayload')
  private onUserSpeechEndToPrefrontal(payload: { timestamp: number }): void {
    this.pulse(PrefrontalSignalType.USER_SPEECH_END, payload);
  }

  @onDispositionPresent<{ timestamp: number }>('pendingSpeechStartedPayload')
  private onSpeechStartedToPrefrontal(payload: { timestamp: number }): void {
    this.pulse(PrefrontalSignalType.SPEECH_STARTED, payload);
  }

  @onDispositionPresent<Record<string, unknown>>('pendingSpeechFinishedPayload')
  private onSpeechFinishedToPrefrontal(payload: Record<string, unknown>): void {
    this.pulse(PrefrontalSignalType.SPEECH_FINISHED, payload);
  }

  @onDispositionPresent<{ timestamp: number }>('pendingSpeechStoppedPayload')
  private onSpeechStoppedToPrefrontal(payload: { timestamp: number }): void {
    this.pulse(PrefrontalSignalType.SPEECH_STOPPED, payload);
  }

  @onDispositionPresent<{ error: string; timestamp: number }>('pendingSpeechErrorPayload')
  private onSpeechErrorToPrefrontal(payload: { error: string; timestamp: number }): void {
    this.pulse(PrefrontalSignalType.SPEECH_ERROR, payload);
  }

  @onDispositionPresent<Record<string, unknown>>('pendingPipOpenedPayload')
  private onPipOpenedToPrefrontal(payload: Record<string, unknown>): void {
    this.pulse(PrefrontalSignalType.PIP_OPENED, payload);
  }

  @onDispositionPresent<Record<string, unknown>>('pendingPipClosedPayload')
  private onPipClosedToPrefrontal(payload: Record<string, unknown>): void {
    this.pulse(PrefrontalSignalType.PIP_CLOSED, payload);
  }

  @onDispositionPresent<{ timestamp: number }>('pendingMutedPayload')
  private onMutedToPrefrontal(payload: { timestamp: number }): void {
    this.pulse(PrefrontalSignalType.MUTED, payload);
  }

  @onDispositionPresent<{ timestamp: number }>('pendingUnmutedPayload')
  private onUnmutedToPrefrontal(payload: { timestamp: number }): void {
    this.pulse(PrefrontalSignalType.UNMUTED, payload);
  }

  @onDispositionPresent<Record<string, unknown>>('pendingCancelPrefrontalPayload')
  private onCancelToPrefrontal(payload: Record<string, unknown>): void {
    this.pulse(PrefrontalSignalType.CANCEL, payload);
  }

  @onDispositionPresent<Record<string, unknown>>('pendingBrainTurnPayload')
  private onBrainTurnToBrain(payload: Record<string, unknown>): void {
    this.pulse(BrainSignalType.TURN, payload);
  }

  @onDispositionPresent<Record<string, unknown>>('pendingBrainCancelPayload')
  private onBrainCancelToBrain(payload: Record<string, unknown>): void {
    this.pulse(BrainSignalType.CANCEL, payload);
  }

  @onDispositionPresent<Record<string, unknown>>('pendingBrainSetSyncPayload')
  private onBrainSetSyncToBrain(payload: Record<string, unknown>): void {
    this.pulse(BrainSignalType.SET_SYNC, payload);
  }

  @onDispositionPresent<Record<string, unknown>>('pendingBrainCompletedPayload')
  private onBrainCompletedToPrefrontal(payload: Record<string, unknown>): void {
    this.pulse(PrefrontalSignalType.BRAIN_COMPLETED, payload);
  }

  @onDispositionPresent<Record<string, unknown>>('pendingBrainFailedPayload')
  private onBrainFailedToPrefrontal(payload: Record<string, unknown>): void {
    this.pulse(PrefrontalSignalType.BRAIN_FAILED, payload);
  }

  @onDispositionPresent<Record<string, unknown>>('pendingPageChangedPayload')
  private onPageChangedToPrefrontal(payload: Record<string, unknown>): void {
    this.pulse(PrefrontalSignalType.PAGE_CHANGED, payload);
  }

  @onDispositionPresent<Record<string, unknown>>('pendingNavSessionPayload')
  private onNavSessionToPrefrontal(payload: Record<string, unknown>): void {
    this.pulse(PrefrontalSignalType.NAVIGATION_SESSION_UPDATED, payload);
  }

  @onDispositionPresent<Record<string, unknown>>('pendingNavSyncPayload')
  private onNavSyncToPrefrontal(payload: Record<string, unknown>): void {
    this.pulse(PrefrontalSignalType.NAVIGATION_SYNC_UPDATED, payload);
  }

  @onDispositionPresent<{ timestamp: number }>('pendingBrainCancelledPayload')
  private onBrainCancelledToPrefrontal(payload: { timestamp: number }): void {
    this.pulse(PrefrontalSignalType.BRAIN_CANCELLED, payload);
  }

  @onDispositionPresent<Record<string, unknown>>('pendingHippocampusHydratePayload')
  private onHippocampusHydrate(payload: Record<string, unknown>): void {
    this.pulse(HippocampusSignalType.HYDRATE, payload);
  }

  @onDispositionPresent<Record<string, unknown>>('pendingHippocampusRecallPayload')
  private onHippocampusRecall(payload: Record<string, unknown>): void {
    this.pulse(HippocampusSignalType.RECALL, payload);
  }

  @onDispositionPresent<Record<string, unknown>>('pendingHippocampusConsolidatePayload')
  private onHippocampusConsolidate(payload: Record<string, unknown>): void {
    this.pulse(HippocampusSignalType.CONSOLIDATE, payload);
  }

  @onDispositionPresent<Record<string, unknown>>('pendingCingulateConfigurePayload')
  private onCingulateConfigure(payload: Record<string, unknown>): void {
    this.pulse(CingulateSignalType.CONFIGURE, payload);
  }

  @onDispositionPresent<Record<string, unknown>>('pendingCingulateEvaluatePayload')
  private onCingulateEvaluate(payload: Record<string, unknown>): void {
    this.pulse(CingulateSignalType.EVALUATE, payload);
  }

  @onDispositionPresent<Record<string, unknown>>('pendingPersonalitySyncPayload')
  private onPersonalitySyncToPrefrontal(payload: Record<string, unknown>): void {
    this.pulse(PrefrontalSignalType.PERSONALITY_SYNCED, payload);
  }

  @onDispositionPresent<Record<string, unknown>>('pendingBrainMemorySyncPayload')
  private onMemorySyncToBrain(payload: Record<string, unknown>): void {
    this.pulse(BrainSignalType.MEMORY_SYNCED, payload);
  }

  @onDispositionPresent<{ includeDocumentPip?: boolean; timestamp: number }>('pendingBrowserSuitabilityPayload')
  private onBrowserCheckSuitability(payload: { includeDocumentPip?: boolean; timestamp: number }): void {
    this.pulse(BrowserSignalType.CHECK_SUITABILITY, { includeDocumentPip: Boolean(payload.includeDocumentPip) });
  }

  @onDispositionPresent<{ operation: string; message: string }>('lastError')
  private onErrorEmit(error: { operation: string; message: string }): void {
    this.pulse(SignalType.ERROR, error);
  }
}
