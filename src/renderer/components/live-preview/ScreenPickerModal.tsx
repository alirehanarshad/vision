import React, { useState } from 'react';
import { Monitor, AppWindow, RefreshCw, X } from 'lucide-react';
import type { ScreenSourceInfo } from '../../../shared/types';

interface ScreenPickerModalProps {
  isOpen: boolean;
  sources: ScreenSourceInfo[];
  isLoading: boolean;
  onRefresh: () => void;
  onSelect: (source: ScreenSourceInfo) => void;
  onClose: () => void;
}

export function ScreenPickerModal({
  isOpen,
  sources,
  isLoading,
  onRefresh,
  onSelect,
  onClose,
}: ScreenPickerModalProps) {
  const [tab, setTab] = useState<'all' | 'screen' | 'window'>('all');

  if (!isOpen) return null;

  const filtered = sources.filter((s) => (tab === 'all' ? true : s.type === tab));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="screen-picker-title"
    >
      <div className="w-full max-w-4xl max-h-[82vh] flex flex-col bg-[#090909] border border-white/[0.16] overflow-hidden">
        <div className="flex items-center justify-between px-6 h-14 border-b border-white/[0.1]">
          <h2 id="screen-picker-title" className="text-[14px] font-medium tracking-[-0.01em] text-white">
            Select screen or window
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRefresh}
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#141414] hover:bg-[#1e1e1e] border border-white/[0.12] text-neutral-300 text-[12px] font-medium transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="w-8 h-8 flex items-center justify-center hover:bg-white/[0.08] text-neutral-400 hover:text-white transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex items-center border-b border-white/[0.08] px-6 bg-black">
          {(['all', 'screen', 'window'] as const).map((key) => {
            const active = tab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`relative px-4 py-3 text-[12px] font-medium transition-colors ${
                  active ? 'text-white' : 'text-neutral-500 hover:text-neutral-200'
                }`}
              >
                {key === 'all' ? `All (${sources.length})` : key === 'screen' ? 'Screens' : 'Windows'}
                {active && <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-white" />}
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {isLoading ? (
            <div className="py-16 text-center text-[13px] text-neutral-500">
              Scanning displays and windows...
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-16 text-center text-[13px] text-neutral-500">
              No capture sources found.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filtered.map((source) => (
                <button
                  key={source.id}
                  type="button"
                  onClick={() => onSelect(source)}
                  className="group flex flex-col text-left bg-[#111111] border border-white/[0.1] hover:border-white overflow-hidden transition-colors focus:outline-none focus:border-white"
                >
                  <div className="aspect-video bg-black relative overflow-hidden w-full border-b border-white/[0.08]">
                    <img
                      src={source.thumbnailDataUrl}
                      alt={source.name}
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div className="px-3 py-2.5 flex items-center gap-2 min-w-0">
                    {source.appIconDataUrl ? (
                      <img src={source.appIconDataUrl} alt="" className="w-4 h-4 shrink-0" />
                    ) : source.type === 'screen' ? (
                      <Monitor className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                    ) : (
                      <AppWindow className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                    )}
                    <span className="text-[12px] font-medium text-neutral-200 truncate">
                      {source.name}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
