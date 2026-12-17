import React from 'react';
import { Monitor, MonitorOff, Mic, MicOff, Settings } from 'lucide-react';
import type { SessionSnapshot } from '../../../shared/types';

interface BottomControlBarProps {
  snapshot: SessionSnapshot;
  isSessionActive: boolean;
  onStartAssistant: () => void;
  onStartScreenShare: () => void;
  onStopScreenShare: () => void;
  onToggleMic: () => void;
  onEndConversation: () => void;
  onOpenSettings: () => void;
}

export function BottomControlBar({
  snapshot,
  isSessionActive,
  onStartAssistant,
  onStartScreenShare,
  onStopScreenShare,
  onToggleMic,
  onEndConversation,
  onOpenSettings,
}: BottomControlBarProps) {
  const isSharing = snapshot.screenStatus.localCaptureActive;

  return (
    <footer className="h-14 border-t border-white/[0.1] bg-[#060606] px-6 flex items-center justify-center shrink-0">
      <div className="inline-flex items-stretch border border-white/[0.12] bg-black">
        {/* Share Screen */}
        <button
          type="button"
          onClick={isSharing ? onStopScreenShare : onStartScreenShare}
          className={`inline-flex items-center gap-2 px-5 h-10 text-[13px] font-medium border-r border-white/[0.1] transition-colors ${
            isSharing
              ? 'bg-[#1a1a1a] text-white hover:bg-[#242424]'
              : 'text-neutral-300 hover:text-white hover:bg-[#121212]'
          }`}
        >
          {isSharing ? (
            <>
              <MonitorOff className="w-4 h-4" strokeWidth={1.6} />
              <span>Stop screen</span>
            </>
          ) : (
            <>
              <Monitor className="w-4 h-4" strokeWidth={1.6} />
              <span>Share screen</span>
            </>
          )}
        </button>

        {/* Mic */}
        <button
          type="button"
          onClick={onToggleMic}
          aria-label={snapshot.micActive ? 'Mute microphone' : 'Unmute microphone'}
          title={snapshot.micActive ? 'Mute microphone' : 'Unmute microphone'}
          className={`w-11 h-10 flex items-center justify-center border-r border-white/[0.1] transition-colors ${
            snapshot.micActive
              ? 'bg-white text-black hover:bg-neutral-200'
              : 'text-neutral-400 hover:text-white hover:bg-[#121212]'
          }`}
        >
          {snapshot.micActive ? (
            <Mic className="w-4 h-4" strokeWidth={1.8} />
          ) : (
            <MicOff className="w-4 h-4" strokeWidth={1.8} />
          )}
        </button>

        {/* Primary Session Action */}
        {!isSessionActive ? (
          <button
            type="button"
            onClick={onStartAssistant}
            className="px-6 h-10 bg-white hover:bg-neutral-200 text-black text-[13px] font-medium tracking-[-0.01em] border-r border-white/[0.1] transition-colors"
          >
            Start session
          </button>
        ) : (
          <button
            type="button"
            onClick={onEndConversation}
            className="px-6 h-10 bg-[#1f1f1f] hover:bg-[#2b2b2b] text-white text-[13px] font-medium tracking-[-0.01em] border-r border-white/[0.1] transition-colors"
          >
            End session
          </button>
        )}

        {/* Settings */}
        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Settings"
          title="Settings"
          className="w-11 h-10 flex items-center justify-center text-neutral-400 hover:text-white hover:bg-[#121212] transition-colors"
        >
          <Settings className="w-4 h-4" strokeWidth={1.6} />
        </button>
      </div>
    </footer>
  );
}
