import { ipcRenderer } from 'electron';
import { IPC_CHANNELS } from '../shared/constants/ipc-channels';
import type { CompanionPreloadApi, UnsubscribeFn } from './types';

function subscribe<T>(channel: string, cb: (payload: T) => void): UnsubscribeFn {
  const listener = (_event: Electron.IpcRendererEvent, payload: T) => {
    cb(payload);
  };
  ipcRenderer.on(channel, listener);
  return () => {
    ipcRenderer.removeListener(channel, listener);
  };
}

export const companionPreloadApi: CompanionPreloadApi = {
  screen: {
    listSources: () => ipcRenderer.invoke(IPC_CHANNELS.SCREEN_LIST_SOURCES),
    selectSource: (sourceId, sourceName) =>
      ipcRenderer.invoke(IPC_CHANNELS.SCREEN_SELECT_SOURCE, { sourceId, sourceName }),
    startSharing: (sourceId, sourceName) =>
      ipcRenderer.invoke(IPC_CHANNELS.SCREEN_START_SHARING, { sourceId, sourceName }),
    pauseSharing: () => ipcRenderer.invoke(IPC_CHANNELS.SCREEN_PAUSE_SHARING),
    resumeSharing: () => ipcRenderer.invoke(IPC_CHANNELS.SCREEN_RESUME_SHARING),
    stopSharing: () => ipcRenderer.invoke(IPC_CHANNELS.SCREEN_STOP_SHARING),
    submitFrame: (payload) => ipcRenderer.invoke(IPC_CHANNELS.SCREEN_SUBMIT_FRAME, payload),
    reportPreviewStats: (payload) =>
      ipcRenderer.send(IPC_CHANNELS.SCREEN_REPORT_PREVIEW_STATS, payload),
    toggleFloatingPreview: () => ipcRenderer.invoke(IPC_CHANNELS.SCREEN_TOGGLE_FLOATING_PREVIEW),
    onStatus: (cb) => subscribe(IPC_CHANNELS.SCREEN_STATUS_EVENT, cb),
  },
  audio: {
    sendChunk: (payload) => ipcRenderer.send(IPC_CHANNELS.AUDIO_SEND_CHUNK, payload),
    setMicState: (active) => ipcRenderer.invoke(IPC_CHANNELS.AUDIO_SET_MIC_STATE, { active }),
    interrupt: () => ipcRenderer.invoke(IPC_CHANNELS.AUDIO_INTERRUPT),
    onOutputChunk: (cb) => subscribe(IPC_CHANNELS.AUDIO_OUTPUT_CHUNK, cb),
    onClearOutput: (cb) => {
      const listener = () => cb();
      ipcRenderer.on(IPC_CHANNELS.AUDIO_CLEAR_OUTPUT, listener);
      return () => ipcRenderer.removeListener(IPC_CHANNELS.AUDIO_CLEAR_OUTPUT, listener);
    },
  },
  session: {
    start: () => ipcRenderer.invoke(IPC_CHANNELS.SESSION_START),
    stop: () => ipcRenderer.invoke(IPC_CHANNELS.SESSION_STOP),
    getState: () => ipcRenderer.invoke(IPC_CHANNELS.SESSION_GET_STATE),
    sendText: (text) => ipcRenderer.invoke(IPC_CHANNELS.SESSION_SEND_TEXT, { text }),
    onStateChange: (cb) => subscribe(IPC_CHANNELS.SESSION_STATE_EVENT, cb),
    onTranscript: (cb) => subscribe(IPC_CHANNELS.SESSION_TRANSCRIPT_EVENT, cb),
    onMetrics: (cb) => subscribe(IPC_CHANNELS.SESSION_METRICS_EVENT, cb),
    onError: (cb) => subscribe(IPC_CHANNELS.SESSION_ERROR_EVENT, cb),
  },
  settings: {
    getAll: () => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_GET_ALL),
    update: (partial) => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_UPDATE, partial),
    getApiKeyStatus: () => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_GET_API_KEY_STATUS),
    setApiKey: (apiKey) => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_SET_API_KEY, { apiKey }),
    clearApiKey: () => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_CLEAR_API_KEY),
    getModels: () => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_GET_MODELS),
  },
  history: {
    listConversations: () => ipcRenderer.invoke(IPC_CHANNELS.HISTORY_LIST_CONVERSATIONS),
    getMessages: (conversationId) =>
      ipcRenderer.invoke(IPC_CHANNELS.HISTORY_GET_MESSAGES, { conversationId }),
    deleteConversation: (conversationId) =>
      ipcRenderer.invoke(IPC_CHANNELS.HISTORY_DELETE_CONVERSATION, { conversationId }),
    clearAll: () => ipcRenderer.invoke(IPC_CHANNELS.HISTORY_CLEAR_ALL),
    listDiagnostics: () => ipcRenderer.invoke(IPC_CHANNELS.DIAGNOSTICS_LIST),
    clearDiagnostics: () => ipcRenderer.invoke(IPC_CHANNELS.DIAGNOSTICS_CLEAR),
  },
  app: {
    openExternal: (url) => ipcRenderer.invoke(IPC_CHANNELS.APP_OPEN_EXTERNAL, { url }),
  },
};
