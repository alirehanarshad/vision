import { describe, it, expect } from 'vitest';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { SecureCredentialStorage } from '../../main/security/secure-storage';
import { isTrustedSenderUrl } from '../../main/security/ipc-validation';
import { redactSensitiveText } from '../../main/services/diagnostics/logger';
import { resolveAndValidateLiveConfig } from '../../main/services/gemini/model-config';
import {
  openExternalSchema,
  updateSettingsSchema,
} from '../../shared/schemas/ipc-schemas';
import { DEFAULT_APP_SETTINGS } from '../../shared/types';

describe('Security Controls & Privacy Guarantees', () => {
  it('redacts API keys, bearer tokens, and base64 image blobs from diagnostics', () => {
    const raw =
      'Error with key AIzaSyD1234567890abcdefghijklmno and Bearer eyJhbGciOiJIUzI1NiJ9 and data:image/jpeg;base64,' +
      'A'.repeat(120);
    const redacted = redactSensitiveText(raw);

    expect(redacted).not.toContain('AIzaSyD1234567890abcdefghijklmno');
    expect(redacted).not.toContain('eyJhbGciOiJIUzI1NiJ9');
    expect(redacted).not.toContain('A'.repeat(60));
    expect(redacted).toContain('[REDACTED]');
  });

  it('encrypts API key in secure storage and never exposes plaintext in status', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gvc-sec-'));
    try {
      const storage = new SecureCredentialStorage(tmpDir, {
        isEncryptionAvailable: () => true,
        encryptString: (text) => Buffer.from(`ENC:${text}`, 'utf8'),
        decryptString: (buf) => buf.toString('utf8').replace(/^ENC:/, ''),
      });

      const status = storage.setApiKey('AIzaSySuperSecretKey987654321');
      expect(status.isConfigured).toBe(true);
      expect(status.source).toBe('secure_storage');
      expect(status.maskedPreview).toBe('AIza...4321');
      expect(JSON.stringify(status)).not.toContain('SuperSecretKey');

      // Refuses saving if OS encryption is unavailable
      const noEnc = new SecureCredentialStorage(tmpDir, {
        isEncryptionAvailable: () => false,
        encryptString: () => Buffer.alloc(0),
        decryptString: () => '',
      });
      expect(() => noEnc.setApiKey('AIzaSySuperSecretKey987654321')).toThrow(/unavailable/i);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('blocks untrusted IPC sender origins', () => {
    expect(isTrustedSenderUrl('http://localhost:5173/', true)).toBe(true);
    expect(isTrustedSenderUrl('file:///C:/app/dist/renderer/index.html', false)).toBe(true);
    expect(isTrustedSenderUrl('http://localhost:5173/', false)).toBe(false);
    expect(isTrustedSenderUrl('https://malicious.example.com/', true)).toBe(false);
    expect(isTrustedSenderUrl('javascript:alert(1)', true)).toBe(false);
  });

  it('rejects unsupported frame rates and non-HTTPS external URLs via Zod and model validation', () => {
    expect(updateSettingsSchema.safeParse({ geminiFrameRate: 30 }).success).toBe(false);
    expect(updateSettingsSchema.safeParse({ geminiFrameRate: 1.0 }).success).toBe(true);

    expect(openExternalSchema.safeParse({ url: 'https://aistudio.google.com' }).success).toBe(true);
    expect(openExternalSchema.safeParse({ url: 'http://insecure.local' }).success).toBe(false);
    expect(openExternalSchema.safeParse({ url: 'file:///C:/Windows/cmd.exe' }).success).toBe(false);

    expect(() =>
      resolveAndValidateLiveConfig({
        ...DEFAULT_APP_SETTINGS,
        geminiFrameRate: 10,
      })
    ).toThrow(/exceeds documented limit/i);
  });
});
