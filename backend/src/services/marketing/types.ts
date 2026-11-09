export interface CampaignDispatchPayload {
  id: string;
  platform: 'TIKTOK' | 'FACEBOOK' | string;
  targetUrl: string;
  nicheCategory: 'ECOMMERCE' | 'BEAUTY' | 'TECH' | 'FOOD_LIFESTYLE' | 'BUSINESS' | string;
  targetReach: number;
}

export interface CampaignDispatchResult {
  providerCampaignId: string;
  status: 'RUNNING' | 'PENDING';
  simulated?: boolean;
}

export interface CampaignSyncResult {
  deliveredReach: number;
  status: 'RUNNING' | 'COMPLETED' | 'CANCELED';
  rawResponse?: any;
}

