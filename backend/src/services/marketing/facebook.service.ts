import axios from 'axios';
import { CampaignDispatchInput, CampaignMetricResult } from './types.js';

export const FB_NICHE_TARGETING: Record<string, Array<{ id: string; name: string }>> = {
  ECOMMERCE: [
    { id: '6003139266461', name: 'Online shopping' },
    { id: '6003013444458', name: 'Retail' },
  ],
  BEAUTY: [
    { id: '6003112102149', name: 'Beauty' },
    { id: '6003356079988', name: 'Cosmetics' },
  ],
  TECH: [
    { id: '6003304566779', name: 'Consumer electronics' },
    { id: '6003138883612', name: 'Technology' },
  ],
  FOOD_LIFESTYLE: [
    { id: '6003178229447', name: 'Restaurants' },
    { id: '6003012883344', name: 'Food and drink' },
  ],
  BUSINESS: [
    { id: '6003194098939', name: 'Entrepreneurship' },
    { id: '6003015545931', name: 'Business' },
  ],
};

const FB_GRAPH_BASE_URL = 'https://graph.facebook.com/v21.0';
export const DEFAULT_FB_AD_ACCOUNT_ID = 'act_2200693690853813';

/**
 * Format ad account ID to ensure it includes the 'act_' prefix
 */
function normalizeAdAccountId(rawId?: string): string {
  const clean = rawId?.trim() || DEFAULT_FB_AD_ACCOUNT_ID;
  return clean.startsWith('act_') ? clean : `act_${clean}`;
}

/**
 * Dispatch campaign to Meta Marketing API (Graph API v21.0)
 * or fallback to Safe Mock Mode if token is missing
 */
