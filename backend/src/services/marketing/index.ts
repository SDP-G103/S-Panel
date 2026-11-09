import { CampaignDispatchInput, CampaignMetricResult } from './types.js';
import { dispatchTikTok, fetchTikTokMetrics } from './tiktok.service.js';
import { dispatchFacebook, fetchFacebookMetrics } from './facebook.service.js';

export * from './types.js';
export * from './tiktok.service.js';
export * from './facebook.service.js';

/**
 * Universal Marketing API Dispatcher
 * Routes to TikTok Business API or Meta Graph API with Safe Mock Mode fallback.
 */
export async function dispatchCampaign(
  payload: CampaignDispatchInput
): Promise<{ providerCampaignId: string; status: 'RUNNING'; simulated?: boolean }> {
  if (payload.platform === 'TIKTOK') {
    return dispatchTikTok(payload);
  } else if (payload.platform === 'FACEBOOK') {
    return dispatchFacebook(payload);
  } else {
    throw new Error(`Unsupported marketing platform: ${payload.platform}`);
  }
}

/**
 * Universal Metrics Fetcher
 * Queries TikTok Business Reporting API or Meta Graph Insights API
 */
export async function fetchCampaignMetrics(
  platform: string,
  providerCampaignId: string,
  targetReach: number = 1000,
  deliveredSoFar: number = 0
): Promise<CampaignMetricResult> {
  if (platform === 'TIKTOK') {
    return fetchTikTokMetrics(providerCampaignId, targetReach, deliveredSoFar);
  } else if (platform === 'FACEBOOK') {
    return fetchFacebookMetrics(providerCampaignId, targetReach, deliveredSoFar);
  } else {
    // Default fallback
    const increment = Math.max(
      50,
      Math.floor(targetReach * (0.05 + Math.random() * 0.05))
    );
    const deliveredReach = Math.min(targetReach, deliveredSoFar + increment);
    return {
      deliveredReach,
      isCompleted: deliveredReach >= targetReach,
      rawData: { mock: true },
    };
  }
}

export default {
  dispatchCampaign,
  fetchCampaignMetrics,
};

