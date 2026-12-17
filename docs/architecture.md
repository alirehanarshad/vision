# Architecture — Gemini Vision Companion

## Dual Independent Video Pipelines

Gemini Vision Companion strictly decouples local preview rendering from AI visual ingestion:

1. **Pipeline A — Local Live Screen Preview (~30 FPS)**
   - Runs in the Electron renderer via `navigator.mediaDevices.getDisplayMedia()` authorized by the main-process `session.defaultSession.setDisplayMediaRequestHandler`.
   - Feeds an HTML `<video>` element directly with zero JPEG re-encoding and zero dependency on Gemini API latency.
   - Measured independently via `requestVideoFrameCallback`.

2. **Pipeline B — Continuous Gemini Visual Feed (≤ 1 FPS)**
   - Extracts resized frames (`1080p` / `720p` / `540p`) to JPEG in an offscreen `<canvas>` and submits them over typed IPC to `ScreenVisionService` in the main process.
   - `FrameBuffer` maintains a temporary in-memory ring buffer (capacity 5) that is cleared on pause, stop, or session end.
   - `FrameScheduler` strictly enforces the selected model's documented frame-rate limit (`maxVideoFps = 1.0`).
   - `ScreenVisionService` monitors staleness (`staleFrameThresholdMs`), halts immediately on pause/stop, and informs Gemini via system notices whenever the screen feed is paused or stale.

## Process Boundary

- **Main Process (`src/main/`)**: Owns the Gemini API key (`safeStorage`), `@google/genai` Live WebSocket connection (`GeminiLiveService`), `SessionManager`, `ScreenVisionService`, `ScreenCaptureService`, and SQLite (`LocalDatabaseService`).
- **Preload (`src/preload/`)**: Exposes a narrow, strongly-typed `window.companionApi` via `contextBridge`.
- **Renderer (`src/renderer/`)**: React 19 + Tailwind CSS video-call studio, Zustand stores, `useScreenCapture`, and `useAudio` (`AudioWorklet` + Web Audio playback).
