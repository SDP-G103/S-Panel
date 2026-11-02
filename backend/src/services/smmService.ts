import axios from 'axios';

export interface SmmServiceItem {
  service: number | string;
  name: string;
  type?: string;
  category?: string;
  rate: string | number;
  min: number | string;
  max: number | string;
  dripfeed?: boolean;
  refill?: boolean;
  cancel?: boolean;
  [key: string]: any;
}

export interface SmmAddOrderResult {
  order: number | string;
}

export interface SmmOrderStatusResult {
  charge?: string | number;
  start_count?: string | number;
  status?: string;
  remains?: string | number;
  currency?: string;
  error?: string;
  [key: string]: any;
}

export interface SmmBalanceResult {
  balance: string;
  currency: string;
  error?: string;
  [key: string]: any;
}

/**
 * Service Layer for Khmer-SMM (khmer-smm.com) SMM Panel API v2
 * Base URL: https://khmer-smm.com/api/v2
 * HTTP Method: POST
 */
export class SmmService {
  private defaultApiUrl = 'https://khmer-smm.com/api/v2';
  private defaultApiKey = '6c7f62cd3c7f82a5d97916ad72fb6eb0';

  /**
   * Helper to retrieve clean API Key from environment or fallback default
   */
  getApiKey(): string {
    return (process.env.PROVIDER_API_KEY || process.env.SMMSPEED_API_KEY || process.env.SMM_API_KEY || this.defaultApiKey).trim().replace(/^"|"$/g, '');
  }

  /**
   * Helper to retrieve API URL from environment or fallback default
   */
  getApiUrl(): string {
    return (process.env.PROVIDER_API_URL || process.env.SMMSPEED_API_URL || process.env.SMM_PROVIDER_URL || this.defaultApiUrl).trim().replace(/^"|"$/g, '');
  }

  /**
   * Standard headers for SMM API requests
   */
  private getHeaders() {
    return {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Accept': 'application/json',
      'User-Agent': 'S-Panel/2.0 (Khmer-SMM Direct API)',
    };
  }

  /**
   * Action: balance
   * Sends { key, action: "balance" } and returns balance info
   */
  async getBalance(): Promise<SmmBalanceResult> {
    const key = this.getApiKey();
    const url = this.getApiUrl();

    if (!key) {
      throw new Error('PROVIDER_API_KEY is missing. Please configure it in your .env file.');
    }

    try {
      const params = new URLSearchParams();
      params.append('key', key);
      params.append('action', 'balance');

      const response = await axios.post<SmmBalanceResult>(url, params.toString(), {
        headers: this.getHeaders(),
        timeout: 10000,
      });

      // Provider error response check: { error: "..." }
      if (response.data && typeof response.data === 'object' && (response.data as any).error) {
        throw new Error((response.data as any).error);
      }

      return response.data;
    } catch (error: any) {
      const errMsg = error.response?.data?.error || error.response?.data || error.message;
      const formattedMsg = typeof errMsg === 'string' ? errMsg : JSON.stringify(errMsg);
      console.error('[Khmer-SMM Service] getBalance error:', formattedMsg);
      throw new Error(`Failed to fetch provider balance: ${formattedMsg}`);
    }
  }

  /**
   * Action: services
   * Sends { key, action: "services" } and returns the list of available services
   */
  async getServices(): Promise<SmmServiceItem[]> {
    const key = this.getApiKey();
    const url = this.getApiUrl();

    if (!key) {
      throw new Error('PROVIDER_API_KEY is missing. Please configure it in your .env file.');
    }

    try {
      const params = new URLSearchParams();
      params.append('key', key);
      params.append('action', 'services');

      const response = await axios.post<SmmServiceItem[] | { error: string }>(url, params.toString(), {
        headers: this.getHeaders(),
        timeout: 30000,
      });

      // Provider error response check
      if (response.data && typeof response.data === 'object' && !Array.isArray(response.data) && (response.data as any).error) {
        throw new Error((response.data as any).error);
      }

      const services = Array.isArray(response.data) ? response.data : [];
      return services;
    } catch (error: any) {
      const errMsg = error.response?.data?.error || error.response?.data || error.message;
      const formattedMsg = typeof errMsg === 'string' ? errMsg : JSON.stringify(errMsg);
      console.error('[Khmer-SMM Service] getServices error:', formattedMsg);
      throw new Error(`Failed to fetch provider services: ${formattedMsg}`);
    }
  }

