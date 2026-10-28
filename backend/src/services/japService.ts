import axios, { AxiosResponse } from 'axios';

export interface JapServiceItem {
  service: string | number;
  name: string;
  type?: string;
  category: string;
  rate: string | number;
  min: string | number;
  max: string | number;
  dripfeed?: boolean;
  refill?: boolean;
  cancel?: boolean;
  [key: string]: any;
}

export interface JapAddOrderResponse {
  order?: number | string;
  error?: string;
  [key: string]: any;
}

export interface JapOrderStatusResponse {
  charge?: string | number;
  start_count?: string | number;
  status?: string;
  remains?: string | number;
  currency?: string;
  error?: string;
  [key: string]: any;
}

export interface JapBalanceResponse {
  balance?: string | number;
  currency?: string;
  error?: string;
  [key: string]: any;
}

/**
 * Service Layer for JustAnotherPanel (JAP) SMM API v2
 * Base URL: https://justanotherpanel.com/api/v2
 */
export class JapService {
  private apiUrl: string;
  private apiKey: string;

  constructor() {
    this.apiUrl = process.env.JAP_API_URL || 'https://justanotherpanel.com/api/v2';
    this.apiKey = (process.env.JAP_API_KEY || '').trim().replace(/^"|"$/g, '');
  }

  private getHeaders() {
    return {
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': 'S-Panel/2.0 (JustAnotherPanel Integration)',
    };
  }

  private getEffectiveApiKey(): string {
    return (process.env.JAP_API_KEY || this.apiKey || '').trim().replace(/^"|"$/g, '');
  }

  private getEffectiveApiUrl(): string {
    return process.env.JAP_API_URL || this.apiUrl || 'https://justanotherpanel.com/api/v2';
  }

  /**
   * Action: services
   * Fetch all available services from JustAnotherPanel
   */
  async getServices(): Promise<JapServiceItem[]> {
    const key = this.getEffectiveApiKey();
    const url = this.getEffectiveApiUrl();

    if (!key) {
      console.warn('[JAP Service] JAP_API_KEY is not configured in environment variables.');
    }

    console.log(`[JAP Service] Fetching services list from ${url}...`);

    try {
      const params = new URLSearchParams();
      params.append('key', key);
      params.append('action', 'services');

      const response: AxiosResponse<any> = await axios.post(url, params, {
        headers: this.getHeaders(),
        timeout: 15000,
      });

      if (response.data && typeof response.data === 'object' && !Array.isArray(response.data) && response.data.error) {
        throw new Error(response.data.error);
      }

      const services = Array.isArray(response.data) ? response.data : [];
      console.log(`[JAP Service] Successfully fetched ${services.length} services from JAP.`);
      return services;
    } catch (error: any) {
      const errMsg = error.response?.data?.error || error.response?.data || error.message;
      console.error(`[JAP Service] getServices error:`, errMsg);
      throw new Error(`Failed to fetch services from JAP: ${typeof errMsg === 'string' ? errMsg : JSON.stringify(errMsg)}`);
    }
  }

  /**
   * Action: add
   * Send a new order to JustAnotherPanel and return the external order ID
   */
  async placeOrder(serviceId: string | number, link: string, quantity: number): Promise<string | number> {
    const key = this.getEffectiveApiKey();
    const url = this.getEffectiveApiUrl();

    if (!key) {
      throw new Error('JAP_API_KEY is missing. Please configure it in your environment variables.');
    }

    if (!serviceId) {
      throw new Error('Service ID is required.');
    }

    if (!link || !String(link).trim()) {
      throw new Error('Target link is required.');
    }

    const qty = parseInt(String(quantity), 10);
    if (isNaN(qty) || qty <= 0) {
      throw new Error('Quantity must be a positive integer.');
    }

    console.log(`[JAP Service] Placing order -> Service: ${serviceId}, Link: ${link}, Qty: ${qty}...`);

    try {
      const params = new URLSearchParams();
      params.append('key', key);
      params.append('action', 'add');
      params.append('service', String(serviceId));
      params.append('link', String(link).trim());
      params.append('quantity', String(qty));

      const response: AxiosResponse<JapAddOrderResponse> = await axios.post(url, params, {
        headers: this.getHeaders(),
        timeout: 15000,
      });

      if (response.data?.error) {
        throw new Error(response.data.error);
      }

      if (!response.data || (!response.data.order && response.data.order !== 0)) {
        throw new Error('Invalid response received from JAP provider: No order ID returned.');
      }

      const orderId = response.data.order;
      console.log(`[JAP Service] Order successfully placed at JAP! Order ID: ${orderId}`);
      return orderId;
    } catch (error: any) {
      const errMsg = error.response?.data?.error || error.response?.data || error.message;
      console.error(`[JAP Service] placeOrder error:`, errMsg);
      throw new Error(`JAP Order Placement Failed: ${typeof errMsg === 'string' ? errMsg : JSON.stringify(errMsg)}`);
    }
  }

