---
name: project-quality
description: Verification checklist and engineering standards for Gemini Vision Companion
---

# Project Quality Checklist

1. Verify dual video pipelines remain completely decoupled (30 FPS local preview vs <= 1 FPS Gemini JPEG stream).
2. Verify `npm run typecheck`, `npm test`, and `npm run build` all pass cleanly.
3. Verify no secrets or raw media are written to disk or exposed to the renderer.
4. Verify stale-frame detection, pause/resume notices, and barge-in audio interruption work reliably.
