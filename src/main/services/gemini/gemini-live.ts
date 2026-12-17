import { EventEmitter } from 'node:events';
import type { LiveServerMessage } from '@google/genai';
import type { AppSettings, SessionState } from '../../../shared/types';
import { resolveAndValidateLiveConfig, type ValidatedLiveConfig } from './model-config';
import { GoogleGenAiLiveConnection, type LiveConnectionAdapter } from './live-connection';
import { parseLiveServerMessage } from './response-handler';
import { logger } from '../diagnostics/logger';
import { formatSafeError } from '../diagnostics/error-handler';

export interface GeminiLiveServiceOptions {
  connectionFactory?: () => LiveConnectionAdapter;
}

export class GeminiLiveService extends EventEmitter {
  private readonly connectionFactory: () => LiveConnectionAdapter;
  private connection: LiveConnectionAdapter | null = null;

  private state: SessionState = 'disconnected';
  private activeConfig: ValidatedLiveConfig | null = null;
  private activeApiKey: string | null = null;
  private autoReconnect = true;
  private manualDisconnect = false;

  private reconnectAttempt = 0;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private reconnectStartedAt: number | null = null;
  private lastReconnectDurationMs: number | null = null;

  private pendingUserSpeechStartTs: number | null = null;
  private timeToFirstAudioResponseMs: number | null = null;
  private estimatedSessionTokens = 0;

  private userTranscriptBuffer = '';
  private assistantTranscriptBuffer = '';

  constructor(options: GeminiLiveServiceOptions = {}) {
    super();
    this.connectionFactory = options.connectionFactory ?? (() => new GoogleGenAiLiveConnection());
  }

  getState(): SessionState {
    return this.state;
  }

  getActiveModelId(): string | null {
    return this.activeConfig?.modelSpec.id ?? null;
  }

  getTelemetry() {
    return {
      timeToFirstAudioResponseMs: this.timeToFirstAudioResponseMs,
      lastReconnectDurationMs: this.lastReconnectDurationMs,
      estimatedSessionTokens: Math.round(this.estimatedSessionTokens),
    };
  }

  async connect(apiKey: string, settings: AppSettings): Promise<ValidatedLiveConfig> {
    this.clearReconnectTimer();
    this.manualDisconnect = false;
    this.autoReconnect = settings.autoReconnect;
    this.activeApiKey = apiKey;

    const validatedConfig = resolveAndValidateLiveConfig(settings);
    this.activeConfig = validatedConfig;
    this.estimatedSessionTokens = 0;
    this.userTranscriptBuffer = '';
    this.assistantTranscriptBuffer = '';

    this.setState('connecting');
    await this.openConnection();
    return validatedConfig;
  }

  private async openConnection(): Promise<void> {
    if (!this.activeApiKey || !this.activeConfig) {
      throw new Error('Cannot open Gemini Live connection without API key and config.');
    }

    this.connection?.close();
    const conn = this.connectionFactory();
    this.connection = conn;

    try {
      await conn.connect(this.activeApiKey, this.activeConfig, {
        onOpen: () => {
          if (this.reconnectStartedAt !== null) {
            this.lastReconnectDurationMs = Date.now() - this.reconnectStartedAt;
            this.reconnectStartedAt = null;
          }
          this.reconnectAttempt = 0;
          this.setState('connected');
          logger.info('gemini_live', `Connected to Gemini Live model: ${this.activeConfig?.modelSpec.id}`);
        },
        onMessage: (msg) => this.handleServerMessage(msg),
        onError: (err) => {
          const safeMsg = formatSafeError(err);
          logger.error('gemini_live', `Live connection error: ${safeMsg}`);
          this.emit('error', safeMsg);
        },
        onClose: (reason, code) => {
          logger.warn('gemini_live', `Live connection closed (code=${code ?? 'n/a'}): ${reason}`);
          const isFatalAuthError =
            code === 1007 || /api key not valid|invalid api key|unauthenticated|permission/i.test(reason);
          if (isFatalAuthError) {
            this.setState('error');
            this.emit('error', `Invalid Gemini API key (${reason}). Re-enter your key in Settings.`);
            return;
          }
          if (!this.manualDisconnect) {
            this.scheduleReconnect(reason);
          } else {
            this.setState('disconnected');
          }
        },
      });

      if (conn.isOpen() && this.state === 'connecting') {
        this.setState('connected');
      }
    } catch (err) {
      const safeMsg = formatSafeError(err);
      this.setState('error');
      this.emit('error', safeMsg);
      throw new Error(safeMsg);
    }
  }

  disconnect(): void {
    this.manualDisconnect = true;
    this.clearReconnectTimer();
    this.flushTranscriptBuffers();
    if (this.connection) {
      this.connection.close();
      this.connection = null;
    }
    this.activeApiKey = null;
    this.setState('disconnected');
    logger.info('gemini_live', 'Gemini Live session disconnected cleanly.');
  }

  isConnected(): boolean {
    return Boolean(this.connection?.isOpen());
  }

