import { ipcMain } from 'electron';
import { IPC_CHANNELS } from '../../shared/constants/ipc-channels';
import { audioChunkSchema, setMicStateSchema } from '../../shared/schemas/ipc-schemas';
import { assertTrustedIpcSender, validateIpcPayload } from '../security/ipc-validation';
import type { SessionManager } from '../services/gemini/session-manager';

export function registerAudioIpc(sessionManager: SessionManager): void {
  ipcMain.on(IPC_CHANNELS.AUDIO_SEND_CHUNK, (event, payload: unknown) => {
    assertTrustedIpcSender(event);
    const data = validateIpcPayload(audioChunkSchema, payload, IPC_CHANNELS.AUDIO_SEND_CHUNK);
    sessionManager.handleIncomingAudioChunk(
      data.base64Pcm16,
      data.capturedAt,
      data.hasSpeechActivity
    );
  });

  ipcMain.handle(IPC_CHANNELS.AUDIO_SET_MIC_STATE, (event, payload: unknown) => {
    assertTrustedIpcSender(event);
    const data = validateIpcPayload(setMicStateSchema, payload, IPC_CHANNELS.AUDIO_SET_MIC_STATE);
    sessionManager.audio.input.setMicActive(data.active);
    return sessionManager.getSnapshot();
  });

  ipcMain.handle(IPC_CHANNELS.AUDIO_INTERRUPT, (event) => {
    assertTrustedIpcSender(event);
    sessionManager.interruptAssistant();
    return { ok: true };
  });
}
