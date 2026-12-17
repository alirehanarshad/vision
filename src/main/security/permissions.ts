import type { Session } from 'electron';
import { logger } from '../services/diagnostics/logger';

const ALLOWED_PERMISSIONS = new Set<string>(['media', 'display-capture', 'fullscreen']);

export function configureSessionPermissions(electronSession: Session): void {
  electronSession.setPermissionCheckHandler((_webContents, permission, _requestingOrigin, details) => {
    if (permission === 'media') {
      // Explicitly forbid hidden camera access; allow microphone only
      if (details?.mediaType === 'video') {
        logger.warn('permissions', 'Denied direct camera video permission check.');
        return false;
      }
      return true;
    }
    return ALLOWED_PERMISSIONS.has(permission);
  });

  electronSession.setPermissionRequestHandler((_webContents, permission, callback, details) => {
    if (permission === 'media') {
      const requestedTypes =
        details && 'mediaTypes' in details && Array.isArray(details.mediaTypes)
          ? details.mediaTypes
          : [];
      if (requestedTypes.includes('video')) {
        logger.warn('permissions', 'Denied camera permission request; only microphone is permitted.');
        callback(false);
        return;
      }
      logger.info('permissions', 'Granted explicit microphone audio permission.');
      callback(true);
      return;
    }

    if (ALLOWED_PERMISSIONS.has(permission)) {
      callback(true);
      return;
    }

    logger.warn('permissions', `Denied permission request: ${permission}`);
    callback(false);
  });
}
