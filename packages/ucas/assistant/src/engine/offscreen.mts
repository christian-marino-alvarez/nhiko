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
import {
  dispatchStorageChanged,
  onStorageChanged,
} from '@nhiko/capability-communication/decorators';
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
  BRAIN_EVALUATE_TURN_PURPOSE,
  BRAIN_VISUAL_EVENT_PURPOSE,
  DataType as BrainDataType,
  SignalType as BrainSignalType,
} from '@nhiko/uca-brain/constants';
import { OffscreenBrainUca } from '@nhiko/uca-brain/engine/offscreen';
import type {
  BrainActionPendingResult,
  BrainActionProgressResult,
  BrainActionWaitingResult,
  BrainAimTraceEvent,
  BrainCompletedResult,
  BrainFailedResult,
  BrainPageKnowledgeEvent,
  BrainTurnPayload,
} from '@nhiko/uca-brain/types';
import {
  CINGULATE_MAX_KNOWN_MEMORY_IDS,
  DataType as CingulateDataType,
  SignalType as CingulateSignalType,
} from '@nhiko/uca-cingulate/constants';
import { OffscreenCingulateUca } from '@nhiko/uca-cingulate/engine/offscreen';
import type {
  CingulateEvaluatePayload,
  CingulateFeedbackResult,
  CingulateSetGatePayload,
  CingulateWriteAckPayload,
} from '@nhiko/uca-cingulate/types';
import { SignalType as HearingSignalType } from '@nhiko/uca-hearing/constants';
import { OffscreenHearingUca } from '@nhiko/uca-hearing/engine/offscreen';
import type { HearingStreamResult, TranscriptDelta } from '@nhiko/uca-hearing/types';
import {
  DataType as HippocampusDataType,
  SignalType as HippocampusSignalType,
} from '@nhiko/uca-hippocampus/constants';
import { OffscreenHippocampusUca } from '@nhiko/uca-hippocampus/engine/offscreen';
import type {
  HippocampusConsolidatedResult,
  HippocampusPersonalityUpdated,
  HippocampusRecalledResult,
  HippocampusRememberPayload,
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
  PrefrontalAimUpdatedResult,
  PrefrontalErrorResult,
  PrefrontalSpeakResult,
  PrefrontalSpeechStreamResult,
  PrefrontalStatusChangedResult,
} from '@nhiko/uca-prefrontal/types';
import { SignalType as VoiceSignalType } from '@nhiko/uca-voice/constants';
import { OffscreenVoiceUca } from '@nhiko/uca-voice/engine/offscreen';
import {
  ASSISTANT_STORAGE_EVENTS,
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
  CingulateEvaluateEnvelope,
  OffscreenAssistantBody,
} from '../types.mjs';
import { createBargeInInspectorTransform } from './transforms/index.mjs';

const ACTION_HASH_TTL_MS = 45_000;

type PipLifecycleStoragePayload = {
  language?: string;
  muted?: boolean;
  timestamp?: number;
};

type BrainPreemptedGoalPayload = {
  aim?: string;
  rootActionHash?: string;
  attempts?: number;
  maxAttempts?: number;
  hostname?: string;
};

type BrainCancelledEventPayload = {
  reason?: string;
  pausedGoal?: string;
  preemptedGoal?: BrainPreemptedGoalPayload;
};

let streamTokenSequence = 0;