  /**
   * Action: status
   * Check live status of a specific order from JustAnotherPanel
   */
  async checkOrderStatus(orderId: string | number): Promise<JapOrderStatusResponse> {
    const key = this.getEffectiveApiKey();
    const url = this.getEffectiveApiUrl();

    if (!key) {
      throw new Error('JAP_API_KEY is missing. Please configure it in your environment variables.');
    }

    if (!orderId) {
      throw new Error('Order ID is required to check order status.');
    }

    console.log(`[JAP Service] Checking status for JAP Order ID: ${orderId}...`);

    try {
      const params = new URLSearchParams();
      params.append('key', key);
      params.append('action', 'status');
      params.append('order', String(orderId));

      const response: AxiosResponse<JapOrderStatusResponse> = await axios.post(url, params, {
        headers: this.getHeaders(),
        timeout: 10000,
      });

      if (response.data?.error) {
        throw new Error(response.data.error);
      }

      console.log(`[JAP Service] Status for Order ${orderId}: ${response.data?.status || 'Unknown'}`);
      return response.data;
    } catch (error: any) {
      const errMsg = error.response?.data?.error || error.response?.data || error.message;
      console.error(`[JAP Service] checkOrderStatus error for order ${orderId}:`, errMsg);
      throw new Error(`Failed to check JAP order status: ${typeof errMsg === 'string' ? errMsg : JSON.stringify(errMsg)}`);
    }
  }

  /**
   * Action: balance
   * Check current account balance on JustAnotherPanel
   */
  async checkBalance(): Promise<JapBalanceResponse> {
    const key = this.getEffectiveApiKey();
    const url = this.getEffectiveApiUrl();

    if (!key) {
      throw new Error('JAP_API_KEY is missing. Please configure it in your environment variables.');
    }

    console.log(`[JAP Service] Checking JAP account balance...`);

    try {
      const params = new URLSearchParams();
      params.append('key', key);
      params.append('action', 'balance');

      const response: AxiosResponse<JapBalanceResponse> = await axios.post(url, params, {
        headers: this.getHeaders(),
        timeout: 10000,
      });

      if (response.data?.error) {
        throw new Error(response.data.error);
      }

      console.log(`[JAP Service] Current Balance: $${response.data?.balance} ${response.data?.currency || 'USD'}`);
      return response.data;
    } catch (error: any) {
      const errMsg = error.response?.data?.error || error.response?.data || error.message;
      console.error(`[JAP Service] checkBalance error:`, errMsg);
      throw new Error(`Failed to fetch JAP balance: ${typeof errMsg === 'string' ? errMsg : JSON.stringify(errMsg)}`);
    }
  }
}

// Export singleton instance and standalone methods
export const japService = new JapService();
export const getServices = () => japService.getServices();
export const placeOrder = (serviceId: string | number, link: string, quantity: number) =>
  japService.placeOrder(serviceId, link, quantity);
export const checkOrderStatus = (orderId: string | number) => japService.checkOrderStatus(orderId);
export const checkBalance = () => japService.checkBalance();

export default japService;
