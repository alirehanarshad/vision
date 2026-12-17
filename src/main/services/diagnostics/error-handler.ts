import { logger, redactSensitiveText } from './logger';

export function formatSafeError(err: unknown): string {
  if (err instanceof Error) {
    return redactSensitiveText(err.message || err.name);
  }
  if (typeof err === 'string') {
    return redactSensitiveText(err);
  }
  try {
    return redactSensitiveText(JSON.stringify(err));
  } catch {
    return 'Unknown error';
  }
}

export function handleMainError(context: string, err: unknown): string {
  const safeMessage = formatSafeError(err);
  logger.error(context, safeMessage);
  return safeMessage;
}
