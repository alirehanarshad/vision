import { z } from 'zod';
import { GEMINI_VOICES } from '../constants/models';

export const selectScreenSourceSchema = z.object({
  sourceId: z.string().min(1).max(256),
  sourceName: z.string().min(1).max(256),
});

export const submitFrameSchema = z.object({
  base64Jpeg: z.string().min(16).max(4_000_000),
  width: z.number().int().min(64).max(7680),
  height: z.number().int().min(64).max(4320),
  capturedAt: z.number().int().positive(),
  captureLatencyMs: z.number().min(0).max(60_000).default(0),
  mimeType: z.enum(['image/jpeg', 'image/png']).default('image/jpeg'),
  urgent: z.boolean().optional().default(false),
});

export const previewStatsSchema = z.object({
  actualFps: z.number().min(0).max(240),
  width: z.number().int().min(0).max(7680),
  height: z.number().int().min(0).max(4320),
});

export const audioChunkSchema = z.object({
  base64Pcm16: z.string().min(4).max(512_000),
  sampleRate: z.literal(16000),
  capturedAt: z.number().int().positive(),
  hasSpeechActivity: z.boolean().optional().default(false),
});

export const setMicStateSchema = z.object({
  active: z.boolean(),
});

export const sendTextSchema = z.object({
  text: z.string().trim().min(1).max(4000),
});

export const updateSettingsSchema = z.object({
  modelId: z.string().min(1).max(128).optional(),
  voiceName: z.enum(GEMINI_VOICES).optional(),
  geminiFrameRate: z.number().min(0.2).max(1.0).optional(),
  previewTargetFps: z.number().int().min(15).max(60).optional(),
  previewQualityMode: z.enum(['auto', 'high', 'balanced', 'low_bandwidth']).optional(),
  previewResolution: z.enum(['1080p', '720p', '540p']).optional(),
  jpegQuality: z.number().min(0.3).max(0.95).optional(),
  outputVolume: z.number().min(0).max(1).optional(),
  autoReconnect: z.boolean().optional(),
  staleFrameThresholdMs: z.number().int().min(2000).max(30_000).optional(),
  saveTranscriptsLocally: z.boolean().optional(),
});

export const setApiKeySchema = z.object({
  apiKey: z.string().trim().min(10).max(256),
});

export const conversationIdSchema = z.object({
  conversationId: z.string().min(1).max(128),
});

export const openExternalSchema = z.object({
  url: z
    .string()
    .url()
    .refine((u) => u.startsWith('https://'), {
      message: 'Only HTTPS external URLs are permitted.',
    }),
});
