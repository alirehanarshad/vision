import React, { useEffect, useRef, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import { useSessionStore } from '../../store/session-store';

interface ConversationTranscriptProps {
  isSessionActive: boolean;
  onSendText: (text: string) => void;
}

export function ConversationTranscript({
  isSessionActive,
  onSendText,
}: ConversationTranscriptProps) {
  const transcripts = useSessionStore((s) => s.transcripts);
  const partialUser = useSessionStore((s) => s.partialUserTranscript);
  const partialAssistant = useSessionStore((s) => s.partialAssistantTranscript);
  const [draft, setDraft] = useState('');
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcripts, partialUser, partialAssistant]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || !isSessionActive) return;
    onSendText(trimmed);
    setDraft('');
  };

  return (
    <div className="flex flex-col flex-1 min-h-0">
      <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
        {transcripts.length === 0 && !partialUser && !partialAssistant ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-6">
            <p className="text-[14px] font-medium text-white tracking-[-0.01em]">Conversation</p>
            <p className="text-[12px] text-neutral-500 mt-1.5 max-w-[230px] leading-relaxed">
              Speak naturally once connected. Ask about anything visible on your screen.
            </p>
          </div>
        ) : (
          <>
            {transcripts.map((entry) => {
              if (entry.role === 'system') {
                return (
                  <div
                    key={entry.id}
                    className="py-1.5 border-y border-white/[0.06] text-[11px] font-mono text-neutral-500 text-center"
                  >
                    {entry.transcript}
                  </div>
                );
              }

              const isUser = entry.role === 'user';
              if (isUser) {
                return (
                  <div key={entry.id} className="flex justify-end">
                    <div className="max-w-[88%] px-3.5 py-2.5 bg-[#191919] border border-white/[0.1] text-[13px] text-white leading-relaxed">
                      <p className="whitespace-pre-wrap">{entry.transcript}</p>
                    </div>
                  </div>
                );
              }

              return (
                <div key={entry.id} className="flex justify-start">
                  <div className="max-w-[94%] pl-3 border-l-2 border-white/[0.2] text-[13px] text-neutral-200 leading-relaxed">
                    <p className="whitespace-pre-wrap">{entry.transcript}</p>
                  </div>
                </div>
              );
            })}

            {partialUser && (
              <div className="flex justify-end">
                <div className="max-w-[88%] px-3.5 py-2.5 bg-[#141414] border border-white/[0.08] text-[13px] text-neutral-400">
                  {partialUser}
                </div>
              </div>
            )}

            {partialAssistant && (
              <div className="flex justify-start">
                <div className="max-w-[94%] pl-3 border-l-2 border-white text-[13px] text-neutral-300 leading-relaxed">
                  {partialAssistant}
                </div>
              </div>
            )}
          </>
        )}
        <div ref={endRef} />
      </div>

      {/* Razor-sharp full-width command input */}
      <form onSubmit={handleSubmit} className="border-t border-white/[0.1] bg-[#080808] p-3">
        <div className="flex items-stretch border border-white/[0.12] focus-within:border-white bg-black transition-colors">
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            disabled={!isSessionActive}
            placeholder={isSessionActive ? 'Ask anything...' : 'Start session to ask'}
            className="flex-1 bg-transparent px-3.5 py-2.5 text-[13px] text-white placeholder:text-neutral-600 focus:outline-none disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={!isSessionActive || !draft.trim()}
            aria-label="Send message"
            className="w-10 bg-white hover:bg-neutral-200 disabled:bg-[#141414] disabled:text-neutral-600 text-black flex items-center justify-center transition-colors shrink-0 border-l border-white/[0.1]"
          >
            <ArrowUp className="w-4 h-4" strokeWidth={2} />
          </button>
        </div>
      </form>
    </div>
  );
}
