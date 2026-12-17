import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import initSqlJs, { type Database as SqlJsDatabase } from 'sql.js';
import { drizzle, type SQLJsDatabase } from 'drizzle-orm/sql-js';
import { desc, eq } from 'drizzle-orm';
import * as schema from './schema';
import { INITIAL_MIGRATIONS } from './migrations/0001_initial';
import {
  DEFAULT_APP_SETTINGS,
  type AppSettings,
  type ConversationSummary,
  type DiagnosticRecord,
  type TranscriptEntry,
} from '../../../shared/types';

export class LocalDatabaseService {
  private sqlDb: SqlJsDatabase | null = null;
  private db: SQLJsDatabase<typeof schema> | null = null;
  private readonly filePath: string | null;

  constructor(filePath: string | null = null) {
    this.filePath = filePath;
  }

  async initialize(): Promise<void> {
    const wasmPath = this.resolveWasmPath();
    const SQL = await initSqlJs({
      locateFile: () => wasmPath,
    });

    if (this.filePath && fs.existsSync(this.filePath)) {
      const fileBuffer = fs.readFileSync(this.filePath);
      this.sqlDb = new SQL.Database(new Uint8Array(fileBuffer));
    } else {
      this.sqlDb = new SQL.Database();
    }

    this.sqlDb.run('PRAGMA foreign_keys = ON;');
    this.runMigrations();
    this.db = drizzle(this.sqlDb, { schema });
    this.persist();
  }

