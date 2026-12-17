import type { BrowserWindow } from 'electron';
import { IPC_CHANNELS } from '../../shared/constants/ipc-channels';
import type { ScreenCaptureService } from '../services/screen/screen-capture';
import type { SessionManager } from '../services/gemini/session-manager';
import type { LocalDatabaseService } from '../services/database/database';
import type { SecureCredentialStorage } from '../security/secure-storage';
import { registerScreenIpc } from './screen.ipc';
import { registerAudioIpc } from './audio.ipc';
import { registerSessionIpc } from './session.ipc';
import { registerSettingsIpc } from './settings.ipc';

export function registerAllIpcHandlers(params: {
  screenCapture: ScreenCaptureService;
  sessionManager: SessionManager;
  db: LocalDatabaseService;
  credentials: SecureCredentialStorage;
  getMainWindow: () => BrowserWindow | null;
}): void {
  const { screenCapture, sessionManager, db, credentials, getMainWindow } = params;

  registerScreenIpc({ screenCapture, sessionManager, getMainWindow });
  registerAudioIpc(sessionManager);
  registerSessionIpc({ sessionManager, db });
  registerSettingsIpc({ db, credentials, sessionManager });

  const sendToRenderer = (channel: string, payload?: unknown): void => {
    const win = getMainWindow();
    if (win && !win.isDestroyed()) {
      win.webContents.send(channel, payload);
    }
  };

  sessionManager.on('snapshot', (snapshot) => {
    sendToRenderer(IPC_CHANNELS.SESSION_STATE_EVENT, snapshot);
  });

  sessionManager.on('screen-status', (status) => {
    sendToRenderer(IPC_CHANNELS.SCREEN_STATUS_EVENT, status);
  });

  sessionManager.on('transcript', (entry) => {
    sendToRenderer(IPC_CHANNELS.SESSION_TRANSCRIPT_EVENT, entry);
  });

  sessionManager.on('metrics', (metrics) => {
    sendToRenderer(IPC_CHANNELS.SESSION_METRICS_EVENT, metrics);
  });

  sessionManager.on('error', (errorMessage) => {
    sendToRenderer(IPC_CHANNELS.SESSION_ERROR_EVENT, errorMessage);
  });

  sessionManager.on('audio-output', (chunk) => {
    sendToRenderer(IPC_CHANNELS.AUDIO_OUTPUT_CHUNK, chunk);
  });

  sessionManager.on('audio-clear', () => {
    sendToRenderer(IPC_CHANNELS.AUDIO_CLEAR_OUTPUT);
  });
}
