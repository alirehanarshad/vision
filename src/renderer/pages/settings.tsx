import React, { useState } from 'react';
import { Check, ExternalLink, RefreshCw, Trash2 } from 'lucide-react';
import { GEMINI_VOICES } from '../../shared/constants/models';
import type { PreviewQualityMode, PreviewResolutionPreset } from '../../shared/types';
import { useAppStore } from '../store/app-store';

export function SettingsPage() {
  const settings = useAppStore((s) => s.settings);
  const apiKeyStatus = useAppStore((s) => s.apiKeyStatus);
  const models = useAppStore((s) => s.models);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const refreshModels = useAppStore((s) => s.refreshModels);
  const saveApiKey = useAppStore((s) => s.saveApiKey);
  const clearApiKey = useAppStore((s) => s.clearApiKey);

  const [apiKeyDraft, setApiKeyDraft] = useState('');
  const [isRefreshingModels, setIsRefreshingModels] = useState(false);
  const [keyMessage, setKeyMessage] = useState<string | null>(null);
  const [keyError, setKeyError] = useState<string | null>(null);

  const activeModel = models.find((m) => m.id === settings.modelId) ?? models[0];
  const maxVideoFps = activeModel?.maxVideoFps ?? 1.0;

  const handleSaveKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setKeyMessage(null);
    setKeyError(null);
    try {
      await saveApiKey(apiKeyDraft);
      setApiKeyDraft('');
      setKeyMessage('Verified and encrypted via Windows DPAPI.');
    } catch (err) {
      setKeyError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleClearKey = async () => {
    setKeyMessage(null);
    setKeyError(null);
    await clearApiKey();
    setKeyMessage('API key removed.');
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto px-8 py-8 bg-black">
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="pb-4 border-b border-white/[0.1]">
          <h1 className="text-[20px] font-medium tracking-[-0.02em] text-white">Settings</h1>
          <p className="text-[13px] text-neutral-400 mt-1">
            API credentials, live quota models, and capture parameters.
          </p>
        </div>

        {/* API Key */}
        <section className="bg-[#0a0a0a] border border-white/[0.1] p-6 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-[14px] font-medium text-white">Gemini API key</h2>
              <p className="text-[12px] text-neutral-400 mt-0.5">
                Encrypted locally via Windows DPAPI. Never exposed to the renderer.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                void window.companionApi?.app.openExternal('https://aistudio.google.com/apikey')
              }
              className="inline-flex items-center gap-1.5 text-[12px] text-neutral-300 hover:text-white transition-colors"
            >
              Get key
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center justify-between px-3.5 py-2.5 bg-black border border-white/[0.08] text-[12px]">
            <div className="flex items-center gap-2.5">
              <span
                className={`w-1.5 h-1.5 ${
                  apiKeyStatus.isConfigured ? 'bg-white' : 'bg-neutral-600'
                }`}
              />
              <span className="text-neutral-200 font-mono">
                {apiKeyStatus.isConfigured
                  ? `ACTIVE · ${apiKeyStatus.maskedPreview}`
                  : 'NOT CONFIGURED'}
              </span>
            </div>
            {apiKeyStatus.source === 'secure_storage' && (
              <button
                type="button"
                onClick={() => void handleClearKey()}
                className="inline-flex items-center gap-1 text-neutral-400 hover:text-white transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remove
              </button>
            )}
          </div>

          <form onSubmit={(e) => void handleSaveKey(e)} className="flex gap-0 border border-white/[0.12] focus-within:border-white bg-black">
            <input
              type="password"
              value={apiKeyDraft}
              onChange={(e) => setApiKeyDraft(e.target.value)}
              placeholder="Paste your Gemini API key"
              autoComplete="off"
              className="flex-1 bg-transparent px-3.5 py-2.5 text-[13px] text-white placeholder:text-neutral-600 focus:outline-none"
            />
            <button
              type="submit"
              disabled={apiKeyDraft.trim().length < 10}
              className="px-5 py-2.5 bg-white hover:bg-neutral-200 disabled:bg-[#141414] disabled:text-neutral-600 text-[13px] font-medium text-black border-l border-white/[0.1] transition-colors"
            >
              Save
            </button>
          </form>

          {keyMessage && (
            <p className="text-[12px] text-white flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5" />
              {keyMessage}
            </p>
          )}
          {keyError && <p className="text-[12px] text-neutral-300 border-l-2 border-white pl-2.5">{keyError}</p>}
        </section>

        {/* Model & Voice */}
        <section className="bg-[#0a0a0a] border border-white/[0.1] p-6 space-y-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-[14px] font-medium text-white">Model &amp; voice</h2>
              <p className="text-[12px] text-neutral-400 mt-0.5">
                {models.some((m) => m.fromQuota)
                  ? `${models.length} Live models available in your quota`
                  : 'Save your API key to sync all Live models in your quota'}
              </p>
            </div>
            <button
              type="button"
              disabled={isRefreshingModels}
              onClick={async () => {
                setIsRefreshingModels(true);
                try {
                  await refreshModels();
                } finally {
                  setIsRefreshingModels(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#141414] hover:bg-[#1f1f1f] border border-white/[0.12] text-[12px] text-neutral-200 transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingModels ? 'animate-spin' : ''}`} />
              Sync quota
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1.5">
              <span className="text-[12px] text-neutral-400">Live model</span>
              <select
                value={settings.modelId}
                onChange={(e) => void updateSettings({ modelId: e.target.value })}
                className="w-full bg-black border border-white/[0.12] focus:border-white px-3 py-2 text-[13px] text-white focus:outline-none"
              >
                {models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.displayName} ({m.id})
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1.5">
              <span className="text-[12px] text-neutral-400">Voice ({GEMINI_VOICES.length})</span>
              <select
                value={settings.voiceName}
                onChange={(e) =>
                  void updateSettings({
                    voiceName: e.target.value as (typeof GEMINI_VOICES)[number],
                  })
                }
                className="w-full bg-black border border-white/[0.12] focus:border-white px-3 py-2 text-[13px] text-white focus:outline-none"
              >
                {GEMINI_VOICES.map((voice) => (
                  <option key={voice} value={voice}>
                    {voice}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-[12px]">
              <span className="text-neutral-400">Gemini visual rate (max {maxVideoFps} FPS)</span>
              <span className="font-mono tabular-nums text-white">
                {settings.geminiFrameRate.toFixed(1)} FPS
              </span>
            </div>
            <input
              type="range"
              min={0.2}
              max={maxVideoFps}
              step={0.1}
              value={Math.min(settings.geminiFrameRate, maxVideoFps)}
              onChange={(e) => void updateSettings({ geminiFrameRate: Number(e.target.value) })}
              className="w-full accent-white"
            />
          </div>
        </section>

        {/* Capture & Privacy */}
        <section className="bg-[#0a0a0a] border border-white/[0.1] p-6 space-y-5">
          <h2 className="text-[14px] font-medium text-white">Capture &amp; privacy</h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="space-y-1.5">
              <span className="text-[12px] text-neutral-400">Preview FPS</span>
              <select
                value={settings.previewTargetFps}
                onChange={(e) => void updateSettings({ previewTargetFps: Number(e.target.value) })}
                className="w-full bg-black border border-white/[0.12] px-3 py-2 text-[13px] text-white"
              >
                <option value={30}>30 FPS</option>
                <option value={60}>60 FPS</option>
                <option value={15}>15 FPS</option>
              </select>
            </label>

            <label className="space-y-1.5">
              <span className="text-[12px] text-neutral-400">Quality</span>
              <select
                value={settings.previewQualityMode}
                onChange={(e) =>
                  void updateSettings({
                    previewQualityMode: e.target.value as PreviewQualityMode,
                  })
                }
                className="w-full bg-black border border-white/[0.12] px-3 py-2 text-[13px] text-white"
              >
                <option value="auto">Automatic</option>
                <option value="high">High detail</option>
                <option value="balanced">Balanced</option>
                <option value="low_bandwidth">Low bandwidth</option>
              </select>
            </label>

            <label className="space-y-1.5">
              <span className="text-[12px] text-neutral-400">Resolution</span>
              <select
                value={settings.previewResolution}
                onChange={(e) =>
                  void updateSettings({
                    previewResolution: e.target.value as PreviewResolutionPreset,
                  })
                }
                className="w-full bg-black border border-white/[0.12] px-3 py-2 text-[13px] text-white"
              >
                <option value="1080p">1080p</option>
                <option value="720p">720p</option>
                <option value="540p">540p</option>
              </select>
            </label>
          </div>

          <div className="space-y-3 pt-4 border-t border-white/[0.08]">
            <label className="flex items-center justify-between text-[13px] text-neutral-200 cursor-pointer">
              <span>Reconnect automatically on network drops</span>
              <input
                type="checkbox"
                checked={settings.autoReconnect}
                onChange={(e) => void updateSettings({ autoReconnect: e.target.checked })}
                className="accent-white w-4 h-4"
              />
            </label>
            <label className="flex items-center justify-between text-[13px] text-neutral-200 cursor-pointer">
              <span>Save text transcripts locally</span>
              <input
                type="checkbox"
                checked={settings.saveTranscriptsLocally}
                onChange={(e) => void updateSettings({ saveTranscriptsLocally: e.target.checked })}
                className="accent-white w-4 h-4"
              />
            </label>
          </div>
        </section>
      </div>
    </div>
  );
}
