# Architecture Rules — Gemini Vision Companion

1. **Dual Independent Video Pipelines**
   - Pipeline A (Local Preview): Uses Electron `desktopCapturer` + `getDisplayMedia` -> `<video>` element at ~30 FPS. Zero dependency on Gemini latency.
   - Pipeline B (Gemini Visual Feed): Extracts resized JPEG frames at a validated rate strictly `<= model.maxVideoFps` (1 FPS), maintains an in-memory ring buffer only, and transmits over the persistent Gemini Live WebSocket in the main process.
2. **Process Separation**
   - Renderer handles UI, local video rendering, offscreen frame extraction, and Web Audio API (AudioWorklet mic capture + 24kHz PCM playback).
   - Main process owns the Gemini API key (`safeStorage`), Gemini Live WebSocket session, `ScreenVisionService`, SQLite database, and IPC validation.
3. **Truthful Status Indicators**
   - Never report `streaming_to_gemini` unless frames are actually being transmitted and acknowledged without staleness.
