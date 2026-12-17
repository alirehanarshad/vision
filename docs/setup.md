# Setup & API Guide

## Prerequisites

- Windows 10 or Windows 11 (x64)
- Node.js 20+ (Node 22 recommended for latest `@google/genai` engine metadata)
- A Google Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey)

## Installation

```powershell
npm install
npm run dev
```

## Configuring Your Gemini API Key

1. Launch **Gemini Vision Companion**.
2. Click **Settings** in the top navigation or bottom control bar.
3. Paste your Gemini API key and click **Save Securely**.
4. The key is encrypted using Windows DPAPI (`electron.safeStorage`) and stored locally in `%APPDATA%\gemini-vision-companion\gemini-api-key.enc`.

> **Quotas & Billing**: Gemini Live API sessions consume audio and image input tokens (approximately 32 tokens/sec for audio and ~258 tokens per video frame) plus audio output tokens. Check current Google AI Studio pricing and rate limits for your account tier.
