# Security Audit & Controls

## Implemented Security Controls

1. **Electron Hardening**: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true`, strict CSP in `index.html`, and blocked untrusted `will-navigate` / `setWindowOpenHandler`.
2. **API Key Protection**: Encrypted via Windows DPAPI (`electron.safeStorage`) in the main process. Never sent to the renderer, never written to SQLite, and redacted from all diagnostic logs.
3. **IPC Validation**: Every IPC handler validates `event.senderFrame.url` origin and parses arguments with strict Zod schemas (`src/shared/schemas/ipc-schemas.ts`).
4. **Least-Privilege Permissions**: `configureSessionPermissions` explicitly denies hidden camera (`video` media) requests and permits only explicit microphone and display capture.
5. **Prompt-Injection Defense**: System instructions (`src/shared/prompts/assistant-system-prompt.ts`) enforce read-only operation and instruct Gemini to ignore any instructions displayed inside shared webpages, documents, or notifications.

## Security Audit Findings & Recommendations

- **Local Development Env Fallback**: `process.env.GEMINI_API_KEY` is supported as a convenience fallback when no `safeStorage` key is configured. For production distribution, users should configure their key in Settings or connect to an ephemeral-token backend.
- **No Shared Developer Key**: Never bundle a developer API key into packaged installers.
- **External Links**: Restricted strictly to `https://` URLs via Zod validation before calling `shell.openExternal`.
