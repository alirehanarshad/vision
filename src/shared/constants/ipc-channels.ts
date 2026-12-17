export const IPC_CHANNELS = {
  // Screen capture & vision pipeline
  SCREEN_LIST_SOURCES: 'screen:list-sources',
  SCREEN_SELECT_SOURCE: 'screen:select-source',
  SCREEN_START_SHARING: 'screen:start-sharing',
  SCREEN_PAUSE_SHARING: 'screen:pause-sharing',
  SCREEN_RESUME_SHARING: 'screen:resume-sharing',
  SCREEN_STOP_SHARING: 'screen:stop-sharing',
  SCREEN_SUBMIT_FRAME: 'screen:submit-frame',
  SCREEN_REPORT_PREVIEW_STATS: 'screen:report-preview-stats',
  SCREEN_STATUS_EVENT: 'screen:status-event',
  SCREEN_TOGGLE_FLOATING_PREVIEW: 'screen:toggle-floating-preview',

  // Audio pipeline
  AUDIO_SEND_CHUNK: 'audio:send-chunk',
  AUDIO_INTERRUPT: 'audio:interrupt',
  AUDIO_SET_MIC_STATE: 'audio:set-mic-state',
  AUDIO_OUTPUT_CHUNK: 'audio:output-chunk',
  AUDIO_CLEAR_OUTPUT: 'audio:clear-output',

  // Gemini Live session
  SESSION_START: 'session:start',
  SESSION_STOP: 'session:stop',
  SESSION_SEND_TEXT: 'session:send-text',
  SESSION_GET_STATE: 'session:get-state',
  SESSION_STATE_EVENT: 'session:state-event',
  SESSION_TRANSCRIPT_EVENT: 'session:transcript-event',
  SESSION_METRICS_EVENT: 'session:metrics-event',
  SESSION_ERROR_EVENT: 'session:error-event',

  // Settings & secure API key storage
  SETTINGS_GET_ALL: 'settings:get-all',
  SETTINGS_UPDATE: 'settings:update',
  SETTINGS_GET_API_KEY_STATUS: 'settings:get-api-key-status',
  SETTINGS_SET_API_KEY: 'settings:set-api-key',
  SETTINGS_CLEAR_API_KEY: 'settings:clear-api-key',
  SETTINGS_GET_MODELS: 'settings:get-models',

  // History & diagnostics
  HISTORY_LIST_CONVERSATIONS: 'history:list-conversations',
  HISTORY_GET_MESSAGES: 'history:get-messages',
  HISTORY_DELETE_CONVERSATION: 'history:delete-conversation',
  HISTORY_CLEAR_ALL: 'history:clear-all',
  DIAGNOSTICS_LIST: 'diagnostics:list',
  DIAGNOSTICS_CLEAR: 'diagnostics:clear',

  // Safe external URLs
  APP_OPEN_EXTERNAL: 'app:open-external',
} as const;

export type IpcChannel = (typeof IPC_CHANNELS)[keyof typeof IPC_CHANNELS];
