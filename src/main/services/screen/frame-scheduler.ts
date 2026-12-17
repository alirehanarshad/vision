/**
 * Enforces the selected Gemini Live model's documented video frame-input limit.
 * Never permits frame rates above maxAllowedFps (1.0 FPS for current Live API models).
 */
export class FrameScheduler {
  private configuredFps: number;
  private maxAllowedFps: number;
  private lastSentAt: number | null = null;
  private sentTimestamps: number[] = [];

  constructor(configuredFps = 1.0, maxAllowedFps = 1.0) {
    this.maxAllowedFps = Math.max(0.1, maxAllowedFps);
    this.configuredFps = this.clampFps(configuredFps, this.maxAllowedFps);
  }

  private clampFps(fps: number, maxFps: number): number {
    if (!Number.isFinite(fps) || fps <= 0) return Math.min(1.0, maxFps);
    return Math.min(Math.max(fps, 0.2), maxFps);
  }

  updateLimits(configuredFps: number, maxAllowedFps: number): void {
    this.maxAllowedFps = Math.max(0.1, maxAllowedFps);
    this.configuredFps = this.clampFps(configuredFps, this.maxAllowedFps);
  }

  getConfiguredFps(): number {
    return this.configuredFps;
  }

  getMaxAllowedFps(): number {
    return this.maxAllowedFps;
  }

  getMinIntervalMs(): number {
    return Math.ceil(1000 / this.configuredFps);
  }

  canTransmitNow(now = Date.now(), urgent = false): boolean {
    if (this.lastSentAt === null) {
      return true; // Always allow the immediate first frame when sharing begins
    }
    const elapsed = now - this.lastSentAt;
    const minInterval = this.getMinIntervalMs();

    if (urgent) {
      // Even for urgent voice-turn fresh frames, strictly respect the model's hard maxAllowedFps floor
      const hardFloorMs = Math.ceil(1000 / this.maxAllowedFps);
      return elapsed >= hardFloorMs;
    }

    return elapsed >= minInterval;
  }

  recordTransmission(now = Date.now()): void {
    this.lastSentAt = now;
    this.sentTimestamps.push(now);
    this.pruneWindow(now);
  }

  getActualFps(now = Date.now()): number {
    this.pruneWindow(now);
    if (this.sentTimestamps.length === 0) return 0;
    const windowSec = 5;
    return Number((this.sentTimestamps.length / windowSec).toFixed(2));
  }

  getMsSinceLastSent(now = Date.now()): number | null {
    if (this.lastSentAt === null) return null;
    return Math.max(0, now - this.lastSentAt);
  }

  reset(): void {
    this.lastSentAt = null;
    this.sentTimestamps = [];
  }

  private pruneWindow(now: number): void {
    const cutoff = now - 5000;
    while (this.sentTimestamps.length > 0 && this.sentTimestamps[0] < cutoff) {
      this.sentTimestamps.shift();
    }
  }
}
