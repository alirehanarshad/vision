import { useCallback, useEffect } from 'react';
import { useSessionStore } from '../store/session-store';

export function useGeminiLive() {
  const setSnapshot = useSessionStore((s) => s.setSnapshot);
  const setScreenStatus = useSessionStore((s) => s.setScreenStatus);
  const setMetrics = useSessionStore((s) => s.setMetrics);
  const pushTranscript = useSessionStore((s) => s.pushTranscript);
  const clearTranscripts = useSessionStore((s) => s.clearTranscripts);
  const setErrorBanner = useSessionStore((s) => s.setErrorBanner);

  useEffect(() => {
    if (!window.companionApi) return;

    void window.companionApi.session.getState().then(setSnapshot).catch(() => {});

    const unsubState = window.companionApi.session.onStateChange(setSnapshot);
    const unsubScreen = window.companionApi.screen.onStatus(setScreenStatus);
    const unsubMetrics = window.companionApi.session.onMetrics(setMetrics);
    const unsubTranscript = window.companionApi.session.onTranscript(pushTranscript);
    const unsubError = window.companionApi.session.onError((msg) => {
      setErrorBanner(msg);
    });

    return () => {
      unsubState();
      unsubScreen();
      unsubMetrics();
      unsubTranscript();
      unsubError();
    };
  }, [pushTranscript, setErrorBanner, setMetrics, setScreenStatus, setSnapshot]);

  const startAssistant = useCallback(async () => {
    setErrorBanner(null);
    clearTranscripts();
    try {
      const snap = await window.companionApi.session.start();
      setSnapshot(snap);
      return true;
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : String(err));
      return false;
    }
  }, [clearTranscripts, setErrorBanner, setSnapshot]);

  const stopAssistant = useCallback(async () => {
    const snap = await window.companionApi.session.stop();
    setSnapshot(snap);
  }, [setSnapshot]);

  const sendTextPrompt = useCallback(
    async (text: string) => {
      try {
        await window.companionApi.session.sendText(text);
      } catch (err) {
        setErrorBanner(err instanceof Error ? err.message : String(err));
      }
    },
    [setErrorBanner]
  );

  return {
    startAssistant,
    stopAssistant,
    sendTextPrompt,
  };
}
