export interface User {
  id: string;
  email: string;
  balance: number;
  role: 'user' | 'admin' | 'USER' | 'ADMIN' | string;
  apiKey: string;
  telegramUsername?: string | null;
  createdAt: string;
}

export interface Campaign {
  id: string;
  userId: string;
  platform: 'TIKTOK' | 'FACEBOOK' | string;
  targetUrl: string;
  nicheCategory: 'ECOMMERCE' | 'BEAUTY' | 'TECH' | 'FOOD_LIFESTYLE' | 'BUSINESS' | string;
  targetReach: number;
  deliveredReach: number;
  cost: number;
  status: 'PENDING' | 'RUNNING' | 'COMPLETED' | 'CANCELED' | 'FAILED' | string;
  providerCampaignId?: string | null;
  errorMessage?: string | null;
  createdAt: string;
  updatedAt: string;
  user?: {
    id: string;
    email: string;
    role?: string;
  };
}

export interface Service {
  id: string;
  serviceId?: string | number;
  category: string;
  name: string;
  rate?: number;
  originalRate?: number;
  ratePer1k: number;
  costPer1k?: number;
  min?: number;
  max?: number;
  minQuantity: number;
  maxQuantity: number;
  type?: string;
  isActive: boolean;
  providerServiceId?: string | number;
  description?: string;
  badge?: string;
  warningNotice?: string;
  refill?: boolean;
}

export interface Order {
  id: string;
  userId: string;
  serviceId: string;
  link: string;
  quantity: number;
  charge: number;
  cost: number;
  providerOrderId: string | null;
  startCount: number;
  remains: number;
  status: 'Pending' | 'In_Progress' | 'Completed' | 'Partial' | 'Canceled';
  createdAt: string;
  updatedAt: string;
  service: {
    name: string;
    category: string;
  };
}

export interface Transaction {
  id: string;
  userId: string;
  billNumber: string;
  amount: number;
  currency: string;
  paymentMethod: string;
  md5Hash?: string | null;
  status: 'pending' | 'success' | 'expired' | 'failed';
  createdAt: string;
  expiresAt: string;
  completedAt?: string | null;
  slipUrl?: string | null;
  reviewerNote?: string | null;
  approvedBy?: string | null;
  approvedAt?: string | null;
  user?: {
    id: string;
    email: string;
    telegramUsername?: string | null;
    balance?: number;
  };
}

export interface Ticket {
  id: string;
  userId: string;
  subject: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  messages: Array<{
    id: string;
    sender: string;
    message: string;
    createdAt: string;
  }>;
}

export interface AdminStats {
  overview: {
    totalUsers: number;
    totalOrders?: number;
    totalCampaigns?: number;
    campaignRevenue?: number;
    totalDeliveredReach?: number;
    grossRevenue?: number;
    totalProviderCost?: number;
    netProfit?: number;
    totalDeposits: number;
  };
  campaignStats?: {
    total: number;
    running: number;
    completed: number;
    pending: number;
    failed: number;
    deliveredReach: number;
  };
  orderStats?: {
    pending: number;
    inProgress: number;
    completed: number;
    partial: number;
    canceled: number;
  };
}

export interface Provider {
  id: string;
  name: string;
  apiUrl: string;
  apiKey: string;
  balance: number;
  status: 'active' | 'inactive';
  _count?: {
    services: number;
  };
}

export interface SystemLog {
  id: string;
  userId?: string;
  action: string;
  ipAddress?: string;
  userAgent?: string;
  payload?: string;
  createdAt: string;
  user?: {
    email: string;
    role: string;
  };
}

// Module FB-REPORT Interfaces
export interface ReportingEvidence {
  id: string;
  caseId: string;
  evidenceType: 'url' | 'screenshot' | 'document';
  secureStorageKey: string;
  description?: string | null;
  uploadedAt: string;
}

export interface ReportingCaseEvent {
  id: string;
  caseId: string;
  actorId?: string | null;
  eventType: string;
  eventNote?: string | null;
  createdAt: string;
  actor?: {
    email: string;
    role: string;
  } | null;
}

export interface ReportingReview {
  id: string;
  caseId: string;
  reviewerId: string;
  reviewResult: 'valid_basis' | 'insufficient_evidence' | 'out_of_scope';
  reviewNote: string;
  reviewedAt: string;
  reviewer?: {
    email: string;
    role: string;
  };
}

export interface ReportingCase {
  id: string;
  caseNumber: string;
  userId: string;
  targetUrl: string;
  reportType: 'impersonation' | 'policy_violation' | 'intellectual_property';
  description: string;
  impersonatedEntity?: string | null;
  violationCategory?: string | null;
  infringementType?: 'copyright' | 'trademark' | null;
  originalWorkUrl?: string | null;
  status: 'submitted' | 'under_review' | 'action_required' | 'referred_to_meta' | 'resolved' | 'rejected';
  fee: number;
  createdAt: string;
  updatedAt: string;
  resolvedAt?: string | null;
  user?: {
    email: string;
    balance?: number;
  };
  evidence?: ReportingEvidence[];
  events?: ReportingCaseEvent[];
  reviews?: ReportingReview[];
  _count?: {
    evidence: number;
    events: number;
    reviews: number;
  };
}

export interface MetaReportingGuide {
  channelName: string;
  officialUrl: string;
  guidanceText: string;
}
