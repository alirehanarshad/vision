import { describe, it, expect, vi, afterEach } from 'vitest';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import type { LiveServerMessage } from '@google/genai';
import { LocalDatabaseService } from '../../main/services/database/database';
import { SecureCredentialStorage } from '../../main/security/secure-storage';
import { GeminiLiveService } from '../../main/services/gemini/gemini-live';
import { SessionManager } from '../../main/services/gemini/session-manager';
import type {
  LiveConnectionAdapter,
  LiveConnectionCallbacks,
} from '../../main/services/gemini/live-connection';
import type { ValidatedLiveConfig } from '../../main/services/gemini/model-config';

class ScenarioMockConnection implements LiveConnectionAdapter {
  callbacks: LiveConnectionCallbacks | null = null;
  open = false;
  frames: string[] = [];
  notices: string[] = [];

  async connect(
    _apiKey: string,
    _config: ValidatedLiveConfig,
    callbacks: LiveConnectionCallbacks
  ): Promise<void> {
    this.callbacks = callbacks;
    this.open = true;
    callbacks.onOpen();
  }

  sendAudioChunk(): void {}

  sendVideoFrame(base64Data: string): void {
    this.frames.push(base64Data);
  }

  sendClientText(text: string): void {
    this.notices.push(text);
  }

  close(): void {
    this.open = false;
  }

  isOpen(): boolean {
    return this.open;
  }
}

describe('End-to-End Scenarios (A–G)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('executes Scenarios A–G cleanly with live frame updates, pause notice, disconnect recovery, and full cleanup', async () => {
    vi.useFakeTimers();
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gvc-e2e-'));
    const db = new LocalDatabaseService(null);
    await db.initialize();

    const credentials = new SecureCredentialStorage(tmpDir, {
      isEncryptionAvailable: () => true,
      encryptString: (t) => Buffer.from(t, 'utf8'),
      decryptString: (b) => b.toString('utf8'),
    });
    credentials.setApiKey('AIzaSyE2ETestKey0000000000001');

    const connections: ScenarioMockConnection[] = [];
    const gemini = new GeminiLiveService({
      connectionFactory: () => {
        const c = new ScenarioMockConnection();
        connections.push(c);
        return c;
      },
    });
    const manager = new SessionManager({ db, credentials, gemini });

    try {
      // Start session & screen sharing
      await manager.startSession();
      manager.screenVision.startSharing('screen:0', 'Main Display');

      // Scenario A/B/C: Screen shows ChatGPT with an error banner
      const frame1 = Buffer.from('SCREEN_STATE_CHATGPT_ERROR').toString('base64');
      await manager.screenVision.ingestFrame({
        base64Jpeg: frame1,
        width: 1280,
        height: 720,
        capturedAt: Date.now(),
        captureLatencyMs: 4,
        mimeType: 'image/jpeg',
      });
      expect(connections[0].frames).toEqual([frame1]);

      // Scenario D: User switches screen to another website after 1s
      vi.advanceTimersByTime(1100);
      const frame2 = Buffer.from('SCREEN_STATE_GITHUB_REPO').toString('base64');
      await manager.screenVision.ingestFrame({
        base64Jpeg: frame2,
        width: 1280,
        height: 720,
        capturedAt: Date.now(),
        captureLatencyMs: 4,
        mimeType: 'image/jpeg',
      });
      expect(connections[0].frames).toEqual([frame1, frame2]);

      // Scenario E: User pauses screen sharing -> Gemini notified, frame rejected
      manager.pauseScreenSharing();
      expect(connections[0].notices.some((n) => n.includes('paused screen sharing'))).toBe(true);
      const pausedIngest = await manager.screenVision.ingestFrame({
        base64Jpeg: frame2,
        width: 1280,
        height: 720,
        capturedAt: Date.now(),
        captureLatencyMs: 4,
        mimeType: 'image/jpeg',
      });
      expect(pausedIngest.transmitted).toBe(false);

      // Scenario F: Network disconnect -> enters reconnecting and safely recovers
      connections[0].open = false;
      connections[0].callbacks?.onClose('network_drop', 1006);
      expect(manager.getSnapshot().state).toBe('reconnecting');

      await vi.advanceTimersByTimeAsync(1100);
      expect(connections.length).toBe(2);
      expect(manager.getSnapshot().state).toBe('connected');

      // Scenario G: Stop session -> everything halted and cleared
      const stopped = manager.stopSession();
      expect(stopped.state).toBe('disconnected');
      expect(stopped.screenStatus.localCaptureActive).toBe(false);
      expect(stopped.screenStatus.geminiTransmissionActive).toBe(false);
    } finally {
      manager.stopSession();
      db.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
