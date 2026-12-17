import React, { useEffect, useState } from 'react';
import { Volume2, VolumeX, X } from 'lucide-react';
import type { SessionSnapshot } from '../../../shared/types';
import { useAppStore } from '../../store/app-store';
import { useSessionStore } from '../../store/session-store';

interface LiveStreamPillProps {
  snapshot: SessionSnapshot;
  isSessionActive: boolean;
  onStopSpeaking: () => void;
  onEndSession: () => void;
}

function formatElapsed(startedAt: number | null): string {
  if (!startedAt) return '00:00';
  const totalSec = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function LiveStreamPill({
  snapshot,
  isSessionActive,
  onStopSpeaking,
  onEndSession,
}: LiveStreamPillProps) {
  const outputVolume = useAppStore((s) => s.settings.outputVolume);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const micLevel = useSessionStore((s) => s.micLevel);
  const [elapsed, setElapsed] = useState('00:00');
  const [sessionStartTs, setSessionStartTs] = useState<number | null>(null);

  useEffect(() => {
    if (isSessionActive || snapshot.screenStatus.localCaptureActive) {
      setSessionStartTs((prev) => prev ?? Date.now());
    } else {
      setSessionStartTs(null);
      setElapsed('00:00');
    }
  }, [isSessionActive, snapshot.screenStatus.localCaptureActive]);

  useEffect(() => {
    if (!sessionStartTs) return;
    setElapsed(formatElapsed(sessionStartTs));
    const timer = window.setInterval(() => {
      setElapsed(formatElapsed(sessionStartTs));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [sessionStartTs]);

  const isLive = isSessionActive || snapshot.screenStatus.localCaptureActive;
  const isMuted = outputVolume === 0;

  let primaryLabel = 'Standby';
  if (snapshot.state === 'connecting') primaryLabel = 'Connecting';
  else if (snapshot.state === 'reconnecting') primaryLabel = 'Reconnecting';
  else if (snapshot.isSpeaking) primaryLabel = 'Speaking';
  else if (snapshot.screenStatus.isPaused) primaryLabel = 'Paused';
  else if (snapshot.screenStatus.isStale) primaryLabel = 'Signal lost';
  else if (isSessionActive && snapshot.screenStatus.geminiTransmissionActive) primaryLabel = 'Stream live';
  else if (isSessionActive) primaryLabel = 'Listening';
  else if (snapshot.screenStatus.localCaptureActive) primaryLabel = 'Preview active';

  const barMultipliers = [0.35, 0.7, 1.0, 0.55, 0.85, 0.45, 0.65];

  return (
    <div
      className="flex items-center justify-between gap-4 w-full px-5 h-14 bg-[#0a0a0a] border-b border-white/[0.1]"
      aria-label="Live stream status"
    >
      <div className="flex items-center gap-3 min-w-0">
        <span
          className={`w-2 h-2 shrink-0 transition-colors ${
            isLive ? 'bg-white' : 'bg-neutral-700'
          }`}
        />
        <div className="min-w-0 flex items-baseline gap-2.5">
          <span className="text-[13px] font-medium tracking-[-0.01em] text-white truncate">
            {primaryLabel}
          </span>
          <span className="text-[11px] text-neutral-500 font-mono tabular-nums">
            {isLive ? elapsed : '00:00'}
          </span>
        </div>
      </div>

      {/* Sharp vertical audio equalizer */}
      <div className="flex items-center gap-[3px] h-4" aria-hidden="true">
        {barMultipliers.map((mult, idx) => {
          const active = snapshot.isSpeaking || (snapshot.micActive && micLevel > 0.04);
          const dynamicHeight = snapshot.isSpeaking
            ? Math.round(5 + mult * 11)
            : active
              ? Math.max(2, Math.round(2 + micLevel * mult * 14))
              : 2;

          return (
            <span
              key={idx}
              className={`w-[2px] transition-all duration-100 ${
                snapshot.isSpeaking
                  ? 'bg-white animate-voice-bar'
                  : active
                    ? 'bg-neutral-300'
                    : 'bg-neutral-700'
              }`}
              style={{
                height: `${dynamicHeight}px`,
                animationDelay: snapshot.isSpeaking ? `${idx * 90}ms` : undefined,
              }}
            />
          );
        })}
      </div>

      {/* Sharp monochrome action buttons */}
      <div className="flex items-center shrink-0 border-l border-white/[0.08] pl-2 gap-1">
        <button
          type="button"
          onClick={() => void updateSettings({ outputVolume: isMuted ? 0.9 : 0 })}
          aria-label={isMuted ? 'Unmute assistant audio' : 'Mute assistant audio'}
          className="w-8 h-8 flex items-center justify-center text-neutral-400 hover:text-white hover:bg-white/[0.08] transition-colors"
        >
          {isMuted ? <VolumeX className="w-4 h-4" strokeWidth={1.6} /> : <Volume2 className="w-4 h-4" strokeWidth={1.6} />}
        </button>

        {isLive && (
          <button
            type="button"
            onClick={snapshot.isSpeaking ? onStopSpeaking : onEndSession}
            aria-label={snapshot.isSpeaking ? 'Stop speaking' : 'End session'}
            title={snapshot.isSpeaking ? 'Interrupt' : 'End session'}
            className="w-8 h-8 flex items-center justify-center text-neutral-400 hover:text-white hover:bg-white/[0.08] transition-colors"
          >
            <X className="w-4 h-4" strokeWidth={1.6} />
          </button>
        )}
      </div>
    </div>
  );
}
