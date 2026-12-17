import { GoogleGenAI, Modality, type LiveServerMessage, type Session } from '@google/genai';
import type { ValidatedLiveConfig } from './model-config';

export interface LiveConnectionCallbacks {
  onOpen: () => void;
  onMessage: (message: LiveServerMessage) => void;
  onError: (error: Error) => void;
  onClose: (reason: string, code?: number) => void;
}

export interface LiveConnectionAdapter {
  connect(apiKey: string, config: ValidatedLiveConfig, callbacks: LiveConnectionCallbacks): Promise<void>;
  sendAudioChunk(base64Pcm16: string): void;
  sendVideoFrame(base64Data: string, mimeType: 'image/jpeg' | 'image/png'): void;
  sendClientText(text: string, turnComplete?: boolean): void;
  close(): void;
  isOpen(): boolean;
}

/**
 * Real @google/genai Live API WebSocket transport targeting v1beta BidiGenerateContent.
 */
export class GoogleGenAiLiveConnection implements LiveConnectionAdapter {
  private session: Session | null = null;
  private open = false;

  async connect(
    apiKey: string,
    config: ValidatedLiveConfig,
    callbacks: LiveConnectionCallbacks
  ): Promise<void> {
    const cleanKey = apiKey.replace(/\s+/g, '').trim();
    const ai = new GoogleGenAI({
      apiKey: cleanKey,
      httpOptions: {
        apiVersion: config.modelSpec.apiVersion,
        headers: {
          'x-goog-api-key': cleanKey,
        },
      },
    });

    this.session = await ai.live.connect({
      model: config.modelSpec.id,
      config: {
        responseModalities: [Modality.AUDIO],
        systemInstruction: {
          parts: [{ text: config.systemInstruction }],
        },
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName: config.voiceName,
            },
          },
        },
        inputAudioTranscription: {},
        outputAudioTranscription: {},
      },
      callbacks: {
        onopen: () => {
          this.open = true;
          callbacks.onOpen();
        },
        onmessage: (message: LiveServerMessage) => {
          callbacks.onMessage(message);
        },
        onerror: (event: { message?: string }) => {
          const message = event?.message || 'Gemini Live WebSocket error';
          callbacks.onError(new Error(message));
        },
        onclose: (event: { reason?: string; code?: number }) => {
          this.open = false;
          callbacks.onClose(event?.reason || 'Connection closed', event?.code);
        },
      },
    });
    this.open = true;
  }

  sendAudioChunk(base64Pcm16: string): void {
    if (!this.session || !this.open) {
      throw new Error('Gemini Live session is not connected.');
    }
    this.session.sendRealtimeInput({
      audio: {
        data: base64Pcm16,
        mimeType: 'audio/pcm;rate=16000',
      },
    });
  }

  sendVideoFrame(base64Data: string, mimeType: 'image/jpeg' | 'image/png'): void {
    if (!this.session || !this.open) {
      throw new Error('Gemini Live session is not connected.');
    }
    this.session.sendRealtimeInput({
      video: {
        data: base64Data,
        mimeType,
      },
    });
  }

  sendClientText(text: string, turnComplete = true): void {
    if (!this.session || !this.open) {
      throw new Error('Gemini Live session is not connected.');
    }
    this.session.sendClientContent({
      turns: [
        {
          role: 'user',
          parts: [{ text }],
        },
      ],
      turnComplete,
    });
  }

  close(): void {
    this.open = false;
    if (this.session) {
      try {
        this.session.close();
      } catch {
        // Ignore close errors on already-terminated socket
      }
      this.session = null;
    }
  }

  isOpen(): boolean {
    return this.open && this.session !== null;
  }
}
