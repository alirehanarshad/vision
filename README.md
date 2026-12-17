# Vision

A live model built by me.

Built with **Electron**, **React**, **TypeScript**, **Tailwind CSS**, **SQLite (Drizzle ORM + sql.js)**, and the official **Google Gemini Live API (`@google/genai`)**.

Share your screen once. Gemini Vision Companion displays a smooth **~30 FPS local live preview** while continuously streaming **validated JPEG screen frames (up to 1 FPS)** and **live 16 kHz PCM microphone audio** over a single persistent Gemini Live WebSocket session—and responds naturally with **24 kHz native spoken audio** and live transcripts.

## Key Capabilities

- **Two Independent Video Pipelines**:
  - **Pipeline A (Local Preview)**: Direct Electron `desktopCapturer` / `getDisplayMedia` stream rendered in `<video>` at ~30 FPS, preserving aspect ratio, supporting fullscreen & floating always-on-top mode.
  - **Pipeline B (Gemini Visual Feed)**: Offscreen canvas JPEG extractor + main-process `ScreenVisionService` enforcing the selected Gemini Live model's documented **1 FPS** maximum rate, with an in-memory ring buffer, stale-frame detection, and instant pause/stop halt.
- **Persistent Multimodal Voice Conversation**:
  - Web Audio API `AudioWorklet` downsamples microphone input to 16 kHz PCM16 mono with voice-activity detection.
  - Native 24 kHz PCM16 Gemini voice playback with low-latency scheduling and instant barge-in / Stop Speaking interruption.
- **Local-First & Private**:
  - API key encrypted via Windows DPAPI (`electron.safeStorage`) and never exposed to the React renderer.
  - Local SQLite database stores settings, conversation transcripts, session metadata, and redacted diagnostics only—never screenshots, screen recordings, raw audio, or API keys.

## Quick Start

```powershell
npm install
npm run dev
```

1. Open **Settings** inside the app and save your Gemini API key (get one at https://aistudio.google.com/apikey).
2. Click **Start Screen Sharing** and select a monitor or application window.
3. Click **Start Assistant** and speak naturally about what is on your screen.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Vite renderer + Electron main process in development mode |
| `npm run typecheck` | Type-check renderer, main, and preload TypeScript configs |
| `npm test` | Run unit, integration, security, and E2E scenario tests (Vitest) |
| `npm run build` | Build production renderer, main, and preload bundles |
| `npm run package:win` | Build Windows NSIS installer and portable executable in `release/` |

## Documentation

- [Architecture](docs/architecture.md)
- [Setup & API Guide](docs/setup.md)
- [Gemini Live Integration](docs/gemini-integration.md)
- [Screen Capture Pipeline](docs/screen-capture.md)
- [Audio Pipeline](docs/audio-pipeline.md)
- [Security Audit & Controls](docs/security.md)
- [Privacy Policy & Guarantees](docs/privacy.md)
- [Testing Report](docs/testing.md)
- [Deployment & Packaging](docs/deployment.md)
