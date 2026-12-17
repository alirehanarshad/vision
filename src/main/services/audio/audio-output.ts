import { EventEmitter } from 'node:events';

export class AudioOutputService extends EventEmitter {
  private speaking = false;

  handleOutputChunk(chunk: { base64Pcm24k: string; mimeType: string }): void {
    this.speaking = true;
    this.emit('chunk', chunk);
  }

  interrupt(): void {
    this.speaking = false;
    this.emit('clear');
  }

  markIdle(): void {
    this.speaking = false;
  }

  isSpeaking(): boolean {
    return this.speaking;
  }
}
