import { describe, it, expect, beforeEach, afterEach } from 'vitest';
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

class MockLiveConnection implements LiveConnectionAdapter {
  callbacks: LiveConnectionCallbacks | null = null;
  open = false;
  audioChunksSent: string[] = [];
  videoFramesSent: { data: string; mimeType: string }[] = [];
  clientTextsSent: { text: string; turnComplete: boolean }[] = [];

  async connect(
    _apiKey: string,
    _config: ValidatedLiveConfig,
    callbacks: LiveConnectionCallbacks
  ): Promise<void> {
    this.callbacks = callbacks;
    this.open = true;
    callbacks.onOpen();
  }

  sendAudioChunk(base64Pcm16: string): void {
    this.audioChunksSent.push(base64Pcm16);
  }

  sendVideoFrame(base64Data: string, mimeType: 'image/jpeg' | 'image/png'): void {
    this.videoFramesSent.push({ data: base64Data, mimeType });
  }

  sendClientText(text: string, turnComplete = true): void {
    this.clientTextsSent.push({ text, turnComplete });
  }

  close(): void {
    this.open = false;
  }

  isOpen(): boolean {
    return this.open;
  }

  emitServerMessage(msg: LiveServerMessage): void {
    this.callbacks?.onMessage(msg);
  }

  simulateDrop(reason = 'network_lost'): void {
    this.open = false;
    this.callbacks?.onClose(reason, 1006);
  }
}

describe('Gemini Live Multimodal Integration', () => {
  let tmpDir: string;
  let db: LocalDatabaseService;
  let credentials: SecureCredentialStorage;
  let mockConn: MockLiveConnection;
  let manager: SessionManager;

  beforeEach(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gvc-test-'));
    db = new LocalDatabaseService(null); // in-memory SQLite
    await db.initialize();

    credentials = new SecureCredentialStorage(tmpDir, {
      isEncryptionAvailable: () => true,
      encryptString: (text) => Buffer.from(text, 'utf8'),
      decryptString: (buf) => buf.toString('utf8'),
    });
    credentials.setApiKey('AIzaSyMockTestKeyForIntegration12345');

    mockConn = new MockLiveConnection();
    const gemini = new GeminiLiveService({
      connectionFactory: () => mockConn,
    });
    manager = new SessionManager({ db, credentials, gemini });
  });

  afterEach(() => {
    manager.stopSession();
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('streams simultaneous screen frames and microphone audio in one persistent Live session and plays audio responses', async () => {
    const receivedAudio: string[] = [];
    manager.on('audio-output', (chunk: { base64Pcm24k: string }) => {
      receivedAudio.push(chunk.base64Pcm24k);
    });

    const snap = await manager.startSession();
    expect(snap.state).toBe('connected');
    expect(snap.conversationId).toBeTruthy();

    // Start screen sharing and ingest a JPEG frame
    manager.screenVision.startSharing('screen:0:0', 'Desktop 1');
    const frameRes = await manager.screenVision.ingestFrame({
      base64Jpeg: Buffer.from('screen-frame-chatgpt').toString('base64'),
      width: 1280,
      height: 720,
      capturedAt: Date.now(),
      captureLatencyMs: 5,
      mimeType: 'image/jpeg',
    });
    expect(frameRes.transmitted).toBe(true);
    expect(mockConn.videoFramesSent.length).toBe(1);

    // Enable mic and stream 16kHz PCM audio
    manager.audio.input.setMicActive(true);
    manager.handleIncomingAudioChunk(
      Buffer.from([0, 1, 2, 3, 4, 5, 6, 7]).toString('base64'),
      Date.now(),
      true
    );
    expect(mockConn.audioChunksSent.length).toBe(1);

    // Simulate Gemini responding with spoken 24kHz PCM audio and transcripts
    mockConn.emitServerMessage({
      serverContent: {
        inputTranscription: { text: 'What do I have open?' },
        outputTranscription: { text: 'You have ChatGPT open in your browser.' },
        modelTurn: {
          parts: [
            {
              inlineData: {
                mimeType: 'audio/pcm;rate=24000',
                data: Buffer.from([10, 20, 30, 40]).toString('base64'),
              },
            },
          ],
        },
        turnComplete: true,
      },
    } as LiveServerMessage);

    expect(receivedAudio.length).toBe(1);
    const messages = db.getMessages(snap.conversationId!);
    expect(messages.some((m) => m.role === 'user' && m.transcript.includes('What do I have open'))).toBe(
      true
    );
    expect(
      messages.some((m) => m.role === 'assistant' && m.transcript.includes('ChatGPT'))
    ).toBe(true);
  });

  it('handles barge-in interruption and flushes audio output immediately', async () => {
    let clearCount = 0;
    manager.on('audio-clear', () => {
      clearCount += 1;
    });

    await manager.startSession();
    mockConn.emitServerMessage({
      serverContent: {
        interrupted: true,
      },
    } as LiveServerMessage);

    expect(clearCount).toBe(1);

    manager.interruptAssistant();
    expect(clearCount).toBe(2);
  });

  it('notifies Gemini when screen sharing is paused and cleanly releases everything on stop', async () => {
    await manager.startSession();
    manager.screenVision.startSharing('window:1', 'Browser');

    manager.pauseScreenSharing();
    expect(
      mockConn.clientTextsSent.some((m) => m.text.includes('paused screen sharing'))
    ).toBe(true);
    expect(manager.screenVision.getStatus().isPaused).toBe(true);

    const finalSnap = manager.stopSession();
    expect(finalSnap.state).toBe('disconnected');
    expect(finalSnap.screenStatus.localCaptureActive).toBe(false);
    expect(finalSnap.micActive).toBe(false);
  });
});
