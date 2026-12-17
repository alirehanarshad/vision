import { create } from 'zustand';
import {
  DEFAULT_APP_SETTINGS,
  type ApiKeyStatus,
  type AppSettings,
} from '../../shared/types';
import type { GeminiLiveModelSpec } from '../../shared/constants/models';

export type ActivePage = 'dashboard' | 'history' | 'settings';

interface AppStoreState {
  activePage: ActivePage;
  settings: AppSettings;
  apiKeyStatus: ApiKeyStatus;
  models: readonly GeminiLiveModelSpec[];
  isFloatingPreview: boolean;
  initialized: boolean;
  setActivePage: (page: ActivePage) => void;
  setSettings: (settings: AppSettings) => void;
  setApiKeyStatus: (status: ApiKeyStatus) => void;
  setModels: (models: readonly GeminiLiveModelSpec[]) => void;
  setFloatingPreview: (floating: boolean) => void;
  bootstrap: () => Promise<void>;
  refreshModels: () => Promise<void>;
  updateSettings: (partial: Partial<AppSettings>) => Promise<AppSettings>;
  saveApiKey: (apiKey: string) => Promise<ApiKeyStatus>;
  clearApiKey: () => Promise<ApiKeyStatus>;
}

export const useAppStore = create<AppStoreState>((set) => ({
  activePage: 'dashboard',
  settings: DEFAULT_APP_SETTINGS,
  apiKeyStatus: {
    isConfigured: false,
    source: 'none',
    encryptionAvailable: true,
    maskedPreview: null,
  },
  models: [],
  isFloatingPreview: false,
  initialized: false,

  setActivePage: (activePage) => set({ activePage }),
  setSettings: (settings) => set({ settings }),
  setApiKeyStatus: (apiKeyStatus) => set({ apiKeyStatus }),
  setModels: (models) => set({ models }),
  setFloatingPreview: (isFloatingPreview) => set({ isFloatingPreview }),

  bootstrap: async () => {
    if (!window.companionApi) return;
    const [settings, apiKeyStatus, models] = await Promise.all([
      window.companionApi.settings.getAll(),
      window.companionApi.settings.getApiKeyStatus(),
      window.companionApi.settings.getModels(),
    ]);
    set({ settings, apiKeyStatus, models, initialized: true });
  },

  refreshModels: async () => {
    if (!window.companionApi) return;
    const models = await window.companionApi.settings.getModels();
    set((state) => {
      const hasCurrent = models.some((m) => m.id === state.settings.modelId);
      if (!hasCurrent && models.length > 0) {
        void window.companionApi.settings.update({ modelId: models[0].id });
        return {
          models,
          settings: { ...state.settings, modelId: models[0].id },
        };
      }
      return { models };
    });
  },

  updateSettings: async (partial) => {
    const updated = await window.companionApi.settings.update(partial);
    set({ settings: updated });
    return updated;
  },

  saveApiKey: async (apiKey) => {
    const status = await window.companionApi.settings.setApiKey(apiKey);
    set({ apiKeyStatus: status });
    const models = await window.companionApi.settings.getModels();
    set((state) => {
      const hasCurrent = models.some((m) => m.id === state.settings.modelId);
      if (!hasCurrent && models.length > 0) {
        void window.companionApi.settings.update({ modelId: models[0].id });
        return {
          models,
          settings: { ...state.settings, modelId: models[0].id },
        };
      }
      return { models };
    });
    return status;
  },

  clearApiKey: async () => {
    const status = await window.companionApi.settings.clearApiKey();
    set({ apiKeyStatus: status });
    return status;
  },
}));
