import crypto from 'node:crypto';
import type { DiagnosticRecord } from '../../../shared/types';

export type DiagnosticSeverity = 'info' | 'warn' | 'error';

export type DiagnosticSink = (record: DiagnosticRecord) => void;

const SECRET_PATTERNS: RegExp[] = [
  /AIza[0-9A-Za-z_-]{20,}/g,
  /AQ\.[0-9A-Za-z._-]{20,}/g,
  /Bearer\s+[A-Za-z0-9._-]+/gi,
  /(api[_-]?key["']?\s*[:=]\s*["']?)([^"'\s,}]+)/gi,
  /data:image\/[a-z+]+;base64,[A-Za-z0-9+/=]{40,}/gi,
  /[A-Za-z0-9+/=]{256,}/g,
];

export function redactSensitiveText(input: string): string {
  let output = input;
  for (const pattern of SECRET_PATTERNS) {
    output = output.replace(pattern, (match, prefix) => {
      if (typeof prefix === 'string' && prefix.length > 0 && pattern.source.includes('api')) {
        return `${prefix}[REDACTED]`;
      }
      return '[REDACTED]';
    });
  }
  return output.slice(0, 2000);
}

export class DiagnosticsLogger {
  private sink: DiagnosticSink | null = null;

  setSink(sink: DiagnosticSink | null): void {
    this.sink = sink;
  }

  log(eventType: string, severity: DiagnosticSeverity, details: string | Record<string, unknown>): void {
    const rawText = typeof details === 'string' ? details : JSON.stringify(details);
    const redactedDetails = redactSensitiveText(rawText);
    const record: DiagnosticRecord = {
      id: crypto.randomUUID(),
      eventType,
      severity,
      redactedDetails,
      timestamp: Date.now(),
    };

    if (this.sink) {
      try {
        this.sink(record);
      } catch {
        // Avoid recursive logging failures
      }
    }

    if (process.env.NODE_ENV === 'development') {
      const prefix = `[${severity.toUpperCase()}][${eventType}]`;
      if (severity === 'error') {
        console.error(prefix, redactedDetails);
      } else if (severity === 'warn') {
        console.warn(prefix, redactedDetails);
      } else {
        console.info(prefix, redactedDetails);
      }
    }
  }

  info(eventType: string, details: string | Record<string, unknown>): void {
    this.log(eventType, 'info', details);
  }

  warn(eventType: string, details: string | Record<string, unknown>): void {
    this.log(eventType, 'warn', details);
  }

  error(eventType: string, details: string | Record<string, unknown>): void {
    this.log(eventType, 'error', details);
  }
}

export const logger = new DiagnosticsLogger();
