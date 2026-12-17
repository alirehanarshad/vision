export class AudioInputService {
  private micActive = false;
  private lastInputLatencyMs = 0;
  private lastSpeechTurnTs = 0;

  setMicActive(active: boolean): void {
    this.micActive = active;
  }

  isMicActive(): boolean {
    return this.micActive;
  }

  recordChunk(capturedAt: number, hasSpeechActivity: boolean): { isNewVoiceTurn: boolean; latencyMs: number } {
    const now = Date.now();
    this.lastInputLatencyMs = Math.max(0, now - capturedAt);

    let isNewVoiceTurn = false;
    if (hasSpeechActivity && now - this.lastSpeechTurnTs > 2000) {
      isNewVoiceTurn = true;
      this.lastSpeechTurnTs = now;
    }

    return {
      isNewVoiceTurn,
      latencyMs: this.lastInputLatencyMs,
    };
  }

  getLastInputLatencyMs(): number {
    return this.lastInputLatencyMs;
  }

  reset(): void {
    this.micActive = false;
    this.lastInputLatencyMs = 0;
    this.lastSpeechTurnTs = 0;
  }
}
