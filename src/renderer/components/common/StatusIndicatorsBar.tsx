import React from 'react';
import {
  Monitor,
  Eye,
  Wifi,
  Mic,
  Ear,
  Volume2,
  AlertTriangle,
} from 'lucide-react';
import type { SessionSnapshot } from '../../../shared/types';

interface StatusIndicatorsBarProps {
  snapshot: SessionSnapshot;
}

interface PillProps {
  label: string;
  active: boolean;
  tone: 'emerald' | 'blue' | 'amber' | 'rose' | 'slate';
  icon: React.ReactNode;
}

function StatusPill({ label, active, tone, icon }: PillProps) {
  const toneClasses: Record<PillProps['tone'], string> = {
    emerald: active
      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
      : 'bg-surface-850 text-slate-500 border-surface-700/60',
    blue: active
      ? 'bg-blue-500/15 text-blue-300 border-blue-500/40'
      : 'bg-surface-850 text-slate-500 border-surface-700/60',
    amber: active
      ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
      : 'bg-surface-850 text-slate-500 border-surface-700/60',
    rose: active
      ? 'bg-rose-500/15 text-rose-300 border-rose-500/40'
      : 'bg-surface-850 text-slate-500 border-surface-700/60',
    slate: 'bg-surface-850 text-slate-400 border-surface-700/60',
  };

  return (
    <div
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-medium transition-colors ${toneClasses[tone]}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          active
            ? tone === 'emerald'
              ? 'bg-emerald-400'
              : tone === 'blue'
                ? 'bg-blue-400'
                : tone === 'amber'
                  ? 'bg-amber-400'
                  : 'bg-rose-400'
            : 'bg-slate-600'
        }`}
      />
      {icon}
      <span>{label}</span>
    </div>
  );
}

export function StatusIndicatorsBar({ snapshot }: StatusIndicatorsBarProps) {
  const { screenStatus } = snapshot;
  const geminiConnected =
    snapshot.state === 'connected' ||
    snapshot.state === 'listening' ||
    snapshot.state === 'processing' ||
    snapshot.state === 'speaking';

  const geminiSeeing =
    screenStatus.geminiTransmissionActive &&
    !screenStatus.isPaused &&
    !screenStatus.isStale &&
    screenStatus.feedState === 'streaming_to_gemini';

  const visionLabel = screenStatus.isStale
    ? 'Screen Feed Stale'
    : screenStatus.isPaused
      ? 'Vision Paused'
      : geminiSeeing
        ? 'Gemini Seeing Screen'
        : 'Gemini Vision Off';

  const visionTone: PillProps['tone'] = screenStatus.isStale
    ? 'rose'
    : screenStatus.isPaused
      ? 'amber'
      : geminiSeeing
        ? 'emerald'
        : 'slate';

  return (
    <div className="flex flex-wrap items-center gap-2" aria-label="Live system indicators">
      <StatusPill
        label={screenStatus.localCaptureActive ? 'Screen Captured' : 'No Screen'}
        active={screenStatus.localCaptureActive}
        tone="blue"
        icon={<Monitor className="w-3.5 h-3.5" />}
      />
      <StatusPill
        label={visionLabel}
        active={geminiSeeing || screenStatus.isStale || screenStatus.isPaused}
        tone={visionTone}
        icon={
          screenStatus.isStale ? (
            <AlertTriangle className="w-3.5 h-3.5" />
          ) : (
            <Eye className="w-3.5 h-3.5" />
          )
        }
      />
      <StatusPill
        label={
          snapshot.state === 'reconnecting'
            ? 'Reconnecting'
            : snapshot.state === 'connecting'
              ? 'Connecting'
              : geminiConnected
                ? 'Gemini Connected'
                : 'Gemini Offline'
        }
        active={geminiConnected || snapshot.state === 'reconnecting'}
        tone={snapshot.state === 'reconnecting' ? 'amber' : 'emerald'}
        icon={<Wifi className="w-3.5 h-3.5" />}
      />
      <StatusPill
        label={snapshot.micActive ? 'Mic Active' : 'Mic Muted'}
        active={snapshot.micActive}
        tone="blue"
        icon={<Mic className="w-3.5 h-3.5" />}
      />
      <StatusPill
        label="Listening"
        active={snapshot.isListening}
        tone="emerald"
        icon={<Ear className="w-3.5 h-3.5" />}
      />
      <StatusPill
        label="Speaking"
        active={snapshot.isSpeaking}
        tone="blue"
        icon={<Volume2 className="w-3.5 h-3.5" />}
      />
    </div>
  );
}
