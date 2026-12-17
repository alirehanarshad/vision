# Gemini Live API Integration

## Official SDK & Protocol

- SDK: `@google/genai` (`GoogleGenAI` configured with `httpOptions: { apiVersion: 'v1beta' }`)
- Endpoint: Persistent WebSocket (`BidiGenerateContent`) opened via `ai.live.connect()` in `src/main/services/gemini/live-connection.ts`.
- Supported configurable models (`src/shared/constants/models.ts`):
  - `gemini-2.5-flash-native-audio-preview-12-2025` (default)
  - `gemini-live-duplex-1`
  - `gemini-live-1`

## Multimodal Input & Output

- **Video input**: Individual JPEG frames sent via `session.sendRealtimeInput({ video: { mimeType: 'image/jpeg', data } })` at a validated rate `<= 1.0 FPS`.
- **Audio input**: Raw 16-bit little-endian PCM mono at 16 kHz sent via `session.sendRealtimeInput({ audio: { mimeType: 'audio/pcm;rate=16000', data } })`.
- **Audio output**: Native 24 kHz 16-bit PCM chunks returned in `serverContent.modelTurn.parts[].inlineData`.
- **Transcriptions**: Enabled via `inputAudioTranscription: {}` and `outputAudioTranscription: {}`.
- **Interruptions**: `serverContent.interrupted` and local user barge-in immediately clear the Web Audio playback queue.
