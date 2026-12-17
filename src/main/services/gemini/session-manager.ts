import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import {
  SCREEN_PAUSED_SYSTEM_NOTICE,
  SCREEN_RESUMED_SYSTEM_NOTICE,
  SCREEN_STALE_SYSTEM_NOTICE,
} from '../../../shared/prompts/assistant-system-prompt';
import type {
  AppSettings,
  PerformanceMetrics,
  SessionSnapshot,
  SessionState,
  TranscriptEntry,
} from '../../../shared/types';
import { getModelSpecById } from '../../../shared/constants/models';
import { GeminiLiveService } from './gemini-live';
import { ScreenVisionService } from '../screen/screen-vision';
import { AudioProcessorService } from '../audio/audio-processor';
import type { LocalDatabaseService } from '../database/database';
import type { SecureCredentialStorage } from '../../security/secure-storage';
import { logger } from '../diagnostics/logger';
import { formatSafeError } from '../diagnostics/error-handler';

export class SessionManager extends EventEmitter {
  readonly gemini: GeminiLiveService;
  readonly screenVision: ScreenVisionService;
  readonly audio: AudioProcessorService;

  private readonly db: LocalDatabaseService;
  private readonly credentials: SecureCredentialStorage;

  private conversationId: string | null = null;
  private sessionMetadataId: string | null = null;
  private lastError: string | null = null;
  private metricsTimer: NodeJS.Timeout | null = null;
  private lastCpuUsage = process.cpuUsage();
  private lastCpuSampleTs = Date.now();
  private lastCpuPercent = 0;

  constructor(params: {
    db: LocalDatabaseService;
    credentials: SecureCredentialStorage;
    gemini?: GeminiLiveService;
    screenVision?: ScreenVisionService;
    audio?: AudioProcessorService;
  }) {
    super();
    this.db = params.db;
    this.credentials = params.credentials;
    this.gemini = params.gemini ?? new GeminiLiveService();
    this.screenVision = params.screenVision ?? new ScreenVisionService();
    this.audio = params.audio ?? new AudioProcessorService();

    this.wireServices();
  }

  private wireServices(): void {
    // Route ScreenVisionService frames directly into the persistent Gemini Live session
    this.screenVision.setTransmitter(async ({ base64Data, mimeType }) => {
      this.gemini.sendVideoFrame(base64Data, mimeType);
    });

    this.screenVision.on('status', (status) => {
      this.emit('screen-status', status);
      this.emitSnapshot();
    });

    this.screenVision.on('stale', (reason: string) => {
      this.gemini.sendSystemNotice(`${SCREEN_STALE_SYSTEM_NOTICE} (${reason})`);
      this.recordSystemTranscript('Screen feed became stale. Gemini has been notified.');
    });

    this.screenVision.on('resumed', () => {
      this.gemini.sendSystemNotice(SCREEN_RESUMED_SYSTEM_NOTICE);
    });

    this.gemini.on('state', (state: SessionState) => {
      const ready =
        state === 'connected' ||
        state === 'listening' ||
        state === 'processing' ||
        state === 'speaking';
      this.screenVision.setGeminiSessionReady(ready);
      if (state !== 'speaking') {
        this.audio.output.markIdle();
      }
      this.emitSnapshot();
    });

    this.gemini.on('audio-output', (chunk: { base64Pcm24k: string; mimeType: string }) => {
      this.audio.output.handleOutputChunk(chunk);
    });

    this.gemini.on('interrupted', () => {
      this.audio.output.interrupt();
    });

    this.gemini.on('transcript-partial', (payload: { role: 'user' | 'assistant'; text: string }) => {
      if (!this.conversationId) return;
      const entry: TranscriptEntry = {
        id: `partial-${payload.role}`,
        conversationId: this.conversationId,
        role: payload.role,
        transcript: payload.text,
        timestamp: Date.now(),
        isPartial: true,
      };
      this.emit('transcript', entry);
    });

    this.gemini.on('transcript-final', (payload: { role: 'user' | 'assistant'; text: string }) => {
      if (!this.conversationId) return;
      const entry: TranscriptEntry = {
        id: crypto.randomUUID(),
        conversationId: this.conversationId,
        role: payload.role,
        transcript: payload.text,
        timestamp: Date.now(),
        isPartial: false,
      };
      const settings = this.db.getSettings();
      if (settings.saveTranscriptsLocally) {
        this.db.addMessage(entry);
      }
      this.emit('transcript', entry);
    });

    this.gemini.on('error', (errorMessage: string) => {
      this.lastError = errorMessage;
      this.emit('error', errorMessage);
      this.emitSnapshot();
    });

    this.audio.output.on('chunk', (chunk) => {
      this.emit('audio-output', chunk);
    });

    this.audio.output.on('clear', () => {
      this.emit('audio-clear');
    });
  }

