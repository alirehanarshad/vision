import type { IpcMainInvokeEvent, IpcMainEvent } from 'electron';
import type { z } from 'zod';
import { logger } from '../services/diagnostics/logger';

export function isTrustedSenderUrl(url: string, isDev: boolean): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    if (isDev) {
      return (
        (parsed.protocol === 'http:' && parsed.hostname === 'localhost' && parsed.port === '5173') ||
        parsed.protocol === 'file:'
      );
    }
    return parsed.protocol === 'file:';
  } catch {
    return false;
  }
}

export function assertTrustedIpcSender(event: IpcMainInvokeEvent | IpcMainEvent): void {
  const isDev = process.env.NODE_ENV === 'development';
  const senderUrl = event.senderFrame?.url ?? '';
  if (!isTrustedSenderUrl(senderUrl, isDev)) {
    logger.warn('ipc_security', `Blocked untrusted IPC sender origin: ${senderUrl || 'unknown'}`);
    throw new Error('Unauthorized IPC sender origin.');
  }
}

export function validateIpcPayload<S extends z.ZodTypeAny>(
  schema: S,
  payload: unknown,
  channel: string
): z.output<S> {
  const parsed = schema.safeParse(payload);
  if (!parsed.success) {
    logger.warn('ipc_validation', `Invalid payload on ${channel}: ${parsed.error.message}`);
    throw new Error(`Invalid IPC payload on ${channel}`);
  }
  return parsed.data;
}
