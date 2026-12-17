import { EventEmitter } from 'node:events';
import type { ScreenPipelineStatus } from '../../../shared/types';
import { FrameBuffer } from './frame-buffer';
import { FrameProcessor, type RawFrameInput } from './frame-processor';
import { FrameScheduler } from './frame-scheduler';
import { logger } from '../diagnostics/logger';

export type FrameTransmitter = (payload: {
  base64Data: string;
  mimeType: 'image/jpeg' | 'image/png';
}) => Promise<void> | void;

export interface ScreenVisionCallbacks {
  onStatusChange?: (status: ScreenPipelineStatus) => void;
  onStaleDetected?: (reason: string) => void;
  onFeedResumed?: () => void;
}

/**
 * Pipeline B: Continuous Gemini Visual Feed.
 * Completely independent from Pipeline A (30 FPS local HTML video preview).
 * Maintains temporary in-memory ring buffer, enforces model FPS limits,
 * detects stale feeds, and immediately halts transmission on pause/stop.
 */
export class ScreenVisionService extends EventEmitter {
  private readonly buffer = new FrameBuffer(5);
  private readonly processor = new FrameProcessor();
  private readonly scheduler: FrameScheduler;

  private transmitter: FrameTransmitter | null = null;
  private isGeminiSessionReady = false;
  private staleThresholdMs: number;
  private staleWatchdog: NodeJS.Timeout | null = null;

  private localPreviewFps = 0;
  private lastCaptureLatencyMs = 0;
  private lastTransmissionLatencyMs = 0;
  private bytesSentWindow: { ts: number; bytes: number }[] = [];

