/**
 * AudioWorkletProcessor that downsamples microphone audio to 16 kHz 16-bit PCM mono
 * and detects basic voice activity (RMS energy) for barge-in and fresh-frame triggers.
 */
class PcmCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.targetSampleRate = 16000;
    this.chunkSize = 512; // 32ms at 16kHz
    this.buffer = new Int16Array(this.chunkSize);
    this.bufferIndex = 0;
    this.resampleCarry = 0;
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || !input[0] || input[0].length === 0) {
      return true;
    }

    const channel = input[0];
    const ratio = sampleRate / this.targetSampleRate;
    let sumSq = 0;

    for (let i = 0; i < channel.length; i++) {
      sumSq += channel[i] * channel[i];
    }
    const rms = Math.sqrt(sumSq / channel.length);
    const hasSpeechActivity = rms > 0.018;

    let pos = this.resampleCarry;
    while (pos < channel.length) {
      const idx = Math.floor(pos);
      const sample = Math.max(-1, Math.min(1, channel[idx]));
      this.buffer[this.bufferIndex++] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;

      if (this.bufferIndex >= this.chunkSize) {
        const copy = new Int16Array(this.buffer);
        this.port.postMessage(
          {
            pcm16: copy.buffer,
            hasSpeechActivity,
            rms,
            capturedAt: Date.now(),
          },
          [copy.buffer]
        );
        this.bufferIndex = 0;
      }
      pos += ratio;
    }
    this.resampleCarry = pos - channel.length;
    return true;
  }
}

registerProcessor('pcm-capture-processor', PcmCaptureProcessor);
