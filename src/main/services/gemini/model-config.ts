import {
  createLiveModelSpec,
  DEFAULT_MODEL_ID,
  GEMINI_VOICES,
  getModelSpecById,
  SUPPORTED_GEMINI_LIVE_MODELS,
  type GeminiLiveModelSpec,
  type GeminiVoiceName,
} from '../../../shared/constants/models';
import { ASSISTANT_SYSTEM_PROMPT } from '../../../shared/prompts/assistant-system-prompt';
import type { AppSettings } from '../../../shared/types';
import { logger } from '../diagnostics/logger';

export interface ValidatedLiveConfig {
  modelSpec: GeminiLiveModelSpec;
  voiceName: GeminiVoiceName;
  validatedVideoFps: number;
  systemInstruction: string;
}

interface RawGeminiModelEntry {
  name?: string;
  displayName?: string;
  description?: string;
  supportedGenerationMethods?: string[];
}

interface RawModelsListResponse {
  models?: RawGeminiModelEntry[];
  nextPageToken?: string;
}

/**
 * Fetches every Live-capable model (bidiGenerateContent) available in the user's Gemini API quota.
 * Filters out all non-Live models so only real-time Live API models appear in Settings.
 */
export async function fetchQuotaLiveModels(apiKey: string): Promise<GeminiLiveModelSpec[]> {
  const discovered: GeminiLiveModelSpec[] = [];
  let pageToken: string | undefined;
  let pages = 0;

  try {
    do {
      const url = new URL('https://generativelanguage.googleapis.com/v1beta/models');
      url.searchParams.set('pageSize', '200');
      if (pageToken) {
        url.searchParams.set('pageToken', pageToken);
      }

      const response = await fetch(url.toString(), {
        method: 'GET',
        headers: {
          'x-goog-api-key': apiKey,
        },
      });

      if (!response.ok) {
        logger.warn(
          'model_discovery',
          `Gemini models list returned HTTP ${response.status}; using built-in Live model list.`
        );
        return [...SUPPORTED_GEMINI_LIVE_MODELS];
      }

      const data = (await response.json()) as RawModelsListResponse;
      const items = data.models ?? [];

      for (const item of items) {
        const methods = item.supportedGenerationMethods ?? [];
        const supportsBidi = methods.some((m) => m.toLowerCase() === 'bidigeneratecontent');
        if (!supportsBidi || !item.name) continue;

        const cleanId = item.name.replace(/^models\//, '');
        discovered.push(
          createLiveModelSpec(cleanId, item.displayName || cleanId, item.description, true)
        );
      }

      pageToken = data.nextPageToken;
      pages += 1;
    } while (pageToken && pages < 5);

    if (discovered.length === 0) {
      logger.warn('model_discovery', 'No bidiGenerateContent models returned by API; using built-in Live list.');
      return [...SUPPORTED_GEMINI_LIVE_MODELS];
    }

    // Sort newest / highest model versions first
    discovered.sort((a, b) => b.id.localeCompare(a.id, undefined, { numeric: true }));
    logger.info('model_discovery', `Discovered ${discovered.length} Live models in user quota.`);
    return discovered;
  } catch (err) {
    logger.warn('model_discovery', `Failed to fetch quota Live models: ${String(err)}`);
    return [...SUPPORTED_GEMINI_LIVE_MODELS];
  }
}

export function resolveAndValidateLiveConfig(settings: AppSettings): ValidatedLiveConfig {
  const cleanId = (settings.modelId || DEFAULT_MODEL_ID).replace(/^models\//, '').trim();
  const modelSpec = getModelSpecById(cleanId) ?? createLiveModelSpec(cleanId);

  const voiceName: GeminiVoiceName = GEMINI_VOICES.includes(settings.voiceName)
    ? settings.voiceName
    : 'Puck';

  if (settings.geminiFrameRate > modelSpec.maxVideoFps) {
    throw new Error(
      `Requested video frame rate (${settings.geminiFrameRate} FPS) exceeds documented limit for ${modelSpec.id} (${modelSpec.maxVideoFps} FPS).`
    );
  }

  const validatedVideoFps = Math.min(
    Math.max(settings.geminiFrameRate, modelSpec.minVideoFps),
    modelSpec.maxVideoFps
  );

  return {
    modelSpec,
    voiceName,
    validatedVideoFps,
    systemInstruction: ASSISTANT_SYSTEM_PROMPT,
  };
}
