# Screen Capture Pipeline

## Source Selection

`ScreenCaptureService` (`src/main/services/screen/screen-capture.ts`) enumerates displays and windows using Electron `desktopCapturer.getSources()` and registers `session.defaultSession.setDisplayMediaRequestHandler()` so `navigator.mediaDevices.getDisplayMedia()` binds strictly to the user's chosen source.

## Stale-Frame Protection

`ScreenVisionService` runs a 1-second watchdog timer. If no fresh frame is captured/transmitted within `staleFrameThresholdMs` (default 5 seconds), the status transitions to `stale`, `geminiTransmissionActive` becomes `false`, the UI displays a warning banner, and Gemini receives a system notice so it never pretends stale context is live.
