import axios from 'axios';
import { CampaignDispatchInput, CampaignMetricResult } from './types.js';

export interface CreateTikTokCampaignParams {
  campaignId: string;
  targetUrl: string;
  nicheCategory?: string | null;
  targetReach: number;
  cost?: number;
}

export interface TikTokCampaignResult {
  providerCampaignId: string;
  status: 'RUNNING';
  simulated?: boolean;
}

export interface TikTokMetricsResult {
  deliveredReach: number;
  isCompleted: boolean;
  impressions?: number;
  status: 'RUNNING' | 'COMPLETED';
  rawResponse?: any;
}

export const TIKTOK_NICHE_TARGETING: Record<string, string[]> = {
  ECOMMERCE: ['online_shopping', 'retail'],
  BEAUTY: ['beauty_personal_care', 'fashion'],
  TECH: ['consumer_electronics', 'mobile_phones'],
  FOOD_LIFESTYLE: ['food_beverage', 'lifestyle'],
  BUSINESS: ['financial_services', 'business'],
};

const TIKTOK_API_BASE_URL = 'https://business-api.tiktok.com/open_api/v1.3';
export const DEFAULT_TIKTOK_ADVERTISER_ID = '7706162123868602388';

/**
 * Dispatch campaign to TikTok Business Open API (or fallback to Safe Mock Mode)
 */
export async function dispatchTikTok(
  input: CampaignDispatchInput
): Promise<{ providerCampaignId: string; status: 'RUNNING'; simulated?: boolean }> {
  return createTikTokCampaign({
    campaignId: input.campaignId,
    targetUrl: input.targetUrl,
    nicheCategory: input.nicheCategory || 'ECOMMERCE',
    targetReach: input.targetReach,
    cost: input.cost,
  });
}

/**
 * Configure TikTok Business Open API client and create a targeted campaign.
 * Targets Advertiser ID: process.env.TIKTOK_ADVERTISER_ID || '7706162123868602388'
 */
