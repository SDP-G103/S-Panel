export interface CampaignDispatchInput {
  campaignId: string;
  platform: 'TIKTOK' | 'FACEBOOK';
  targetUrl: string;
  nicheCategory?: string | null;
  targetReach: number;
  cost: number;
}

export interface CampaignMetricResult {
  deliveredReach: number;
  isCompleted: boolean;
  rawData?: any;
}

export interface CampaignDispatchResult {
  providerCampaignId: string;
  status: 'RUNNING' | 'PENDING';
  simulated?: boolean;
}

export interface CampaignDispatchPayload {
  id: string;
  platform: 'TIKTOK' | 'FACEBOOK' | string;
  targetUrl: string;
  nicheCategory: 'ECOMMERCE' | 'BEAUTY' | 'TECH' | 'FOOD_LIFESTYLE' | 'BUSINESS' | string;
  targetReach: number;
  cost?: number;
}

export interface CampaignSyncResult {
  deliveredReach: number;
  status: 'RUNNING' | 'COMPLETED' | 'CANCELED';
  rawResponse?: any;
}
