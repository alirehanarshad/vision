import React, { useState } from 'react';
import { AlertCircle, X } from 'lucide-react';
import { LiveScreenPreview } from '../components/live-preview/LiveScreenPreview';
import { ScreenPickerModal } from '../components/live-preview/ScreenPickerModal';
import { LiveStreamPill } from '../components/common/LiveStreamPill';
import { ConversationTranscript } from '../components/conversation/ConversationTranscript';
import { BottomControlBar } from '../components/controls/BottomControlBar';
import { useSession } from '../hooks/use-session';
import { useAppStore } from '../store/app-store';
import { useSessionStore } from '../store/session-store';

export function DashboardPage() {
  const { snapshot, isSessionActive, screen, audio, gemini, toggleMic, endConversation } =
    useSession();
  const setActivePage = useAppStore((s) => s.setActivePage);
  const apiKeyStatus = useAppStore((s) => s.apiKeyStatus);
  const errorBanner = useSessionStore((s) => s.errorBanner);
  const setErrorBanner = useSessionStore((s) => s.setErrorBanner);
  const [pickerOpen, setPickerOpen] = useState(false);

  const openScreenPicker = async () => {
    setPickerOpen(true);
    await screen.refreshSources();
  };

  const handleStartAssistant = async () => {
    if (!apiKeyStatus.isConfigured) {
      setErrorBanner('Add your Gemini API key in Settings to start a live session.');
      setActivePage('settings');
      return;
    }
    const ok = await gemini.startAssistant();
    if (ok && !snapshot.micActive) {
      await audio.startMicrophone();
    }
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-black">
      {errorBanner && (
        <div
          role="alert"
          className="px-6 py-2.5 bg-[#141414] border-b border-white/[0.16] text-neutral-100 text-[12px] flex items-center justify-between gap-3 shrink-0"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <AlertCircle className="w-4 h-4 text-white shrink-0" />
            <span className="truncate">{errorBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            aria-label="Dismiss error"
            className="p-1 hover:bg-white/[0.08] text-neutral-400 hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Full-bleed razor-sharp architectural two-column split */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12">
        {/* Left: Edge-to-edge Live Screen */}
        <div className="lg:col-span-8 min-h-0 flex flex-col lg:border-r border-white/[0.1]">
          <LiveScreenPreview
            screenStatus={snapshot.screenStatus}
            metrics={snapshot.metrics}
            localFps={screen.localFps}
            hasStream={Boolean(screen.localStream)}
            bindVideoElement={screen.bindVideoElement}
            onOpenPicker={() => void openScreenPicker()}
            onPause={() => void screen.pauseSharing()}
            onResume={() => void screen.resumeSharing()}
            onStop={() => void screen.stopSharing()}
          />
        </div>

        {/* Right: Sharp Live Status Strip + Conversation */}
        <aside
          className="lg:col-span-4 min-h-0 flex flex-col bg-[#070707] overflow-hidden"
          aria-label="Gemini conversation"
        >
          <LiveStreamPill
            snapshot={snapshot}
            isSessionActive={isSessionActive}
            onStopSpeaking={() => void audio.interruptSpeaking()}
            onEndSession={() => void endConversation()}
          />

          <ConversationTranscript
            isSessionActive={isSessionActive}
            onSendText={(text) => void gemini.sendTextPrompt(text)}
          />
        </aside>
      </div>

      {/* Sharp architectural bottom command bar */}
      <BottomControlBar
        snapshot={snapshot}
        isSessionActive={isSessionActive}
        onStartAssistant={() => void handleStartAssistant()}
        onStartScreenShare={() => void openScreenPicker()}
        onStopScreenShare={() => void screen.stopSharing()}
        onToggleMic={() => void toggleMic()}
        onEndConversation={() => void endConversation()}
        onOpenSettings={() => setActivePage('settings')}
      />

      <ScreenPickerModal
        isOpen={pickerOpen}
        sources={screen.sources}
        isLoading={screen.isLoadingSources}
        onRefresh={() => void screen.refreshSources()}
        onSelect={(source) => {
          setPickerOpen(false);
          void screen.startSharingSource(source);
        }}
        onClose={() => setPickerOpen(false)}
      />
    </div>
  );
}