export async function dispatchFacebook(
  input: CampaignDispatchInput
): Promise<{ providerCampaignId: string; status: 'RUNNING'; simulated?: boolean }> {
  const { campaignId, targetUrl, nicheCategory, targetReach, cost } = input;
  const accessToken = process.env.FB_ACCESS_TOKEN?.trim();
  const adAccountId = normalizeAdAccountId(process.env.FB_AD_ACCOUNT_ID);

  // Safe Mock Mode fallback if FB_ACCESS_TOKEN is missing or set to mock
  if (!accessToken || accessToken === 'mock' || accessToken === 'simulation') {
    const mockId = 'mock_fb_' + Date.now();
    console.info(
      `[Meta Graph API v21.0] FB_ACCESS_TOKEN not set. Running in Safe Mock Mode for Account ${adAccountId}. (Campaign: ${campaignId}, Reach: ${targetReach}, Niche: ${nicheCategory}) -> ${mockId}`
    );
    return {
      providerCampaignId: mockId,
      status: 'RUNNING',
      simulated: true,
    };
  }

  try {
    const niche = nicheCategory || 'ECOMMERCE';
    const interests = FB_NICHE_TARGETING[niche] || [
      { id: '6003139266461', name: 'Online shopping' },
    ];

    // 1. POST /{FB_AD_ACCOUNT_ID}/campaigns
    const campaignRes = await axios.post(
      `${FB_GRAPH_BASE_URL}/${adAccountId}/campaigns`,
      {
        name: `SPANEL_${campaignId.substring(0, 12)}`,
        objective: 'OUTCOME_TRAFFIC',
        status: 'ACTIVE',
        special_ad_categories: [],
      },
      {
        params: { access_token: accessToken },
        timeout: 12000,
      }
    );

    const fbCampaignId = campaignRes.data?.id;
    if (!fbCampaignId) {
      throw new Error(campaignRes.data?.error?.message || 'Meta API did not return campaign ID');
    }

    // 2. POST /{FB_AD_ACCOUNT_ID}/adsets (Country: KH, Flexible interest targeting)
    let fbAdSetId: string | undefined;
    try {
      const budgetInCents = Math.max(500, Math.round((cost || targetReach / 100) * 100));
      const adSetRes = await axios.post(
        `${FB_GRAPH_BASE_URL}/${adAccountId}/adsets`,
        {
          name: `SPANEL_ADSET_${nicheCategory}_${campaignId.substring(0, 8)}`,
          campaign_id: fbCampaignId,
          daily_budget: budgetInCents,
          billing_event: 'IMPRESSIONS',
          optimization_goal: 'LINK_CLICKS',
          bid_strategy: 'LOWEST_COST_WITHOUT_CAP',
          targeting: {
            geo_locations: {
              countries: ['KH'], // Cambodia
            },
            flexible_spec: [
              {
                interests: interests.map((i: { id: string; name: string }) => ({ id: i.id, name: i.name })),
              },
            ],
          },
          status: 'ACTIVE',
        },
        {
          params: { access_token: accessToken },
          timeout: 12000,
        }
      );
      fbAdSetId = adSetRes.data?.id;
    } catch (adSetErr: any) {
      console.warn(
        `[Meta Graph API] AdSet notice for campaign ${fbCampaignId}:`,
        adSetErr?.response?.data || adSetErr?.message
      );
    }

    // 3. POST /{FB_AD_ACCOUNT_ID}/ads
    let fbAdId: string | undefined;
    if (fbAdSetId) {
      try {
        const adRes = await axios.post(
          `${FB_GRAPH_BASE_URL}/${adAccountId}/ads`,
          {
            name: `SPANEL_AD_${nicheCategory}_${campaignId.substring(0, 8)}`,
            adset_id: fbAdSetId,
            creative: {
              object_story_spec: {
                link_data: {
                  link: targetUrl,
                  message: `S-Panel Targeted Social Growth: ${nicheCategory}`,
                  call_to_action: {
                    type: 'LEARN_MORE',
                    value: { link: targetUrl },
                  },
                },
              },
            },
            status: 'ACTIVE',
          },
          {
            params: { access_token: accessToken },
            timeout: 12000,
          }
        );
        fbAdId = adRes.data?.id;
      } catch (adErr: any) {
        console.warn(
          `[Meta Graph API] Ad creative notice for adset ${fbAdSetId}:`,
          adErr?.response?.data || adErr?.message
        );
      }
    }

    const finalProviderId = fbAdId || fbCampaignId;
    return {
      providerCampaignId: String(finalProviderId),
      status: 'RUNNING',
      simulated: false,
    };
  } catch (err: any) {
    const errorMsg =
      err.response?.data?.error?.message || err.response?.data?.message || err.message;
    console.error(`[Meta Graph API v21.0 Error]:`, errorMsg);
    throw new Error(`Meta Graph API error: ${errorMsg}`);
  }
}

/**
 * Fetch insights/metrics from Meta Graph API for a given ad or campaign
 */
export async function fetchFacebookMetrics(
  providerCampaignId: string,
  targetReach: number = 1000,
  deliveredSoFar: number = 0
): Promise<CampaignMetricResult> {
  const accessToken = process.env.FB_ACCESS_TOKEN?.trim();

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
    const insightsRes = await axios.get(
      `${FB_GRAPH_BASE_URL}/${providerCampaignId}/insights`,
      {
        params: {
          access_token: accessToken,
          fields: 'reach,impressions',
          date_preset: 'today',
        },
        timeout: 10000,
      }
    );

    const dataRows = insightsRes.data?.data || [];
    const firstRow = dataRows[0];
    const currentReach = parseInt(firstRow?.reach || firstRow?.impressions || '0', 10);
    const deliveredReach = Math.max(deliveredSoFar, currentReach);
    const isCompleted = deliveredReach >= targetReach;

    return {
      deliveredReach,
      isCompleted,
      rawData: insightsRes.data,
    };
  } catch (err: any) {
    console.warn(`[Meta Insights Sync Error] ${providerCampaignId}:`, err.message);
    const isCompleted = deliveredSoFar >= targetReach;
    return {
      deliveredReach: deliveredSoFar,
      isCompleted,
      rawData: { error: err.message },
    };
  }
}

