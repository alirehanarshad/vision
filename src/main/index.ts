import path from 'node:path';
import { app, BrowserWindow, safeStorage, session } from 'electron';
import { createMainWindow } from './windows/main-window';
import { configureSessionPermissions } from './security/permissions';
import { SecureCredentialStorage } from './security/secure-storage';
import { LocalDatabaseService } from './services/database/database';
import { ScreenCaptureService } from './services/screen/screen-capture';
import { SessionManager } from './services/gemini/session-manager';
import { registerAllIpcHandlers } from './ipc';
import { logger } from './services/diagnostics/logger';

let mainWindow: BrowserWindow | null = null;
let db: LocalDatabaseService | null = null;
let sessionManager: SessionManager | null = null;

async function bootstrap(): Promise<void> {
  const userDataDir = app.getPath('userData');
  const dbPath = path.join(userDataDir, 'gemini-vision-companion.sqlite');

  db = new LocalDatabaseService(dbPath);
  await db.initialize();

  logger.setSink((record) => {
    db?.addDiagnostic(record);
  });

  const credentials = new SecureCredentialStorage(userDataDir, safeStorage);
  const screenCapture = new ScreenCaptureService();

  configureSessionPermissions(session.defaultSession);
  screenCapture.configureDisplayMediaHandler(session.defaultSession);

  sessionManager = new SessionManager({
    db,
    credentials,
  });

  registerAllIpcHandlers({
    screenCapture,
    sessionManager,
    db,
    credentials,
    getMainWindow: () => mainWindow,
  });

  mainWindow = createMainWindow();
  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  logger.info('app_lifecycle', 'Gemini Vision Companion initialized.');
}

app.whenReady().then(() => {
  void bootstrap().catch((err) => {
    console.error('Failed to bootstrap Gemini Vision Companion:', err);
    app.quit();
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      mainWindow = createMainWindow();
    }
  });
});

app.on('before-quit', () => {
  sessionManager?.stopSession();
  db?.close();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
