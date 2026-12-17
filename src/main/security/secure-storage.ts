import fs from 'node:fs';
import path from 'node:path';
import type { ApiKeyStatus } from '../../shared/types';
import { logger } from '../services/diagnostics/logger';

export interface SafeStorageAdapter {
  isEncryptionAvailable(): boolean;
  encryptString(plainText: string): Buffer;
  decryptString(encrypted: Buffer): string;
}

export class SecureCredentialStorage {
  private readonly keyFilePath: string;
  private readonly adapter: SafeStorageAdapter;
  private cachedKey: string | null = null;

  constructor(storageDir: string, adapter: SafeStorageAdapter) {
    this.keyFilePath = path.join(storageDir, 'gemini-api-key.enc');
    this.adapter = adapter;
  }

  private maskKey(key: string): string {
    if (key.length <= 8) return '****';
    return `${key.slice(0, 4)}...${key.slice(-4)}`;
  }

  getApiKey(): string | null {
    if (this.cachedKey) {
      return this.cachedKey;
    }

    if (fs.existsSync(this.keyFilePath)) {
      try {
        if (!this.adapter.isEncryptionAvailable()) {
          logger.warn('secure_storage', 'OS encryption is unavailable; cannot decrypt stored API key.');
          return null;
        }
        const encrypted = fs.readFileSync(this.keyFilePath);
        const decrypted = this.adapter.decryptString(encrypted).trim();
        if (decrypted.length > 0) {
          this.cachedKey = decrypted;
          return decrypted;
        }
      } catch (err) {
        logger.error('secure_storage', `Failed to decrypt stored API key: ${String(err)}`);
      }
    }

    if (process.env.NODE_ENV === 'development') {
      const envKey = process.env.GEMINI_API_KEY?.trim();
      if (envKey && envKey.length > 0) {
        return envKey;
      }
    }

    return null;
  }

  setApiKey(apiKey: string): ApiKeyStatus {
    const raw = apiKey.trim();
    const extracted = raw.match(/(?:AIza[0-9A-Za-z_-]{20,}|AQ\.[0-9A-Za-z._-]{20,})/)?.[0];
    const trimmed = extracted ?? raw.replace(/\s+/g, '');
    if (trimmed.length < 10) {
      throw new Error('API key appears invalid (too short).');
    }

    if (!this.adapter.isEncryptionAvailable()) {
      throw new Error(
        'Operating system secure credential encryption (Windows DPAPI / safeStorage) is unavailable.'
      );
    }

    const dir = path.dirname(this.keyFilePath);
    fs.mkdirSync(dir, { recursive: true });

    const encrypted = this.adapter.encryptString(trimmed);
    const tempPath = `${this.keyFilePath}.tmp`;
    fs.writeFileSync(tempPath, encrypted, { mode: 0o600 });
    fs.renameSync(tempPath, this.keyFilePath);

    this.cachedKey = trimmed;
    logger.info('secure_storage', 'Gemini API key updated in OS secure storage.');
    return this.getStatus();
  }

  clearApiKey(): ApiKeyStatus {
    this.cachedKey = null;
    if (fs.existsSync(this.keyFilePath)) {
      fs.unlinkSync(this.keyFilePath);
      logger.info('secure_storage', 'Gemini API key removed from OS secure storage.');
    }
    return this.getStatus();
  }

  getStatus(): ApiKeyStatus {
    const encryptionAvailable = this.adapter.isEncryptionAvailable();

    if (fs.existsSync(this.keyFilePath) && encryptionAvailable) {
      const key = this.getApiKey();
      if (key) {
        return {
          isConfigured: true,
          source: 'secure_storage',
          encryptionAvailable,
          maskedPreview: this.maskKey(key),
        };
      }
    }

    if (process.env.NODE_ENV === 'development') {
      const envKey = process.env.GEMINI_API_KEY?.trim();
      if (envKey && envKey.length > 0) {
        return {
          isConfigured: true,
          source: 'env_dev',
          encryptionAvailable,
          maskedPreview: this.maskKey(envKey),
        };
      }
    }

    return {
      isConfigured: false,
      source: 'none',
      encryptionAvailable,
      maskedPreview: null,
    };
  }
}
