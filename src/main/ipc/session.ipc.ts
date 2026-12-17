import { ipcMain } from 'electron';
import { IPC_CHANNELS } from '../../shared/constants/ipc-channels';
import { conversationIdSchema, sendTextSchema } from '../../shared/schemas/ipc-schemas';
import { assertTrustedIpcSender, validateIpcPayload } from '../security/ipc-validation';
import type { SessionManager } from '../services/gemini/session-manager';
import type { LocalDatabaseService } from '../services/database/database';

export function registerSessionIpc(params: {
  sessionManager: SessionManager;
  db: LocalDatabaseService;
}): void {
  const { sessionManager, db } = params;

  ipcMain.handle(IPC_CHANNELS.SESSION_START, async (event) => {
    assertTrustedIpcSender(event);
    return sessionManager.startSession();
  });

  ipcMain.handle(IPC_CHANNELS.SESSION_STOP, (event) => {
    assertTrustedIpcSender(event);
    return sessionManager.stopSession();
  });

  ipcMain.handle(IPC_CHANNELS.SESSION_GET_STATE, (event) => {
    assertTrustedIpcSender(event);
    return sessionManager.getSnapshot();
  });

  ipcMain.handle(IPC_CHANNELS.SESSION_SEND_TEXT, (event, payload: unknown) => {
    assertTrustedIpcSender(event);
    const data = validateIpcPayload(sendTextSchema, payload, IPC_CHANNELS.SESSION_SEND_TEXT);
    sessionManager.sendTextMessage(data.text);
    return { ok: true };
  });

  // Conversation history & diagnostics
  ipcMain.handle(IPC_CHANNELS.HISTORY_LIST_CONVERSATIONS, (event) => {
    assertTrustedIpcSender(event);
    return db.listConversations();
  });

  ipcMain.handle(IPC_CHANNELS.HISTORY_GET_MESSAGES, (event, payload: unknown) => {
    assertTrustedIpcSender(event);
    const data = validateIpcPayload(
      conversationIdSchema,
      payload,
      IPC_CHANNELS.HISTORY_GET_MESSAGES
    );
    return db.getMessages(data.conversationId);
  });

  ipcMain.handle(IPC_CHANNELS.HISTORY_DELETE_CONVERSATION, (event, payload: unknown) => {
    assertTrustedIpcSender(event);
    const data = validateIpcPayload(
      conversationIdSchema,
      payload,
      IPC_CHANNELS.HISTORY_DELETE_CONVERSATION
    );
    db.deleteConversation(data.conversationId);
    return { ok: true };
  });

  ipcMain.handle(IPC_CHANNELS.HISTORY_CLEAR_ALL, (event) => {
    assertTrustedIpcSender(event);
    db.clearAllHistory();
    return { ok: true };
  });

  ipcMain.handle(IPC_CHANNELS.DIAGNOSTICS_LIST, (event) => {
    assertTrustedIpcSender(event);
    return db.listDiagnostics();
  });

  ipcMain.handle(IPC_CHANNELS.DIAGNOSTICS_CLEAR, (event) => {
    assertTrustedIpcSender(event);
    db.clearDiagnostics();
    return { ok: true };
  });
}
