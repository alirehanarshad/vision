import { useCallback, useEffect, useRef } from 'react';
import { useAppStore } from '../store/app-store';
import { useSessionStore } from '../store/session-store';

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToInt16Array(base64: string): Int16Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2));
}

const PCM_CAPTURE_WORKLET_SOURCE = `
class PcmCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.targetSampleRate = 16000;
    this.chunkSize = 512;
    this.buffer = new Int16Array(this.chunkSize);
    this.bufferIndex = 0;
    this.resampleCarry = 0;
  }
  process(inputs) {
    const input = inputs[0];
    if (!input || !input[0] || input[0].length === 0) return true;
    const channel = input[0];
    const ratio = sampleRate / this.targetSampleRate;
    let sumSq = 0;
    for (let i = 0; i < channel.length; i++) sumSq += channel[i] * channel[i];
    const rms = Math.sqrt(sumSq / channel.length);
    const hasSpeechActivity = rms > 0.018;
    let pos = this.resampleCarry;
    while (pos < channel.length) {
      const idx = Math.floor(pos);
      const sample = Math.max(-1, Math.min(1, channel[idx]));
      this.buffer[this.bufferIndex++] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
      if (this.bufferIndex >= this.chunkSize) {
        const copy = new Int16Array(this.buffer);
        this.port.postMessage({ pcm16: copy.buffer, hasSpeechActivity, rms, capturedAt: Date.now() }, [copy.buffer]);
        this.bufferIndex = 0;
      }
      pos += ratio;
    }
    this.resampleCarry = pos - channel.length;
    return true;
  }
}
registerProcessor('pcm-capture-processor', PcmCaptureProcessor);
`;

