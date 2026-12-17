import { useCallback, useEffect, useRef, useState } from 'react';
import type { PreviewResolutionPreset, ScreenSourceInfo } from '../../shared/types';
import { useAppStore } from '../store/app-store';
import { useSessionStore } from '../store/session-store';

function getMaxDimensionsForPreset(preset: PreviewResolutionPreset): { maxWidth: number; maxHeight: number } {
  switch (preset) {
    case '1080p':
      return { maxWidth: 1920, maxHeight: 1080 };
    case '540p':
      return { maxWidth: 960, maxHeight: 540 };
    case '720p':
    default:
      return { maxWidth: 1280, maxHeight: 720 };
  }
}

/**
 * Implements BOTH independent video pipelines in the renderer:
 * - Pipeline A: Local ~30 FPS HTML <video> preview directly bound to MediaStream.
 * - Pipeline B: Continuous <= 1 FPS JPEG frame extractor sent over IPC to ScreenVisionService.
 */
export function useScreenCapture() {
  const settings = useAppStore((s) => s.settings);
  const screenStatus = useSessionStore((s) => s.snapshot.screenStatus);
  const setErrorBanner = useSessionStore((s) => s.setErrorBanner);

  const [sources, setSources] = useState<ScreenSourceInfo[]>([]);
  const [isLoadingSources, setIsLoadingSources] = useState(false);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [localFps, setLocalFps] = useState(0);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const frameIntervalRef = useRef<number | null>(null);
  const isPausedRef = useRef(false);
  const fpsCounterRef = useRef({ frames: 0, lastTs: performance.now(), rafId: 0 });

  useEffect(() => {
    isPausedRef.current = screenStatus.isPaused;
  }, [screenStatus.isPaused]);

  const stopFrameExtractor = useCallback(() => {
    if (frameIntervalRef.current !== null) {
      window.clearInterval(frameIntervalRef.current);
      frameIntervalRef.current = null;
    }
  }, []);

  const stopFpsMonitor = useCallback(() => {
    if (fpsCounterRef.current.rafId) {
      cancelAnimationFrame(fpsCounterRef.current.rafId);
      fpsCounterRef.current.rafId = 0;
    }
    setLocalFps(0);
  }, []);

  const captureAndSubmitFrame = useCallback(
    async (urgent = false) => {
      const video = videoRef.current;
      if (!video || !streamRef.current || isPausedRef.current) return;
      if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) return;

      const t0 = performance.now();
      const { maxWidth, maxHeight } = getMaxDimensionsForPreset(settings.previewResolution);
      const scale = Math.min(1, maxWidth / video.videoWidth, maxHeight / video.videoHeight);
      const targetWidth = Math.max(64, Math.round(video.videoWidth * scale));
      const targetHeight = Math.max(64, Math.round(video.videoHeight * scale));

      if (!canvasRef.current) {
        canvasRef.current = document.createElement('canvas');
      }
      const canvas = canvasRef.current;
      if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
        canvas.width = targetWidth;
        canvas.height = targetHeight;
      }

      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) return;

      ctx.drawImage(video, 0, 0, targetWidth, targetHeight);

      let quality = settings.jpegQuality;
      if (settings.previewQualityMode === 'low_bandwidth') {
        quality = Math.min(quality, 0.62);
      } else if (settings.previewQualityMode === 'high') {
        quality = Math.max(quality, 0.86);
      }

      const dataUrl = canvas.toDataURL('image/jpeg', quality);
      const base64Jpeg = dataUrl.slice('data:image/jpeg;base64,'.length);
      const captureLatencyMs = Number((performance.now() - t0).toFixed(1));

      try {
        await window.companionApi.screen.submitFrame({
          base64Jpeg,
          width: targetWidth,
          height: targetHeight,
          capturedAt: Date.now(),
          captureLatencyMs,
          mimeType: 'image/jpeg',
          urgent,
        });
      } catch {
        // Handled by main process ScreenVisionService status events
      }
    },
    [settings.jpegQuality, settings.previewQualityMode, settings.previewResolution]
  );

  const startFrameExtractor = useCallback(() => {
    stopFrameExtractor();
    const intervalMs = Math.max(1000, Math.round(1000 / Math.min(1.0, settings.geminiFrameRate)));

    // Immediately transmit first available frame once video metadata is ready
    window.setTimeout(() => {
      void captureAndSubmitFrame(true);
    }, 250);

    frameIntervalRef.current = window.setInterval(() => {
      void captureAndSubmitFrame(false);
    }, intervalMs);
  }, [captureAndSubmitFrame, settings.geminiFrameRate, stopFrameExtractor]);

  const startFpsMonitor = useCallback((video: HTMLVideoElement) => {
    stopFpsMonitor();
    fpsCounterRef.current = { frames: 0, lastTs: performance.now(), rafId: 0 };

    const hasRvfc = 'requestVideoFrameCallback' in HTMLVideoElement.prototype;
    if (hasRvfc) {
      const onFrame = () => {
        if (!streamRef.current) return;
        fpsCounterRef.current.frames += 1;
        const now = performance.now();
        const elapsed = now - fpsCounterRef.current.lastTs;
        if (elapsed >= 1000) {
          const fps = Number(((fpsCounterRef.current.frames * 1000) / elapsed).toFixed(1));
          setLocalFps(fps);
          window.companionApi.screen.reportPreviewStats({
            actualFps: fps,
            width: video.videoWidth,
            height: video.videoHeight,
          });
          fpsCounterRef.current.frames = 0;
          fpsCounterRef.current.lastTs = now;
        }
        (video as HTMLVideoElement & { requestVideoFrameCallback: (cb: () => void) => number }).requestVideoFrameCallback(
          onFrame
        );
      };
      (video as HTMLVideoElement & { requestVideoFrameCallback: (cb: () => void) => number }).requestVideoFrameCallback(
        onFrame
      );
    } else {
      const tick = () => {
        if (!streamRef.current) return;
        fpsCounterRef.current.frames += 1;
        const now = performance.now();
        const elapsed = now - fpsCounterRef.current.lastTs;
        if (elapsed >= 1000) {
          const fps = Number(((fpsCounterRef.current.frames * 1000) / elapsed).toFixed(1));
          setLocalFps(fps);
          window.companionApi.screen.reportPreviewStats({
            actualFps: fps,
            width: video.videoWidth,
            height: video.videoHeight,
          });
          fpsCounterRef.current.frames = 0;
          fpsCounterRef.current.lastTs = now;
        }
        fpsCounterRef.current.rafId = requestAnimationFrame(tick);
      };
      fpsCounterRef.current.rafId = requestAnimationFrame(tick);
    }
  }, [stopFpsMonitor]);

  const refreshSources = useCallback(async () => {
    setIsLoadingSources(true);
    try {
      const list = await window.companionApi.screen.listSources();
      setSources(list);
      return list;
    } catch (err) {
      setErrorBanner(`Failed to enumerate screens: ${String(err)}`);
      return [];
    } finally {
      setIsLoadingSources(false);
    }
  }, [setErrorBanner]);

  const stopSharing = useCallback(async () => {
    stopFrameExtractor();
    stopFpsMonitor();

    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setLocalStream(null);
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    await window.companionApi.screen.stopSharing();
  }, [stopFpsMonitor, stopFrameExtractor]);

  const startSharingSource = useCallback(
    async (source: ScreenSourceInfo) => {
      try {
        await stopSharing();
        await window.companionApi.screen.selectSource(source.id, source.name);

        // Request ~30 FPS local live preview stream via Electron display capture
        const stream = await navigator.mediaDevices.getDisplayMedia({
          video: {
            frameRate: { ideal: settings.previewTargetFps, max: 60 },
          },
          audio: false,
        });

        streamRef.current = stream;
        setLocalStream(stream);

        const videoTrack = stream.getVideoTracks()[0];
        if (videoTrack) {
          videoTrack.onended = () => {
            void stopSharing();
          };
        }

        await window.companionApi.screen.startSharing(source.id, source.name);
        startFrameExtractor();
      } catch (err) {
        setErrorBanner(`Unable to start screen capture: ${String(err)}`);
        await stopSharing();
      }
    },
    [setErrorBanner, settings.previewTargetFps, startFrameExtractor, stopSharing]
  );

  const pauseSharing = useCallback(async () => {
    stopFrameExtractor();
    await window.companionApi.screen.pauseSharing();
  }, [stopFrameExtractor]);

  const resumeSharing = useCallback(async () => {
    await window.companionApi.screen.resumeSharing();
    startFrameExtractor();
  }, [startFrameExtractor]);

  const bindVideoElement = useCallback(
    (el: HTMLVideoElement | null) => {
      videoRef.current = el;
      if (el && streamRef.current) {
        if (el.srcObject !== streamRef.current) {
          el.srcObject = streamRef.current;
        }
        void el.play().catch(() => {});
        startFpsMonitor(el);
      }
    },
    [startFpsMonitor]
  );

  useEffect(() => {
    if (videoRef.current && localStream) {
      videoRef.current.srcObject = localStream;
      void videoRef.current.play().catch(() => {});
      startFpsMonitor(videoRef.current);
    }
  }, [localStream, startFpsMonitor]);

  useEffect(() => {
    return () => {
      stopFrameExtractor();
      stopFpsMonitor();
      if (streamRef.current) {
        for (const track of streamRef.current.getTracks()) {
          track.stop();
        }
      }
    };
  }, [stopFpsMonitor, stopFrameExtractor]);

  return {
    sources,
    isLoadingSources,
    localStream,
    localFps,
    bindVideoElement,
    refreshSources,
    startSharingSource,
    pauseSharing,
    resumeSharing,
    stopSharing,
  };
}
