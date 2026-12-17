# Testing Report & Strategy

## Automated Test Suites

Run all suites with `npm test`:

- **Unit (`src/tests/unit/screen-pipeline.test.ts`)**: `FrameBuffer` eviction & memory clear, `FrameScheduler` 1 FPS ceiling enforcement, `ScreenVisionService` truthful status, pause halt, stale-frame detection, and stop cleanup.
- **Integration (`src/tests/integration/gemini-live-session.test.ts`)**: Persistent multimodal `SessionManager` streaming screen frames + 16 kHz audio, receiving 24 kHz audio + transcripts saved to SQLite, barge-in interruption, and pause/stop notices.
- **Security (`src/tests/security/security-controls.test.ts`)**: Diagnostic redaction of API keys & base64 blobs, `safeStorage` encryption & masking, IPC origin validation, Zod schema enforcement, and model FPS validation.
- **E2E Scenarios (`src/tests/e2e/multimodal-scenarios.test.ts`)**: Deterministic verification of Scenarios A–G (identify screen, locate UI element, explain error, screen change update, pause notice, network disconnect auto-recovery, and full stop cleanup).
