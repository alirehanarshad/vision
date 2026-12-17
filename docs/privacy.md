# Privacy Guarantees

- **Explicit Opt-In**: Screen sharing and microphone capture never start automatically on app launch.
- **Visible Indicators**: Separate status pills display local capture, Gemini visual transmission, connection, microphone, listening, and speaking states.
- **Immediate Halt**: Clicking **Pause**, **Stop Sharing**, or **End Conversation** immediately stops frame extraction, halts transmission, clears the in-memory ring buffer, and releases media tracks.
- **No Permanent Media Storage**: Screenshots, video recordings, and raw microphone audio are never written to disk or SQLite. Only text transcripts (optional, toggleable in Settings), session metadata, and redacted diagnostic logs are stored locally and can be deleted at any time from the History page.
