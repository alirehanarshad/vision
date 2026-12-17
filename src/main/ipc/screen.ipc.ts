import { ipcMain, type BrowserWindow } from 'electron';
import { IPC_CHANNELS } from '../../shared/constants/ipc-channels';
import {
  previewStatsSchema,
  selectScreenSourceSchema,
  submitFrameSchema,
} from '../../shared/schemas/ipc-schemas';
import { assertTrustedIpcSender, validateIpcPayload } from '../security/ipc-validation';
import type { ScreenCaptureService } from '../services/screen/screen-capture';
import type { SessionManager } from '../services/gemini/session-manager';

export function registerScreenIpc(params: {
  screenCapture: ScreenCaptureService;
  sessionManager: SessionManager;
  getMainWindow: () => BrowserWindow | null;
}): void {
  const { screenCapture, sessionManager, getMainWindow } = params;

  ipcMain.handle(IPC_CHANNELS.SCREEN_LIST_SOURCES, async (event) => {
    assertTrustedIpcSender(event);
    return screenCapture.listSources();
  });

  ipcMain.handle(IPC_CHANNELS.SCREEN_SELECT_SOURCE, (event, payload: unknown) => {
    assertTrustedIpcSender(event);
    const data = validateIpcPayload(
      selectScreenSourceSchema,
      payload,
      IPC_CHANNELS.SCREEN_SELECT_SOURCE
    );
    screenCapture.selectSource(data.sourceId, data.sourceName);
    return { ok: true };
  });

  ipcMain.handle(IPC_CHANNELS.SCREEN_START_SHARING, (event, payload: unknown) => {
    assertTrustedIpcSender(event);
    const data = validateIpcPayload(
      selectScreenSourceSchema,
      payload,
      IPC_CHANNELS.SCREEN_START_SHARING
    );
    screenCapture.selectSource(data.sourceId, data.sourceName);
    return sessionManager.screenVision.startSharing(data.sourceId, data.sourceName);
  });

  ipcMain.handle(IPC_CHANNELS.SCREEN_PAUSE_SHARING, (event) => {
    assertTrustedIpcSender(event);
    sessionManager.pauseScreenSharing();
    return sessionManager.screenVision.getStatus();
  });

  ipcMain.handle(IPC_CHANNELS.SCREEN_RESUME_SHARING, (event) => {
    assertTrustedIpcSender(event);
    sessionManager.resumeScreenSharing();
    return sessionManager.screenVision.getStatus();
  });

  ipcMain.handle(IPC_CHANNELS.SCREEN_STOP_SHARING, (event) => {
    assertTrustedIpcSender(event);
    screenCapture.clearSelection();
    sessionManager.stopScreenSharing();
    return sessionManager.screenVision.getStatus();
  });

  ipcMain.handle(IPC_CHANNELS.SCREEN_SUBMIT_FRAME, async (event, payload: unknown) => {
    assertTrustedIpcSender(event);
    const data = validateIpcPayload(submitFrameSchema, payload, IPC_CHANNELS.SCREEN_SUBMIT_FRAME);
    return sessionManager.screenVision.ingestFrame(data);
  });

  ipcMain.on(IPC_CHANNELS.SCREEN_REPORT_PREVIEW_STATS, (event, payload: unknown) => {
    assertTrustedIpcSender(event);
    const data = validateIpcPayload(
      previewStatsSchema,
      payload,
      IPC_CHANNELS.SCREEN_REPORT_PREVIEW_STATS
    );
    sessionManager.screenVision.reportLocalPreviewStats(data.actualFps);
  });

  ipcMain.handle(IPC_CHANNELS.SCREEN_TOGGLE_FLOATING_PREVIEW, (event) => {
    assertTrustedIpcSender(event);
    const win = getMainWindow();
    if (!win) return { alwaysOnTop: false };
    const next = !win.isAlwaysOnTop();
    win.setAlwaysOnTop(next, 'floating');
    return { alwaysOnTop: next };
  });
}