function createOneShotActionHash(turnId: string): string {
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}_${++streamTokenSequence}`;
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
  isVoiceSpeaking: false,
  interrupted: false,
  speakingTimestamp: 0,
  spokenTimestamp: 0,
  activePendingConfirmation: null,
  pendingPrefrontalConfirmationRequired: null,
  pendingPrefrontalConfirmationResolved: null,
  pendingBrainConfirmationResponse: null,
  cingulateGateOpen: false,
  activeCingulateWriteRequestId: null,
  pendingCingulateGatePayload: null,
  pendingCingulateWriteAckPayload: null,
  lastAvailableSignature: null,
};

export class OffscreenAssistantUca extends Uca<OffscreenAssistantBody> {
  static readonly __ID__ = 'offscreen-assistant';
  static readonly AIM =
    'Zero-LLM Offscreen voice orchestrator coordinating Hearing, Voice, Communication (PiP/Engine), OffscreenPrefrontalUca (System 1), and OffscreenBrainUca (System 2)';

  static override disposition: Disposition<OffscreenAssistantBody> = {
    aim: {
      description: OffscreenAssistantUca.AIM,
      body: { ...DEFAULT_OFFSCREEN_ASSISTANT_BODY },
    },
    reactTo: [
      BrowserSignalType.SUITABILITY,
      BrowserSignalType.ONLINE,
      BrowserSignalType.OFFLINE,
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
      PrefrontalSignalType.AIM_UPDATED,
      PrefrontalSignalType.CONFIRMATION_DECISION,
      PrefrontalSignalType.PIP_MODE,
      PrefrontalSignalType.ERROR,
      BrainSignalType.COMPLETED,
      BrainSignalType.CONFIRMATION_REQUIRED,
      BrainSignalType.CONFIRMATION_RESOLVED,
      BrainSignalType.ACTION_WAITING,
      BrainSignalType.ACTION_PROGRESS,
      BrainSignalType.ACTION_PENDING,
      BrainSignalType.AIM_TRACE,
      BrainSignalType.PAGE_KNOWLEDGE,
      BrainSignalType.FAILED,
      BrainSignalType.PAGE_CHANGED,
      BrainSignalType.SESSION_UPDATED,
      BrainSignalType.CANCELLED,
      HippocampusSignalType.READY,
      HippocampusSignalType.RECALLED,
      HippocampusSignalType.PERSONALITY_UPDATED,
      HippocampusSignalType.CONSOLIDATED,
      HippocampusSignalType.ERROR,
      CingulateSignalType.READY,
      CingulateSignalType.FEEDBACK,
      CingulateSignalType.EVALUATED,
      CingulateSignalType.ERROR,
    ],
    inputs: [
      { signal: BrowserSignalType.SUITABILITY, type: BrowserDataType.SUITABILITY_RESULT, description: 'Real hardware/API suitability probe result from OffscreenBrowser', handler: OffscreenAssistantUca.prototype.handleBrowserSuitability },
      { signal: BrowserSignalType.ONLINE, type: BrowserDataType.CONNECTIVITY, description: 'Propagate browser online connectivity from OffscreenBrowser via Communication', handler: OffscreenAssistantUca.prototype.handleBrowserOnline },
      { signal: BrowserSignalType.OFFLINE, type: BrowserDataType.CONNECTIVITY, description: 'Propagate browser offline connectivity from OffscreenBrowser via Communication', handler: OffscreenAssistantUca.prototype.handleBrowserOffline },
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
      { signal: PrefrontalSignalType.AIM_UPDATED, type: PrefrontalDataType.AIM_UPDATED_RESULT, description: 'Sync activeTaskAim to OffscreenBrainUca via syncCatalog', handler: OffscreenAssistantUca.prototype.handlePrefrontalAimUpdated },
      { signal: PrefrontalSignalType.CONFIRMATION_DECISION, type: PrefrontalDataType.CONFIRMATION_DECISION_RESULT, description: 'Relay voice confirmation decision from Prefrontal to Brain', handler: OffscreenAssistantUca.prototype.handlePrefrontalConfirmationDecision },
      { signal: PrefrontalSignalType.PIP_MODE, type: PrefrontalDataType.PIP_MODE_RESULT, description: 'Forward voice PiP compact/expand request to Pages', handler: OffscreenAssistantUca.prototype.handlePrefrontalPipMode },
      { signal: PrefrontalSignalType.ERROR, type: PrefrontalDataType.ERROR_RESULT, description: 'System 1 error from Prefrontal', handler: OffscreenAssistantUca.prototype.handlePrefrontalError },
      { signal: BrainSignalType.COMPLETED, type: BrainDataType.COMPLETED_RESULT, description: 'Forward Brain completed result to Prefrontal', handler: OffscreenAssistantUca.prototype.handleBrainCompleted },
      { signal: BrainSignalType.CONFIRMATION_REQUIRED, type: BrainDataType.CONFIRMATION_REQUIRED_RESULT, description: 'Relay Brain confirmation requirement to Prefrontal and lock new Brain turns', handler: OffscreenAssistantUca.prototype.handleBrainConfirmationRequired },
      { signal: BrainSignalType.CONFIRMATION_RESOLVED, type: BrainDataType.CONFIRMATION_RESOLVED_RESULT, description: 'Clear confirmation lock and relay Brain confirmation resolution to Prefrontal', handler: OffscreenAssistantUca.prototype.handleBrainConfirmationResolved },
      { signal: BrainSignalType.ACTION_WAITING, type: BrainDataType.ACTION_WAITING_RESULT, description: 'Forward Window 1 empty waiting notification to Prefrontal', handler: OffscreenAssistantUca.prototype.handleBrainActionWaiting },
      { signal: BrainSignalType.ACTION_PROGRESS, type: BrainDataType.ACTION_PROGRESS_RESULT, description: 'Forward non-blocking Brain action progress notification to Prefrontal', handler: OffscreenAssistantUca.prototype.handleBrainActionProgress },
      { signal: BrainSignalType.ACTION_PENDING, type: BrainDataType.ACTION_PENDING_RESULT, description: 'Forward unresolved Window 2 pending notification to Prefrontal', handler: OffscreenAssistantUca.prototype.handleBrainActionPending },
      { signal: BrainSignalType.AIM_TRACE, type: BrainDataType.AIM_TRACE_EVENT, description: 'Forward bounded Brain aim-trace lifecycle event to Cingulate', handler: OffscreenAssistantUca.prototype.handleBrainAimTrace },
      { signal: BrainSignalType.PAGE_KNOWLEDGE, type: BrainDataType.PAGE_KNOWLEDGE_EVENT, description: 'Persist substantive Brain page knowledge into Hippocampus', handler: OffscreenAssistantUca.prototype.handleBrainPageKnowledge },
      { signal: BrainSignalType.FAILED, type: BrainDataType.FAILED_RESULT, description: 'Forward Brain failed result to Prefrontal', handler: OffscreenAssistantUca.prototype.handleBrainFailed },
      { signal: BrainSignalType.PAGE_CHANGED, type: BrainDataType.PAGE_CHANGED_RESULT, description: 'Forward Brain page change to Prefrontal', handler: OffscreenAssistantUca.prototype.handleBrainPageChanged },
      { signal: BrainSignalType.SESSION_UPDATED, type: BrainDataType.SESSION_UPDATED_RESULT, description: 'Forward Brain navigation session update to Prefrontal', handler: OffscreenAssistantUca.prototype.handleBrainSessionUpdated },
      { signal: BrainSignalType.CANCELLED, type: BrainDataType.CANCELLED_RESULT, description: 'Forward Brain cancellation to Prefrontal', handler: OffscreenAssistantUca.prototype.handleBrainCancelled },
      { signal: HippocampusSignalType.READY, type: HippocampusDataType.READY_RESULT, description: 'Observe Hippocampus readiness for turn sequencing', handler: OffscreenAssistantUca.prototype.handleHippocampusReady },
      { signal: HippocampusSignalType.RECALLED, type: HippocampusDataType.RECALLED_RESULT, description: 'Forward recalled Tier-2/Tier-3 cognitive memories to Brain', handler: OffscreenAssistantUca.prototype.handleHippocampusRecalled },
      { signal: HippocampusSignalType.PERSONALITY_UPDATED, type: HippocampusDataType.PERSONALITY_UPDATED_RESULT, description: 'Sync cached Tier-1 adaptive PersonalityProfile to Prefrontal', handler: OffscreenAssistantUca.prototype.handleHippocampusPersonalityUpdated },
      { signal: HippocampusSignalType.CONSOLIDATED, type: HippocampusDataType.CONSOLIDATED_RESULT, description: 'Merge created IDs into recalled set and ack Cingulate write', handler: OffscreenAssistantUca.prototype.handleHippocampusConsolidated },
      { signal: HippocampusSignalType.ERROR, type: HippocampusDataType.ERROR_RESULT, description: 'Flush staged Brain turn or ack failed Cingulate write on Hippocampus error', handler: OffscreenAssistantUca.prototype.handleHippocampusError },
      { signal: CingulateSignalType.READY, type: CingulateDataType.READY_RESULT, description: 'Track Cingulate readiness for StreamPipeline gate control', handler: OffscreenAssistantUca.prototype.handleCingulateReady },
      { signal: CingulateSignalType.FEEDBACK, type: CingulateDataType.FEEDBACK_RESULT, description: 'Route Cingulate memory feedback items to Hippocampus and track write-ack', handler: OffscreenAssistantUca.prototype.handleCingulateFeedback },
      { signal: CingulateSignalType.EVALUATED, type: CingulateDataType.EVALUATED_RESULT, description: 'Observe Cingulate episode evaluation completion', handler: OffscreenAssistantUca.prototype.handleNoopSignal },
      { signal: CingulateSignalType.ERROR, type: CingulateDataType.ERROR_RESULT, description: 'Observe Cingulate errors without breaking voice loop', handler: OffscreenAssistantUca.prototype.handleNoopSignal },
    ] as Port[],
    outputs: [
      { signal: BrowserSignalType.CHECK_SUITABILITY, type: BrowserDataType.CHECK_SUITABILITY_PAYLOAD, description: 'Probe real browser capabilities, storage quota, WebGPU, WASM SIMD, and Nano availability' },
      { signal: CommunicationSignalType.GET, type: CommunicationDataType.GET_PAYLOAD, description: 'Hydrate persisted user-data snapshot on startup' },
      { signal: CommunicationSignalType.SET, type: CommunicationDataType.SET_PAYLOAD, description: 'Publish assistant status, transcript, and speech stream to Pages/PiP' },
      { signal: HearingSignalType.PREPARE, type: HearingSignalType.PREPARE, description: 'Prewarm SileroVad ONNX worker before listening starts' },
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
      { signal: PrefrontalSignalType.ACTION_WAITING, type: PrefrontalDataType.ACTION_WAITING_PAYLOAD, description: 'Deliver Window 1 empty waiting notification to Prefrontal' },
      { signal: PrefrontalSignalType.ACTION_PROGRESS, type: PrefrontalDataType.ACTION_PROGRESS_PAYLOAD, description: 'Deliver non-blocking Brain action progress notification to Prefrontal' },
      { signal: PrefrontalSignalType.ACTION_PENDING, type: PrefrontalDataType.ACTION_PENDING_PAYLOAD, description: 'Deliver unresolved Window 2 pending notification to Prefrontal' },
      { signal: PrefrontalSignalType.CONFIRMATION_REQUIRED, type: PrefrontalDataType.CONFIRMATION_REQUIRED_PAYLOAD, description: 'Deliver Brain confirmation requirement to Prefrontal' },
      { signal: PrefrontalSignalType.CONFIRMATION_RESOLVED, type: PrefrontalDataType.CONFIRMATION_RESOLVED_PAYLOAD, description: 'Deliver Brain confirmation resolution to Prefrontal' },
      { signal: PrefrontalSignalType.PAGE_CHANGED, type: PrefrontalDataType.PAGE_CHANGED_PAYLOAD, description: 'Deliver page change to Prefrontal' },
      { signal: PrefrontalSignalType.NAVIGATION_SESSION_UPDATED, type: PrefrontalDataType.NAVIGATION_SESSION_PAYLOAD, description: 'Deliver navigation session update to Prefrontal' },
      { signal: PrefrontalSignalType.BRAIN_CANCELLED, type: PrefrontalDataType.BRAIN_CANCELLED_PAYLOAD, description: 'Deliver Brain cancellation to Prefrontal' },
      { signal: PrefrontalSignalType.REQUIREMENTS_SYNCED, type: PrefrontalDataType.REQUIREMENTS_SYNCED_PAYLOAD, description: 'Deliver user-data requirements snapshot to Prefrontal' },
      { signal: PrefrontalSignalType.PERSONALITY_SYNCED, type: PrefrontalDataType.PERSONALITY_SYNCED_PAYLOAD, description: 'Sync cached adaptive PersonalityProfile to Prefrontal' },
      { signal: PrefrontalSignalType.PIP_OPENED, type: PrefrontalDataType.LIFECYCLE_PAYLOAD, description: 'Notify PiP opened to Prefrontal' },
      { signal: PrefrontalSignalType.PIP_CLOSED, type: PrefrontalDataType.LIFECYCLE_PAYLOAD, description: 'Notify PiP closed to Prefrontal' },
      { signal: PrefrontalSignalType.MUTED, type: PrefrontalDataType.LIFECYCLE_PAYLOAD, description: 'Notify assistant muted to Prefrontal' },
      { signal: PrefrontalSignalType.UNMUTED, type: PrefrontalDataType.LIFECYCLE_PAYLOAD, description: 'Notify assistant unmuted to Prefrontal' },
      { signal: PrefrontalSignalType.CANCEL, type: PrefrontalDataType.CANCEL_PAYLOAD, description: 'Cancel active Prefrontal inference on barge-in' },
      { signal: BrainSignalType.TURN, type: BrainDataType.TURN_PAYLOAD, description: 'Delegate turn to OffscreenBrainUca' },
      { signal: BrainSignalType.CONFIRMATION_RESPONSE, type: BrainDataType.CONFIRMATION_RESPONSE_PAYLOAD, description: 'Deliver voice confirmation decision to OffscreenBrainUca' },
      { signal: BrainSignalType.CANCEL, type: BrainDataType.CANCEL_PAYLOAD, description: 'Cancel active Brain work' },
      { signal: BrainSignalType.RESUME, type: BrainDataType.RESUME_PAYLOAD, description: 'Resume Brain perception when PiP opens' },
      { signal: BrainSignalType.MEMORY_SYNCED, type: BrainDataType.MEMORY_SYNCED_PAYLOAD, description: 'Sync recalled Tier-2/Tier-3 learnings to Brain' },
      { signal: HippocampusSignalType.HYDRATE, type: HippocampusDataType.HYDRATE_PAYLOAD, description: 'Initialize shared embeddings and Tier-1 personality profile' },
      { signal: HippocampusSignalType.REMEMBER, type: HippocampusDataType.REMEMBER_PAYLOAD, description: 'Persist substantive page knowledge or context memory in Hippocampus' },
      { signal: HippocampusSignalType.RECALL, type: HippocampusDataType.RECALL_PAYLOAD, description: 'Recall Tier-2/Tier-3 memories relevant to user turn' },
      { signal: HippocampusSignalType.CONSOLIDATE, type: HippocampusDataType.CONSOLIDATE_PAYLOAD, description: 'Consolidate Cingulate metacognitive feedback into IndexedDB' },
      { signal: CingulateSignalType.CONFIGURE, type: CingulateDataType.CONFIGURE_PAYLOAD, description: 'Configure local Gemini Nano metacognitive evaluator' },
      { signal: CingulateSignalType.TRACE_APPEND, type: CingulateDataType.TRACE_APPEND_PAYLOAD, description: 'Append bounded Brain aim-trace event to Cingulate draft session' },
      { signal: CingulateSignalType.EVALUATE, type: CingulateDataType.EVALUATE_PAYLOAD, description: 'Evaluate trusted turn/tool episode in background' },
      { signal: CingulateSignalType.SET_GATE, type: CingulateDataType.SET_GATE_PAYLOAD, description: 'Control Cingulate StreamPipeline pause/resume gate on idle transitions' },
      { signal: CingulateSignalType.WRITE_ACK, type: CingulateDataType.WRITE_ACK_PAYLOAD, description: 'Acknowledge Hippocampus consolidation outcome back to Cingulate StreamPipeline' },
      { signal: CingulateSignalType.CANCEL, type: CingulateSignalType.CANCEL, description: 'Cancel active Cingulate evaluation when muted or PiP closes' },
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
      this.addToCatalog(OffscreenBrainUca, {
        source: `${this.id}:${OffscreenBrainUca.__ID__}`,
        taskAim: this.body?.taskAim ?? null,
        taskLimits: this.body?.taskLimits ?? null,
      }),
      this.addToCatalog(OffscreenHippocampusUca, {
        source: `${this.id}:${OffscreenHippocampusUca.__ID__}`,
      }),
      this.addToCatalog(OffscreenCingulateUca, {
        source: `${this.id}:${OffscreenCingulateUca.__ID__}`,
      }),
    ];
  }

  public override denervate(): void {
    super.denervate();
    for (const child of this.registry.values()) {
      child.denervate();
    }
  }

  protected override onReady(): void {
    super.onReady?.();
    this.updateDisposition({ ready: true });
  }

  private handleNoopSignal(_signal: Signal): void {
    // Lifecycle signals observed by disposition without mutating state
  }

  private handleCommunicationChanged(signal: Signal): void {
    dispatchStorageChanged(this, signal);
  }

  private handleBrowserSuitability(signal: Signal): void {
    const probe = signal.value as BrowserSuitabilityResult | undefined;
    if (probe) {
      const scoreByTier: Record<string, AssistantSuitabilityResult['score']> = {
        hybrid_nano: 'ideal',
        recommended: 'adequate',
        cloud_minimal: 'adequate',
      };
      const score = scoreByTier[probe.tier] ?? 'insufficient';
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
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({ ...cleared, suitability });
    }
  }

  private handleBrowserOnline(_signal: Signal): void {
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      pendingOnlineSync: { online: true, timestamp: Date.now() },
    });
  }

  private handleBrowserOffline(_signal: Signal): void {
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      pendingOnlineSync: { online: false, timestamp: Date.now() },
    });
  }

  private handleHearingStream(signal: Signal): void {
    const payload = signal.value as HearingStreamResult | undefined;
    const stream = payload?.stream as ReadableStream<TranscriptDelta> | undefined;
    if (stream) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const inspector = createBargeInInspectorTransform({
        isInactive: () => this.isInactive(),
        isUserSpeaking: () => Boolean(this.body?.isUserSpeaking),
        isAssistantSpeaking: () => this.body?.status === 'speaking',
        onBargeIn: () => this.interruptSpeechOnBargeIn(),
        onUserSpeechStart: () => {
          const now = Date.now();
          const innerCleared = this.buildClearedPendingSlotsPatch();
          const shouldAbortPreSpeakingTts = Boolean(
            this.body?.isVoiceSpeaking && !this.body?.activePendingConfirmation,
          );
          const speechStartPatch: Partial<OffscreenAssistantBody> = {
            isUserSpeaking: true,
            pendingUserSpeechStartPayload: { timestamp: now },
            ...(shouldAbortPreSpeakingTts
              ? { isVoiceSpeaking: false, pendingVoiceStopPayload: { timestamp: now } }
              : {}),
          };
          this.updateDisposition({
            ...innerCleared,
            ...speechStartPatch,
          });
        },
        onUserSpeechEnd: () => {
          const innerCleared = this.buildClearedPendingSlotsPatch();
          this.updateDisposition({
            ...innerCleared,
            isUserSpeaking: false,
            pendingUserSpeechEndPayload: { timestamp: Date.now() },
          });
        },
      });
      const inspectedStream = stream.pipeThrough(inspector);
      const [userStream, uiStream] = inspectedStream.tee();
      const token = `hear_${Date.now()}_${++streamTokenSequence}`;
      this.updateDisposition({
        ...cleared,
        pendingUserStream: { stream: userStream, token },
        pendingHearingUiStream: { stream: uiStream, token },
      });
    }
  }

  private handleVoiceSpeaking(_signal: Signal): void {
    const now = Date.now();
    const cleared = this.buildClearedPendingSlotsPatch();
    const speakingPatch: Partial<OffscreenAssistantBody> = {
      status: 'speaking',
      isUserSpeaking: false,
      isVoiceSpeaking: true,
      speakingTimestamp: now,
      pendingSpeechStartedPayload: { timestamp: now },
    };
    this.updateDisposition({
      ...cleared,
      ...speakingPatch,
    });
  }

  private handleVoiceSpoken(signal: Signal): void {
    const text = (signal.value as { text?: string } | undefined)?.text?.trim();
    const now = Date.now();
    const shouldEvaluateTurn = Boolean(
      text &&
        this.body?.lastUserTurnText &&
        this.body?.hasPendingUserTurnEvaluation &&
        !this.body?.hasActiveBrainTurn &&
        !this.isInactive(),
    );
    const turnCandidate: CingulateEvaluatePayload | null =
      shouldEvaluateTurn && text ? this.buildTurnCompletedCingulatePayload(text) : null;
    const evalEnvelope = turnCandidate ? this.buildCingulateEvalEnvelope(turnCandidate) : null;
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      isVoiceSpeaking: false,
      interrupted: false,
      speechText: undefined,
      spokenTimestamp: now,
      pendingSpeechFinishedPayload: { ...(text ? { text } : {}), timestamp: now },
      ...(text ? { lastAssistantSpeech: text } : {}),
      ...(shouldEvaluateTurn ? { hasPendingUserTurnEvaluation: false } : {}),
      ...(evalEnvelope ? { pendingCingulateEvaluatePayload: evalEnvelope } : {}),
    });
  }

  private handleVoiceStopped(_signal: Signal): void {
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      isVoiceSpeaking: false,
      interrupted: false,
      speechText: undefined,
      pendingSpeechStoppedPayload: { timestamp: Date.now() },
    });
  }

  private handleVoiceError(signal: Signal): void {
    const details = signal.value ? JSON.stringify(signal.value) : 'unknown';
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      isVoiceSpeaking: false,
      interrupted: false,
      lastVoiceError: details,
      configuredVoiceLanguage: undefined,
      pendingSpeechErrorPayload: { error: details, timestamp: Date.now() },
    });
  }

  private handlePrefrontalAvailable(signal: Signal): void {
    const available = signal.value as AssistantAvailableResult | undefined;
    const signature = available
      ? `${available.status}|${available.available}|${String(available.isLocalFeasible)}`
      : null;
    if (available && signature !== this.body?.lastAvailableSignature) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        lastAvailableSignature: signature,
        availableResult: { ...available },
      });
    }
  }

  private handlePrefrontalProgress(signal: Signal): void {
    const progress = signal.value as AssistantProgressResult | undefined;
    if (progress) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({ ...cleared, progressResult: { ...progress } });
    }
  }

  private handlePrefrontalReady(_signal: Signal): void {
    const cleared = this.buildClearedPendingSlotsPatch();
    const voicePatch = this.resolveVoiceSetupPatch(this.body?.listenLanguage, false);
    this.updateDisposition({
      ...cleared,
      status: 'ready',
      pendingReadyPayload: { timestamp: Date.now() },
      ...voicePatch,
    });
  }

  private handlePrefrontalStatusChanged(signal: Signal): void {
    const payload = signal.value as PrefrontalStatusChangedResult | undefined;
    const nextStatus = payload?.status;
    if (nextStatus && nextStatus !== this.body?.status) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({ ...cleared, status: nextStatus });
    }
  }

  private handlePrefrontalSpeechStream(signal: Signal): void {
    const payload = signal.value as PrefrontalSpeechStreamResult | undefined;
    const speechStream = payload?.stream as ReadableStream<string> | undefined;
    if (speechStream && !this.isInactive()) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const [voiceBranch, restBranch] = speechStream.tee();
      const [pipBranch, hearingFeedBranch] = restBranch.tee();
      const token = `voice_${Date.now()}_${++streamTokenSequence}`;
      this.updateDisposition({
        ...cleared,
        isVoiceSpeaking: true,
        pendingVoiceStream: { stream: voiceBranch, token },
        pendingPipStream: { stream: pipBranch, token },
        pendingHearingFeedStream: { stream: hearingFeedBranch, token },
      });
    }
  }

  private handlePrefrontalSpeak(signal: Signal): void {
    const payload = signal.value as PrefrontalSpeakResult | undefined;
    const text = payload?.text?.trim();
    if (text && !this.isInactive()) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const speakPatch = this.buildSpeakDispatchPatch(text);
      this.updateDisposition({
        ...cleared,
        ...speakPatch,
      });
    }
  }

  private handlePrefrontalBrainTurn(signal: Signal): void {
    const payload = signal.value as BrainTurnPayload | undefined;
    const isBlocked = Boolean(this.isInactive() || this.body?.activePendingConfirmation);
    if (payload && !isBlocked) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const turnPatch = this.buildIncomingBrainTurnPatch(payload);
      this.updateDisposition({ ...cleared, ...turnPatch });
    }
  }

  private handlePrefrontalAimUpdated(signal: Signal): void {
    const payload = signal.value as PrefrontalAimUpdatedResult | undefined;
    if (payload) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const aim = payload.aim ?? null;
      this.updateDisposition({
        ...cleared,
        taskAim: aim,
        taskLimits: aim?.limits ?? null,
      });
    }
  }

  private handlePrefrontalConfirmationDecision(signal: Signal): void {
    const payload = signal.value as
      | NonNullable<OffscreenAssistantBody['pendingBrainConfirmationResponse']>
      | undefined;
    if (payload && !this.isInactive()) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        activePendingConfirmation: null,
        pendingBrainConfirmationResponse: { ...payload },
      });
    }
  }

  private handlePrefrontalPipMode(signal: Signal): void {
    const payload = signal.value as { mode?: string; timestamp?: number } | undefined;
    if (payload?.mode === 'compact' || payload?.mode === 'expand') {
      const promptValue = {
        mode: payload.mode,
        reason: 'voice' as const,
        timestamp: payload.timestamp ?? Date.now(),
      };
      this.pulse(CommunicationSignalType.SET, {
        event: 'pip.compact-prompt',
        value: promptValue,
      });
    }
  }

  private handlePrefrontalError(signal: Signal): void {
    const err = signal.value as PrefrontalErrorResult | undefined;
    if (err) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        lastError: { operation: err.operation, message: err.message },
      });
    }
  }

  private handleBrainCompleted(signal: Signal): void {
    const completed = signal.value as BrainCompletedResult | undefined;
    if (completed) {
      const rawResult = completed.result as Record<string, unknown> | undefined;
      const isPassiveVisual =
        completed.purpose === BRAIN_VISUAL_EVENT_PURPOSE &&
        rawResult?.origin === 'user' &&
        !rawResult?.goal;
      const isPassive = isPassiveVisual;
      const incomingEval = this.resolveBrainCompletedCingulateEval(completed, isPassive);
      const fallbackSpeech = this.body?.lastAssistantSpeech;
      const shouldFallbackTurnEval = Boolean(
        !isPassive &&
          !incomingEval &&
          this.body?.hasPendingUserTurnEvaluation &&
          this.body?.lastUserTurnText &&
          fallbackSpeech &&
          !this.isInactive(),
      );
      const effectiveEval =
        incomingEval ??
        (shouldFallbackTurnEval && fallbackSpeech
          ? this.buildTurnCompletedCingulatePayload(fallbackSpeech)
          : null);
      const shouldClearTurnEval = Boolean(!isPassive && effectiveEval);
      const evalEnvelope = effectiveEval ? this.buildCingulateEvalEnvelope(effectiveEval) : null;
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        ...(isPassive ? {} : { hasActiveBrainTurn: false }),
        ...(shouldClearTurnEval ? { hasPendingUserTurnEvaluation: false } : {}),
        ...(evalEnvelope ? { pendingCingulateEvaluatePayload: evalEnvelope } : {}),
        pendingBrainCompletedPayload: { ...completed },
      });
    }
  }

  private handleBrainConfirmationRequired(signal: Signal): void {
    const payload = signal.value as
      | NonNullable<OffscreenAssistantBody['activePendingConfirmation']>
      | undefined;
    if (payload && !this.isInactive()) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const confirmationCopy = { ...payload };
      this.updateDisposition({
        ...cleared,
        activePendingConfirmation: confirmationCopy,
        pendingPrefrontalConfirmationRequired: { ...payload },
      });
    }
  }

  private handleBrainConfirmationResolved(signal: Signal): void {
    const payload = signal.value as
      | NonNullable<OffscreenAssistantBody['pendingPrefrontalConfirmationResolved']>
      | undefined;
    const activeId = this.body?.activePendingConfirmation?.confirmationId;
    const shouldClearActive = Boolean(
      payload && (!activeId || activeId === payload.confirmationId),
    );
    const matchesActive = Boolean(payload && activeId && activeId === payload.confirmationId);
    const shouldStopVoice = Boolean(
      matchesActive && (this.body?.isVoiceSpeaking || this.body?.status === 'speaking'),
    );
    const shouldForward = Boolean(payload && !this.isInactive());
    if (payload && (shouldClearActive || shouldForward)) {
      const now = Date.now();
      const cleared = this.buildClearedPendingSlotsPatch();
      const voiceStopPatch: Partial<OffscreenAssistantBody> = shouldStopVoice
        ? {
            isVoiceSpeaking: false,
            status: 'listening',
            speechText: undefined,
            spokenTimestamp: now,
            pendingVoiceStopPayload: { timestamp: now },
          }
        : {};
      const nextPatch: Partial<OffscreenAssistantBody> = {
        ...cleared,
        ...voiceStopPatch,
        ...(shouldClearActive ? { activePendingConfirmation: null } : {}),
        ...(shouldForward ? { pendingPrefrontalConfirmationResolved: { ...payload } } : {}),
      };
      this.updateDisposition(nextPatch);
    }
  }

  private handleBrainActionWaiting(signal: Signal): void {
    const waiting = signal.value as BrainActionWaitingResult | undefined;
    if (waiting && !this.isInactive()) {
      this.pulse(PrefrontalSignalType.ACTION_WAITING, { ...waiting });
    }
  }

  private handleBrainActionProgress(signal: Signal): void {
    const progress = signal.value as BrainActionProgressResult | undefined;
    if (progress && !this.isInactive()) {
      this.pulse(PrefrontalSignalType.ACTION_PROGRESS, { ...progress });
    }
  }

  private handleBrainActionPending(signal: Signal): void {
    const pending = signal.value as BrainActionPendingResult | undefined;
    if (pending && !this.isInactive()) {
      const pendingEval: CingulateEvaluatePayload = {
        event: 'brain_completed',
        aim: pending.aim,
        goalStatus: 'pending',
        rootActionHash: pending.rootActionHash ?? pending.actionHash,
        language: this.body?.listenLanguage ?? DEFAULT_LANGUAGE,
        userMessage: this.body?.lastUserTurnText,
        assistantSpeech: this.body?.lastAssistantSpeech,
        toolOk: false,
        toolSummary: pending.reason ?? 'window_unresolved',
        hostname: this.body?.lastActiveHostname,
        pageUrl: this.body?.lastActivePageUrl,
        pageTitle: this.body?.lastActivePageTitle,
        recalledMemoryIds: this.body?.activeRecalledMemoryIds,
      };
      const evalEnvelope = this.buildCingulateEvalEnvelope(pendingEval);
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        hasActiveBrainTurn: false,
        hasPendingUserTurnEvaluation: false,
        pendingBrainActionPendingPayload: { ...pending },
        pendingCingulateEvaluatePayload: evalEnvelope,
      });
    }
  }

  private handleBrainAimTrace(signal: Signal): void {
    const tracePayload = signal.value as BrainAimTraceEvent | undefined;
    const isValidTrace = Boolean(
      tracePayload &&
        typeof tracePayload.rootActionHash === 'string' &&
        tracePayload.rootActionHash.trim().length > 0 &&
        typeof tracePayload.aim === 'string' &&
        tracePayload.aim.trim().length > 0 &&
        !this.isInactive(),
    );
    if (isValidTrace && tracePayload) {
      this.pulse(CingulateSignalType.TRACE_APPEND, { ...tracePayload });
    }
  }

  private handleBrainPageKnowledge(signal: Signal): void {
    const knowledge = signal.value as BrainPageKnowledgeEvent | undefined;
    const shouldPersist = Boolean(
      knowledge?.summary && this.body?.hippocampusReady && !this.isInactive(),
    );
    if (shouldPersist && knowledge) {
      const canonicalKey = knowledge.memoryKey || knowledge.canonicalUrl;
      const rememberPayload: HippocampusRememberPayload = {
        content: knowledge.summary,
        topic: 'context',
        canonicalName: `page:${canonicalKey}`,
        tags: [knowledge.hostname, 'page_knowledge', 'visit_url'],
        importance: 0.72,
        confidence: 0.85,
        isNorm: false,
      };
      this.pulse(HippocampusSignalType.REMEMBER, rememberPayload);
    }
  }

  private handleBrainFailed(signal: Signal): void {
    const failed = signal.value as BrainFailedResult | undefined;
    if (failed) {
      const failedEval: CingulateEvaluatePayload | null = this.isInactive()
        ? null
        : {
            event: 'brain_failed',
            aim: failed.aim ?? this.body?.taskAim?.description,
            attempts: failed.attempts,
            maxAttempts: failed.maxAttempts,
            rootActionHash: failed.rootActionHash,
            language: this.body?.listenLanguage ?? DEFAULT_LANGUAGE,
            userMessage: this.body?.lastUserTurnText,
            assistantSpeech: this.body?.lastAssistantSpeech,
            toolName: failed.tool,
            toolOk: false,
            errorMessage: failed.message,
            hostname: this.body?.lastActiveHostname,
            pageUrl: this.body?.lastActivePageUrl,
            pageTitle: this.body?.lastActivePageTitle,
            recalledMemoryIds: this.body?.activeRecalledMemoryIds,
          };
      const evalEnvelope = failedEval ? this.buildCingulateEvalEnvelope(failedEval) : null;
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        hasActiveBrainTurn: false,
        hasPendingUserTurnEvaluation: false,
        pendingBrainFailedPayload: { ...failed },
        ...(evalEnvelope ? { pendingCingulateEvaluatePayload: evalEnvelope } : {}),
      });
    }
  }

  private handleBrainPageChanged(signal: Signal): void {
    const event = signal.value as NavigationPageChangedResult | undefined;
    if (event) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const hostname = this.extractHostnameSafe(event.url);
      const canonicalUrl = this.extractCanonicalUrlSafe(event.url);
      const pageTitle = typeof event.title === 'string' ? event.title.trim() : '';
      const shouldRecallPage = Boolean(
        !this.isInactive() &&
          this.body?.hippocampusReady &&
          canonicalUrl &&
          canonicalUrl !== this.body?.lastPageRecallUrl,
      );
      const recallQuery = [pageTitle, canonicalUrl, hostname].filter(Boolean).join(' ');
      const pageRecallPatch: Partial<OffscreenAssistantBody> = shouldRecallPage
        ? {
            lastPageRecallUrl: canonicalUrl,
            pendingHippocampusRecallPayload: {
              requestId: `page_recall_${Date.now()}_${++streamTokenSequence}`,
              query: recallQuery,
            },
          }
        : {};
      this.updateDisposition({
        ...cleared,
        pendingPageChangedPayload: { ...event },
        ...(hostname ? { lastActiveHostname: hostname } : {}),
        ...(canonicalUrl ? { lastActivePageUrl: canonicalUrl } : {}),
        ...(pageTitle ? { lastActivePageTitle: pageTitle } : {}),
        ...pageRecallPatch,
      });
    }
  }

  private handleBrainSessionUpdated(signal: Signal): void {
    const updated = signal.value as NavigationSessionUpdatedResult | undefined;
    const nextKey = this.buildNavSessionDedupeKey(updated?.session);
    const shouldForward = Boolean(updated && nextKey !== this.body?.lastForwardedNavSessionKey);
    if (shouldForward && updated) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const canonicalUrl = this.extractCanonicalUrlSafe(updated.session?.currentUrl);
      const hostname = canonicalUrl ? this.extractHostnameSafe(canonicalUrl) : '';
      const pageTitle =
        canonicalUrl && typeof updated.session?.currentTitle === 'string'
          ? updated.session.currentTitle.trim()
          : '';
      this.updateDisposition({
        ...cleared,
        lastForwardedNavSessionKey: nextKey,
        pendingNavSessionPayload: { ...updated },
        ...(hostname ? { lastActiveHostname: hostname } : {}),
        ...(canonicalUrl ? { lastActivePageUrl: canonicalUrl } : {}),
        ...(pageTitle ? { lastActivePageTitle: pageTitle } : {}),
      });
    }
  }

  private handleBrainCancelled(signal: Signal): void {
    const payload = signal.value as BrainCancelledEventPayload | undefined;
    const reason = typeof payload?.reason === 'string' ? payload.reason.trim() : '';
    let patch: Partial<OffscreenAssistantBody> | null = null;
    if (reason === 'superseded_by_turn') {
      patch = this.buildSupersededBrainCancelledPatch(payload?.preemptedGoal, reason);
    } else {
      patch = this.buildNonSupersededBrainCancelledPatch(payload, reason);
    }
    if (patch) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({ ...cleared, ...patch });
    }
  }

  private handleHippocampusPersonalityUpdated(signal: Signal): void {
    const payload = signal.value as HippocampusPersonalityUpdated | undefined;
    if (payload?.profile) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        pendingPersonalitySyncPayload: {
          profile: payload.profile,
          timestamp: payload.timestamp,
        },
      });
    }
  }

  private handleHippocampusReady(signal: Signal): void {
    const payload = signal.value as { embeddingsReady?: boolean } | undefined;
    const cleared = this.buildClearedPendingSlotsPatch();
    const isReady = payload?.embeddingsReady !== false;
    this.updateDisposition({ ...cleared, hippocampusReady: isReady });
  }

  private handleHippocampusRecalled(signal: Signal): void {
    const result = signal.value as HippocampusRecalledResult | undefined;
    if (result) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const patch = this.buildHippocampusRecalledPatch(result);
      this.updateDisposition({ ...cleared, ...patch });
    }
  }

  private handleHippocampusConsolidated(signal: Signal): void {
    const result = signal.value as HippocampusConsolidatedResult | undefined;
    const createdIds = result?.createdIds ?? [];
    const activeWriteId = this.body?.activeCingulateWriteRequestId ?? null;
    const matchesCingulateWrite = Boolean(
      result?.requestId && activeWriteId && result.requestId === activeWriteId,
    );
    if (result && (createdIds.length > 0 || matchesCingulateWrite)) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const nextRecalledIds =
        createdIds.length > 0 ? this.mergeActiveRecalledMemoryIds(createdIds) : undefined;
      const writeAckPatch: Partial<OffscreenAssistantBody> =
        matchesCingulateWrite && result.requestId
          ? {
              activeCingulateWriteRequestId: null,
              pendingCingulateWriteAckPayload: {
                requestId: result.requestId,
                ok: true,
                createdIds,
                updatedIds: result.updatedIds ?? [],
                timestamp: Date.now(),
              },
            }
          : {};
      this.updateDisposition({
        ...cleared,
        ...(nextRecalledIds ? { activeRecalledMemoryIds: nextRecalledIds } : {}),
        ...writeAckPatch,
      });
    }
  }

  private handleHippocampusError(signal: Signal): void {
    const err = signal.value as { requestId?: string } | undefined;
    const errRequestId = typeof err?.requestId === 'string' ? err.requestId.trim() : '';
    const staged = this.body?.stagedBrainTurnPayload as BrainTurnPayload | undefined;
    const matchesStaged = Boolean(staged && (!errRequestId || errRequestId === staged.turnId));
    const activeWriteId = this.body?.activeCingulateWriteRequestId ?? null;
    const matchesCingulateWrite = Boolean(
      errRequestId && activeWriteId && errRequestId === activeWriteId,
    );
    if (matchesStaged || matchesCingulateWrite) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const stagedPatch: Partial<OffscreenAssistantBody> =
        matchesStaged && staged
          ? { pendingBrainTurnPayload: staged, stagedBrainTurnPayload: null }
          : {};
      const writeAckPatch: Partial<OffscreenAssistantBody> = matchesCingulateWrite
        ? {
            activeCingulateWriteRequestId: null,
            pendingCingulateWriteAckPayload: {
              requestId: errRequestId,
              ok: false,
              timestamp: Date.now(),
            },
          }
        : {};
      this.updateDisposition({
        ...cleared,
        ...stagedPatch,
        ...writeAckPatch,
      });
    }
  }

  private handleCingulateReady(signal: Signal): void {
    const payload = signal.value as { llmAvailable?: boolean } | undefined;
    const isReady = Boolean(payload?.llmAvailable);
    const nextState = this.buildNextState({ cingulateReady: isReady });
    const gatePatch = this.resolveCingulateGatePatch(nextState);
    const shouldUpdate = Boolean(
      isReady !== Boolean(this.body?.cingulateReady) || gatePatch.pendingCingulateGatePayload,
    );
    if (shouldUpdate) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        cingulateReady: isReady,
        ...gatePatch,
      });
    }
  }

  private handleCingulateFeedback(signal: Signal): void {
    const feedback = signal.value as CingulateFeedbackResult | undefined;
    const patch = feedback ? this.buildCingulateFeedbackPatch(feedback) : null;
    if (patch) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({ ...cleared, ...patch });
    }
  }

  private interruptSpeechOnBargeIn(): void {
    const status = this.body?.status ?? '';
    const isInterruptible =
      status === 'speaking' || status === 'thinking' || Boolean(this.body?.isVoiceSpeaking);
    if (isInterruptible) {
      const now = Date.now();
      const hasConfirmation = Boolean(this.body?.activePendingConfirmation);
      const voiceStopFallback = this.body?.interrupted
        ? { pendingVoiceStopPayload: { timestamp: now } }
        : {};
      const brainPatch: Partial<OffscreenAssistantBody> = hasConfirmation
        ? { hasActiveBrainTurn: true }
        : {
            hasActiveBrainTurn: false,
            pendingBrainCancelPayload: {
              reason: 'barge-in',
              preservePersistence: true,
              pauseFlow: true,
              timestamp: now,
            },
            stagedBrainTurnPayload: null,
          };
      const cleared = this.buildClearedPendingSlotsPatch();
      const bargeInBasePatch: Partial<OffscreenAssistantBody> = {
        status: 'listening',
        isVoiceSpeaking: false,
        interrupted: true,
        ...voiceStopFallback,
        pendingCancelPrefrontalPayload: {
          reason: 'barge-in',
          includeBargeInDirective: !hasConfirmation,
          timestamp: now,
        },
        ...brainPatch,
      };
      this.updateDisposition({
        ...cleared,
        ...bargeInBasePatch,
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

  private buildCanonicalQueryString(searchParams: URLSearchParams): string {
    const rawEntries = searchParams.entries();
    const entryList = Array.from(rawEntries);
    const kept = entryList.filter(([key]) => {
      const lower = key.toLowerCase();
      return (
        !lower.startsWith('utm_') &&
        lower !== 'fbclid' &&
        lower !== 'gclid' &&
        lower !== 'ref'
      );
    });
    kept.sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));
    const params = new URLSearchParams(kept);
    const query = params.toString();
    return query ? `?${query}` : '';
  }

  private extractCanonicalUrlSafe(rawUrl?: string | null): string {
    let canonical = '';
    try {
      const parsed = rawUrl ? new URL(rawUrl) : null;
      const isHttp = Boolean(
        parsed && (parsed.protocol === 'http:' || parsed.protocol === 'https:'),
      );
      if (parsed && isHttp) {
        const query = this.buildCanonicalQueryString(parsed.searchParams);
        canonical = `${parsed.origin}${parsed.pathname}${query}`;
      }
    } catch {
      canonical = '';
    }
    return canonical;
  }

  private buildIncomingBrainTurnPatch(payload: BrainTurnPayload): Partial<OffscreenAssistantBody> {
    const now = Date.now();
    const actionHash = createOneShotActionHash(payload.turnId);
    const payloadWithProfile = payload as BrainTurnPayload & {
      userProfile?: Record<string, unknown>;
    };
    const effectiveRequirements = this.body?.latestUserRequirements ?? payload.requirements;
    const effectiveUserProfile = this.body?.latestUserProfile ?? payloadWithProfile.userProfile;
    const grantedPayload: BrainTurnPayload & { userProfile?: Record<string, unknown> } = {
      ...payload,
      ...(effectiveRequirements ? { requirements: effectiveRequirements } : {}),
      ...(effectiveUserProfile ? { userProfile: effectiveUserProfile } : {}),
      actionHash,
      actionHashExpiresAt: now + ACTION_HASH_TTL_MS,
    };
    const recallQuery = [
      payload.userMessage,
      payload.aim?.description,
      this.body?.lastActivePageTitle,
      this.body?.lastActivePageUrl,
      this.body?.lastActiveHostname,
    ]
      .filter(Boolean)
      .join(' ');
    const shouldStage = Boolean(this.body?.hippocampusReady);
    const dispatchPatch = shouldStage
      ? { stagedBrainTurnPayload: grantedPayload }
      : { pendingBrainTurnPayload: grantedPayload, stagedBrainTurnPayload: null };
    return {
      lastUserTurnText: payload.userMessage,
      hasPendingUserTurnEvaluation: true,
      hasActiveBrainTurn: true,
      ...(payload.aim ? { taskAim: payload.aim } : {}),
      ...(payload.limits ? { taskLimits: payload.limits } : {}),
      pendingHippocampusRecallPayload: {
        requestId: payload.turnId,
        query: recallQuery,
      },
      ...dispatchPatch,
    };
  }

  private buildNavSessionDedupeKey(session?: NavigationSessionUpdatedResult['session']): string {
    const url = session?.currentUrl ?? '';
    const title = session?.currentTitle ?? '';
    const tabId = session?.currentTabId ?? '';
    const historyLen = session?.history?.length ?? 0;
    const lastHist = historyLen > 0 ? session?.history?.[historyLen - 1]?.url ?? '' : '';
    const openTabsSig = (session?.openTabs ?? [])
      .map((tab) => `${tab.tabId}:${tab.url}`)
      .join(',');
    return `${tabId}|${url}|${title}|${historyLen}|${lastHist}|${openTabsSig}`;
  }

  private buildHippocampusRecalledPatch(
    result: HippocampusRecalledResult,
  ): Partial<OffscreenAssistantBody> {
    const tier1Ids = result.tier1.map((hit) => hit.id);
    const tier2Ids = result.tier2.map((hit) => hit.id);
    const tier3Ids = result.tier3.map((hit) => hit.id);
    const nonTier1Ids = [...tier2Ids, ...tier3Ids];
    const recalledIds = [...tier1Ids, ...nonTier1Ids];
    const staged = this.body?.stagedBrainTurnPayload as BrainTurnPayload | null | undefined;
    const matchesStaged = Boolean(
      staged && (!result.requestId || result.requestId === staged.turnId),
    );
    const tier2Block = result.tier2Formatted ? `[TIER2_LEARNINGS]\n${result.tier2Formatted}` : '';
    const tier3Block = result.tier3Formatted ? `[TIER3_CONTEXT]\n${result.tier3Formatted}` : '';
    const memoryBlocks = [tier2Block, tier3Block].filter(Boolean);
    const combinedMemories = memoryBlocks.join('\n').slice(0, 1200);
    const cleanEpisodic = result.tier3Formatted.trim();
    const cleanLearned = result.tier2Formatted.trim();
    const hasRecalledContext = Boolean(cleanEpisodic || cleanLearned);
    const isHydrateRecall = result.purpose === 'hydrate';
    let turnPatch: Partial<OffscreenAssistantBody> = {};
    if (matchesStaged && staged) {
      const memoriesPatch = combinedMemories ? { learnedMemories: combinedMemories } : {};
      turnPatch = {
        pendingBrainTurnPayload: {
          ...staged,
          ...memoriesPatch,
        },
        stagedBrainTurnPayload: null,
      };
    }
    const shouldSyncBackgroundMemory = Boolean(
      !matchesStaged && !isHydrateRecall && (result.tier2Formatted || result.tier3Formatted),
    );
    const backgroundMemorySyncPatch = shouldSyncBackgroundMemory
      ? {
          pendingBrainMemorySyncPayload: {
            tier2Formatted: result.tier2Formatted,
            tier3Formatted: result.tier3Formatted,
            timestamp: result.timestamp,
          },
        }
      : {};
    return {
      activeRecalledMemoryIds: recalledIds,
      activeNonTier1MemoryIds: nonTier1Ids,
      ...(hasRecalledContext
        ? {
            pendingEpisodicMemorySyncPayload: {
              ...(cleanEpisodic ? { episodicMemory: cleanEpisodic } : {}),
              ...(cleanLearned ? { learnedMemory: cleanLearned } : {}),
              timestamp: result.timestamp,
            },
          }
        : {}),
      ...turnPatch,
      ...backgroundMemorySyncPatch,
    };
  }

  private sanitizeUserName(raw: unknown): string | undefined {
    const trimmed = typeof raw === 'string' ? raw.trim() : '';
    const isValid = Boolean(trimmed.length > 0 && /\p{L}/u.test(trimmed));
    return isValid ? trimmed : undefined;
  }

  private hasSavedRequirementsRecord(req: unknown): req is Record<string, unknown> {
    let result = false;
    if (req && typeof req === 'object' && !Array.isArray(req)) {
      const record = req as Record<string, unknown>;
      result = Object.keys(record).some((key) => {
        const val = record[key];
        const isNonEmpty = Array.isArray(val)
          ? val.length > 0
          : val !== undefined && val !== null && val !== '';
        return key !== 'updatedAt' && isNonEmpty;
      });
    }
    return result;
  }

  private hasSavedProfileRecord(profile: unknown): profile is Record<string, unknown> {
    let result = false;
    if (profile && typeof profile === 'object' && !Array.isArray(profile)) {
      const record = profile as Record<string, unknown>;
      result = Object.keys(record).some((key) => key !== 'updatedAt' && Boolean(record[key]));
    }
    return result;
  }

  private resolveSnapshotRequirementsSyncPatch(
    hasSavedReqs: boolean,
    req: Record<string, unknown> | null | undefined,
    isClearingReqs: boolean,
  ): { requirements?: Record<string, unknown> | null } {
    let patch: { requirements?: Record<string, unknown> | null } = {};
    if (hasSavedReqs && req) {
      patch = { requirements: req };
    } else if (isClearingReqs) {
      patch = { requirements: null };
    }
    return patch;
  }

  private resolveCognitiveWarmupPatch(lang: string): Partial<OffscreenAssistantBody> {
    const patch: Partial<OffscreenAssistantBody> = this.body?.cognitiveWarmupStarted
      ? {}
      : {
          cognitiveWarmupStarted: true,
          pendingHippocampusHydratePayload: { language: lang },
          pendingCingulateConfigurePayload: { language: lang },
        };
    return patch;
  }

  private isInactive(): boolean {
    return Boolean(this.body?.isPipClosed || this.body?.isMuted);
  }

  private buildNextState(overrides: Partial<OffscreenAssistantBody>): OffscreenAssistantBody {
    return {
      ...DEFAULT_OFFSCREEN_ASSISTANT_BODY,
      ...(this.body ?? {}),
      ...overrides,
    };
  }

  private isCingulateBackgroundActive(state: OffscreenAssistantBody): boolean {
    return Boolean(state.cingulateReady && !state.isPipClosed && !state.isMuted);
  }

  private buildCingulateEvalEnvelope(
    payload: CingulateEvaluatePayload,
  ): CingulateEvaluateEnvelope {
    return {
      token: `eval_${Date.now()}_${++streamTokenSequence}`,
      payload,
    };
  }

  private buildTurnCompletedCingulatePayload(speechText: string): CingulateEvaluatePayload {
    return {
      event: 'turn_completed',
      language: this.body?.listenLanguage ?? DEFAULT_LANGUAGE,
      userMessage: this.body?.lastUserTurnText,
      assistantSpeech: speechText,
      hostname: this.body?.lastActiveHostname,
      pageUrl: this.body?.lastActivePageUrl,
      pageTitle: this.body?.lastActivePageTitle,
      recalledMemoryIds: this.body?.activeRecalledMemoryIds,
    };
  }

  private mergeActiveRecalledMemoryIds(createdIds: readonly string[]): string[] {
    const existing = this.body?.activeRecalledMemoryIds ?? [];
    const merged = Array.from(new Set([...existing, ...createdIds]));
    return merged.slice(-CINGULATE_MAX_KNOWN_MEMORY_IDS);
  }

  private resolveCingulateGatePatch(
    nextState: OffscreenAssistantBody,
  ): Partial<OffscreenAssistantBody> {
    const currentOpen = Boolean(this.body?.cingulateGateOpen);
    const nextOpen = this.isCingulateBackgroundActive(nextState);
    let patch: Partial<OffscreenAssistantBody> = {};
    if (nextOpen !== currentOpen) {
      patch = {
        cingulateGateOpen: nextOpen,
        pendingCingulateGatePayload: {
          open: nextOpen,
          timestamp: Date.now(),
        },
      };
    }
    return patch;
  }

  private buildSpeakDispatchPatch(text: string): Partial<OffscreenAssistantBody> {
    return {
      status: 'speaking',
      isVoiceSpeaking: true,
      speechText: text,
      pendingSpeakPayload: { text, timestamp: Date.now() },
    };
  }

  private buildCingulateFeedbackPatch(
    feedback: CingulateFeedbackResult,
  ): Partial<OffscreenAssistantBody> | null {
    const rawRequestId = typeof feedback.requestId === 'string' ? feedback.requestId.trim() : '';
    const requestId = rawRequestId || null;
    const canConsolidate = Boolean(!this.isInactive() && feedback.items.length > 0);
    let patch: Partial<OffscreenAssistantBody> | null = null;
    if (canConsolidate) {
      patch = {
        activeCingulateWriteRequestId: requestId,
        pendingHippocampusConsolidatePayload: {
          ...(requestId ? { requestId } : {}),
          sessionId: feedback.sessionId,
          items: feedback.items,
        },
      };
    } else if (requestId) {
      patch = {
        activeCingulateWriteRequestId: null,
        pendingCingulateWriteAckPayload: {
          requestId,
          ok: false,
          timestamp: Date.now(),
        },
      };
    }
    return patch;
  }

  private buildNoopBrainCingulatePayload(explicitAim: string): CingulateEvaluatePayload {
    return {
      event: 'brain_completed',
      aim: explicitAim,
      goalStatus: 'noop',
      language: this.body?.listenLanguage ?? DEFAULT_LANGUAGE,
      userMessage: this.body?.lastUserTurnText,
      assistantSpeech: this.body?.lastAssistantSpeech,
      toolName: 'none',
      toolOk: false,
      toolSummary: 'Planner returned none despite explicit aim',
      hostname: this.body?.lastActiveHostname,
      pageUrl: this.body?.lastActivePageUrl,
      pageTitle: this.body?.lastActivePageTitle,
      recalledMemoryIds: this.body?.activeRecalledMemoryIds,
    };
  }

  private resolvePreemptedToolSummary(reason?: string): string {
    let summary = 'Goal cancelled';
    if (reason === 'superseded_by_turn') {
      summary = 'Flow superseded by new user turn';
    } else if (reason) {
      summary = `Goal cancelled: ${reason}`;
    }
    return summary;
  }

  private buildPreemptedCingulatePayload(
    preemptedGoal?: BrainPreemptedGoalPayload,
    reason?: string,
  ): CingulateEvaluatePayload | null {
    const aim = typeof preemptedGoal?.aim === 'string' ? preemptedGoal.aim.trim() : '';
    const attempts = typeof preemptedGoal?.attempts === 'number' ? preemptedGoal.attempts : 0;
    const isValid = Boolean(aim && attempts >= 1 && !this.isInactive());
    const toolSummary = this.resolvePreemptedToolSummary(reason);
    let evalPayload: CingulateEvaluatePayload | null = null;
    if (isValid && preemptedGoal) {
      const maxAttempts =
        typeof preemptedGoal.maxAttempts === 'number' && preemptedGoal.maxAttempts >= 1
          ? preemptedGoal.maxAttempts
          : attempts;
      const rootActionHash =
        typeof preemptedGoal.rootActionHash === 'string' && preemptedGoal.rootActionHash.trim()
          ? preemptedGoal.rootActionHash.trim()
          : undefined;
      const hostname =
        typeof preemptedGoal.hostname === 'string' && preemptedGoal.hostname.trim()
          ? preemptedGoal.hostname.trim()
          : this.body?.lastActiveHostname;
      evalPayload = {
        event: 'brain_preempted',
        aim,
        goalStatus: 'preempted',
        attempts,
        maxAttempts,
        rootActionHash,
        hostname,
        pageUrl: this.body?.lastActivePageUrl,
        pageTitle: this.body?.lastActivePageTitle,
        language: this.body?.listenLanguage ?? DEFAULT_LANGUAGE,
        userMessage: this.body?.lastUserTurnText,
        assistantSpeech: this.body?.lastAssistantSpeech,
        toolOk: false,
        toolSummary,
        recalledMemoryIds: this.body?.activeRecalledMemoryIds,
      };
    }
    return evalPayload;
  }

  private buildSupersededBrainCancelledPatch(
    preemptedGoal?: BrainPreemptedGoalPayload,
    reason?: string,
  ): Partial<OffscreenAssistantBody> | null {
    const incomingEval = this.buildPreemptedCingulatePayload(preemptedGoal, reason);
    let patch: Partial<OffscreenAssistantBody> | null = null;
    if (incomingEval) {
      const evalEnvelope = this.buildCingulateEvalEnvelope(incomingEval);
      patch = {
        pendingCingulateEvaluatePayload: evalEnvelope,
      };
    }
    return patch;
  }

  private buildNonSupersededBrainCancelledPatch(
    payload: BrainCancelledEventPayload | undefined,
    reason: string,
  ): Partial<OffscreenAssistantBody> {
    const pausedGoal = typeof payload?.pausedGoal === 'string' ? payload.pausedGoal.trim() : '';
    const incomingEval = this.buildPreemptedCingulatePayload(payload?.preemptedGoal, reason);
    const evalEnvelope = incomingEval ? this.buildCingulateEvalEnvelope(incomingEval) : null;
    return {
      hasActiveBrainTurn: false,
      ...(evalEnvelope
        ? {
            hasPendingUserTurnEvaluation: false,
            pendingCingulateEvaluatePayload: evalEnvelope,
          }
        : {}),
      pendingBrainCancelledPayload: {
        ...(pausedGoal ? { pausedGoal } : {}),
        ...(reason ? { reason } : {}),
        timestamp: Date.now(),
      },
    };
  }

  private resolveBrainCompletedCingulateEval(
    completed: BrainCompletedResult,
    isPassive: boolean,
  ): CingulateEvaluatePayload | null {
    const rawResult = completed.result as Record<string, unknown> | undefined;
    const rawResultAim = typeof rawResult?.aim === 'string' ? rawResult.aim.trim() : '';
    const fallbackAim = this.body?.taskAim?.description?.trim() ?? '';
    const explicitAim = rawResultAim || fallbackAim;
    const isNoopFriction = Boolean(
      !isPassive &&
        !this.isInactive() &&
        completed.purpose === BRAIN_EVALUATE_TURN_PURPOSE &&
        completed.tool === 'none' &&
        explicitAim,
    );
    const isRegularEval = Boolean(
      !isPassive &&
        !rawResult?.skipped &&
        !this.isInactive() &&
        (completed.tool || completed.summary),
    );
    const isPassiveObs = Boolean(
      isPassive && !this.isInactive() && completed.summary?.trim(),
    );
    let evalPayload: CingulateEvaluatePayload | null = null;
    if (isNoopFriction) {
      evalPayload = this.buildNoopBrainCingulatePayload(explicitAim);
    }
    if (!evalPayload && isRegularEval) {
      evalPayload = this.buildBrainCompletedCingulatePayload(completed);
    }
    if (!evalPayload && isPassiveObs) {
      evalPayload = this.buildPassiveObservationCingulatePayload(completed);
    }
    return evalPayload;
  }

  private resolveHearingPreparePatch(): Partial<OffscreenAssistantBody> {
    const patch: Partial<OffscreenAssistantBody> = this.body?.hearingPrepared
      ? { pendingHearingPreparePayload: null }
      : {
          hearingPrepared: true,
          pendingHearingPreparePayload: { timestamp: Date.now() },
        };
    return patch;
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

  private buildBrainCompletedCingulatePayload(
    completed: BrainCompletedResult,
  ): CingulateEvaluatePayload {
    const rawResult = completed.result as Record<string, unknown> | undefined;
    const rawGoal = rawResult?.goal;
    const rawGoalStatus = rawResult?.goalStatus;
    const rawAttempts = rawResult?.attempts;
    const rawMaxAttempts = rawResult?.maxAttempts;
    const rawRootActionHash = rawResult?.rootActionHash;
    const toolOk = rawResult?.ok === false ? false : true;
    return {
      event: 'brain_completed',
      aim: typeof rawGoal === 'string' ? rawGoal : this.body?.taskAim?.description,
      goalStatus: typeof rawGoalStatus === 'string' ? rawGoalStatus : undefined,
      attempts: typeof rawAttempts === 'number' && rawAttempts >= 1 ? rawAttempts : undefined,
      maxAttempts:
        typeof rawMaxAttempts === 'number' && rawMaxAttempts >= 1 ? rawMaxAttempts : undefined,
      rootActionHash: typeof rawRootActionHash === 'string' ? rawRootActionHash : undefined,
      language: this.body?.listenLanguage ?? DEFAULT_LANGUAGE,
      userMessage: this.body?.lastUserTurnText,
      assistantSpeech: this.body?.lastAssistantSpeech,
      toolName: completed.tool,
      toolOk,
      toolSummary: completed.summary?.slice(0, 400),
      hostname: this.body?.lastActiveHostname,
      pageUrl: this.body?.lastActivePageUrl,
      pageTitle: this.body?.lastActivePageTitle,
      recalledMemoryIds: this.body?.activeRecalledMemoryIds,
    };
  }

  private buildPassiveObservationCingulatePayload(
    completed: BrainCompletedResult,
  ): CingulateEvaluatePayload {
    const rawResult = completed.result as Record<string, unknown> | undefined;
    const rawUrl = typeof rawResult?.url === 'string' ? rawResult.url : undefined;
    const canonicalUrl = this.extractCanonicalUrlSafe(rawUrl);
    const pageUrl = canonicalUrl || this.body?.lastActivePageUrl;
    const rawTitle = typeof rawResult?.title === 'string' ? rawResult.title.trim() : '';
    const pageTitle = rawTitle || this.body?.lastActivePageTitle;
    const hostname = this.extractHostnameSafe(rawUrl) || this.body?.lastActiveHostname;
    return {
      event: 'passive_observation',
      language: this.body?.listenLanguage ?? DEFAULT_LANGUAGE,
      hostname,
      pageUrl,
      pageTitle,
      toolName: completed.tool,
      toolOk: true,
      toolSummary: completed.summary?.trim().slice(0, 400),
      recalledMemoryIds: this.body?.activeNonTier1MemoryIds,
    };
  }

  private buildClearedPendingSlotsPatch(): Partial<OffscreenAssistantBody> {
    return {
      suitability: null,
      availableResult: null,
      progressResult: null,
      lastError: null,
      pendingReadyPayload: null,
      pendingVoiceSetupPayload: null,
      pendingHearingPreparePayload: null,
      pendingHearingStartPayload: null,
      pendingVoiceStopPayload: null,
      pendingSpeakPayload: null,
      pendingUserStream: null,
      pendingHearingUiStream: null,
      pendingVoiceStream: null,
      pendingPipStream: null,
      pendingHearingFeedStream: null,
      pendingConfigurePayload: null,
      pendingDownloadPayload: null,
      pendingPreparePayload: null,
      pendingThinkPayload: null,
      pendingRequirementsPayload: null,
      pendingUserSpeechStartPayload: null,
      pendingUserSpeechEndPayload: null,
      pendingSpeechStartedPayload: null,
      pendingSpeechFinishedPayload: null,
      pendingSpeechStoppedPayload: null,
      pendingSpeechErrorPayload: null,
      pendingPipOpenedPayload: null,
      pendingPipClosedPayload: null,
      pendingMutedPayload: null,
      pendingUnmutedPayload: null,
      pendingCancelPrefrontalPayload: null,
      pendingBrainTurnPayload: null,
      pendingBrainCancelPayload: null,
      pendingBrainResumePayload: null,
      pendingBrainCompletedPayload: null,
      pendingBrainFailedPayload: null,
      pendingBrainActionPendingPayload: null,
      pendingPrefrontalConfirmationRequired: null,
      pendingPrefrontalConfirmationResolved: null,
      pendingBrainConfirmationResponse: null,
      pendingPageChangedPayload: null,
      pendingNavSessionPayload: null,
      pendingBrainCancelledPayload: null,
      pendingHippocampusHydratePayload: null,
      pendingHippocampusRecallPayload: null,
      pendingHippocampusConsolidatePayload: null,
      pendingCingulateConfigurePayload: null,
      pendingCingulateEvaluatePayload: null,
      pendingCingulateGatePayload: null,
      pendingCingulateWriteAckPayload: null,
      pendingCingulateCancelPayload: null,
      pendingPersonalitySyncPayload: null,
      pendingEpisodicMemorySyncPayload: null,
      pendingBrainMemorySyncPayload: null,
      pendingBrowserSuitabilityPayload: null,
      pendingOnlineSync: null,
    };
  }

  @onStorageChanged(SignalType.CHECK_SUITABILITY)
  private handleStorageCheckSuitability(_signal: Signal): void {
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      lastAvailableSignature: null,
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
    const hasVoiceError = Boolean(this.body?.lastVoiceError);
    const cleared = this.buildClearedPendingSlotsPatch();
    const warmupPatch = this.resolveCognitiveWarmupPatch(lang);
    const voicePatch = this.resolveVoiceSetupPatch(lang, hasVoiceError);
    const hearingPreparePatch = this.resolveHearingPreparePatch();
    this.updateDisposition({
      ...cleared,
      lastAvailableSignature: null,
      listenLanguage: lang,
      pendingConfigurePayload: {
        language: lang,
        ...(value?.systemInstruction ? { systemInstruction: value.systemInstruction } : {}),
        timestamp: Date.now(),
      },
      ...warmupPatch,
      ...voicePatch,
      ...hearingPreparePatch,
    });
  }

  @onStorageChanged<AssistantDownloadPayload>(SignalType.DOWNLOAD)
  private handleStorageDownload(_signal: Signal<AssistantDownloadPayload>): void {
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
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
    const isExploring = Boolean(value?.isExploring);
    const rawTs = (value as { timestamp?: number } | undefined)?.timestamp ?? signal.timestamp ?? 0;
    const prepareSignature = `${lang}|${isExploring}|${rawTs}`;
    if (this.body?.lastPrepareSignature !== prepareSignature) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const warmupPatch = this.resolveCognitiveWarmupPatch(lang);
      const voicePatch = this.resolveVoiceSetupPatch(lang, false);
      const hearingPreparePatch = this.resolveHearingPreparePatch();
      this.updateDisposition({
        ...cleared,
        listenLanguage: lang,
        lastPrepareSignature: prepareSignature,
        pendingPreparePayload: {
          language: lang,
          ...(value?.systemInstruction ? { systemInstruction: value.systemInstruction } : {}),
          ...(isExploring ? { isExploring: true } : {}),
          timestamp: Date.now(),
        },
        ...warmupPatch,
        ...voicePatch,
        ...hearingPreparePatch,
      });
    }
  }

  @onStorageChanged<AssistantListenPayload>(SignalType.LISTEN)
  private handleStorageListen(signal: Signal<AssistantListenPayload>): void {
    if (!this.isInactive()) {
      const value = signal.value;
      const lang = value?.language ?? this.body?.listenLanguage ?? DEFAULT_LANGUAGE;
      const continuous = value?.continuous ?? this.body?.listenContinuous ?? true;
      const deviceId = value?.deviceId ?? this.body?.listenDeviceId;
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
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
    const shouldMute = typeof muted === 'boolean' && isPipOpen && muted;
    const shouldUnmute =
      typeof muted === 'boolean' && isPipOpen && !muted && Boolean(this.body?.isExploring);
    let basePatch: Partial<OffscreenAssistantBody> | null = null;
    if (shouldMute) {
      basePatch = {
        isMuted: true,
        status: 'waiting',
        isVoiceSpeaking: false,
        interrupted: false,
        isUserSpeaking: false,
        hasActiveBrainTurn: false,
        activePendingConfirmation: null,
        activeCingulateWriteRequestId: null,
        pendingVoiceStopPayload: { timestamp: now },
        pendingMutedPayload: { timestamp: now },
        pendingCingulateCancelPayload: { reason: 'muted', timestamp: now },
        stagedBrainTurnPayload: null,
        taskAim: null,
        taskLimits: null,
      };
    }
    if (shouldUnmute) {
      basePatch = {
        isMuted: false,
        status: 'listening',
        pendingHearingStartPayload: {
          lang: this.body?.listenLanguage ?? DEFAULT_LANGUAGE,
          continuous: this.body?.listenContinuous ?? true,
          ...(this.body?.listenDeviceId ? { deviceId: this.body.listenDeviceId } : {}),
          timestamp: now,
        },
        pendingUnmutedPayload: { timestamp: now },
      };
    }
    if (basePatch) {
      const nextState = this.buildNextState(basePatch);
      const gatePatch = this.resolveCingulateGatePatch(nextState);
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({ ...cleared, ...basePatch, ...gatePatch });
    }
  }

  @onStorageChanged<AssistantThinkPayload>(SignalType.THINK)
  private handleStorageThink(signal: Signal<AssistantThinkPayload>): void {
    const value = signal.value;
    const promptText = value?.prompt?.trim() ?? '';
    if (promptText) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        pendingThinkPayload: {
          prompt: promptText,
          ...(typeof value?.emitFields === 'boolean' ? { emitFields: value.emitFields } : {}),
          timestamp: Date.now(),
        },
      });
    }
  }

  @onStorageChanged<PipLifecycleStoragePayload>(ASSISTANT_STORAGE_EVENTS.PIP_OPENED)
  private handleStoragePipOpened(signal: Signal<PipLifecycleStoragePayload>): void {
    const value = signal.value;
    const lang = value?.language ?? this.body?.listenLanguage ?? DEFAULT_LANGUAGE;
    const now = value?.timestamp ?? Date.now();
    const wasExploring = Boolean(this.body?.isExploring);
    const cleared = this.buildClearedPendingSlotsPatch();
    const basePatch: Partial<OffscreenAssistantBody> = {
      isExploring: true,
      isPipClosed: false,
      isMuted: false,
      listenLanguage: lang,
      pendingBrainResumePayload: {
        reason: 'pip-opened',
        timestamp: now,
      },
      ...(!wasExploring
        ? { pendingPipOpenedPayload: { language: lang, timestamp: now } }
        : {}),
    };
    const nextState = this.buildNextState(basePatch);
    const gatePatch = this.resolveCingulateGatePatch(nextState);
    this.updateDisposition({
      ...cleared,
      ...basePatch,
      ...gatePatch,
    });
  }

  @onStorageChanged<PipLifecycleStoragePayload>(ASSISTANT_STORAGE_EVENTS.PIP_CLOSED)
  private handleStoragePipClosed(signal: Signal<PipLifecycleStoragePayload>): void {
    if (!this.body?.isPipClosed) {
      const value = signal.value;
      const lang = value?.language ?? this.body?.listenLanguage ?? DEFAULT_LANGUAGE;
      const now = value?.timestamp ?? Date.now();
      const isMuted = value?.muted ?? Boolean(this.body?.isMuted);
      const cleared = this.buildClearedPendingSlotsPatch();
      const basePatch: Partial<OffscreenAssistantBody> = {
        isExploring: false,
        isPipClosed: true,
        isMuted: false,
        isVoiceSpeaking: false,
        interrupted: false,
        isUserSpeaking: false,
        hasActiveBrainTurn: false,
        activePendingConfirmation: null,
        activeCingulateWriteRequestId: null,
        pendingVoiceStopPayload: { timestamp: now },
        pendingPipClosedPayload: {
          language: lang,
          muted: isMuted,
          timestamp: now,
        },
        pendingCingulateCancelPayload: { reason: 'pip_closed', timestamp: now },
        stagedBrainTurnPayload: null,
        taskAim: null,
        taskLimits: null,
      };
      const nextState = this.buildNextState(basePatch);
      const gatePatch = this.resolveCingulateGatePatch(nextState);
      this.updateDisposition({ ...cleared, ...basePatch, ...gatePatch });
    }
  }

  @onStorageChanged<AssistantSpeakPayload>(SignalType.SPEAK)
  private handleStorageSpeak(signal: Signal<AssistantSpeakPayload>): void {
    const text = signal.value?.text?.trim();
    if (text) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const speakPatch = this.buildSpeakDispatchPatch(text);
      this.updateDisposition({
        ...cleared,
        ...speakPatch,
      });
    }
  }

  @onStorageChanged(USER_DATA_SNAPSHOT_EVENT)
  private handleStorageUserDataSnapshot(signal: Signal): void {
    const snap = signal.value as Record<string, unknown> | undefined;
    if (snap && typeof snap === 'object') {
      const cleared = this.buildClearedPendingSlotsPatch();
      const req = snap.requirements as Record<string, unknown> | null | undefined;
      const profile = snap.profile as Record<string, unknown> | null | undefined;
      const userName = this.sanitizeUserName(profile?.name);
      const hasSavedReqs = this.hasSavedRequirementsRecord(req);
      const hasSavedProfile = this.hasSavedProfileRecord(profile);
      const isClearingReqs =
        snap.requirements === null ||
        Boolean(this.body?.latestUserRequirements && !hasSavedReqs);
      const reqSyncPatch = this.resolveSnapshotRequirementsSyncPatch(
        hasSavedReqs,
        req,
        isClearingReqs,
      );
      const timestamp = Date.now();
      this.updateDisposition({
        ...cleared,
        latestUserRequirements: hasSavedReqs && req ? req : null,
        latestUserProfile: hasSavedProfile && profile ? profile : null,
        pendingRequirementsPayload: {
          ...reqSyncPatch,
          ...(userName ? { userName } : {}),
          timestamp,
        },
      });
    }
  }

  @onDispositionEqual<boolean>('ready', true)
  private onStartupHydrateUserData(): void {
    this.pulse(CommunicationSignalType.GET, {
      events: [USER_DATA_SNAPSHOT_EVENT, SignalType.PREPARE],
    });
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

  @onDispositionPresent<{ timestamp: number }>('pendingHearingPreparePayload')
  private onHearingPrepareRequested(): void {
    this.pulse(HearingSignalType.PREPARE, {});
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

  @onDispositionPresent<Record<string, unknown>>('pendingBrainResumePayload')
  private onBrainResumeToBrain(payload: Record<string, unknown>): void {
    this.pulse(BrainSignalType.RESUME, payload);
  }

  @onDispositionPresent<Record<string, unknown>>('pendingBrainCompletedPayload')
  private onBrainCompletedToPrefrontal(payload: Record<string, unknown>): void {
    this.pulse(PrefrontalSignalType.BRAIN_COMPLETED, payload);
  }

  @onDispositionPresent<Record<string, unknown>>('pendingBrainFailedPayload')
  private onBrainFailedToPrefrontal(payload: Record<string, unknown>): void {
    this.pulse(PrefrontalSignalType.BRAIN_FAILED, payload);
  }

  @onDispositionPresent<Record<string, unknown>>('pendingBrainActionPendingPayload')
  private onBrainActionPendingToPrefrontal(payload: Record<string, unknown>): void {
    this.pulse(PrefrontalSignalType.ACTION_PENDING, payload);
  }

  @onDispositionPresent<NonNullable<OffscreenAssistantBody['pendingPrefrontalConfirmationRequired']>>(
    'pendingPrefrontalConfirmationRequired',
  )
  private onConfirmationRequiredToPrefrontal(
    payload: NonNullable<OffscreenAssistantBody['pendingPrefrontalConfirmationRequired']>,
  ): void {
    this.pulse(PrefrontalSignalType.CONFIRMATION_REQUIRED, payload);
  }

  @onDispositionPresent<NonNullable<OffscreenAssistantBody['pendingPrefrontalConfirmationResolved']>>(
    'pendingPrefrontalConfirmationResolved',
  )
  private onConfirmationResolvedToPrefrontal(
    payload: NonNullable<OffscreenAssistantBody['pendingPrefrontalConfirmationResolved']>,
  ): void {
    this.pulse(PrefrontalSignalType.CONFIRMATION_RESOLVED, payload);
  }

  @onDispositionPresent<NonNullable<OffscreenAssistantBody['pendingBrainConfirmationResponse']>>(
    'pendingBrainConfirmationResponse',
  )
  private onConfirmationResponseToBrain(
    payload: NonNullable<OffscreenAssistantBody['pendingBrainConfirmationResponse']>,
  ): void {
    this.pulse(BrainSignalType.CONFIRMATION_RESPONSE, payload);
  }

  @onDispositionPresent<Record<string, unknown>>('pendingPageChangedPayload')
  private onPageChangedToPrefrontal(payload: Record<string, unknown>): void {
    this.pulse(PrefrontalSignalType.PAGE_CHANGED, payload);
  }

  @onDispositionPresent<Record<string, unknown>>('pendingNavSessionPayload')
  private onNavSessionToPrefrontal(payload: Record<string, unknown>): void {
    this.pulse(PrefrontalSignalType.NAVIGATION_SESSION_UPDATED, payload);
  }

  @onDispositionPresent<{ pausedGoal?: string; reason?: string; timestamp: number }>(
    'pendingBrainCancelledPayload',
  )
  private onBrainCancelledToPrefrontal(payload: {
    pausedGoal?: string;
    reason?: string;
    timestamp: number;
  }): void {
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

  @onDispositionPresent<CingulateEvaluateEnvelope>('pendingCingulateEvaluatePayload')
  private onCingulateEvaluate(envelope: CingulateEvaluateEnvelope): void {
    this.pulse(CingulateSignalType.EVALUATE, envelope.payload);
  }

  @onDispositionPresent<CingulateSetGatePayload>('pendingCingulateGatePayload')
  private onCingulateSetGate(payload: CingulateSetGatePayload): void {
    this.pulse(CingulateSignalType.SET_GATE, payload);
  }

  @onDispositionPresent<CingulateWriteAckPayload>('pendingCingulateWriteAckPayload')
  private onCingulateWriteAck(payload: CingulateWriteAckPayload): void {
    this.pulse(CingulateSignalType.WRITE_ACK, payload);
  }

  @onDispositionPresent<{ reason: string; timestamp: number }>('pendingCingulateCancelPayload')
  private onCingulateCancel(payload: { reason: string; timestamp: number }): void {
    this.pulse(CingulateSignalType.CANCEL, { reason: payload.reason });
  }

  @onDispositionPresent<Record<string, unknown>>('pendingPersonalitySyncPayload')
  private onPersonalitySyncToPrefrontal(payload: Record<string, unknown>): void {
    this.pulse(PrefrontalSignalType.PERSONALITY_SYNCED, payload);
  }

  @onDispositionPresent<Record<string, unknown>>('pendingEpisodicMemorySyncPayload')
  private onEpisodicMemorySyncToPrefrontal(payload: Record<string, unknown>): void {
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

  @onDispositionPresent<{ online: boolean; timestamp: number }>('pendingOnlineSync')
  private onOnlineSyncRequested(payload: { online: boolean }): void {
    this.pulse(CommunicationSignalType.SET, {
      event: BrowserSignalType.ONLINE,
      value: { online: payload.online },
    });
  }

  @onDispositionPresent<{ operation: string; message: string }>('lastError')
  private onErrorEmit(error: { operation: string; message: string }): void {
    this.pulse(SignalType.ERROR, error);
  }
}
