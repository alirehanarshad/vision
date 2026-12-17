import React from 'react';
import {
  Sparkles,
  Volume2,
  VolumeX,
  Hand,
  Mic,
  MicOff,
  Cpu,
} from 'lucide-react';
import type { SessionSnapshot } from '../../../shared/types';
import { useAppStore } from '../../store/app-store';
import { useSessionStore } from '../../store/session-store';

interface AssistantPanelProps {
  snapshot: SessionSnapshot;
  onToggleMic: () => void;
  onStopSpeaking: () => void;
}

export function AssistantPanel({
  snapshot,
  onToggleMic,
  onStopSpeaking,
}: AssistantPanelProps) {
  const settings = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const micLevel = useSessionStore((s) => s.micLevel);

  const stateLabels: Record<SessionSnapshot['state'], string> = {
    disconnected: 'Offline',
    connecting: 'Connecting to Gemini Live...',
    connected: 'Connected · Ready',
    listening: 'Listening to you...',
    processing: 'Thinking...',
    speaking: 'Speaking...',
    paused: 'Paused',
    reconnecting: 'Reconnecting...',
    error: 'Connection Error',
  };

  return (
    <div className="p-4 border-b border-surface-800 bg-surface-900/95 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`relative w-11 h-11 rounded-2xl flex items-center justify-center border transition-all ${
              snapshot.isSpeaking
                ? 'bg-blue-600/25 border-blue-400 shadow-lg shadow-blue-500/20'
                : snapshot.isListening
                  ? 'bg-emerald-500/20 border-emerald-400/70'
                  : 'bg-surface-850 border-surface-700'
            }`}
          >
            <Sparkles
              className={`w-5 h-5 ${
                snapshot.isSpeaking
                  ? 'text-blue-300'
                  : snapshot.isListening
                    ? 'text-emerald-300'
                    : 'text-slate-400'
              }`}
            />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-white">Gemini Vision Companion</h2>
            <p className="text-xs text-slate-400 truncate">{stateLabels[snapshot.state]}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {snapshot.isSpeaking && (
            <button
              type="button"
              onClick={onStopSpeaking}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 text-xs font-medium transition-colors"
            >
              <Hand className="w-3.5 h-3.5" />
              Stop Speaking
            </button>
          )}
          <button
            type="button"
            onClick={onToggleMic}
            className={`p-2 rounded-lg border transition-colors ${
              snapshot.micActive
                ? 'bg-blue-600/20 border-blue-500/50 text-blue-300 hover:bg-blue-600/30'
                : 'bg-surface-800 border-surface-700 text-slate-400 hover:text-white'
            }`}
            title={snapshot.micActive ? 'Mute microphone' : 'Unmute microphone'}
          >
            {snapshot.micActive ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Volume + Mic Activity Meter */}
      <div className="flex items-center justify-between gap-4 pt-1">
        <div className="flex items-center gap-2 flex-1">
          {settings.outputVolume === 0 ? (
            <VolumeX className="w-4 h-4 text-slate-500 shrink-0" />
          ) : (
            <Volume2 className="w-4 h-4 text-slate-400 shrink-0" />
          )}
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={settings.outputVolume}
            onChange={(e) => void updateSettings({ outputVolume: Number(e.target.value) })}
            aria-label="Assistant voice volume"
            className="w-full accent-blue-500 h-1.5 bg-surface-800 rounded-lg cursor-pointer"
          />
          <span className="text-[11px] font-mono text-slate-400 w-9 text-right">
            {Math.round(settings.outputVolume * 100)}%
          </span>
        </div>

        {/* Mic input level indicator */}
        <div className="flex items-center gap-1.5" title="Microphone input level">
          <span className="text-[10px] text-slate-500 uppercase tracking-wider">Mic</span>
          <div className="w-16 h-1.5 rounded-full bg-surface-800 overflow-hidden">
            <div
              className="h-full bg-emerald-400 transition-all duration-75"
              style={{ width: `${Math.round(micLevel * 100)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Compact live model & runtime telemetry */}
      <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono bg-surface-950/60 px-2.5 py-1.5 rounded-lg border border-surface-800/80">
        <span className="truncate max-w-[180px]" title={snapshot.modelId}>
          {snapshot.modelId}
        </span>
        <span className="inline-flex items-center gap-2 shrink-0">
          <Cpu className="w-3 h-3 text-slate-500" />
          {snapshot.metrics.cpuUsagePercent}% · {snapshot.metrics.memoryRssMb} MB
          {snapshot.metrics.timeToFirstAudioResponseMs !== null && (
            <> · TTFA {snapshot.metrics.timeToFirstAudioResponseMs}ms</>
          )}
        </span>
      </div>
    </div>
  );
}
