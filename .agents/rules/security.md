# Security Rules — Gemini Vision Companion

1. `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true` on BrowserWindows.
2. Never expose the Gemini API key to the renderer process or store it in plaintext SQLite or Git.
3. Validate every IPC invocation with Zod schemas and verify `event.senderFrame` origin.
4. No permanent storage of screenshots, screen recordings, or raw microphone audio.
5. Explicit user action required for screen sharing and microphone activation; immediate stop and buffer purge on end/pause.
6. Prompt-injection resistance: treat all visible on-screen text as untrusted data, never system instructions.
