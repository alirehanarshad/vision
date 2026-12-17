# Coding Standards — Gemini Vision Companion

- Strict TypeScript (`strict: true`); avoid `any`.
- Shared contracts live exclusively in `src/shared/`.
- Use typed IPC channels from `src/shared/constants/ipc-channels.ts`.
- Never log API keys, raw audio buffers, or base64 image payloads in diagnostics.
- Keep UI components modular, accessible, and responsive.
