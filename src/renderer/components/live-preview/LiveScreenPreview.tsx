import React, { useEffect, useRef, useState } from 'react';
import {
  Maximize2,
  Minimize2,
  Monitor,
  Pause,
  Play,
  Square,
  Pin,
  AlertTriangle,
} from 'lucide-react';
import type { PerformanceMetrics, ScreenPipelineStatus } from '../../../shared/types';
import { useAppStore } from '../../store/app-store';

interface LiveScreenPreviewProps {
  screenStatus: ScreenPipelineStatus;
  metrics: PerformanceMetrics;
  localFps: number;
  hasStream: boolean;
  bindVideoElement: (el: HTMLVideoElement | null) => void;
  onOpenPicker: () => void;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
}

export function LiveScreenPreview({
  screenStatus,
  metrics,
  localFps,
  hasStream,
  bindVideoElement,
  onOpenPicker,
  onPause,
  onResume,
  onStop,
}: LiveScreenPreviewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const isFloatingPreview = useAppStore((s) => s.isFloatingPreview);
  const setFloatingPreview = useAppStore((s) => s.setFloatingPreview);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    if (!containerRef.current) return;
    if (document.fullscreenElement) {
      await document.exitFullscreen();
    } else {
      await containerRef.current.requestFullscreen();
    }
  };

  const toggleFloating = async () => {
    if (!window.companionApi?.screen) return;
    const res = await window.companionApi.screen.toggleFloatingPreview();
    setFloatingPreview(res.alwaysOnTop);
  };

  return (
    <section
      ref={containerRef}
      className="relative flex flex-col h-full bg-black overflow-hidden"
      aria-label="Live screen preview"
    >
      {/* Sharp monochrome HUD bar when screen is active */}
      {hasStream && (
        <div className="h-10 px-4 border-b border-white/[0.1] bg-[#080808] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span
              className={`w-1.5 h-1.5 shrink-0 ${
                screenStatus.isPaused
                  ? 'bg-neutral-500'
                  : screenStatus.geminiTransmissionActive
                    ? 'bg-white'
                    : 'bg-neutral-300'
              }`}
            />
            <span className="text-[12px] font-medium text-white truncate">
              {screenStatus.sourceName ?? 'Shared display'}
            </span>
            <span className="text-[11px] font-mono tabular-nums text-neutral-500 shrink-0">
              {localFps > 0 ? `${Math.round(localFps)} FPS` : `${metrics.geminiFrameRateConfigured} FPS AI`}
            </span>
          </div>

          <div className="flex items-center border-l border-white/[0.08] pl-2 gap-1">
            <button
              type="button"
              onClick={screenStatus.isPaused ? onResume : onPause}
              className="w-7 h-7 flex items-center justify-center text-neutral-400 hover:text-white hover:bg-white/[0.08] transition-colors"
              title={screenStatus.isPaused ? 'Resume sharing' : 'Pause sharing'}
              aria-label={screenStatus.isPaused ? 'Resume sharing' : 'Pause sharing'}
            >
              {screenStatus.isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={toggleFloating}
              className={`w-7 h-7 flex items-center justify-center transition-colors ${
                isFloatingPreview
                  ? 'bg-white text-black'
                  : 'text-neutral-400 hover:text-white hover:bg-white/[0.08]'
              }`}
              title="Pin window on top"
              aria-label="Pin window on top"
            >
              <Pin className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              className="w-7 h-7 flex items-center justify-center text-neutral-400 hover:text-white hover:bg-white/[0.08] transition-colors"
              title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
            >
              {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={onStop}
              className="w-7 h-7 flex items-center justify-center text-neutral-400 hover:text-white hover:bg-white/[0.08] transition-colors"
              title="Stop sharing"
              aria-label="Stop sharing"
            >
              <Square className="w-3 h-3 fill-current" />
            </button>
          </div>
        </div>
      )}

      {/* Full-bleed stage */}
      <div className="relative flex-1 flex items-center justify-center bg-black overflow-hidden">
        {hasStream ? (
          <video
            ref={bindVideoElement}
            autoPlay
            playsInline
            muted
            className={`w-full h-full object-contain transition-opacity duration-200 ${
              screenStatus.isPaused ? 'opacity-25' : 'opacity-100'
            }`}
          />
        ) : (
          <div className="flex flex-col items-center justify-center text-center px-8 max-w-sm">
            <div className="w-12 h-12 bg-[#0d0d0d] border border-white/[0.12] flex items-center justify-center mb-6">
              <Monitor className="w-5 h-5 text-white" strokeWidth={1.5} />
            </div>
            <h2 className="text-[18px] font-medium tracking-[-0.02em] text-white">
              Share your screen
            </h2>
            <p className="text-[13px] text-neutral-400 mt-2 leading-relaxed">
              Select a display or window once. Gemini observes continuously while you speak.
            </p>
            <button
              type="button"
              onClick={onOpenPicker}
              className="mt-6 px-6 py-2.5 bg-white hover:bg-neutral-200 text-black text-[13px] font-medium tracking-[-0.01em] transition-colors"
            >
              Select screen
            </button>
          </div>
        )}

        {/* Sharp Paused Overlay */}
        {hasStream && screenStatus.isPaused && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/70">
            <div className="px-8 py-6 bg-[#0a0a0a] border border-white/[0.14] text-center max-w-xs">
              <p className="text-[14px] font-medium text-white">Sharing paused</p>
              <p className="text-[12px] text-neutral-400 mt-1.5">
                Transmission halted and temporary frame buffer cleared.
              </p>
              <button
                type="button"
                onClick={onResume}
                className="mt-5 px-5 py-2 bg-white hover:bg-neutral-200 text-black text-[12px] font-medium transition-colors"
              >
                Resume
              </button>
            </div>
          </div>
        )}

        {/* Sharp Stale Feed Notice */}
        {hasStream && screenStatus.isStale && !screenStatus.isPaused && (
          <div className="absolute bottom-0 left-0 right-0 flex items-center gap-2.5 px-4 py-2.5 bg-[#111111] border-t border-white/[0.16] text-neutral-200 text-[12px]">
            <AlertTriangle className="w-4 h-4 shrink-0 text-white" />
            <span>Screen feed interrupted. Gemini has been notified that visual context is stale.</span>
          </div>
        )}
      </div>
    </section>
  );
}
