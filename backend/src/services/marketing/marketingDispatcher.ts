import prisma from '../../db/prisma.js';
import { CampaignDispatchPayload, CampaignDispatchResult, CampaignSyncResult } from './types.js';
import { dispatchCampaign as dispatchMarketingCampaign, fetchCampaignMetrics } from './index.js';

/**
 * Universal Marketing API Dispatcher by Campaign ID
 * Loads campaign from DB, dispatches to appropriate platform API (TikTok / Facebook)
 * and handles failure recovery with automated atomic wallet refunds.
 */
export async function dispatchCampaign(campaignId: string): Promise<CampaignDispatchResult> {
  const campaign = await prisma.campaign.findUnique({
    where: { id: campaignId },
    include: { user: true },
  });

  if (!campaign) {
    throw new Error(`Campaign ${campaignId} not found`);
  }

  try {
    const result = await dispatchMarketingCampaign({
      campaignId: campaign.id,
      platform: campaign.platform as 'TIKTOK' | 'FACEBOOK',
      targetUrl: campaign.targetUrl,
      nicheCategory: campaign.nicheCategory || 'ECOMMERCE',
      targetReach: campaign.targetReach,
      cost: campaign.cost,
    });

    // Update campaign record with providerCampaignId and RUNNING status
    await prisma.campaign.update({
      where: { id: campaign.id },
      data: {
        status: 'RUNNING',
        providerCampaignId: result.providerCampaignId,
        errorMessage: null,
      },
    });

    return {
      providerCampaignId: result.providerCampaignId,
      status: 'RUNNING',
      simulated: result.simulated,
    };
  } catch (dispatchErr: any) {
    const errorMsg = dispatchErr.message || 'Unknown marketing API dispatch failure';
    console.error(`[Dispatch Failure] Campaign ${campaign.id} failed:`, errorMsg);

    // Fail-safe: Mark campaign as FAILED and atomically refund user wallet
    try {
      await prisma.$transaction(async (tx) => {
        await tx.campaign.update({
          where: { id: campaign.id },
          data: {
            status: 'FAILED',
            errorMessage: errorMsg,
          },
        });

        await tx.user.update({
          where: { id: campaign.userId },
          data: {
            balance: { increment: campaign.cost },
          },
        });
      });
      console.log(`[Auto-Refund Processed] Refunded $${campaign.cost} to User ${campaign.userId}`);
    } catch (refundErr: any) {
      console.error(`[Critical Refund Error] Failed to refund Campaign ${campaign.id}:`, refundErr.message);
    }

    throw dispatchErr;
  }
}

/**
 * Synchronize real-time progress for an active campaign
 */
export async function syncCampaignProgress(
  campaign: {
    id: string;
    platform: string;
    providerCampaignId: string | null;
    targetReach: number;
    deliveredReach: number;
  }
): Promise<CampaignSyncResult> {
  const providerId =
    campaign.providerCampaignId || `mock_${campaign.platform.toLowerCase()}_${campaign.id}`;

  const metrics = await fetchCampaignMetrics(
    campaign.platform,
    providerId,
    campaign.targetReach,
    campaign.deliveredReach
  );

  return {
    deliveredReach: metrics.deliveredReach,
    status: metrics.isCompleted ? 'COMPLETED' : 'RUNNING',
    rawResponse: metrics.rawData,
  };
}
