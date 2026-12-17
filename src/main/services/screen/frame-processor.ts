import type { FrameMetadata } from '../../../shared/types';

export interface RawFrameInput {
  base64Jpeg: string;
  width: number;
  height: number;
  capturedAt: number;
  captureLatencyMs: number;
  mimeType: 'image/jpeg' | 'image/png';
  urgent?: boolean;
}

export interface ProcessedFrame {
  metadata: FrameMetadata;
  base64Data: string;
  captureLatencyMs: number;
}

const MAX_FRAME_BYTES = 2 * 1024 * 1024; // 2 MB safety ceiling

export class FrameProcessor {
  private sequence = 0;

  resetSequence(): void {
    this.sequence = 0;
  }

  process(input: RawFrameInput): ProcessedFrame {
    const cleanBase64 = input.base64Jpeg.replace(/^data:image\/[a-z+]+;base64,/i, '');
    const byteLength = Math.floor((cleanBase64.length * 3) / 4);

    if (byteLength === 0) {
      throw new Error('Empty image frame payload.');
    }

    if (byteLength > MAX_FRAME_BYTES) {
      throw new Error(`Frame exceeds maximum allowed size (${byteLength} bytes > ${MAX_FRAME_BYTES}).`);
    }

    this.sequence += 1;

    const metadata: FrameMetadata = {
      sequence: this.sequence,
      capturedAt: input.capturedAt,
      transmittedAt: null,
      width: input.width,
      height: input.height,
      byteLength,
      mimeType: input.mimeType,
      status: 'buffered',
    };

    return {
      metadata,
      base64Data: cleanBase64,
      captureLatencyMs: input.captureLatencyMs,
    };
  }
}