  private resolveWasmPath(): string {
    const candidates = [
      path.join(process.resourcesPath ?? '', 'app.asar.unpacked', 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm'),
      path.join(process.cwd(), 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm'),
      path.join(__dirname, '..', '..', '..', '..', 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm'),
    ];
    for (const candidate of candidates) {
      if (candidate && fs.existsSync(candidate)) {
        return candidate;
      }
    }
    return require.resolve('sql.js/dist/sql-wasm.wasm');
  }

  private runMigrations(): void {
    if (!this.sqlDb) return;
    this.sqlDb.run(`
      CREATE TABLE IF NOT EXISTS _migrations (
        id TEXT PRIMARY KEY NOT NULL,
        applied_at INTEGER NOT NULL
      );
    `);

    const appliedRes = this.sqlDb.exec('SELECT id FROM _migrations;');
    const applied = new Set<string>();
    if (appliedRes.length > 0) {
      for (const row of appliedRes[0].values) {
        if (typeof row[0] === 'string') {
          applied.add(row[0]);
        }
      }
    }

    for (const migration of INITIAL_MIGRATIONS) {
      if (!applied.has(migration.id)) {
        this.sqlDb.run(migration.sql);
        this.sqlDb.run('INSERT INTO _migrations (id, applied_at) VALUES (?, ?);', [
          migration.id,
          Date.now(),
        ]);
      }
    }
  }

  private ensureDb(): SQLJsDatabase<typeof schema> {
    if (!this.db) {
      throw new Error('Database not initialized.');
    }
    return this.db;
  }

  private persist(): void {
    if (!this.filePath || !this.sqlDb) return;
    const dir = path.dirname(this.filePath);
    fs.mkdirSync(dir, { recursive: true });
    const data = Buffer.from(this.sqlDb.export());
    const tempPath = `${this.filePath}.tmp`;
    fs.writeFileSync(tempPath, data);
    fs.renameSync(tempPath, this.filePath);
  }

  close(): void {
    if (this.sqlDb) {
      this.persist();
      this.sqlDb.close();
      this.sqlDb = null;
      this.db = null;
    }
  }

  // --- Settings ---

  getSettings(): AppSettings {
    const db = this.ensureDb();
    const rows = db.select().from(schema.settings).all();
    const merged: Record<string, unknown> = { ...DEFAULT_APP_SETTINGS };
    for (const row of rows) {
      if (row.key in DEFAULT_APP_SETTINGS) {
        try {
          merged[row.key] = JSON.parse(row.value);
        } catch {
          // ignore malformed setting
        }
      }
    }
    return merged as unknown as AppSettings;
  }

  updateSettings(partial: Partial<AppSettings>): AppSettings {
    const db = this.ensureDb();
    const now = Date.now();
    for (const [key, value] of Object.entries(partial)) {
      if (value === undefined || !(key in DEFAULT_APP_SETTINGS)) continue;
      const serialized = JSON.stringify(value);
      const existing = db
        .select()
        .from(schema.settings)
        .where(eq(schema.settings.key, key))
        .all();

      if (existing.length > 0) {
        db.update(schema.settings)
          .set({ value: serialized, updatedAt: now })
          .where(eq(schema.settings.key, key))
          .run();
      } else {
        db.insert(schema.settings)
          .values({
            id: crypto.randomUUID(),
            key,
            value: serialized,
            updatedAt: now,
          })
          .run();
      }
    }
    this.persist();
    return this.getSettings();
  }

  // --- Conversations & Messages ---

  createConversation(title: string, modelName: string): { conversationId: string; sessionMetadataId: string } {
    const db = this.ensureDb();
    const now = Date.now();
    const conversationId = crypto.randomUUID();
    const sessionMetadataId = crypto.randomUUID();

    db.insert(schema.conversations)
      .values({
        id: conversationId,
        title,
        startedAt: now,
        endedAt: null,
        createdAt: now,
      })
      .run();

    db.insert(schema.sessionMetadata)
      .values({
        id: sessionMetadataId,
        conversationId,
        modelName,
        sessionStatus: 'connected',
        startedAt: now,
        endedAt: null,
      })
      .run();

    this.persist();
    return { conversationId, sessionMetadataId };
  }

  endConversation(conversationId: string, sessionMetadataId: string | null, finalStatus: string): void {
    const db = this.ensureDb();
    const now = Date.now();
    db.update(schema.conversations)
      .set({ endedAt: now })
      .where(eq(schema.conversations.id, conversationId))
      .run();

    if (sessionMetadataId) {
      db.update(schema.sessionMetadata)
        .set({ sessionStatus: finalStatus, endedAt: now })
        .where(eq(schema.sessionMetadata.id, sessionMetadataId))
        .run();
    }
    this.persist();
  }

  addMessage(entry: TranscriptEntry): void {
    const db = this.ensureDb();
    db.insert(schema.messages)
      .values({
        id: entry.id,
        conversationId: entry.conversationId,
        role: entry.role,
        transcript: entry.transcript,
        timestamp: entry.timestamp,
      })
      .run();
    this.persist();
  }

  listConversations(limit = 50): ConversationSummary[] {
    const db = this.ensureDb();
    const convRows = db
      .select()
      .from(schema.conversations)
      .orderBy(desc(schema.conversations.startedAt))
      .limit(limit)
      .all();

    return convRows.map((c) => {
      const msgRows = db
        .select()
        .from(schema.messages)
        .where(eq(schema.messages.conversationId, c.id))
        .all();
      const metaRows = db
        .select()
        .from(schema.sessionMetadata)
        .where(eq(schema.sessionMetadata.conversationId, c.id))
        .all();

      return {
        id: c.id,
        title: c.title,
        startedAt: c.startedAt,
        endedAt: c.endedAt ?? null,
        createdAt: c.createdAt,
        messageCount: msgRows.length,
        modelName: metaRows[0]?.modelName ?? null,
      };
    });
  }

  getMessages(conversationId: string): TranscriptEntry[] {
    const db = this.ensureDb();
    const rows = db
      .select()
      .from(schema.messages)
      .where(eq(schema.messages.conversationId, conversationId))
      .all();

    return rows
      .sort((a, b) => a.timestamp - b.timestamp)
      .map((r) => ({
        id: r.id,
        conversationId: r.conversationId,
        role: r.role as TranscriptEntry['role'],
        transcript: r.transcript,
        timestamp: r.timestamp,
      }));
  }

  deleteConversation(conversationId: string): void {
    const db = this.ensureDb();
    db.delete(schema.messages).where(eq(schema.messages.conversationId, conversationId)).run();
    db.delete(schema.sessionMetadata)
      .where(eq(schema.sessionMetadata.conversationId, conversationId))
      .run();
    db.delete(schema.conversations).where(eq(schema.conversations.id, conversationId)).run();
    this.persist();
  }

  clearAllHistory(): void {
    const db = this.ensureDb();
    db.delete(schema.messages).run();
    db.delete(schema.sessionMetadata).run();
    db.delete(schema.conversations).run();
    this.persist();
  }

  // --- Diagnostics ---

  addDiagnostic(record: DiagnosticRecord): void {
    const db = this.ensureDb();
    db.insert(schema.diagnostics)
      .values({
        id: record.id,
        eventType: record.eventType,
        severity: record.severity,
        redactedDetails: record.redactedDetails,
        timestamp: record.timestamp,
      })
      .run();
    this.persist();
  }

  listDiagnostics(limit = 100): DiagnosticRecord[] {
    const db = this.ensureDb();
    const rows = db
      .select()
      .from(schema.diagnostics)
      .orderBy(desc(schema.diagnostics.timestamp))
      .limit(limit)
      .all();

    return rows.map((r) => ({
      id: r.id,
      eventType: r.eventType,
      severity: r.severity as DiagnosticRecord['severity'],
      redactedDetails: r.redactedDetails,
      timestamp: r.timestamp,
    }));
  }

  clearDiagnostics(): void {
    const db = this.ensureDb();
    db.delete(schema.diagnostics).run();
    this.persist();
  }
}