  private status: ScreenPipelineStatus = {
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

  constructor(configuredFps = 1.0, maxAllowedFps = 1.0, staleThresholdMs = 5000) {
    super();
    this.scheduler = new FrameScheduler(configuredFps, maxAllowedFps);
    this.staleThresholdMs = staleThresholdMs;
  }

  setTransmitter(transmitter: FrameTransmitter | null): void {
    this.transmitter = transmitter;
  }

  setGeminiSessionReady(ready: boolean): void {
    this.isGeminiSessionReady = ready;
    this.recomputeFeedState();
    this.emitStatus();
  }

  updateConfig(params: {
    configuredFps: number;
    maxAllowedFps: number;
    staleThresholdMs: number;
  }): void {
    this.scheduler.updateLimits(params.configuredFps, params.maxAllowedFps);
    this.staleThresholdMs = Math.max(2000, params.staleThresholdMs);
  }

  startSharing(sourceId: string, sourceName: string): ScreenPipelineStatus {
    this.buffer.clear();
    this.processor.resetSequence();
    this.scheduler.reset();

    this.status = {
      feedState: this.isGeminiSessionReady ? 'streaming_to_gemini' : 'capturing_local_only',
      sourceId,
      sourceName,
      localCaptureActive: true,
      geminiTransmissionActive: false, // Becomes true only after a frame actually transmits!
      isPaused: false,
      isStale: false,
      staleReason: null,
      sharingStartedAt: Date.now(),
      lastFrameCapturedAt: null,
      lastFrameTransmittedAt: null,
      lastFrameSequence: 0,
      framesSentCount: 0,
      framesFailedCount: 0,
      framesDroppedCount: 0,
    };

    this.startWatchdog();
    this.emitStatus();
    logger.info('screen_vision', `Screen sharing started: ${sourceName}`);
    return this.getStatus();
  }

  pauseSharing(): ScreenPipelineStatus {
    if (!this.status.localCaptureActive) return this.getStatus();
    this.status.isPaused = true;
    this.status.geminiTransmissionActive = false;
    this.status.feedState = 'paused';
    this.buffer.clear();
    this.stopWatchdog();
    this.emitStatus();
    logger.info('screen_vision', 'Screen sharing paused; visual transmission halted and buffer cleared.');
    return this.getStatus();
  }

  resumeSharing(): ScreenPipelineStatus {
    if (!this.status.localCaptureActive) return this.getStatus();
    this.status.isPaused = false;
    this.status.isStale = false;
    this.status.staleReason = null;
    this.scheduler.reset();
    this.recomputeFeedState();
    this.startWatchdog();
    this.emit('resumed');
    this.emitStatus();
    logger.info('screen_vision', 'Screen sharing resumed.');
    return this.getStatus();
  }

  stopSharing(): ScreenPipelineStatus {
    this.stopWatchdog();
    this.buffer.clear();
    this.processor.resetSequence();
    this.scheduler.reset();
    this.localPreviewFps = 0;
    this.bytesSentWindow = [];

    this.status = {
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

    this.emitStatus();
    logger.info('screen_vision', 'Screen sharing stopped; capture resources and frame buffers cleared.');
    return this.getStatus();
  }

  reportLocalPreviewStats(actualFps: number): void {
    this.localPreviewFps = Number(actualFps.toFixed(1));
  }

  async ingestFrame(input: RawFrameInput): Promise<{ transmitted: boolean; reason?: string }> {
    if (!this.status.localCaptureActive) {
      return { transmitted: false, reason: 'not_sharing' };
    }

    if (this.status.isPaused) {
      this.status.framesDroppedCount += 1;
      return { transmitted: false, reason: 'paused' };
    }

    const processed = this.processor.process(input);
    this.lastCaptureLatencyMs = processed.captureLatencyMs;
    this.status.lastFrameCapturedAt = processed.metadata.capturedAt;
    this.status.lastFrameSequence = processed.metadata.sequence;

    this.buffer.push({
      metadata: processed.metadata,
      base64Data: processed.base64Data,
    });

    if (!this.isGeminiSessionReady || !this.transmitter) {
      this.status.geminiTransmissionActive = false;
      this.status.feedState = 'capturing_local_only';
      this.emitStatus();
      return { transmitted: false, reason: 'gemini_not_connected' };
    }

    const now = Date.now();
    if (!this.scheduler.canTransmitNow(now, input.urgent)) {
      processed.metadata.status = 'dropped_rate_limit';
      this.status.framesDroppedCount += 1;
      return { transmitted: false, reason: 'rate_limited' };
    }

    const txStart = Date.now();
    try {
      await this.transmitter({
        base64Data: processed.base64Data,
        mimeType: processed.metadata.mimeType,
      });

      const txEnd = Date.now();
      this.lastTransmissionLatencyMs = txEnd - txStart;
      processed.metadata.transmittedAt = txEnd;
      processed.metadata.status = 'sent';

      this.scheduler.recordTransmission(txEnd);
      this.recordBandwidthBytes(txEnd, processed.metadata.byteLength);

      const wasStale = this.status.isStale;
      this.status.lastFrameTransmittedAt = txEnd;
      this.status.framesSentCount += 1;
      this.status.geminiTransmissionActive = true;
      this.status.isStale = false;
      this.status.staleReason = null;
      this.status.feedState = 'streaming_to_gemini';

      if (wasStale) {
        this.emit('resumed');
      }
      this.emitStatus();
      return { transmitted: true };
    } catch (err) {
      processed.metadata.status = 'failed';
      processed.metadata.error = String(err);
      this.status.framesFailedCount += 1;
      this.status.geminiTransmissionActive = false;
      this.status.feedState = 'error';
      this.emitStatus();
      logger.error('screen_vision', `Frame #${processed.metadata.sequence} transmission failed: ${String(err)}`);
      return { transmitted: false, reason: 'transmission_failed' };
    }
  }

  /**
   * When the user starts a voice turn, immediately dispatch the latest buffered frame
   * if the model's documented frame-rate limit permits it.
   */
  async flushFreshFrameForVoiceTurn(): Promise<boolean> {
    if (!this.status.localCaptureActive || this.status.isPaused || !this.isGeminiSessionReady || !this.transmitter) {
      return false;
    }

    const latest = this.buffer.getLatest();
    if (!latest || !latest.base64Data) return false;

    const now = Date.now();
    if (!this.scheduler.canTransmitNow(now, true)) {
      return false;
    }

    try {
      const txStart = Date.now();
      await this.transmitter({
        base64Data: latest.base64Data,
        mimeType: latest.metadata.mimeType,
      });
      const txEnd = Date.now();
      this.lastTransmissionLatencyMs = txEnd - txStart;
      this.scheduler.recordTransmission(txEnd);
      this.recordBandwidthBytes(txEnd, latest.metadata.byteLength);
      this.status.lastFrameTransmittedAt = txEnd;
      this.status.framesSentCount += 1;
      this.status.geminiTransmissionActive = true;
      this.emitStatus();
      return true;
    } catch {
      return false;
    }
  }

  getStatus(): ScreenPipelineStatus {
    return { ...this.status };
  }

  getMetricsSnapshot() {
    const now = Date.now();
    return {
      localPreviewFps: this.localPreviewFps,
      geminiFrameRateActual: this.scheduler.getActualFps(now),
      geminiFrameRateConfigured: this.scheduler.getConfiguredFps(),
      geminiFrameRateMax: this.scheduler.getMaxAllowedFps(),
      frameCaptureLatencyMs: this.lastCaptureLatencyMs,
      frameTransmissionLatencyMs: this.lastTransmissionLatencyMs,
      msSinceLastSuccessfulFrame: this.scheduler.getMsSinceLastSent(now),
      estimatedBandwidthKbps: this.getBandwidthKbps(now),
    };
  }

  private recomputeFeedState(): void {
    if (!this.status.localCaptureActive) {
      this.status.feedState = 'idle';
      this.status.geminiTransmissionActive = false;
      return;
    }
    if (this.status.isPaused) {
      this.status.feedState = 'paused';
      this.status.geminiTransmissionActive = false;
      return;
    }
    if (!this.isGeminiSessionReady) {
      this.status.feedState = 'capturing_local_only';
      this.status.geminiTransmissionActive = false;
      return;
    }
    if (this.status.isStale) {
      this.status.feedState = 'stale';
      this.status.geminiTransmissionActive = false;
      return;
    }
    this.status.feedState = this.status.framesSentCount > 0 ? 'streaming_to_gemini' : 'capturing_local_only';
  }

  private startWatchdog(): void {
    this.stopWatchdog();
    this.staleWatchdog = setInterval(() => {
      this.checkStaleness();
    }, 1000);
  }

  private stopWatchdog(): void {
    if (this.staleWatchdog) {
      clearInterval(this.staleWatchdog);
      this.staleWatchdog = null;
    }
  }

  checkStaleness(now = Date.now()): void {
    if (!this.status.localCaptureActive || this.status.isPaused) return;
    const referenceTs =
      this.status.lastFrameTransmittedAt ??
      this.status.lastFrameCapturedAt ??
      this.status.sharingStartedAt;

    if (!referenceTs) return;

    const ageMs = now - referenceTs;
    if (ageMs > this.staleThresholdMs && !this.status.isStale) {
      const reason = `No fresh screen frames received for ${(ageMs / 1000).toFixed(1)}s.`;
      this.status.isStale = true;
      this.status.staleReason = reason;
      this.status.geminiTransmissionActive = false;
      this.status.feedState = 'stale';
      this.emit('stale', reason);
      this.emitStatus();
      logger.warn('screen_vision', reason);
    }
  }

  private recordBandwidthBytes(ts: number, bytes: number): void {
    this.bytesSentWindow.push({ ts, bytes });
    const cutoff = ts - 5000;
    while (this.bytesSentWindow.length > 0 && this.bytesSentWindow[0].ts < cutoff) {
      this.bytesSentWindow.shift();
    }
  }

  private getBandwidthKbps(now: number): number {
    const cutoff = now - 5000;
    while (this.bytesSentWindow.length > 0 && this.bytesSentWindow[0].ts < cutoff) {
      this.bytesSentWindow.shift();
    }
    const totalBytes = this.bytesSentWindow.reduce((sum, item) => sum + item.bytes, 0);
    return Number(((totalBytes * 8) / 5000).toFixed(1));
  }

  private emitStatus(): void {
    this.emit('status', this.getStatus());
  }
}
