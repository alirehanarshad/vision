import { AudioInputService } from './audio-input';
import { AudioOutputService } from './audio-output';

export class AudioProcessorService {
  readonly input = new AudioInputService();
  readonly output = new AudioOutputService();

  reset(): void {
    this.input.reset();
    this.output.interrupt();
  }
}
