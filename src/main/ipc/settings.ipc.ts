import { ipcMain, shell } from 'electron';
import { IPC_CHANNELS } from '../../shared/constants/ipc-channels';
import { SUPPORTED_GEMINI_LIVE_MODELS } from '../../shared/constants/models';
import {
  openExternalSchema,
  setApiKeySchema,
  updateSettingsSchema,
} from '../../shared/schemas/ipc-schemas';
import { assertTrustedIpcSender, validateIpcPayload } from '../security/ipc-validation';
import { fetchQuotaLiveModels } from '../services/gemini/model-config';
import type { LocalDatabaseService } from '../services/database/database';
import type { SecureCredentialStorage } from '../security/secure-storage';
import type { SessionManager } from '../services/gemini/session-manager';

export function registerSettingsIpc(params: {
  db: LocalDatabaseService;
  credentials: SecureCredentialStorage;
  sessionManager: SessionManager;
}): void {
  const { db, credentials, sessionManager } = params;

  ipcMain.handle(IPC_CHANNELS.SETTINGS_GET_ALL, (event) => {
    assertTrustedIpcSender(event);
    return db.getSettings();
  });

  ipcMain.handle(IPC_CHANNELS.SETTINGS_UPDATE, (event, payload: unknown) => {
    assertTrustedIpcSender(event);
    const data = validateIpcPayload(updateSettingsSchema, payload, IPC_CHANNELS.SETTINGS_UPDATE);
    const updated = db.updateSettings(data);
    sessionManager.applyUpdatedSettings(updated);
    return updated;
  });

  ipcMain.handle(IPC_CHANNELS.SETTINGS_GET_API_KEY_STATUS, (event) => {
    assertTrustedIpcSender(event);
    return credentials.getStatus();
  });

  ipcMain.handle(IPC_CHANNELS.SETTINGS_SET_API_KEY, async (event, payload: unknown) => {
    assertTrustedIpcSender(event);
    const data = validateIpcPayload(setApiKeySchema, payload, IPC_CHANNELS.SETTINGS_SET_API_KEY);
    const raw = data.apiKey.trim();
    const cleanKey =
      raw.match(/(?:AIza[0-9A-Za-z_-]{20,}|AQ\.[0-9A-Za-z._-]{20,})/)?.[0] ??
      raw.replace(/\s+/g, '');

    // Verify key against Gemini API before saving
    const check = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1', {
      headers: { 'x-goog-api-key': cleanKey },
    });
    if (!check.ok) {
      throw new Error(`Google rejected this API key (HTTP ${check.status}). Check that it is active.`);
    }

    return credentials.setApiKey(cleanKey);
  });

  ipcMain.handle(IPC_CHANNELS.SETTINGS_CLEAR_API_KEY, (event) => {
    assertTrustedIpcSender(event);
    return credentials.clearApiKey();
  });

  ipcMain.handle(IPC_CHANNELS.SETTINGS_GET_MODELS, async (event) => {
    assertTrustedIpcSender(event);
    const apiKey = credentials.getApiKey();
    if (!apiKey) {
      return SUPPORTED_GEMINI_LIVE_MODELS;
    }
    return fetchQuotaLiveModels(apiKey);
  });

  ipcMain.handle(IPC_CHANNELS.APP_OPEN_EXTERNAL, async (event, payload: unknown) => {
    assertTrustedIpcSender(event);
    const data = validateIpcPayload(openExternalSchema, payload, IPC_CHANNELS.APP_OPEN_EXTERNAL);
    await shell.openExternal(data.url);
    return { ok: true };
  });
}
