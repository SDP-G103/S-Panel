import axios from 'axios';
import { CampaignDispatchPayload, CampaignDispatchResult, CampaignSyncResult } from './types.js';

export const TIKTOK_NICHE_TARGETING: Record<string, string[]> = {
  ECOMMERCE: ['online_shopping', 'retail'],
  BEAUTY: ['beauty_personal_care', 'fashion'],
  TECH: ['consumer_electronics', 'mobile_phones'],
  FOOD_LIFESTYLE: ['food_beverage', 'lifestyle'],
  BUSINESS: ['financial_services', 'business'],
};

const TIKTOK_API_BASE_URL = 'https://business-api.tiktok.com/open_api/v1.3';

/**
 * Dispatch a campaign to the TikTok Marketing Open API.
 * Configures campaign objectives, budget, and niche interest category targeting.
 * Includes automatic simulation fallback when TIKTOK_ACCESS_TOKEN is not configured.
 */
export async function dispatchTikTokCampaign(
  payload: CampaignDispatchPayload
): Promise<CampaignDispatchResult> {
  const accessToken = process.env.TIKTOK_ACCESS_TOKEN?.trim();
  const advertiserId = process.env.TIKTOK_ADVERTISER_ID?.trim() || 'adv_spanel_kh';

  // Fallback / Sandbox Simulation Mode
  if (!accessToken || accessToken === 'mock' || accessToken === 'simulation') {
    const randomSuffix = Math.random().toString(36).substring(2, 8);
    const simulatedId = `sim_tt_${Date.now()}_${randomSuffix}`;
    console.log(
      `[TikTok Marketing Gateway] Simulated Dispatch: ${payload.id} -> ${simulatedId} (Niche: ${payload.nicheCategory}, Reach: ${payload.targetReach})`
    );
    return {
      providerCampaignId: simulatedId,
      status: 'RUNNING',
      simulated: true,
    };
  }

  try {
    const interestCodes = TIKTOK_NICHE_TARGETING[payload.nicheCategory] || ['lifestyle'];

    // 1. Create TikTok Campaign
    const campaignPayload = {
      advertiser_id: advertiserId,
      campaign_name: `S-Panel_${payload.nicheCategory}_${payload.id.substring(0, 8)}`,
      objective_type: 'TRAFFIC',
      budget_mode: 'BUDGET_MODE_DAY',
      budget: Math.max(50, Math.ceil(payload.targetReach / 100)),
    };

    const campaignRes = await axios.post(
      `${TIKTOK_API_BASE_URL}/campaign/create/`,
      campaignPayload,
      {
        headers: {
          'Access-Token': accessToken,
          'Content-Type': 'application/json',
        },
        timeout: 10000,
      }
    );

    const campaignData = campaignRes.data?.data;
    const providerCampaignId = campaignData?.campaign_id;

    if (!providerCampaignId) {
      throw new Error(campaignRes.data?.message || 'TikTok API failed to return campaign_id');
    }

    // 2. Configure Ad Group with Audience Niche Targeting
    try {
      await axios.post(
        `${TIKTOK_API_BASE_URL}/adgroup/create/`,
        {
          advertiser_id: advertiserId,
          campaign_id: providerCampaignId,
          adgroup_name: `AG_${payload.nicheCategory}_${payload.id.substring(0, 8)}`,
          placement_type: 'PLACEMENT_TYPE_AUTOMATIC',
          interest_category_ids: interestCodes,
          landing_page_url: payload.targetUrl,
          billing_event: 'CPM',
          bid_type: 'BID_TYPE_NO_BID',
        },
        {
          headers: {
            'Access-Token': accessToken,
            'Content-Type': 'application/json',
          },
          timeout: 10000,
        }
      );
    } catch (adGroupErr: any) {
      console.warn(
        `[TikTok Marketing Gateway] AdGroup creation notice for ${providerCampaignId}:`,
        adGroupErr?.response?.data || adGroupErr?.message
      );
    }

    return {
      providerCampaignId: String(providerCampaignId),
      status: 'RUNNING',
      simulated: false,
    };
  } catch (err: any) {
    const errorMsg = err.response?.data?.message || err.message;
    console.error(`[TikTok Marketing Gateway Error]:`, errorMsg);
    throw new Error(`TikTok Marketing API error: ${errorMsg}`);
  }
}

/**
 * Fetch real-time delivery reach from TikTok Reporting API
 */
export async function syncTikTokCampaignProgress(
  providerCampaignId: string,
  targetReach: number = 1000,
  deliveredSoFar: number = 0
): Promise<CampaignSyncResult> {
  const accessToken = process.env.TIKTOK_ACCESS_TOKEN?.trim();
  const advertiserId = process.env.TIKTOK_ADVERTISER_ID?.trim() || 'adv_spanel_kh';

  // Handle Simulation Mode
  if (!accessToken || providerCampaignId.startsWith('sim_')) {
    // Deliver incremental progress (e.g. +10% to +25% of targetReach on each sync cycle)
    const increment = Math.max(
      50,
      Math.floor(targetReach * (0.10 + Math.random() * 0.15))
    );
    const newDelivered = Math.min(targetReach, deliveredSoFar + increment);
    const status = newDelivered >= targetReach ? 'COMPLETED' : 'RUNNING';

    return {
      deliveredReach: newDelivered,
      status,
    };
  }

  try {
    const today = new Date().toISOString().split('T')[0];
    const reportRes = await axios.get(`${TIKTOK_API_BASE_URL}/report/integrated/get/`, {
      params: {
        advertiser_id: advertiserId,
        report_type: 'BASIC',
        data_level: 'AUCTION_CAMPAIGN',
        dimensions: JSON.stringify(['campaign_id']),
        metrics: JSON.stringify(['reach', 'impressions']),
        start_date: today,
        end_date: today,
        filters: JSON.stringify([
          { field_name: 'campaign_ids', filter_type: 'IN', filter_value: [providerCampaignId] },
        ]),
      },
      headers: {
        'Access-Token': accessToken,
      },
      timeout: 10000,
    });

    const rows = reportRes.data?.data?.list || [];
    const campaignRow = rows[0]?.metrics;
    const currentReach = parseInt(campaignRow?.reach || campaignRow?.impressions || '0', 10);
    const deliveredReach = Math.max(deliveredSoFar, currentReach);
    const status = deliveredReach >= targetReach ? 'COMPLETED' : 'RUNNING';

    return {
      deliveredReach,
      status,
      rawResponse: reportRes.data,
    };
  } catch (err: any) {
    console.warn(`[TikTok Sync Error] ${providerCampaignId}:`, err.message);
    return {
      deliveredReach: deliveredSoFar,
      status: 'RUNNING',
    };
  }
}