export async function createTikTokCampaign(
  params: CreateTikTokCampaignParams
): Promise<TikTokCampaignResult> {
  const { campaignId, targetUrl, nicheCategory, targetReach, cost } = params;
  const accessToken = process.env.TIKTOK_ACCESS_TOKEN?.trim();
  const advertiserId = process.env.TIKTOK_ADVERTISER_ID?.trim() || DEFAULT_TIKTOK_ADVERTISER_ID;

  // Safe Mock Mode fallback if TIKTOK_ACCESS_TOKEN is not yet configured
  if (!accessToken || accessToken === 'mock' || accessToken === 'simulation') {
    const mockId = 'mock_tt_' + Date.now();
    console.info(
      `[TikTok Marketing API] TIKTOK_ACCESS_TOKEN not set. Running in Safe Mock Mode for Advertiser ID ${advertiserId}. (Campaign: ${campaignId}, Reach: ${targetReach}, Niche: ${nicheCategory}) -> ${mockId}`
    );
    return {
      providerCampaignId: mockId,
      status: 'RUNNING',
      simulated: true,
    };
  }

  try {
    const niche = nicheCategory || 'ECOMMERCE';
    const interestCodes = TIKTOK_NICHE_TARGETING[niche] || ['lifestyle'];

    // 1. POST /campaign/create/
    const campaignName = `SPANEL_${campaignId.substring(0, 12)}`;
    const campaignRes = await axios.post(
      `${TIKTOK_API_BASE_URL}/campaign/create/`,
      {
        advertiser_id: advertiserId,
        campaign_name: campaignName,
        objective_type: 'TRAFFIC',
        budget_mode: 'BUDGET_MODE_DAY',
        budget: Math.max(50, Math.ceil(targetReach / 100)),
      },
      {
        headers: {
          'Access-Token': accessToken,
          'Content-Type': 'application/json',
        },
        timeout: 12000,
      }
    );

    const campaignData = campaignRes.data?.data;
    const ttCampaignId = campaignData?.campaign_id;

    if (!ttCampaignId) {
      throw new Error(campaignRes.data?.message || 'TikTok API did not return campaign_id');
    }

    // 2. POST /adgroup/create/ specifying Cambodia (KH), Niche Category tags, and budget
    let adgroupId: string | undefined;
    try {
      const adgroupRes = await axios.post(
        `${TIKTOK_API_BASE_URL}/adgroup/create/`,
        {
          advertiser_id: advertiserId,
          campaign_id: ttCampaignId,
          adgroup_name: `AG_${nicheCategory}_${campaignId.substring(0, 8)}`,
          placement_type: 'PLACEMENT_TYPE_AUTOMATIC',
          location_ids: ['6907910800728686594'], // Cambodia (KH) location ID
          interest_category_ids: interestCodes,
          landing_page_url: targetUrl,
          billing_event: 'CPM',
          bid_type: 'BID_TYPE_NO_BID',
          budget_mode: 'BUDGET_MODE_DAY',
          budget: Math.max(20, Math.ceil((cost || targetReach) / 200)),
        },
        {
          headers: {
            'Access-Token': accessToken,
            'Content-Type': 'application/json',
          },
          timeout: 12000,
        }
      );
      adgroupId = adgroupRes.data?.data?.adgroup_id;
    } catch (adGroupErr: any) {
      console.warn(
        `[TikTok Marketing API] AdGroup warning for campaign ${ttCampaignId}:`,
        adGroupErr?.response?.data || adGroupErr?.message
      );
    }

    // 3. POST /ad/create/ with destination link / video URL
    let adId: string | undefined;
    if (adgroupId) {
      try {
        const adRes = await axios.post(
          `${TIKTOK_API_BASE_URL}/ad/create/`,
          {
            advertiser_id: advertiserId,
            adgroup_id: adgroupId,
            ad_name: `AD_${nicheCategory}_${campaignId.substring(0, 8)}`,
            creatives: [
              {
                landing_page_url: targetUrl,
                ad_text: `S-Panel Targeted Growth: ${nicheCategory}`,
              },
            ],
          },
          {
            headers: {
              'Access-Token': accessToken,
              'Content-Type': 'application/json',
            },
            timeout: 12000,
          }
        );
        adId = adRes.data?.data?.ad_id;
      } catch (adErr: any) {
        console.warn(
          `[TikTok Marketing API] Ad creation notice for adgroup ${adgroupId}:`,
          adErr?.response?.data || adErr?.message
        );
      }
    }

    // 4. Return providerCampaignId
    const finalProviderId = adId || ttCampaignId;
    return {
      providerCampaignId: String(finalProviderId),
      status: 'RUNNING',
      simulated: false,
    };
  } catch (err: any) {
    const errorMsg = err.response?.data?.message || err.message;
    console.error(`[TikTok Marketing API Error]:`, errorMsg);
    throw new Error(`TikTok Marketing API error: ${errorMsg}`);
  }
}

/**
 * Query /report/integrated/get/ to retrieve delivered impressions and views count
 */
export async function fetchTikTokMetrics(
  providerCampaignId: string,
  targetReach: number = 1000,
  deliveredSoFar: number = 0
): Promise<CampaignMetricResult> {
  const accessToken = process.env.TIKTOK_ACCESS_TOKEN?.trim();
  const advertiserId = process.env.TIKTOK_ADVERTISER_ID?.trim() || DEFAULT_TIKTOK_ADVERTISER_ID;

  // Safe Mock Mode progression
  if (!accessToken || providerCampaignId.startsWith('mock_') || providerCampaignId.startsWith('sim_')) {
    const increment = Math.max(
      50,
      Math.floor(targetReach * (0.05 + Math.random() * 0.05)) // 5% to 10%
    );
    const deliveredReach = Math.min(targetReach, deliveredSoFar + increment);
    const isCompleted = deliveredReach >= targetReach;

    return {
      deliveredReach,
      isCompleted,
      rawData: { mock: true, impressions: deliveredReach },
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
    const isCompleted = deliveredReach >= targetReach;

    return {
      deliveredReach,
      isCompleted,
      rawData: reportRes.data,
    };
  } catch (err: any) {
    console.warn(`[TikTok Metrics Sync Error] ${providerCampaignId}:`, err.message);
    const isCompleted = deliveredSoFar >= targetReach;
    return {
      deliveredReach: deliveredSoFar,
      isCompleted,
      rawData: { error: err.message },
    };
  }
}

export const getTikTokCampaignMetrics = fetchTikTokMetrics;
