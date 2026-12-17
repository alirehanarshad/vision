export interface GeminiLiveModelSpec {
  id: string;
  displayName: string;
  description: string;
  apiVersion: 'v1beta';
  maxVideoFps: number;
  minVideoFps: number;
  defaultVideoFps: number;
  supportedImageMimeTypes: readonly ('image/jpeg' | 'image/png')[];
  audioInputSampleRate: 16000;
  audioOutputSampleRate: 24000;
  supportsAudioInput: boolean;
  supportsAudioOutput: boolean;
  supportsVideoInput: boolean;
  supportsTranscription: boolean;
  estimatedInputAudioTokensPerSec: number;
  estimatedVideoFrameTokens: number;
  fromQuota?: boolean;
}

export function createLiveModelSpec(
  id: string,
  displayName?: string,
  description?: string,
  fromQuota = false
): GeminiLiveModelSpec {
  const cleanId = id.replace(/^models\//, '');
  return {
    id: cleanId,
    displayName: displayName || cleanId,
    description:
      description ||
      'Gemini Live API bidirectional multimodal model (BidiGenerateContent, up to 1 FPS video + native audio).',
    apiVersion: 'v1beta',
    maxVideoFps: 1.0,
    minVideoFps: 0.2,
    defaultVideoFps: 1.0,
    supportedImageMimeTypes: ['image/jpeg', 'image/png'],
    audioInputSampleRate: 16000,
    audioOutputSampleRate: 24000,
    supportsAudioInput: true,
    supportsAudioOutput: true,
    supportsVideoInput: true,
    supportsTranscription: true,
    estimatedInputAudioTokensPerSec: 32,
    estimatedVideoFrameTokens: 258,
    fromQuota,
  };
}

export const SUPPORTED_GEMINI_LIVE_MODELS: readonly GeminiLiveModelSpec[] = [
  createLiveModelSpec(
    'gemini-4-live',
    'Gemini 4 Live',
    'Gemini 4 real-time multimodal Live API model over BidiGenerateContent.'
  ),
  createLiveModelSpec(
    'gemini-3.8-live',
    'Gemini 3.8 Live',
    'Gemini 3.8 real-time multimodal Live API model over BidiGenerateContent.'
  ),
  createLiveModelSpec(
    'gemini-live-duplex-1',
    'Gemini Live Duplex 1',
    'Full-duplex audio-visual Live API model optimized for natural barge-in and concurrent screen viewing.'
  ),
  createLiveModelSpec(
    'gemini-live-1',
    'Gemini Live 1',
    'General production Gemini Live API model with multilingual voice support.'
  ),
  createLiveModelSpec(
    'gemini-2.5-flash-native-audio-preview-12-2025',
    'Gemini 2.5 Flash Native Audio (Live)',
    'Low-latency native audio and continuous 1 FPS screen-frame multimodal model.'
  ),
];

export const DEFAULT_MODEL_ID = 'gemini-2.5-flash-native-audio-preview-12-2025';

/**
 * Complete set of official Gemini Live API prebuilt voices.
 */
export const GEMINI_VOICES = [
  'Puck',
  'Charon',
  'Kore',
  'Fenrir',
  'Aoede',
  'Leda',
  'Orus',
  'Zephyr',
  'Achernar',
  'Achird',
  'Algenib',
  'Algieba',
  'Alnilam',
  'Autonoe',
  'Callirrhoe',
  'Despina',
  'Enceladus',
  'Erinome',
  'Gacrux',
  'Iapetus',
  'Laomedeia',
  'Pulcherrima',
  'Rasalgethi',
  'Sadachbia',
  'Sadaltager',
  'Schedar',
  'Sulafat',
  'Umbriel',
  'Vindemiatrix',
  'Zubenelgenubi',
] as const;

export type GeminiVoiceName = (typeof GEMINI_VOICES)[number];

export function getModelSpecById(modelId: string): GeminiLiveModelSpec | undefined {
  const clean = modelId.replace(/^models\//, '');
  return SUPPORTED_GEMINI_LIVE_MODELS.find((m) => m.id === clean);
}
