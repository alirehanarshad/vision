import React, { useEffect, useState } from 'react';
import { Trash2, RefreshCw } from 'lucide-react';
import type {
  ConversationSummary,
  DiagnosticRecord,
  TranscriptEntry,
} from '../../shared/types';

export function HistoryPage() {
  const [tab, setTab] = useState<'conversations' | 'diagnostics'>('conversations');
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<TranscriptEntry[]>([]);
  const [diagnostics, setDiagnostics] = useState<DiagnosticRecord[]>([]);

  const loadData = async () => {
    if (!window.companionApi?.history) return;
    const [convs, diags] = await Promise.all([
      window.companionApi.history.listConversations(),
      window.companionApi.history.listDiagnostics(),
    ]);
    setConversations(convs);
    setDiagnostics(diags);
    if (convs.length > 0 && !selectedId) {
      setSelectedId(convs[0].id);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  useEffect(() => {
    if (!selectedId || !window.companionApi?.history) {
      setMessages([]);
      return;
    }
    void window.companionApi.history.getMessages(selectedId).then(setMessages);
  }, [selectedId]);

  const handleDeleteConversation = async (id: string) => {
    await window.companionApi.history.deleteConversation(id);
    if (selectedId === id) {
      setSelectedId(null);
      setMessages([]);
    }
    await loadData();
  };

  const handleClearAll = async () => {
    await window.companionApi.history.clearAll();
    setSelectedId(null);
    setMessages([]);
    await loadData();
  };

  const handleClearDiagnostics = async () => {
    await window.companionApi.history.clearDiagnostics();
    await loadData();
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-black overflow-hidden">
      <div className="h-12 px-6 border-b border-white/[0.1] flex items-center justify-between shrink-0">
        <div className="flex items-center h-full">
          <button
            type="button"
            onClick={() => setTab('conversations')}
            className={`relative h-full px-4 text-[12px] font-medium transition-colors ${
              tab === 'conversations' ? 'text-white' : 'text-neutral-500 hover:text-neutral-200'
            }`}
          >
            Conversations ({conversations.length})
            {tab === 'conversations' && (
              <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-white" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setTab('diagnostics')}
            className={`relative h-full px-4 text-[12px] font-medium transition-colors ${
              tab === 'diagnostics' ? 'text-white' : 'text-neutral-500 hover:text-neutral-200'
            }`}
          >
            Diagnostics ({diagnostics.length})
            {tab === 'diagnostics' && (
              <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-white" />
            )}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#111111] hover:bg-[#1c1c1c] border border-white/[0.1] text-[12px] text-neutral-300"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
          {tab === 'conversations' && conversations.length > 0 && (
            <button
              type="button"
              onClick={() => void handleClearAll()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#111111] hover:bg-[#1c1c1c] border border-white/[0.16] text-[12px] text-neutral-200"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear history
            </button>
          )}
          {tab === 'diagnostics' && diagnostics.length > 0 && (
            <button
              type="button"
              onClick={() => void handleClearDiagnostics()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#111111] hover:bg-[#1c1c1c] border border-white/[0.16] text-[12px] text-neutral-200"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear logs
            </button>
          )}
        </div>
      </div>

      {tab === 'conversations' ? (
        <div className="flex-1 min-h-0 grid grid-cols-12">
          <div className="col-span-4 border-r border-white/[0.1] bg-[#070707] overflow-y-auto divide-y divide-white/[0.06]">
            {conversations.length === 0 ? (
              <p className="text-[12px] text-neutral-500 text-center py-12">
                No saved conversations.
              </p>
            ) : (
              conversations.map((conv) => (
                <div
                  key={conv.id}
                  onClick={() => setSelectedId(conv.id)}
                  className={`flex items-center justify-between gap-2 px-5 py-3.5 cursor-pointer transition-colors ${
                    selectedId === conv.id
                      ? 'bg-[#161616] text-white border-l-2 border-white'
                      : 'text-neutral-300 hover:bg-[#101010]'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium truncate">{conv.title}</p>
                    <p className="text-[11px] text-neutral-500 mt-0.5 font-mono tabular-nums">
                      {new Date(conv.startedAt).toLocaleString()} · {conv.messageCount} msgs
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleDeleteConversation(conv.id);
                    }}
                    aria-label="Delete conversation"
                    className="p-1.5 hover:bg-white/[0.08] text-neutral-500 hover:text-white"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="col-span-8 bg-black overflow-y-auto p-6 space-y-5">
            {messages.length === 0 ? (
              <p className="text-[12px] text-neutral-500 text-center py-16">
                Select a conversation to view its transcript.
              </p>
            ) : (
              messages.map((m) => (
                <div key={m.id} className="space-y-1.5 pb-4 border-b border-white/[0.06]">
                  <div className="flex items-center justify-between text-[11px] font-mono text-neutral-500">
                    <span className="uppercase text-neutral-300">{m.role}</span>
                    <span className="tabular-nums">{new Date(m.timestamp).toLocaleTimeString()}</span>
                  </div>
                  <p className="text-[13px] text-neutral-200 whitespace-pre-wrap leading-relaxed">
                    {m.transcript}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      ) : (
        <div className="flex-1 min-h-0 bg-black overflow-y-auto p-5 font-mono text-[12px] divide-y divide-white/[0.06]">
          {diagnostics.length === 0 ? (
            <p className="text-neutral-500 text-center py-12 font-sans">No diagnostic logs.</p>
          ) : (
            diagnostics.map((d) => (
              <div key={d.id} className="flex items-start gap-4 py-2.5">
                <span className="text-[11px] uppercase text-white shrink-0 w-12">
                  {d.severity}
                </span>
                <span className="text-neutral-500 shrink-0 tabular-nums">
                  {new Date(d.timestamp).toLocaleTimeString()}
                </span>
                <span className="text-neutral-300 shrink-0">{d.eventType}</span>
                <span className="text-neutral-400 break-all">{d.redactedDetails}</span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