async function registerPcmWorklet(ctx: AudioContext): Promise<void> {
  const blob = new Blob([PCM_CAPTURE_WORKLET_SOURCE], { type: 'application/javascript' });
  const blobUrl = URL.createObjectURL(blob);
  try {
    await ctx.audioWorklet.addModule(blobUrl);
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}

/**
 * Manages:
 * 1. Continuous 16kHz PCM16 microphone capture via Web Audio AudioWorklet.
 * 2. Low-latency 24kHz PCM16 scheduled audio playback for Gemini native voice responses.
 * 3. Instant barge-in / Stop Speaking audio flush.
 */
export function useAudio() {
  const outputVolume = useAppStore((s) => s.settings.outputVolume);
  const setMicLevel = useSessionStore((s) => s.setMicLevel);
  const setErrorBanner = useSessionStore((s) => s.setErrorBanner);

  // Input capture refs
  const captureCtxRef = useRef<AudioContext | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const workletNodeRef = useRef<AudioWorkletNode | null>(null);

  // Output playback refs
  const playbackCtxRef = useRef<AudioContext | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const nextPlayTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());

  const ensurePlaybackContext = useCallback(() => {
    if (!playbackCtxRef.current || playbackCtxRef.current.state === 'closed') {
      const ctx = new AudioContext({ sampleRate: 24000 });
      const gain = ctx.createGain();
      gain.gain.value = outputVolume;
      gain.connect(ctx.destination);
      playbackCtxRef.current = ctx;
      gainNodeRef.current = gain;
      nextPlayTimeRef.current = ctx.currentTime;
    }
    if (playbackCtxRef.current.state === 'suspended') {
      void playbackCtxRef.current.resume();
    }
    return { ctx: playbackCtxRef.current, gain: gainNodeRef.current! };
  }, [outputVolume]);

  useEffect(() => {
    if (gainNodeRef.current) {
      gainNodeRef.current.gain.value = outputVolume;
    }
  }, [outputVolume]);

  const clearPlaybackQueue = useCallback(() => {
    for (const source of activeSourcesRef.current) {
      try {
        source.stop();
        source.disconnect();
      } catch {
        // Ignore already-stopped nodes
      }
    }
    activeSourcesRef.current.clear();
    if (playbackCtxRef.current) {
      nextPlayTimeRef.current = playbackCtxRef.current.currentTime;
    }
  }, []);

  const enqueueOutputPcm24k = useCallback(
    (base64Pcm24k: string) => {
      const { ctx, gain } = ensurePlaybackContext();
      const pcm16 = base64ToInt16Array(base64Pcm24k);
      if (pcm16.length === 0) return;

      const audioBuffer = ctx.createBuffer(1, pcm16.length, 24000);
      const channelData = audioBuffer.getChannelData(0);
      for (let i = 0; i < pcm16.length; i++) {
        channelData[i] = pcm16[i] / 32768;
      }

      const source = ctx.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(gain);

      const now = ctx.currentTime;
      const startAt = Math.max(now + 0.01, nextPlayTimeRef.current);
      source.start(startAt);
      nextPlayTimeRef.current = startAt + audioBuffer.duration;

      activeSourcesRef.current.add(source);
      source.onended = () => {
        activeSourcesRef.current.delete(source);
      };
    },
    [ensurePlaybackContext]
  );

  // Subscribe to Gemini audio output & interruption events from main process
  useEffect(() => {
    if (!window.companionApi) return;
    const unsubChunk = window.companionApi.audio.onOutputChunk((chunk) => {
      enqueueOutputPcm24k(chunk.base64Pcm24k);
    });
    const unsubClear = window.companionApi.audio.onClearOutput(() => {
      clearPlaybackQueue();
    });

    return () => {
      unsubChunk();
      unsubClear();
    };
  }, [clearPlaybackQueue, enqueueOutputPcm24k]);

  const stopMicrophone = useCallback(async () => {
    if (workletNodeRef.current) {
      workletNodeRef.current.disconnect();
      workletNodeRef.current = null;
    }
    if (micStreamRef.current) {
      for (const track of micStreamRef.current.getTracks()) {
        track.stop();
      }
      micStreamRef.current = null;
    }
    if (captureCtxRef.current) {
      await captureCtxRef.current.close().catch(() => {});
      captureCtxRef.current = null;
    }
    setMicLevel(0);
    if (window.companionApi?.audio) {
      await window.companionApi.audio.setMicState(false);
    }
  }, [setMicLevel]);

  const startMicrophone = useCallback(async () => {
    try {
      await stopMicrophone();

      // Explicit microphone-only capture; never requests camera video
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
        video: false,
      });

      const ctx = new AudioContext();
      await registerPcmWorklet(ctx);

      const source = ctx.createMediaStreamSource(stream);
      const workletNode = new AudioWorkletNode(ctx, 'pcm-capture-processor');

      workletNode.port.onmessage = (event: MessageEvent<{
        pcm16: ArrayBuffer;
        hasSpeechActivity: boolean;
        rms: number;
        capturedAt: number;
      }>) => {
        const { pcm16, hasSpeechActivity, rms, capturedAt } = event.data;
        setMicLevel(Math.min(1, rms * 5));

        window.companionApi.audio.sendChunk({
          base64Pcm16: arrayBufferToBase64(pcm16),
          sampleRate: 16000,
          capturedAt,
          hasSpeechActivity,
        });
      };

      source.connect(workletNode);
      // Connect to a silent sink so AudioWorklet keeps running without local mic echo
      const silentGain = ctx.createGain();
      silentGain.gain.value = 0;
      workletNode.connect(silentGain);
      silentGain.connect(ctx.destination);

      captureCtxRef.current = ctx;
      micStreamRef.current = stream;
      workletNodeRef.current = workletNode;

      await window.companionApi.audio.setMicState(true);
    } catch (err) {
      setErrorBanner(`Microphone access error: ${String(err)}`);
      await stopMicrophone();
    }
  }, [setErrorBanner, setMicLevel, stopMicrophone]);

  const interruptSpeaking = useCallback(async () => {
    clearPlaybackQueue();
    await window.companionApi.audio.interrupt();
  }, [clearPlaybackQueue]);

  useEffect(() => {
    return () => {
      void stopMicrophone();
      clearPlaybackQueue();
      if (playbackCtxRef.current) {
        void playbackCtxRef.current.close().catch(() => {});
      }
    };
  }, [clearPlaybackQueue, stopMicrophone]);

  return {
    startMicrophone,
    stopMicrophone,
    interruptSpeaking,
    clearPlaybackQueue,
  };
}
