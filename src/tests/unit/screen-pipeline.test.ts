import { describe, it, expect, vi, afterEach } from 'vitest';
import { FrameBuffer } from '../../main/services/screen/frame-buffer';
import { FrameScheduler } from '../../main/services/screen/frame-scheduler';
import { ScreenVisionService } from '../../main/services/screen/screen-vision';

const SAMPLE_JPEG_BASE64 = Buffer.from('fake-jpeg-binary-payload-for-testing').toString('base64');

describe('Screen Pipeline — Unit Tests', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('FrameBuffer keeps only the most recent N frames and clears memory completely', () => {
    const buffer = new FrameBuffer(2);
    for (let i = 1; i <= 4; i++) {
      buffer.push({
        base64Data: `frame-${i}`,
        metadata: {
          sequence: i,
          capturedAt: i * 1000,
          transmittedAt: null,
          width: 1280,
          height: 720,
          byteLength: 100,
          mimeType: 'image/jpeg',
          status: 'buffered',
        },
      });
    }

    expect(buffer.size()).toBe(2);
    expect(buffer.getLatest()?.metadata.sequence).toBe(4);

    buffer.clear();
    expect(buffer.size()).toBe(0);
    expect(buffer.getLatest()).toBeNull();
  });

  it('FrameScheduler strictly enforces the selected Gemini model documented 1 FPS limit', () => {
    const scheduler = new FrameScheduler(5.0, 1.0); // Attempt to request 5 FPS
    expect(scheduler.getConfiguredFps()).toBe(1.0);
    expect(scheduler.getMaxAllowedFps()).toBe(1.0);
    expect(scheduler.getMinIntervalMs()).toBe(1000);

    const t0 = 10_000;
    expect(scheduler.canTransmitNow(t0)).toBe(true); // Immediate first frame allowed
    scheduler.recordTransmission(t0);

    expect(scheduler.canTransmitNow(t0 + 500)).toBe(false);
    expect(scheduler.canTransmitNow(t0 + 500, true)).toBe(false); // Even urgent respects 1 FPS ceiling
    expect(scheduler.canTransmitNow(t0 + 1000)).toBe(true);
  });

  it('ScreenVisionService never reports geminiTransmissionActive until frames actually transmit, halts on pause, and detects stale feeds', async () => {
    vi.useFakeTimers();
    const service = new ScreenVisionService(1.0, 1.0, 3000);
    const transmitted: string[] = [];

    service.setTransmitter(async ({ base64Data }) => {
      transmitted.push(base64Data);
    });

    const initialStatus = service.startSharing('screen:0:0', 'Primary Monitor');
    expect(initialStatus.localCaptureActive).toBe(true);
    expect(initialStatus.geminiTransmissionActive).toBe(false); // No false green status!

    // Gemini not ready yet -> local only
    const resNotReady = await service.ingestFrame({
      base64Jpeg: SAMPLE_JPEG_BASE64,
      width: 1280,
      height: 720,
      capturedAt: Date.now(),
      captureLatencyMs: 8,
      mimeType: 'image/jpeg',
    });
    expect(resNotReady.transmitted).toBe(false);
    expect(service.getStatus().feedState).toBe('capturing_local_only');

    // Connect Gemini -> frame transmits
    service.setGeminiSessionReady(true);
    const resReady = await service.ingestFrame({
      base64Jpeg: SAMPLE_JPEG_BASE64,
      width: 1280,
      height: 720,
      capturedAt: Date.now(),
      captureLatencyMs: 6,
      mimeType: 'image/jpeg',
    });
    expect(resReady.transmitted).toBe(true);
    expect(transmitted.length).toBe(1);
    expect(service.getStatus().geminiTransmissionActive).toBe(true);
    expect(service.getStatus().feedState).toBe('streaming_to_gemini');

    // Advance past stale threshold without new frames -> stale detected
    const staleEvents: string[] = [];
    service.on('stale', (reason: string) => staleEvents.push(reason));
    vi.advanceTimersByTime(4500);
    expect(staleEvents.length).toBe(1);
    expect(service.getStatus().isStale).toBe(true);
    expect(service.getStatus().geminiTransmissionActive).toBe(false);

    // Pause sharing -> blocks subsequent frames
    service.pauseSharing();
    expect(service.getStatus().isPaused).toBe(true);
    const resPaused = await service.ingestFrame({
      base64Jpeg: SAMPLE_JPEG_BASE64,
      width: 1280,
      height: 720,
      capturedAt: Date.now(),
      captureLatencyMs: 5,
      mimeType: 'image/jpeg',
    });
    expect(resPaused.transmitted).toBe(false);
    expect(resPaused.reason).toBe('paused');

    // Stop sharing -> releases state and counters
    const stopped = service.stopSharing();
    expect(stopped.localCaptureActive).toBe(false);
    expect(stopped.feedState).toBe('idle');
    expect(stopped.framesSentCount).toBe(0);
  });
});
