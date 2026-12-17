import { create } from 'zustand';
import type {
  PerformanceMetrics,
  ScreenPipelineStatus,
  SessionSnapshot,
  TranscriptEntry,
} from '../../shared/types';
import { DEFAULT_MODEL_ID } from '../../shared/constants/models';

const INITIAL_SCREEN_STATUS: ScreenPipelineStatus = {
  feedState: 'idle',
  sourceId: null,
  sourceName: null,
  localCaptureActive: false,
  geminiTransmissionActive: false,
  isPaused: false,
  isStale: false,
  staleReason: null,
  sharingStartedAt: null,
  lastFrameCapturedAt: null,
  lastFrameTransmittedAt: null,
  lastFrameSequence: 0,
  framesSentCount: 0,
  framesFailedCount: 0,
  framesDroppedCount: 0,
};

const INITIAL_METRICS: PerformanceMetrics = {
  localPreviewFps: 0,
  geminiFrameRateActual: 0,
  geminiFrameRateConfigured: 1.0,
  geminiFrameRateMax: 1.0,
  frameCaptureLatencyMs: 0,
  frameTransmissionLatencyMs: 0,
  msSinceLastSuccessfulFrame: null,
  audioInputLatencyMs: 0,
  timeToFirstAudioResponseMs: null,
  lastReconnectDurationMs: null,
  cpuUsagePercent: 0,
  memoryRssMb: 0,
  estimatedBandwidthKbps: 0,
  estimatedSessionTokens: 0,
};

const INITIAL_SNAPSHOT: SessionSnapshot = {
  state: 'disconnected',
  conversationId: null,
  modelId: DEFAULT_MODEL_ID,
  micActive: false,
  isSpeaking: false,
  isListening: false,
  lastError: null,
  screenStatus: INITIAL_SCREEN_STATUS,
  metrics: INITIAL_METRICS,
};

interface SessionStoreState {
  snapshot: SessionSnapshot;
  transcripts: TranscriptEntry[];
  partialUserTranscript: string | null;
  partialAssistantTranscript: string | null;
  errorBanner: string | null;
  micLevel: number;
  setSnapshot: (snapshot: SessionSnapshot) => void;
  setScreenStatus: (status: ScreenPipelineStatus) => void;
  setMetrics: (metrics: PerformanceMetrics) => void;
  pushTranscript: (entry: TranscriptEntry) => void;
  clearTranscripts: () => void;
  setErrorBanner: (msg: string | null) => void;
  setMicLevel: (level: number) => void;
}

export const useSessionStore = create<SessionStoreState>((set) => ({
  snapshot: INITIAL_SNAPSHOT,
  transcripts: [],
  partialUserTranscript: null,
  partialAssistantTranscript: null,
  errorBanner: null,
  micLevel: 0,

  setSnapshot: (snapshot) => set({ snapshot }),

  setScreenStatus: (screenStatus) =>
    set((state) => ({
      snapshot: { ...state.snapshot, screenStatus },
    })),

  setMetrics: (metrics) =>
    set((state) => ({
      snapshot: { ...state.snapshot, metrics },
    })),

  pushTranscript: (entry) =>
    set((state) => {
      if (entry.isPartial) {
        if (entry.role === 'user') {
          return { partialUserTranscript: entry.transcript };
        }
        if (entry.role === 'assistant') {
          return { partialAssistantTranscript: entry.transcript };
        }
        return state;
      }

      const next: Partial<SessionStoreState> = {
        transcripts: [...state.transcripts, entry],
      };
      if (entry.role === 'user') next.partialUserTranscript = null;
      if (entry.role === 'assistant') next.partialAssistantTranscript = null;
      return next;
    }),

  clearTranscripts: () =>
    set({
      transcripts: [],
      partialUserTranscript: null,
      partialAssistantTranscript: null,
    }),

  setErrorBanner: (errorBanner) => set({ errorBanner }),
  setMicLevel: (micLevel) => set({ micLevel }),
}));
