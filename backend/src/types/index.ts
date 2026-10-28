export interface SmmAddOrderResponse {
  order?: number | string;
  error?: string;
}

export interface SmmStatusResponse {
  charge?: string;
  start_count?: string;
  status?: 'Pending' | 'In_Progress' | 'In progress' | 'Completed' | 'Partial' | 'Canceled' | 'Processing';
  remains?: string;
  currency?: string;
  error?: string;
}

export interface SmmServiceResponse {
  service: number | string;
  name: string;
  type?: string;
  category: string;
  rate: string;
  min: string;
  max: string;
  refill?: boolean;
  cancel?: boolean;
}

export interface SmmBalanceResponse {
  balance?: string;
  currency?: string;
  error?: string;
}

export interface JwtPayload {
  userId: string;
  email: string;
  role: 'user' | 'admin';
}

export interface KhqrPayload {
  bakongAccountId: string;
  merchantName: string;
  merchantCity: string;
  amount: number;
  currency: 'USD' | 'KHR';
  billNumber: string;
  mobileNumber?: string;
  storeLabel?: string;
  terminalLabel?: string;
}
