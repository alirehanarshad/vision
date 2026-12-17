import { desktopCapturer, type Session } from 'electron';
import type { ScreenSourceInfo } from '../../../shared/types';
import { logger } from '../diagnostics/logger';

/**
 * Manages Electron desktopCapturer source discovery and coordinates
 * session.setDisplayMediaRequestHandler so getDisplayMedia() binds
 * strictly to the user-selected screen or window.
 */
export class ScreenCaptureService {
  private selectedSourceId: string | null = null;
  private selectedSourceName: string | null = null;

  configureDisplayMediaHandler(electronSession: Session): void {
    electronSession.setDisplayMediaRequestHandler(async (_request, callback) => {
      try {
        if (!this.selectedSourceId) {
          logger.warn('screen_capture', 'Denied display media request: no source explicitly selected.');
          callback({});
          return;
        }

        const sources = await desktopCapturer.getSources({
          types: ['screen', 'window'],
          thumbnailSize: { width: 1, height: 1 },
        });

        const matched = sources.find((s) => s.id === this.selectedSourceId);
        if (!matched) {
          logger.warn('screen_capture', `Selected screen source no longer exists: ${this.selectedSourceId}`);
          callback({});
          return;
        }

        logger.info('screen_capture', `Granted display media capture for "${matched.name}"`);
        callback({ video: matched });
      } catch (err) {
        logger.error('screen_capture', `Display media handler error: ${String(err)}`);
        callback({});
      }
    });
  }

  async listSources(): Promise<ScreenSourceInfo[]> {
    const sources = await desktopCapturer.getSources({
      types: ['screen', 'window'],
      thumbnailSize: { width: 320, height: 180 },
      fetchWindowIcons: true,
    });

    return sources.map((source) => ({
      id: source.id,
      name: source.name,
      type: source.id.startsWith('screen:') ? 'screen' : 'window',
      thumbnailDataUrl: source.thumbnail.toDataURL(),
      appIconDataUrl: source.appIcon && !source.appIcon.isEmpty() ? source.appIcon.toDataURL() : null,
      displayId: source.display_id,
    }));
  }

  selectSource(sourceId: string, sourceName: string): void {
    this.selectedSourceId = sourceId;
    this.selectedSourceName = sourceName;
    logger.info('screen_capture', `User selected capture target: ${sourceName}`);
  }

  clearSelection(): void {
    this.selectedSourceId = null;
    this.selectedSourceName = null;
  }

  getSelectedSource(): { id: string; name: string } | null {
    if (!this.selectedSourceId || !this.selectedSourceName) return null;
    return { id: this.selectedSourceId, name: this.selectedSourceName };
  }
}
