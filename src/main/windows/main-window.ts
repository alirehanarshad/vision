import path from 'node:path';
import { BrowserWindow, shell } from 'electron';
import { logger } from '../services/diagnostics/logger';

export function createMainWindow(): BrowserWindow {
  const isDev = process.env.NODE_ENV === 'development';

  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1080,
    minHeight: 700,
    backgroundColor: '#000000',
    title: 'Vision',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, '..', '..', 'preload', 'index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
  });

  win.once('ready-to-show', () => {
    win.show();
  });

  // Block untrusted external navigations inside the Electron frame
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) {
      void shell.openExternal(url);
    } else {
      logger.warn('window_security', `Blocked non-HTTPS window open attempt: ${url}`);
    }
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, navigationUrl) => {
    const allowedDev = isDev && navigationUrl.startsWith('http://localhost:5173');
    const allowedProd = !isDev && navigationUrl.startsWith('file://');
    if (!allowedDev && !allowedProd) {
      event.preventDefault();
      logger.warn('window_security', `Blocked unexpected navigation to: ${navigationUrl}`);
    }
  });

  if (isDev) {
    void win.loadURL('http://localhost:5173');
  } else {
    void win.loadFile(path.join(__dirname, '..', '..', 'renderer', 'index.html'));
  }

  return win;
}
