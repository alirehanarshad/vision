import { useCallback } from 'react';
import { useScreenCapture } from './use-screen-capture';
import { useAudio } from './use-audio';
import { useGeminiLive } from './use-gemini-live';
import { useSessionStore } from '../store/session-store';

export function useSession() {
  const snapshot = useSessionStore((s) => s.snapshot);
  const screen = useScreenCapture();
  const audio = useAudio();
  const gemini = useGeminiLive();

  const isSessionActive =
    snapshot.state === 'connected' ||
    snapshot.state === 'listening' ||
    snapshot.state === 'processing' ||
    snapshot.state === 'speaking' ||
    snapshot.state === 'reconnecting';

  const endConversation = useCallback(async () => {
    await audio.stopMicrophone();
    await screen.stopSharing();
    audio.clearPlaybackQueue();
    await gemini.stopAssistant();
  }, [audio, gemini, screen]);

  const toggleMic = useCallback(async () => {
    if (snapshot.micActive) {
      await audio.stopMicrophone();
    } else {
      await audio.startMicrophone();
    }
  }, [audio, snapshot.micActive]);

  return {
    snapshot,
    isSessionActive,
    screen,
    audio,
    gemini,
    toggleMic,
    endConversation,
  };
}