  async startSession(): Promise<SessionSnapshot> {
    const apiKey = this.credentials.getApiKey();
    if (!apiKey) {
      const msg = 'No Gemini API key configured. Please add your Gemini API key in Settings.';
      this.lastError = msg;
      this.emit('error', msg);
      throw new Error(msg);
    }

    const settings = this.db.getSettings();
    const spec = getModelSpecById(settings.modelId);
    this.screenVision.updateConfig({
      configuredFps: settings.geminiFrameRate,
      maxAllowedFps: spec?.maxVideoFps ?? 1.0,
      staleThresholdMs: settings.staleFrameThresholdMs,
    });

    this.lastError = null;
    const title = `Live Session — ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    const created = this.db.createConversation(title, settings.modelId);
    this.conversationId = created.conversationId;
    this.sessionMetadataId = created.sessionMetadataId;

    try {
      await this.gemini.connect(apiKey, settings);
      this.startMetricsLoop();
      this.recordSystemTranscript('Connected to Gemini Live API. Share your screen or start speaking.');
      return this.getSnapshot();
    } catch (err) {
      const safeMsg = formatSafeError(err);
      this.lastError = safeMsg;
      if (this.conversationId) {
        this.db.endConversation(this.conversationId, this.sessionMetadataId, 'error');
      }
      this.conversationId = null;
      this.sessionMetadataId = null;
      throw new Error(safeMsg);
    }
  }

  stopSession(): SessionSnapshot {
    this.stopMetricsLoop();
    this.audio.reset();
    this.screenVision.stopSharing();
    this.gemini.disconnect();

    if (this.conversationId) {
      this.db.endConversation(this.conversationId, this.sessionMetadataId, 'disconnected');
      this.conversationId = null;
      this.sessionMetadataId = null;
    }

    this.emitSnapshot();
    logger.info('session_manager', 'Assistant session stopped and all temporary buffers cleared.');
    return this.getSnapshot();
  }

  pauseScreenSharing(): void {
    this.screenVision.pauseSharing();
    this.gemini.sendSystemNotice(SCREEN_PAUSED_SYSTEM_NOTICE);
    this.recordSystemTranscript('Screen sharing paused. Visual frames are no longer sent to Gemini.');
  }

  resumeScreenSharing(): void {
    this.screenVision.resumeSharing();
    this.recordSystemTranscript('Screen sharing resumed. Live visual frames are streaming again.');
  }

  stopScreenSharing(): void {
    this.screenVision.stopSharing();
    this.gemini.sendSystemNotice(SCREEN_PAUSED_SYSTEM_NOTICE);
    this.recordSystemTranscript('Screen sharing stopped.');
  }

  handleIncomingAudioChunk(base64Pcm16: string, capturedAt: number, hasSpeechActivity: boolean): void {
    if (!this.audio.input.isMicActive()) return;
    const { isNewVoiceTurn } = this.audio.input.recordChunk(capturedAt, hasSpeechActivity);

    if (isNewVoiceTurn) {
      // Send the latest frame immediately if API rate limit allows it
      void this.screenVision.flushFreshFrameForVoiceTurn();
    }

    this.gemini.sendAudioChunk(base64Pcm16, hasSpeechActivity);
  }

  sendTextMessage(text: string): void {
    if (!this.gemini.isConnected()) {
      throw new Error('Start the assistant session before sending messages.');
    }
    void this.screenVision.flushFreshFrameForVoiceTurn();
    this.gemini.sendTextTurn(text);

    if (this.conversationId) {
      const entry: TranscriptEntry = {
        id: crypto.randomUUID(),
        conversationId: this.conversationId,
        role: 'user',
        transcript: text,
        timestamp: Date.now(),
      };
      if (this.db.getSettings().saveTranscriptsLocally) {
        this.db.addMessage(entry);
      }
      this.emit('transcript', entry);
    }
  }

  interruptAssistant(): void {
    this.gemini.notifyLocalInterruption();
  }

  applyUpdatedSettings(settings: AppSettings): void {
    const spec = getModelSpecById(settings.modelId);
    this.screenVision.updateConfig({
      configuredFps: settings.geminiFrameRate,
      maxAllowedFps: spec?.maxVideoFps ?? 1.0,
      staleThresholdMs: settings.staleFrameThresholdMs,
    });
    this.emitSnapshot();
  }

  getSnapshot(): SessionSnapshot {
    const settings = this.db.getSettings();
    const state = this.gemini.getState();
    return {
      state,
      conversationId: this.conversationId,
      modelId: this.gemini.getActiveModelId() ?? settings.modelId,
      micActive: this.audio.input.isMicActive(),
      isSpeaking: state === 'speaking' || this.audio.output.isSpeaking(),
      isListening: state === 'listening' || (this.audio.input.isMicActive() && this.gemini.isConnected()),
      lastError: this.lastError,
      screenStatus: this.screenVision.getStatus(),
      metrics: this.getMetricsSnapshot(),
    };
  }

  getMetricsSnapshot(): PerformanceMetrics {
    const screenMetrics = this.screenVision.getMetricsSnapshot();
    const geminiTelemetry = this.gemini.getTelemetry();
    const memMb = Number((process.memoryUsage().rss / (1024 * 1024)).toFixed(1));

    return {
      ...screenMetrics,
      audioInputLatencyMs: this.audio.input.getLastInputLatencyMs(),
      timeToFirstAudioResponseMs: geminiTelemetry.timeToFirstAudioResponseMs,
      lastReconnectDurationMs: geminiTelemetry.lastReconnectDurationMs,
      cpuUsagePercent: this.lastCpuPercent,
      memoryRssMb: memMb,
      estimatedSessionTokens: geminiTelemetry.estimatedSessionTokens,
    };
  }

  private recordSystemTranscript(text: string): void {
    if (!this.conversationId) return;
    const entry: TranscriptEntry = {
      id: crypto.randomUUID(),
      conversationId: this.conversationId,
      role: 'system',
      transcript: text,
      timestamp: Date.now(),
    };
    this.emit('transcript', entry);
  }

  private startMetricsLoop(): void {
    this.stopMetricsLoop();
    this.lastCpuUsage = process.cpuUsage();
    this.lastCpuSampleTs = Date.now();
    this.metricsTimer = setInterval(() => {
      const now = Date.now();
      const elapsedMs = Math.max(1, now - this.lastCpuSampleTs);
      const diff = process.cpuUsage(this.lastCpuUsage);
      const totalCpuMs = (diff.user + diff.system) / 1000;
      this.lastCpuPercent = Number(Math.min(100, (totalCpuMs / elapsedMs) * 100).toFixed(1));
      this.lastCpuUsage = process.cpuUsage();
      this.lastCpuSampleTs = now;
      this.emit('metrics', this.getMetricsSnapshot());
    }, 1000);
  }

  private stopMetricsLoop(): void {
    if (this.metricsTimer) {
      clearInterval(this.metricsTimer);
      this.metricsTimer = null;
    }
  }

  private emitSnapshot(): void {
    this.emit('snapshot', this.getSnapshot());
  }
}
