import type {
  ApiKeyStatus,
  AppSettings,
  ConversationSummary,
  DiagnosticRecord,
  PerformanceMetrics,
  ScreenPipelineStatus,
  ScreenSourceInfo,
  SessionSnapshot,
  TranscriptEntry,
} from '../shared/types';
import type { GeminiLiveModelSpec } from '../shared/constants/models';

export type UnsubscribeFn = () => void;

export interface CompanionPreloadApi {
  screen: {
    listSources(): Promise<ScreenSourceInfo[]>;
    selectSource(sourceId: string, sourceName: string): Promise<{ ok: boolean }>;
    startSharing(sourceId: string, sourceName: string): Promise<ScreenPipelineStatus>;
    pauseSharing(): Promise<ScreenPipelineStatus>;
    resumeSharing(): Promise<ScreenPipelineStatus>;
    stopSharing(): Promise<ScreenPipelineStatus>;
    submitFrame(payload: {
      base64Jpeg: string;
      width: number;
      height: number;
      capturedAt: number;
      captureLatencyMs: number;
      mimeType?: 'image/jpeg' | 'image/png';
      urgent?: boolean;
    }): Promise<{ transmitted: boolean; reason?: string }>;
    reportPreviewStats(payload: { actualFps: number; width: number; height: number }): void;
    toggleFloatingPreview(): Promise<{ alwaysOnTop: boolean }>;
    onStatus(cb: (status: ScreenPipelineStatus) => void): UnsubscribeFn;
  };
  audio: {
    sendChunk(payload: {
      base64Pcm16: string;
      sampleRate: 16000;
      capturedAt: number;
      hasSpeechActivity?: boolean;
    }): void;
    setMicState(active: boolean): Promise<SessionSnapshot>;
    interrupt(): Promise<{ ok: boolean }>;
    onOutputChunk(cb: (chunk: { base64Pcm24k: string; mimeType: string }) => void): UnsubscribeFn;
    onClearOutput(cb: () => void): UnsubscribeFn;
  };
  session: {
    start(): Promise<SessionSnapshot>;
    stop(): Promise<SessionSnapshot>;
    getState(): Promise<SessionSnapshot>;
    sendText(text: string): Promise<{ ok: boolean }>;
    onStateChange(cb: (snapshot: SessionSnapshot) => void): UnsubscribeFn;
    onTranscript(cb: (entry: TranscriptEntry) => void): UnsubscribeFn;
    onMetrics(cb: (metrics: PerformanceMetrics) => void): UnsubscribeFn;
    onError(cb: (message: string) => void): UnsubscribeFn;
  };
  settings: {
    getAll(): Promise<AppSettings>;
    update(partial: Partial<AppSettings>): Promise<AppSettings>;
    getApiKeyStatus(): Promise<ApiKeyStatus>;
    setApiKey(apiKey: string): Promise<ApiKeyStatus>;
    clearApiKey(): Promise<ApiKeyStatus>;
    getModels(): Promise<readonly GeminiLiveModelSpec[]>;
  };
  history: {
    listConversations(): Promise<ConversationSummary[]>;
    getMessages(conversationId: string): Promise<TranscriptEntry[]>;
    deleteConversation(conversationId: string): Promise<{ ok: boolean }>;
    clearAll(): Promise<{ ok: boolean }>;
    listDiagnostics(): Promise<DiagnosticRecord[]>;
    clearDiagnostics(): Promise<{ ok: boolean }>;
  };
  app: {
    openExternal(url: string): Promise<{ ok: boolean }>;
  };
}

declare global {
  interface Window {
    companionApi: CompanionPreloadApi;
  }
}
