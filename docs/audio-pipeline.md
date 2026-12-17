# Audio Pipeline

## Microphone Capture (Input)

- Uses `navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false })`.
- A dedicated `AudioWorkletProcessor` (`public/worklets/pcm-capture-processor.js`) downsamples microphone audio to **16 kHz 16-bit signed PCM mono** in 512-sample (~32 ms) chunks and computes RMS voice activity.
- Voice activity triggers `ScreenVisionService.flushFreshFrameForVoiceTurn()` when the API frame rate allows it, ensuring Gemini sees the latest screen right as the user asks a question.

## Native Voice Playback (Output)

- Incoming 24 kHz PCM16 chunks are decoded into `AudioBuffer`s and scheduled seamlessly on a 24 kHz `AudioContext` through a `GainNode` for real-time volume control.
- Clicking **Stop Speaking** or triggering server-side barge-in immediately stops all scheduled `AudioBufferSourceNode`s and resets the playback clock.