  /**
   * Action: add
   * Sends { key, action: "add", service: serviceId, link, quantity } and returns { order: <order_id> }
   */
  async addOrder(serviceId: string | number, link: string, quantity: number): Promise<SmmAddOrderResult> {
    const key = this.getApiKey();
    const url = this.getApiUrl();

    if (!key) {
      throw new Error('PROVIDER_API_KEY is missing. Please configure it in your .env file.');
    }

    if (!serviceId && serviceId !== 0) {
      throw new Error('serviceId is required.');
    }

    if (!link || !String(link).trim()) {
      throw new Error('link is required and cannot be empty.');
    }

    const qty = parseInt(String(quantity), 10);
    if (isNaN(qty) || qty <= 0) {
      throw new Error('quantity must be a valid positive integer.');
    }

    try {
      const params = new URLSearchParams();
      params.append('key', key);
      params.append('action', 'add');
      params.append('service', String(serviceId).trim());
      params.append('link', String(link).trim());
      params.append('quantity', String(qty));

      const response = await axios.post<{ order?: number | string; error?: string }>(url, params.toString(), {
        headers: this.getHeaders(),
        timeout: 25000,
      });

      // Provider error response check
      if (response.data?.error) {
        throw new Error(response.data.error);
      }

      if (!response.data || response.data.order === undefined || response.data.order === null) {
        throw new Error('Invalid response received from provider: No order ID returned.');
      }

      return {
        order: response.data.order,
      };
    } catch (error: any) {
      const errMsg = error.response?.data?.error || error.response?.data || error.message;
      const formattedMsg = typeof errMsg === 'string' ? errMsg : JSON.stringify(errMsg);
      console.error('[Khmer-SMM Service] addOrder error:', formattedMsg);
      throw new Error(`Provider Order Placement Failed: ${formattedMsg}`);
    }
  }

  /**
   * Action: status
   * Sends { key, action: "status", order: orderId } and returns status details
   */
  async getOrderStatus(orderId: string | number): Promise<SmmOrderStatusResult> {
    const key = this.getApiKey();
    const url = this.getApiUrl();

    if (!key) {
      throw new Error('PROVIDER_API_KEY is missing. Please configure it in your .env file.');
    }

    if (!orderId && orderId !== 0) {
      throw new Error('orderId is required.');
    }

    try {
      const params = new URLSearchParams();
      params.append('key', key);
      params.append('action', 'status');
      params.append('order', String(orderId).trim());

      const response = await axios.post<SmmOrderStatusResult>(url, params.toString(), {
        headers: this.getHeaders(),
        timeout: 15000,
      });

      // Provider error response check
      if (response.data?.error) {
        throw new Error(response.data.error);
      }

      return response.data;
    } catch (error: any) {
      const errMsg = error.response?.data?.error || error.response?.data || error.message;
      const formattedMsg = typeof errMsg === 'string' ? errMsg : JSON.stringify(errMsg);
      console.error(`[Khmer-SMM Service] getOrderStatus error for order ${orderId}:`, formattedMsg);
      throw new Error(`Failed to check provider order status: ${formattedMsg}`);
    }
  }

  /**
   * Action: status with normalization
   * Sends { key, action: 'status', order: providerOrderId } and returns normalized details
   */
  async syncOrderStatus(providerOrderId: string | number): Promise<NormalizedOrderStatus> {
    const rawData = await this.getOrderStatus(providerOrderId);
    const rawStatus = rawData?.status || 'Pending';
    const status = normalizeStatus(rawStatus);

    return {
      providerOrderId: String(providerOrderId),
      rawStatus,
      status,
      charge: parseFloat(String(rawData.charge || '0')) || 0,
      startCount: parseInt(String(rawData.start_count || '0'), 10) || 0,
      remains: parseInt(String(rawData.remains || '0'), 10) || 0,
      currency: rawData.currency || 'USD',
    };
  }
}

export interface NormalizedOrderStatus {
  providerOrderId: string;
  rawStatus: string;
  status: 'Pending' | 'In_Progress' | 'Completed' | 'Partial' | 'Canceled';
  charge: number;
  startCount: number;
  remains: number;
  currency: string;
}

/**
 * Normalize provider statuses (Pending, In progress, Completed, Partial, Canceled) to match our system schema
 */
export function normalizeStatus(providerStatus?: string): 'Pending' | 'In_Progress' | 'Completed' | 'Partial' | 'Canceled' {
  const s = String(providerStatus || '').toLowerCase().trim();
  if (s === 'completed') return 'Completed';
  if (s === 'in progress' || s === 'in_progress' || s === 'processing') return 'In_Progress';
  if (s === 'canceled' || s === 'cancelled' || s === 'refunded') return 'Canceled';
  if (s === 'partial') return 'Partial';
  if (s === 'pending') return 'Pending';
  return 'Pending';
}

// Export singleton instance and standalone helper functions
export const smmService = new SmmService();
export const getBalance = () => smmService.getBalance();
export const getServices = () => smmService.getServices();
export const addOrder = (serviceId: string | number, link: string, quantity: number) => smmService.addOrder(serviceId, link, quantity);
export const getOrderStatus = (orderId: string | number) => smmService.getOrderStatus(orderId);
export const syncOrderStatus = (providerOrderId: string | number) => smmService.syncOrderStatus(providerOrderId);

export default smmService;

