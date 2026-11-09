import prisma from '../../db/prisma.js';
import { CampaignDispatchPayload, CampaignDispatchResult, CampaignSyncResult } from './types.js';
import { dispatchTikTokCampaign, syncTikTokCampaignProgress } from './tiktokMarketing.service.js';

/**
 * Universal Marketing API Dispatcher
 * Dispatches campaigns to appropriate platform API (TikTok / Facebook)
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

  const payload: CampaignDispatchPayload = {
    id: campaign.id,
    platform: campaign.platform,
    targetUrl: campaign.targetUrl,
    nicheCategory: campaign.nicheCategory,
    targetReach: campaign.targetReach,
  };

  try {
    let result: CampaignDispatchResult;

    if (campaign.platform === 'TIKTOK') {
      result = await dispatchTikTokCampaign(payload);
    } else {
      // Facebook Marketing Dispatcher (Simulation fallback for FB Graph Marketing API)
      const randomSuffix = Math.random().toString(36).substring(2, 8);
      const simulatedFbId = `sim_fb_${Date.now()}_${randomSuffix}`;
      console.log(
        `[Facebook Marketing Gateway] Simulated Dispatch: ${campaign.id} -> ${simulatedFbId} (Niche: ${campaign.nicheCategory})`
      );
      result = {
        providerCampaignId: simulatedFbId,
        status: 'RUNNING',
        simulated: true,
      };
    }

    // Update campaign record with providerCampaignId and RUNNING status
    await prisma.campaign.update({
      where: { id: campaign.id },
      data: {
        status: 'RUNNING',
        providerCampaignId: result.providerCampaignId,
        errorMessage: null,
      },
    });

    return result;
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
  const providerId = campaign.providerCampaignId || `sim_tt_${campaign.id}`;

  if (campaign.platform === 'TIKTOK') {
    return syncTikTokCampaignProgress(providerId, campaign.targetReach, campaign.deliveredReach);
  }

  // Facebook Progress Simulation
  const increment = Math.max(
    50,
    Math.floor(campaign.targetReach * (0.10 + Math.random() * 0.15))
  );
  const newDelivered = Math.min(campaign.targetReach, campaign.deliveredReach + increment);
  const status = newDelivered >= campaign.targetReach ? 'COMPLETED' : 'RUNNING';

  return {
    deliveredReach: newDelivered,
    status,
  };
}