  sendAudioChunk(base64Pcm16: string, hasSpeechActivity = false): void {
    if (!this.connection?.isOpen()) return;
    if (hasSpeechActivity) {
      if (this.pendingUserSpeechStartTs === null) {
        this.pendingUserSpeechStartTs = Date.now();
      }
      if (this.state === 'connected' || this.state === 'paused') {
        this.setState('listening');
      }
    }
    this.connection.sendAudioChunk(base64Pcm16);
    if (this.activeConfig) {
      // ~32ms audio chunk at 16kHz PCM16
      this.estimatedSessionTokens += this.activeConfig.modelSpec.estimatedInputAudioTokensPerSec * 0.032;
    }
  }

  sendVideoFrame(base64Data: string, mimeType: 'image/jpeg' | 'image/png'): void {
    if (!this.connection?.isOpen()) {
      throw new Error('Gemini Live session is not connected.');
    }
    this.connection.sendVideoFrame(base64Data, mimeType);
    if (this.activeConfig) {
      this.estimatedSessionTokens += this.activeConfig.modelSpec.estimatedVideoFrameTokens;
    }
  }

  sendTextTurn(text: string): void {
    if (!this.connection?.isOpen()) {
      throw new Error('Gemini Live session is not connected.');
    }
    this.pendingUserSpeechStartTs = Date.now();
    this.setState('processing');
    this.connection.sendClientText(text, true);
  }

  sendSystemNotice(notice: string): void {
    if (!this.connection?.isOpen()) return;
    try {
      this.connection.sendClientText(notice, false);
    } catch (err) {
      logger.warn('gemini_live', `Failed to send system notice: ${formatSafeError(err)}`);
    }
  }

  notifyLocalInterruption(): void {
    this.emit('interrupted');
    if (this.state === 'speaking') {
      this.setState('listening');
    }
  }

  private handleServerMessage(message: LiveServerMessage): void {
    const parsed = parseLiveServerMessage(message);

    if (parsed.interrupted) {
      this.flushAssistantTranscript();
      this.emit('interrupted');
      this.setState('listening');
    }

    if (parsed.inputTranscriptDelta) {
      this.userTranscriptBuffer += parsed.inputTranscriptDelta;
      this.emit('transcript-partial', {
        role: 'user' as const,
        text: this.userTranscriptBuffer.trim(),
      });
    }

    if (parsed.audioChunks.length > 0) {
      if (this.pendingUserSpeechStartTs !== null) {
        this.timeToFirstAudioResponseMs = Date.now() - this.pendingUserSpeechStartTs;
        this.pendingUserSpeechStartTs = null;
      }
      if (this.userTranscriptBuffer.trim().length > 0) {
        this.flushUserTranscript();
      }
      this.setState('speaking');
      for (const chunk of parsed.audioChunks) {
        this.emit('audio-output', chunk);
      }
    }

    if (parsed.outputTranscriptDelta) {
      this.assistantTranscriptBuffer += parsed.outputTranscriptDelta;
      this.emit('transcript-partial', {
        role: 'assistant' as const,
        text: this.assistantTranscriptBuffer.trim(),
      });
    } else if (parsed.textParts.length > 0) {
      this.assistantTranscriptBuffer += parsed.textParts.join(' ');
      this.emit('transcript-partial', {
        role: 'assistant' as const,
        text: this.assistantTranscriptBuffer.trim(),
      });
    }

    if (parsed.turnComplete) {
      this.flushTranscriptBuffers();
      this.pendingUserSpeechStartTs = null;
      if (this.isConnected()) {
        this.setState('listening');
      }
    }
  }

  private flushUserTranscript(): void {
    const text = this.userTranscriptBuffer.trim();
    this.userTranscriptBuffer = '';
    if (text.length > 0) {
      this.emit('transcript-final', { role: 'user' as const, text });
    }
  }

  private flushAssistantTranscript(): void {
    const text = this.assistantTranscriptBuffer.trim();
    this.assistantTranscriptBuffer = '';
    if (text.length > 0) {
      this.emit('transcript-final', { role: 'assistant' as const, text });
    }
  }

  private flushTranscriptBuffers(): void {
    this.flushUserTranscript();
    this.flushAssistantTranscript();
  }

  private scheduleReconnect(reason: string): void {
    if (!this.autoReconnect || this.reconnectAttempt >= 5) {
      this.setState('error');
      this.emit('error', `Disconnected from Gemini Live API: ${reason}`);
      return;
    }

    this.reconnectAttempt += 1;
    if (this.reconnectStartedAt === null) {
      this.reconnectStartedAt = Date.now();
    }
    this.setState('reconnecting');
    const delayMs = Math.min(1000 * 2 ** (this.reconnectAttempt - 1), 10_000);
    logger.warn(
      'gemini_live',
      `Scheduling reconnect attempt #${this.reconnectAttempt} in ${delayMs}ms (${reason})`
    );

    this.clearReconnectTimer();
    this.reconnectTimer = setTimeout(() => {
      if (this.manualDisconnect) return;
      void this.openConnection().catch((err) => {
        logger.error('gemini_live', `Reconnect attempt #${this.reconnectAttempt} failed: ${formatSafeError(err)}`);
        this.scheduleReconnect(formatSafeError(err));
      });
    }, delayMs);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private setState(next: SessionState): void {
    if (this.state === next) return;
    this.state = next;
    this.emit('state', next);
  }
}
