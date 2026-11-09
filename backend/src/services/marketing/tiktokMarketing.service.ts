import {
  createTikTokCampaign,
  getTikTokCampaignMetrics,
  TIKTOK_NICHE_TARGETING,
} from './tiktok.service.js';
import { CampaignDispatchPayload, CampaignDispatchResult, CampaignSyncResult } from './types.js';

export { TIKTOK_NICHE_TARGETING };

export async function dispatchTikTokCampaign(
  payload: CampaignDispatchPayload
): Promise<CampaignDispatchResult> {
  const result = await createTikTokCampaign({
    campaignId: payload.id,
    targetUrl: payload.targetUrl,
    nicheCategory: payload.nicheCategory,
    targetReach: payload.targetReach,
    cost: payload.cost,
  });

  return {
    providerCampaignId: result.providerCampaignId,
    status: result.status,
    simulated: result.simulated,
  };
}

export async function syncTikTokCampaignProgress(
  providerCampaignId: string,
  targetReach: number = 1000,
  deliveredSoFar: number = 0
): Promise<CampaignSyncResult> {
  const metrics = await getTikTokCampaignMetrics(providerCampaignId, targetReach, deliveredSoFar);
  return {
    deliveredReach: metrics.deliveredReach,
    status: metrics.isCompleted ? 'COMPLETED' : 'RUNNING',
    rawResponse: metrics.rawData,
  };
}
