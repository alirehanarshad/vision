import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';

export const settings = sqliteTable('settings', {
  id: text('id').primaryKey(),
  key: text('key').notNull().unique(),
  value: text('value').notNull(),
  updatedAt: integer('updated_at').notNull(),
});

export const conversations = sqliteTable('conversations', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  startedAt: integer('started_at').notNull(),
  endedAt: integer('ended_at'),
  createdAt: integer('created_at').notNull(),
});

export const messages = sqliteTable('messages', {
  id: text('id').primaryKey(),
  conversationId: text('conversation_id')
    .notNull()
    .references(() => conversations.id, { onDelete: 'cascade' }),
  role: text('role').notNull(),
  transcript: text('transcript').notNull(),
  timestamp: integer('timestamp').notNull(),
});

export const sessionMetadata = sqliteTable('session_metadata', {
  id: text('id').primaryKey(),
  conversationId: text('conversation_id')
    .notNull()
    .references(() => conversations.id, { onDelete: 'cascade' }),
  modelName: text('model_name').notNull(),
  sessionStatus: text('session_status').notNull(),
  startedAt: integer('started_at').notNull(),
  endedAt: integer('ended_at'),
});

export const diagnostics = sqliteTable('diagnostics', {
  id: text('id').primaryKey(),
  eventType: text('event_type').notNull(),
  severity: text('severity').notNull(),
  redactedDetails: text('redacted_details').notNull(),
  timestamp: integer('timestamp').notNull(),
});
