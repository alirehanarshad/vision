import type { GeminiVoiceName } from '../constants/models';

export type SessionState =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'listening'
  | 'processing'
  | 'speaking'
  | 'paused'
  | 'reconnecting'
  | 'error';

export type ScreenFeedState =
  | 'idle'
  | 'capturing_local_only'
  | 'streaming_to_gemini'
  | 'paused'
  | 'stale'
  | 'error';

export type PreviewQualityMode = 'auto' | 'high' | 'balanced' | 'low_bandwidth';

export type PreviewResolutionPreset = '1080p' | '720p' | '540p';

export interface ScreenSourceInfo {
  id: string;
  name: string;
  type: 'screen' | 'window';
  thumbnailDataUrl: string;
  appIconDataUrl: string | null;
  displayId: string;
}

export interface FrameMetadata {
  sequence: number;
  capturedAt: number;
  transmittedAt: number | null;
  width: number;
  height: number;
  byteLength: number;
  mimeType: 'image/jpeg' | 'image/png';
  status: 'buffered' | 'sent' | 'failed' | 'dropped_rate_limit' | 'dropped_paused';
  error?: string;
}

export interface ScreenPipelineStatus {
  feedState: ScreenFeedState;
  sourceId: string | null;
  sourceName: string | null;
  localCaptureActive: boolean;
  geminiTransmissionActive: boolean;
  isPaused: boolean;
  isStale: boolean;
  staleReason: string | null;
  sharingStartedAt: number | null;
  lastFrameCapturedAt: number | null;
  lastFrameTransmittedAt: number | null;
  lastFrameSequence: number;
  framesSentCount: number;
  framesFailedCount: number;
  framesDroppedCount: number;
}

export interface PerformanceMetrics {
  localPreviewFps: number;
  geminiFrameRateActual: number;
  geminiFrameRateConfigured: number;
  geminiFrameRateMax: number;
  frameCaptureLatencyMs: number;
  frameTransmissionLatencyMs: number;
  msSinceLastSuccessfulFrame: number | null;
  audioInputLatencyMs: number;
  timeToFirstAudioResponseMs: number | null;
  lastReconnectDurationMs: number | null;
  cpuUsagePercent: number;
  memoryRssMb: number;
  estimatedBandwidthKbps: number;
  estimatedSessionTokens: number;
}

export interface TranscriptEntry {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant' | 'system';
  transcript: string;
  timestamp: number;
  isPartial?: boolean;
}

export interface ConversationSummary {
  id: string;
  title: string;
  startedAt: number;
  endedAt: number | null;
  createdAt: number;
  messageCount: number;
  modelName: string | null;
}

export interface DiagnosticRecord {
  id: string;
  eventType: string;
  severity: 'info' | 'warn' | 'error';
  redactedDetails: string;
  timestamp: number;
}

export interface AppSettings {
  modelId: string;
  voiceName: GeminiVoiceName;
  geminiFrameRate: number;
  previewTargetFps: number;
  previewQualityMode: PreviewQualityMode;
  previewResolution: PreviewResolutionPreset;
  jpegQuality: number;
  outputVolume: number;
  autoReconnect: boolean;
  staleFrameThresholdMs: number;
  saveTranscriptsLocally: boolean;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  modelId: 'gemini-2.5-flash-native-audio-preview-12-2025',
  voiceName: 'Puck',
  geminiFrameRate: 1.0,
  previewTargetFps: 30,
  previewQualityMode: 'auto',
  previewResolution: '720p',
  jpegQuality: 0.78,
  outputVolume: 0.9,
  autoReconnect: true,
  staleFrameThresholdMs: 5000,
  saveTranscriptsLocally: true,
};

export interface ApiKeyStatus {
  isConfigured: boolean;
  source: 'secure_storage' | 'env_dev' | 'none';
  encryptionAvailable: boolean;
  maskedPreview: string | null;
}

export interface SessionSnapshot {
  state: SessionState;
  conversationId: string | null;
  modelId: string;
  micActive: boolean;
  isSpeaking: boolean;
  isListening: boolean;
  lastError: string | null;
  screenStatus: ScreenPipelineStatus;
  metrics: PerformanceMetrics;
}
