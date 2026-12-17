import type { FrameMetadata } from '../../../shared/types';

export interface BufferedFrame {
  metadata: FrameMetadata;
  base64Data: string;
}

/**
 * In-memory ring buffer for temporary screen frames.
 * Never persists image data to disk and is immediately cleared on pause/stop.
 */
export class FrameBuffer {
  private readonly capacity: number;
  private frames: BufferedFrame[] = [];

  constructor(capacity = 5) {
    this.capacity = Math.max(1, capacity);
  }

  push(frame: BufferedFrame): void {
    this.frames.push(frame);
    if (this.frames.length > this.capacity) {
      const evicted = this.frames.shift();
      if (evicted) {
        evicted.base64Data = '';
      }
    }
  }

  getLatest(): BufferedFrame | null {
    if (this.frames.length === 0) return null;
    return this.frames[this.frames.length - 1];
  }

  getRecentMetadata(): FrameMetadata[] {
    return this.frames.map((f) => ({ ...f.metadata }));
  }

  size(): number {
    return this.frames.length;
  }

  clear(): void {
    for (const frame of this.frames) {
      frame.base64Data = '';
    }
    this.frames = [];
  }
}
