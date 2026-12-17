import type { LiveServerMessage } from '@google/genai';

export interface ParsedServerEvents {
  audioChunks: { base64Pcm24k: string; mimeType: string }[];
  inputTranscriptDelta: string | null;
  outputTranscriptDelta: string | null;
  textParts: string[];
  interrupted: boolean;
  turnComplete: boolean;
  setupComplete: boolean;
}

export function parseLiveServerMessage(message: LiveServerMessage): ParsedServerEvents {
  const result: ParsedServerEvents = {
    audioChunks: [],
    inputTranscriptDelta: null,
    outputTranscriptDelta: null,
    textParts: [],
    interrupted: false,
    turnComplete: false,
    setupComplete: Boolean(message.setupComplete),
  };

  const serverContent = message.serverContent;
  if (!serverContent) {
    return result;
  }

  if (serverContent.interrupted) {
    result.interrupted = true;
  }

  if (serverContent.turnComplete) {
    result.turnComplete = true;
  }

  if (serverContent.inputTranscription?.text) {
    result.inputTranscriptDelta = serverContent.inputTranscription.text;
  }

  if (serverContent.outputTranscription?.text) {
    result.outputTranscriptDelta = serverContent.outputTranscription.text;
  }

  const parts = serverContent.modelTurn?.parts ?? [];
  for (const part of parts) {
    if (part.inlineData?.data && part.inlineData.mimeType?.startsWith('audio/')) {
      result.audioChunks.push({
        base64Pcm24k: part.inlineData.data,
        mimeType: part.inlineData.mimeType,
      });
    }
    if (typeof part.text === 'string' && part.text.trim().length > 0) {
      result.textParts.push(part.text);
    }
  }

  return result;
}
